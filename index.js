require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const { Telegraf, Markup } = require('telegraf');

const app = express();
app.get('/', (req, res) => res.send('NOXEN Bot is running'));
app.listen(process.env.PORT || 3000, () => console.log('Server started'));

const bot = new Telegraf(process.env.BOT_TOKEN);

const userSchema = new mongoose.Schema({
  telegramId: { type: Number, unique: true },
  username: String,
  className: { type: String, default: 'None' },
  level: { type: Number, default: 1 },
  xp: { type: Number, default: 0 },
  gold: { type: Number, default: 500 },
  hp: { type: Number, default: 100 },
  maxHp: { type: Number, default: 100 },
  attack: { type: Number, default: 15 },
  potions: { type: Number, default: 3 },
  weapon: { type: String, default: 'Wooden Sword' },
  enemyHp: { type: Number, default: 0 },
  enemyName: { type: String, default: '' },
  lastDaily: { type: Date, default: null },
  dailyStreak: { type: Number, default: 0 }
});
const User = mongoose.models.User || mongoose.model('User', userSchema);

const classes = {
  Warrior: { hp: 140, attack: 18 },
  Mage: { hp: 90, attack: 25 },
  Archer: { hp: 110, attack: 21 },
  Assassin: { hp: 100, attack: 24 }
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
  return user;
}

function profileText(u) {
  return `⚔️ NOXEN PROFILE\n\n👤 ${u.username}\n🛡️ Class: ${u.className}\n⭐ Level: ${u.level}\n✨ XP: ${u.xp}/100\n❤️ HP: ${u.hp}/${u.maxHp}\n⚔️ Attack: ${u.attack}\n🪙 Gold: ${u.gold}\n🧪 Potions: ${u.potions}\n🗡️ Weapon: ${u.weapon}\n🔥 Daily Streak: ${u.dailyStreak || 0}`;
}

bot.start(async (ctx) => {
  const user = await getUser(ctx);
  if (user.className === 'None') {
    return ctx.reply('Welcome to NOXEN ⚔️\nChoose your class:', Markup.inlineKeyboard([
      [Markup.button.callback('🛡️ Warrior', 'class_Warrior'), Markup.button.callback('🧙 Mage', 'class_Mage')],
      [Markup.button.callback('🏹 Archer', 'class_Archer'), Markup.button.callback('🥷 Assassin', 'class_Assassin')]
    ]));
  }
  return ctx.reply(profileText(user));
});

bot.command('profile', async (ctx) => {
  const user = await getUser(ctx);
  const text = profileText(user);
  try {
    const photos = await ctx.telegram.getUserProfilePhotos(ctx.from.id, 0, 1);
    if (photos.total_count > 0) {
      const fileId = photos.photos[0].at(-1).file_id;
      return ctx.replyWithPhoto(fileId, { caption: text });
    }
  } catch (err) {
    console.log('PFP error:', err.message);
  }
  return ctx.reply(text);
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
  ctx.reply(`👹 A ${enemy.name} appeared!\n❤️ Enemy HP: ${enemy.hp}\n❤️ Your HP: ${user.hp}/${user.maxHp}`,
    Markup.inlineKeyboard([
      [Markup.button.callback('⚔️ Attack', 'battle_attack'), Markup.button.callback('🧪 Potion', 'battle_potion')],
      [Markup.button.callback('🏃 Run', 'battle_run')]
    ]));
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
  if (user.potions <= 0) return ctx.reply('You have no potions. Buy one in /shop');
  user.potions -= 1;
  user.hp = Math.min(user.maxHp, user.hp + 50);
  await user.save();
  ctx.reply(`🧪 Healed! HP: ${user.hp}/${user.maxHp}`);
});

bot.on('callback_query', async (ctx) => {
  const data = ctx.callbackQuery.data;
  const user = await getUser(ctx);
  await ctx.answerCbQuery();

  if (data.startsWith('class_')) {
    const name = data.replace('class_', '');
    user.className = name;
    user.maxHp = classes[name].hp;
    user.hp = classes[name].hp;
    user.attack = classes[name].attack;
    await user.save();
    return ctx.editMessageText(`✅ You are now ${name}!\n\n${profileText(user)}\n\nUse /battle to fight.`);
  }

  if (data === 'buy_potion') {
    if (user.gold < 50) return ctx.editMessageText('Not enough gold 😅');
    user.gold -= 50;
    user.potions += 1;
    await user.save();
    return ctx.editMessageText(`✅ Potion bought!\n🧪 Potions: ${user.potions}\n🪙 Gold: ${user.gold}`);
  }

  if (data === 'buy_sword') {
    if (user.weapon === 'Iron Sword') return ctx.editMessageText('You already have an Iron Sword.');
    if (user.gold < 300) return ctx.editMessageText('Not enough gold 😅');
    user.gold -= 300;
    user.attack += 10;
    user.weapon = 'Iron Sword';
    await user.save();
    return ctx.editMessageText(`✅ Iron Sword bought!\n⚔️ Attack: ${user.attack}\n🪙 Gold: ${user.gold}`);
  }

 