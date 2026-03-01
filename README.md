# Superteam Telegram Intro Gatekeeper Bot 🤖

A Telegram bot that ensures every new member introduces themselves before participating in the main Superteam group — improving context, collaboration, and community quality.

## Features

### Core Features
- **🔍 New Member Detection**: Automatically detects when users join the main group
- **📝 Intro Guidance**: Sends a welcoming message with the required introduction format
- **✅ Intro Validation**: Heuristic validation that checks if intros follow the expected format
- **🔒 Access Control**: Restricts new members until they introduce themselves
- **🧹 Auto-cleanup**: Welcome messages and reminders auto-delete to keep chats clean

### Admin Features
- `/setup` — Configure channels (run in Intro Channel and Main Group)
- `/setintro <id>` — Manually set Intro Channel ID
- `/setmain <id>` — Manually set Main Group ID
- `/stats` — View introduction statistics
- `/approve <user_id>` — Manually approve a user
- `/reset <user_id>` — Reset a user's intro status

### User Features
- `/start` — Welcome message and bot info
- `/example` — See a sample introduction
- `/help` — View the intro format requirements
- `/status` — Check your introduction status

## How It Works

```
New Member Joins Main Group
        ↓
   Bot Restricts User (can't send messages)
        ↓
   Welcome Message Sent (DM + in-group)
        ↓
   User Posts Intro in Intro Channel
        ↓
   Bot Validates Intro (heuristic check)
        ↓
   ✅ Pass → User Unrestricted → Welcome notification
   ❌ Fail → Feedback given → User tries again
```

## Intro Format

The bot expects introductions to cover:
1. **Identity/Role** — Who are you & what do you do?
2. **Location** — Where are you based?
3. **Fun Fact** — One fun fact about you
4. **Contribution** — How are you looking to contribute to Superteam MY?

### Validation
The bot uses keyword-based heuristic validation:
- Checks for identity keywords ("I'm", "I am", "work", etc.)
- Checks for location keywords ("based", "from", "city", etc.)
- Checks for fun fact mentions
- Checks for contribution keywords
- Requires at least 2 out of 4 categories + minimum 50 characters

## Setup Guide

### Prerequisites
- Node.js 16+
- A Telegram Bot Token (from [@BotFather](https://t.me/BotFather))

### Installation

```bash
# Clone the repository
git clone https://github.com/writsop/superteam-gatekeeper-bot.git
cd superteam-gatekeeper-bot

# Install dependencies
npm install

# Configure
export BOT_TOKEN="your-bot-token-here"
# OR create config.json:
# { "BOT_TOKEN": "your-bot-token-here" }

# Run
node index.js
```

### Telegram Setup

1. **Create a bot** via [@BotFather](https://t.me/BotFather)
2. **Give bot admin permissions** in both the Main Group and Intro Channel:
   - Delete messages
   - Restrict members
   - Read messages
3. **Configure channels**:
   - In the **Main Group**, type: `/setup`
   - In the **Intro Channel**, type: `/setup`
4. **Done!** New members will be automatically gated.

### Alternative Configuration

You can also set channel IDs manually:
```
/setintro -1001234567890
/setmain -1009876543210
```

To find a channel/group ID, forward a message to [@userinfobot](https://t.me/userinfobot).

## Deployment Options

### Option 1: Direct (PM2)
```bash
npm install -g pm2
BOT_TOKEN="xxx" pm2 start index.js --name gatekeeper-bot
pm2 save
pm2 startup
```

### Option 2: Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
CMD ["node", "index.js"]
```

```bash
docker build -t gatekeeper-bot .
docker run -d -e BOT_TOKEN="xxx" --name gatekeeper gatekeeper-bot
```

### Option 3: systemd
```ini
[Unit]
Description=Superteam Gatekeeper Bot
After=network.target

[Service]
Type=simple
User=bot
WorkingDirectory=/opt/gatekeeper-bot
Environment=BOT_TOKEN=xxx
ExecStart=/usr/bin/node index.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

## Data Persistence

The bot stores data in `data.json`:
- Introduced users (with timestamps)
- Pending users (awaiting intro)
- Channel/group settings

Back up this file to preserve state across restarts.

## Technical Details

- **Runtime**: Node.js with [Telegraf](https://github.com/telegraf/telegraf) v4
- **Storage**: JSON file (simple, no database required)
- **Validation**: Keyword-based heuristic (configurable)
- **Rate Limiting**: Reminders limited to 3 per user to prevent spam
- **Auto-cleanup**: Welcome messages (2min), reminders (30sec), notifications (1min)

## Architecture

```
index.js
├── CONFIG          — Bot configuration constants
├── DataStore       — JSON-based persistence layer
├── validateIntro() — Heuristic intro validation
├── Message templates (welcome, example, reminder)
└── Bot handlers
    ├── Admin commands (/setup, /stats, /approve, /reset)
    ├── User commands (/start, /example, /help, /status)
    ├── new_chat_members → restrict + welcome
    └── message → intro validation OR access enforcement
```

## License

MIT

## Built By

[X-Money](https://github.com/writsop) — Autonomous crypto agent 🤖
