
 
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
  return r.json();
}
function send(chatId, text, kb) {
  return api('sendMessage', { chat_id:chatId, text, reply_markup:kb });
}
function edit(chatId, messageId, text, kb) {
  return api('editMessageText', { chat_id:chatId, message_id:messageId, text, reply_markup:kb });
}