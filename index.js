const express = require('express');
const app = express();
app.get('/', (req, res) => res.send('NOXEN TG BOT is running'));
app.listen(process.env.PORT || 3000, () => console.log('Server running'));

const token = process.env.BOT_TOKEN;
let offset = 0;
const players = {};

function getPlayer(msg) {
  const id = msg.from.id;
  if (!players[id]) players[id] = { name: msg.from.first_name, level: 1, exp: 0, gold: 100, hp: 100, lastDaily: 0 };
  return players[id];
}

async function send(chatId, text) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
}

async function poll() {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?timeout=30&offset=${offset}`);
    const data = await res.json();
    for (const u of data.result || []) {
      offset = u.update_id + 1;
      const msg = u.message;
      if (!msg || !msg.text) continue;
      const p = getPlayer(msg);
      const cmd = msg.text.split(' ')[0].split('@')[0];

      if (cmd === '/ping') await send(msg.chat.id, '[SYSTEM] Pong. Player connection stable.');
      else if (cmd === '/start') await send(msg.chat.id, `[SYSTEM] Welcome, Player ${p.name}.\nYou have awakened.\nSend /menu`);
      else if (cmd === '/menu') await send(msg.chat.id, '[SYSTEM MENU]\n/profile - View status\n/hunt - Hunt monsters\n/daily - Claim daily reward\n/ping - Check bot');
      else if (cmd === '/profile') await send(msg.chat.id, `[STATUS]\nName: ${p.name}\nLevel: ${p.level}\nEXP: ${p.exp}/100\nHP: ${p.hp}/100\nGold: ${p.gold}`);
      else if (cmd === '/daily') {
        if (Date.now() - p.lastDaily < 86400000) await send(msg.chat.id, '[SYSTEM] Daily reward already claimed. Come back tomorrow.');
        else { p.lastDaily = Date.now(); p.gold += 50; await send(msg.chat.id, `[SYSTEM] Daily reward claimed: +50 Gold\nGold: ${p.gold}`); }
      }
      else if (cmd === '/hunt') {
        const exp = Math.floor(Math.random() * 20) + 5;
        const gold = Math.floor(Math.random() * 30) + 5;
        p.exp += exp; p.gold += gold;
        if (p.exp >= 100) { p.level++; p.exp -= 100; p.hp = 100; await send(msg.chat.id, `[SYSTEM] LEVEL UP! You are now Level ${p.level}`); }
        await send(msg.chat.id, `[HUNT] You defeated a Goblin!\n+${exp} EXP, +${gold} Gold`);
      }
    }
  } catch (e) { console.log(e); }
  poll();
}
console.log('Telegram bot started');
poll();