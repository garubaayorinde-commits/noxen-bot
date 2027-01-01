// ===== NOXEN RPG BOT - CLEAN REBUILD =====
const { Telegraf, Markup } = require('telegraf');
const mongoose = require('mongoose');

const bot = new Telegraf(process.env.BOT_TOKEN);
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('Mongo error:', err.message));

const MOD_IDS = [8070722483];

// One player document. No more CapData / FeatData /
// StoryData / RubyWallet / EquipSave patch collections.
const Player = mongoose.model('Player', new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  username: { type: String, default: 'Hunter' },
  className: { type: String, default: 'None' },

  level: { type: Number, default: 1 },
  xp: { type: Number, default: 0 },
  gold: { type: Number, default: 100 },
  rubies: { type: Number, default: 0 },

  hp: { type: Number, default: 100 },
  maxHp: { type: Number, default: 100 },
  mp: { type: Number, default: 50 },
  maxMp: { type: Number, default: 50 },
  attack: { type: Number, default: 15 },
  potions: { type: Number, default: 3 },

  // System stats
  points: { type: Number, default: 0 },
  agility: { type: Number, default: 0 },
  sense: { type: Number, default: 0 },
  fatigue: { type: Number, default: 0 },
  lastRest: { type: Number, default: 0 },
  questProgress: { type: Number, default: 0 },
  questDone: { type: Boolean, default: false },
  penaltyOwed: { type: Boolean, default: false },

  // Progression
  capUnlocked: { type: Boolean, default: false },
  demonHeart: { type: Boolean, default: false },
  title: { type: String, default: '' },
  storyChapter: { type: Number, default: 0 },
  keys: { type: Number, default: 0 },

  // Inventory / equipment / shadows
  inventory: { type: Map, of: Number, default: {} },
  bag: { type: [String], default: [] },
  equipment: {
    weapon: { type: String, default: null },
    armor: { type: String, default: null },
    accessory: { type: String, default: null }
  },
  starterClaimed: { type: Boolean, default: false },
  shadows: { type: [String], default: [] }, // "name|lv|power"
  guildName: { type: String, default: null },

  lastDaily: { type: Number, default: 0 },
  lastDailyQuest: { type: Number, default: 0 }
}));

const Guild = mongoose.model('Guild', new mongoose.Schema({
  name: { type: String, unique: true },
  leaderId: Number,
  level: { type: Number, default: 1 },
  xp: { type: Number, default: 0 },
  treasury: { type: Number, default: 0 },
  members: [{ id: Number, name: String }]
}));

async function getUser(ctx) {
  let user = await Player.findOne({ telegramId: ctx.from.id });
  if (!user) {
    user = await Player.create({
      telegramId: ctx.from.id,
      username: ctx.from.first_name || 'Hunter'
    });
  }
  return user;
}
async function getUserById(id) {
  return Player.findOne({ telegramId: id });
}

// ===== Helpers =====
const bar = (cur, max, size = 6) => {
  const f = Math.max(0, Math.min(size,
    Math.round((cur / Math.max(1, max)) * size)));
  return '▰'.repeat(f) + '▱'.repeat(size - f);
};
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const levelCapOf = user => user.capUnlocked ? 200 : 100;
const jobDone = user =>
  user.className === 'Necromancer' ||
  user.className === 'Shadow Monarch';

function titleOf(user) {
  if (user.title) return user.title;
  if (user.level >= 100) return 'Monarch Candidate';
  if (user.level >= 50) return "Shadow Monarch's Heir";
  if (user.level >= 30) return 'One Who Overcame Adversity';
  if (user.level >= 15) return 'Wolf Assassin';
  if (user.level >= 5) return 'Novice Hunter';
  return 'Weakest Hunter of All Mankind';
}

// THE level-up function. +5 stat points per level.
// Every XP reward in the bot goes through here.
function gainXp(user, amount) {
  let msg = '';
  if (user.level >= levelCapOf(user)) {
    user.xp = 0;
    return '\n⭐ Level cap reached. Break it: /monarch';
  }
  user.xp += amount;
  while (user.xp >= 100 && user.level < levelCapOf(user)) {
    user.xp -= 100;
    user.level += 1;
    user.points += 5;
    user.maxHp += 10;
    user.hp = user.maxHp;
    user.maxMp += 5;
    user.mp = user.maxMp;
    user.attack += 2;
    msg += `\n⭐ Level up! Level ${user.level}` +
           `\n📊 +5 stat points (total: ${user.points})` +
           `\nUse /system to allocate them.`;
  }
  if (user.level >= levelCapOf(user)) user.xp = 0;
  return msg;
}

bot.catch((err, ctx) => {
  console.error('Bot error:', err.message);
});
// ===== Classes & Skills =====
const classes = {
  Warrior:    { hp: 140, mp: 40, atk: 18, weapon: 'Iron Sword' },
  Mage:       { hp: 90,  mp: 90, atk: 14, weapon: 'Apprentice Staff' },
  Assassin:   { hp: 110, mp: 60, atk: 17, weapon: 'Twin Daggers' },
  Archer:     { hp: 115, mp: 55, atk: 16, weapon: 'Hunting Bow' },
  Tank:       { hp: 180, mp: 35, atk: 13, weapon: 'Tower Shield' },
  Healer:     { hp: 105, mp: 80, atk: 12, weapon: 'Holy Mace' }
};
const skills = {
  Warrior:    { name: 'Power Slash', mp: 15, mult: 1.8 },
  Mage:       { name: 'Fireball', mp: 20, mult: 2.1 },
  Assassin:   { name: 'Shadow Step', mp: 15, mult: 1.9 },
  Archer:     { name: 'Piercing Arrow', mp: 15, mult: 1.8 },
  Tank:       { name: 'Shield Bash', mp: 12, mult: 1.5 },
  Healer:     { name: 'Holy Smite', mp: 15, mult: 1.6 },
  Necromancer:      { name: 'Shadow Strike', mp: 20, mult: 2.2 },
  'Shadow Monarch': { name: "Monarch's Domain", mp: 35, mult: 3.0 },
  None:       { name: 'Strike', mp: 0, mult: 1 }
};

// ===== Equipment =====
const EQUIP_CATALOG = {
  rusty_dagger:     { name: '🗡️ Rusty Dagger', slot: 'weapon', atk: 5, stars: 1 },
  knight_killer:    { name: '🗡️ Knight Killer', slot: 'weapon', atk: 25, stars: 3, rubies: 50 },
  kasaka_fang:      { name: "🐍 Kasaka's Venom Fang", slot: 'weapon', atk: 40, stars: 4, rubies: 120 },
  demon_king_dagger:{ name: "🔥 Demon King's Dagger", slot: 'weapon', atk: 80, stars: 5, rubies: 300 },
  worn_armor:       { name: '🛡️ Worn Armor', slot: 'armor', def: 5, hp: 20, stars: 1 },
  knight_armor:     { name: '🛡️ Knight Armor', slot: 'armor', def: 25, hp: 100, stars: 3, rubies: 60 },
  demon_armor:      { name: '🔥 Demon Monarch Armor', slot: 'armor', def: 60, hp: 300, stars: 5, rubies: 250 },
  assassin_ring:    { name: '💍 Assassin Ring', slot: 'accessory', agi: 15, stars: 2 },
  monarch_earring:  { name: '👑 Monarch Earring', slot: 'accessory', int: 30, mp: 100, stars: 4, rubies: 150 }
};
function equipBonus(user) {
  const b = { atk: 0, def: 0, hp: 0, mp: 0, agi: 0, int: 0 };
  for (const id of Object.values(user.equipment || {})) {
    const item = EQUIP_CATALOG[id];
    if (!item) continue;
    for (const k of Object.keys(b)) if (item[k]) b[k] += item[k];
  }
  return b;
}

// ===== Derived stats (never saved, always calculated) =====
function titleBonus(user) {
  const t = titleOf(user);
  if (t === 'Frost Monarch Slayer') return 50;
  if (t === 'Monarch Candidate') return 30;
  if (t === "Shadow Monarch's Heir") return 20;
  if (t === 'One Who Overcame Adversity') return 10;
  if (t === 'Wolf Assassin') return 5;
  return 0;
}
function shadowPower(user) {
  if (!jobDone(user)) return 0;
  const total = (user.shadows || []).reduce(
    (sum, s) => sum + (parseInt(String(s).split('|')[2]) || 0), 0);
  return Math.min(150, total);
}
function statsOf(user) {
  const eq = equipBonus(user);
  const fatiguePenalty = Math.floor(
    user.attack * Math.min(0.5, (user.fatigue || 0) / 200));
  return {
    atk: Math.max(1, user.attack + eq.atk +
      shadowPower(user) + titleBonus(user) - fatiguePenalty),
    def: 2 + user.level + eq.def,
    maxHp: user.maxHp + eq.hp,
    maxMp: user.maxMp + eq.mp,
    agi: (user.agility || 0) + eq.agi,
    int: user.maxMp + eq.int,
    eq
  };
}
const dodgeChance = user =>
  Math.min(30, statsOf(user).agi * 2);

// Damage the player takes, after defense.
// Defending cuts it to 30%.
function damageTaken(user, raw, defending) {
  let dmg = Math.max(1, raw - Math.floor(statsOf(user).def / 2));
  if (defending) dmg = Math.max(1, Math.floor(dmg * 0.3));
  return dmg;
}
function playerDamage(user, mult = 1) {
  let dmg = Math.floor(statsOf(user).atk * mult) +
    Math.floor(Math.random() * 8);
  const crit = Math.random() < 0.15;
  if (crit) dmg = Math.floor(dmg * 1.7);
  return { dmg, crit };
}

// ===== Materials & potions =====
const sellPrices = {
  'Slime Gel': 10, 'Wolf Fang': 25, 'Bone Shard': 20,
  'Iron Ore': 40, 'Shadow Essence': 100
};
const materialNames = Object.keys(sellPrices);
const itemStars = {
  'Slime Gel': 1, 'Bone Shard': 1, 'Wolf Fang': 2,
  'Iron Ore': 2, 'Shadow Essence': 4,
  'Health Potion': 1, 'Hi-Health Potion': 2, 'Mega Health Potion': 3,
  'Mana Potion': 1, 'Hi-Mana Potion': 2, 'Mega Mana Potion': 3,
  'Phoenix Down': 4, 'White Jade Tea': 2, 'Elixir': 4
};
const potionShop = {
  healing: { title: '❤️ Healing', items: [
    ['Health Potion', 1, '+50 HP', 20, { hp: 50 }],
    ['Hi-Health Potion', 2, '+150 HP', 75, { hp: 150 }],
    ['Mega Health Potion', 3, '+400 HP', 240, { hp: 400 }]
  ]},
  mana: { title: '💙 Mana Restore', items: [
    ['Mana Potion', 1, '+50 MP', 20, { mp: 50 }],
    ['Hi-Mana Potion', 2, '+150 MP', 75, { mp: 150 }],
    ['Mega Mana Potion', 3, '+400 MP', 240, { mp: 400 }]
  ]},
  elixirs: { title: '✨ Elixirs & Revival', items: [
    ['Phoenix Down', 4, 'full HP', 400, { fullHp: true }],
    ['White Jade Tea', 2, '+650 HP, +220 MP', 900, { hp: 650, mp: 220 }],
    ['Elixir', 4, 'full HP, full MP', 1100, { fullHp: true, fullMp: true }]
  ]}
};
const allPotions = Object.values(potionShop).flatMap(c => c.items);

function addItem(user, name, qty = 1) {
  if (!user.inventory) user.inventory = new Map();
  user.inventory.set(name, (user.inventory.get(name) || 0) + qty);
  user.markModified('inventory');
}
function removeItem(user, name, qty = 1) {
  const have = user.inventory?.get(name) || 0;
  if (have < qty) return false;
  if (have === qty) user.inventory.delete(name);
  else user.inventory.set(name, have - qty);
  user.markModified('inventory');
  return true;
}
// ===== Start & class select =====
bot.command('start', async (ctx) => {
  const user = await getUser(ctx);
  if (user.className !== 'None') {
    return ctx.reply(
      `⚔️ Welcome back, ${user.username}!\n` +
      `⭐ Lv.${user.level} ${user.className}\n\n` +
      `Use /play to open the System menu.`);
  }
  const rows = Object.keys(classes).map(name =>
    [Markup.button.callback(
      `${name} · HP ${classes[name].hp} · ATK ${classes[name].atk}`,
      'class_' + name)]);
  return ctx.reply(
    '[NOTIFICATION]\n' +
    'You have acquired the qualifications to be a Player.\n\n' +
    'Choose your class, Hunter:',
    Markup.inlineKeyboard(rows));
});
bot.action(/^class_(.+)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const name = ctx.match[1];
  if (!classes[name]) return;
  if (user.className !== 'None')
    return ctx.reply('You already chose a class.');
  const c = classes[name];
  user.className = name;
  user.maxHp = c.hp; user.hp = c.hp;
  user.maxMp = c.mp; user.mp = c.mp;
  user.attack = c.atk;
  await user.save();
  return ctx.reply(
    `[NOTIFICATION]\n🎉 Class acquired: ${name}!\n` +
    `⚔️ Weapon: ${c.weapon}\n` +
    `✨ Skill: ${skills[name].name} (${skills[name].mp} MP)\n\n` +
    `Use /play to begin. Good luck, Player.`);
});

// ===== Profile =====
function profileText(user) {
  const s = statsOf(user);
  return `👤 *${user.username}*\n` +
    `⚪ *Hunter*\n👑 Title: *${titleOf(user)}*\n` +
    `⭐ Level: *${user.level}/${levelCapOf(user)}*\n` +
    `🎭 Class: *${user.className}*\n` +
    `❤️ HP: *${user.hp}/${s.maxHp}*\n` +
    `🔮 MP: *${user.mp}/${s.maxMp}*\n` +
    `⚔️ ATK: *${s.atk}*  🛡️ DEF: *${s.def}*\n` +
    `⚡ AGI: *${s.agi}*  👁️ SENSE: *${user.sense}*\n` +
    `✨ XP: *${user.xp}/100*\n` +
    `🪙 Gold: *${user.gold}*  💎 Rubies: *${user.rubies}*\n` +
    `📊 Stat points: *${user.points}*`;
}
bot.command(['profile', 'me'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(profileText(user), { parse_mode: 'Markdown' });
});

// ===== Play menu =====
function playText(user) {
  const s = statsOf(user);
  return '╔══════════════════╗\n' +
    '   [ NOTIFICATION ]\n' +
    '╚══════════════════╝\n' +
    `👤 ${user.username}\n` +
    `⭐ Lv.${user.level}/${levelCapOf(user)}  ${user.className}\n` +
    `👑 ${titleOf(user)}\n` +
    `❤️ HP ${bar(user.hp, s.maxHp)} ${user.hp}/${s.maxHp}\n` +
    `🔮 MP ${bar(user.mp, s.maxMp)} ${user.mp}/${s.maxMp}\n` +
    `✨ XP ${bar(user.xp, 100)} ${user.xp}/100\n` +
    `🪙 Gold: ${user.gold}\n` +
    `💎 Rubies: ${user.rubies}\n` +
    (jobDone(user)
      ? `🌑 Shadows: ${user.shadows.length}/20\n`
      : `🌑 Shadows: 🔒 Job Change required\n`) +
    `😩 Fatigue: ${user.fatigue}/100\n` +
    '━━━━━━━━━━━━━━━━━━\n' +
    'What will you do, Player?';
}
function playKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'play_status'),
     Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'play_shadows'),
     Markup.button.callback('🛒 Store', 'store_home')],
    [Markup.button.callback('🎒 Equipment', 'play_equip'),
     Markup.button.callback('🏰 Guild', 'play_guild')],
    [Markup.button.callback('
// ===== System Window =====
const questStages = [
  'Push-ups: 0/100',
  'Push-ups: 100/100 ✅\nSit-ups: 0/100',
  'Sit-ups: 100/100 ✅\nSquats: 0/100',
  'Squats: 100/100 ✅\nRun: 0/10km',
  'Run: 10/10km ✅',
  'ALL COMPLETE ✅'
];
function systemText(user) {
  const s = statsOf(user);
  return `[NOTIFICATION]\n━━━━━━━━━━━━━━━\n        STATUS\n━━━━━━━━━━━━━━━\n` +
    `NAME: ${user.username}\n` +
    `LEVEL: ${user.level} / ${levelCapOf(user)}\n` +
    `CLASS: ${user.className}\n` +
    `TITLE: ${titleOf(user)}\n` +
    `HP: ${user.hp} / ${s.maxHp}\n` +
    `MP: ${user.mp} / ${s.maxMp}\n` +
    `FATIGUE: ${user.fatigue}\n━━━━━━━━━━━━━━━\n` +
    `STRENGTH: ${s.atk}      VITALITY: ${s.maxHp}\n` +
    `AGILITY: ${s.agi}      INTELLIGENCE: ${s.int}\n` +
    `SENSE: ${user.sense}${jobDone(user) ? '' : ' 🔒'}\n` +
    `DEFENSE: ${s.def}\n━━━━━━━━━━━━━━━\n` +
    `REMAINING POINTS: ${user.points}\n` +
    `🪙 Gold: ${user.gold}  💎 Rubies: ${user.rubies}  ✨ XP: ${user.xp}/100\n` +
    (user.demonHeart ? '🖤 Demon Heart: ACTIVE\n' : '') +
    `📋 Daily Quest:\n${questStages[Math.min(5, user.questProgress)]}\n` +
    (jobDone(user)
      ? `🌑 Shadows: ${user.shadows.length}/20 (+${shadowPower(user)} ATK)\n`
      : `🌑 Shadows: 🔒 Complete Job Change Quest\n`) +
    `🗝️ Instant Dungeon Keys: ${user.keys}` +
    (user.penaltyOwed ? '\n⚠️ PENALTY QUEST ACTIVE: /penaltyzone' : '');
}
function systemKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📋 Daily Quest', 'sys_quest'),
     Markup.button.callback('💪 Train', 'sys_train')],
    [Markup.button.callback('💥 STR +', 'sys_str'),
     Markup.button.callback('❤️ VIT +', 'sys_vit')],
    [Markup.button.callback('⚡ AGI +', 'sys_agi'),
     Markup.button.callback('🔮 INT +', 'sys_int')],
    [Markup.button.callback('👁️ SENSE +', 'sys_sense'),
     Markup.button.callback('🌀 MP +', 'sys_mp')],
    [Markup.button.callback('🌑 Shadow Army', 'play_shadows'),
     Markup.button.callback('🛒 Store', 'store_home')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'),
     Markup.button.callback('😴 Rest', 'feat_rest')],
    [Markup.button.callback('⚔️ Job Change Quest', 'feat_job'),
     Markup.button.callback('🏜️ Penalty Zone', 'feat_penalty')],
    [Markup.button.callback('❄️ Frost Monarch Quest', 'monarch_start')],
    [Markup.button.callback('⬅️ Back', 'play_menu')]
  ]);
}
bot.command('system', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(systemText(user), systemKeyboard());
});
bot.action('play_status', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(systemText(user), systemKeyboard())
    .catch(() => ctx.reply(systemText(user), systemKeyboard()));
});

// ===== Daily quest & training =====
function resetQuestIfNewDay(user) {
  const today = new Date().toDateString();
  if (user.lastDailyQuest &&
      new Date(user.lastDailyQuest).toDateString() !== today) {
    if (!user.questDone && user.questProgress > 0)
      user.penaltyOwed = true;
    user.questProgress = 0;
    user.questDone = false;
  }
}
bot.action('sys_quest', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  resetQuestIfNewDay(user);
  await user.save();
  return ctx.reply(
    `[NOTIFICATION]\n📋 DAILY QUEST: Path to Strength\n\n` +
    `${questStages[Math.min(5, user.questProgress)]}\n\n` +
    (user.questDone
      ? '✅ Complete for today.'
      : 'Tap 💪 Train to progress. Fail and face the Penalty Zone.'));
});
bot.action('sys_train', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  resetQuestIfNewDay(user);
  if (user.questDone)
    return ctx.reply('[NOTIFICATION]\nDaily quest already complete ✅');
  user.questProgress += 1;
  user.fatigue = Math.min(100, user.fatigue + 5);
  let msg = `[NOTIFICATION]\n💪 Training...\n${questStages[Math.min(5, user.questProgress)]}`;
  if (user.questProgress >= 5) {
    user.questDone = true;
    user.lastDailyQuest = Date.now();
    user.points += 3;
    user.gold += 100;
    msg += `\n\n🎉 DAILY QUEST COMPLETE!\n📊 +3 stat points\n🪙 +100 gold`;
    msg += gainXp(user, 30);
  }
  await user.save();
  return ctx.reply(msg);
});
bot.command('dailyquest', async (ctx) => {
  const user = await getUser(ctx);
  resetQuestIfNewDay(user);
  await user.save();
  return ctx.reply(
    `📋 Daily Quest: ${user.questDone ? 'COMPLETE ✅'
      : user.questProgress + '/5 training'}\nUse /system to train.`);
});
bot.command('daily', async (ctx) => {
  const user = await getUser(ctx);
  const wait = 86400000 - (Date.now() - (user.lastDaily || 0));
  if (wait > 0)
    return ctx.reply(`🎁 Daily already claimed. Come back in ${Math.ceil(wait / 3600000)}h.`);
  user.lastDaily = Date.now();
  user.gold += 200;
  user.potions += 1;
  const xpMsg = gainXp(user, 20);
  await user.save();
  return ctx.reply(`🎁 Daily reward!\n🪙 +200 gold\n🧪 +1 Potion\n✨ +20 XP${xpMsg}`);
});

// ===== Stat allocation =====
async function allocate(ctx, type) {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  if (type === 'sense' && !jobDone(user))
    return ctx.reply('[NOTIFICATION]\n👁️ Sense is locked.\nComplete the Job Change Quest to unlock shadow extraction.');
  if (user.points <= 0)
    return ctx.reply('[NOTIFICATION]\nNo stat points available.\nLevel up (+5) or complete the daily quest (+3).');
  user.points -= 1;
  let msg = '';
  if (type === 'str') { user.attack += 2; msg = `💥 Strength increased!\nATK: ${statsOf(user).atk}`; }
  if (type === 'vit') { user.maxHp += 20; user.hp += 20; msg = `❤️ Vitality increased!\nMax HP: ${statsOf(user).maxHp}`; }
  if (type === 'agi') { user.agility += 1; msg = `⚡ Agility increased!\nAGI: ${statsOf(user).agi} (dodge ${dodgeChance(user)}%)`; }
  if (type === 'int') { user.maxMp += 10; user.mp += 10; msg = `🔮 Intelligence increased!\nMax MP: ${statsOf(user).maxMp}`; }
  if (type === 'mp')  { user.maxMp += 15; user.mp += 15; msg = `🌀 MP increased!\nMax MP: ${statsOf(user).maxMp}`; }
  if (type === 'sense') { user.sense += 1; msg = `👁️ Sense increased!\nSense: ${user.sense} (extraction ${Math.min(75, 45 + user.sense)}%)`; }
  await user.save();
  return ctx.reply(`[NOTIFICATION]\n${msg}\n📊 Points left: ${user.points}`);
}
for (const t of ['str','vit','agi','int','sense','mp'])
  bot.action('sys_' + t, ctx => allocate(ctx, t));

// ===== Rest / fatigue / heal =====
async function doRest(ctx) {
  const user = await getUser(ctx);
  const wait = 3600000 - (Date.now() - (user.lastRest || 0));
  if (wait > 0)
    return ctx.reply(`😴 You rested recently. Rest again in ${Math.ceil(wait / 60000)} minutes.`);
  const s = statsOf(user);
  user.fatigue = 0;
  user.lastRest = Date.now();
  user.hp = Math.min(s.maxHp, user.hp + Math.floor(s.maxHp / 2));
  user.mp = s.maxMp;
  await user.save();
  return ctx.reply('[NOTIFICATION]\n😴 You rested.\nFatigue: 0\n❤️ HP restored by 50%\n🔮 MP fully restored');
}
bot.command('rest', doRest);
bot.action('feat_rest', async (ctx) => {
  await ctx.answerCbQuery(); return doRest(ctx);
});
bot.command('heal', async (ctx) => {
  const user = await getUser(ctx);
  const s = statsOf(user);
  if (user.potions <= 0)
    return ctx.reply('🧪 No potions left. Buy some in /store or rest at the Town Inn.');
  if (user.hp >= s.maxHp && user.mp >= s.maxMp)
    return ctx.reply('You are already full!');
  user.potions -= 1;
  user.hp = Math.min(s.maxHp, user.hp + 50);
  user.mp = Math.min(s.maxMp, user.mp + 30);
  await user.save();
  return ctx.reply(`🧪 Used a potion. +50 HP, +30 MP\n❤️ HP: ${user.hp}/${s.maxHp}\n🔮 MP: ${user.mp}/${s.maxMp}\n🧪 Potions left: ${user.potions}`);
});
// ===== Unified Store =====
function storeHomeText(user) {
  return `🛒 *STORE*\n┈┈┈┈┈┈┈┈┈┈\n` +
    `🪙 Gold: *${user.gold}*  💎 Rubies: *${user.rubies}*\n\n` +
    `🧪 *Potions*: healing, mana, elixirs\n` +
    `📦 *Items*: potion, dungeon key, elixir\n` +
    `💎 *Ruby Equipment*: premium gear, rubies only\n\n` +
    `Tap a category:`;
}
function storeHomeKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🧪 Potions', 'store_potions'),
     Markup.button.callback('📦 Items', 'store_items')],
    [Markup.button.callback('💎 Ruby Equipment', 'store_ruby')],
    [Markup.button.callback('⬅️ Back', 'play_menu')]
  ]);
}
async function showStore(ctx) {
  const user = await getUser(ctx);
  return ctx.reply(storeHomeText(user), {
    parse_mode: 'Markdown', ...storeHomeKeyboard() });
}
bot.command(['store', 'shop', 'potions', 'potionsshop'], showStore);
bot.action('store_home', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(storeHomeText(user), {
    parse_mode: 'Markdown', ...storeHomeKeyboard() })
    .catch(() => showStore(ctx));
});
bot.action('feat_shop', async (ctx) => {
  await ctx.answerCbQuery(); return showStore(ctx);
});

// --- Potions category ---
bot.action('store_potions', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  let text = '┏━━━━━━━━━━━━━━┓\n┃  🧪 *POTIONS* 🧪\n┗━━━━━━━━━━━━━━┛\n\n' +
    `🪙 Gold: *${user.gold}*\n`;
  for (const cat of Object.values(potionShop)) {
    text += `\n${cat.title}\n`;
    cat.items.forEach(i =>
      text += `   ${stars(i[1])} *${i[0]}* · _${i[2]}_ · 🪙${i[3]}\n`);
  }
  text += '\n🔎 _Tap category to buy_';
  return ctx.editMessageText(text, {
    parse_mode: 'Markdown',
    ...Markup.inlineKeyboard([
      [Markup.button.callback('❤️ Healing', 'pshop_healing'),
       Markup.button.callback('💙 Mana', 'pshop_mana')],
      [Markup.button.callback('✨ Elixirs', 'pshop_elixirs')],
      [Markup.button.callback('⬅️ Store', 'store_home')]
    ])
  }).catch(() => {});
});
bot.action(/^pshop_(healing|mana|elixirs)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const cat = potionShop[ctx.match[1]];
  let text = `🧪 *POTIONS*\n\n${cat.title}\n🪙 Gold: *${user.gold}*\n\n`;
  const rows = cat.items.map(i => {
    text += `${stars(i[1])} *${i[0]}* · _${i[2]}_ · 🪙${i[3]}\n`;
    return [Markup.button.callback(
      `🛒 Buy ${i[0]} · 🪙${i[3]}`, 'pbuy_' + allPotions.indexOf(i))];
  });
  rows.push([Markup.button.callback('⬅️ All Potions', 'store_potions')]);
  return ctx.editMessageText(text, {
    parse_mode: 'Markdown', ...Markup.inlineKeyboard(rows) }).catch(() => {});
});
bot.action(/^pbuy_(\d+)$/, async (ctx) => {
  const user = await getUser(ctx);
  const item = allPotions[Number(ctx.match[1])];
  if (!item) return ctx.answerCbQuery('Item not found');
  if (user.gold < item[3])
    return ctx.answerCbQuery('Not enough gold!', { show_alert: true });
  user.gold -= item[3];
  addItem(user, item[0], 1);
  await user.save();
  await ctx.answerCbQuery('Bought ' + item[0] + '!');
  return ctx.reply(
    `🛒 Bought *${item[0]}* x1\n🪙 Gold left: *${user.gold}*\n\nUse it with: \`/use ${item[0]}\``,
    { parse_mode: 'Markdown' });
});

// --- Items category (old System Shop) ---
const storeItems = {
  potion: { price: 100, label: '🧪 Potion · 100 gold' },
  key:    { price: 500, label: '🗝️ Instant Dungeon Key · 500 gold' },
  weapon: { price: 800, label: '⚔️ Random Equipment · 800 gold' },
  elixir: { price: 1000, label: '❤️ Vitality Elixir (+20 Max HP) · 1000 gold' }
};
bot.action('store_items', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const text = `[STORE · ITEMS]\n🪙 Gold: ${user.gold}\n\n` +
    `🧪 Potion: 100 gold (you have ${user.potions})\n` +
    `🗝️ Instant Dungeon Key: 
// ===== Town =====
function townKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🏨 Inn', 'town_inn'),
     Markup.button.callback('🏥 Hospital', 'town_hospital')],
    [Markup.button.callback('⚔️ Guild', 'play_guild'),
     Markup.button.callback('🛒 Store', 'store_home')],
    [Markup.button.callback('🎒 Equipment', 'play_equip'),
     Markup.button.callback('🍺 Tavern', 'town_tavern')],
    [Markup.button.callback('🏋️ Training', 'play_status'),
     Markup.button.callback('⛪ Temple', 'town_temple')],
    [Markup.button.callback('🚪 Leave Town', 'town_leave')],
    [Markup.button.callback('⬅️ Back', 'play_menu')]
  ]);
}
function townText(user) {
  const s = statsOf(user);
  return `🏰 *Aurelia Town*\n\nWelcome, *${user.username}*. Where would you like to go?\n\n` +
    `❤️ HP: *${user.hp}/${s.maxHp}* · 🔮 MP: *${user.mp}/${s.maxMp}*\n🪙 Gold: *${user.gold}*`;
}
const backTown = () => Markup.inlineKeyboard([
  [Markup.button.callback('⬅️ Back to Town', 'town_home')]]);

bot.command(['town', 'travel'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(townText(user),
    { parse_mode: 'Markdown', ...townKeyboard() });
});
bot.action('town_home', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(townText(user),
    { parse_mode: 'Markdown', ...townKeyboard() })
    .catch(() => ctx.reply(townText(user),
      { parse_mode: 'Markdown', ...townKeyboard() }));
});
bot.action('town_inn', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(
    `🏨 *Inn*\n\nRest to fully restore HP and MP.\nCost: *20 Gold*\nYour gold: *${user.gold}*`,
    { parse_mode: 'Markdown', ...Markup.inlineKeyboard([
      [Markup.button.callback('🛏️ Rest (20 Gold)', 'inn_rest')],
      [Markup.button.callback('⬅️ Back to Town', 'town_home')]]) })
    .catch(() => {});
});
bot.action('inn_rest', async (ctx) => {
  const user = await getUser(ctx);
  const s = statsOf(user);
  if (user.hp >= s.maxHp && user.mp >= s.maxMp)
    return ctx.answerCbQuery('You are already full!', { show_alert: true });
  if (user.gold < 20)
    return ctx.answerCbQuery('Not enough gold!', { show_alert: true });
  user.gold -= 20; user.hp = s.maxHp; user.mp = s.maxMp;
  user.fatigue = 0;
  await user.save();
  await ctx.answerCbQuery('You rested well!');
  return ctx.editMessageText(
    `🛏️ *You rested at the Inn.*\n\n❤️ HP: *${user.hp}/${s.maxHp}*\n🔮 MP: *${user.mp}/${s.maxMp}*\n🪙 Gold: *${user.gold}*`,
    { parse_mode: 'Markdown', ...backTown() }).catch(() => {});
});
bot.action('town_hospital', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const s = statsOf(user);
  return
// ===== Hunt =====
const monsters = [
  { name: 'Slime', hp: 40, atk: 6, xp: 25, gold: 30, lv: 1 },
  { name: 'Goblin', hp: 60, atk: 9, xp: 35, gold: 45, lv: 2 },
  { name: 'Dark Wolf', hp: 80, atk: 12, xp: 50, gold: 60, lv: 3 },
  { name: 'Skeleton Soldier', hp: 110, atk: 15, xp: 70, gold: 90, lv: 5 },
  { name: 'Orc Warrior', hp: 150, atk: 19, xp: 95, gold: 130, lv: 7 },
  { name: 'Stone Golem', hp: 220, atk: 24, xp: 130, gold: 180, lv: 10 }
];
bot.command('hunt', async (ctx) => {
  const user = await getUser(ctx);
  if (!requireClass(ctx, user)) return;
  const m = monsters[Math.floor(Math.random() * monsters.length)];
  const f = startFight(ctx, user, {
    prefix: 'hunt', enemy: m.name, enemyLv: m.lv,
    enemyHp: m.hp, enemyMaxHp: m.hp, atk: m.atk,
    xp: m.xp, gold: m.gold,
    header: `⚔️ *BATTLE* ⚔️\n\nA wild Lv.${m.lv} *${m.name}* appeared!`,
    runText: '🏃 You ran away safely.',
    deathText: '💀 You were defeated and crawled back with 1 HP.\nUse /heal'
  });
  return ctx.reply(
    fightText(user, f, [`⚔️ A wild *${m.name}* appeared!`]),
    { parse_mode: 'Markdown', ...fightKeyboard(user, 'hunt') });
});
for (const a of ['attack', 'skill', 'defend', 'potion', 'run'])
  bot.action('hunt_' + a, ctx => battleMove(ctx, a,
    async (user, f, log) => {
      user.hp = f.hp; user.mp = f.mp;
      user.gold
// ===== Story =====
const storyChapters = [
  { title: 'The Weakest Hunter', minLevel: 1, xp: 50, gold: 100,
    text: 'You enter the double dungeon. The statues are watching. Survive, and the System will choose you.' },
  { title: 'The System', minLevel: 3, xp: 80, gold: 150,
    text: 'A blue window appears before your eyes. Daily quests. Penalty zones. This is only the beginning.' },
  { title: 'Job Change', minLevel: 10, xp: 150, gold: 300,
    text: 'The knights await in the castle. Defeat Igris and claim a hidden class.' },
  { title: 'The Demon Castle', minLevel: 18, xp: 250, gold: 500,
    text: 'Flames consume the Demon Castle. Baran, the Demon Monarch, waits on his throne.' },
  { title: 'Jeju Island', minLevel: 28, xp: 400, gold: 800,
    text: 'Ants have taken Jeju Island. The Ant King is hunting S-Rank hunters.' },
  { title: 'The Monarchs War', minLevel: 40, xp: 700, gold: 1500,
    text: 'The Monarchs have come for Earth. You are no longer the weakest. You are the Shadow Monarch.' }
];
function storyText(user) {
  return `📖 *STORY*\n\n⭐ Your level: *${user.level}*\n` +
    `Chapters cleared: *${user.storyProgress}/${storyChapters.length}*\n\n` +
    storyChapters.map((c, i) => {
      const done = i < user.storyProgress;
      const locked = user.level < c.minLevel;
      return `${done ? '✅' : locked ? '🔒' : '▶️'} Ch.${i + 1} *${c.title}* (Lv.${c.minLevel}+)`;
    }).join('\n');
}
function storyKeyboard(user) {
  const rows = storyChapters.map((c, i) =>
    [Markup.button.callback(
      `${i < user.storyProgress ? '✅' : user.level < c.minLevel ? '🔒' : '▶️'} Ch.${i + 1} ${c.title}`,
      'story_' + i)]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return Markup.inlineKeyboard(rows);
}
bot.command('story', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(storyText(user),
    { parse_mode: 'Markdown', ...storyKeyboard(user) });
});
bot.action('menu_story', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(storyText(user),
    { parse_mode: 'Markdown', ...storyKeyboard(user) }).catch(() => {});
});
storyChapters.forEach((c, i) => {
  bot.action('story_' + i, async (ctx) => {
    await ctx.answerCbQuery();
    const user = await getUser(ctx);
    if (user.level < c.minLevel)
      return ctx.reply(`🔒 Chapter ${i + 1} requires Lv.${c.minLevel}+. You are Lv.${user.level}.`);
    if (i > user.storyProgress)
      return ctx.reply(`🔒 Clear Chapter ${user.storyProgress + 1} first.`);
    const firstClear = i === user.storyProgress;
    let reward = '';
    if (firstClear) {
      user.storyProgress += 1;
      user.gold += c.gold;
      const xpMsg = gainXp(user, c.xp);
      reward = `\n\n🎉 *Chapter Cleared!*\n✨ +${c.xp} XP${xpMsg}\n🪙 +${c.gold} gold`;
      await user.save();
    }
    return ctx.editMessageText(
      `📖 *Chapter ${i + 1}: ${c.title}*\n\n${c.text}${reward}`,
      { parse_mode: 'Markdown', ...Markup.inlineKeyboard([
        [Markup.button.callback('⬅️ Chapters', 'menu_story')]]) })
      .catch(() => {});
  });
});

// ===== Job Change Quest =====
const jobBosses = [
  { name: 'Knight', hp: 250, atk: 22, lv: 12 },
  { name: 'Mage', hp: 300, atk: 26, lv: 14 },
  { name: 'Igris the Bloodred', hp: 450, atk: 32, lv: 18 }
];
function jobText(user) {
  if (jobDone(user))
    return `[NOTIFICATION]\n✅ Job Change complete.\nClass: ${user.className}\n🌑 Shadow extraction unlocked.`;
  if (user.level < 10)
    return `[NOTIFICATION]\n⚔️ JOB CHANGE QUEST\n\nReach Lv.10 to unlock.\nYour level: ${user.level}`;
  return `[NOTIFICATION]\n⚔️ JOB CHANGE QUEST\n\n` +
    `Wave ${user.jobWave + 1}/3: ${jobBosses[user.jobWave].name}\n` +
    `Clear all 3 waves to claim a hidden class.\n` +
    `❤️ HP: ${user.hp}/${statsOf(user).maxHp}`;
}
function jobKeyboard(user) {
  if (jobDone(user) || user.level < 10)
    return Markup.inlineKeyboard([
      [Markup.button.callback('⬅️ Back', 'play_menu')]]);
  return Markup.inlineKeyboard([
    [Markup.button.callback(
      `⚔️ Fight ${jobBosses[user.jobWave].name}`, 'job_start')],
    [Markup.button.callback('⬅️ Back', 'play_menu')]
  ]);
}
bot.command('jobchange', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(jobText(user), jobKeyboard(user));
});
bot.action('feat_job', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(jobText(user), jobKeyboard(user))
    .catch(() => ctx.reply(jobText(user), jobKeyboard(user)));
});
bot.action('job_start', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  if (!requireClass(ctx, user)) return;
  if (jobDone(user) || user.level < 10) return;
  const b = jobBosses[user.jobWave];
  const f = startFight(ctx, user, {
    prefix: 'job', enemy: b.name, enemyLv: b.lv,
    enemyHp: b.hp, enemyMaxHp: b.hp, atk: b.atk,
    header: `⚔️ *JOB CHANGE · Wave ${user.jobWave + 1}/3*\n\nLv.${b.lv} *${b.name}* draws his blade!`,
    runText: '🏃 You retreated from the Job Change Quest.',
    deathText: '💀 You fell in the Job Change Quest. Heal and try again.'
  });
  return ctx.editMessageText(
    fightText(user, f, [`⚔️ Lv.${b.lv} *${b.name}* appears!`]),
    { parse_mode: 'Markdown', ...fightKeyboard(user, 'job') })
    .catch(() => {});
});
for (const a of ['attack', 'skill', 'defend', 'potion', 'run'])
  bot.action('job_' + a, ctx => battleMove(ctx, a,
    async (user, f, log) => {
      user.hp = f.hp; user.mp = f.mp;
      user.jobWave += 1;
      if (user.jobWave < 3) {
        await user.save();
        return `${log.join('\n')}\n\n🏆 Wave ${user.jobWave}/3 cleared!\n` +
          `Next: ${jobBosses[user.jobWave].name}\nUse /jobchange to continue.`;
      }
      user.className = user.sense >= 10 ? 'Shadow Monarch' : 'Necromancer';
      user.maxMp += 50; user.mp += 50;
      user.attack += 15;
      const xpMsg = gainXp(user, 300);
      await user.save();
      return `${log.join('\n')}\n\n` +
        `[NOTIFICATION]\n🎉 JOB CHANGE COMPLETE!\n` +
        `Hidden class acquired: *${user.className}*\n` +
        `✨ Skill: ${skills[user.className].name}\n` +
        `🌑 Shadow extraction unlocked. Sense stat unlocked.\n` +
        `⚔️ +15 ATK · 🔮 +50 Max MP\n✨ +300 XP${xpMsg}`;
    }));

// ===== Shadow Army & ARISE =====
const shadowGrades = lv =>
  lv >= 30 ? 'General' : lv >= 20 ? 'Knight'
  : lv >= 10 ? 'El
// ===== Instant Dungeon =====
const instantMonsters = [
  { name: 'Steel-Fanged Lycan', hp: 160, atk: 20, xp: 90, gold: 140, lv: 8 },
  { name: 'Razor-Clawed Briga', hp: 220, atk: 25, xp: 130, gold: 200, lv: 11 },
  { name: 'Kasaka', hp: 380, atk: 34, xp: 240, gold: 450, lv: 16 }
];
function keyText(user) {
  return `[NOTIFICATION]\n🗝️ INSTANT DUNGEON\n\n` +
    `Keys: ${user.keys}\n` +
    `3 waves. Kasaka waits at the end.\n` +
    `❤️ HP: ${user.hp}/${statsOf(user).maxHp}`;
}
function keyKeyboard(user) {
  const rows = [];
  if (user.keys > 0)
    rows.push([Markup.button.callback('🗝️ Use Key & Enter', 'key_start')]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return Markup.inlineKeyboard(rows);
}
bot.command(['keydungeon', 'instantdungeon'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(keyText(user), keyKeyboard(user));
});
bot.action('feat_key', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(keyText(user), keyKeyboard(user))
    .catch(() => ctx.reply(keyText(user), keyKeyboard(user)));
});
function spawnInstant(ctx, user, wave, hp, mp) {
  const m = instantMonsters[wave];
  const f = startFight(ctx, user, {
    prefix: 'instant', enemy: m.name, enemyLv: m.lv,
    enemyHp: m.hp, enemyMaxHp: m.hp, atk: m.atk,
    xp: m.xp, gold: m.gold, wave,
    header: `🗝️ *INSTANT DUNGEON · Wave ${wave + 1}/3*\n\nLv.${m.lv} *${m.name}* lunges at you!`,
    runText: '🏃 You escaped the Instant Dungeon. The key is lost.',
    deathText: '💀 You were defeated in the Instant Dungeon. The key is lost.'
  });
  if (hp !== undefined) { f.hp = hp; f.mp = mp; }
  return f;
}
bot.action('key_start', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  if (!requireClass(ctx, user)) return;
  if (user.keys <= 0) return ctx.reply('🗝️ No keys. Buy one in /store');
  user.keys -= 1;
  await user.save();
  const f = spawnInstant(ctx, user, 0);
  return ctx.editMessageText(
    fightText(user, f, [`🗝️ Lv.${f.enemyLv} *${f.enemy}* appears!`]),
    { parse_mode: 'Markdown', ...fightKeyboard(user, 'instant') })
    .catch(() => {});
});
for (const a of ['attack', 'skill', 'defend', 'potion', 'run'])
  bot.action('instant_' + a, ctx => battleMove(ctx, a,
    async (user, f, log) => {
      user.gold += f.gold;
      const xpMsg = gainXp(user, f.xp);
      const drop = dropMaterial(user);
      if (f.wave < 2) {
        const hp = f.hp, mp = f.mp;
        Object.assign(f, spawnInstant(ctx, user, f.wave + 1, hp, mp));
        user.hp = hp; user.mp = mp;
        await user.save();
        log.push(`🏆 Wave ${f.wave}/3 cleared! ✨ +${f.xp} XP${xpMsg} 🪙 +${f.gold}${drop}`);
        log.push(`🗝️ Wave ${f.wave + 1}: Lv.${f.enemyLv} *${f.enemy}* appears!`);
        return 'continue';
      }
      user.hp = f.hp; user.mp = f.mp;
      let gearMsg = '';
      if (!user.bag.includes('kasaka_fang')) {
        user.bag.push('kasaka_fang');
        gearMsg = `\n🐍 You obtained ${EQUIP_CATALOG.kasaka_fang.name}!`;
      }
      await user.save();
      return `${log.join('\n')}\n\n🏆 *Instant Dungeon Cleared!*\n` +
        `✨ +${f.xp} XP${xpMsg}\n🪙 +${f.gold} gold${drop}${gearMsg}`;
    }));

// ===== Penalty Zone =====
const penaltyMonsters = [
  { name: 'Poisonous Centipede', hp: 140, atk: 18, xp: 80, gold: 0, lv: 7 },
  { name: 'Desert Scorpion', hp: 190, atk: 23, xp: 110, gold: 0, lv: 10 },
  { name: 'Giant Sand Worm', hp: 300, atk: 30, xp: 180, gold: 0, lv: 14 }
];
function penaltyText(user) {
  return `[NOTIFICATION]\n🏜️ PENALTY ZONE\n\n` +
    (
// ===== Guilds =====
const Guild = mongoose.model('Guild', new mongoose.Schema({
  name: { type: String, unique: true },
  leaderId: Number,
  members: { type: [Number], default: [] },
  treasury: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
}));

async function guildText(user) {
  if (!user.guild)
    return `🏰 *GUILD*\n\nYou are not in a guild.\n\n` +
      `Create one: \`/createguild <name>\` (500 gold)\n` +
      `Join one: \`/joinguild <name>\``;
  const guild = await Guild.findOne({ name: user.guild });
  if (!guild) return `🏰 *GUILD*\n\nYour guild no longer exists.`;
  return `🏰 *${guild.name}*\n\n` +
    `👑 Leader: ${guild.leaderId === user.telegramId ? 'You' : guild.leaderId}\n` +
    `👥 Members: *${guild.members.length}*\n` +
    `💰 Treasury: *${guild.treasury} gold*\n\n` +
    `Donate: \`/donate <amount>\`\nLeave: \`/leaveguild\``;
}
bot.command('guild', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(await guildText(user), { parse_mode: 'Markdown' });
});
bot.action('play_guild', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const text = await guildText(user);
  return ctx.editMessageText(text, {
    parse_mode: 'Markdown',
    ...Markup.inlineKeyboard([
      [Markup.button.callback('⬅️ Back', 'play_menu')]])
  }).catch(() => ctx.reply(text, { parse_mode: 'Markdown' }));
});
bot.command('createguild', async (ctx) => {
  const user = await getUser(ctx);
  const name = ctx.message.text.split(' ').slice(1).join(' ').trim();
  if (!name) return ctx.reply('Use: /createguild Shadow Army (500 gold)');
  if (user.guild) return ctx.reply('You are already in a guild. /leaveguild first.');
  if (user.gold < 500) return ctx.reply('🪙 Creating a guild costs 500 gold.');
  if (await Guild.findOne({ name })) return ctx.reply('That guild name is taken.');
  user.gold -= 500;
  user.guild = name;
  await Guild.create({
    name, leaderId: user.telegramId, members: [user.telegramId] });
  await user.save();
  return ctx.reply(`🏰 Guild created: *${name}*\n👑 You are the leader.`,
    { parse_mode: 'Markdown' });
});
bot.command('joinguild', async (ctx) => {
  const user = await getUser(ctx);
  const name = ctx.message.text.split(' ').slice(1).join(' ').trim();
  if (!name) return ctx.reply('Use: /joinguild Shadow Army');
  if (user.guild) return ctx.reply('You are already in a guild. /leaveguild first.');
  const guild = await Guild.findOne({ name });
  if (!guild) return ctx.reply('No guild with that name.');
  guild.members.push(user.telegramId);
  user.guild = name;
  await guild.save();
  await user.save();
  return ctx.reply(`🏰 You joined *${name}*! Members: ${guild.members.length}`,
    { parse_mode: 'Markdown' });
});
bot.command('leaveguild', async (ctx) => {
  const user = await getUser(ctx);
  if (!user.guild) return ctx.reply('You are not in a guild.');
  const guild = await Guild.findOne({ name: user.guild });
  if (guild) {
    guild.members = guild.members.filter(id => id !== user.telegramId);
    if (guild.leaderId === user.telegramId)
      guild.leaderId = guild.members[0] || null;
    if (guild.members.length) await guild.save();
    else await Guild.deleteOne({ _id: guild._id });
  }
  const name = user.guild;
  user.guild = null;
  await user.save();
  return ctx.reply(`🏰 You left ${name}.`);
});
bot.command('donate', async (ctx) => {
  const user = await getUser(ctx);
  const amount = parseInt(ctx.message.text.split(' ')[1]);
  if (!user.guild) return ctx.reply('Join a guild first.');
  if (!amount || amount <= 0) return ctx.reply('Use: /donate 100');
  if (user.gold < amount) return ctx.reply('🪙 Not enough gold.');
  const guild = await Guild.findOne({ name: user.guild });
  if (!guild) return ctx.reply('Guild not found.');
  user.gold -= amount;
  guild.treasury += amount;
  await user.save();
  await guild.save();
  return ctx.reply(
    `💰 Donated ${amount} gold to ${guild.name}.\nTreasury: ${guild.treasury} gold`);
});

// ===== Leaderboard =====
bot.command(['leaderboard', 'top', 'rank'], async (ctx) => {
  const users = await Player.find()
    .sort({ level: -1, xp: -1 }).limit(10);
  if (!users.length) return ctx.reply('No hunters yet.');
  const medals = ['🥇', '🥈', '🥉'];
  const lines = users.map((u, i) =>
    `${medals[i] || `${i + 1}.`} *${u.username}* · Lv.${u.level} ${u.className}`);
  return ctx.reply(`🏆 *TOP HUNTERS*\n\n${lines.join('\n')}`,
    { parse_mode: 'Markdown' });
});

// ===== PvP (reply to a message with /pvp) =====
bot.command('pvp', async (ctx) => {
  const user = await getUser(ctx);
  if (!requireClass(ctx, user)) return;
  const target = ctx.message.reply_to_message?.from;
  if (!target)
    return ctx.reply('⚔️ Reply to another hunter\'s message with /pvp to challenge them.');
  if (target.id === ctx.from.id)
    return ctx.reply('You cannot fight yourself.');
  if (target.is_bot) return ctx.reply('You cannot fight a bot.');
  const enemy = await Player.findOne({ telegramId: target.id });
  if (!enemy || enemy.className === 'None')
    return ctx.reply('That hunter has not started yet. Tell them to /start');

  const a = statsOf(user), b = statsOf(enemy);
  let hpA = a.maxHp, hpB = b.maxHp;
  const log = [`⚔️ *${user.username}* Lv.${user.level} vs *${enemy.username}* Lv.${enemy.level}\n`];
  for (let round = 1; round <= 20 && hpA > 0 && hpB > 0; round++) {
    const dmgA = Math.max(1, a.atk + Math.floor(Math.random() * 10)
      - Math.floor(b.def / 2));
    hpB -= dmgA;
    log.push(`R${round}: ${user.username} hits for *${dmgA}* (${Math.max(0, hpB)} HP left)`);
    if (hpB <= 0) break;
    const dmgB = Math.max(1, b.atk + Math.floor(Math.random() * 10)
      - Math.floor(a.def / 2));
    hpA -= dmgB;
    log.push(`R${round}: ${enemy.username} hits for *${dmgB}* (${Math.max(0, hpA)} HP left)`);
  }
  const userWon = hpB <= 0 || hpA > hpB;
  const winner = userWon ? user : enemy;
  const loser = userWon ? enemy : user;
  const reward = Math.min(200, Math.max(0, loser.gold));
  winner.gold += reward;
  loser.gold -= reward;
  const xpMsg = gainXp(winner, 40);
  await winner.save();
  await loser.save();
  log.push(`\n🏆 *${winner.username} wins!*\n🪙 +${reward} gold stolen\n✨ +40 XP${xpMsg}`);
  return ctx.reply(log.join('\n'), { parse_mode: 'Markdown' });
});

//