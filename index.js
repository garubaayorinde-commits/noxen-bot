require('dotenv').config();
const { Telegraf, Markup } = require('telegraf');
const mongoose = require('mongoose');

const bot = new Telegraf(process.env.BOT_TOKEN);
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(e => console.error('MongoDB error', e));

const playerSchema = new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  username: String,
  className: { type: String, default: 'None' },
  level: { type: Number, default: 1 },
  xp: { type: Number, default: 0 },
  hp: { type: Number, default: 100 },
  maxHp: { type: Number, default: 100 },
  mp: { type: Number, default: 50 },
  maxMp: { type: Number, default: 50 },
  attack: { type: Number, default: 10 },
  agility: { type: Number, default: 0 },
  sense: { type: Number, default: 0 },
  points: { type: Number, default: 0 },
  gold: { type: Number, default: 100 },
  rubies: { type: Number, default: 0 },
  potions: { type: Number, default: 3 },
  keys: { type: Number, default: 1 },
  fatigue: { type: Number, default: 0 },
  inventory: { type: Map, of: Number, default: {} },
  bag: { type: [String], default: [] },
  equipment: {
    weapon: { type: String, default: null },
    armor: { type: String, default: null },
    accessory: { type: String, default: null }
  },
  starterClaimed: { type: Boolean, default: false },
  shadows: { type: [String], default: [] },
  jobWave: { type: Number, default: 0 },
  storyProgress: { type: Number, default: 0 },
  monarchStage: { type: Number, default: 0 },
  demonHeart: { type: Boolean, default: false },
  questProgress: { type: Number, default: 0 },
  questDone: { type: Boolean, default: false },
  lastDailyQuest: { type: Number, default: 0 },
  lastDaily: { type: Number, default: 0 },
  lastRest: { type: Number, default: 0 },
  penaltyOwed: { type: Boolean, default: false },
  dungeonBest: { type: Object, default: {} },
  guild: { type: String, default: null }
});
const Player = mongoose.model('Player', playerSchema);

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
function bar(cur, max, len = 10) {
  const filled = Math.max(0, Math.min(len,
    Math.round((cur / Math.max(1, max)) * len)));
  return '█'.repeat(filled) + '░'.repeat(len - filled);
}
function stars(n) {
  return '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
}
function jobDone(user) {
  return user.className === 'Necromancer' ||
    user.className === 'Shadow Monarch';
}
function levelCapOf(user) {
  return jobDone(user) ? 100 : 50;
}
function titleOf(user) {
  if (user.monarchStage >= 3) return 'Frost Monarch Slayer';
  if (user.className === 'Shadow Monarch') return 'Monarch Candidate';
  if (jobDone(user)) return "Shadow Monarch's Heir";
  if (user.level >= 20) return 'One Who Overcame Adversity';
  if (user.level >= 10) return 'Wolf Assassin';
  return 'Weakest Hunter';
}
function gainXp(user, amount) {
  if (user.level >= levelCapOf(user)) return '';
  user.xp += amount;
  let msg = '';
  while (user.xp >= 100 && user.level < levelCapOf(user)) {
    user.xp -= 100;
    user.level += 1;
    user.points += 5;
    user.maxHp += 20;
    user.maxMp += 10;
    user.attack += 3;
    user.hp = user.maxHp;
    user.mp = user.maxMp;
    msg += '\n🎉 LEVEL UP! Lv.' + user.level +
      '\n📊 +5 stat points';
  }
  return msg;
}
const classes = {
  Warrior:  { hp: 140, mp: 40, atk: 18, weapon: 'Iron Sword' },
  Mage:     { hp: 90,  mp: 90, atk: 14, weapon: 'Apprentice Staff' },
  Assassin: { hp: 110, mp: 60, atk: 17, weapon: 'Twin Daggers' },
  Archer:   { hp: 115, mp: 55, atk: 16, weapon: 'Hunting Bow' },
  Tank:     { hp: 180, mp: 35, atk: 13, weapon: 'Tower Shield' },
  Healer:   { hp: 105, mp: 80, atk: 12, weapon: 'Holy Mace' }
};
const skills = {
  Warrior:  { name: 'Power Slash', mp: 15, mult: 1.8 },
  Mage:     { name: 'Fireball', mp: 20, mult: 2.1 },
  Assassin: { name: 'Shadow Step', mp: 15, mult: 1.9 },
  Archer:   { name: 'Piercing Arrow', mp: 15, mult: 1.8 },
  Tank:     { name: 'Shield Bash', mp: 12, mult: 1.5 },
  Healer:   { name: 'Holy Smite', mp: 15, mult: 1.6 },
  Necromancer:      { name: 'Shadow Strike', mp: 20, mult: 2.2 },
  'Shadow Monarch': { name: "Monarch's Domain", mp: 35, mult: 3.0 },
  None:     { name: 'Strike', mp: 0, mult: 1 }
};
const EQUIP_CATALOG = {
  rusty_dagger: { name: '🗡️ Rusty Dagger', slot: 'weapon', atk: 5, stars: 1 },
  knight_killer: { name: '🗡️ Knight Killer', slot: 'weapon', atk: 25, stars: 3, rubies: 50 },
  kasaka_fang: { name: "🐍 Kasaka's Venom Fang", slot: 'weapon', atk: 40, stars: 4, rubies: 120 },
  demon_king_dagger: { name: "🔥 Demon King's Dagger", slot: 'weapon', atk: 80, stars: 5, rubies: 300 },
  worn_armor: { name: '🛡️ Worn Armor', slot: 'armor', def: 5, hp: 20, stars: 1 },
  knight_armor: { name: '🛡️ Knight Armor', slot: 'armor', def: 25, hp: 100, stars: 3, rubies: 60 },
  demon_armor: { name: '🔥 Demon Monarch Armor', slot: 'armor', def: 60, hp: 300, stars: 5, rubies: 250 },
  assassin_ring: { name: '💍 Assassin Ring', slot: 'accessory', agi: 15, stars: 2 },
  monarch_earring: { name: '👑 Monarch Earring', slot: 'accessory', int: 30, mp: 100, stars: 4, rubies: 150 }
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
function dodgeChance(user) {
  return Math.min(30, statsOf(user).agi * 2);
}
function damageTaken(user, raw, defending) {
  let dmg = Math.max(1, raw - Math.floor(statsOf(user).def / 2));
  if (defending) dmg = Math.max(1, Math.floor(dmg * 0.3));
  return dmg;
}
function playerDamage(user, mult) {
  mult = mult || 1;
  let dmg = Math.floor(statsOf(user).atk * mult) +
    Math.floor(Math.random() * 8);
  const crit = Math.random() < 0.15;
  if (crit) dmg = Math.floor(dmg * 1.7);
  return { dmg, crit };
}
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
function addItem(user, name, qty) {
  qty = qty || 1;
  if (!user.inventory) user.inventory = new Map();
  user.inventory.set(name, (user.inventory.get(name) || 0) + qty);
  user.markModified('inventory');
}
function removeItem(user, name, qty) {
  qty = qty || 1;
  const have = user.inventory ? (user.inventory.get(name) || 0) : 0;
  if (have < qty) return false;
  if (have === qty) user.inventory.delete(name);
  else user.inventory.set(name, have - qty);
  user.markModified('inventory');
  return true;
}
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
const allPotions = Object.values(potionShop)
  .flatMap(c => c.items);

bot.command('start', async (ctx) => {
  const user = await getUser(ctx);
  if (user.className !== 'None') {
    return ctx.reply(
      '⚔️ Welcome back, ' + user.username + '!\n' +
      '⭐ Lv.' + user.level + ' ' + user.className + '\n\n' +
      'Use /play to open the System menu.');
  }
  const rows = Object.keys(classes).map(name =>
    [Markup.button.callback(
      name + ' · HP ' + classes[name].hp +
      ' · ATK ' + classes[name].atk,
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
    '[NOTIFICATION]\n🎉 Class acquired: ' + name + '!\n' +
    '⚔️ Weapon: ' + c.weapon + '\n' +
    '✨ Skill: ' + skills[name].name +
    ' (' + skills[name].mp + ' MP)\n\n' +
    'Use /play to begin. Good luck, Player.');
});
function profileText(user) {
  const s = statsOf(user);
  return '👤 *' + user.username + '*\n' +
    '👑 Title: *' + titleOf(user) + '*\n' +
    '⭐ Level: *' + user.level + '/' + levelCapOf(user) + '*\n' +
    '🎭 Class: *' + user.className + '*\n' +
    '❤️ HP: *' + user.hp + '/' + s.maxHp + '*\n' +
    '🔮 MP: *' + user.mp + '/' + s.maxMp + '*\n' +
    '⚔️ ATK: *' + s.atk + '*  🛡️ DEF: *' + s.def + '*\n' +
    '⚡ AGI: *' + s.agi + '*  👁️ SENSE: *' + user.sense + '*\n' +
    '✨ XP: *' + user.xp + '/100*\n' +
    '🪙 Gold: *' + user.gold + '*  💎 Rubies: *' + user.rubies + '*\n' +
    '📊 Stat points: *' + user.points + '*';
}
bot.command(['profile', 'me'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(profileText(user),
    { parse_mode: 'Markdown' });
});

function playText(user) {
  const s = statsOf(user);
  return '╔══════════════════╗\n' +
    '   [ NOTIFICATION ]\n' +
    '╚══════════════════╝\n' +
    '👤 ' + user.username + '\n' +
    '⭐ Lv.' + user.level + '/' + levelCapOf(user) +
    '  ' + user.className + '\n' +
    '👑 ' + titleOf(user) + '\n' +
    '❤️ HP ' + bar(user.hp, s.maxHp) +
    ' ' + user.hp + '/' + s.maxHp + '\n' +
    '🔮 MP ' + bar(user.mp, s.maxMp) +
    ' ' + user.mp + '/' + s.maxMp + '\n' +
    '✨ XP ' + bar(user.xp, 100) + ' ' + user.xp + '/100\n' +
    '🪙 Gold: ' + user.gold + '\n' +
    '💎 Rubies: ' + user.rubies + '\n' +
    (jobDone(user)
      ? '🌑 Shadows: ' + user.shadows.length + '/20\n'
      : '🌑 Shadows: 🔒 Job Change required\n') +
    '😩 Fatigue: ' + user.fatigue + '/100\n' +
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
    [Markup.button.callback('🎒 Bag', 'play_bag'),
     Markup.button.callback('😴 Rest', 'feat_rest')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'),
     Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'),
     Markup.button.callback('🏰 Town', 'town_home')]
  ]);
}
bot.command(['play', 'menu'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(playText(user), playKeyboard());
});
bot.action('play_menu', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(playText(user), playKeyboard())
    .catch(() => ctx.reply(playText(user), playKeyboard()));
});
function bagText(user) {
  const items = user.inventory
    ? [...user.inventory.entries()].filter(e => e[1] > 0) : [];
  const materials = items.filter(e =>
    materialNames.includes(e[0]));
  const consumables = items.filter(e =>
    !materialNames.includes(e[0]));
  const equipped = Object.values(user.equipment || {});
  function line(e) {
    return stars(itemStars[e[0]] || 1) + '  *' + e[0] + '*' +
      (e[1] > 1 ? '  ×' + e[1] : '');
  }
  function gearLine(id) {
    const item = EQUIP_CATALOG[id];
    const bonus = ['atk','def','hp','mp','agi','int']
      .filter(k => item[k])
      .map(k => k.toUpperCase() + ' +' + item[k]).join(', ');
    return stars(item.stars || 1) + '  *' + item.name + '*' +
      (equipped.includes(id) ? ' ✅' : '') +
      ' _(' + bonus + ')_';
  }
  function gear(slot) {
    return (user.bag || []).filter(id =>
      EQUIP_CATALOG[id] && EQUIP_CATALOG[id].slot === slot);
  }
  let text = '🎒 *YOUR INVENTORY*\n┈┈┈┈┈┈┈┈┈┈\n\n';
  text += '*⚔️ Weapons*\n' + (gear('weapon').length
    ? gear('weapon').map(gearLine).join('\n')
    : '_None yet. Claim starter set in Equipment._') + '\n\n';
  text += '*🛡️ Armor*\n' + (gear('armor').length
    ?
    gear('armor').map(gearLine).join('\n')
    : '_None yet._') + '\n\n';
  text += '*💍 Accessories*\n' +
    (gear('accessory').length
      ? gear('accessory').map(gearLine).join('\n')
      : '_None yet._') + '\n\n';
  text += '*🧪 Consumables*\n' +
    (consumables.length
      ? consumables.map(line).join('\n')
      : '_None_') + '\n\n';
  text += '*🪨 Materials*\n' +
    (materials.length
      ? materials.map(line).join('\n')
      : '_None_');
  return text;
}const questStages = [
  'Push-ups: 0/100',
  'Push-ups: 100/100 ✅\nSit-ups: 0/100',
  'Sit-ups: 100/100 ✅\nSquats: 0/100',
  'Squats: 100/100 ✅\nRun: 0/10km',
  'Run: 10/10km ✅',
  'ALL COMPLETE ✅'
];
function systemText(user) {
  const s = statsOf(user);
  return '[NOTIFICATION]\n━━━━━━━━━━━━━━━\n' +
    '        STATUS\n━━━━━━━━━━━━━━━\n' +
    'NAME: ' + user.username + '\n' +
    'LEVEL: ' + user.level + ' / ' + levelCapOf(user) + '\n' +
    'CLASS: ' + user.className + '\n' +
    'TITLE: ' + titleOf(user) + '\n' +
    'HP: ' + user.hp + ' / ' + s.maxHp + '\n' +
    'MP: ' + user.mp + ' / ' + s.maxMp + '\n' +
    'FATIGUE: ' + user.fatigue + '\n━━━━━━━━━━━━━━━\n' +
    'STRENGTH: ' + s.atk + '      VITALITY: ' + s.maxHp + '\n' +
    'AGILITY: ' + s.agi + '      INTELLIGENCE: ' + s.int + '\n' +
    'SENSE: ' + user.sense + (jobDone(user) ? '' : ' 🔒') + '\n' +
    'DEFENSE: ' + s.def + '\n━━━━━━━━━━━━━━━\n' +
    'REMAINING POINTS: ' + user.points + '\n' +
    '🪙 Gold: ' + user.gold + '  💎 Rubies: ' + user.rubies +
    '  ✨ XP: ' + user.xp + '/100\n' +
    '📋 Daily Quest:\n' +
    questStages[Math.min(5, user.questProgress)] + '\n' +
    (jobDone(user)
      ? '🌑 Shadows: ' + user.shadows.length +
        '/20 (+' + shadowPower(user) + ' ATK)\n'
      : '🌑 Shadows: 🔒 Complete Job Change Quest\n') +
    '🗝️ Instant Dungeon Keys: ' + user.keys +
    (user.penaltyOwed
      ? '\n⚠️ PENALTY QUEST ACTIVE: /penaltyzone' : '');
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
    '[NOTIFICATION]\n📋 DAILY QUEST: Path to Strength\n\n' +
    questStages[Math.min(5, user.questProgress)] + '\n\n' +
    (user.questDone
      ? '✅ Complete for today.'
      : 'Tap 💪 Train to progress.'));
});
bot.action('sys_train', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  resetQuestIfNewDay(user);
  if (user.questDone)
    return ctx.reply('[NOTIFICATION]\nDaily quest already complete ✅');
  user.questProgress += 1;
  user.fatigue = Math.min(100, user.fatigue + 5);
  let msg = '[NOTIFICATION]\n💪 Training...\n' +
    questStages[Math.min(5, user.questProgress)];
  if (user.questProgress >= 5) {
    user.questDone = true;
    user.lastDailyQuest = Date.now();
    user.points += 3;
    user.gold += 100;
    msg += '\n\n🎉 DAILY QUEST COMPLETE!' +
      '\n📊 +3 stat points\n🪙 +100 gold';
    msg += gainXp(user, 30);
  }
  await user.save();
  return ctx.reply(msg);
});
bot.command('dailyquest', async (ctx) => {
  const user = await getUser(ctx);
  resetQuestIfNewDay(user);
  await user.save();
  return ctx.reply('📋 Daily Quest: ' +
    (user.questDone ? 'COMPLETE ✅'
      : user.questProgress + '/5 training') +
    '\nUse /system to train.');
});
bot.command('daily', async (ctx) => {
  const user = await getUser(ctx);
  const wait = 86400000 - (Date.now() - (user.lastDaily || 0));
  if (wait > 0)
    return ctx.reply('🎁 Daily already claimed. Come back in ' +
      Math.ceil(wait / 3600000) + 'h.');
  user.lastDaily = Date.now();
  user.gold += 200;
  user.potions += 1;
  const xpMsg = gainXp(user, 20);
  await user.save();
  return ctx.reply('🎁 Daily reward!\n🪙 +200 gold' +
    '\n🧪 +1 Potion\n✨ +20 XP' + xpMsg);
});
async function allocate(ctx, type) {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  if (type === 'sense' && !jobDone(user))
    return ctx.reply('[NOTIFICATION]\n👁️ Sense is locked.\n' +
      'Complete the Job Change Quest first.');
  if (user.points <= 0)
    return ctx.reply('[NOTIFICATION]\nNo stat points available.');
  user.points -= 1;
  let msg = '';
  if (type === 'str') { user.attack += 2;
    msg = '💥 Strength increased!\nATK: ' + statsOf(user).atk; }
  if (type === 'vit') { user.maxHp += 20; user.hp += 20;
    msg = '❤️ Vitality increased!\nMax HP: ' + statsOf(user).maxHp; }
  if (type === 'agi') { user.agility += 1;
    msg = '⚡ Agility increased!\nAGI: ' + statsOf(user).agi; }
  if (type === 'int') { user.maxMp += 10; user.mp += 10;
    msg = '🔮 Intelligence increased!\nMax MP: ' + statsOf(user).maxMp; }
  if (type === 'mp') { user.maxMp += 15; user.mp
function storeHomeText(user) {
  return '🛒 *STORE*\n┈┈┈┈┈┈┈┈┈┈\n' +
    '🪙 Gold: *' + user.gold + '*  💎 Rubies: *' + user.rubies + '*\n\n' +
    '🧪 *Potions*: healing, mana, elixirs\n' +
    '📦 *Items*: potion, dungeon key, elixir\n' +
    '💎 *Ruby Equipment*: premium gear\n\nTap a category:';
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
bot.command(['store', 'shop'], showStore);
bot.action('store_home', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(storeHomeText(user), {
    parse_mode: 'Markdown', ...storeHomeKeyboard() })
    .catch(() => showStore(ctx));
});
bot.action('store_potions', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  let text = '🧪 *POTIONS*\n\n🪙 Gold: *' + user.gold + '*\n';
  for (const cat of Object.values(potionShop)) {
    text += '\n' + cat.title + '\n';
    cat.items.forEach(i => {
      text += '   ' + stars(i[1]) + ' *' + i[0] +
        '* · _' + i[2] + '_ · 🪙' + i[3] + '\n';
    });
  }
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
  let text = '🧪 *POTIONS*\n\n' + cat.title +
    '\n🪙 Gold: *' + user.gold + '*\n\n';
  const rows = cat.items.map(i => {
    text += stars(i[1]) + ' *' + i[0] + '* · _' +
      i[2] + '_ · 🪙' + i[3] + '\n';
    return [Markup.button.callback(
      '🛒 Buy ' + i[0] + ' · 🪙' + i[3],
      'pbuy_' + allPotions.indexOf(i))];
  });
  rows.push([Markup.button.callback(
    '⬅️ All Potions', 'store_potions')]);
  return ctx.editMessageText(text, {
    parse_mode: 'Markdown',
    ...Markup.inlineKeyboard(rows) }).catch(() => {});
});
bot.action(/^pbuy_(\d+)$/, async (ctx) => {
  const user = await getUser(ctx);
  const item = allPotions[Number(ctx.match[1])];
  if (!item) return ctx.answerCbQuery('Item not found');
  if (user.gold < item[3])
    return ctx.answerCbQuery('Not enough gold!',
      { show_alert: true });
  user.gold -= item[3];
  addItem(user, item[0], 1);
  await user.save();
  await ctx.answerCbQuery('Bought ' + item[0] + '!');
  return ctx.reply('🛒 Bought *' + item[0] + '* x1\n' +
    '🪙 Gold left: *' + user.gold + '*\n\n' +
    'Use it with: `/use ' + item[0] + '`',
    { parse_mode: 'Markdown' });
});
const storeItems = {
  potion: { price: 100 },
  key: { price: 500 },
  weapon: { price: 800 },
  elixir: { price: 1000 }
};
bot.action('store_items', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const text = '[STORE · ITEMS]\n🪙 Gold: ' + user.gold + '\n\n' +
    '🧪 Potion: 100 gold (you have ' + user.potions + ')\n' +
    '🗝️ Instant Dungeon Key: 500 gold (you have ' + user.keys + ')\n' +
    '⚔️ Random Equipment: 800 gold\n' +
    '❤️ Vitality Elixir: 1000 gold (+20 Max HP)';
  return ctx.editMessageText(text, Markup.inlineKeyboard([
    [Markup.button.callback('🧪 Potion 100', 'buy_potion'),
     Markup.button.callback('🗝️ Key 500', 'buy_key')],
    [Markup.button.callback('⚔️ Equipment 800', 'buy_weapon'),
     Markup.button.callback('❤️ Elixir 1000', 'buy_elixir')],
    [Markup.button.callback('⬅️ Store', 'store_home')]
  ])).catch(() => {});
});
bot.action(/^buy_(potion|key|weapon|elixir)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const item = ctx.match[1];
  const price = storeItems[item].price;
  if (user.gold < price)
    return ctx.reply('🪙 Not enough gold! Need ' + price +
      ', you have ' + user.gold + '.');
  user.gold -= price;
  let msg = '';
  if (item === 'potion') { user.potions += 1;
    msg = '🧪 Potion bought! Potions: ' + user.potions; }
  if (item === 'key') { user.keys += 1;
    msg = '🗝️ Key bought! Keys: ' + user.keys; }
  if (item === 'weapon') {
    const pool = Object.keys(EQUIP_CATALOG)
      .filter(id => !user.bag.includes(id));
    if (!pool.length) { user.gold += price;
      msg = '🎒 You already own every equipment item.'; }
    else {
      const id = pool[Math.floor(Math.random() * pool.length)];
      user.bag.push(id);
      msg = '⚔️ You got ' + EQUIP_CATALOG[id].name + '!';
    }
  }
  if (item === 'elixir') { user.maxHp += 20; user.hp += 20;
    msg = '❤️ Max HP increased! Max HP: ' + statsOf(user).maxHp; }
  await user.save();
  return ctx.reply('[NOTIFICATION]\n' + msg +
    '\n🪙 Gold left: ' + user.gold);
});
async function rubyShopScreen(ctx) {
  const user = await getUser(ctx);
  const rows = Object.entries(EQUIP_CATALOG)
    .filter(e => e[1].rubies)
    .map(e => [Markup.button.callback(
      (user.bag.includes(e[0]) ? '✅' : '💎' + e[1].rubies) +
      ' ' + e[1].name, 'ruby_buy:' + e[0])]);
  rows.push([Markup.button.callback('⬅️ Store', 'store_home')]);
  return {
    text: '💎 [ RUBY EQUIPMENT ]\n━━━━━━━━━━━━━━━━━━\n' +
      'Your rubies: ' + user.rubies + '\nTap an item to buy it:',
    keyboard: Markup.inlineKeyboard(rows)
  };
}
bot.action('store_ruby', async (ctx) => {
  await ctx.answerCbQuery();
  const s = await rubyShopScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => {});
});
bot.action(/^ruby_buy:(.+)$/, async (ctx) => {
  const user = await getUser(ctx);
  const id = ctx.match[1];
  const item = EQUIP_CATALOG[id];
  if (!item || !item.rubies)
    return ctx.answerCbQuery('Item not found');
  if (user.bag.includes(id))
    return ctx.answerCbQuery('You already own this');
  if (user.rubies < item.rubies)
    return ctx.answerCbQuery('Not enough rubies. Need ' +
      item.rubies + ', you have ' + user.rubies,
      { show_alert: true });
  user.rubies -= item.rubies;
  user.bag.push(id);
  await user.save();
  await ctx.answerCbQuery('Bought ' + item.name + '!');
  const s = await rubyShopScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => {});
});
bot.command('use', async (ctx) => {
  const user = await getUser(ctx);
  const name = ctx.message.text.split(' ')
    .slice(1).join(' ').toLowerCase();
  const item = allPotions.find(i =>
    i[0].toLowerCase() === name);
  if (!item) return ctx.reply('Use: /use Health Potion');
  if (!removeItem(user, item[0], 1))
    return ctx.reply('You do not have ' + item[0] +
      '. Buy it in /store');
  const s = statsOf(user);
  const e = item[4];
  user.hp = e.fullHp ? s.maxHp
    : Math.min(s.maxHp, user.hp + (e.hp || 0));
  user.mp = e.fullMp ? s.maxMp
    : Math.min(s.maxMp, user.mp + (e.mp || 0));
  await user.save();
  return ctx.reply('🧪 Used *' + item[0] + '* (' + item[2] + ')\n' +
    '❤️ HP: *' + user.hp + '/' + s.maxHp + '*\n' +
    '🔮 MP: *' + user.mp + '/' + s.maxMp + '*',
    { parse_mode: 'Markdown' });
});
bot.command('sell', async (ctx) => {
  const user = await getUser(ctx);
  let args = ctx.message.text.split(' ').slice(1);
  if (!args.length)
    return ctx.reply('💰 Sell prices:\n' +
      Object.entries(sellPrices)
        .map(e => e[0] + ': ' + e[1] + ' gold').join('\n') +
      '\n\nUse: /sell Slime Gel 1');
  let qty = 1;
  if (!isNaN(args[args.length - 1]))
    qty = parseInt(args.pop());
  const name = args.join(' ').toLowerCase();
  const item = Object.keys(sellPrices)
    .find(k => k.toLowerCase() === name);
  if (!item) return ctx.reply('Unknown item. Use /sell');
  const have = user.inventory
    ? (user.inventory.get(item) || 0) : 0;
  if (have < qty || qty < 1)
    return ctx.reply('You only have ' + have + 'x ' + item + '.');
  removeItem(user, item, qty);
  user.gold += sellPrices[item] * qty;
  await user.save();
  return ctx.reply('💰 Sold ' + item + ' x' + qty + ' for ' +
    (sellPrices[item] * qty) + ' gold.\nGold: ' + user.gold);
});
function equipText(user) {
  const eq = user.equipment;
  function name(id) {
    return id ? EQUIP_CATALOG[id].name : '— empty —';
  }
  const b = equipBonus(user);
  return '🎒 [ EQUIPMENT ]\n━━━━━━━━━━━━━━━━━━\n' +
    '⚔️ Weapon: ' + name(eq.weapon) + '\n' +
    '🛡️ Armor: ' + name(eq.armor) + '\n' +
    '💍 Accessory: ' + name(eq.accessory) +
    '\n━━━━━━━━━━━━━━━━━━\n' +
    'Bonuses: ATK +' + b.atk + '  DEF +' + b.def + '\n' +
    'HP +' + b.hp + '  MP +' + b.mp +
    '  AGI +' + b.agi + '  INT +' + b.int + '\n\n' +
    'Tap an item to equip / unequip it:';
}
function equipKeyboard(user) {
  const equipped = Object.values(user.equipment || {});
  const rows = (user.bag || [])
    .filter(id => EQUIP_CATALOG[id])
    .map(id => [Markup.button.callback(
      (equipped.includes(id) ? '✅ ' : '') +
      EQUIP_CATALOG[id].name, 'equip_item:' + id)]);
  if (!user.starterClaimed)
    rows.push([Markup.button.callback(
      '🎁 Claim Starter Set', 'equip_claim')]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return Markup.inlineKeyboard(rows);
}
bot.action('play_equip', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(equipText(user),
    equipKeyboard(user))
    .catch(() => ctx.reply(equipText(user),
      equipKeyboard(user)));
});
bot.action('equip_claim', async (ctx) => {
  const user = await getUser(ctx);
  if (!user.starterClaimed) {
    user.starterClaimed = true;
    for (const id of ['rusty_dagger','worn_armor','assassin_ring'])
      if (!user.bag.includes(id)) user.bag.push(id);
    await user.save();
    await ctx.answerCbQuery('🎁 Starter set received!');
  } else await ctx.answerCbQuery('Already claimed');
  return ctx.editMessageText(equipText(user),
    equipKeyboard(user)).catch(() => {});
});
bot.action(/^equip_item:(.+)$/, async (ctx) => {
  const user = await getUser(ctx);
  const id = ctx.match[1];
  const item = EQUIP_CATALOG[id];
  if (!item || !user.bag.includes(id))
    return ctx.answerCbQuery('Item not found');
  if (user.equipment[item.slot] === id) {
    user.equipment[item.slot] = null;
    await ctx.answerCbQuery('Unequipped ' + item.name);
  } else {
    user.equipment[item.slot] = id;
    await ctx.answerCbQuery('Equipped ' + item.name);
  }
  user.markModified('equipment');
  const s = statsOf(user);
  user.hp = Math.min(user.hp, s.maxHp);
  user.mp = Math.min(user.mp, s.maxMp);
  await user.save();
  return ctx.editMessageText(equipText(user),
    equipKeyboard(user)).catch(() => {});
});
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
  return '🏰 *Aurelia Town*\n\nWelcome, *' + user.username +
    '*. Where would you like to go?\n\n' +
    '❤️ HP: *' + user.hp + '/' + s.maxHp +
    '* · 🔮 MP: *' + user.mp + '/' + s.maxMp +
    '*\n🪙 Gold: *' + user.gold + '*';
}
function backTown() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Back to Town', 'town_home')]]);
}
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
    '🏨 *Inn*\n\nRest to fully restore HP and MP.\n' +
    'Cost: *20 Gold*\nYour gold: *' + user.gold + '*',
    { parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('🛏️ Rest (20 Gold)', '
town_rest')],
        [Markup.button.callback('⬅️ Back', 'play_menu')]]) })
      .catch(() => {});
});
bot.action('town_rest', async (ctx) => {
  const user = await getUser(ctx);
  if (user.gold < 20)
    return ctx.answerCbQuery('Not enough gold!',
      { show_alert: true });
  user.gold -= 20;
  const s = statsOf(user);
  user.hp = s.maxHp;
  user.mp = s.maxMp;
  user.fatigue = 0;
  await user.save();
  await ctx.answerCbQuery('Fully rested!');
  return ctx.editMessageText(
    '🛏️ *Rested!*\n\n❤️ HP and MP fully restored.\n' +
    '🪙 Gold: *' + user.gold + '*',
    { parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('⬅️ Back', 'play_menu')]]) })
    .catch(() => {});
});const fights = new Map();
const lastKill = new Map();

function fightKeyboard(user, prefix) {
  const skill = skills[user.className] || skills.None;
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Attack', prefix + '_attack'),
     Markup.button.callback('✨ ' + skill.name, prefix + '_skill')],
    [Markup.button.callback('🛡️ Defend', prefix + '_defend'),
     Markup.button.callback('🧪 Potion', prefix + '_potion')],
    [Markup.button.callback('🏃 Run', prefix + '_run')]
  ]);
}
function fightText(user, f, log) {
  const s = statsOf(user);
  return f.header + '\n' + log.join('\n') + '\n' +
    (f.heavyNext
      ? '\n⚠️ *CLEAVE* · defend now to blunt it.\n' : '') +
    '\n❤️ *' + user.username + '*\n' +
    bar(f.hp, s.maxHp, 7) + ' ' + f.hp + '/' + s.maxHp +
    ' HP · ' + f.mp + ' MP\n' +
    '💙 *' + f.enemy + '* Lv.' + f.enemyLv + '\n' +
    bar(f.enemyHp, f.enemyMaxHp, 7) + ' ' +
    Math.max(0, f.enemyHp) + '/' + f.enemyMaxHp + ' HP';
}
function startFight(ctx, user, f) {
  f.turn = 1;
  f.heavyNext = false;
  f.hp = user.hp;
  f.mp = user.mp;
  fights.set(ctx.from.id, f);
  return f;
}
function requireClass(ctx, user) {
  if (user.className === 'None') {
    ctx.reply('Use /start to choose a class first.');
    return false;
  }
  if (user.hp <= 0) {
    ctx.reply('You have fainted 😵 Use /heal');
    return false;
  }
  return true;
}
function dropMaterial(user) {
  if (Math.random() >= 0.6) return '';
  const drop = materialNames[
    Math.floor(Math.random() * materialNames.length)];
  addItem(user, drop, 1);
  return '\n🎁 Drop: ' + drop + ' x1';
}
function trackKill(ctx, user, name, lv) {
  if (!jobDone(user)) return;
  lastKill.set(ctx.from.id, { name, lv, attempts: 3 });
  ctx.reply(
    '[NOTIFICATION]\n🌑 Shadow extraction is possible on ' +
    name + ' Lv.' + lv + '.\nAttempts remaining: 3',
    Markup.inlineKeyboard([
      [Markup.button.callback('🌑 ARISE', 'feat_arise')]]))
    .catch(() => {});
}
async function battleMove(ctx, action, onWin) {
  const f = fights.get(ctx.from.id);
  if (!f) {
    await ctx.answerCbQuery();
    return ctx.reply('No battle active.');
  }
  const user = await getUser(ctx);
  const s = statsOf(user);
  const log = [];
  let defending = false;

  if (action === 'run') {
    fights.delete(ctx.from.id);
    user.hp = Math.max(1, f.hp); user.mp = f.mp;
    await user.save();
    await ctx.answerCbQuery();
    const text = f.runText || '🏃 You ran away safely.';
    return ctx.editMessageText(text,
      { parse_mode: 'Markdown' })
      .catch(() => ctx.reply(text,
        { parse_mode: 'Markdown' }));
  }
  if (action === 'defend') {
    defending = true;
    f.mp = Math.min(s.maxMp, f.mp + 10);
    log.push('🛡️ *' + user.username + '* braces. _+10 MP_');
  } else if (action === 'potion') {
    if (user.potions <= 0)
      return ctx.answerCbQuery('No potions left!',
        { show_alert: true });
    user.potions -= 1;
    f.hp = Math.min(s.maxHp, f.hp + 50);
    f.mp = Math.min(s.maxMp, f.mp + 30);
    log.push('🧪 *' + user.username +
      '* used a potion. _+50 HP, +30 MP_');
  } else {
    let mult = 1, move = '⚔️';
    if (action === 'skill') {
      const skill = skills[user.className] || skills.None;
      if (f.mp < skill.mp)
        return ctx.answerCbQuery(
          'Not enough MP! Need ' + skill.mp + '.',
          { show_alert: true });
      f.mp -= skill.mp; mult = skill.mult;
      move = '✨ ' + skill.name;
    }
    user.fatigue = Math.min(100, user.fatigue + 2);
    const result = playerDamage(user, mult);
    log.push(result.crit
      ? '💥 Critical! *' + user.username + '* hits *' +
        f.enemy + '*. *' + result.dmg + '*.'
      : move + ' *' + user.username + '* strikes *' +
        f.enemy + '*. *' + result.dmg + '*.');
    f.enemyHp -= result.dmg;
  }
  await ctx.answerCbQuery();

  if (f.enemyHp <= 0) {
    const result = await onWin(user, f, log);
    if (result === 'continue') {
      const text = fightText(user, f, log);
      return ctx.editMessageText(text, {
        parse_mode: 'Markdown',
        ...fightKeyboard(user, f.prefix) })
        .catch(() => ctx.reply(text, {
          parse_mode: 'Markdown',
          ...fightKeyboard(user, f.prefix) }));
    }
    fights.delete(ctx.from.id);
    trackKill(ctx, user, f.enemy, f.enemyLv);
    return ctx.editMessageText(result,
      { parse_mode: 'Markdown' })
      .catch(() => ctx.reply(result,
        { parse_mode: 'Markdown' }));
  }

  const heavy = f.heavyNext;
  f.heavyNext = false;
  if (Math.random() * 100 < dodgeChance(user)) {
    log.push('⚡ *' + user.username + '* dodges!');
  } else {
    let raw = f.atk + Math.floor(Math.random() * 6);
    if (heavy) raw = Math.floor(raw * 1.8);
    const dmg = damageTaken(user, raw, defending);
    f.hp -= dmg;
    log.push(heavy
      ? '🩸 *' + f.enemy + '* unleashes CLEAVE. *' + dmg + '*.'
      : '🩸 *' + f.enemy + '* strikes back. *' + dmg + '*.');
  }

  if (f.hp <= 0) {
    fights.delete(ctx.from.id);
    user.hp = 1;
    user.mp = f.mp;
    await user.save();
    const text = log.join('\n') + '\n\n' + f.deathText;
    return ctx.editMessageText(text,
      { parse_mode: 'Markdown' })
      .catch(() => ctx.reply(text,
        { parse_mode: 'Markdown' }));
  }

  f.turn += 1;
  if (f.turn % 3 === 0) f.heavyNext = true;
  await user.save();
  const text = fightText(user, f, log);
  return ctx.editMessageText(text, {
    parse_mode: 'Markdown',
    ...fightKeyboard(user, f.prefix) })
    .catch(() => ctx.reply(text, {
      parse_mode: 'Markdown',
      ...fightKeyboard(user, f.prefix) }));
}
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
    header: '⚔️ *BATTLE* ⚔️\n\nA wild Lv.' + m.lv +
      ' *' + m.name + '* appeared!',
    runText: '🏃 You ran away safely.',
    deathText: '💀 Defeated. You crawled back with 1 HP.\nUse /heal'
  });
  return ctx.reply(
    fightText(user, f, ['⚔️ A wild *' + m.name + '* appeared!']),
    { parse_mode: 'Markdown', ...fightKeyboard(user, 'hunt') });
});
for (const a of ['attack','skill','defend','potion','run'])
  bot.action('hunt_' + a, ctx => battleMove(ctx, a,
    async (user, f, log) => {
      user.hp = f.hp; user.mp = f.mp;
      user.gold += f.gold;
      const xpMsg = gainXp(user, f.xp);
      const drop = dropMaterial(user);
      await user.save();
const dungeons = [
  { name: 'Goblin Cave', emoji: '🟢', minLevel: 1, floors: 100,
    baseHp: 70, baseAtk: 10, boss: 'Goblin King', minion: 'Goblin' },
  { name: 'Shadow Crypt', emoji: '🔵', minLevel: 8, floors: 100,
    baseHp: 130, baseAtk: 18, boss: 'Crypt Lord', minion: 'Skeleton' },
  { name: 'Dragon Lair', emoji: '🔴', minLevel: 20, floors: 100,
    baseHp: 280, baseAtk: 34, boss: 'Ancient Dragon', minion: 'Dragon Whelp' },
  { name: 'Monarch Throne', emoji: '⚫', minLevel: 40, floors: 100,
    baseHp: 550, baseAtk: 58, boss: 'Antares', minion: 'Monarch Guard' }
];
function dungeonFloor(d, floor) {
  const isFinal = floor === d.floors;
  const isMini = !isFinal && floor % 10 === 0;
  const mult = isFinal ? 3.2 : isMini ? 2.1 : 1;
  const scale = 1 + (floor - 1) * 0.12;
  return {
    name: isFinal ? d.boss
      : isMini ? d.minion + ' Captain' : d.minion,
    hp: Math.floor(d.baseHp * scale * mult),
    atk: Math.floor(d.baseAtk * scale *
      (isFinal ? 1.6 : isMini ? 1.3 : 1)),
    xp: Math.floor(40 * scale * mult),
    gold: Math.floor(60 * scale * mult),
    lv: d.minLevel + floor,
    isFinal, isMini
  };
}
function dungeonListText(user) {
  return '🏰 *DUNGEONS*\n\nEach dungeon runs *100 floors*.\n' +
    '⭐ Your level: *' + user.level + '*\n\n' +
    dungeons.map((d, i) =>
      (user.level >= d.minLevel ? d.emoji : '🔒') +
      ' *' + d.name + '* · Lv.' + d.minLevel +
      '+ · best: *' + ((user.dungeonBest || {})[i] || 0) +
      '/100*').join('\n');
}
function dungeonListKeyboard(user) {
  const rows = dungeons.map((d, i) =>
    [Markup.button.callback(
      (user.level >= d.minLevel ? d.emoji : '🔒') +
      ' ' + d.name + ' (Lv.' + d.minLevel + '+)',
      'dungeon_' + i)]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return Markup.inlineKeyboard(rows);
}
bot.command('dungeons', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(dungeonListText(user),
    { parse_mode: 'Markdown',
      ...dungeonListKeyboard(user) });
});
bot.action('dungeon_list', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(dungeonListText(user),
    { parse_mode: 'Markdown',
      ...dungeonListKeyboard(user) }).catch(() => {});
});
dungeons.forEach((d, i) => {
  bot.action('dungeon_' + i, async (ctx) => {
    await ctx.answerCbQuery();
    const user = await getUser(ctx);
    if (user.level < d.minLevel)
      return ctx.reply('🔒 You must be Lv.' + d.minLevel +
        '+ to enter ' + d.name + '.');
    const best = (user.dungeonBest || {})[i] || 0;
    const starts = [1, 25, 50, 75]
      .filter(fl => fl === 1 || best >= fl);
    const rows = starts.map(fl =>
      [Markup.button.callback(
        '▶️ Floor ' + fl +
        (fl > 1 ? ' · 🪙' + (fl * 20) + ' fee' : ''),
        'dstart:' + i + ':' + fl)]);
    rows.push([Markup.button.callback(
      '⬅️ Back', 'dungeon_list')]);
    return ctx.editMessageText(
      d.emoji + ' *' + d.name + '*\n\n' +
      '100 floors. Every 10th is a mini boss.\n' +
      'Floor 100: *' + d.boss + '*\n' +
      'Best cleared: *' + best + '/100*\n' +
      '🪙 Gold: *' + user.gold + '*',
      { parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(rows) }).catch(() => {});
  });
});
function spawnDungeonFloor(ctx, user, idx, floor) {
  const d = dungeons[idx];
  const m = dungeonFloor(d, floor);
  return startFight(ctx, user, {
    prefix: 'dungeon', enemy: m.name, enemyLv: m.lv,
    enemyHp: m.hp, enemyMaxHp: m.hp, atk: m.atk,
    xp: m.xp, gold: m.gold, dungeonIdx: idx, floor,
    header: d.emoji + ' *' + d.name + ' · Floor ' +
      floor + '/100*' +
      (m.isFinal ? '\n👑 *FINAL BOSS*'
        : m.isMini ? '\n⚔️ *MINI BOSS*' : '') +
      '\n\nLv.' + m.lv + ' *' + m.name + '* appears!',
    runText: '🏃 You fled ' + d.name + ' at floor ' + floor + '.',
    deathText: '💀 Defeated on floor ' + floor +
      ' of ' + d.name + '. 1 HP left.'
  });
}
bot.action(/^dstart:(\d+):(\d+)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  if (!requireClass(ctx, user)) return;
  const idx = Number(ctx.match[1]);
  const floor = Number(ctx.match[2]);
  const fee = floor > 1 ? floor * 20 : 0;
  if (user.gold < fee)
    return ctx.reply('🪙 Travel fee is ' + fee +
      ' gold. You have ' + user.gold + '.');
  user.gold -= fee;
  await user.save();
  const f = spawnDungeonFloor(ctx, user, idx, floor);
  return ctx.editMessageText(
    fightText(user, f,
      [dungeons[idx].emoji + ' Entering floor ' + floor + '...']),
    { parse_mode: 'Markdown',
      ...fightKeyboard(user, 'dungeon') }).catch(() => {});
});
for (const a of ['attack','skill','defend','potion','run'])
  bot.action('dungeon_' + a, ctx => battleMove(ctx, a,
    async (user, f, log) => {
      const d = dungeons[f.dungeonIdx];
      const clearedXp = f.xp;
      const clearedGold = f.gold;
      const clearedFloor = f.floor;
      user.gold += clearedGold;
      const xpMsg = gainXp(user, clearedXp);
      const drop = dropMaterial(user);
      if (!user.dungeonBest) user.dungeonBest = {};
      user.dungeonBest[f.dungeonIdx] = Math.max(
        user.dungeonBest[f.dungeonIdx] || 0, clearedFloor);
      user.markModified('dungeonBest');
      if (clearedFloor >= d.floors) {
        user.hp = f.hp; user.mp = f.mp;
        user.rubies += 100;
        await user.save();
        return log.join('\n') + '\n\n👑 *' + d.name +
          ' CLEARED!*\n✨ +' + clearedXp + ' XP' + xpMsg +
          '\n🪙 +' + clearedGold + ' gold\n💎 +100 rubies' + drop;
      }
      const hp = f.hp, mp = f.mp;
      const next = clearedFloor + 1;
      Object.assign(f,
        spawnDungeonFloor(ctx, user, f.dungeonIdx, next));
      f.hp = hp; f.mp = mp;
      user.hp = hp; user.mp = mp;
      await user.save();
      log.push('🏆 Floor ' + clearedFloor + ' cleared! ✨ +' +
        clearedXp + ' XP' + xpMsg + ' 🪙 +' + clearedGold + drop);
      log.push(d.emoji + ' Floor ' + next + ': Lv.' +
        f.enemyLv + ' *' + f.enemy + '* appears!');
      return 'continue';
    }));
const storyChapters = [
  { title: 'The Weakest Hunter', minLevel: 1, xp: 50, gold: 100,
    text: 'You enter the double dungeon. The statues are watching.' },
  { title: 'The System', minLevel: 3, xp: 80, gold: 150,
    text: 'A blue window appears before your eyes.' },
  { title: 'Job Change', minLevel: 10, xp: 150, gold: 300,
    text: 'Defeat Igris and claim a hidden class.' },
  { title: 'The Demon Castle', minLevel: 18, xp: 250, gold: 500,
    text: 'Baran, the Demon Monarch, waits on his throne.' },
  { title: 'Jeju Island', minLevel: 28, xp: 400, gold: 800,
    text: 'The Ant King is hunting S-Rank hunters.' },
  { title: 'The Monarchs War', minLevel: 40, xp: 700, gold: 1500,
    text: 'You are the Shadow Monarch.' }
];
function storyText(user) {
  return '📖 *STORY*\n\n⭐ Your level: *' + user.level + '*\n' +
    'Cleared: *' + user.storyProgress + '/' +
    storyChapters.length + '*\n\n' +
    storyChapters.map((c, i) =>
      (i < user.storyProgress ? '✅'
        : user.level < c.minLevel ? '🔒' : '▶️') +
      ' Ch.' + (i + 1) + ' *' + c.title +
      '* (Lv.' + c.minLevel + '+)').join('\n');
}
function storyKeyboard(user) {
  const rows = storyChapters.map((c, i) =>
    [Markup.button.callback(
      (i < user.storyProgress ? '✅'
        : user.level < c.minLevel ? '🔒' : '▶️') +
      ' Ch.' + (i + 1) + ' ' + c.title, 'story_' + i)]);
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
    { parse_mode: 'Markdown',
      ...storyKeyboard(user) }).catch(() => {});
});
storyChapters.forEach((c, i) => {
  bot.action('story_' + i, async (ctx) => {
    await ctx.answerCbQuery();
    const user = await getUser(ctx);
    if (user.level < c.minLevel)
      return ctx.reply('🔒 Requires Lv.' + c.minLevel + '+');
    if (i > user.storyProgress)
      return ctx.reply('🔒 Clear Chapter ' +
        (user.storyProgress + 1) + ' first.');
    let reward = '';
    if (i === user.storyProgress) {
      user.storyProgress += 1;
      user.gold += c.gold;
      const xpMsg = gainXp(user, c.xp);
      reward = '\n\n🎉 *Chapter Cleared!*\n✨ +' + c.xp +
        ' XP' + xpMsg + '\n🪙 +' + c.gold + ' gold';
      await user.save();
    }
    return ctx.editMessageText(
      '📖 *Chapter ' + (i + 1) + ': ' + c.title + '*\n\n' +
      c.text + reward,
      { parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('⬅️ Chapters', 'menu_story')]
        ]) }).catch(() => {});
  });
});

const jobBosses = [
  { name: 'Knight', hp: 250, atk: 22, lv: 12 },
  { name: 'Mage', hp: 300, atk: 26, lv: 14 },
  { name: 'Igris the Bloodred', hp: 450, atk: 32, lv: 18 }
];
function jobText(user) {
  if (jobDone(user))
    return '[NOTIFICATION]\n✅ Job Change complete.\nClass: ' +
      user.className;
  if (user.level < 10)
    return '[NOTIFICATION]\n⚔️ JOB CHANGE QUEST\n\n' +
      'Reach Lv.10 to unlock.\nYour level: ' + user.level;
  return '[NOTIFICATION]\n⚔️ JOB CHANGE QUEST\n\nWave ' +
    (user.jobWave + 1) + '/3: ' +
    jobBosses[user.jobWave].name;
}
function jobKeyboard(user) {
  if (jobDone(user) || user.level < 10)
    return Markup.inlineKeyboard([
      [Markup.button.callback('⬅️ Back', 'play_menu')]]);
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Fight ' +
      jobBosses[user.jobWave].name, 'job_start')],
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
    header: '⚔️ *JOB CHANGE · Wave ' + (user.jobWave + 1) +
      '/3*\n\nLv.' + b.lv + ' *' + b.name + '* appears!',
    runText: '🏃 You retreated.',
    deathText: '💀 You fell. Heal and try again.'
  });
  return ctx.editMessageText(
    fightText(user, f, ['⚔️ Lv.' + b.lv + ' *' + b.name + '*']),
    { parse_mode: 'Markdown',
      ...fightKeyboard(user, 'job') }).catch(() => {});
});
for (const a of ['attack','skill','defend','potion','run'])
  bot.action('job_' + a, ctx => battleMove(ctx, a,
    async (user, f, log) => {
      user.hp = f.hp; user.mp = f.mp;
      user.jobWave += 1;
      if (user.jobWave < 3) {
        await user.save();
        return log.join('\n') + '\n\n🏆 Wave ' +
          user.jobWave + '/3 cleared!\nUse /jobchange';
      }
      user.className = user.sense >= 10
        ? 'Shadow Monarch' : 'Necromancer';
      user.maxMp += 50; user.mp += 50;
      user.attack += 15;
      const xpMsg = gainXp(user, 300);
      await user.save();
      return log.join('\n') +
        '\n\n[NOTIFICATION]\n🎉 JOB CHANGE COMPLETE!\n' +
        'Hidden class: *' + user.className + '*\n' +
        '🌑 Shadow extraction unlocked.\n✨ +300 XP' + xpMsg;
    }));
function shadowsText(user) {
  const list = user.shadows || [];
  return '🌑 *SHADOW ARMY*\n\n' +
    'Capacity: *' + list.length + '/' + shadowCap(user) + '*\n' +
    'Army power: *+' + shadowPower(user) + ' ATK*\n\n' +
    (list.length
      ? list.map((s, i) => (i + 1) + '. *' + s.name +
          '* Lv.' + s.level + ' · ' + s.grade +
          ' · +' + s.power + ' ATK').join('\n')
      : '_No shadows yet. Defeat enemies, then ARISE._');
}
bot.command('shadows', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(shadowsText(user),
    { parse_mode: 'Markdown' });
});
bot.action('feat_shadows', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(shadowsText(user),
    { parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('⬅️ Back', 'play_menu')]]) })
    .catch(() => ctx.reply(shadowsText(user),
      { parse_mode: 'Markdown' }));
});

bot.action('feat_arise', async (ctx) => {
  const user = await getUser(ctx);
  const kill = lastKill.get(ctx.from.id);
  if (!kill || kill.attempts <= 0) {
    await ctx.answerCbQuery();
    return ctx.reply('🌑 No shadow to extract.');
  }
  if (!jobDone(user)) {
    await ctx.answerCbQuery();
    return ctx.reply('🔒 Complete /jobchange first.');
  }
  if ((user.shadows || []).length >= shadowCap(user)) {
    await ctx.answerCbQuery();
    return ctx.reply('🌑 Army full (' + shadowCap(user) +
      '). Use /release 1 to free a slot.');
  }
  const chance = Math.max(25, Math.min(85,
    65 + user.sense - kill.lv * 2));
  if (Math.random() * 100 < chance) {
    const grade = kill.lv >= 35 ? 'General'
      : kill.lv >= 20 ? 'Knight'
      : kill.lv >= 10 ? 'Elite' : 'Normal';
    const power = 2 + Math.floor(kill.lv / 2) +
      (grade === 'General' ? 20
        : grade === 'Knight' ? 10
        : grade === 'Elite' ? 5 : 0);
    user.shadows.push({
      name: kill.name, level: kill.lv, grade, power
    });
    user.markModified('shadows');
    await user.save();
    lastKill.delete(ctx.from.id);
    await ctx.answerCbQuery();
    return ctx.editMessageText(
      '🌑 *ARISE* 🌑\n\n*' + kill.name + '* Lv.' + kill.lv +
      ' has joined your army!\nGrade: ' + grade +
      ' · +' + power + ' ATK\nArmy: ' +
      user.shadows.length + '/' + shadowCap(user),
      { parse_mode: 'Markdown' })
      .catch(() => ctx.reply('🌑 *ARISE* — ' + kill.name,
        { parse_mode: 'Markdown' }));
  }
  kill.attempts -= 1;
  await ctx.answerCbQuery();
  if (kill.attempts <= 0) {
    lastKill.delete(ctx.from.id);
    return ctx.editMessageText(
      '🌑 Extraction failed. The shadow faded away.')
      .catch(() => {});
  }
  return ctx.editMessageText(
    '[NOTIFICATION]\n❌ Extraction failed.\nAttempts remaining: ' +
    kill.attempts + '\nChance was ' + chance + '%',
    Markup.inlineKeyboard([
      [Markup.button.callback('🌑 ARISE', 'feat_arise')]]))
    .catch(() => {});
});

bot.command('release', async (ctx) => {
  const user = await getUser(ctx);
  const n = Number((ctx.message.text || '').split(' ')[1]);
  if (!n || !(user.shadows || [])[n - 1])
    return ctx.reply('Usage: /release 1  (number from /shadows)');
  const [gone] = user.shadows.splice(n - 1, 1);
  user.markModified('shadows');
  await user.save();
  return ctx.reply('🌑 Released *' + gone.name + '*.',
    { parse_mode: 'Markdown' });
});

bot.command('rename', async (ctx) => {
  const user = await getUser(ctx);
  const parts = (ctx.message.text || '').split(' ');
  const n = Number(parts[1]);
  const name = parts.slice(2).join(' ').trim();
  if (!n || !name || !(user.shadows || [])[n - 1])
    return ctx.reply('Usage: /rename 1 Igris');
  user.shadows[n - 1].name = name.slice(0, 24);
  user.markModified('shadows');
  await user.save();
  return ctx.reply('🌑 Renamed to *' + name + '*.',
    { parse_mode: 'Markdown' });
});
function playText(user) {
  return '🎮 *PLAY*\n\n⭐ *' + user.username + '* Lv.' +
    user.level + ' · ' + user.className + '\n' +
    '❤️ ' + user.hp + '/' + statsOf(user).maxHp +
    ' HP · 🪙 ' + user.gold + ' · 💎 ' + user.rubies;
}
function playKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Hunt', 'menu_hunt'),
     Markup.button.callback('🌀 Gates', 'menu_gate')],
    [Markup.button.callback('🏰 Dungeons', 'dungeon_list'),
     Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('📜 Daily Quest', 'feat_daily'),
     Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🌑 Shadows', 'feat_shadows'),
     Markup.button.callback('🎒 Bag', 'menu_bag')],
    [Markup.button.callback('👤 Profile', 'menu_profile'),
     Markup.button.callback('🛒 Shop', 'menu_shop')]
  ]);
}
bot.command('play', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(playText(user),
    { parse_mode: 'Markdown', ...playKeyboard() });
});
bot.action('play_menu', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(playText(user),
    { parse_mode: 'Markdown', ...playKeyboard() })
    .catch(() => {});
});
bot.action('menu_hunt', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  if (!requireClass(ctx, user)) return;
  const m = monsters[Math.floor(Math.random() * monsters.length)];
  const f = startFight(ctx, user, {
    prefix: 'hunt', enemy: m.name, enemyLv: m.lv,
    enemyHp: m.hp, enemyMaxHp: m.hp, atk: m.atk,
    xp: m.xp, gold: m.gold,
    header: '⚔️ *BATTLE* ⚔️\n\nA wild Lv.' + m.lv +
      ' *' + m.name + '* appeared!',
    runText: '🏃 You ran away safely.',
    deathText: '💀 Defeated. 1 HP left. Use /heal'
  });
  return ctx.editMessageText(
    fightText(user, f, ['⚔️ A wild *' + m.name + '* appeared!']),
    { parse_mode: 'Markdown',
      ...fightKeyboard(user, 'hunt') }).catch(() => {});
});
bot.action('menu_gate', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(gateText(user),
    { parse_mode: 'Markdown', ...gateKeyboard(user) })
    .catch(() => {});
});
bot.action('menu_bag', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(bagText(user),
    { parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('⬅️ Back', 'play_menu')]]) })
    .catch(() => {});
});
bot.action('menu_profile', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(profileText(user),
    { parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('⬅️ Back', 'play_menu')]]) })
    .catch(() => {});
});

const shopItems = [
  { name: 'Health Potion', price: 50, emoji: '🧪' },
  { name: 'Iron Sword', price: 300, emoji: '🗡️' },
  { name: 'Steel Armor', price: 350, emoji: '🛡️' },
  { name: 'Mana Ring', price: 400, emoji: '💍' }
];
function shopText(user) {
  return '🛒 *SHOP*\n\n🪙 Gold: *' + user.gold + '*\n\n' +
    shopItems.map((it, i) => (i + 1) + '. ' + it.emoji +
      ' *' + it.name + '* · 🪙' + it.price).join('\n');
}
function shopKeyboard() {
  const rows = shopItems.map((it, i) =>
    [Markup.button.callback(
      'Buy ' + it.emoji + ' ' + it.name + ' · 🪙' + it.price,
      'buy_' + i)]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return Markup.inlineKeyboard(rows);
}
bot.command('shop', async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(shopText(user),
    { parse_mode: 'Markdown', ...shopKeyboard() });
});
bot.action('menu_shop', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(shopText(user),
    { parse_mode: 'Markdown', ...shopKeyboard() })
    .catch(() => {});
});
shopItems.forEach((it, i) => {
  bot.action('buy_' + i, async (ctx) => {
    const user = await getUser(ctx);
    if (user.gold < it.price)
      return ctx.answerCbQuery('Not enough gold!',
        { show_alert: true });
    user.gold -= it.price;
    if (it.name === 'Health Potion') user.potions += 1;
    else addItem(user, it.name, 1);
    await user.save();
    await ctx.answerCbQuery('Bought ' + it.name);
    return ctx.editMessageText(
      shopText(user) + '\n\n✅ Bought *' + it.name + '*',
      { parse_mode: 'Markdown', ...shopKeyboard() })
      .catch(() => {});
  });
});

bot.command('leaderboard', async (ctx) => {
  const top = await User.find({})
    .sort({ level: -1, xp: -1 }).limit(10);
  const text = '🏆 *LEADERBOARD*\n\n' +
    (top.length
      ? top.map((u, i) => (i + 1) + '. *' + u.username +
          '* Lv.' + u.level + ' · ' + u.className).join('\n')
      : '_No hunters yet._');
  return ctx.reply(text, { parse_mode: 'Markdown' });
});
bot.command('help', async (ctx) => {
  return ctx.reply(
    '📜 *COMMANDS*\n\n' +
    '/start - Choose class\n/play - Main menu\n' +
    '/profile - Stats\n/hunt - Fight monster\n' +
    '/gate - Enter a Gate\n/dungeons - 100 floors\n' +
    '/story - Chapters\n/daily - Daily quest\n' +
    '/jobchange - Hidden class\n/shadows - Shadow army\n' +
    '/bag - Inventory\n/shop - Buy gear\n' +
    '/heal - Restore HP/MP\n/leaderboard - Top hunters',
    { parse_mode: 'Markdown' });
});
bot.catch((err, ctx) => {
  console.error('Bot error:', err);
  if (ctx) ctx.reply('⚠️ Something went wrong. Try again.')
    .catch(() => {});
});

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
    return bot.launch();
  })
  .then(() => console.log('🤖 Bot is running'))
  .catch((err) => {
    console.error('❌ Failed to start:', err);
    process.exit(1);
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));