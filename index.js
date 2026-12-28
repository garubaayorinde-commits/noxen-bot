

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

function getPlayer(id, name) {
  if (!players[id]) players[id] = {
    name: name || 'Hunter', class:'Hunter',
    level:1, xp:0, hp:100, maxHp:100, atk:15, gold:50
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

function battleButtons() {
  return { inline_keyboard:[[
    { text:'⚔️ Attack', callback_data:'attack' },
    { text:'🏃 Run', callback_data:'run' }
  ]]};
}
function classButtons() {
  return { inline_keyboard: classes.map((c,i)=>[
    { text:`${c.name} - ${c.price} Gold`, callback_data:'class_'+i }
  ])};
}
function battleText(u,m) {
  return `⚔️ ${m.name}\nHP: ${m.hp}\n\n👤 ${u.name} (${u.class})\nHP: ${u.hp}/${u.maxHp}`;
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

    if (data === 'run') {
      delete battles[chatId];
      return edit(chatId, msg.message_id, '🏃 You escaped!');
    }

    if (data === 'attack') {
      const m = battles[chatId];
      if (!m) return edit(chatId, msg.message_id, 'No battle. Use /hunt');
      m.hp -= u.atk + Math.floor(Math.random()*6);
      if (m.hp <= 0) {
        delete battles[chatId];
        u.xp += m.exp; u.gold += m.gold;
        let extra = '';
        if (u.xp >= u.level*100) {
          u.xp = 0; u.level++; u.maxHp += 20; u.hp = u.maxHp; u.atk += 3;
          extra = `\n🎉 Level up! Level ${u.level}`;
        }
        return edit(chatId, msg.message_id,
          `✅ You defeated ${m.name}!\n+${m.exp} XP\n+${m.gold} Gold${extra}`);
      }
      u.hp -= m.atk;
      if (u.hp <= 0) {
        u.hp = u.maxHp; u.gold = Math.max(0, u.gold-20);
        delete battles[chatId];
        return edit(chatId, msg.message_id, '💀 You died! Lost 20 Gold. HP restored.');
      }
      return edit(chatId, msg.message_id, battleText(u,m), battleButtons());
    }

    if (data.startsWith('class_')) {
      const c = classes[Number(data.split('_')[1])];
      if (u.class === c.name)
        return edit(chatId, msg.message_id, `You already be ${c.name}.`, classButtons());
      if (u.gold < c.price)
        return edit(chatId, msg.message_id, `[SYSTEM] Need ${c.price} Gold.`, classButtons());
      u.gold -= c.price;
      u.class = c.name; u.maxHp = c.hp; u.hp = c.hp; u.atk = c.atk;
      return edit(chatId, msg.message_id, `✅ You are now ${c.name}!`, classButtons());
    }
    return;
  }

  if (!text) return;

  if (text === '/start') return send(chatId,
`⚔️ Welcome to Hunter Arena, ${u.name}!
Class: ${u.class} | Level: ${u.level} | Gold: ${u.gold}

Commands:
/hunt - Fight monster
/profile - View stats
/class - Change class
/heal - Heal for 20 Gold`);

  if (text === '/hunt') {
    const m = { ...monsters[Math.floor(Math.random()*monsters.length)] };
    battles[chatId] = m;
    return send(chatId, battleText(u,m), battleButtons());
  }

  if (text === '/profile') return send(chatId,
`👤 ${u.name}
Class: ${u.class}
Level: ${u.level}
XP: ${u.xp}/${u.level*100}
HP: ${u.hp}/${u.maxHp}
ATK: ${u.atk}
Gold: ${u.gold}`);

  if (text === '/class') return send(chatId, 'Choose your class:', classButtons());

  if (text === '/heal') {
    if (u.gold < 20) return send(chatId, '[SYSTEM] Need 20 Gold to heal.');
    u.gold -= 20; u.hp = u.maxHp;
    return send(chatId, '❤️ Fully healed!');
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
