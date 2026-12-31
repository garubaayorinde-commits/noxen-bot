require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const { Telegraf, Markup } = require('telegraf');

const app = express();
app.get('/', (req, res) => res.send('NOXEN Bot is running'));
app.listen(process.env.PORT || 3000, () => console.log('Server started'));

const bot = new Telegraf(process.env.BOT_TOKEN);
let maintenance = false;
const OWNER_ID = 8070722483;

bot.command('maintenance', (ctx) => {
  if (ctx.from.id !== OWNER_ID) return;
  maintenance = !maintenance;
  ctx.reply(maintenance ? '🛠 Maintenance ON' : '✅ Maintenance OFF');
});

bot.use((ctx, next) => {
  if (maintenance && ctx.from?.id !== OWNER_ID) {
    return ctx.reply('🛠 Bot is under  maintenance, try again later.');
  }
  return next();
});
bot.use(async (ctx, next) => {
  const fixText = (text) => typeof text === 'string' ? text.replaceAll('the penalty still dey', 'the penalty is still active').replaceAll('penalty still dey', 'penalty is still active') : text;
  const originalReply = ctx.reply.bind(ctx);
  ctx.reply = (text, ...args) => originalReply(fixText(text), ...args);
  if (ctx.callbackQuery?.data === 'penalty_run') {
  await ctx.answerCbQuery('You cannot escape the penalty!', { show_alert: true });
  return;
}return next();
});

const userSchema = new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  username: String,
  className: { type: String, default: 'None' },
  level: { type: Number, default: 1 },
  xp: { type: Number, default: 0 },
  gold: { type: Number, default: 500 },
  hp: { type: Number, default: 100 },
  maxHp: { type: Number, default: 100 },
  mp: { type: Number, default: 50 },
  maxMp: { type: Number, default: 50 },
  attack: { type: Number, default: 15 },
  potions: { type: Number, default: 3 },
  inventory: { type: Map, of: Number, default: {} },weapon: { type: String, default: 'Wooden Sword' },armor: { type: String, default: 'Cloth Armor' },
  enemyHp: { type: Number, default: 0 },
  enemyName: { type: String, default: '' },
  lastDaily: { type: Date, default: null },
  dailyStreak: { type: Number, default: 0 }
});
const User = mongoose.models.User || mongoose.model('User', userSchema);

const classes = {
  Warrior: { hp: 140, attack: 18, mp: 50 },
  Mage: { hp: 90, attack: 25, mp: 80 },
  Archer: { hp: 110, attack: 21, mp: 60 },
  Assassin: { hp: 100, attack: 24, mp: 60 }
};

const skills = {
  Warrior: { name: 'Power Slash', mp: 20, mult: 1.8 },
  Mage: { name: 'Fireball', mp: 25, mult: 2.2 },
  Archer: { name: 'Power Shot', mp: 20, mult: 1.9 },
  Assassin: { name: 'Shadow Strike', mp: 30, mult: 2.6 }
};

const enemies = [
  { name: 'Slime', hp: 50, attack: 8, gold: 40, xp: 20 },
  { name: 'Goblin', hp: 80, attack: 12, gold: 70, xp: 35 },
  { name: 'Orc', hp: 120, attack: 16, gold: 110, xp: 55 },
  { name: 'Dark Wolf', hp: 100, attack: 18, gold: 130, xp: 65 }
];

async function getUser(ctx) {
  let user = await User.findOne({ telegramId: ctx.from.id });
  if (!user) {
    user = await User.create({
      telegramId: ctx.from.id,
      username: ctx.from.username || ctx.from.first_name
    });
  }
  if (user.mp == null || user.maxMp == null) {
    user.maxMp = classes[user.className]?.mp || 50;
    user.mp = user.maxMp;
    await user.save();
  }
  return user;
}

function profileText(u) {
    const hpFilled = Math.max(0, Math.min(10, Math.round((u.hp / u.maxHp) * 10)));
  const hpBar = '█'.repeat(hpFilled) + '░'.repeat(10 - hpFilled);const skill = skills[u.className];
   return `👤 *${u.username}*\n⚔️ *${u.className}*\n\n⚪ *Hunter*\n🏅 Level: *${u.level}/100* · ✨ XP: *${u.xp}/100*\n❤️ HP: [${hpBar}] ${u.hp}/${u.maxHp}\n🔮 MP: *${u.mp}/${u.maxMp}*\n⚔️ Attack: *${u.attack}*\n\n📊 *Stats*\n  ✨ Skill: ${skill ? `${skill.name} (${skill.mp} MP)` : 'None'}\n  🔥 Daily Streak: *${u.dailyStreak || 0}*\n\n💰 *Wallet*\n  🪙 Gold: *${u.gold}*\n  🧪 Potions: *${u.potions}*\n\n🗡️ *Equipped*\n  ⚔️ Weapon: ${u.weapon}\n  🛡️ Armor: ${u.armor || 'Cloth Armor'}\n\n_Type /inventory to continue._`;
}

function battleKeyboard(user) {
  const skill = skills[user.className];
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Attack', 'battle_attack'), Markup.button.callback(`✨ ${skill.name}`, 'battle_skill')],
    [Markup.button.callback('🧪 Potion', 'battle_potion'), Markup.button.callback('🏃 Run', 'battle_run')]
  ]);
}

bot.start(async (ctx) => {
  const user = await getUser(ctx);
  if (user.className === 'None') {
    return ctx.reply('Welcome to NOXEN ⚔️\nChoose your class:', Markup.inlineKeyboard([
      [Markup.button.callback('🛡️ Warrior', 'class_Warrior'), Markup.button.callback('🧙 Mage', 'class_Mage')],
      [Markup.button.callback('🏹 Archer', 'class_Archer'), Markup.button.callback('🥷 Assassin', 'class_Assassin')]
    ]));
  }
  return ctx.reply(profileText(user), { parse_mode: 'Markdown' });
});

bot.command(['inventory', 'inv'], async (ctx) => {
  const user = await getUser(ctx);
  const items = user.inventory ? [...user.inventory.entries()].filter(([, n]) => n > 0) : [];
  const lines = items.length ? items.map(([name, n]) => `• ${name} x${n}`).join('\n') : 'No items yet. Hunt monsters to get drops.';
  return ctx.reply(`🎒 INVENTORY\n\n🧪 Potions: ${user.potions}\n🗡️ Weapon: ${user.weapon}\n🛡️ Armor: ${user.armor}\n🪙 Gold: ${user.gold}\n\n📦 Items:\n${lines}`);
});
bot.command('profile', async (ctx) => {
  const user = await getUser(ctx);
  const text = profileText(user);
  try {
    const photos = await ctx.telegram.getUserProfilePhotos(ctx.from.id, 0, 1);
    if (photos.total_count > 0) {
      const fileId = photos.photos[0].at(-1).file_id;
      return ctx.replyWithPhoto(fileId, { caption: text , parse_mode: 'Markdown'});
    }
  } catch (err) {
    console.log('PFP error:', err.message);
  }
  return ctx.reply(text, { parse_mode: 'Markdown' });
});

bot.command('top', async (ctx) => {
  const users = await User.find({ className: { $ne: 'None' } })
    .sort({ level: -1, xp: -1, gold: -1 })
    .limit(10);
  if (!users.length) return ctx.reply('🏆 No players yet.');
  const medals = ['🥇', '🥈', '🥉'];
  const lines = users.map((u, i) => {
    const rank = medals[i] || `${i + 1}.`;
    return `${rank} ${u.username} (${u.className})\n⭐ Level ${u.level} | ✨ ${u.xp} XP | 🪙 ${u.gold} gold`;
  });
  return ctx.reply(`🏆 NOXEN LEADERBOARD\n\n${lines.join('\n\n')}`);
});

bot.command('daily', async (ctx) => {
  const user = await getUser(ctx);
  const now = new Date();
  const today = now.toDateString();
  if (user.lastDaily && new Date(user.lastDaily).toDateString() === today) {
    return ctx.reply(`⏳ You have already claimed today's reward!\n🔥 Current streak: ${user.dailyStreak || 0} day(s)\nCome back tomorrow.`);
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (user.lastDaily && new Date(user.lastDaily).toDateString() === yesterday.toDateString()) {
    user.dailyStreak = (user.dailyStreak || 0) + 1;
  } else {
    user.dailyStreak = 1;
  }
  const reward = 100 + (user.dailyStreak * 20);
  user.gold += reward;
  user.lastDaily = now;
  await user.save();
  return ctx.reply(`🎁 Daily Reward Claimed!\n🪙 +${reward} gold\n🔥 Streak: ${user.dailyStreak} day(s)\n💰 Balance: ${user.gold} gold`);
});

bot.command('battle', async (ctx) => {
  const user = await getUser(ctx);
  if (user.className === 'None') return ctx.reply('Use /start to choose a class first.');
  if (user.hp <= 0) return ctx.reply('You have fainted 😵 Use /heal');
  const enemy = enemies[Math.floor(Math.random() * enemies.length)];
  user.enemyName = enemy.name;
  user.enemyHp = enemy.hp;
  await user.save();
  ctx.reply(`👹 A ${enemy.name} appeared!\n❤️ Enemy HP: ${enemy.hp}\n❤️ Your HP: ${user.hp}/${user.maxHp}\n🔮 Your MP: ${user.mp}/${user.maxMp}`, battleKeyboard(user));
});

bot.command('shop', async (ctx) => {
  const user = await getUser(ctx);
  ctx.reply(`🛒 NOXEN SHOP\n🪙 Gold: ${user.gold}\n\n🧪 Potion - 50 gold\n🗡️ Iron Sword (+10 attack) - 300 gold\n❤️ Full Heal - 100 gold`,
    Markup.inlineKeyboard([
      [Markup.button.callback('🧪 Buy Potion', 'buy_potion')],
      [Markup.button.callback('🗡️ Buy Iron Sword', 'buy_sword')],
      [Markup.button.callback('❤️ Full Heal', 'buy_heal')]
    ]));
});
bot.command('heal', async (ctx) => {
  const user = await getUser(ctx);
  if (user.potions <= 0) return ctx.reply('You have no potions. Buy in /shop');
  user.potions -= 1;
  user.hp = user.maxHp;
  user.mp = user.maxMp;
  await user.save();
  return ctx.reply(
    `🧪 Healed!\n❤️ HP: ${user.hp}/${user.maxHp}` +
    `\n🔮 MP: ${user.mp}/${user.maxMp}` +
    `\n🧪 Potions: ${user.potions}`
  );
});

bot.action(/^class_(.+)$/, async (ctx) => {
  const user = await getUser(ctx);
  const name = ctx.match[1];
  const c = classes[name];
  if (!c) return ctx.answerCbQuery();
  user.className = name;
  user.maxHp = c.hp;
  user.hp = c.hp;
  user.maxMp = c.mp;
  user.mp = c.mp;
  user.attack = c.attack;
  await user.save();
  await ctx.answerCbQuery();
  return ctx.reply(
    `✅ You are now a ${name}!\n\n` +
    profileText(user)
  );
});

bot.action('buy_potion', async (ctx) => {
  const user = await getUser(ctx);
  if (user.gold < 50) {
    return ctx.answerCbQuery(
      'Not enough gold!', { show_alert: true }
    );
  }
  user.gold -= 50;
  user.potions += 1;
  await user.save();
  await ctx.answerCbQuery('Potion bought!');
  return ctx.reply(
    `🧪 Potion bought!\n` +
    `Potions: ${user.potions}\nGold: ${user.gold}`
  );
});

bot.action('buy_sword', async (ctx) => {
  const user = await getUser(ctx);
  if (user.weapon === 'Iron Sword') {
    return ctx.answerCbQuery(
      'Already owned!', { show_alert: true }
    );
  }
  if (user.gold < 300) {
    return ctx.answerCbQuery(
      'Not enough gold!', { show_alert: true }
    );
  }
  user.gold -= 300;
  user.attack += 10;
  user.weapon = 'Iron Sword';
  await user.save();
  await ctx.answerCbQuery('Sword bought!');
  return ctx.reply(
    `🗡️ Iron Sword equipped!\n` +
    `Attack: ${user.attack}\nGold: ${user.gold}`
  );
});

bot.action('buy_heal', async (ctx) => {
  const user = await getUser(ctx);
  if (user.gold < 100) {
    return ctx.answerCbQuery(
      'Not enough gold!', { show_alert: true }
    );
  }
  user.gold -= 100;
  user.hp = user.maxHp;
  user.mp = user.maxMp;
  await user.save();
  await ctx.answerCbQuery('Fully healed!');
  return ctx.reply(
    `❤️ Fully healed!\nGold: ${user.gold}`
  );
});

async function enemyTurn(ctx, user, text) {
  const enemy = enemies.find(
    e => e.name === user.enemyName
  );
  if (!enemy) return ctx.reply(text);
  if (user.enemyHp <= 0) {
    user.gold += enemy.gold;
    user.xp += enemy.xp;
    let levelText = '';
    if (user.xp >= 100) {
      user.level += 1;
      user.xp -= 100;
      user.maxHp += 10;
      user.hp = user.maxHp;
      user.attack += 2;
      levelText =
        `\n⭐ Level up! Level ${user.level}`;
    }
    if (Math.random() < 0.6) {
  const drops = ['Slime Gel','Wolf Fang','Bone Shard','Iron Ore','Shadow Essence'];
  const drop = drops[Math.floor(Math.random() * drops.length)];
  if (!user.inventory) user.inventory = new Map();
  user.inventory.set(drop, (user.inventory.get(drop) || 0) + 1);
  user.markModified('inventory');
  levelText += `\n🎁 Drop: ${drop} x1`;
}user.enemyHp = 0;
    user.enemyName = '';
    await user.save();
    return ctx.reply(
      `${text}\n\n🏆 You defeated ${enemy.name}!` +
      `\n🪙 +${enemy.gold} gold` +
      `\n✨ +${enemy.xp} XP${levelText}`
    );
  }
  const dmg = enemy.attack +
    Math.floor(Math.random() * 6);
  user.hp -= dmg;
  if (user.hp <= 0) {
    user.hp = 0;
    user.enemyHp = 0;
    user.enemyName = '';
    await user.save();
    return ctx.reply(
      `${text}\n\n💥 ${enemy.name} dealt ${dmg}.` +
      `\n😵 You fainted! Use /heal`
    );
  }
  await user.save();
  return ctx.reply(
    `${text}\n\n💥 ${enemy.name} dealt ${dmg}.` +
    `\n👹 Enemy HP: ${user.enemyHp}` +
    `\n❤️ Your HP: ${user.hp}/${user.maxHp}` +
    `\n🔮 Your MP: ${user.mp}/${user.maxMp}`,
    battleKeyboard(user)
  );
}

bot.action('battle_attack', async (ctx) => {
  const user = await getUser(ctx);
  await ctx.answerCbQuery();
  if (!user.enemyName) {
    return ctx.reply('Use /battle first.');
  }
  const dmg = user.attack +
    Math.floor(Math.random() * 8);
  user.enemyHp -= dmg;
  return enemyTurn(
    ctx, user, `⚔️ You dealt ${dmg} damage!`
  );
});

bot.action('battle_skill', async (ctx) => {
  const user = await getUser(ctx);
  await ctx.answerCbQuery();
  if (!user.enemyName) {
    return ctx.reply('Use /battle first.');
  }
  const skill = skills[user.className];
  if (user.mp < skill.mp) {
    return ctx.reply(
      `🔮 Not enough MP! Need ${skill.mp}.`
    );
  }
  user.mp -= skill.mp;
  const dmg = Math.floor(
    user.attack * skill.mult
  ) + Math.floor(Math.random() * 8);
  user.enemyHp -= dmg;
  return enemyTurn(
    ctx, user,
    `✨ ${skill.name} dealt ${dmg} damage!`
  );
});

bot.action('battle_potion', async (ctx) => {
  const user = await getUser(ctx);
  await ctx.answerCbQuery();
  if (user.potions <= 0) {
    return ctx.reply('🧪 No potions left!');
  }
  user.potions -= 1;
  user.hp = Math.min(user.maxHp, user.hp + 50);
  user.mp = Math.min(user.maxMp, user.mp + 30);
  return enemyTurn(
    ctx, user, `🧪 Potion used! +50 HP, +30 MP`
  );
});

bot.action('battle_run', async (ctx) => {
  const user = await getUser(ctx);
  await ctx.answerCbQuery();
  user.enemyHp = 0;
  user.enemyName = '';
  await user.save();
  return ctx.reply('🏃 You ran away safely.');
});
let pvpQueue = null;
const pvpMatches = new Map();

function pvpKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(
      '⚔️ Attack', 'pvp_attack'
    )],
    [Markup.button.callback(
      '✨ Skill', 'pvp_skill'
    )],
    [Markup.button.callback(
      '🏃 Forfeit', 'pvp_run'
    )]
  ]);
}

function pvpText(m) {
  const turn = m.turn === m.p1.id
    ? m.p1.name : m.p2.name;
  return `⚔️ PVP BATTLE\n\n` +
    `👤 ${m.p1.name} (${m.p1.className})\n` +
    `❤️ HP: ${m.p1.hp}/${m.p1.maxHp} ` +
    `🔮 MP: ${m.p1.mp}/${m.p1.maxMp}\n\n` +
    `👤 ${m.p2.name} (${m.p2.className})\n` +
    `❤️ HP: ${m.p2.hp}/${m.p2.maxHp} ` +
    `🔮 MP: ${m.p2.mp}/${m.p2.maxMp}\n\n` +
    `🎯 Turn: ${turn}`;
}

async function sendPvp(ctx, m, text) {
  const msg = `${text}\n\n${pvpText(m)}`;
  await ctx.telegram.sendMessage(
    m.p1.id, msg, pvpKeyboard()
  );
  await ctx.telegram.sendMessage(
    m.p2.id, msg, pvpKeyboard()
  );
}

async function endPvp(ctx, m, winner, loser) {
  pvpMatches.delete(m.p1.id);
  pvpMatches.delete(m.p2.id);
  const w = await User.findOne({
    telegramId: winner.id
  });
  if (w) {
    w.gold += 150;
    w.xp += 40;
    if (w.xp >= 100) {
      w.level += 1;
      w.xp -= 100;
      w.maxHp += 10;
      w.attack += 2;
    }
    await w.save();
  }
  const text =
    `🏆 ${winner.name} wins PvP!\n` +
    `🪙 +150 gold ✨ +40 XP\n` +
    `💀 ${loser.name} lost.`;
  await ctx.telegram.sendMessage(m.p1.id, text);
  await ctx.telegram.sendMessage(m.p2.id, text);
}

bot.command('pvp', async (ctx) => {
  const user = await getUser(ctx);
  if (user.className === 'None') {
    return ctx.reply(
      'Use /start to choose a class first.'
    );
  }
  if (pvpMatches.has(ctx.from.id)) {
    return ctx.reply(
      'You are already in a PvP match!'
    );
  }
  const me = {
    id: ctx.from.id,
    name: user.username,
    className: user.className,
    hp: user.maxHp,
    maxHp: user.maxHp,
    mp: user.maxMp,
    maxMp: user.maxMp,
    attack: user.attack
  };
  if (!pvpQueue) {
    pvpQueue = me;
    return ctx.reply(
      '🔍 Searching for PvP opponent...\n' +
      'Waiting for another player to type /pvp'
    );
  }
  if (pvpQueue.id === me.id) {
    return ctx.reply(
      'You are already in the queue!'
    );
  }
  const m = {
    p1: pvpQueue,
    p2: me,
    turn: pvpQueue.id
  };
  pvpQueue = null;
  pvpMatches.set(m.p1.id, m);
  pvpMatches.set(m.p2.id, m);
  return sendPvp(ctx, m, '🔥 PvP found!');
});

bot.command('pvp_cancel', async (ctx) => {
  if (pvpQueue && pvpQueue.id === ctx.from.id) {
    pvpQueue = null;
    return ctx.reply('❌ PvP search cancelled.');
  }
  return ctx.reply('You are not in the queue.');
});

async function pvpMove(ctx, useSkill) {
  const m = pvpMatches.get(ctx.from.id);
  await ctx.answerCbQuery();
  if (!m) return ctx.reply('No PvP match.');
  if (m.turn !== ctx.from.id) {
    return ctx.reply('⏳ It is not your turn!');
  }
  const me = m.p1.id === ctx.from.id
    ? m.p1 : m.p2;
  const foe = m.p1.id === ctx.from.id
    ? m.p2 : m.p1;
  let dmg = me.attack +
    Math.floor(Math.random() * 8);
  let move = '⚔️ Attack';
  if (useSkill) {
    const skill = skills[me.className];
    if (me.mp < skill.mp) {
      return ctx.reply(
        `🔮 Not enough MP! Need ${skill.mp}.`
      );
    }
    me.mp -= skill.mp;
    dmg = Math.floor(me.attack * skill.mult) +
      Math.floor(Math.random() * 8);
    move = `✨ ${skill.name}`;
  }
  foe.hp -= dmg;
  if (foe.hp <= 0) {
    foe.hp = 0;
    return endPvp(ctx, m, me, foe);
  }
  m.turn = foe.id;
  return sendPvp(
    ctx, m,
    `${move} ${me.name} dealt ${dmg} damage!`
  );
}

bot.action('pvp_attack', ctx => pvpMove(ctx, false));
bot.action('pvp_skill', ctx => pvpMove(ctx, true));

bot.action('pvp_run', async (ctx) => {
  const m = pvpMatches.get(ctx.from.id);
  await ctx.answerCbQuery();
  if (!m) return ctx.reply('No PvP match.');
  const me = m.p1.id === ctx.from.id
    ? m.p1 : m.p2;
  const foe = m.p1.id === ctx.from.id
    ? m.p2 : m.p1;
  return endPvp(ctx, m, foe, me);
});

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    return bot.launch();
  })
  .then(() => console.log('Bot started'))
  .catch(err => console.error(err));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

async function sendPvp(ctx, m, text) {
  if (!m.chatId) m.chatId = ctx.chat.id;
  const msg = `${text}\n\n${pvpText(m)}`;
  if (m.chatId < 0) {
    return ctx.telegram.sendMessage(
      m.chatId, msg, pvpKeyboard()
    );
  }
  await ctx.telegram.sendMessage(
    m.p1.id, msg, pvpKeyboard()
  );
  await ctx.telegram.sendMessage(
    m.p2.id, msg, pvpKeyboard()
  );
}

async function endPvp(ctx, m, winner, loser) {
  pvpMatches.delete(m.p1.id);
  pvpMatches.delete(m.p2.id);
  const w = await User.findOne({
    telegramId: winner.id
  });
  if (w) {
    w.gold += 150;
    w.xp += 40;
    if (w.xp >= 100) {
      w.level += 1;
      w.xp -= 100;
      w.maxHp += 10;
      w.attack += 2;
    }
    await w.save();
  }
  const text =
    `🏆 ${winner.name} wins PvP!\n` +
    `🪙 +150 gold ✨ +40 XP\n` +
    `💀 ${loser.name} lost.`;
  if (m.chatId && m.chatId < 0) {
    return ctx.telegram.sendMessage(
      m.chatId, text
    );
  }
  await ctx.telegram.sendMessage(m.p1.id, text);
  await ctx.telegram.sendMessage(m.p2.id, text);
}

const classWeapons = {
  Warrior: [
    ['Wooden Sword', 0, 0],
    ['Iron Long Sword', 8, 150],
    ['Knight Blade', 16, 400],
    ['Dragon Slayer', 28, 1000]
  ],
  Mage: [
    ['Wooden Staff', 0, 0],
    ['Crystal Staff', 8, 150],
    ['Arcane Staff', 16, 400],
    ['Dragon Staff', 28, 1000]
  ],
  Assassin: [
    ['Rusty Dagger', 0, 0],
    ['Shadow Dagger', 8, 150],
    ['Venom Dagger', 16, 400],
    ['Phantom Dagger', 28, 1000]
  ],
  Archer: [
    ['Wooden Bow', 0, 0],
    ['Hunter Bow', 8, 150],
    ['Elven Bow', 16, 400],
    ['Phoenix Bow', 28, 1000]
  ]
};

const potionTiers = [
  [1, 30, 30],
  [2, 70, 60],
  [3, 120, 110],
  [4, 200, 180],
  [5, 9999, 300]
];

bot.command('class', async (ctx) => {
  const user = await getUser(ctx);
  const skill = skills[user.className];
  return ctx.reply(
    `🛡️ YOUR CLASS\n\n` +
    `👤 ${user.username}\n` +
    `🎭 Class: ${user.className}\n` +
    `⚔️ Weapon: ${user.weapon}\n` +
    `💥 Attack: ${user.attack}\n` +
    `❤️ HP: ${user.hp}/${user.maxHp}\n` +
    `🔮 MP: ${user.mp}/${user.maxMp}\n` +
    (skill
      ? `✨ Skill: ${skill.name} (${skill.mp} MP)`
      : '')
  );
});

bot.command('store', async (ctx) => {
  const user = await getUser(ctx);
  const weapons = classWeapons[user.className];
  if (!weapons) {
    return ctx.reply('Use /start to choose a class first.');
  }
  let text =
    `🛒 ${user.className.toUpperCase()} STORE\n` +
    `🪙 Gold: ${user.gold}\n` +
    `⚔️ Current: ${user.weapon}\n\nWEAPONS\n`;
  const rows = [];
  weapons.forEach((w, i) => {
    if (i === 0) return;
    text += `${w[0]} (+${w[1]} ATK) - ${w[2]} gold\n`;
    rows.push([Markup.button.callback(
      `⚔️ Buy ${w[0]}`, `buy_weapon_${i}`
    )]);
  });
  text += `\nPOTIONS (heal instantly)\n`;
  potionTiers.forEach(p => {
    text += `Tier ${p[0]} Potion: ` +
      `${p[1] === 9999 ? 'Full Heal' : '+' + p[1] + ' HP'}` +
      ` - ${p[2]} gold\n`;
    rows.push([Markup.button.callback(
      `🧪 Tier ${p[0]} Potion`, `buy_potion_${p[0]}`
    )]);
  });
  return ctx.reply(text, Markup.inlineKeyboard(rows));
});

bot.action(/buy_weapon_(\d)/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const weapons = classWeapons[user.className];
  const item = weapons[Number(ctx.match[1])];
  const current = weapons.find(w => w[0] === user.weapon);
  const currentBonus = current ? current[1] : 0;
  if (item[1] <= currentBonus) {
    return ctx.reply('You already have this weapon or a stronger one.');
  }
  if (user.gold < item[2]) {
    return ctx.reply(`❌ You need ${item[2]} gold. You have ${user.gold}.`);
  }
  user.gold -= item[2];
  user.attack += item[1] - currentBonus;
  user.weapon = item[0];
  await user.save();
  return ctx.reply(
    `✅ Bought ${item[0]}!\n💥 Attack is now ${user.attack}\n🪙 Gold left: ${user.gold}`
  );
});

bot.action(/buy_potion_(\d)/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const p = potionTiers[Number(ctx.match[1]) - 1];
  if (user.hp >= user.maxHp) {
    return ctx.reply('❤️ Your HP is already full.');
  }
  if (user.gold < p[2]) {
    return ctx.reply(`❌ You need ${p[2]} gold. You have ${user.gold}.`);
  }
  user.gold -= p[2];
  user.hp = Math.min(user.maxHp, user.hp + p[1]);
  await user.save();
  return ctx.reply(
    `🧪 Tier ${p[0]} Potion used!\n❤️ HP: ${user.hp}/${user.maxHp}\n🪙 Gold left: ${user.gold}`
  );
});

const systemData = new Map();

function getSystem(id) {
  const today = new Date().toDateString();
  let s = systemData.get(id);
  if (!s || s.date !== today) {
    s = {
      date: today,
      progress: 0,
      done: false,
      points: s ? s.points : 0
    };
    systemData.set(id, s);
  }
  return s;
}

function systemKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(
      '📋 Daily Quest', 'sys_quest'
    )],
    [Markup.button.callback(
      '💪 Train', 'sys_train'
    )],
    [
      Markup.button.callback(
        '💥 STR +', 'sys_str'
      ),
      Markup.button.callback(
        '❤️ VIT +', 'sys_vit'
      ),
      Markup.button.callback(
        '🔮 INT +', 'sys_int'
      )
    ]
  ]);
}

async function systemText(ctx) {
  const user = await getUser(ctx);
  const s = getSystem(ctx.from.id);
  return `[SYSTEM]\n\n` +
    `👤 Player: ${user.username}\n` +
    `🎭 Class: ${user.className}\n` +
    `⭐ Level: ${user.level}  ✨ XP: ${user.xp}/100\n` +
    `❤️ HP: ${user.hp}/${user.maxHp}\n` +
    `🔮 MP: ${user.mp}/${user.maxMp}\n` +
    `💥 Attack: ${user.attack}\n` +
    `🪙 Gold: ${user.gold}\n\n` +
    `📊 Stat Points: ${s.points}\n` +
    `📋 Daily Quest: ${s.done ? 'COMPLETE ✅' : s.progress + '/5 training'}`;
}

bot.command('system', async (ctx) => {
  return ctx.reply(
    await systemText(ctx),
    systemKeyboard()
  );
});

bot.action('sys_quest', async (ctx) => {
  await ctx.answerCbQuery();
  const s = getSystem(ctx.from.id);
  if (s.done) {
    return ctx.reply(
      '[NOTIFICATION]\nDaily Quest already complete ✅'
    );
  }
  return ctx.reply(
    `[DAILY QUEST]\n\n` +
    `💪 Push-ups: ${s.progress * 20}/100\n` +
    `🏃 Running: ${s.progress * 2}/10km\n` +
    `⚔️ Training: ${s.progress}/5\n\n` +
    `⚠️ WARNING: Failure to complete ` +
    `will result in Penalty Zone.\n\n` +
    `Tap 💪 Train for System window.`
  );
});

bot.action('sys_train', async (ctx) => {
  await ctx.answerCbQuery();
  const s = getSystem(ctx.from.id);
  if (s.done) {
    return ctx.reply(
      '[NOTIFICATION]\nDaily Quest complete ✅'
    );
  }
  s.progress += 1;
  if (s.progress >= 5) {
    s.done = true;
    s.points += 3;
    const user = await getUser(ctx);
    user.gold += 100;
    user.xp += 20;
    await user.save();
    return ctx.reply(
      `[NOTIFICATION]\n` +
      `🎉 Daily Quest Complete!\n\n` +
      `🎁 Rewards:\n` +
      `📊 +3 Stat Points\n` +
      `🪙 +100 Gold\n` +
      `✨ +20 XP\n\n` +
      `Use /system to allocate points.`
    );
  }
  return ctx.reply(
    `💪 Training ${s.progress}/5...\n` +
    `Keep going, Player.`
  );
});

async function allocate(ctx, type) {
  await ctx.answerCbQuery();
  const s = getSystem(ctx.from.id);
  if (s.points <= 0) {
    return ctx.reply(
      '[NOTIFICATION]\nNo stat points available.'
    );
  }
  const user = await getUser(ctx);
  s.points -= 1;
  let msg = '';
  if (type === 'str') {
    user.attack += 2;
    msg = `💥 Strength increased!\nAttack: ${user.attack}`;
  }
  if (type === 'vit') {
    user.maxHp += 10;
    user.hp += 10;
    msg = `❤️ Vitality increased!\nMax HP: ${user.maxHp}`;
  }
  if (type === 'int') {
    user.maxMp += 10;
    user.mp += 10;
    msg = `🔮 Intelligence increased!\nMax MP: ${user.maxMp}`;
  }
  await user.save();
  return ctx.reply(
    `[NOTIFICATION]\n${msg}\n` +
    `📊 Points left: ${s.points}`
  );
}

bot.action('sys_str', ctx => allocate(ctx, 'str'));
bot.action('sys_vit', ctx => allocate(ctx, 'vit'));
bot.action('sys_int', ctx => allocate(ctx, 'int'));

const SystemData = mongoose.model(
  'SystemData',
  new mongoose.Schema({
    telegramId: { type: Number, unique: true },
    date: String,
    progress: { type: Number, default: 0 },
    done: { type: Boolean, default: false },
    points: { type: Number, default: 0 }
  })
);

SystemData.find().then(rows => {
  rows.forEach(r => {
    systemData.set(r.telegramId, {
      date: r.date,
      progress: r.progress,
      done: r.done,
      points: r.points
    });
  });
  console.log('System data loaded');
}).catch(err => console.error(err));

setInterval(async () => {
  for (const [id, s] of systemData) {
    await SystemData.findOneAndUpdate(
      { telegramId: id },
      {
        date: s.date,
        progress: s.progress,
        done: s.done,
        points: s.points
      },
      { upsert: true }
    ).catch(() => {});
  }
}, 5000);

const systemExtra = new Map();

const SystemExtra = mongoose.model(
  'SystemExtra',
  new mongoose.Schema({
    telegramId: { type: Number, unique: true },
    agility: { type: Number, default: 0 },
    lastTrain: { type: Number, default: 0 }
  })
);

SystemExtra.find().then(rows => {
  rows.forEach(r => {
    systemExtra.set(r.telegramId, {
      agility: r.agility,
      lastTrain: r.lastTrain
    });
  });
}).catch(err => console.error(err));

setInterval(async () => {
  for (const [id, e] of systemExtra) {
    await SystemExtra.findOneAndUpdate(
      { telegramId: id },
      { agility: e.agility, lastTrain: e.lastTrain },
      { upsert: true }
    ).catch(() => {});
  }
}, 5000);

function getExtra(id) {
  if (!systemExtra.has(id)) {
    systemExtra.set(id, {
      agility: 0,
      lastTrain: 0
    });
  }
  return systemExtra.get(id);
}

const oldGetSystem = getSystem;
getSystem = function(id) {
  const s = oldGetSystem(id);
  const e = getExtra(id);
  return new Proxy(s, {
    set(target, prop, value) {
      if (prop === 'progress' &&
          value > target.progress) {
        const wait = 120000 -
          (Date.now() - e.lastTrain);
        if (wait > 0) {
          throw new Error(
            'COOLDOWN:' + Math.ceil(wait / 1000)
          );
        }
        e.lastTrain = Date.now();
      }
      target[prop] = value;
      return true;
    }
  });
};

bot.catch(async (err, ctx) => {
  if (err.message &&
      err.message.startsWith('COOLDOWN:')) {
    const sec = Number(err.message.split(':')[1]);
    const min = Math.floor(sec / 60);
    const rest = sec % 60;
    return ctx.reply(
      `[NOTIFICATION]\n⏳ Training cooldown!\n` +
      `Wait ${min}m ${rest}s before training again.`
    );
  }
  console.error(err);
});

function systemKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(
      '📋 Daily Quest', 'sys_quest'
    )],
    [Markup.button.callback(
      '💪 Train', 'sys_train'
    )],
    [
      Markup.button.callback('💥 STR +', 'sys_str'),
      Markup.button.callback('❤️ VIT +', 'sys_vit')
    ],
    [
      Markup.button.callback('🔮 INT +', 'sys_int'),
      Markup.button.callback('⚡ AGI +', 'sys_agi')
    ],
    [Markup.button.callback(
      '🌀 MP +', 'sys_mp'
    )]
  ]);
}

async function systemText(ctx) {
  const user = await getUser(ctx);
  const s = getSystem(ctx.from.id);
  const e = getExtra(ctx.from.id);
  return `[SYSTEM]\n\n` +
    `👤 Player: ${user.username}\n` +
    `🎭 Class: ${user.className}\n` +
    `⭐ Level: ${user.level}  ✨ XP: ${user.xp}/100\n` +
    `❤️ HP: ${user.hp}/${user.maxHp}\n` +
    `🔮 MP: ${user.mp}/${user.maxMp}\n` +
    `💥 Attack: ${user.attack}\n` +
    `⚡ Agility: ${e.agility}\n` +
    `🪙 Gold: ${user.gold}\n\n` +
    `📊 Stat Points: ${s.points}\n` +
    `📋 Daily Quest: ${s.done ? 'COMPLETE ✅' : s.progress + '/5 training'}`;
}

async function allocate(ctx, type) {
  await ctx.answerCbQuery();
  const s = getSystem(ctx.from.id);
  if (s.points <= 0) {
    return ctx.reply(
      '[NOTIFICATION]\nNo stat points available.'
    );
  }
  const user = await getUser(ctx);
  const e = getExtra(ctx.from.id);
  s.points -= 1;
  let msg = '';
  if (type === 'str') {
    user.attack += 2;
    msg = `💥 Strength increased!\nAttack: ${user.attack}`;
  }
  if (type === 'vit') {
    user.maxHp += 10;
    user.hp += 10;
    msg = `❤️ Vitality increased!\nMax HP: ${user.maxHp}`;
  }
  if (type === 'int') {
    user.maxMp += 10;
    user.mp += 10;
    msg = `🔮 Intelligence increased!\nMax MP: ${user.maxMp}`;
  }
  if (type === 'agi') {
    e.agility += 1;
    msg = `⚡ Agility increased!\nAgility: ${e.agility}`;
  }
  if (type === 'mp') {
    user.maxMp += 15;
    user.mp += 15;
    msg = `🌀 MP increased!\nMax MP: ${user.maxMp}`;
  }
  await user.save();
  return ctx.reply(
    `[NOTIFICATION]\n${msg}\n` +
    `📊 Points left: ${s.points}`
  );
}

bot.action('sys_agi', ctx => allocate(ctx, 'agi'));
bot.action('sys_mp', ctx => allocate(ctx, 'mp'));

const dailyQuests = [
  ['💪 Strength Training', 'Complete 100 push-ups'],
  ['🏃 Endurance Run', 'Run 10km'],
  ['⚔️ Weapon Training', 'Swing your weapon 500 times'],
  ['🧘 Mana Meditation', 'Meditate and control your mana'],
  ['👹 Monster Hunt Training', 'Hunt training monsters']
];

function todayQuest() {
  const day = Math.floor(
    Date.now() / 86400000
  );
  return dailyQuests[day % dailyQuests.length];
}

const penaltyOwed = new Map();
const penaltyFights = new Map();

const PenaltyData = mongoose.model(
  'PenaltyData',
  new mongoose.Schema({
    telegramId: { type: Number, unique: true },
    owed: { type: Boolean, default: false }
  })
);

PenaltyData.find().then(rows => {
  rows.forEach(r =>
    penaltyOwed.set(r.telegramId, r.owed)
  );
}).catch(err => console.error(err));

setInterval(async () => {
  for (const [id, owed] of penaltyOwed) {
    await PenaltyData.findOneAndUpdate(
      { telegramId: id },
      { owed },
      { upsert: true }
    ).catch(() => {});
  }
}, 5000);

const oldGetSystem2 = getSystem;
getSystem = function(id) {
  const before = systemData.get(id);
  const today = new Date().toDateString();
  if (before && before.date !== today &&
      !before.done) {
    penaltyOwed.set(id, true);
  }
  return oldGetSystem2(id);
};

bot.catch(async (err, ctx) => {
  if (!err.message) return console.error(err);
  if (err.message.startsWith('COOLDOWN:')) {
    const sec = Number(err.message.split(':')[1]);
    return ctx.reply(
      `[NOTIFICATION]\n⏳ Training cooldown!\n` +
      `Wait ${Math.floor(sec / 60)}m ${sec % 60}s.`
    );
  }
  console.error(err);
});

bot.command('dailyquest', async (ctx) => {
  const s = getSystem(ctx.from.id);
  const q = todayQuest();
  if (penaltyOwed.get(ctx.from.id)) {
    return ctx.reply(
      `[WARNING]\n⚠️ You failed yesterday's quest!\n` +
      `You have been transferred to the Penalty Zone.\n\n` +
      `Use /penalty to fight the boss.`
    );
  }
  return ctx.reply(
    `[DAILY QUEST]\n\n${q[0]}\n${q[1]}\n\n` +
    `Progress: ${s.done ? 'COMPLETE ✅' : s.progress + '/5'}\n` +
    `🎁 Reward: +3 Stat Points, +100 Gold, +20 XP\n\n` +
    `Use /system and tap 💪 Train.`
  );
});

function penaltyKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(
      '⚔️ Attack', 'penalty_attack'
    )],
    [Markup.button.callback(
      '✨ Skill', 'penalty_skill'
    )],
    [Markup.button.callback(
      '🏃 Run', 'penalty_run'
    )]
  ]);
}

bot.command('penalty', async (ctx) => {
  const user = await getUser(ctx);
  getSystem(ctx.from.id);
  if (!penaltyOwed.get(ctx.from.id)) {
    return ctx.reply(
      '[SYSTEM]\nNo penalty. Complete your Daily Quest.'
    );
  }
  penaltyFights.set(ctx.from.id, {
    bossHp: 300,
    bossMaxHp: 300,
    hp: user.hp,
    mp: user.mp
  });
  return ctx.reply(
    `⚠️ PENALTY ZONE ⚠️\n\n` +
    `👹 Giant Desert Centipede Lv.30\n` +
    `❤️ Boss HP: 300/300\n\n` +
    `👤 ${user.username}\n` +
    `❤️ HP: ${user.hp}/${user.maxHp}\n`
 +
    `🔮 MP: ${user.mp}/${user.maxMp}`,
    penaltyKeyboard()
  );
});

async function penaltyMove(ctx, useSkill) {
  await ctx.answerCbQuery();
  const f = penaltyFights.get(ctx.from.id);
  if (!f) return ctx.reply('No Penalty Zone fight.');
  const user = await getUser(ctx);
  const e = getExtra(ctx.from.id);
  let dmg = user.attack +
    Math.floor(Math.random() * 10);
  let move = '⚔️ Attack';
  if (useSkill) {
    const skill = skills[user.className];
    if (f.mp < skill.mp) {
      return ctx.reply(
        `🔮 Not enough MP! Need ${skill.mp}.`
      );
    }
    f.mp -= skill.mp;
    dmg = Math.floor(user.attack * skill.mult) +
      Math.floor(Math.random() * 10);
    move = `✨ ${skill.name}`;
  }
  f.bossHp -= dmg;
  if (f.bossHp <= 0) {
    penaltyFights.delete(ctx.from.id);
    penaltyOwed.set(ctx.from.id, false);
    user.hp = Math.max(1, f.hp);
    user.mp = f.mp;
    user.gold += 50;
    await user.save();
    return ctx.reply(
      `🏆 PENALTY ZONE CLEARED!\n` +
      `${move} dealt ${dmg} damage!\n` +
      `👹 Giant Desert Centipede defeated!\n` +
      `🪙 +50 Gold\n\n` +
      `Daily Quest is now open. Use /dailyquest`
    );
  }
  const dodgeChance = Math.min(30, e.agility * 2);
  let bossText = '';
  if (Math.random() * 100 < dodgeChance) {
    bossText = `⚡ You dodged the boss attack!`;
  } else {
    const bossDmg = 18 +
      Math.floor(Math.random() * 12);
    f.hp -= bossDmg;
    bossText = `👹 Boss dealt ${bossDmg} damage!`;
  }
  if (f.hp <= 0) {
    penaltyFights.delete(ctx.from.id);
    user.hp = 1;
    user.mp = f.mp;
    await user.save();
    return ctx.reply(
      `💀 You were defeated in the Penalty Zone!\n` +
      `❤️ HP left: 1\n` +
      `Heal up and use /penalty to try again.`
    );
  }
  return ctx.reply(
    `${move} dealt ${dmg} damage!\n${bossText}\n\n` +
    `👹 Boss HP: ${f.bossHp}/${f.bossMaxHp}\n` +
    `❤️ Your HP: ${f.hp}/${user.maxHp}\n` +
    `🔮 MP: ${f.mp}/${user.maxMp}`,
    penaltyKeyboard()
  );
}

bot.action('penalty_attack',
  ctx => penaltyMove(ctx, false));
bot.action('penalty_skill',
  ctx => penaltyMove(ctx, true));
bot.action('penalty_run', async (ctx) => {
  await ctx.answerCbQuery();
  penaltyFights.delete(ctx.from.id);
  return ctx.reply(
    '🏃 You escaped... but penalty still dey. Use /penalty when ready.'
  );
});

// Level up stat points
const knownLevels = new Map();
let levelsLoaded = false;

setInterval(async () => {
  try {
    const users = await User.find();
    for (const u of users) {
      const old = knownLevels.get(u.telegramId);
      if (levelsLoaded && old !== undefined &&
          u.level > old) {
        const gained = (u.level - old) * 3;
        getExtra(u.telegramId).statPoints += gained;
        bot.telegram.sendMessage(
          u.telegramId,
          `[LEVEL UP]\n🎉 You reached Lv.${u.level}!\n` +
          `✨ +${gained} Stat Points\n` +
          `Use /system to allocate them.`
        ).catch(() => {});
      }
      knownLevels.set(u.telegramId, u.level);
    }
    levelsLoaded = true;
  } catch (err) {
    console.error(err);
  }
}, 4000);

// Solo Gate Dungeon
const gates = {
  E: { req: 1, hp: 60, atk: 6, gold: 80, xp: 30 },
  D: { req: 5, hp: 110, atk: 10, gold: 150, xp: 55 },
  C: { req: 10, hp: 180, atk: 15, gold: 260, xp: 90 },
  B: { req: 15, hp: 280, atk: 21, gold: 420, xp: 140 },
  A: { req: 20, hp: 420, atk: 28, gold: 650, xp: 210 },
  S: { req: 25, hp: 650, atk: 38, gold: 1000, xp: 320 }
};

const gateMonsters = [
  '👺 Goblin', '🐺 Dire Wolf',
  '💀 Skeleton', '👹 Orc',
  '🕷️ Giant Spider', '🧌 Troll'
];

const gateBosses = {
  E: '👹 Goblin King',
  D: '🐺 Alpha Dire Wolf',
  C: '💀 Skeleton Knight',
  B: '🧌 Troll Chief',
  A: '🐍 Giant Serpent',
  S: '🐉 Ancient Dragon'
};

const gateFights = new Map();

bot.command('gate', async (ctx) => {
  const user = await getUser(ctx);
  const rows = Object.keys(gates).map(r => [
    Markup.button.callback(
      `${r}-Rank Gate (Lv.${gates[r].req}+)`,
      `gate_${r}`
    )
  ]);
  return ctx.reply(
    `🚪 GATES\n\n👤 ${user.username} Lv.${user.level}\n` +
    `❤️ HP: ${user.hp}/${user.maxHp}\n\n` +
    `Choose a gate. 3 floors, then Boss!`,
    Markup.inlineKeyboard(rows)
  );
});

function gateKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback(
      '⚔️ Attack', 'gate_attack'
    )],
    [Markup.button.callback(
      '✨ Skill', 'gate_skill'
    )],
    [Markup.button.callback(
      '🏃 Escape Gate', 'gate_run'
    )]
  ]);
}

function spawnGateMonster(f) {
  const g = gates[f.rank];
  const boss = f.floor > 3;
  f.boss = boss;
  f.monster = boss
    ? gateBosses[f.rank]
    : gateMonsters[
        Math.floor(Math.random() *
          gateMonsters.length)
      ];
  f.monsterMaxHp = boss
    ? g.hp * 2
    : g.hp + (f.floor - 1) * 20;
  f.monsterHp = f.monsterMaxHp;
  f.monsterAtk = boss ? g.atk + 8 : g.atk;
}

function gateText(user, f, extra) {
  return `${extra ? extra + '\n\n' : ''}` +
    `🚪 ${f.rank}-Rank Gate\n` +
    `${f.boss ? '👑 BOSS FLOOR' :
      '🏯 Floor ' + f.floor + '/3'}\n\n` +
    `${f.monster}\n` +
    `❤️ Monster HP: ${f.monsterHp}/${f.monsterMaxHp}\n\n` +
    `👤 ${user.username}\n` +
    `❤️ HP: ${f.hp}/${user.maxHp}\n` +
    `🔮 MP: ${f.mp}/${user.maxMp}`;
}

Object.keys(gates).forEach(rank => {
  bot.action(`gate_${rank}`, async (ctx) => {
    await ctx.answerCbQuery();
    const user = await getUser(ctx);
    if (user.level < gates[rank].req) {
      return ctx.reply(
        `🔒 Need Lv.${gates[rank].req} for ${rank}-Rank Gate.`
      );
    }
    const f = {
      rank, floor: 1,
      hp: user.hp, mp: user.mp
    };
    spawnGateMonster(f);
    gateFights.set(ctx.from.id, f);
    return ctx.reply(
      gateText(user, f, '🚪 You entered the gate!'),
      gateKeyboard()
    );
  });
});

async function gateMove(ctx, useSkill) {
  await ctx.answerCbQuery();
  const f = gateFights.get(ctx.from.id);
  if (!f) return ctx.reply('No gate fight. Use /gate');
  const user = await getUser(ctx);
  const e = getExtra(ctx.from.id);
  let dmg = user.attack +
    Math.floor(Math.random() * 10);
  let move = '⚔️ Attack';
  if (useSkill) {
    const skill = skills[user.className];
    if (f.mp < skill.mp) {
      return ctx.reply(
        `🔮 Not enough MP! Need ${skill.mp}.`
      );
    }
    f.mp -= skill.mp;
    dmg = Math.floor(user.attack * skill.mult) +
      Math.floor(Math.random() * 10);
    move = `✨ ${skill.name}`;
  }
  f.monsterHp -= dmg;
  if (f.monsterHp <= 0) {
    if (f.boss) {
      const g = gates[f.rank];
      gateFights.delete(ctx.from.id);
      user.hp = Math.max(1, f.hp);
      user.mp = f.mp;
      user.gold += g.gold;
      user.xp += g.xp;
      let levelText = '';
      while (user.xp >= user.level * 100) {
        user.xp -= user.level * 100;
        user.level += 1;
        user.maxHp += 20;
        user.maxMp += 10;
        user.attack += 3;
        user.defense += 2;
        user.hp = user.maxHp;
        user.mp = user.maxMp;
        levelText += `\n🎉 LEVEL UP! Lv.${user.level}`;
      }
      await user.save();
      return ctx.reply(
        `🏆 GATE CLEARED!\n` +
        `${move} dealt ${dmg} damage!\n` +
        `${f.monster} defeated!\n\n` +
        `🪙 +${g.gold} Gold\n⭐ +${g.xp} XP` +
        levelText
      );
    }
    f.floor += 1;
    spawnGateMonster(f);
    return ctx.reply(
      gateText(user, f,
        `✅ ${move} dealt ${dmg}! Monster defeated!`),
      gateKeyboard()
    );
  }
  let monsterText = '';
  if (Math.random() * 100 <
      Math.min(30, e.agility * 2)) {
    monsterText = '⚡ You dodged!';
  } else {
    const mdmg = Math.max(1,
      f.monsterAtk - Math.floor(user.defense / 2) +
      Math.floor(Math.random() * 6));
    f.hp -= mdmg;
    monsterText =
      `${f.monster} dealt ${mdmg} damage!`;
  }
  if (f.hp <= 0) {
    gateFights.delete(ctx.from.id);
    user.hp = 1;
    user.mp = f.mp;
    await user.save();
    return ctx.reply(
      `💀 You died in the ${f.rank}-Rank Gate!\n` +
      `❤️ HP left: 1. Heal and try again.`
    );
  }
  return ctx.reply(
    gateText(user, f,
      `${move} dealt ${dmg} damage!\n${monsterText}`),
    gateKeyboard()
  );
}

bot.action('gate_attack',
  ctx => gateMove(ctx, false));
bot.action('gate_skill',
  ctx => gateMove(ctx, true));
bot.action('gate_run', async (ctx) => {
  await ctx.answerCbQuery();
  const f = gateFights.get(ctx.from.id);
  gateFights.delete(ctx.from.id);
  if (f) {
    const user = await getUser(ctx);
    user.hp = Math.max(1, f.hp);
    user.mp = f.mp;
    await user.save();
  }
  return ctx.reply('🏃 You escaped the gate.');
});

// Defense fix
const oldGetUser = getUser;
getUser = async (ctx) => {
  const user = await oldGetUser(ctx);
  if (user.defense === undefined) {
    Object.defineProperty(user, 'defense', {
      value: 2 + user.level,
      writable: true
    });
  }
  return user;
};

// Gate difficulty increase
gates.E = { req: 3, hp: 170, atk: 14, gold: 120, xp: 45 };
gates.D = { req: 8, hp: 280, atk: 20, gold: 220, xp: 80 };
gates.C = { req: 14, hp: 430, atk: 28, gold: 380, xp: 130 };
gates.B = { req: 20, hp: 650, atk: 38, gold: 600, xp: 200 };
gates.A = { req: 27, hp: 950, atk: 50, gold: 900, xp: 300 };
gates.S = { req: 35, hp: 1500, atk: 65, gold: 1500, xp: 450 };

// Mod Commands
async function isMod(ctx) {
  if (ctx.chat.type === 'private') return false;
  const member = await ctx.telegram
    .getChatMember(ctx.chat.id, ctx.from.id);
  return ['administrator', 'creator']
    .includes(member.status);
}

function modTarget(ctx) {
  const reply = ctx.message.reply_to_message;
  return reply ? reply.from : null;
}

async function modCheck(ctx) {
  if (!(await isMod(ctx))) {
    await ctx.reply('🚫 Admins only.');
    return null;
  }
  const target = modTarget(ctx);
  if (!target) {
    await ctx.reply(
      'Reply to the person message first.'
    );
    return null;
  }
  if (target.id === ctx.from.id) {
    await ctx.reply('You no fit mod yourself 😅');
    return null;
  }
  return target;
}

bot.command('ban', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  await ctx.telegram.banChatMember(
    ctx.chat.id, target.id
  );
  return ctx.reply(
    `🔨 ${target.first_name} don chop ban.`
  );
});

bot.command('unban', async (ctx) => {
  if (!(await isMod(ctx))) {
    return ctx.reply('🚫 Admins only.');
  }
  const target = modTarget(ctx);
  if (!target) {
    return ctx.reply('Reply to their message.');
  }
  await ctx.telegram.unbanChatMember(
    ctx.chat.id, target.id
  );
  return ctx.reply(
    `✅ ${target.first_name} unbanned.`
  );
});

bot.command('kick', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  await ctx.telegram.banChatMember(
    ctx.chat.id, target.id
  );
  await ctx.telegram.unbanChatMember(
    ctx.chat.id, target.id
  );
  return ctx.reply(
    `👢 ${target.first_name} don chop kick.`
  );
});

bot.command('mute', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  const mins = parseInt(
    ctx.message.text.split(' ')[1]
  ) || 10;
  await ctx.telegram.restrictChatMember(
    ctx.chat.id, target.id,
    {
      permissions: { can_send_messages: false },
      until_date: Math.floor(Date.now() / 1000) +
        mins * 60
    }
  );
  return ctx.reply(
    `🔇 ${target.first_name} muted for ${mins} mins.`
  );
});

bot.command('unmute', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  await ctx.telegram.restrictChatMember(
    ctx.chat.id, target.id,
    {
      permissions: {
        can_send_messages: true,
        can_send_photos: true,
        can_send_videos: true,
        can_send_documents: true,
        can_send_audios: true,
        can_send_voice_notes: true,
        can_send_video_notes: true,
        can_send_polls: true,
        can_send_other_messages: true,
        can_add_web_page_previews: true
      }
    }
  );
  return ctx.reply(
    `🔊 ${target.first_name} unmuted.`
  );
});

// Mod Commands
async function isMod(ctx) {
  if (ctx.chat.type === 'private') return false;
  const member = await ctx.telegram
    .getChatMember(ctx.chat.id, ctx.from.id);
  return ['administrator', 'creator']
    .includes(member.status);
}

function modTarget(ctx) {
  const reply = ctx.message.reply_to_message;
  return reply ? reply.from : null;
}

async function modCheck(ctx) {
  if (!(await isMod(ctx))) {
    await ctx.reply('🚫 Admins only.');
    return null;
  }
  const target = modTarget(ctx);
  if (!target) {
    await ctx.reply(
      'Reply to the person message first.'
    );
    return null;
  }
  if (target.id === ctx.from.id) {
    await ctx.reply('You no fit mod yourself 😅');
    return null;
  }
  return target;
}

bot.command('ban', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  await ctx.telegram.banChatMember(
    ctx.chat.id, target.id
  );
  return ctx.reply(
    `🔨 ${target.first_name} don chop ban.`
  );
});

bot.command('unban', async (ctx) => {
  if (!(await isMod(ctx))) {
    return ctx.reply('🚫 Admins only.');
  }
  const target = modTarget(ctx);
  if (!target) {
    return ctx.reply('Reply to their message.');
  }
  await ctx.telegram.unbanChatMember(
    ctx.chat.id, target.id
  );
  return ctx.reply(
    `✅ ${target.first_name} unbanned.`
  );
});

bot.command('kick', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  await ctx.telegram.banChatMember(
    ctx.chat.id, target.id
  );
  await ctx.telegram.unbanChatMember(
    ctx.chat.id, target.id
  );
  return ctx.reply(
    `👢 ${target.first_name} don chop kick.`
  );
});

bot.command('mute', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  const mins = parseInt(
    ctx.message.text.split(' ')[1]
  ) || 10;
  await ctx.telegram.restrictChatMember(
    ctx.chat.id, target.id,
    {
      permissions: { can_send_messages: false },
      until_date: Math.floor(Date.now() / 1000) +
        mins * 60
    }
  );
  return ctx.reply(
    `🔇 ${target.first_name} muted for ${mins} mins.`
  );
});

bot.command('unmute', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  await ctx.telegram.restrictChatMember(
    ctx.chat.id, target.id,
    {
      permissions: {
        can_send_messages: true,
        can_send_photos: true,
        can_send_videos: true,
        can_send_documents: true,
        can_send_audios: true,
        can_send_voice_notes: true,
        can_send_video_notes: true,
        can_send_polls: true,
        can_send_other_messages: true,
        can_add_web_page_previews: true
      }
    }
  );
  return ctx.reply(
    `🔊 ${target.first_name} unmuted.`
  );
});

const warns = new Map();

bot.command('warn', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  const key = `${ctx.chat.id}:${target.id}`;
  const count = (warns.get(key) || 0) + 1;
  if (count >= 3) {
    warns.set(key, 0);
    await ctx.telegram.restrictChatMember(
      ctx.chat.id, target.id,
      {
        permissions: { can_send_messages: false },
        until_date: Math.floor(Date.now() / 1000) +
          60 * 60
      }
    );
    return ctx.reply(
      `⚠️ ${target.first_name} reach 3 warns!\n` +
      `🔇 Muted for 1 hour.`
    );
  }
  warns.set(key, count);
  return ctx.reply(
    `⚠️ ${target.first_name} warned (${count}/3)`
  );
});

bot.command('unwarn', async (ctx) => {
  const target = await modCheck(ctx);
  if (!target) return;
  const key = `${ctx.chat.id}:${target.id}`;
  const count = Math.max(
    0, (warns.get(key) || 0) - 1
  );
  warns.set(key, count);
  return ctx.reply(
    `✅ ${target.first_name} warns: ${count}/3`
  );
});

bot.command('purge', async (ctx) => {
  if (!(await isMod(ctx))) {
    return ctx.reply('🚫 Admins only.');
  }
  let amount = parseInt(
    ctx.message.text.split(' ')[1]
  ) || 10;
  amount = Math.min(amount, 100);
  const start = ctx.message.message_id;
  for (let i = 0; i <= amount; i++) {
    try {
      await ctx.telegram.deleteMessage(
        ctx.chat.id, start - i
      );
    } catch (e) {}
  }
});

bot.command('pin', async (ctx) => {
  if (!(await isMod(ctx))) {
    return ctx.reply('🚫 Admins only.');
  }
  const reply = ctx.message.reply_to_message;
  if (!reply) {
    return ctx.reply('Reply to message to pin.');
  }
  await ctx.telegram.pinChatMessage(
    ctx.chat.id, reply.message_id
  );
  return ctx.reply('📌 Pinned.');
});

bot.command('unpin', async (ctx) => {
  if (!(await isMod(ctx))) {
    return ctx.reply('🚫 Admins only.');
  }
  await ctx.telegram.unpinChatMessage(ctx.chat.id);
  return ctx.reply('📌 Unpinned.');
});

bot.catch((err, ctx) => {
  console.log(err);
  return ctx.reply('❌ Error: ' + err.message);
});

async function canPromote(ctx) {
  if (ctx.chat.type === 'private') return false;
  const member = await ctx.telegram
    .getChatMember(ctx.chat.id, ctx.from.id);
  return member.status === 'creator' ||
    member.can_promote_members === true;
}

bot.command('promote', async (ctx) => {
  if (!(await canPromote(ctx))) {
    return ctx.reply(
      '🚫 Only owner / admins wey fit promote.'
    );
  }
  const target = modTarget(ctx);
  if (!target) {
    return ctx.reply(
      'Reply to the person message first.'
    );
  }
  await ctx.telegram.promoteChatMember(
    ctx.chat.id, target.id,
    {
      can_manage_chat: true,
      can_delete_messages: true,
      can_restrict_members: true,
      can_pin_messages: true,
      can_invite_users: true,
      can_manage_video_chats: true,
      can_promote_members: false
    }
  );
  return ctx.reply(
    `🛡️ ${target.first_name} don become mod!`
  );
});

bot.command('demote', async (ctx) => {
  if (!(await canPromote(ctx))) {
    return ctx.reply(
      '🚫 Only owner / admins wey fit promote.'
    );
  }
  const target = modTarget(ctx);
  if (!target) {
    return ctx.reply(
      'Reply to the person message first.'
    );
  }
  await ctx.telegram.promoteChatMember(
    ctx.chat.id, target.id,
    {
      can_manage_chat: false,
      can_delete_messages: false,
      can_restrict_members: false,
      can_pin_messages: false,
      can_invite_users: false,
      can_manage_video_chats: false,
      can_promote_members: false
    }
  );
  return ctx.reply(
    `📉 ${target.first_name} mod don remove.`
  );
});

// English replies fix
const oldSendMessage =
  bot.telegram.sendMessage.bind(bot.telegram);
bot.telegram.sendMessage =
  (chatId, text, ...rest) => {
    if (typeof text === 'string') {
      text = text
        .replace('don chop ban', 'has been banned')
        .replace('don chop kick', 'has been kicked')
        .replace('don become mod',
          'is now a moderator')
        .replace('mod don remove',
          'is no longer a moderator');
    }
    return oldSendMessage(chatId, text, ...rest);
  };
const oldSend = bot.telegram.sendMessage.bind(bot.telegram);
bot.telegram.sendMessage = (id, text, ...r) => {
  if (typeof text === 'string') {
    text = text.replace('don become mod', 'is now a moderator');
    text = text.replace('mod don remove', 'is no longer a moderator');
    text = text.replace('don chop ban', 'has been banned');
    text = text.replace('don chop kick', 'has been kicked');
  }
  return oldSend(id, text, ...r);
};
// english test
const { Telegram } = require('telegraf');
const oldProtoSend = Telegram.prototype.sendMessage;
Telegram.prototype.sendMessage = function (id, text, ...r) {
  if (typeof text === 'string') {
    text = text.replace('don become mod', 'is now a moderator');
    text = text.replace('mod don remove', 'is no longer a moderator');
    text = text.replace('don chop ban', 'has been banned');
    text = text.replace('don chop kick', 'has been kicked');
  }
  return oldProtoSend.call(this, id, text, ...r);
};
bot.command('sell', async (ctx) => {
  const prices = {'Slime Gel':10,'Wolf Fang':25,'Bone Shard':20,'Iron Ore':40,'Shadow Essence':100};
  const user = await User.findOne({ telegramId: ctx.from.id });
  if (!user) return ctx.reply('Use /start first.');
  let args = ctx.message.text.split(' ').slice(1);
  if (!args.length) return ctx.reply('💰 Sell prices:\n' + Object.entries(prices).map(([k,v]) => `${k}: ${v} gold`).join('\n') + '\n\nUse: /sell Slime Gel 1');
  let qty = 1;
  if (!isNaN(args[args.length-1])) qty = parseInt(args.pop());
  const name = args.join(' ').toLowerCase();
  const item = Object.keys(prices).find(k => k.toLowerCase() === name);
  if (!item) return ctx.reply('Unknown item. Use /sell to see prices.');
  const have = user.inventory?.get(item) || 0;
  if (have < qty || qty < 1) return ctx.reply(`You only have ${have}x ${item}.`);
  if (have === qty) user.inventory.delete(item); else user.inventory.set(item, have - qty);
  user.markModified('inventory');
  user.gold += prices[item] * qty;
  await user.save();
  ctx.reply(`💰 Sold ${item} x${qty} for ${prices[item] * qty} gold.\nGold: ${user.gold}`);
});
// Town System
function townKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🏨 Inn', 'town_inn'), Markup.button.callback('🏥 Hospital', 'town_hospital')],
    [Markup.button.callback('⚔️ Guild', 'town_guild'), Markup.button.callback('🛒 Shop', 'town_shop')],
    [Markup.button.callback('🔨 Blacksmith', 'town_smith'), Markup.button.callback('🍺 Tavern', 'town_tavern')],
    [Markup.button.callback('🏋️ Training', 'town_training'), Markup.button.callback('⛪ Temple', 'town_temple')],
    [Markup.button.callback('🚪 Leave Town', 'town_leave')]
  ]);
}
function townText(u) {
  return `🏰 *Aurelia Town*\n\nWelcome, *${u.username}*. Where you wan go?\n\n❤️ HP: *${u.hp}/${u.maxHp}* · 🔮 MP: *${u.mp}/${u.maxMp}*\n🪙 Gold: *${u.gold}*`;
}
function backKeyboard() {
  return Markup.inlineKeyboard([[Markup.button.callback('⬅️ Back to Town', 'town_home')]]);
}
bot.command(['town', 'travel'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(townText(user), { parse_mode: 'Markdown', ...townKeyboard() });
});
bot.action('town_home', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(townText(user), { parse_mode: 'Markdown', ...townKeyboard() });
});
bot.action('town_inn', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(`🏨 *Inn*\n\nRest restore HP and MP full.\nCost: *20 Gold*\nYour gold: *${user.gold}*`, { parse_mode: 'Markdown', ...Markup.inlineKeyboard([[Markup.button.callback('🛏️ Rest (20 Gold)', 'inn_rest')], [Markup.button.callback('⬅️ Back to Town', 'town_home')]]) });
});
bot.action('inn_rest', async (ctx) => {
  const user = await getUser(ctx);
  if (user.hp >= user.maxHp && user.mp >= user.maxMp) return ctx.answerCbQuery('You don full already!', { show_alert: true });
  if (user.gold < 20) return ctx.answerCbQuery('Gold no reach!', { show_alert: true });
  user.gold -= 20; user.hp = user.maxHp; user.mp = user.maxMp;
  await user.save();
  await ctx.answerCbQuery('You don rest well!');
  return ctx.editMessageText(`🛏️ *You rest for Inn.*\n\n❤️ HP: *${user.hp}/${user.maxHp}*\n🔮 MP: *${user.mp}/${user.maxMp}*\n🪙 Gold: *${user.gold}*`, { parse_mode: 'Markdown', ...backKeyboard() });
});
bot.action('town_hospital', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(`🏥 *Hospital*\n\nDoctors go heal you full.\nCost: *50 Gold*\n❤️ HP: *${user.hp}/${user.maxHp}* · 🪙 Gold: *${user.gold}*`, { parse_mode: 'Markdown', ...Markup.inlineKeyboard([[Markup.button.callback('💉 Heal Me (50 Gold)', 'hospital_heal')], [Markup.button.callback('⬅️ Back to Town', 'town_home')]]) });
});
bot.action('hospital_heal', async (ctx) => {
  const user = await getUser(ctx);
  if (user.hp >= user.maxHp) return ctx.answerCbQuery('HP don full already!', { show_alert: true });
  if (user.gold < 50) return ctx.answerCbQuery('Gold no reach! Try Inn.', { show_alert: true });
  user.gold -= 50; user.hp = user.maxHp;
  await user.save();
  await ctx.answerCbQuery('Healed!');
  return ctx.editMessageText(`💉 *Hospital don heal you.*\n\n❤️ HP: *${user.hp}/${user.maxHp}*\n🪙 Gold: *${user.gold}*`, { parse_mode: 'Markdown', ...backKeyboard() });
});
bot.action('town_tavern', async (ctx) => {
  await ctx.answerCbQuery();
  const rumors = ['🍺 Old hunter say Dark Wolf dey fear fire skill.', '🍺 Bartender whisper say /dailyquest dey pay well today.', '🍺 Drunk mage say Gate monsters drop better gold.', '🍺 Hooded stranger say make you no enter battle with low HP.', '🍺 Merchant say Shadow Essence dey sell for 100 gold.'];
  const rumor = rumors[Math.floor(Math.random() * rumors.length)];
  return ctx.editMessageText(`🍺 *Tavern*\n\n${rumor}`, { parse_mode: 'Markdown', ...Markup.inlineKeyboard([[Markup.button.callback('👂 Hear Another Rumor', 'town_tavern')], [Markup.button.callback('⬅️ Back to Town', 'town_home')]]) });
});
bot.action(/^town_(guild|shop|smith|training|temple|leave)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const info = {
    guild: '⚔️ *Guild*\n\nToday quest: /dailyquest\nClaim reward: /daily\nPenalty Zone: /penalty',
    shop: '🛒 *Shop*\n\nOpen shop: /shop\nWeapon store: /store\nSell items: /sell',
    smith: '🔨 *Blacksmith*\n\nBuy class weapons: /store',
    training: '🏋️ *Training Ground*\n\nTrain here: /system',
    temple: '⛪ *Temple*\n\nUse potion heal: /heal',
    leave: '🚪 *Outside Town*\n\nFight monsters: /battle\nEnter Gate: /gate\nPvP: /pvp'
  };
  return ctx.editMessageText(info[ctx.match[1]], { parse_mode: 'Markdown', ...backKeyboard() });
});
// Potions Shop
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
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);

function potionsHome(u) {
  let text = '┏━━━━━━━━━━━━━━┓\n┃  🧪 *POTIONS SHOP* 🧪\n┗━━━━━━━━━━━━━━┛\n\n🪙 Gold: *' + u.gold + '*\n';
  for (const [key, cat] of Object.entries(potionShop)) {
    text += `\n${cat.title}\n`;
    cat.items.forEach(i => text += `   ${stars(i[1])} *${i[0]}* · _${i[2]}_ · 🪙${i[3]}\n`);
  }
  text += '\n🔎 _Tap category to buy_';
  return text;
}
function potionsKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('❤️ Healing', 'pshop_healing'), Markup.button.callback('💙 Mana', 'pshop_mana')],
    [Markup.button.callback('✨ Elixirs', 'pshop_elixirs')]
  ]);
}
bot.command(['potions', 'potionsshop'], async (ctx) => {
  const user = await getUser(ctx);
  return ctx.reply(potionsHome(user), { parse_mode: 'Markdown', ...potionsKeyboard() });
});
bot.action(/^pshop_(healing|mana|elixirs)$/, async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const cat = potionShop[ctx.match[1]];
  let text = `🧪 *POTIONS SHOP*\n\n${cat.title}\n🪙 Gold: *${user.gold}*\n\n`;
  const rows = cat.items.map(i => {
    text += `${stars(i[1])} *${i[0]}* · _${i[2]}_ · 🪙${i[3]}\n`;
    return [Markup.button.callback(`🛒 Buy ${i[0]} · 🪙${i[3]}`, 'pbuy_' + allPotions.indexOf(i))];
  });
  rows.push([Markup.button.callback('⬅️ All Potions', 'pshop_home')]);
  return ctx.editMessageText(text, { parse_mode: 'Markdown', ...Markup.inlineKeyboard(rows) });
});
bot.action('pshop_home', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  return ctx.editMessageText(potionsHome(user), { parse_mode: 'Markdown', ...potionsKeyboard() });
});
bot.action(/^pbuy_(\d+)$/, async (ctx) => {
  const user = await getUser(ctx);
  const item = allPotions[Number(ctx.match[1])];
  if (user.gold < item[3]) return ctx.answerCbQuery('Gold no reach!', { show_alert: true });
  user.gold -= item[3];
  if (!user.inventory) user.inventory = new Map();
  user.inventory.set(item[0], (user.inventory.get(item[0]) || 0) + 1);
  user.markModified('inventory');
  await user.save();
  await ctx.answerCbQuery('Bought ' + item[0] + '!');
  return ctx.reply(`🛒 Bought *${item[0]}* x1\n🪙 Gold left: *${user.gold}*\n\nUse am: \`/use ${item[0]}\``, { parse_mode: 'Markdown' });
});
bot.command('use', async (ctx) => {
  const user = await getUser(ctx);
  const name = ctx.message.text.split(' ').slice(1).join(' ').toLowerCase();
  const item = allPotions.find(i => i[0].toLowerCase() === name);
  if (!item) return ctx.reply('Use: /use Health Potion');
  const have = user.inventory?.get(item[0]) || 0;
  if (have < 1) return ctx.reply(`You no get ${item[0]}. Buy for /potions`);
  if (have === 1) user.inventory.delete(item[0]); else user.inventory.set(item[0], have - 1);
  user.markModified('inventory');
  const e = item[4];
  user.hp = e.fullHp ? user.maxHp : Math.min(user.maxHp, user.hp + (e.hp || 0));
  user.mp = e.fullMp ? user.maxMp : Math.min(user.maxMp, user.mp + (e.mp || 0));
  await user.save();
  return ctx.reply(`🧪 Used *${item[0]}* (${item[2]})\n❤️ HP: *${user.hp}/${user.maxHp}*\n🔮 MP: *${user.mp}/${user.maxMp}*`, { parse_mode: 'Markdown' });
});
// English fix for Town/Potions
const englishFix = t => typeof t === 'string' ? t
  .replaceAll('You no get', 'You do not have')
  .replaceAll('Buy for /potions', 'Buy it in /potions')
  .replaceAll('Gold no reach! Try Inn.', 'Not enough gold! Try the Inn.')
  .replaceAll('Gold no reach!', 'Not enough gold!')
  .replaceAll('You don full already!', 'You are already full!')
  .replaceAll('HP don full already!', 'Your HP is already full!')
  .replaceAll('You don rest well!', 'You rested well!')
  .replaceAll('Where you wan go?', 'Where would you like to go?')
  .replaceAll('Rest restore HP and MP full.', 'Rest to fully restore HP and MP.')
  .replaceAll('Doctors go heal you full.', 'The doctors will fully heal you.')
  .replaceAll('You rest for Inn.', 'You rested at the Inn.')
  .replaceAll('Hospital don heal you.', 'The Hospital healed you.')
  .replaceAll('Use am:', 'Use it with:')
  .replaceAll('dey fear fire skill', 'fears fire skills')
  .replaceAll('dey pay well today', 'pays well today')
  .replaceAll('say make you no enter battle with low HP', 'says do not enter battle with low HP')
  .replaceAll('dey sell for 100 gold', 'sells for 100 gold')
  .replaceAll('Old hunter say', 'An old hunter says')
  .replaceAll('Bartender whisper say', 'The bartender whispers that')
  .replaceAll('Drunk mage say', 'A drunk mage says')
  .replaceAll('Hooded stranger', 'A hooded stranger')
  .replaceAll('Merchant say', 'A merchant says')
  .replaceAll('Gate monsters drop better gold', 'Gate monsters drop more gold')
  : t;
const { Telegram: Tg2 } = require('telegraf');
const oldSend2 = Tg2.prototype.sendMessage;
Tg2.prototype.sendMessage = function (id, text, ...r) { return oldSend2.call(this, id, englishFix(text), ...r); };
const oldEdit2 = Tg2.prototype.editMessageText;
Tg2.prototype.editMessageText = function (a, b, c, text, ...r) { return oldEdit2.call(this, a, b, c, englishFix(text), ...r); };
const oldAnswer2 = Tg2.prototype.answerCbQuery;
Tg2.prototype.answerCbQuery = function (id, text, ...r) { return oldAnswer2.call(this, id, englishFix(text), ...r); };
// Battle v2 - /hunt
const huntFights = new Map();
const huntEnemies = [
  ['Slime', 50, 8, 40, 20], ['Goblin', 80, 12, 70, 35],
  ['Dark Wolf', 100, 18, 130, 65], ['Orc', 120, 16, 110, 55],
  ['Skeleton Knight', 160, 22, 180, 90], ['Thunder Ram', 220, 28, 260, 130]
];
const bar7 = (hp, max) => { const f = Math.max(0, Math.min(7, Math.round(hp / max * 7))); return '▰'.repeat(f) + '▱'.repeat(7 - f); };
function huntKeyboard(user) {
  const skill = skills[user.className];
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Attack', 'hunt_attack'), Markup.button.callback(`✨ ${skill.name}`, 'hunt_skill')],
    [Markup.button.callback('🛡️ Defend', 'hunt_defend'), Markup.button.callback('🧪 Potion', 'hunt_potion')],
    [Markup.button.callback('🏃 Run', 'hunt_run')]
  ]);
}
function huntText(user, f, log) {
  return `⚔️ *BATTLE · ${f.turn}*\n${log.join('\n')}\n` +
    (f.heavyNext ? `\n⚠️ *CLEAVE* · defend now to blunt the heavy strike; exposure amplifies it.\n` : '') +
    `\n❤️ *${user.username}*\n${bar7(f.hp, user.maxHp)} ${f.hp}/${user.maxHp} HP · ${f.mp} MP\n` +
    `💙 *${f.name}*\n${bar7(f.enemyHp, f.enemyMaxHp)} ${f.enemyHp}/${f.enemyMaxHp} HP`;
}
bot.command('hunt', async (ctx) => {
  const user = await getUser(ctx);
  if (user.className === 'None') return ctx.reply('Use /start to choose a class first.');
  if (user.hp <= 0) return ctx.reply('You have fainted 😵 Use /heal');
  const pool = huntEnemies.slice(0, Math.min(huntEnemies.length, 2 + Math.floor(user.level / 3)));
  const e = pool[Math.floor(Math.random() * pool.length)];
  const scale = 1 + (user.level - 1) * 0.15;
  const f = { name: e[0], enemyMaxHp: Math.floor(e[1] * scale), enemyHp: Math.floor(e[1] * scale), atk: Math.floor(e[2] * scale), gold: Math.floor(e[3] * scale), xp: Math.floor(e[4] * scale), hp: user.hp, mp: user.mp, turn: 1, heavyNext: false };
  huntFights.set(ctx.from.id, f);
  return ctx.reply(huntText(user, f, [`👹 A wild *${f.name}* appeared!`]), { parse_mode: 'Markdown', ...huntKeyboard(user) });
});
async function huntMove(ctx, action) {
  const f = huntFights.get(ctx.from.id);
  if (!f) { await ctx.answerCbQuery(); return ctx.reply('No battle. Use /hunt'); }
  const user = await getUser(ctx);
  const e = getExtra(ctx.from.id);
  const log = [];
  let defending = false;
  if (action === 'run') {
    huntFights.delete(ctx.from.id);
    user.hp = Math.max(1, f.hp); user.mp = f.mp; await user.save();
    await ctx.answerCbQuery();
    return ctx.editMessageText('🏃 You ran away safely.').catch(() => ctx.reply('🏃 You ran away safely.'));
  }
  if (action === 'defend') {
    defending = true;
    f.mp = Math.min(user.maxMp, f.mp + 10);
    log.push(`🛡️ *${user.username}* braces for impact. _+10 MP_`);
  } else if (action === 'potion') {
    if (user.potions <= 0) return ctx.answerCbQuery('No potions left!', { show_alert: true });
    user.potions -= 1;
    f.hp = Math.min(user.maxHp, f.hp + 50);
    f.mp = Math.min(user.maxMp, f.mp + 30);
    log.push(`🧪 *${user.username}* used a potion. _+50 HP, +30 MP_`);
  } else {
    let mult = 1, move = '⚔️';
    if (action === 'skill') {
      const skill = skills[user.className];
      if (f.mp < skill.mp) return ctx.answerCbQuery(`Not enough MP! Need ${skill.mp}.`, { show_alert: true });
      f.mp -= skill.mp; mult = skill.mult; move = `✨ ${skill.name}`;
    }
    let dmg = Math.floor(user.attack * mult) + Math.floor(Math.random() * 8);
    if (Math.random() < 0.15) { dmg = Math.floor(dmg * 1.7); log.push(`💥 Critical. *${user.username}* lands the one that counts. *${dmg}*.`); }
    else log.push(`${move} *${user.username}* strikes *${f.name}*. *${dmg}*.`);
    f.enemyHp -= dmg;
  }
  await ctx.answerCbQuery();
  if (f.enemyHp <= 0) {
    huntFights.delete(ctx.from.id);
    user.hp = Math.max(1, f.hp); user.mp = f.mp;
    user.gold += f.gold; user.xp += f.xp;
    let extra = '';
    while (user.xp >= 100) { user.xp -= 100; user.level += 1; user.maxHp += 10; user.hp = user.maxHp; user.attack += 2; extra += `\n⭐ Level up! Level ${user.level}`; }
    if (Math.random() < 0.6) {
      const drops = ['Slime Gel', 'Wolf Fang', 'Bone Shard', 'Iron Ore', 'Shadow Essence'];
      const drop = drops[Math.floor(Math.random() * drops.length)];
      if (!user.inventory) user.inventory = new Map();
      user.inventory.set(drop, (user.inventory.get(drop) || 0) + 1);
      user.markModified('inventory');
      extra += `\n🎁 Drop: ${drop} x1`;
    }
    await user.save();
    const text = `${log.join('\n')}\n\n🏆 You defeated *${f.name}*!\n🪙 +${f.gold} gold\n✨ +${f.xp} XP${extra}`;
    return ctx.editMessageText(text, { parse_mode: 'Markdown' }).catch(() => ctx.reply(text, { parse_mode: 'Markdown' }));
  }
  const heavy = f.heavyNext;
  f.heavyNext = false;
  if (Math.random() * 100 < Math.min(30, (e.agility || 0) * 2)) {
    log.push(`⚡ *${user.username}* dodges the strike!`);
  } else {
    let dmg = f.atk + Math.floor(Math.random() * 6);
    if (heavy) dmg = Math.floor(dmg * 1.8);
    if (defending) { const blocked = dmg - Math.floor(dmg * 0.3); dmg = Math.floor(dmg * 0.3); log.push(`🛡️ Shield absorbed *${blocked}* damage!`); }
    f.hp -= dmg;
    log.push(heavy ? `🩸 *${f.name}* unleashes CLEAVE. *${dmg}*.` : `🩸 *${f.name}* strikes back. *${dmg}*.`);
  }
  if (f.hp <= 0) {
    huntFights.delete(ctx.from.id);
    user.hp = 0; user.mp = f.mp; await user.save();
    const text = `${log.join('\n')}\n\n😵 You fainted! Use /heal`;
    return ctx.editMessageText(text, { parse_mode: 'Markdown' }).catch(() => ctx.reply(text, { parse_mode: 'Markdown' }));
  }
  f.turn += 1;
  if (f.turn % 3 === 0) f.heavyNext = true;
  await user.save();
  const text = huntText(user, f, log);
  return ctx.editMessageText(text, { parse_mode: 'Markdown', ...huntKeyboard(user) }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', ...huntKeyboard(user) }));
}
bot.action('hunt_attack', ctx => huntMove(ctx, 'attack'));
bot.action('hunt_skill', ctx => huntMove(ctx, 'skill'));
bot.action('hunt_defend', ctx => huntMove(ctx, 'defend'));
bot.action('hunt_potion', ctx => huntMove(ctx, 'potion'));
bot.action('hunt_run', ctx => huntMove(ctx, 'run'));
// Hide internal errors from players
bot.catch((err, ctx) => {
  console.error('Bot error:', err.message);
});
// Inventory v2 - /bag
const itemStars = {
  'Slime Gel': 1, 'Bone Shard': 1, 'Wolf Fang': 2, 'Iron Ore': 2, 'Shadow Essence': 4,
  'Health Potion': 1, 'Hi-Health Potion': 2, 'Mega Health Potion': 3,
  'Mana Potion': 1, 'Hi-Mana Potion': 2, 'Mega Mana Potion': 3,
  'Phoenix Down': 4, 'White Jade Tea': 2, 'Elixir': 4
};
const materialNames = ['Slime Gel', 'Bone Shard', 'Wolf Fang', 'Iron Ore', 'Shadow Essence'];
bot.command(['bag', 'inv2'], async (ctx) => {
  const user = await getUser(ctx);
  const items = user.inventory ? [...user.inventory.entries()].filter(([, n]) => n > 0) : [];
  const materials = items.filter(([name]) => materialNames.includes(name));
  const consumables = items.filter(([name]) => !materialNames.includes(name));
  const total = items.reduce((sum, [, n]) => sum + n, 0) + user.potions + 2;
  const filled = Math.max(0, Math.min(10, Math.round(total / 30 * 10)));
  const bar = '▰'.repeat(filled) + '▱'.repeat(10 - filled);
  const line = ([name, n]) => `${'★'.repeat(itemStars[name] || 1)}${'☆'.repeat(5 - (itemStars[name] || 1))}  *${name}*${n > 1 ? `  ×${n}` : ''}`;
  let text = `🎒 *YOUR INVENTORY*\n┈┈┈┈┈┈┈┈┈┈\n${bar}  ${total}/30\n\n`;
  text += `*⚔️ Weapons*\n★☆☆☆☆  *${user.weapon}* _(equipped)_\n\n`;
  text += `*🛡️ Armor*\n★☆☆☆☆  *${user.armor || 'Cloth Armor'}* _(equipped)_\n\n`;
  text += `*🧵 Materials*\n${materials.length ? materials.map(line).join('\n') : '_No materials yet. Use /hunt._'}\n\n`;
  text += `*🧪 Consumables*\n★☆☆☆☆  *Potion*  ×${user.potions}`;
  if (consumables.length) text += '\n' + consumables.map(line).join('\n');
  text += `\n\n┈┈┈┈┈┈┈┈┈┈\n🪙 Gold: *${user.gold}*\n\n✨ *QUICK ACTIONS*\n  ▸ */potions* : buy potions\n  ▸ */use <item>* : use a potion\n  ▸ */sell* : sell materials\n  ▸ */store* : buy weapons`;
  return ctx.reply(text, { parse_mode: 'Markdown' });
});
// Dungeons v1
const dungeons = [
  { id: 'emberfall_hollow', icon: '🎓', name: 'Emberfall Hollow', rank: 'E-Rank Training Site', req: 1, floors: 5, hp: 60, atk: 8, gold: 120, xp: 60, boss: 'Ember Golem' },
  { id: 'whispering_crypt', icon: '🔓', name: 'Whispering Crypt', rank: 'D-Rank Nest', req: 3, floors: 5, hp: 110, atk: 13, gold: 220, xp: 110, boss: 'Crypt Warden' },
  { id: 'sunken_bell_temple', icon: '🔓', name: 'Sunken Bell Temple', rank: 'D-Rank Temple', req: 6, floors: 5, hp: 170, atk: 18, gold: 340, xp: 170, boss: 'Drowned Priest' },
  { id: 'thornveil_labyrinth', icon: '🔓', name: 'Thornveil Labyrinth', rank: 'C-Rank Labyrinth', req: 10, floors: 5, hp: 260, atk: 24, gold: 520, xp: 260, boss: 'Thornveil Minotaur' },
  { id: 'obsidian_bastion', icon: '🔒', name: 'Obsidian Bastion', rank: 'B-Rank Garrison', req: 15, floors: 5, hp: 400, atk: 32, gold: 800, xp: 400, boss: 'Obsidian Centurion' },
  { id: 'tempest_spire', icon: '🔓', name: 'Tempest Spire', rank: 'A-Rank Storm Front', req: 20, floors: 5, hp: 600, atk: 42, gold: 1200, xp: 600, boss: 'Storm Herald' },
  { id: 'starless_abyss', icon: '🔒', name: 'Starless Abyss', rank: 'S-Rank Depths', req: 30, floors: 5, hp: 900, atk: 55, gold: 2000, xp: 1000, boss: 'Abyss Monarch' },
  { id: 'endless_depths', icon: '♾️', name: 'Endless Depths', rank: 'Endless Dungeon', req: 1, floors: 999, hp: 70, atk: 9, gold: 80, xp: 40, boss: 'Depth Guardian' }
];
const dungeonFights = new Map();
const dungeonMonsters = ['Goblin', 'Dire Wolf', 'Skeleton', 'Orc', 'Giant Spider', 'Troll', 'Dark Knight'];
function dungeonListText(user) {
  let text = `🏰 *DUNGEONS*\n👤 ${user.username} · Lv.${user.level}\n\nUse */enter <id>* or tap a dungeon.\n\n`;
  dungeons.forEach(d => {
    const locked = user.level < d.req;
    text += `${locked ? '🔒' : d.icon} *${d.id}*  ${d.name} · ${d.rank}  (lv ${d.req}+)${locked ? ` _(requires Lv.${d.req})_` : ''} · Floor ${d.floors === 999 ? '∞' : d.floors}\n`;
  });
  return text;
}
bot.command(['dungeons', 'dungeon'], async (ctx) => {
  const user = await getUser(ctx);
  const rows = dungeons.filter(d => user.level >= d.req).map(d => [Markup.button.callback(`${d.icon} ${d.name} (Lv.${d.req}+)`, 'denter_' + d.id)]);
  return ctx.reply(dungeonListText(user), { parse_mode: 'Markdown', ...Markup.inlineKeyboard(rows) });
});
function spawnDungeon(f) {
  const d = f.dungeon;
  f.boss = d.floors !== 999 && f.floor >= d.floors;
  f.monster = f.boss ? d.boss : dungeonMonsters[Math.floor(Math.random() * dungeonMonsters.length)];
  const scale = 1 + (f.floor - 1) * 0.25;
  f.enemyMaxHp = Math.floor(d.hp * scale * (f.boss ? 1.8 : 1));
  f.enemyHp = f.enemyMaxHp;
  f.atk = Math.floor(d.atk * scale * (f.boss ? 1.3 : 1));
}
function dungeonText(user, f, log) {
  const d = f.dungeon;
  return `🏰 *${d.name}* · ${d.rank}\n${f.boss ? '👑 *BOSS FLOOR*' : `🏯 Floor ${f.floor}/${d.floors === 999 ? '∞' : d.floors}`}\n\n${log.join('\n')}\n` +
    (f.heavyNext ? `\n⚠️ *CLEAVE* · defend now to blunt the heavy strike.\n` : '') +
    `\n❤️ *${user.username}*\n${bar7(f.hp, user.maxHp)} ${f.hp}/${user.maxHp} HP · ${f.mp} MP\n💙 *${f.monster}*\n${bar7(f.enemyHp, f.enemyMaxHp)} ${f.enemyHp}/${f.enemyMaxHp} HP`;
}
function dungeonKeyboard(user) {
  const skill = skills[user.className];
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Attack', 'dg_attack'), Markup.button.callback(`✨ ${skill.name}`, 'dg_skill')],
    [Markup.button.callback('🛡️ Defend', 'dg_defend'), Markup.button.callback('🧪 Potion', 'dg_potion')],
    [Markup.button.callback('🏃 Escape', 'dg_run')]
  ]);
}
async function enterDungeon(ctx, id) {
  const user = await getUser(ctx);
  const d = dungeons.find(x => x.id === id);
  if (!d) return ctx.reply('❌ Unknown dungeon. Use /dungeons');
  if (user.className === 'None') return ctx.reply('Use /start to choose a class first.');
  if (user.level < d.req) return ctx.reply(`🔒 ${d.name} requires Lv.${d.req}. You are Lv.${user.level}.`);
  if (user.hp <= 0) return ctx.reply('You have fainted 😵 Use /heal');
  const f = { dungeon: d, floor: 1, turn: 1, hp: user.hp, mp: user.mp, heavyNext: false };
  spawnDungeon(f);
  dungeonFights.set(ctx.from.id, f);
  const text = dungeonText(user, f, [`🚪 You entered *${d.name}*.`, `👹 A *${f.monster}* appeared!`]);
  if (ctx.callbackQuery) return ctx.editMessageText(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) }));
  return ctx.reply(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) });
}
bot.command('enter', async (ctx) => {
  const id = ctx.message.text.split(' ')[1];
  if (!id) return ctx.reply('❌ You are not in a dungeon.\nUse /enter <id> to enter one.\n\nSee list: /dungeons');
  return enterDungeon(ctx, id.toLowerCase());
});
bot.action(/^denter_(.+)$/, async (ctx) => { await ctx.answerCbQuery(); return enterDungeon(ctx, ctx.match[1]); });
async function dungeonMove(ctx, action) {
  const f = dungeonFights.get(ctx.from.id);
  if (!f) { await ctx.answerCbQuery(); return ctx.reply('❌ You are not in a dungeon.\nUse /dungeons'); }
  const user = await getUser(ctx);
  const e = getExtra(ctx.from.id);
  const log = [];
  let defending = false;
  if (action === 'run') {
    dungeonFights.delete(ctx.from.id);
    user.hp = Math.max(1, f.hp); user.mp = f.mp; await user.save();
    await ctx.answerCbQuery();
    return ctx.editMessageText(`🏃 You escaped *${f.dungeon.name}* on Floor ${f.floor}.`, { parse_mode: 'Markdown' }).catch(() => ctx.reply('🏃 You escaped the dungeon.'));
  }
  if (action === 'defend') { defending = true; f.mp = Math.min(user.maxMp, f.mp + 10); log.push(`🛡️ *${user.username}* braces for impact. _+10 MP_`); }
  else if (action === 'potion') {
    if (user.potions <= 0) return ctx.answerCbQuery('No potions left!', { show_alert: true });
    user.potions -= 1; f.hp = Math.min(user.maxHp, f.hp + 50); f.mp = Math.min(user.maxMp, f.mp + 30);
    log.push(`🧪 *${user.username}* used a potion. _+50 HP, +30 MP_`);
  } else {
    let mult = 1, move = '⚔️';
    if (action === 'skill') {
      const skill = skills[user.className];
      if (f.mp < skill.mp) return ctx.answerCbQuery(`Not enough MP! Need ${skill.mp}.`, { show_alert: true });
      f.mp -= skill.mp; mult = skill.mult; move = `✨ ${skill.name}`;
    }
    let dmg = Math.floor(user.attack * mult) + Math.floor(Math.random() * 8);
    if (Math.random() < 0.15) { dmg = Math.floor(dmg * 1.7); log.push(`💥 Critical. *${user.username}* lands the one that counts. *${dmg}*.`); }
    else log.push(`${move} *${user.username}* strikes *${f.monster}*. *${dmg}*.`);
    f.enemyHp -= dmg;
  }
  await ctx.answerCbQuery();
  if (f.enemyHp <= 0) {
    const d = f.dungeon;
    if (f.boss) {
      dungeonFights.delete(ctx.from.id);
      user.hp = Math.max(1, f.hp); user.mp = f.mp; user.gold += d.gold; user.xp += d.xp;
      let extra = '';
      while (user.xp >= 100) { user.xp -= 100; user.level += 1; user.maxHp += 10; user.hp = user.maxHp; user.attack += 2; extra += `\n⭐ Level up! Level ${user.level}`; }
      await user.save();
      const text = `${log.join('\n')}\n\n🏆 *DUNGEON CLEARED!*\n👑 ${f.monster} defeated!\n🪙 +${d.gold} gold\n✨ +${d.xp} XP${extra}`;
      return ctx.editMessageText(text, { parse_mode: 'Markdown' }).catch(() => ctx.reply(text, { parse_mode: 'Markdown' }));
    }
    if (d.floors === 999) {
      const gold = Math.floor(d.gold * f.floor * 0.5);
      const xp = Math.floor(d.xp * f.floor * 0.5);
      log.push(`✅ Floor ${f.floor} cleared! _+${gold} gold, +${xp} XP_`);
      user.gold += gold; user.xp += xp;
      while (user.xp >= 100) { user.xp -= 100; user.level += 1; user.maxHp += 10; user.attack += 2; log.push(`⭐ Level up! Level ${user.level}`); }
    } else log.push(`✅ *${f.monster}* defeated!`);
    f.floor += 1; f.turn = 1; f.heavyNext = false;
    spawnDungeon(f);
    log.push(f.boss ? `👑 *${f.monster}* awaits you!` : `👹 A *${f.monster}* appeared!`);
    await user.save();
    const text = dungeonText(user, f, log);
    return ctx.editMessageText(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) }));
  }
  const heavy = f.heavyNext; f.heavyNext = false;
  if (Math.random() * 100 < Math.min(30, (e.agility || 0) * 2)) log.push(`⚡ *${user.username}* dodges the strike!`);
  else {
    let dmg = f.atk + Math.floor(Math.random() * 6);
    if (heavy) dmg = Math.floor(dmg * 1.8);
    if (defending) { const blocked = dmg - Math.floor(dmg * 0.3); dmg = Math.floor(dmg * 0.3); log.push(`🛡️ Shield absorbed *${blocked}* damage!`); }
    f.hp -= dmg;
    log.push(heavy ? `🩸 *${f.monster}* unleashes CLEAVE. *${dmg}*.` : `🩸 *${f.monster}* strikes back. *${dmg}*.`);
  }
  if (f.hp <= 0) {
    dungeonFights.delete(ctx.from.id);
    user.hp = 1; user.mp = f.mp; await user.save();
    const text = `${log.join('\n')}\n\n💀 You died in *${f.dungeon.name}* on Floor ${f.floor}!\n❤️ HP left: 1. Heal and try again.`;
    return ctx.editMessageText(text, { parse_mode: 'Markdown' }).catch(() => ctx.reply(text, { parse_mode: 'Markdown' }));
  }
  f.turn += 1;
  if (f.turn % 3 === 0) f.heavyNext = true;
  await user.save();
  const text = dungeonText(user, f, log);
  return ctx.editMessageText(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) }).catch(() => ctx.reply(text, { parse_mode: 'Markdown', ...dungeonKeyboard(user) }));
}
bot.action('dg_attack', ctx => dungeonMove(ctx, 'attack'));
bot.action('dg_skill', ctx => dungeonMove(ctx, 'skill'));
bot.action('dg_defend', ctx => dungeonMove(ctx, 'defend'));
bot.action('dg_potion', ctx => dungeonMove(ctx, 'potion'));
bot.action('dg_run', ctx => dungeonMove(ctx, 'run'));
const levelTracker = new Map();
(async () => {
  const users = await User.find();
  users.forEach(u => levelTracker.set(String(u.telegramId), u.level));
  setInterval(async () => {
    const users = await User.find();
    for (const u of users) {
      const key = String(u.telegramId);
      const old = levelTracker.get(key);
      if (old === undefined) { levelTracker.set(key, u.level); continue; }
      if (u.level > old) {
        const sys = getSystem(u.telegramId);
        sys.points += (u.level - old) * 3;
        
        levelTracker.set(key, u.level);
      }
    }
  }, 5000);
})();
setTimeout(async () => {
  if (Date.now() > Date.parse('2026-12-31T09:10:00+01:00')) return;
  const users = await User.find();
  for (const u of users) {
    if (u.level <= 1) continue;
    const sys = getSystem(u.telegramId);
    sys.points += (u.level - 1) * 3;
    
  }
}, 15000);
// ===== NOXEN UPDATE: Level Cap + Frost Monarch + System v3 =====
const CapData = mongoose.model('CapData', new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  capUnlocked: { type: Boolean, default: false },
  demonHeart: { type: Boolean, default: false },
  sense: { type: Number, default: 0 },
  title: { type: String, default: '' }
}));
const capCache = new Map();
let capLoaded = false;
CapData.find().then(rows => {
  rows.forEach(r => capCache.set(r.telegramId, {
    capUnlocked: r.capUnlocked, demonHeart: r.demonHeart,
    sense: r.sense, title: r.title
  }));
  capLoaded = true;
}).catch(err => console.error(err));
function getCap(id) {
  if (!capCache.has(id)) capCache.set(id, { capUnlocked: false, demonHeart: false, sense: 0, title: '' });
  return capCache.get(id);
}
setInterval(async () => {
  for (const [id, c] of capCache) {
    await CapData.findOneAndUpdate({ telegramId: id }, c, { upsert: true }).catch(() => {});
  }
}, 5000);
const levelCapOf = id => getCap(id).capUnlocked ? 200 : 100;
function titleOf(user) {
  const c = getCap(user.telegramId);
  if (c.title) return c.title;
  if (user.level >= 100) return 'Monarch Candidate';
  if (user.level >= 50) return 'Shadow Monarch\'s Heir';
  if (user.level >= 30) return 'One Who Overcame Adversity';
  if (user.level >= 15) return 'Wolf Assassin';
  if (user.level >= 5) return 'Novice Hunter';
  return 'Weakest Hunter of All Mankind';
}

// XP scaling + level cap, enforced on every save
const xpTracker = new Map();
User.find().then(rows => rows.forEach(u =>
  xpTracker.set(u.telegramId, u.level * 100 + u.xp))).catch(() => {});
const oldUserSave = User.prototype.save;
User.prototype.save = async function (...args) {
  const cap = levelCapOf(this.telegramId);
  const before = xpTracker.get(this.telegramId);
  let total = this.level * 100 + this.xp;
  if (before !== undefined && total > before && this.level > 10) {
    const gain = total - before;
    const factor = Math.max(0.1, 20 / this.level);
    const removed = Math.floor(gain * (1 - factor));
    if (removed > 0) {
      this.xp -= removed;
      while (this.xp < 0 && this.level > 1) { this.xp += 100; this.level -= 1; }
      if (this.xp < 0) this.xp = 0;
    }
  }
  if (capLoaded && this.level >= cap) { this.level = cap; this.xp = 0; }
  const res = await oldUserSave.apply(this, args);
  xpTracker.set(this.telegramId, this.level * 100 + this.xp);
  return res;
};

// Profile shows the real cap
const oldProfileText = profileText;
profileText = function (u) {
  return oldProfileText(u)
    .replace(`Level: *${u.level}/100*`, `Level: *${u.level}/${levelCapOf(u.telegramId)}*`)
    .replace('⚪ *Hunter*', `⚪ *Hunter*\n👑 Title: *${titleOf(u)}*`);
};

// Monster levels
const monsterLv = xp => Math.max(1, Math.round(Math.sqrt(xp || 20)));
const oldHuntText = huntText;
huntText = function (user, f, log) {
  return oldHuntText(user, f, log).replace(`*${f.name}*`, `*${f.name}* Lv.${monsterLv(f.xp)}`);
};
const oldDungeonText = dungeonText;
dungeonText = function (user, f, log) {
  return oldDungeonText(user, f, log).replace(`*${f.monster}*`, `*${f.monster}* Lv.${Math.max(1, f.dungeon.req + f.floor - 1)}`);
};
const oldGateText = gateText;
gateText = function (user, f, extra) {
  return oldGateText(user, f, extra).replace(f.monster, `${f.monster} Lv.${gates[f.rank].req + f.floor}`);
};

// ===== SYSTEM WINDOW (Solo Leveling style) =====
systemKeyboard = function () {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📋 Daily Quest', 'sys_quest'), Markup.button.callback('💪 Train', 'sys_train')],
    [Markup.button.callback('💥 STR +', 'sys_str'), Markup.button.callback('❤️ VIT +', 'sys_vit')],
    [Markup.button.callback('⚡ AGI +', 'sys_agi'), Markup.button.callback('🔮 INT +', 'sys_int')],
    [Markup.button.callback('👁️ SENSE +', 'sys_sense'), Markup.button.callback('🌀 MP +', 'sys_mp')],
    [Markup.button.callback('❄️ Frost Monarch Quest', 'monarch_start')]
  ]);
};
systemText = async function (ctx) {
  const user = await getUser(ctx);
  const s = getSystem(ctx.from.id);
  const e = getExtra(ctx.from.id);
  const c = getCap(ctx.from.id);
  const fatigue = s.done ? 0 : s.progress * 15;
  return `[NOTIFICATION]\n` +
    `━━━━━━━━━━━━━━━\n` +
    `        STATUS\n` +
    `━━━━━━━━━━━━━━━\n` +
    `NAME: ${user.username}\n` +
    `LEVEL: ${user.level} / ${levelCapOf(ctx.from.id)}\n` +
    `CLASS: ${user.className}\n` +
    `TITLE: ${titleOf(user)}\n` +
    `HP: ${user.hp} / ${user.maxHp}\n` +
    `MP: ${user.mp} / ${user.maxMp}\n` +
    `FATIGUE: ${fatigue}\n` +
    `━━━━━━━━━━━━━━━\n` +
    `STRENGTH: ${user.attack}      VITALITY: ${user.maxHp}\n` +
    `AGILITY: ${e.agility}      INTELLIGENCE: ${user.maxMp}\n` +
    `SENSE: ${c.sense}\n` +
    `━━━━━━━━━━━━━━━\n` +
    `REMAINING POINTS: ${s.points}\n` +
    `🪙 Gold: ${user.gold}  ✨ XP: ${user.xp}/100\n` +
    `${c.demonHeart ? '🖤 Demon Heart: ACTIVE\n' : ''}` +
    `📋 Daily Quest: ${s.done ? 'COMPLETE ✅' : s.progress + '/5 training'}\n` +
    `${penaltyOwed.get(ctx.from.id) ? '⚠️ PENALTY QUEST ACTIVE: /penalty' : ''}`;
};
const oldAllocate = allocate;
allocate = async function (ctx, type) {
  if (type !== 'sense') return oldAllocate(ctx, type);
  await ctx.answerCbQuery();
  const s = getSystem(ctx.from.id);
  if (s.points <= 0) return ctx.reply('[NOTIFICATION]\nNo stat points available.');
  const c = getCap(ctx.from.id);
  s.points -= 1; c.sense += 1;
  return ctx.reply(`[NOTIFICATION]\n👁️ Sense increased!\nSense: ${c.sense}\n📊 Points left: ${s.points}`);
};
bot.action('sys_sense', ctx => allocate(ctx, 'sense'));

// ===== FROST MONARCH QUEST =====
const monarchFights = new Map();
function monarchKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Attack', 'monarch_attack')],
    [Markup.button.callback('✨ Skill', 'monarch_skill')]
  ]);
}
async function startMonarch(ctx) {
  const user = await getUser(ctx);
  const c = getCap(ctx.from.id);
  if (c.capUnlocked) return ctx.reply('[NOTIFICATION]\nYou have already defeated the Frost Monarch.\nLevel cap: 200');
  if (user.level < 100) return ctx.reply(`[NOTIFICATION]\n❄️ FROST MONARCH QUEST\n\n🔒 Requires Level 100.\nYou are Lv.${user.level}.\n\nReach the cap, then return, Player.`);
  monarchFights.set(ctx.from.id, { bossHp: 4000, bossMaxHp: 4000, hp: user.maxHp, mp: user.maxMp, revived: false });
  return ctx.reply(
    `[WARNING]\n❄️ You have entered the domain of the Frost Monarch.\n\n` +
    `👑 Frost Monarch Lv.100\n❤️ HP: 4000/4000\n\n` +
    `👤 ${user.username} Lv.${user.level}\n❤️ HP: ${user.maxHp}/${user.maxHp}\n🔮 MP: ${user.mp}/${user.maxMp}\n\n` +
    `Defeat him to break your level cap: 100 → 200`,
    monarchKeyboard()
  );
}
bot.command('monarch', startMonarch);
bot.action('monarch_start', async (ctx) => { await ctx.answerCbQuery(); return startMonarch(ctx); });
async function monarchMove(ctx, useSkill) {
  await ctx.answerCbQuery();
  const f = monarchFights.get(ctx.from.id);
  if (!f) return ctx.reply('No Monarch fight. Use /monarch');
  const user = await getUser(ctx);
  const c = getCap(ctx.from.id);
  let dmg = user.attack + Math.floor(Math.random() * 15);
  let move = '⚔️ Attack';
  if (useSkill) {
    const skill = skills[user.className];
    if (f.mp < skill.mp) return ctx.reply(`🔮 Not enough MP! Need ${skill.mp}.`);
    f.mp -= skill.mp;
    dmg = Math.floor(user.attack * skill.mult) + Math.floor(Math.random() * 15);
    move = `✨ ${skill.name}`;
  }
  f.bossHp -= dmg;
  if (f.bossHp <= 0) {
    monarchFights.delete(ctx.from.id);
    c.capUnlocked = true;
    c.title = 'Frost Monarch Slayer';
    user.hp = Math.max(1, f.hp); user.mp = f.mp; user.gold += 5000;
    await user.save();
    return ctx.reply(
      `[NOTIFICATION]\n👑 FROST MONARCH DEFEATED!\n${move} dealt ${dmg} damage!\n\n` +
      `🎉 Your level cap has increased!\n⭐ 100 → 200\n` +
      `👑 Title acquired: Frost Monarch Slayer\n🪙 +5000 Gold\n\n` +
      `Arise, Player. The path to Lv.200 is open.`
    );
  }
  const bossDmg = 70 + Math.floor(Math.random() * 40);
  f.hp -= bossDmg;
  if (f.hp <= 0 && !f.revived) {
    f.revived = true;
    c.demonHeart = true;
    f.hp = user.maxHp; f.mp = user.maxMp;
    return ctx.reply(
      `💀 You died.\n\n[NOTIFICATION]\n🖤 You have acquired: DEMON HEART\n` +
      `The Demon Heart beats in your chest...\n❤️ HP and 🔮 MP fully restored!\n\n` +
      `👑 Frost Monarch HP: ${f.bossHp}/${f.bossMaxHp}\n❤️ Your HP: ${f.hp}/${user.maxHp}`,
      monarchKeyboard()
    );
  }
  if (f.hp <= 0) {
    monarchFights.delete(ctx.from.id);
    c.demonHeart = false;
    user.hp = 1; user.mp = f.mp;
    await user.save();
    return ctx.reply('💀 The Frost Monarch killed you again.\nThe Demon Heart has shattered.\nHeal up and use /monarch to try again.');
  }
  return ctx.reply(
    `${move} dealt ${dmg} damage!\n❄️ Frost Monarch dealt ${bossDmg} damage!\n\n` +
    `👑 Frost Monarch Lv.100\n❤️ HP: ${f.bossHp}/${f.bossMaxHp}\n\n` +
    `👤 ${user.username}\n❤️ HP: ${f.hp}/${user.maxHp}\n🔮 MP: ${f.mp}/${user.maxMp}`,
    monarchKeyboard()
  );
}
bot.action('monarch_attack', ctx => monarchMove(ctx, false));
bot.action('monarch_skill', ctx => monarchMove(ctx, true));
// ===== NOXEN UPDATE 2: Shadows, Penalty Zone, Job Change, Shop, Fatigue =====
const FeatData = mongoose.model('FeatData', new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  shadows: { type: [String], default: [] },
  keys: { type: Number, default: 0 },
  fatigue: { type: Number, default: 0 },
  lastRest: { type: Number, default: 0 }
}));
const featCache = new Map();
FeatData.find().then(rows => rows.forEach(r => featCache.set(r.telegramId, {
  shadows: r.shadows, keys: r.keys, fatigue: r.fatigue, lastRest: r.lastRest
}))).catch(err => console.error(err));
function getFeat(id) {
  if (!featCache.has(id)) featCache.set(id, { shadows: [], keys: 0, fatigue: 0, lastRest: 0 });
  return featCache.get(id);
}
setInterval(async () => {
  for (const [id, f] of featCache) {
    await FeatData.findOneAndUpdate({ telegramId: id }, f, { upsert: true }).catch(() => {});
  }
}, 5000);

// Title + shadow bonuses, fatigue penalty (applied on load, removed on save)
function titleBonus(id) {
  const t = titleOf({ telegramId: id, level: 0 });
  if (t === 'Frost Monarch Slayer') return 50;
  if (t === 'Monarch Candidate') return 30;
  if (t === "Shadow Monarch's Heir") return 20;
  if (t === 'One Who Overcame Adversity') return 10;
  if (t === 'Wolf Assassin') return 5;
  return 0;
}
function shadowPower(id) {
  const total = getFeat(id).shadows.reduce((sum, s) => sum + (parseInt(s.split('|')[2]) || 0), 0);
  return Math.min(150, total);
}
const oldGetUser2 = getUser;
getUser = async function (ctx) {
  const u = await oldGetUser2(ctx);
  if (u && !u.__bonusApplied) {
    const f = getFeat(u.telegramId);
    const fatiguePenalty = Math.floor(u.attack * Math.min(0.5, f.fatigue / 200));
    const bonus = shadowPower(u.telegramId) + titleBonus(u.telegramId) - fatiguePenalty;
    u.attack = Math.max(1, u.attack + bonus);
    u.__bonusApplied = bonus;
  }
  return u;
};
const oldSave2 = User.prototype.save;
User.prototype.save = async function (...args) {
  const bonus = this.__bonusApplied || 0;
  if (bonus) this.attack -= bonus;
  const res = await oldSave2.apply(this, args);
  if (bonus) this.attack += bonus;
  return res;
};

// System window extras: anime daily quest, real fatigue, shadows, keys
const oldSystemText2 = systemText;
systemText = async function (ctx) {
  let text = await oldSystemText2(ctx);
  const s = getSystem(ctx.from.id);
  const f = getFeat(ctx.from.id);
  const stages = ['Push-ups: 0/100', 'Push-ups: 100/100 ✅ Sit-ups: 0/100',
    'Sit-ups: 100/100 ✅ Squats: 0/100', 'Squats: 100/100 ✅ Run: 0/10km',
    'Run: 10/10km ✅', 'ALL COMPLETE ✅'];
  text = text.replace(/FATIGUE: \d+/, `FATIGUE: ${f.fatigue}`);
  text = text.replace(/📋 Daily Quest:.*/, `📋 Daily Quest:\n${stages[Math.min(5, s.progress)]}`);
  text += `\n🌑 Shadows: ${f.shadows.length}/20 (+${shadowPower(ctx.from.id)} ATK)` +
    `\n🗝️ Instant Dungeon Keys: ${f.keys}`;
  return text;
};
const oldSystemKeyboard2 = systemKeyboard;
systemKeyboard = function () {
  const kb = oldSystemKeyboard2();
  kb.reply_markup.inline_keyboard.push(
    [Markup.button.callback('🌑 Shadow Army', 'feat_shadows'), Markup.button.callback('🛒 System Shop', 'feat_shop')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'), Markup.button.callback('😴 Rest', 'feat_rest')],
    [Markup.button.callback('⚔️ Job Change Quest', 'feat_job'), Markup.button.callback('🏜️ Penalty Zone', 'feat_penalty')]
  );
  return kb;
};

// ===== ARISE / SHADOW EXTRACTION =====
const lastKill = new Map();
function trackKill(ctx, name, lv) {
  lastKill.set(ctx.from.id, { name, lv, attempts: 3 });
  ctx.reply(`[NOTIFICATION]\n🌑 Shadow extraction is possible on ${name} Lv.${lv}.\nAttempts remaining: 3`,
    Markup.inlineKeyboard([[Markup.button.callback('🌑 ARISE', 'feat_arise')]])).catch(() => {});
}
function wrapMove(original, fightMap, nameOf, lvOf) {
  return async function (ctx, action) {
    const f = fightMap.get(ctx.from.id);
    const name = f ? nameOf(f) : null;
    const lv = f ? lvOf(f) : 1;
    if (action === 'attack' || action === 'skill') {
      const feat = getFeat(ctx.from.id);
      feat.fatigue = Math.min(100, feat.fatigue + 2);
    }
    await original(ctx, action);
    if (f && (action === 'attack' || action === 'skill') &&
        f.enemyHp <= 0 && name) trackKill(ctx, name, lv);
  };
}
huntMove = wrapMove(huntMove, huntFights, f => f.name, f => monsterLv(f.xp));
dungeonMove = wrapMove(dungeonMove, dungeonFights, f => f.monster, f => f.dungeon.req + f.floor - 1);
gateMove = wrapMove(gateMove, gateFights, f => f.monster, f => gates[f.rank].req + f.floor);
async function doArise(ctx) {
  const kill = lastKill.get(ctx.from.id);
  if (!kill) return ctx.reply('[NOTIFICATION]\nNo shadow to extract. Defeat a monster first.');
  const feat = getFeat(ctx.from.id);
  if (feat.shadows.length >= 20) return ctx.reply('[NOTIFICATION]\nYour shadow army is full (20/20).');
  const sense = getCap(ctx.from.id).sense;
  const chance = Math.min(75, 45 + sense);
  if (Math.random() * 100 < chance) {
    const power = kill.lv * 2 + 5;
    feat.shadows.push(`${kill.name}|${kill.lv}|${power}`);
    lastKill.delete(ctx.from.id);
    return ctx.reply(`🌑 ARISE!\n\n${kill.name} Lv.${kill.lv} has joined your shadow army!\n⚔️ +${power} ATK\n🌑 Shadows: ${feat.shadows.length}/20`);
  }
  kill.attempts -= 1;
  if (kill.attempts <= 0) {
    lastKill.delete(ctx.from.id);
    return ctx.reply('[NOTIFICATION]\nShadow extraction has failed.\nThe shadow has returned to the void.');
  }
  return ctx.reply(`[NOTIFICATION]\nExtraction failed.\nAttempts remaining: ${kill.attempts}`,
    Markup.inlineKeyboard([[Markup.button.callback('🌑 ARISE', 'feat_arise')]]));
}
bot.command('arise', doArise);
bot.action('feat_arise', async (ctx) => { await ctx.answerCbQuery(); return doArise(ctx); });
async function showShadows(ctx) {
  const feat = getFeat(ctx.from.id);
  if (!feat.shadows.length) return ctx.reply('🌑 Your shadow army is empty.\nDefeat monsters and use /arise.');
  const list = feat.shadows.map((s, i) => {
    const [name, lv, power] = s.split('|');
    return `${i + 1}. 🌑 ${name} Lv.${lv} (+${power} ATK)`;
  }).join('\n');
  return ctx.reply(`🌑 SHADOW ARMY ${feat.shadows.length}/20\nTotal bonus: +${shadowPower(ctx.from.id)} ATK\n\n${list}`);
}
bot.command('shadows', showShadows);
bot.action('feat_shadows', async (ctx) => { await ctx.answerCbQuery(); return showShadows(ctx); });

// ===== REST / FATIGUE =====
async function doRest(ctx) {
  const feat = getFeat(ctx.from.id);
  const wait = 3600000 - (Date.now() - feat.lastRest);
  if (wait > 0) return ctx.reply(`😴 You rested recently. Rest again in ${Math.ceil(wait / 60000)} minutes.`);
  const user = await getUser(ctx);
  feat.fatigue = 0;
  feat.lastRest = Date.now();
  user.hp = Math.min(user.maxHp, user.hp + Math.floor(user.maxHp / 2));
  user.mp = user.maxMp;
  await user.save();
  return ctx.reply('[NOTIFICATION]\n😴 You rested.\nFatigue: 0\n❤️ HP restored by 50%\n🔮 MP fully restored');
}
bot.command('rest', doRest);
bot.action('feat_rest', async (ctx) => { await ctx.answerCbQuery(); return doRest(ctx); });

// ===== SYSTEM SHOP =====
function shopText(user, feat) {
  return `[SYSTEM SHOP]\n🪙 Gold: ${user.gold}\n\n` +
    `🧪 Potion: 100 gold (you have ${user.potions})\n` +
    `🗝️ Instant Dungeon Key: 500 gold (you have ${feat.keys})\n` +
    `⚔️ Random Weapon: 800 gold\n` +
    `❤️ Vitality Elixir: 1000 gold (+20 Max HP)`;
}
function shopKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🧪 Potion 100', 'shop_potion'), Markup.button.callback('🗝️ Key 500', 'shop_key')],
    [Markup.button.callback('⚔️ Weapon 800', 'shop_weapon'), Markup.button.callback('❤️ Elixir 1000', 'shop_elixir')]
  ]);
}
async function showShop(ctx) {
  const user = await getUser(ctx);
  return ctx.reply(shopText(user, getFeat(ctx.from.id)), shopKeyboard());
}
bot.command('shop', showShop);
bot.action('feat_shop', async (ctx) => { await ctx.answerCbQuery(); return showShop(ctx); });
async function buyItem(ctx, item) {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const feat = getFeat(ctx.from.id);
  const prices = { potion: 100, key: 500, weapon: 800, elixir: 1000 };
  if (user.gold < prices[item]) return ctx.reply(`🪙 Not enough gold! Need ${prices[item]}, you have ${user.gold}.`);
  user.gold -= prices[item];
  let msg = '';
  if (item === 'potion') { user.potions += 1; msg = `🧪 Potion bought! Potions: ${user.potions}`; }
  if (item === 'key') { feat.keys += 1; msg = `🗝️ Instant Dungeon Key bought! Keys: ${feat.keys}\nUse /keydungeon`; }
  if (item === 'weapon') {
    const w = weapons[Math.floor(Math.random() * weapons.length)];
    user.inventory.push(w.name);
    msg = `⚔️ You got ${w.name} (+${w.atk} ATK)!\nEquip it: /equip ${w.name}`;
  }
  if (item === 'elixir') { user.maxHp += 20; user.hp += 20; msg = `❤️ Max HP increased! Max HP: ${user.maxHp}`; }
  await user.save();
  return ctx.reply(`[NOTIFICATION]\n${msg}\n🪙 Gold left: ${user.gold}`);
}
bot.action('shop_potion', ctx => buyItem(ctx, 'potion'));
bot.action('shop_key', ctx => buyItem(ctx, 'key'));
bot.action('shop_weapon', ctx => buyItem(ctx, 'weapon'));
bot.action('shop_elixir', ctx => buyItem(ctx, 'elixir'));

// ===== GENERIC FIGHTS: Penalty Zone, Job Change, Instant Dungeon =====
skills['Necromancer'] = { name: 'Shadow Strike', mp: 20, mult: 2.2 };
skills['Shadow Monarch'] = { name: "Monarch's Domain", mp: 35, mult: 3 };
const featFights = new Map();
function featKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ Attack', 'feat_attack')],
    [Markup.button.callback('✨ Skill', 'feat_skill')]
  ]);
}
function featFightText(user, f, log) {
  return `${log ? log + '\n\n' : ''}${f.title}\nWave ${f.wave}/${f.maxWave}\n\n` +
    `👹 ${f.enemy} Lv.${f.enemyLv}\n❤️ HP: ${Math.max(0, f.enemyHp)}/${f.enemyMax}\n\n` +
    `👤 ${user.username} Lv.${user.level}\n❤️ HP: ${f.hp}/${user.maxHp}\n🔮 MP: ${f.mp}/${user.maxMp}`;
}
async function startFeatFight(ctx, type) {
  const user = await getUser(ctx);
  const feat = getFeat(ctx.from.id);
  if (user.className === 'None') return ctx.reply('Use /start to choose a class first.');
  if (type === 'penalty' && !penaltyOwed.get(ctx.from.id))
    return ctx.reply('[NOTIFICATION]\nNo penalty quest active. Complete your daily quest, Player.');
  if (type === 'job') {
    if (user.level < 30) return ctx.reply(`[NOTIFICATION]\n⚔️ JOB CHANGE QUEST\n🔒 Requires Level 30. You are Lv.${user.level}.`);
    if (user.className === 'Necromancer' || user.className === 'Shadow Monarch')
      return ctx.reply('[NOTIFICATION]\nYou have already completed the Job Change Quest.');
  }
  if (type === 'key') {
    if (feat.keys <= 0) return ctx.reply('🗝️ You have no Instant Dungeon Key.\nBuy one in /shop for 500 gold.');
    feat.keys -= 1;
  }
  const setups = {
    penalty: { title: '🏜️ PENALTY ZONE', maxWave: 5, enemy: 'Poison-Fanged Desert Centipede', baseHp: 150, baseAtk: 18 },
    job: { title: '⚔️ JOB CHANGE QUEST', maxWave: 4, enemy: 'Knight', baseHp: 400, baseAtk: 30 },
    key: { title: '🗝️ INSTANT DUNGEON', maxWave: 5, enemy: 'Steel-Fanged Lycan', baseHp: 250, baseAtk: 22 }
  };
  const s = setups[type];
  const f = {
    type, title: s.title, wave: 1, maxWave: s.maxWave,
    hp: user.hp, mp: user.mp,
    enemy: s.enemy, enemyLv: user.level,
    enemyMax: s.baseHp + user.level * 15, enemyHp: s.baseHp + user.level * 15,
    atk: s.baseAtk + user.level
  };
  featFights.set(ctx.from.id, f);
  const intro = type === 'penalty'
    ? '[WARNING]\nYou failed the daily quest.\nYou have been transferred to the Penalty Zone.\nSurvive.\n\n'
    : type === 'job'
    ? '[NOTIFICATION]\n⚔️ JOB CHANGE QUEST has begun.\nDefeat the knights. Igris awaits at the end.\n\n'
    : '[NOTIFICATION]\n🗝️ The key glows. A gate opens before you...\n\n';
  return ctx.reply(intro + featFightText(user, f), featKeyboard());
}
bot.command('penaltyzone', ctx => startFeatFight(ctx, 'penalty'));
bot.command('jobchange', ctx => startFeatFight(ctx, 'job'));
bot.command('keydungeon', ctx => startFeatFight(ctx, 'key'));
bot.action('feat_penalty', async (ctx) => { await ctx.answerCbQuery(); return startFeatFight(ctx, 'penalty'); });
bot.action('feat_job', async (ctx) => { await ctx.answerCbQuery(); return startFeatFight(ctx, 'job'); });
bot.action('feat_key', async (ctx) => { await ctx.answerCbQuery(); return startFeatFight(ctx, 'key'); });
async function featMove(ctx, useSkill) {
  await ctx.answerCbQuery();
  const f = featFights.get(ctx.from.id);
  if (!f) return ctx.reply('No fight active.');
  const user = await getUser(ctx);
  const feat = getFeat(ctx.from.id);
  feat.fatigue = Math.min(100, feat.fatigue + 2);
  let dmg = user.attack + Math.floor(Math.random() * 12);
  let move = '⚔️ Attack';
  if (useSkill) {
    const skill = skills[user.className];
    if (f.mp < skill.mp) return ctx.reply(`🔮 Not enough MP! Need ${skill.mp}.`);
    f.mp -= skill.mp;
    dmg = Math.floor(user.attack * skill.mult) + Math.floor(Math.random() * 12);
    move = `✨ ${skill.name}`;
  }
  f.enemyHp -= dmg;
  if (f.enemyHp <= 0) {
    trackKill(ctx, f.enemy, f.enemyLv);
    if (f.wave >= f.maxWave) {
      featFights.delete(ctx.from.id);
      user.hp = Math.max(1, f.hp); user.mp = f.mp;
      if (f.type === 'penalty') {
        penaltyOwed.delete(ctx.from.id);
        user.gold += 300; user.xp += 50;
        await user.save();
        return ctx.reply('[NOTIFICATION]\n🏜️ You survived the Penalty Zone.\nPenalty cleared.\n🪙 +300 Gold\n✨ +50 XP');
      }
      if (f.type === 'key') {
        const gold = 800 + user.level * 20;
        user.gold += gold; user.xp += 150; feat.keys += 1;
        await user.save();
        return ctx.reply(`[NOTIFICATION]\n🗝️ INSTANT DUNGEON CLEARED!\n🪙 +${gold} Gold\n✨ +150 XP\n🗝️ +1 Key dropped!`);
      }
      await user.save();
      return ctx.reply(
        '[NOTIFICATION]\n👑 IGRIS DEFEATED!\n\n⚔️ JOB CHANGE COMPLETE\nChoose your hidden class:',
        Markup.inlineKeyboard([
          [Markup.button.callback('🌑 Necromancer', 'job_necro')],
          [Markup.button.callback('👑 Shadow Monarch', 'job_monarch')]
        ])
      );
    }
    f.wave += 1;
    const isBoss = f.type === 'job' && f.wave === f.maxWave;
    f.enemy = isBoss ? 'Blood-Red Commander Igris' : f.enemy;
    f.enemyLv = user.level + f.wave;
    f.enemyMax = Math.floor(f.enemyMax * (isBoss ? 2.2 : 1.3));
    f.enemyHp = f.enemyMax;
    f.atk = Math.floor(f.atk * 1.2);
    return ctx.reply(featFightText(user, f, `${move} dealt ${dmg}! ✅ Wave cleared!`), featKeyboard());
  }
  const enemyDmg = f.atk + Math.floor(Math.random() * 8);
  f.hp -= enemyDmg;
  if (f.hp <= 0) {
    featFights.delete(ctx.from.id);
    user.hp = 1; user.mp = f.mp;
    await user.save();
    return ctx.reply(`💀 You died in ${f.title} on wave ${f.wave}.\nHeal and try again.`);
  }
  return ctx.reply(featFightText(user, f, `${move} dealt ${dmg}!\n🩸 ${f.enemy} dealt ${enemyDmg}!`), featKeyboard());
}
bot.action('feat_attack', ctx => featMove(ctx, false));
bot.action('feat_skill', ctx => featMove(ctx, true));
async function chooseJob(ctx, className) {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  user.className = className;
  await user.save();
  return ctx.reply(`[NOTIFICATION]\n🎉 Hidden class acquired: ${className}!\n✨ Skill: ${skills[className].name} (${skills[className].mp} MP)\n\nArise.`);
}
bot.action('job_necro', ctx => chooseJob(ctx, 'Necromancer'));
bot.action('job_monarch', ctx => chooseJob(ctx, 'Shadow Monarch'));
// ===== UPDATE 3A: STORY CHAPTERS =====
const StoryData = mongoose.model('StoryData', new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  chapter: { type: Number, default: 0 }
}));
const storyCache = new Map();
StoryData.find().then(rows => rows.forEach(r =>
  storyCache.set(r.telegramId, r.chapter))).catch(() => {});
const chapters = [
  { name: 'The Weakest Hunter', enemy: 'Stone Statue', req: 1, waves: 2, gold: 200, xp: 50 },
  { name: 'Double Dungeon', enemy: 'God Statue', req: 5, waves: 3, gold: 400, xp: 100 },
  { name: 'Instant Dungeon', enemy: 'Steel-Fanged Lycan', req: 10, waves: 3, gold: 700, xp: 150 },
  { name: 'The Poisoned Swamp', enemy: 'Swamp Naga', req: 15, waves: 3, gold: 1000, xp: 200 },
  { name: 'Job Change', enemy: 'Knight', req: 20, waves: 4, gold: 1500, xp: 300 },
  { name: 'Red Gate', enemy: 'Ice Bear', req: 30, waves: 4, gold: 2500, xp: 400 },
  { name: 'Demon Castle', enemy: 'Demon Noble', req: 40, waves: 4, gold: 4000, xp: 600 },
  { name: 'Jeju Island', enemy: 'Ant Soldier', req: 55, waves: 5, gold: 6000, xp: 900 },
  { name: 'The Ant King', enemy: 'Beru, Ant King', req: 70, waves: 3, gold: 10000, xp: 1400 },
  { name: 'Monarchs War', enemy: 'Beast Monarch', req: 85, waves: 3, gold: 20000, xp: 2500 }
];
const storyFights = new Map();
async function showStory(ctx) {
  const user = await getUser(ctx);
  const idx = storyCache.get(ctx.from.id) || 0;
  if (idx >= chapters.length)
    return ctx.reply('📖 STORY COMPLETE\nYou have finished every chapter, Player.\nMore chapters coming soon.');
  const c = chapters[idx];
  const locked = user.level < c.req;
  return ctx.reply(
    `📖 STORY MODE\n\nChapter ${idx + 1}: ${c.name}\n` +
    `👹 Enemy: ${c.enemy}\n🌊 Waves: ${c.waves}\n` +
    `⭐ Required: Lv.${c.req} (You: Lv.${user.level})\n` +
    `🎁 Reward: 🪙 ${c.gold} gold, ✨ ${c.xp} XP\n` +
    (locked ? `\n🔒 Reach Lv.${c.req} to continue the story.` : ''),
    locked ? undefined : Markup.inlineKeyboard([
      [Markup.button.callback(`▶️ Start Chapter ${idx + 1}`, 'story_start')]
    ])
  );
}
bot.command('story', showStory);
bot.action('story_start', async (ctx) => {
  await ctx.answerCbQuery();
  const user = await getUser(ctx);
  const idx = storyCache.get(ctx.from.id) || 0;
  const c = chapters[idx];
  if (!c || user.level < c.req) return ctx.reply('🔒 This chapter is locked.');
  const hp = 200 + c.req * 25;
  storyFights.set(ctx.from.id, {
    idx, wave: 1, hp: user.hp, mp: user.mp,
    enemyHp: hp, enemyMax: hp, atk: 12 + c.req
  });
  return ctx.reply(
    `📖 Chapter ${idx + 1}: ${c.name}\nWave 1/${c.waves}\n\n` +
    `👹 ${c.enemy} Lv.${c.req}\n❤️ HP: ${hp}/${hp}\n\n` +
    `👤 ${user.username}\n❤️ HP: ${user.hp}/${user.maxHp}\n🔮 MP: ${user.mp}/${user.maxMp}`,
    Markup.inlineKeyboard([
      [Markup.button.callback('⚔️ Attack', 'story_attack')],
      [Markup.button.callback('✨ Skill', 'story_skill')]
    ])
  );
});
async function storyMove(ctx, useSkill) {
  await ctx.answerCbQuery();
  const f = storyFights.get(ctx.from.id);
  if (!f) return ctx.reply('No story fight. Use /story');
  const user = await getUser(ctx);
  const c = chapters[f.idx];
  let dmg = user.attack + Math.floor(Math.random() * 12);
  let move = '⚔️ Attack';
  if (useSkill) {
    const skill = skills[user.className];
    if (f.mp < skill.mp) return ctx.reply(`🔮 Not enough MP! Need ${skill.mp}.`);
    f.mp -= skill.mp;
    dmg = Math.floor(user.attack * skill.mult) + Math.floor(Math.random() * 12);
    move = `✨ ${skill.name}`;
  }
  f.enemyHp -= dmg;
  if (f.enemyHp <= 0) {
    if (f.wave >= c.waves) {
      storyFights.delete(ctx.from.id);
      storyCache.set(ctx.from.id, f.idx + 1);
      await StoryData.findOneAndUpdate(
        { telegramId: ctx.from.id }, { chapter: f.idx + 1 }, { upsert: true });
      user.hp = Math.max(1, f.hp); user.mp = f.mp;
      user.gold += c.gold; user.xp += c.xp;
      await user.save();
      return ctx.reply(
        `📖 CHAPTER ${f.idx + 1} COMPLETE!\n${c.name}\n\n` +
        `🪙 +${c.gold} Gold\n✨ +${c.xp} XP\n\nUse /story for the next chapter.`);
    }
    f.wave += 1;
    f.enemyMax = Math.floor(f.enemyMax * 1.35);
    f.enemyHp = f.enemyMax;
    f.atk = Math.floor(f.atk * 1.2);
    return ctx.reply(
      `${move} dealt ${dmg}! ✅ Wave cleared!\n\n` +
      `📖 Chapter ${f.idx + 1}: ${c.name}\nWave ${f.wave}/${c.waves}\n` +
      `👹 ${c.enemy}\n❤️ HP: ${f.enemyHp}/${f.enemyMax}\n` +
      `👤 ${user.username}\n❤️ HP: ${f.hp}/${user.maxHp}\n🔮 MP: ${f.mp}/${user.maxMp}`,
      Markup.inlineKeyboard([
        [Markup.button.callback('⚔️ Attack', 'story_attack')],
        [Markup.button.callback('✨ Skill', 'story_skill')]
      ]));
  }
  const enemyDmg = f.atk + Math.floor(Math.random() * 8);
  f.hp -= enemyDmg;
  if (f.hp <= 0) {
    storyFights.delete(ctx.from.id);
    user.hp = 1; user.mp = f.mp;
    await user.save();
    return ctx.reply(`💀 You died in Chapter ${f.idx + 1}: ${c.name}.\nHeal and use /story to retry.`);
  }
  return ctx.reply(
    `${move} dealt ${dmg}!\n🩸 ${c.enemy} dealt ${enemyDmg}!\n\n` +
    `👹 ${c.enemy}\n❤️ HP: ${f.enemyHp}/${f.enemyMax}\n` +
    `👤 ${user.username}\n❤️ HP: ${f.hp}/${user.maxHp}\n🔮 MP: ${f.mp}/${user.maxMp}`,
    Markup.inlineKeyboard([
      [Markup.button.callback('⚔️ Attack', 'story_attack')],
      [Markup.button.callback('✨ Skill', 'story_skill')]
    ]));
}
bot.action('story_attack', ctx => storyMove(ctx, false));
bot.action('story_skill', ctx => storyMove(ctx, true));
// ===== SYSTEM MENU v2 =====
function bar(cur, max, size = 10) {
  const filled = Math.max(0, Math.min(size, Math.round((cur / max) * size)));
  return '█'.repeat(filled) + '░'.repeat(size - filled);
}
async function showMenu(ctx) {
  const user = await getUser(ctx);
  const feat = getFeat(ctx.from.id);
  const cap = levelCapOf(ctx.from.id);
  const text =
    '╔══════════════════╗\n' +
    '   [ NOTIFICATION ]\n' +
    '╚══════════════════╝\n' +
    `👤 ${user.username}\n` +
    `⭐ Lv.${user.level}/${cap}  ${user.className}\n` +
    `👑 ${titleOf(user)}\n` +
    `❤️ HP ${bar(user.hp, user.maxHp)} ${user.hp}/${user.maxHp}\n` +
    `🔮 MP ${bar(user.mp, user.maxMp)} ${user.mp}/${user.maxMp}\n` +
    `✨ XP ${bar(user.xp, 100)} ${user.xp}/100\n` +
    `🪙 Gold: ${user.gold}   🌑 Shadows: ${feat.shadows.length}/20\n` +
    `😩 Fatigue: ${feat.fatigue}/100\n` +
    '━━━━━━━━━━━━━━━━━━\n' +
    'What will you do, Player?';
  return ctx.reply(text, Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'menu_system'), Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'feat_shadows'), Markup.button.callback('🛒 Shop', 'feat_shop')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'), Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'), Markup.button.callback('😴 Rest', 'feat_rest')]
  ]));
}
bot.command('menu', showMenu);
bot.action('menu_system', async (ctx) => {
  await ctx.answerCbQuery();
  return ctx.reply(await systemText(ctx), systemKeyboard());
});
bot.action('menu_story', async (ctx) => {
  await ctx.answerCbQuery();
  return showStory(ctx);
});
// ===== ADMIN: RESET PLAYER =====
bot.command('resetplayer', async (ctx) => {
  const parts = ctx.message.text.split(' ');
  const name = parts[1];
  const key = parts[2];
  if (key !== 'NOXENRESET2026')
    return ctx.reply('❌ Wrong key.');
  if (!name)
    return ctx.reply('Usage: /resetplayer Username NOXENRESET2026');
  const target = await User.findOne({
    username: new RegExp('^' + name + '$', 'i')
  });
  if (!target) return ctx.reply(`❌ No player named ${name}.`);
  target.level = 1;
  target.xp = 0;
  target.gold = 100;
  target.maxHp = 100;
  target.hp = 100;
  target.maxMp = 50;
  target.mp = 50;
  target.attack = 15;
  target.potions = 3;
  target.inventory = [];
  await target.save();
  const id = target.telegramId;
  capCache.set(id, { capUnlocked: false, demonHeart: false, sense: 0, title: '' });
  featCache.set(id, { shadows: [], keys: 0, fatigue: 0, lastRest: 0 });
  storyCache.set(id, 0);
  const sys = getSystem(id);
  sys.points = 0; sys.progress = 0; sys.done = false;
  const extra = getExtra(id);
  extra.agility = 0;
  await CapData.findOneAndUpdate({ telegramId: id },
    { capUnlocked: false, demonHeart: false, sense: 0, title: '' }, { upsert: true });
  await FeatData.findOneAndUpdate({ telegramId: id },
    { shadows: [], keys: 0, fatigue: 0, lastRest: 0 }, { upsert: true });
  await StoryData.findOneAndUpdate({ telegramId: id },
    { chapter: 0 }, { upsert: true });
  xpTracker.set(id, 100);
  return ctx.reply(`✅ ${target.username} has been reset to Level 1.`);
});
// ===== ANTI-CHEAT CLAMP =====
setInterval(async () => {
  try {
    await User.updateMany({ level: { $gt: 100 } },
      { $set: { level: 100, xp: 0 } });
    await User.updateMany({ maxHp: { $gt: 1500 } },
      { $set: { maxHp: 1500, hp: 1500 } });
    await User.updateMany({ attack: { $gt: 400 } },
      { $set: { attack: 400 } });
  } catch (e) { console.log('Clamp error:', e.message); }
}, 60000);
// ===== SLIM BARS OVERRIDE =====
bar = function (cur, max, size = 10) {
  const filled = Math.max(0, Math.min(size, Math.round((cur / max) * size)));
  return '▰'.repeat(filled) + '▱'.repeat(size - filled);
};
// ===== SLIM BARS v2 =====
bar = function (cur, max, size = 6) {
  const filled = Math.max(0, Math.min(size, Math.round((cur / max) * size)));
  return '▰'.repeat(filled) + '▱'.repeat(size - filled);
};
// ===== PLAY MENU v3 =====
async function playText(ctx) {
  const user = await getUser(ctx);
  const feat = getFeat(ctx.from.id);
  const cap = levelCapOf(ctx.from.id);
  return (
    '╔══════════════════╗\n' +
    '   [ NOTIFICATION ]\n' +
    '╚══════════════════╝\n' +
    `👤 ${user.username}\n` +
    `⭐ Lv.${user.level}/${cap}  ${user.className}\n` +
    `👑 ${titleOf(user)}\n` +
    `❤️ HP ${bar(user.hp, user.maxHp)} ${user.hp}/${user.maxHp}\n` +
    `🔮 MP ${bar(user.mp, user.maxMp)} ${user.mp}/${user.maxMp}\n` +
    `✨ XP ${bar(user.xp, 100)} ${user.xp}/100\n` +
    `🪙 Gold: ${user.gold}\n` +
    `🌑 Shadows: ${feat.shadows.length}/20\n` +
    `😩 Fatigue: ${feat.fatigue}/100\n` +
    '━━━━━━━━━━━━━━━━━━\n' +
    'What will you do, Player?'
  );
}
function playKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'play_status'), Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'feat_shadows'), Markup.button.callback('🛒 Shop', 'feat_shop')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'), Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'), Markup.button.callback('😴 Rest', 'feat_rest')]
  ]);
}
bot.command('play', async (ctx) => {
  return ctx.reply(await playText(ctx), playKeyboard());
});
bot.action('play_status', async (ctx) => {
  await ctx.answerCbQuery();
  const text = await systemText(ctx);
  return ctx.editMessageText(text, Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Back', 'play_menu')]
  ])).catch(() => ctx.reply(text));
});
bot.action('play_menu', async (ctx) => {
  await ctx.answerCbQuery();
  return ctx.editMessageText(await playText(ctx), playKeyboard())
    .catch(async () => ctx.reply(await playText(ctx), playKeyboard()));
});
// ===== SHADOWS IN MENU =====
bot.action('play_shadows', async (ctx) => {
  await ctx.answerCbQuery();
  const feat = getFeat(ctx.from.id);
  let text = '🌑 [ SHADOW ARMY ]\n━━━━━━━━━━━━━━━━━━\n';
  if (!feat.shadows.length) {
    text += 'No shadows extracted yet.\nDefeat enemies and use Arise.';
  } else {
    feat.shadows.forEach((s, i) => {
      text += `${i + 1}. ${s.name}  Lv.${s.level || 1}\n`;
    });
    text += `━━━━━━━━━━━━━━━━━━\nTotal: ${feat.shadows.length}/20`;
  }
  return ctx.editMessageText(text, Markup.inlineKeyboard([
    [Markup.button.callback('⬅️ Back', 'play_menu')]
  ])).catch(() => ctx.reply(text));
});

// point the Shadows button to the new screen
playKeyboard = function () {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'play_status'), Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'play_shadows'), Markup.button.callback('🛒 Shop', 'feat_shop')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'), Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'), Markup.button.callback('😴 Rest', 'feat_rest')]
  ]);
};
// ===== EQUIPMENT =====
const EQUIP_CATALOG = {
  rusty_dagger: { name: '🗡️ Rusty Dagger', slot: 'weapon', atk: 5 },
  knight_killer: { name: '🗡️ Knight Killer', slot: 'weapon', atk: 25 },
  kasaka_fang: { name: '🐍 Kasaka\'s Venom Fang', slot: 'weapon', atk: 40 },
  demon_king_dagger: { name: '🔥 Demon King\'s Dagger', slot: 'weapon', atk: 80 },
  worn_armor: { name: '🛡️ Worn Armor', slot: 'armor', def: 5, hp: 20 },
  knight_armor: { name: '🛡️ Knight Armor', slot: 'armor', def: 25, hp: 100 },
  demon_armor: { name: '🔥 Demon Monarch Armor', slot: 'armor', def: 60, hp: 300 },
  assassin_ring: { name: '💍 Assassin Ring', slot: 'accessory', agi: 15 },
  monarch_earring: { name: '👑 Monarch Earring', slot: 'accessory', int: 30, mp: 100 }
};
function ensureEquip(feat) {
  if (!feat.bag) feat.bag = [];
  if (!feat.equipment) feat.equipment = { weapon: null, armor: null, accessory: null };
  return feat;
}
function equipBonus(feat) {
  ensureEquip(feat);
  const b = { atk: 0, def: 0, hp: 0, mp: 0, agi: 0, int: 0 };
  Object.values(feat.equipment).forEach(id => {
    const item = EQUIP_CATALOG[id];
    if (!item) return;
    Object.keys(b).forEach(k => { if (item[k]) b[k] += item[k]; });
  });
  return b;
}
function equipText(feat) {
  ensureEquip(feat);
  const eq = feat.equipment;
  const name = id => id ? EQUIP_CATALOG[id].name : '— empty —';
  const b = equipBonus(feat);
  return (
    '🎒 [ EQUIPMENT ]\n━━━━━━━━━━━━━━━━━━\n' +
    `⚔️ Weapon: ${name(eq.weapon)}\n` +
    `🛡️ Armor: ${name(eq.armor)}\n` +
    `💍 Accessory: ${name(eq.accessory)}\n` +
    '━━━━━━━━━━━━━━━━━━\n' +
    `Bonuses: ATK +${b.atk}  DEF +${b.def}\n` +
    `HP +${b.hp}  MP +${b.mp}  AGI +${b.agi}  INT +${b.int}\n\n` +
    'Tap an item in your bag to equip it:'
  );
}
function equipKeyboard(feat) {
  ensureEquip(feat);
  const rows = feat.bag.map(id => [
    Markup.button.callback(
      (Object.values(feat.equipment).includes(id) ? '✅ ' : '') + EQUIP_CATALOG[id].name,
      'equip_item:' + id
    )
  ]);
  if (!feat.starterClaimed) rows.push([Markup.button.callback('🎁 Claim Starter Set', 'equip_claim')]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return Markup.inlineKeyboard(rows);
}
bot.action('play_equip', async (ctx) => {
  await ctx.answerCbQuery();
  const feat = ensureEquip(getFeat(ctx.from.id));
  return ctx.editMessageText(equipText(feat), equipKeyboard(feat))
    .catch(() => ctx.reply(equipText(feat), equipKeyboard(feat)));
});
bot.action('equip_claim', async (ctx) => {
  const feat = ensureEquip(getFeat(ctx.from.id));
  if (!feat.starterClaimed) {
    feat.starterClaimed = true;
    feat.bag.push('rusty_dagger', 'worn_armor', 'assassin_ring');
    await ctx.answerCbQuery('🎁 Starter set received!');
  } else await ctx.answerCbQuery('Already claimed');
  return ctx.editMessageText(equipText(feat), equipKeyboard(feat)).catch(() => {});
});
bot.action(/^equip_item:(.+)$/, async (ctx) => {
  const feat = ensureEquip(getFeat(ctx.from.id));
  const id = ctx.match[1];
  const item = EQUIP_CATALOG[id];
  if (!item || !feat.bag.includes(id)) return ctx.answerCbQuery('Item not found');
  if (feat.equipment[item.slot] === id) {
    feat.equipment[item.slot] = null;
    await ctx.answerCbQuery('Unequipped ' + item.name);
  } else {
    feat.equipment[item.slot] = id;
    await ctx.answerCbQuery('Equipped ' + item.name);
  }
  return ctx.editMessageText(equipText(feat), equipKeyboard(feat)).catch(() => {});
});

// add Equipment button to /play menu
playKeyboard = function () {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'play_status'), Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'feat_shadows'), Markup.button.callback('🛒 Shop', 'feat_shop')],
    [Markup.button.callback('🎒 Equipment', 'play_equip'), Markup.button.callback('😴 Rest', 'feat_rest')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'), Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key')]
  ]);
};
// ===== GUILDS (MongoDB) =====
const mongoose2 = require('mongoose');
const GuildModel = mongoose2.models.Guild || mongoose2.model('Guild', new mongoose2.Schema({
  name: { type: String, unique: true },
  leaderId: Number,
  level: { type: Number, default: 1 },
  xp: { type: Number, default: 0 },
  treasury: { type: Number, default: 0 },
  members: [{ id: Number, name: String }]
}));

async function guildScreen(ctx) {
  const feat = getFeat(ctx.from.id);
  const g = feat.guildName ? await GuildModel.findOne({ name: feat.guildName }) : null;
  if (g) {
    const members = g.members.map((m, i) =>
      `${i + 1}. ${m.name}${m.id === g.leaderId ? ' 👑' : ''}`).join('\n');
    return {
      text: `🏰 [ ${g.name} ]\n━━━━━━━━━━━━━━━━━━\n⭐ Guild Lv.${g.level}  XP ${g.xp}/100\n👥 Members: ${g.members.length}/30\n🪙 Treasury: ${g.treasury} gold\n━━━━━━━━━━━━━━━━━━\n${members}`,
      keyboard: Markup.inlineKeyboard([
        [Markup.button.callback('💰 Donate 100 Gold', 'guild_donate')],
        [Markup.button.callback('🚪 Leave Guild', 'guild_leave')],
        [Markup.button.callback('⬅️ Back', 'play_menu')]
      ])
    };
  }
  feat.guildName = null;
  const list = await GuildModel.find({}).limit(20);
  const rows = list.map(g => [
    Markup.button.callback(`🏰 ${g.name} (${g.members.length}/30)`, 'guild_join:' + encodeURIComponent(g.name))
  ]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return {
    text: '🏰 [ GUILDS ]\n━━━━━━━━━━━━━━━━━━\n' +
      (list.length ? 'Tap a guild to join it:' : 'No guilds yet.\nCreate one with:\n/guildcreate YourGuildName'),
    keyboard: Markup.inlineKeyboard(rows)
  };
}
bot.command('guildcreate', async (ctx) => {
  const feat = getFeat(ctx.from.id);
  if (feat.guildName) return ctx.reply('You are already in ' + feat.guildName + '. Leave it first.');
  const name = ctx.message.text.split(' ').slice(1).join(' ').trim();
  if (!name) return ctx.reply('Usage: /guildcreate YourGuildName');
  if (name.length > 24) return ctx.reply('Guild name too long (max 24).');
  if (await GuildModel.findOne({ name })) return ctx.reply('That guild name is taken.');
  const user = await getUser(ctx);
  await GuildModel.create({
    name, leaderId: ctx.from.id,
    members: [{ id: ctx.from.id, name: user.username }]
  });
  feat.guildName = name;
  return ctx.reply(`🏰 Guild created: ${name}\nYou are the Guild Master 👑\nOthers can join from /play > Guild.`);
});
bot.action('play_guild', async (ctx) => {
  await ctx.answerCbQuery();
  const s = await guildScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => ctx.reply(s.text, s.keyboard));
});
bot.action(/^guild_join:(.+)$/, async (ctx) => {
  const feat = getFeat(ctx.from.id);
  const name = decodeURIComponent(ctx.match[1]);
  const g = await GuildModel.findOne({ name });
  if (!g) return ctx.answerCbQuery('Guild not found');
  if (feat.guildName) return ctx.answerCbQuery('Already in a guild');
  if (g.members.length >= 30) return ctx.answerCbQuery('Guild is full');
  const user = await getUser(ctx);
  g.members.push({ id: ctx.from.id, name: user.username });
  await g.save();
  feat.guildName = name;
  await ctx.answerCbQuery('Joined ' + name + '!');
  const s = await guildScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => {});
});
bot.action('guild_leave', async (ctx) => {
  const feat = getFeat(ctx.from.id);
  const g = feat.guildName ? await GuildModel.findOne({ name: feat.guildName }) : null;
  if (!g) { feat.guildName = null; return ctx.answerCbQuery('Not in a guild'); }
  g.members = g.members.filter(m => m.id !== ctx.from.id);
  if (!g.members.length) await GuildModel.deleteOne({ name: g.name });
  else {
    if (g.leaderId === ctx.from.id) g.leaderId = g.members[0].id;
    await g.save();
  }
  feat.guildName = null;
  await ctx.answerCbQuery('Left the guild');
  const s = await guildScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => {});
});
bot.action('guild_donate', async (ctx) => {
  const feat = getFeat(ctx.from.id);
  const g = feat.guildName ? await GuildModel.findOne({ name: feat.guildName }) : null;
  if (!g) return ctx.answerCbQuery('Not in a guild');
  const user = await getUser(ctx);
  if (user.gold < 100) return ctx.answerCbQuery('Not enough gold');
  user.gold -= 100;
  g.treasury += 100;
  g.xp += 10;
  if (g.xp >= 100) { g.xp -= 100; g.level++; }
  await g.save();
  await ctx.answerCbQuery('Donated 100 gold! Guild XP +10');
  const s = await guildScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => {});
});

// add Guild button to /play menu
playKeyboard = function () {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'play_status'), Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'feat_shadows'), Markup.button.callback('🛒 Shop', 'feat_shop')],
    [Markup.button.callback('🎒 Equipment', 'play_equip'), Markup.button.callback('🏰 Guild', 'play_guild')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'), Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key'), Markup.button.callback('😴 Rest', 'feat_rest')]
  ]);
};
// ===== RUBIES CURRENCY =====
const RubyModel = mongoose2.models.RubyWallet || mongoose2.model('RubyWallet', new mongoose2.Schema({
  userId: { type: Number, unique: true },
  rubies: { type: Number, default: 0 }
}));
const MOD_IDS = []; // we add your ID after
async function getRubies(userId) {
  const w = await RubyModel.findOne({ userId });
  return w ? w.rubies : 0;
}
async function addRubies(userId, amount) {
  const w = await RubyModel.findOneAndUpdate(
    { userId }, { $inc: { rubies: amount } },
    { upsert: true, new: true }
  );
  return w.rubies;
}
bot.command('myid', (ctx) => ctx.reply('Your ID: ' + ctx.from.id));
bot.command('rubies', async (ctx) => {
  const bal = await getRubies(ctx.from.id);
  return ctx.reply(`💎 Rubies: ${bal}\nRubies can only be given by the owner and mods.`);
});
function rubyTarget(ctx) {
  const parts = ctx.message.text.split(' ').slice(1);
  if (ctx.message.reply_to_message) {
    return { id: ctx.message.reply_to_message.from.id, amount: parseInt(parts[0]) };
  }
  return { id: parseInt(parts[0]), amount: parseInt(parts[1]) };
}
bot.command('giverubies', async (ctx) => {
  if (!MOD_IDS.includes(ctx.from.id)) return ctx.reply('⛔ Mods only.');
  const { id, amount } = rubyTarget(ctx);
  if (!id || !amount) return ctx.reply('Usage: reply to a player with /giverubies 100\nor /giverubies <userId> <amount>');
  const bal = await addRubies(id, amount);
  return ctx.reply(`💎 Gave ${amount} rubies. Their balance: ${bal}`);
});
bot.command('takerubies', async (ctx) => {
  if (!MOD_IDS.includes(ctx.from.id)) return ctx.reply('⛔ Mods only.');
  const { id, amount } = rubyTarget(ctx);
  if (!id || !amount) return ctx.reply('Usage: reply to a player with /takerubies 100\nor /takerubies <userId> <amount>');
  const bal = await addRubies(id, -amount);
  return ctx.reply(`💎 Took ${amount} rubies. Their balance: ${bal}`);
});

// show rubies in /play menu
const oldPlayText = playText;
playText = async function (ctx) {
  const text = await oldPlayText(ctx);
  const bal = await getRubies(ctx.from.id);
  return text.replace(/(🪙 Gold: \d+\n)/, `$1💎 Rubies: ${bal}\n`);
};
MOD_IDS.push(8070722483);
// ===== RUBY SHOP =====
const RUBY_PRICES = {
  knight_killer: 50,
  kasaka_fang: 120,
  demon_king_dagger: 300,
  knight_armor: 60,
  demon_armor: 250,
  monarch_earring: 150
};
async function rubyShopScreen(ctx) {
  const feat = ensureEquip(getFeat(ctx.from.id));
  const bal = await getRubies(ctx.from.id);
  const rows = Object.entries(RUBY_PRICES).map(([id, price]) => [
    Markup.button.callback(
      `${feat.bag.includes(id) ? '✅' : '💎' + price} ${EQUIP_CATALOG[id].name}`,
      'ruby_buy:' + id
    )
  ]);
  rows.push([Markup.button.callback('⬅️ Back', 'play_menu')]);
  return {
    text: `💎 [ RUBY SHOP ]\n━━━━━━━━━━━━━━━━━━\nYour rubies: ${bal}\nPremium equipment, rubies only.\nTap an item to buy it:`,
    keyboard: Markup.inlineKeyboard(rows)
  };
}
bot.action('play_rubyshop', async (ctx) => {
  await ctx.answerCbQuery();
  const s = await rubyShopScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => ctx.reply(s.text, s.keyboard));
});
bot.action(/^ruby_buy:(.+)$/, async (ctx) => {
  const feat = ensureEquip(getFeat(ctx.from.id));
  const id = ctx.match[1];
  const price = RUBY_PRICES[id];
  if (!price) return ctx.answerCbQuery('Item not found');
  if (feat.bag.includes(id)) return ctx.answerCbQuery('You already own this');
  const bal = await getRubies(ctx.from.id);
  if (bal < price) return ctx.answerCbQuery(`Not enough rubies. Need ${price}, you have ${bal}`);
  await addRubies(ctx.from.id, -price);
  feat.bag.push(id);
  await ctx.answerCbQuery('Bought ' + EQUIP_CATALOG[id].name + '!');
  const s = await rubyShopScreen(ctx);
  return ctx.editMessageText(s.text, s.keyboard).catch(() => {});
});

// add Ruby Shop button to /play menu
playKeyboard = function () {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Status', 'play_status'), Markup.button.callback('📖 Story', 'menu_story')],
    [Markup.button.callback('🌑 Shadows', 'feat_shadows'), Markup.button.callback('🛒 Shop', 'feat_shop')],
    [Markup.button.callback('🎒 Equipment', 'play_equip'), Markup.button.callback('🏰 Guild', 'play_guild')],
    [Markup.button.callback('💎 Ruby Shop', 'play_rubyshop'), Markup.button.callback('😴 Rest', 'feat_rest')],
    [Markup.button.callback('❄️ Frost Monarch', 'monarch_start'), Markup.button.callback('⚔️ Job Change', 'feat_job')],
    [Markup.button.callback('🗝️ Instant Dungeon', 'feat_key')]
  ]);
};
// ===== PERSISTENT BAG + GIVE ITEM =====
const EquipSave = mongoose.models.EquipSave || mongoose.model('EquipSave', new mongoose.Schema({
  userId: { type: Number, unique: true },
  bag: { type: [String], default: [] },
  equipped: { type: Object, default: {} }
}));
async function saveEquip(userId) {
  const feat = ensureEquip(getFeat(userId));
  await EquipSave.updateOne(
    { userId },
    { $set: { bag: feat.bag, equipped: feat.equipped } },
    { upsert: true }
  ).catch(() => {});
}
// load everyone's bag on startup
(async () => {
  const all = await EquipSave.find({}).catch(() => []);
  for (const doc of all) {
    const feat = ensureEquip(getFeat(doc.userId));
    feat.bag = doc.bag || [];
    feat.equipped = doc.equipped || feat.equipped;
  }
  console.log('Loaded equipment for', all.length, 'players');
})();
// save whenever the Ruby Shop screen redraws (right after a buy)
const _rubyShopScreen = rubyShopScreen;
rubyShopScreen = async function (ctx) {
  await saveEquip(ctx.from.id);
  return _rubyShopScreen(ctx);
};
// mods: /giveitem <userId> <itemId>
bot.command('giveitem', async (ctx) => {
  if (!MOD_IDS.includes(ctx.from.id)) return ctx.reply('⛔ Mods only.');
  const parts = ctx.message.text.split(/\s+/);
  const targetId = Number(parts[1]);
  const itemId = parts[2];
  if (!targetId || !EQUIP_CATALOG[itemId]) {
    return ctx.reply('Usage: /giveitem <userId> <itemId>\nItems: ' + Object.keys(EQUIP_CATALOG).join(', '));
  }
  const feat = ensureEquip(getFeat(targetId));
  if (!feat.bag.includes(itemId)) feat.bag.push(itemId);
  await saveEquip(targetId);
  return ctx.reply(`✅ Gave ${EQUIP_CATALOG[itemId].name} to ${targetId}`);
});
bot.command('mybag', async (ctx) => {
  const feat = ensureEquip(getFeat(ctx.from.id));
  const saved = await EquipSave.findOne({ userId: ctx.from.id }).catch(() => null);
  return ctx.reply(
    '🎒 Bag in memory: ' + (feat.bag.join(', ') || 'empty') +
    '\n💾 Bag in database: ' + ((saved && saved.bag.join(', ')) || 'empty')
  );
});
// reply to someone's message with /getid
bot.command('getid', async (ctx) => {
  const r = ctx.message.reply_to_message;
  if (!r) return ctx.reply('Reply to their message with /getid');
  return ctx.reply(
    `👤 ${r.from.first_name}\n🆔 ID: ${r.from.id}` +
    (r.from.username ? `\n@${r.from.username}` : '')
  );
});