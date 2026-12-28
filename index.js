const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');

const app = express();
app.get('/', (req, res) => res.send('NOXEN BOT is running 🔥'));
app.listen(process.env.PORT || 3000, () => console.log('Server running'));

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['NOXEN BOT', 'Chrome', '1.0.0']
  });

  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode('2349112593005');
        console.log('================================');
        console.log('PAIRING CODE: ' + code);
        console.log('================================');
      } catch (e) {
        console.log('Pairing error:', e.message);
      }
    }, 3000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'open') console.log('✅ NOXEN BOT CONNECTED!');
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed. Reconnect:', shouldReconnect);
      if (shouldReconnect) startBot();
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const from = msg.key.remoteJid;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';

    if (text === '.ping') {
      await sock.sendMessage(from, { text: '🏓 Pong! NOXEN BOT dey alive 🔥' });
    }
    if (text === '.menu') {
      await sock.sendMessage(from, { text: '🤖 *NOXEN BOT*\n\n.ping - Check bot\n.menu - Show menu\n.alive - Bot status' });
    }
    if (text === '.alive') {
      await sock.sendMessage(from, { text: '✅ NOXEN BOT is alive and running 24/7 🔥' });
    }
  });
}

startBot();