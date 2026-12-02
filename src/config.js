import 'dotenv/config';
import fs from 'fs';
import path from 'path';

export const ROOT_DIR = process.cwd();
export const TMP_DIR = path.join(ROOT_DIR, 'tmp');
export const AUTH_DIR = path.join(ROOT_DIR, 'auth_info');
export const YT_DLP_PATH = process.platform === 'win32'
  ? path.join(ROOT_DIR, 'yt-dlp.exe')
  : 'yt-dlp';

if (!fs.existsSync(TMP_DIR)) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
}

export const CONFIG = {
  fishApiKey: (process.env.FISH_API_KEY || '').trim(),
  phoneNumber: (process.env.PHONE_NUMBER || '').replace(/\D/g, ''),
  duracionVideo: 7,
  duracionEstatico: 10,
  pesoMaxBytes: 480 * 1024,
  packDefecto: process.env.PACK_DEFECTO || 'Sound Stickers',
  autorDefecto: process.env.AUTOR_DEFECTO || 'Mi Bot',
  maxConcurrentJobs: Math.max(1, Number(process.env.MAX_CONCURRENT_JOBS) || 2),
};

export const EFECTOS_AUDIO = {
  bass: 'bass=g=18:f=110:w=0.6',
  ardilla: 'asetrate=48000*1.35,aresample=48000',
  lento: 'asetrate=48000*0.75,aresample=48000',
  eco: 'aecho=0.8:0.88:60:0.4',
};

export const VOCES_FISHAUDIO = {
  loquendo: 'cb03a5d75d844d3e93046af6fbbbc391',
  closs: '495e75ab3ffc47bdbe336cbf4f9259d9',
  mariano: '495e75ab3ffc47bdbe336cbf4f9259d9',
};

export const VOCES_TTS = {
  hombre: 'es-VE-SebastianNeural',
  mujer: 'es-VE-PaolaNeural',
  mexico: 'es-MX-JorgeNeural',
  argentina: 'es-AR-TomasNeural',
  colombia: 'es-CO-GonzaloNeural',
  espana: 'es-ES-AlvaroNeural',
};

export const TEXTO_MENU = `🤖 *BOT DE STICKERS CON SONIDO v2* 🔊

📌 *CREAR STICKERS*
• *Video → Sticker con sonido:* Envía un video con *.s* en la descripción (máx. ${CONFIG.duracionVideo}s).
• *Foto o GIF → Sticker normal:* Envía una foto o video sin audio con *.s*.
• *Responder a un mensaje:* Responde a cualquier video o foto del chat con *.s*.
• *Foto + Nota de voz (hasta ${CONFIG.duracionEstatico}s):* Responde a una nota de voz o audio enviando una foto con *.s* en la descripción.
• *Foto + Texto a voz (TTS):* Envía o responde a una foto con *.s [voz] voz:Tu mensaje*.
• *Agregar sonido a un sticker:*
  - Con TTS: Responde al sticker con *.s [voz] voz:Tu mensaje*.
  - Con audio/nota de voz: Responde al sticker con *.s* (o *.s 10 bass*) y luego envía el audio.
• *TikTok / Reels / Shorts:* Envía *.s <enlace>* para descargarlo y convertirlo directo.

🗣️ *VOCES PARA TTS*
• *Normales:* *hombre* _(defecto)_ | *mujer* | *mexico* | *argentina* | *colombia* | *espana*
• *Especiales (Fish Audio):* *loquendo* | *closs* _(o *mariano*)_

⚙️ *OPCIONES EXTRA (se pueden combinar)*
• *Recortar desde un segundo exacto:*
  *.s 12* _(desde el seg. 12)_ | *.s 1:05* _(desde el min. 1:05)_
• *Modo sin recorte (cuadro completo):*
  *.s full* _(conserva todo el video/foto sin cortar los lados)_
• *Efectos de audio:*
  - *bass* → bajos saturados
  - *ardilla* → voz aguda y rápida
  - *lento* → voz grave y lenta
  - *eco* → efecto de eco
• *Personalizar Pack y Autor:*
  *.s | Nombre del Pack | Tu Nombre*

💡 *EJEMPLOS COMBINADOS*
• *.s loquendo voz:Hola amigos de YouTube*
• *.s closs voz:Atención que se viene el gol*
• *.s 0:10 bass | Memes 2026 | Yo*

🔔 *REACCIONES DE ESTADO*
⏳ Procesando  |  🎙️ Esperando audio  |  ✅ Listo  |  ❌ Error

📖 *AYUDA*
Escribe *.menu* o *.ayuda* para volver a ver esta lista.`;