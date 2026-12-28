const express = require('express');
const app = express();
app.get('/', (req, res) => res.send('NOXEN TG BOT is running'));
app.listen(process.env.PORT || 3000, () => console.log('Server running'));

const token = process.env.BOT_TOKEN;
let offset = 0;
const players = {};
const battles = {};
const monsters = [
  { name: 'Goblin', hp: 40, atk: 8, exp: 15, gold: 20 },
  { name: 'Wolf', hp: 55, atk: 11, exp: 20, gold: 25 },
  { name: 'Skeleton', hp: 70, atk: 13, exp: 28, gold: 35 },
  { name: 'Stone Golem', hp: 110, atk: 16, exp: 45, gold: 60 }
];

function getPlayer(from) {
  if (!players[from.id]) players[from.id] = { name: from.first_name, level: 1, exp: 0, gold: 100, hp: 100, maxHp: 100, potions: 3, lastDaily: 0 };
  return players[from.id];
}
async function api(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  return r.json();
}
const send = (chat_id, text, extra = {}) => api('sendMessage', { chat_id, text, ...extra });
const buttons = { reply_markup: { inline_keyboard: [
  [{ text: '⚔️ Attack', callback_data: 'attack' }, { text: '🔥 Skill', callback_data: 'skill' }],
  [{ text: '🧪 Potion', callback_data: 'potion' }, { text: '🏃 Run', callback_data: 'run' }]
]}};

function battleText(p, b, log) {
  return `[ENEMY ENCOUNTER]\n${b.name} Lv.${b.level}\nEnemy HP: ${Math.max(b.hp,0)}/${b.maxHp}\n\nYour HP: ${Math.max(p.hp,0)}/${p.maxHp}\nPotions: ${p.potions}\n\n${log}`;
}

async function poll() {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?timeout=30&offset=${offset}`);
    const data = await res.json();
    for (const u of data.result || []) {
      offset = u.update_id + 1;

      if (u.callback_query) {
        const q = u.callback_query;
        const p = getPlayer(q.from);
        const b = battles[q.from.id];
        await api('answerCallbackQuery', { callback_query_id: q.id });
        if (!b) continue;
        let log = '';

        if (q.data === 'run') {
          delete battles[q.from.id];
          await api('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: '[SYSTEM] You escaped safely.' });
          continue;
        }
        if (q.data === 'potion') {
          if (p.potions <= 0) log = 'No potions left!';
          else { p.potions--; p.hp = Math.min(p.maxHp, p.hp + 40); log = 'You used a potion. +40 HP'; }
        } else {
          let dmg = q.data === 'skill' ? Math.floor(Math.random()*18)+15 : Math.floor(Math.random()*12)+8;
          if (Math.random() < 0.15) { dmg *= 2; log = `CRITICAL HIT! You dealt ${dmg} damage!`; }
          else if (Math.random() < 0.1) { dmg = 0; log = 'Your attack missed!'; }
          else log = `You dealt ${dmg} damage.`;
          b.hp -= dmg;
        }

        if (b.hp <= 0) {
          p.exp += b.exp; p.gold += b.gold;
          let extra = '';
          if (p.exp >= 100) { p.level++; p.exp -= 100; p.maxHp += 20; p.hp = p.maxHp; extra = `\n[SYSTEM] LEVEL UP! Level ${p.level}`; }
          delete battles[q.from.id];
          await api('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: `[VICTORY]\nYou defeated ${b.name}!\n+${b.exp} EXP, +${b.gold} Gold${extra}` });
          continue;
        }

        const enemyDmg = Math.floor(Math.random()*b.atk)+3;
        p.hp -= enemyDmg;
        log += `\n${b.name} hit you for ${enemyDmg} damage.`;

        if (p.hp <= 0) {
          p.hp = p.maxHp; p.gold = Math.max(0, p.gold - 20);
          delete battles[q.from.id];
          await api('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: '[SYSTEM] You died. Respawning...\n-20 Gold' });
          continue;
        }
        await api('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: battleText(p,b,log), ...buttons });
        continue;
      }

      const msg = u.message;
      if (!msg || !msg.text) continue;
      const p = getPlayer(msg.from);
      const cmd = msg.text.split(' ')[0].split('@')[0];

      if (cmd === '/ping') await send(msg.chat.id, '[SYSTEM] Pong. Player connection stable.');
      else if (cmd === '/start') await send(msg.chat.id, `[SYSTEM] Welcome, Player ${p.name}.\nYou have awakened.\nSend /menu`);
      else if (cmd === '/menu') await send(msg.chat.id, '[SYSTEM MENU]\n/profile - View status\n/hunt - Hunt monsters\n/heal - Heal for 30 Gold\n/daily - Claim daily reward\n/ping - Check bot');
      else if (cmd === '/profile') await send(msg.chat.id, `[STATUS]\nName: ${p.name}\nLevel: ${p.level}\nEXP: ${p.exp}/100\nHP: ${p.hp}/${p.maxHp}\nGold: ${p.gold}\nPotions: ${p.potions}`);
      else if (cmd === '/heal') {
        if (p.gold < 30) await send(msg.chat.id, '[SYSTEM] Not enough Gold. Need 30.');
        else { p.gold -= 30; p.hp = p.maxHp; await send(msg.chat.id, '[SYSTEM] HP fully restored. -30 Gold'); }
      }
      else if (cmd === '/daily') {
        if (Date.now() - p.lastDaily < 86400000) await send(msg.chat.id, '[SYSTEM] Daily reward already claimed.');
        else { p.lastDaily = Date.now(); p.gold += 50; p.potions++; await send(msg.chat.id, `[SYSTEM] Daily claimed: +50 Gold, +1 Potion\nGold: ${p.gold}`); }
      }
      else if (cmd === '/hunt') {
        const m = monsters[Math.floor(Math.random()*monsters.length)];
        const b = { ...m, level: p.level, maxHp: m.hp + p.level*5, hp: m.hp + p.level*5 };
        battles[msg.from.id] = b;
        await send(msg.chat.id, battleText(p,b,'Choose your action.'), buttons);
      }
    }
  } catch (e) { console.log(e); }
  poll();
}
console.log('Telegram bot started');
poll();