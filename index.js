
const express = require('express');
const mongoose = require('mongoose');
const app = express();
app.get('/', (req, res) => res.send('NOXEN TG BOT is running'));
app.listen(process.env.PORT || 3000);

const TOKEN = process.env.BOT_TOKEN;
const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL;
let offset = 0;
const players = {}, battles = {};

const Player = mongoose.model('Player', new mongoose.Schema({
  _id: String,
  data: Object
}, { versionKey: false }));

async function connectDB() {
  if (!MONGO_URI) throw new Error('MONGODB_URI no dey Render Environment');
  await mongoose.connect(MONGO_URI);
  const saved = await Player.find().lean();
  for (const p of saved) players[p._id] = p.data;
  console.log('MongoDB connected, players loaded:', saved.length);
}

async function savePlayer(id) {
  if (!players[id]) return;
  await Player.updateOne(
    { _id: String(id) },
    { $set: { data: players[id] } },
    { upsert: true }
  );
}

const monsters = [
  { name:'Goblin', hp:40, atk:8, exp:15, gold:20 },
  { name:'Wolf', hp:55, atk:11, exp:20, gold:25 },
  { name:'Skeleton', hp:70, atk:13, exp:28, gold:35 },
  { name:'Stone Golem', hp:110, atk:16, exp:45, gold:60 }
];

const classes = [
  { name:'Hunter', hp:100, atk:15, price:0 },
  { name:'Mage', hp:80, atk:22, price:200 },
  { name:'Tank', hp:160, atk:12, price:300 },
  { name:'Assassin', hp:90, atk:28, price:500 }
];

const skills = {
  Hunter:   { name:'Power Shot',    mp:20, mult:1.8, desc:'Deal 180% ATK damage' },
  Mage:     { name:'Fireball',      mp:25, mult:2.2, desc:'Deal 220% ATK damage' },
  Tank:     { name:'Shield Slam',   mp:20, mult:1.4, desc:'Deal 140% ATK damage and heal 15 HP' },
  Assassin: { name:'Shadow Strike', mp:30, mult:2.6, desc:'Deal 260% ATK damage' }
};

function getPlayer(id, name) {
  if (!players[id]) players[id] = {
    name: name || 'Hunter', class:'Hunter',
    level:1, xp:0, hp:100, maxHp:100, atk:15, gold:50,
    mp:50, maxMp:50, potions:1, lastDaily:0, streak:0
  };
  return players[id];
}

async function api(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify(body)
  });
  const data = await r.json();
  if (!data.ok) console.log('Telegram API error:', method, data.description);
  return data;
}
function send(chatId, text, kb) {
  return api('sendMessage', { chat_id:chatId, text, reply_markup:kb });
}
function edit(chatId, messageId, text, kb) {
  return api('editMessageText', { chat_id:chatId, message_id:messageId, text, reply_markup:kb });
}

function battleButtons(u) {
  const s = skills[u.class];
  return { inline_keyboard:[
    [
      { text:'⚔️ Attack', callback_data:'attack' },
      { text:`✨ ${s.name}`, callback_data:'skill' }
    ],
    [
      { text:`🧪 Potion (${u.potions})`, callback_data:'potion' },
      { text:'🏃 Run', callback_data:'run' }
    ]
  ]};
}
function classButtons() {
  return { inline_keyboard: classes.map((c,i)=>[
    { text:`${c.name} - ${c.price} Gold`, callback_data:'class_'+i }
  ])};
}
function menuButtons() {
  return { inline_keyboard:[
    [{ text:'⚔️ Hunt', callback_data:'menu_hunt' }, { text:'👤 Profile', callback_data:'menu_profile' }],
    [{ text:'🛒 Shop', callback_data:'menu_shop' }, { text:'✨ Skills', callback_data:'menu_skills' }],
    [{ text:'🧬 Class', callback_data:'menu_class' }, { text:'❤️ Heal 20G', callback_data:'menu_heal' }],
    [{ text:'🎁 Daily Reward', callback_data:'menu_daily' }]
  ]};
}
function shopButtons(u) {
  return { inline_keyboard:[
    [{ text:'🧪 Buy Potion - 30 Gold', callback_data:'buy_potion' }],
    [{ text:'❤️ Full Heal - 20 Gold', callback_data:'menu_heal' }]
  ]};
}
function battleText(u,m) {
  return `⚔️ ${m.name}\nHP: ${Math.max(0,m.hp)}\n\n👤 ${u.name} (${u.class})\nHP: ${u.hp}/${u.maxHp} | MP: ${u.mp}/${u.maxMp}`;
}
function profileText(u) {
  return `👤 ${u.name}\nClass: ${u.class}\nLevel: ${u.level}\nXP: ${u.xp}/${u.level*100}\nHP: ${u.hp}/${u.maxHp}\nMP: ${u.mp}/${u.maxMp}\nATK: ${u.atk}\nGold: ${u.gold}\nPotions: ${u.potions}\n🔥 Daily Streak: ${u.streak}`;
}
function menuText(u) {
  return `⚔️ Hunter Arena\n${u.name} | ${u.class} | Level ${u.level}\nHP: ${u.hp}/${u.maxHp} | Gold: ${u.gold}\n\nChoose an option:`;
}
function shopText(u) {
  return `🛒 Shop\nGold: ${u.gold} | Potions: ${u.potions}\n\n🧪 Potion: Heal 50 HP - 30 Gold\n❤️ Full Heal: Restore all HP/MP - 20 Gold`;
}
function skillsText(u) {
  const s = skills[u.class];
  return `✨ Your Skill (${u.class})\n\n${s.name}\nCost: ${s.mp} MP\nEffect: ${s.desc}\n\nYour MP: ${u.mp}/${u.maxMp}\nUse it with the skill button during battle.`;
}
function startBattle(chatId, u, userId) {
  const m = { ...monsters[Math.floor(Math.random()*monsters.length)] };
  battles[userId] = m;
  return send(chatId, battleText(u,m), battleButtons(u));
}
function healPlayer(u) {
  if (u.hp >= u.maxHp && u.mp >= u.maxMp) return 'You are already at full HP and MP.';
  if (u.gold < 20) return '[SYSTEM] You need 20 Gold to heal.';
  u.gold -= 20; u.hp = u.maxHp; u.mp = u.maxMp;
  return '❤️ Fully healed! HP and MP restored.';
}
function claimDaily(u) {
  const now = Date.now();
  const wait = 24 * 60 * 60 * 1000;
  const left = u.lastDaily + wait - now;
  if (left > 0) {
    const h = Math.floor(left / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    return `🎁 Daily reward already claimed.\nCome back in ${h}h ${m}m.\n🔥 Streak: ${u.streak} day(s)`;
  }
  u.streak = (now - u.lastDaily <= wait * 2) ? u.streak + 1 : 1;
  u.lastDaily = now;
  const reward = 100 + Math.min((u.streak - 1) * 20, 100);
  u.gold += reward;
  return `🎁 Daily Reward claimed!\n+${reward} Gold\n🔥 Streak: ${u.streak} day(s)\n💰 Gold: ${u.gold}`;
}

async function handle(update) {
  const cb = update.callback_query;
  const msg = cb ? cb.message : update.message;
  if (!msg) return;
  const chatId = msg.chat.id;
  const from = cb ? cb.from : msg.from;
  const u = getPlayer(from.id, from.first_name);
  const text = msg.text;

  try {
    if (cb) {
      const data = cb.data;
      await api('answerCallbackQuery', { callback_query_id: cb.id });

      if (data === 'menu_hunt') return await startBattle(chatId, u, from.id);
      if (data === 'menu_profile') return await edit(chatId, msg.message_id, profileText(u), menuButtons());
      if (data === 'menu_shop') return await edit(chatId, msg.message_id, shopText(u), shopButtons(u));
      if (data === 'menu_skills') return await edit(chatId, msg.message_id, skillsText(u), menuButtons());
      if (data === 'menu_class') return await edit(chatId, msg.message_id, 'Choose your class:', classButtons());
      if (data === 'menu_heal') return await edit(chatId, msg.message_id, healPlayer(u), menuButtons());
      if (data === 'menu_daily') return await edit(chatId, msg.message_id, claimDaily(u), menuButtons());

      if (data === 'buy_potion') {
        if (u.gold < 30) return await edit(chatId, msg.message_id, '[SYSTEM] You need 30 Gold.\n\n' + shopText(u), shopButtons