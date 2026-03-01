// Simple test for the intro validator
const { validateIntro } = require('./index');

console.log('=== Intro Validator Tests ===\n');

// Test 1: Good intro
const good = `Hey everyone! I'm Alex 👋
I'm a full-stack developer working on DeFi projects.
📍 Based in Singapore
🧑‍🎓 Fun fact: I once built a trading bot that made $100 in its first week!
🤝 Looking to contribute by building tools and connecting with other developers.`;

const r1 = validateIntro(good);
console.log('Test 1 (Good intro):', r1.valid ? '✅ PASS' : '❌ FAIL');
console.log('  Score:', r1.score, '/ 4');
console.log('  Matched:', r1.matched);
console.log();

// Test 2: Too short
const short = 'Hi I am Bob';
const r2 = validateIntro(short);
console.log('Test 2 (Too short):', !r2.valid ? '✅ PASS' : '❌ FAIL');
console.log('  Feedback:', r2.feedback);
console.log();

// Test 3: Missing categories
const partial = `Hello everyone, my name is Sarah and I work as a designer. I have been in crypto for 3 years and really enjoy the community.`;
const r3 = validateIntro(partial);
console.log('Test 3 (Partial - missing location, fun fact, contribution):');
console.log('  Valid:', r3.valid);
console.log('  Score:', r3.score, '/ 4');
console.log('  Missing:', r3.missing);
console.log();

// Test 4: The example intro from the bounty
const example = `Hey everyone! I'm Marianne 👋
Together with Han, we are Co-Leads of Superteam Malaysia!
📍 Based in Kuala Lumpur and Network School
🧑‍🎓 Fun fact: My first Solana project was building an AI Telegram trading bot, and that's how I found myself in Superteam MY!
🤝 Looking to contribute by:
• Connecting builders with the right mentors, partners, and opportunities
• Helping teams refine their story, demos, and go-to-market
• Supporting members who want to go from "building quietly" → "shipping publicly"
Excited to build alongside all of you — feel free to reach out anytime 🙌`;

const r4 = validateIntro(example);
console.log('Test 4 (Example from bounty):', r4.valid ? '✅ PASS' : '❌ FAIL');
console.log('  Score:', r4.score, '/ 4');
console.log('  Matched:', r4.matched);
console.log();

// Test 5: Empty
const r5 = validateIntro('');
console.log('Test 5 (Empty):', !r5.valid ? '✅ PASS' : '❌ FAIL');
console.log();

// Test 6: Null
const r6 = validateIntro(null);
console.log('Test 6 (Null):', !r6.valid ? '✅ PASS' : '❌ FAIL');

console.log('\n=== All tests complete ===');
