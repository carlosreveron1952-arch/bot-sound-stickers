import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { CONFIG, TEXTO_MENU } from '../config.js';
import { parsearComando } from './parser.js';
import { generarAudioTTS } from '../tts/service.js';
import {
  agregarExifWebP,
  convertirAudioAOgg,
  convertirImagenAWebP,
  convertirVideoAStickerYAudio,
  descargarVideoDesdeUrl,
} from '../media/processor.js';
import { enviarStickerConSonido } from '../whatsapp/soundSticker.js';
import { mediaQueue } from '../utils/queue.js';

const botStartTime = Math.floor(Date.now() / 1000) - 5;
const processedIds = new Set();
const botSentIds = new Set();
const pendingAudioParaSticker = new Map();

function registrarId(set, id, limite = 600) {
  if (!id) return;
  set.add(id);
  if (set.size > limite) {
    const primero = set.values().next().value;
    set.delete(primero);
  }
}

function extraerContenido(message) {
  if (!message) return null;
  let actual = message;
  for (let i = 0; i < 4; i++) {
    if (actual.ephemeralMessage?.message) {
      actual = actual.ephemeralMessage.message;
    } else if (actual.viewOnceMessage?.message) {
      actual = actual.viewOnceMessage.message;
    } else if (actual.viewOnceMessageV2?.message) {
      actual = actual.viewOnceMessageV2.message;
    } else if (actual.viewOnceMessageV2Extension?.message) {
      actual = actual.viewOnceMessageV2Extension.message;
    } else if (actual.deviceSentMessage?.message) {
      actual = actual.deviceSentMessage.message;
    } else if (actual.documentWithCaptionMessage?.message) {
      actual = actual.documentWithCaptionMessage.message;
    } else {
      break;
    }
  }
  return actual;
}

function construirMensajeCitado(jid, contextInfo) {
  if (!contextInfo?.quotedMessage) return null;
  return {
    key: {
      remoteJid: jid,
      id: contextInfo.stanzaId,
      participant: contextInfo.participant,
    },
    message: extraerContenido(contextInfo.quotedMessage),
  };
}

async function reaccionar(sock, msg, emoji) {
  try {
    await sock.sendMessage(msg.key.remoteJid, {
      react: { text: emoji, key: msg.key },
    });
  } catch {
    // Ignorar si el chat no permite reacciones
  }
}

async function enviarTextoSeguro(sock, jid, text, quoted) {
  const sent = await sock.sendMessage(jid, { text }, { quoted });
  registrarId(botSentIds, sent?.key?.id);
}

async function procesarYEnviarVideo(sock, jid, videoBuffer, config) {
  const { webpBuffer, oggBuffer } = await convertirVideoAStickerYAudio(videoBuffer, config);
  if (oggBuffer) {
    await enviarStickerConSonido(sock, jid, webpBuffer, oggBuffer, {
      isAnimated: true,
      duracion: CONFIG.duracionVideo,
    });
  } else {
    const sent = await sock.sendMessage(jid, { sticker: webpBuffer });
    registrarId(botSentIds, sent?.key?.id);
    console.log('✅ ¡Sticker animado (sin audio) enviado!');
  }
}

async function procesarYEnviarFoto(sock, jid, imageBuffer, config, quotedAudioMsg = null) {
  const webpBuffer = await convertirImagenAWebP(imageBuffer, config);

  if (config.textoVoz) {
    console.log(`🗣️ Generando voz TTS (${config.nombreVoz}): "${config.textoVoz}"`);
    const ttsRaw = await generarAudioTTS(config.textoVoz, config.nombreVoz);
    const oggBuffer = await convertirAudioAOgg(ttsRaw, { ...config, inicioSegundos: 0 }, CONFIG.duracionEstatico);
    await enviarStickerConSonido(sock, jid, webpBuffer, oggBuffer, {
      isAnimated: false,
      duracion: CONFIG.duracionEstatico,
    });
  } else if (quotedAudioMsg) {
    const rawAudio = await downloadMediaMessage(quotedAudioMsg, 'buffer', {});
    const oggBuffer = await convertirAudioAOgg(rawAudio, config, CONFIG.duracionEstatico);
    await enviarStickerConSonido(sock, jid, webpBuffer, oggBuffer, {
      isAnimated: false,
      duracion: CONFIG.duracionEstatico,
    });
  } else {
    const sent = await sock.sendMessage(jid, { sticker: webpBuffer });
    registrarId(botSentIds, sent?.key?.id);
    console.log('✅ ¡Sticker estático enviado!');
  }
}

async function agregarSonidoASticker(sock, jid, stickerQuotedMsg, audioRawBuffer, config) {
  const isAnimated = Boolean(stickerQuotedMsg.message?.stickerMessage?.isAnimated);
  const duracion = isAnimated ? CONFIG.duracionVideo : CONFIG.duracionEstatico;

  let webpBuffer = await downloadMediaMessage(stickerQuotedMsg, 'buffer', {});
  try {
    webpBuffer = await agregarExifWebP(webpBuffer, config.pack, config.autor);
  } catch {
    // Si el WebP original no permite reescribir EXIF, se conserva intacto
  }

  const oggBuffer = await convertirAudioAOgg(audioRawBuffer, config, duracion);
  await enviarStickerConSonido(sock, jid, webpBuffer, oggBuffer, { isAnimated, duracion });
}

async function ejecutarTrabajo(sock, msg, tarea) {
  await reaccionar(sock, msg, '⏳');
  try {
    await mediaQueue.run(tarea);
    await reaccionar(sock, msg, '✅');
  } catch (err) {
    console.error('❌ Error procesando comando:', err.message);
    await reaccionar(sock, msg, '❌');
  }
}

export async function manejarMensaje(sock, msg) {
  const msgId = msg.key?.id;
  const jid = msg.key?.remoteJid;
  if (!msg.message || !jid || jid === 'status@broadcast') return;

  // Evitar procesar respuestas propias o mensajes duplicados
  if (botSentIds.has(msgId) || processedIds.has(msgId)) return;

  // Ignorar historial viejo anterior al inicio del bot (sirve para notify y append)
  const ts = Number(msg.messageTimestamp || 0);
  if (ts > 0 && ts < botStartTime) return;

  registrarId(processedIds, msgId);

  const inner = extraerContenido(msg.message);
  if (!inner) return;

  const videoMsg = inner.videoMessage;
  const imageMsg = inner.imageMessage;
  const audioMsg = inner.audioMessage;
  const extTextMsg = inner.extendedTextMessage;
  const textoMsg = (inner.conversation || extTextMsg?.text || '').trim();
  const sender = msg.key.participant || jid;
  const claveUsuario = `${jid}_${sender}`;

  if (textoMsg.toLowerCase() === '.menu' || textoMsg.toLowerCase() === '.ayuda') {
    await enviarTextoSeguro(sock, jid, TEXTO_MENU, msg);
    return;
  }

  // Caso 0: Nota de voz o audio para fusionar con un sticker guardado
  if (audioMsg && pendingAudioParaSticker.has(claveUsuario)) {
    const pendiente = pendingAudioParaSticker.get(claveUsuario);
    pendingAudioParaSticker.delete(claveUsuario);

    if (Date.now() <= pendiente.expiresAt) {
      console.log('\n🎙️ Audio recibido para fusionar con sticker...');
      await ejecutarTrabajo(sock, msg, async () => {
        const rawAudio = await downloadMediaMessage(msg, 'buffer', {});
        await agregarSonidoASticker(sock, jid, pendiente.stickerQuoted, rawAudio, pendiente.config);
      });
      return;
    }
  }

  // Caso 1: Video directo con ".s"
  if (videoMsg) {
    const config = parsearComando(videoMsg.caption);
    if (!config) return;

    console.log(`\n🎬 Video directo | Inicio: ${config.inicioSegundos}s | Full: ${config.full} | Efecto: ${config.efecto || 'ninguno'}`);
    await ejecutarTrabajo(sock, msg, async () => {
      const videoBuffer = await downloadMediaMessage(msg, 'buffer', {});
      await procesarYEnviarVideo(sock, jid, videoBuffer, config);
    });
    return;
  }

  // Caso 2: Foto directa con ".s"
  if (imageMsg) {
    const config = parsearComando(imageMsg.caption);
    if (!config) return;

    const quoted = construirMensajeCitado(jid, imageMsg.contextInfo);
    const quotedAudio = quoted?.message?.audioMessage ? quoted : null;

    console.log(`\n🖼️ Foto recibida | TTS: ${Boolean(config.textoVoz)} (${config.nombreVoz}) | Audio citado: ${Boolean(quotedAudio)}`);
    await ejecutarTrabajo(sock, msg, async () => {
      const imageBuffer = await downloadMediaMessage(msg, 'buffer', {});
      await procesarYEnviarFoto(sock, jid, imageBuffer, config, quotedAudio);
    });
    return;
  }

  // Caso 3: Texto con ".s" (enlace o respuesta a video / foto / sticker)
  if (textoMsg) {
    const config = parsearComando(textoMsg);
    if (!config) return;

    if (config.url) {
      console.log(`\n🌐 Enlace recibido: ${config.url}`);
      await ejecutarTrabajo(sock, msg, async () => {
        console.log('⬇️ Descargando video con yt-dlp...');
        const videoBuffer = await descargarVideoDesdeUrl(config.url);
        await procesarYEnviarVideo(sock, jid, videoBuffer, config);
      });
      return;
    }

    const quoted = construirMensajeCitado(jid, extTextMsg?.contextInfo);
    if (!quoted?.message) return;

    if (quoted.message.videoMessage) {
      console.log(`\n🎬 Respuesta a video | Inicio: ${config.inicioSegundos}s | Full: ${config.full}`);
      await ejecutarTrabajo(sock, msg, async () => {
        const videoBuffer = await downloadMediaMessage(quoted, 'buffer', {});
        await procesarYEnviarVideo(sock, jid, videoBuffer, config);
      });
    } else if (quoted.message.imageMessage) {
      console.log(`\n🖼️ Respuesta a foto | TTS: ${Boolean(config.textoVoz)} (${config.nombreVoz})`);
      await ejecutarTrabajo(sock, msg, async () => {
        const imageBuffer = await downloadMediaMessage(quoted, 'buffer', {});
        await procesarYEnviarFoto(sock, jid, imageBuffer, config);
      });
    } else if (quoted.message.stickerMessage) {
      if (config.textoVoz) {
        console.log(`\n🧩 Sticker + TTS (${config.nombreVoz}): "${config.textoVoz}"`);
        await ejecutarTrabajo(sock, msg, async () => {
          const ttsRaw = await generarAudioTTS(config.textoVoz, config.nombreVoz);
          await agregarSonidoASticker(sock, jid, quoted, ttsRaw, { ...config, inicioSegundos: 0 });
        });
      } else {
        pendingAudioParaSticker.set(claveUsuario, {
          stickerQuoted: quoted,
          config,
          expiresAt: Date.now() + 60_000,
        });
        await reaccionar(sock, msg, '🎙️');
        await enviarTextoSeguro(
          sock,
          jid,
          '🎙️ ¡Listo! Ahora envíame la nota de voz o el audio (tienes 60s) para ponérselo a ese sticker.',
          msg
        );
      }
    }
  }
}