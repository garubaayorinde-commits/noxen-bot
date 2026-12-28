const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const express = require('express');

const app = express();
app.get('/', (req, res) => res.send('NOXEN BOT is running 🔥'));
app.listen(process.env.PORT || 3000, () => {
  console.log('Server running');
});

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('Scan this QR code:');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('✅ NOXEN BOT connected!');
    }

    if (connection === 'close') {
      const shouldReconnect =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed. Reconnecting:', shouldReconnect);
      if (shouldReconnect) startBot();
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const from = msg.key.remoteJid;
    const text =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      '';

    const command = text.trim().toLowerCase();

    if (command === '.ping') {
      await sock.sendMessage(from, { text: 'Pong! 🏓 NOXEN BOT dey alive' }, { quoted: msg });
    }

    if (command === '.alive') {
      await sock.sendMessage(from, { text: '✅ NOXEN BOT is online and working!' }, { quoted: msg });
    }

    if (command === '.menu') {
      await sock.sendMessage(from, {
        text: `╭━━━〔 *NOXEN BOT* 〕━━━┈⊷
┃
┃ ▸ .ping
┃ ▸ .alive
┃ ▸ .menu
┃
╰━━━━━━━━━━━━━━┈⊷`
      }, { quoted: msg });
    }
  });
}

startBot();