
const express = require('express');
const app = express();
app.get('/', (req, res) => res.send('NOXEN TG BOT is running'));
app.listen(process.env.PORT || 3000);

const TOKEN = process.env.BOT_TOKEN;
let offset = 0;
const players = {}, battles = {};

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

  if (cb) {
    const data = cb.data;
    await api('answerCallbackQuery', { callback_query_id: cb.id });

    if (data === 'menu_hunt') return startBattle(chatId, u, from.id);
    if (data === 'menu_profile') return edit(chatId, msg.message_id, profileText(u), menuButtons());
    if (data === 'menu_shop') return edit(chatId, msg.message_id, shopText(u), shopButtons(u));
    if (data === 'menu_skills') return edit(chatId, msg.message_id, skillsText(u), menuButtons());
    if (data === 'menu_class') return edit(chatId, msg.message_id, 'Choose your class:', classButtons());
    if (data === 'menu_heal') return edit(chatId, msg.message_id, healPlayer(u), menuButtons());
    if (data === 'menu_daily') return edit(chatId, msg.message_id, claimDaily(u), menuButtons());

    if (data === 'buy_potion') {
      if (u.gold < 30) return edit(chatId, msg.message_id, '[SYSTEM] You need 30 Gold.\n\n' + shopText(u), shopButtons(u));
      u.gold -= 30; u.potions++;
      return edit(chatId, msg.message_id, '✅ Bought 1 Potion!\n\n' + shopText(u), shopButtons(u));
    }

    if (data === 'run') {
      delete battles[from.id];
      return edit(chatId, msg.message_id, '🏃 You escaped!', menuButtons());
    }

    if (data === 'potion') {
      const m = battles[from.id];
      if (!m) return edit(chatId, msg.message_id, 'No active battle. Use /hunt', menuButtons());
      if (u.potions < 1) return edit(chatId, msg.message_id, '[SYSTEM] You have no potions. Buy one in /shop\n\n' + battleText(u,m), battleButtons(u));
      u.potions--;
      u.hp = Math.min(u.maxHp, u.hp + 50);
      return edit(chatId, msg.message_id, '🧪 You used a Potion and healed 50 HP!\n\n' + battleText(u,m), battleButtons(u));
    }

    if (data === 'attack' || data === 'skill') {
      const m = battles[from.id];
      if (!m) return edit(chatId, msg.message_id, 'No active battle. Use /hunt', menuButtons());
      let dmg, label;
      if (data === 'skill') {
        const s = skills[u.class];
        if (u.mp < s.mp) return edit(chatId, msg.message_id, `[SYSTEM] Not enough MP. ${s.name} needs ${s.mp} MP.\n\n` + battleText(u,m), battleButtons(u));
        u.mp -= s.mp;
        dmg = Math.floor(u.atk * s.mult) + Math.floor(Math.random()*6);
        label = `✨ ${s.name} dealt ${dmg} damage!`;
        if (u.class === 'Tank') u.hp = Math.min(u.maxHp, u.hp + 15);
      } else {
        dmg = u.atk + Math.floor(Math.random()*6);
        label = `⚔️ You dealt ${dmg} damage!`;
        u.mp = Math.min(u.maxMp, u.mp + 5);
      }
      m.hp -= dmg;
      if (m.hp <= 0) {
        delete battles[from.id];
        u.xp += m.exp; u.gold += m.gold;
        let extra = '';
        while (u.xp >= u.level*100) {
          u.xp -= u.level*100; u.level++; u.maxHp += 20; u.maxMp += 10;
          u.hp = u.maxHp; u.mp = u.maxMp; u.atk += 3;
          extra += `\n🎉 Level up! You are now Level ${u.level}`;
        }
        return edit(chatId, msg.message_id,
          `${label}\n✅ You defeated ${m.name}!\n+${m.exp} XP\n+${m.gold} Gold${extra}`, menuButtons());
      }
      const monsterDmg = m.atk + Math.floor(Math.random()*4);
      u.hp -= monsterDmg;
      if (u.hp <= 0) {
        u.hp = u.maxHp; u.mp = u.maxMp; u.gold = Math.max(0, u.gold-20);
        delete battles[from.id];
        return edit(chatId, msg.message_id, '💀 You died! You lost 20 Gold. HP restored.', menuButtons());
      }
      return edit(chatId, msg.message_id,
        `${label}\n💥 ${m.name} dealt ${monsterDmg} damage!\n\n` + battleText(u,m), battleButtons(u));
    }

    if (data.startsWith('class_')) {
      const c = classes[Number(data.split('_')[1])];
      if (u.class === c.name)
        return edit(chatId, msg.message_id, `You are already a ${c.name}.`, classButtons());
      if (u.gold < c.price)
        return edit(chatId, msg.message_id, `[SYSTEM] You need ${c.price} Gold.`, classButtons());
      u.gold -= c.price;
      u.class = c.name; u.maxHp = c.hp; u.hp = c.hp; u.atk = c.atk;
      return edit(chatId, msg.message_id, `✅ You are now a ${c.name}!`, menuButtons());
    }
    return;
  }

  if (!text) return;
  const cmd = text.trim().split(' ')[0].split('@')[0].toLowerCase();

  if (cmd === '/start' || cmd === '/menu') return send(chatId, menuText(u), menuButtons());
  if (cmd === '/hunt') return startBattle(chatId, u, from.id);
  if (cmd === '/profile') return send(chatId, profileText(u), menuButtons());
  if (cmd === '/class') return send(chatId, 'Choose your class:', classButtons());
  if (cmd === '/shop') return send(chatId, shopText(u), shopButtons(u));
  if (cmd === '/skills') return send(chatId, skillsText(u), menuButtons());
  if (cmd === '/heal') return send(chatId, healPlayer(u), menuButtons());
  if (cmd === '/daily') return send(chatId, claimDaily(u), menuButtons());
  if (cmd === '/potion') {
    if (u.potions < 1) return send(chatId, '[SYSTEM] You have no potions. Buy one in /shop');
    u.potions--; u.hp = Math.min(u.maxHp, u.hp + 50);
    return send(chatId, `🧪 Healed 50 HP! HP: ${u.hp}/${u.maxHp}`);
  }
}

async function poll() {
  while (true) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${TOKEN}/getUpdates?timeout=30&offset=${offset}`);
      const data = await r.json();
      if (!data.ok) console.log('Telegram error:', data.description);
      for (const update of data.result || []) {
        offset = update.update_id + 1;
        console.log('Update received:', JSON.stringify(update));
        handle(update).catch(console.error);
      }
    } catch (e) {
      console.error(e);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

console.log('Telegram bot started');
poll();
