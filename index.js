const express = require('express');
const app = express();
app.get('/', (req, res) => res.send('NOXEN TG BOT is running'));
app.listen(process.env.PORT || 3000, () => console.log('Server running'));

const token = process.env.BOT_TOKEN;
let offset = 0;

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
      if (msg.text === '/ping') await send(msg.chat.id, 'Pong! Bot dey alive');
      if (msg.text === '/start') await send(msg.chat.id, 'Welcome! Send /ping');
      if (msg.text === '/menu') await send(msg.chat.id, '/ping\n/menu');
    }
  } catch (e) { console.log(e); }
  poll();
}
console.log('Telegram bot started');
poll();