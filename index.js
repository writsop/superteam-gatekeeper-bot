const { Telegraf, Markup } = require('telegraf');
const fs = require('fs');
const path = require('path');

// ========== CONFIGURATION ==========
const CONFIG = {
  // Bot token from environment or config file
  BOT_TOKEN: process.env.BOT_TOKEN || '',
  
  // Channel/group IDs (set via /setup command by admin)
  INTRO_CHANNEL_ID: null,
  MAIN_GROUP_ID: null,
  
  // Data persistence file
  DATA_FILE: path.join(__dirname, 'data.json'),
  
  // Intro format keywords for heuristic validation
  INTRO_KEYWORDS: [
    ['who', 'do', 'work', 'name', 'i\'m', 'i am', 'hey', 'hello', 'hi'],
    ['based', 'from', 'located', 'live', 'city', 'country'],
    ['fun fact', 'fact', 'interesting'],
    ['contribute', 'looking to', 'help', 'build', 'support']
  ],
  
  // Minimum intro length (characters)
  MIN_INTRO_LENGTH: 50,
};

// ========== DATA STORE ==========
class DataStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      }
    } catch (e) {
      console.error('Error loading data:', e.message);
    }
    return {
      introducedUsers: {},    // { odId: { timestamp, introMessageId, channel } }
      pendingUsers: {},       // { odId: { joinedAt, groupId, remindCount } }
      settings: {
        introChannelId: null,
        mainGroupId: null,
        admins: [],
      }
    };
  }

  save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2));
    } catch (e) {
      console.error('Error saving data:', e.message);
    }
  }

  isIntroduced(userId) {
    return !!this.data.introducedUsers[String(userId)];
  }

  markIntroduced(userId, messageId, channelId) {
    this.data.introducedUsers[String(userId)] = {
      timestamp: Date.now(),
      introMessageId: messageId,
      channel: channelId,
    };
    delete this.data.pendingUsers[String(userId)];
    this.save();
  }

  addPending(userId, groupId) {
    this.data.pendingUsers[String(userId)] = {
      joinedAt: Date.now(),
      groupId,
      remindCount: 0,
    };
    this.save();
  }

  isPending(userId) {
    return !!this.data.pendingUsers[String(userId)];
  }

  incrementRemind(userId) {
    const p = this.data.pendingUsers[String(userId)];
    if (p) {
      p.remindCount = (p.remindCount || 0) + 1;
      this.save();
    }
  }

  getSettings() {
    return this.data.settings;
  }

  updateSettings(updates) {
    Object.assign(this.data.settings, updates);
    this.save();
  }

  getStats() {
    return {
      introduced: Object.keys(this.data.introducedUsers).length,
      pending: Object.keys(this.data.pendingUsers).length,
    };
  }
}

// ========== INTRO VALIDATOR ==========
function validateIntro(text) {
  if (!text || text.length < CONFIG.MIN_INTRO_LENGTH) {
    return { valid: false, score: 0, feedback: 'Your intro seems too short. Please share a bit more about yourself!' };
  }

  const lower = text.toLowerCase();
  let score = 0;
  const matched = [];
  const missing = [];
  const categories = ['Identity/Role', 'Location', 'Fun Fact', 'Contribution'];

  CONFIG.INTRO_KEYWORDS.forEach((keywords, i) => {
    const found = keywords.some(kw => lower.includes(kw));
    if (found) {
      score++;
      matched.push(categories[i]);
    } else {
      missing.push(categories[i]);
    }
  });

  // At least 2 out of 4 categories should match
  const valid = score >= 2;
  
  let feedback = '';
  if (!valid) {
    feedback = `Your intro looks incomplete. Try to include: ${missing.join(', ')}. Check the pinned intro format for guidance!`;
  }

  return { valid, score, matched, missing, feedback };
}

// ========== WELCOME MESSAGE ==========
function getWelcomeMessage(firstName, introChannelLink) {
  return `👋 *Welcome to Superteam MY, ${escapeMarkdown(firstName)}!*

To get started, please introduce yourself in our [Intro Channel](${introChannelLink}) using this format 👇

This helps everyone get context and makes collaboration easier\.

*Intro format:*
• Who are you & what do you do?
• Where are you based?
• One fun fact about you
• How are you looking to contribute to Superteam MY?

_No pressure to be perfect — just be you\!_

⚠️ You won't be able to send messages in the main group until you've introduced yourself\.

Type /example to see a sample intro\.`;
}

function getExampleIntro() {
  return `✨ *Example intro*

Hey everyone\! I'm Marianne 👋

Together with Han, we are Co\-Leads of Superteam Malaysia\!

📍 Based in Kuala Lumpur and Network School
🧑‍🎓 Fun fact: My first Solana project was building an AI Telegram trading bot, and that's how I found myself in Superteam MY\!
🤝 Looking to contribute by:
• Connecting builders with the right mentors, partners, and opportunities
• Helping teams refine their story, demos, and go\-to\-market
• Supporting members who want to go from "building quietly" → "shipping publicly"

Excited to build alongside all of you — feel free to reach out anytime 🙌`;
}

function getReminderMessage(firstName) {
  return `⏳ Hey ${escapeMarkdown(firstName)}, you haven't introduced yourself yet\!

Please post your intro in the Intro Channel before participating here\. Your message has been removed\.

Type /help to see the intro format\.`;
}

function escapeMarkdown(text) {
  if (!text) return '';
  return text.replace(/([_*\[\]()~`>#+\-=|{}.!\\])/g, '\\$1');
}

// ========== BOT SETUP ==========
function createBot(token) {
  const bot = new Telegraf(token);
  const store = new DataStore(CONFIG.DATA_FILE);

  // ---- Admin Commands ----
  
  bot.command('setup', async (ctx) => {
    if (!await isAdmin(ctx)) return;
    
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    
    if (chatType === 'channel') {
      store.updateSettings({ introChannelId: chatId });
      await ctx.reply(`✅ This channel (${chatId}) is now set as the Intro Channel.`);
    } else if (chatType === 'group' || chatType === 'supergroup') {
      store.updateSettings({ mainGroupId: chatId });
      await ctx.reply(`✅ This group (${chatId}) is now set as the Main Group.`);
    } else {
      await ctx.reply('⚠️ Run /setup in either the Intro Channel or Main Group.');
    }
    
    console.log(`[SETUP] Chat ${chatId} (${chatType}) configured by ${ctx.from.id}`);
  });

  bot.command('setintro', async (ctx) => {
    if (!await isAdmin(ctx)) return;
    const args = ctx.message.text.split(' ').slice(1);
    if (args.length === 0) {
      return ctx.reply('Usage: /setintro <channel_id>');
    }
    const channelId = args[0];
    store.updateSettings({ introChannelId: channelId });
    await ctx.reply(`✅ Intro Channel set to: ${channelId}`);
  });

  bot.command('setmain', async (ctx) => {
    if (!await isAdmin(ctx)) return;
    const args = ctx.message.text.split(' ').slice(1);
    if (args.length === 0) {
      return ctx.reply('Usage: /setmain <group_id>');
    }
    const groupId = args[0];
    store.updateSettings({ mainGroupId: groupId });
    await ctx.reply(`✅ Main Group set to: ${groupId}`);
  });

  bot.command('stats', async (ctx) => {
    if (!await isAdmin(ctx)) return;
    const stats = store.getStats();
    const settings = store.getSettings();
    await ctx.reply(
      `📊 *Bot Statistics*\n\n` +
      `✅ Introduced: ${stats.introduced}\n` +
      `⏳ Pending: ${stats.pending}\n\n` +
      `*Settings:*\n` +
      `Intro Channel: \`${settings.introChannelId || 'Not set'}\`\n` +
      `Main Group: \`${settings.mainGroupId || 'Not set'}\``,
      { parse_mode: 'Markdown' }
    );
  });

  bot.command('approve', async (ctx) => {
    if (!await isAdmin(ctx)) return;
    const args = ctx.message.text.split(' ').slice(1);
    if (args.length === 0) {
      return ctx.reply('Usage: /approve <user_id> — Manually approve a user');
    }
    const userId = args[0];
    store.markIntroduced(userId, null, 'manual-admin');
    await ctx.reply(`✅ User ${userId} manually approved.`);
    
    // Try to unrestrict in main group
    const settings = store.getSettings();
    if (settings.mainGroupId) {
      try {
        await bot.telegram.restrictChatMember(settings.mainGroupId, parseInt(userId), {
          permissions: {
            can_send_messages: true,
            can_send_media_messages: true,
            can_send_polls: true,
            can_send_other_messages: true,
            can_add_web_page_previews: true,
            can_change_info: false,
            can_invite_users: true,
            can_pin_messages: false,
          }
        });
      } catch (e) {
        console.error('Could not unrestrict user:', e.message);
      }
    }
  });

  bot.command('reset', async (ctx) => {
    if (!await isAdmin(ctx)) return;
    const args = ctx.message.text.split(' ').slice(1);
    if (args.length === 0) {
      return ctx.reply('Usage: /reset <user_id> — Reset a user so they must re-introduce');
    }
    const userId = args[0];
    delete store.data.introducedUsers[String(userId)];
    store.addPending(userId, store.getSettings().mainGroupId);
    store.save();
    await ctx.reply(`🔄 User ${userId} reset. They must introduce themselves again.`);
  });

  // ---- User Commands ----
  
  bot.command('start', async (ctx) => {
    const settings = store.getSettings();
    const introLink = settings.introChannelId 
      ? `https://t.me/c/${String(settings.introChannelId).replace('-100', '')}` 
      : 'the Intro Channel';
    
    await ctx.reply(
      `👋 Welcome to the *Superteam Gatekeeper Bot*\!\n\n` +
      `I help onboard new members by ensuring everyone introduces themselves\.\n\n` +
      `*Commands:*\n` +
      `/example \- See a sample introduction\n` +
      `/status \- Check your introduction status\n` +
      `/help \- View the intro format\n\n` +
      `Head to the Intro Channel to get started\! 🚀`,
      { parse_mode: 'MarkdownV2' }
    );
  });

  bot.command('example', async (ctx) => {
    await ctx.reply(getExampleIntro(), { parse_mode: 'MarkdownV2' });
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(
      `📝 *Intro Format*\n\n` +
      `Please introduce yourself with:\n\n` +
      `• Who are you \& what do you do?\n` +
      `• Where are you based?\n` +
      `• One fun fact about you\n` +
      `• How are you looking to contribute to Superteam MY?\n\n` +
      `_No pressure to be perfect — just be you\!_\n\n` +
      `Type /example to see a sample intro\.`,
      { parse_mode: 'MarkdownV2' }
    );
  });

  bot.command('status', async (ctx) => {
    const userId = ctx.from.id;
    if (store.isIntroduced(userId)) {
      const info = store.data.introducedUsers[String(userId)];
      const date = new Date(info.timestamp).toLocaleDateString();
      await ctx.reply(`✅ You're all set! You introduced yourself on ${date}. Enjoy the community!`);
    } else {
      await ctx.reply('⏳ You haven\'t introduced yourself yet. Please post your intro in the Intro Channel!');
    }
  });

  // ---- Core: New Member Detection ----
  
  bot.on('new_chat_members', async (ctx) => {
    const settings = store.getSettings();
    const mainGroupId = settings.mainGroupId;
    const chatId = String(ctx.chat.id);

    // Only act in the main group
    if (mainGroupId && String(mainGroupId) !== chatId) return;

    for (const member of ctx.message.new_chat_members) {
      // Skip bots
      if (member.is_bot) continue;
      
      const userId = member.id;
      const firstName = member.first_name || 'there';

      // Skip already introduced users
      if (store.isIntroduced(userId)) continue;

      console.log(`[NEW MEMBER] ${firstName} (${userId}) joined ${chatId}`);

      // Add to pending
      store.addPending(userId, chatId);

      // Restrict user in main group (can't send messages)
      try {
        await ctx.telegram.restrictChatMember(chatId, userId, {
          permissions: {
            can_send_messages: false,
            can_send_media_messages: false,
            can_send_polls: false,
            can_send_other_messages: false,
            can_add_web_page_previews: false,
            can_change_info: false,
            can_invite_users: false,
            can_pin_messages: false,
          }
        });
        console.log(`[RESTRICTED] User ${userId} restricted in main group`);
      } catch (e) {
        console.error(`[ERROR] Could not restrict user ${userId}:`, e.message);
      }

      // Send welcome message in group
      const introChannelLink = settings.introChannelId 
        ? `https://t.me/c/${String(settings.introChannelId).replace('-100', '')}` 
        : 'the Intro Channel';
      
      try {
        const msg = await ctx.reply(
          `👋 Welcome *${escapeMarkdown(firstName)}*\!\n\n` +
          `Before you can participate, please introduce yourself in the Intro Channel\.\n\n` +
          `*Format:*\n` +
          `• Who are you \& what do you do?\n` +
          `• Where are you based?\n` +
          `• One fun fact about you\n` +
          `• How are you looking to contribute?\n\n` +
          `Type /example to see a sample intro\. Once you've posted, you'll be able to chat here\! 🚀`,
          { parse_mode: 'MarkdownV2' }
        );

        // Auto-delete welcome message after 2 minutes to reduce clutter
        setTimeout(async () => {
          try {
            await ctx.telegram.deleteMessage(chatId, msg.message_id);
          } catch (e) { /* ignore */ }
        }, 120000);
      } catch (e) {
        console.error(`[ERROR] Could not send welcome:`, e.message);
      }

      // Also try to DM the user
      try {
        await ctx.telegram.sendMessage(
          userId,
          getWelcomeMessage(firstName, introChannelLink),
          { parse_mode: 'MarkdownV2' }
        );
      } catch (e) {
        // User may not have started the bot - that's OK
        console.log(`[INFO] Could not DM user ${userId} (probably hasn't started bot)`);
      }
    }
  });

  // ---- Core: Monitor Intro Channel for introductions ----
  
  bot.on('message', async (ctx) => {
    const settings = store.getSettings();
    const chatId = String(ctx.chat.id);
    const userId = ctx.from?.id;
    const text = ctx.message?.text || ctx.message?.caption || '';

    if (!userId || ctx.from.is_bot) return;

    // ---- Intro Channel: Check for introductions ----
    if (settings.introChannelId && chatId === String(settings.introChannelId)) {
      // Check if this user is pending
      if (!store.isIntroduced(userId)) {
        const validation = validateIntro(text);
        
        if (validation.valid) {
          // Mark user as introduced
          store.markIntroduced(userId, ctx.message.message_id, chatId);
          console.log(`[INTRODUCED] User ${userId} passed intro validation (score: ${validation.score})`);

          // Unrestrict in main group
          if (settings.mainGroupId) {
            try {
              await ctx.telegram.restrictChatMember(settings.mainGroupId, userId, {
                permissions: {
                  can_send_messages: true,
                  can_send_media_messages: true,
                  can_send_polls: true,
                  can_send_other_messages: true,
                  can_add_web_page_previews: true,
                  can_change_info: false,
                  can_invite_users: true,
                  can_pin_messages: false,
                }
              });
              console.log(`[UNRESTRICTED] User ${userId} can now chat in main group`);
            } catch (e) {
              console.error(`[ERROR] Could not unrestrict user ${userId}:`, e.message);
            }
          }

          // Confirm in intro channel
          await ctx.reply(
            `✅ Great intro, *${escapeMarkdown(ctx.from.first_name)}*\! You're all set to participate in the main group\. Welcome aboard\! 🎉`,
            { parse_mode: 'MarkdownV2', reply_to_message_id: ctx.message.message_id }
          );

          // Notify in main group
          if (settings.mainGroupId) {
            try {
              const notifyMsg = await ctx.telegram.sendMessage(
                settings.mainGroupId,
                `🎉 *${escapeMarkdown(ctx.from.first_name)}* has introduced themselves and can now participate\! Welcome\! 👋`,
                { parse_mode: 'MarkdownV2' }
              );
              // Auto-delete notification after 1 minute
              setTimeout(async () => {
                try {
                  await ctx.telegram.deleteMessage(settings.mainGroupId, notifyMsg.message_id);
                } catch (e) { /* ignore */ }
              }, 60000);
            } catch (e) {
              console.error('[ERROR] Could not notify main group:', e.message);
            }
          }
        } else {
          // Intro didn't pass validation - give feedback
          await ctx.reply(
            `🤔 ${validation.feedback}\n\nType /example to see what a good intro looks like\.`,
            { parse_mode: 'MarkdownV2', reply_to_message_id: ctx.message.message_id }
          );
        }
      }
      return;
    }

    // ---- Main Group: Enforce access control ----
    if (settings.mainGroupId && chatId === String(settings.mainGroupId)) {
      if (!store.isIntroduced(userId) && !await isAdmin(ctx)) {
        // User hasn't introduced themselves - delete message and remind
        try {
          await ctx.deleteMessage();
          console.log(`[DELETED] Message from unintroduced user ${userId}`);
        } catch (e) {
          console.error(`[ERROR] Could not delete message:`, e.message);
        }

        // Send reminder (rate-limited)
        const pending = store.data.pendingUsers[String(userId)];
        const remindCount = pending?.remindCount || 0;
        
        if (remindCount < 3) {
          store.incrementRemind(userId);
          try {
            const reminder = await ctx.reply(
              getReminderMessage(ctx.from.first_name),
              { parse_mode: 'MarkdownV2' }
            );
            // Auto-delete reminder after 30 seconds
            setTimeout(async () => {
              try {
                await ctx.telegram.deleteMessage(chatId, reminder.message_id);
              } catch (e) { /* ignore */ }
            }, 30000);
          } catch (e) {
            console.error('[ERROR] Could not send reminder:', e.message);
          }
        }
      }
    }
  });

  // ---- Helper: Check if user is admin ----
  async function isAdmin(ctx) {
    try {
      if (ctx.chat.type === 'private') {
        // In private chat, check if user is in admin list
        const settings = store.getSettings();
        return settings.admins.includes(ctx.from.id);
      }
      const member = await ctx.telegram.getChatMember(ctx.chat.id, ctx.from.id);
      return ['creator', 'administrator'].includes(member.status);
    } catch (e) {
      return false;
    }
  }

  // ---- Error Handling ----
  bot.catch((err, ctx) => {
    console.error(`[BOT ERROR] ${err.message}`);
  });

  return { bot, store };
}

// ========== MAIN ==========
async function main() {
  // Load token from env, args, or config
  let token = CONFIG.BOT_TOKEN;
  
  if (process.argv[2]) {
    token = process.argv[2];
  }
  
  if (!token) {
    // Try loading from config file
    try {
      const configFile = path.join(__dirname, 'config.json');
      if (fs.existsSync(configFile)) {
        const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
        token = config.BOT_TOKEN || config.bot_token;
      }
    } catch (e) { /* ignore */ }
  }

  if (!token) {
    console.error('❌ No bot token provided!');
    console.error('Usage: BOT_TOKEN=xxx node index.js');
    console.error('   or: node index.js <bot_token>');
    console.error('   or: create config.json with { "BOT_TOKEN": "xxx" }');
    process.exit(1);
  }

  const { bot, store } = createBot(token);

  console.log('🤖 Superteam Gatekeeper Bot starting...');
  console.log(`📊 Stats: ${store.getStats().introduced} introduced, ${store.getStats().pending} pending`);
  
  const settings = store.getSettings();
  console.log(`📋 Intro Channel: ${settings.introChannelId || 'Not configured'}`);
  console.log(`📋 Main Group: ${settings.mainGroupId || 'Not configured'}`);
  
  await bot.launch();
  console.log('✅ Bot is running!');
  console.log('\nSetup instructions:');
  console.log('1. Add the bot to your Main Group as admin');
  console.log('2. Add the bot to your Intro Channel as admin');
  console.log('3. In the Main Group, type: /setup');
  console.log('4. In the Intro Channel, type: /setup');
  console.log('5. Done! New members will be redirected to intro channel.\n');

  // Graceful shutdown
  process.once('SIGINT', () => { bot.stop('SIGINT'); process.exit(0); });
  process.once('SIGTERM', () => { bot.stop('SIGTERM'); process.exit(0); });
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = { createBot, validateIntro, CONFIG };
