import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { AUTH_DIR, CONFIG } from '../config.js';
import { manejarMensaje } from '../commands/handler.js';

const logger = pino({ level: 'error' });
const messageStore = new Map();
let reconnecting = false;
let intentosReconexion = 0;

function guardarEnCache(key, message) {
  if (!key?.id || !message) return;
  messageStore.set(key.id, message);
  if (messageStore.size > 1000) {
    const oldestKey = messageStore.keys().next().value;
    messageStore.delete(oldestKey);
  }
}

async function obtenerVersionWA() {
  try {
    const res = await fetchLatestWaWebVersion({});
    if (res?.version) return res;
  } catch {
    // Respaldo si falla la consulta en vivo
  }
  return await fetchLatestBaileysVersion();
}

export async function iniciarWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version, isLatest } = await obtenerVersionWA();
  console.log(`🚀 Conectando con WA Web v${version.join('.')} (última: ${isLatest})...`);

  const sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    browser: Browsers.ubuntu('Chrome'),
    logger,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    getMessage: async (key) => messageStore.get(key.id),
  });

  // Vinculación con código de 8 dígitos si se configuró PHONE_NUMBER en .env
  if (!sock.authState.creds.registered && CONFIG.phoneNumber) {
    setTimeout(async () => {
      try {
        const codigo = await sock.requestPairingCode(CONFIG.phoneNumber);
        const formateado = codigo?.match(/.{1,4}/g)?.join('-') || codigo;
        console.log(`\n🔑 Código de vinculación para ${CONFIG.phoneNumber}: ${formateado}`);
        console.log('   WhatsApp → Dispositivos vinculados → Vincular con el número de teléfono\n');
      } catch (err) {
        console.error('⚠️ No se pudo generar el código de 8 dígitos:', err.message);
      }
    }, 3000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr && !CONFIG.phoneNumber) {
      console.log('\n📱 Escanea este QR desde WhatsApp → Dispositivos vinculados:\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      reconnecting = false;
      intentosReconexion = 0;
      console.log('\n🤖 ¡Bot v2 conectado y listo! Escribe ".menu" en WhatsApp.');
    }

    if (connection === 'close') {
      const codigo = lastDisconnect?.error?.output?.statusCode;
      console.log(`⚠️ Conexión cerrada (código: ${codigo || 'desconocido'}).`);

      if (codigo === DisconnectReason.loggedOut) {
        console.log('❌ Sesión cerrada desde el teléfono. Borra la carpeta "auth_info" y reinicia.');
        return;
      }

      if (reconnecting) return;
      reconnecting = true;
      intentosReconexion++;

      const esperaMs = Math.min(3000 * 2 ** (intentosReconexion - 1), 30_000);
      console.log(`🔄 Reconectando en ${esperaMs / 1000}s (intento #${intentosReconexion})...`);

      setTimeout(() => {
        reconnecting = false;
        iniciarWhatsApp().catch((err) => console.error('❌ Error al reconectar:', err.message));
      }, esperaMs);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const msg of messages) {
      guardarEnCache(msg.key, msg.message);
      try {
        await manejarMensaje(sock, msg);
      } catch (err) {
        console.error('❌ Error inesperado en mensaje:', err.message);
      }
    }
  });

  return sock;
}