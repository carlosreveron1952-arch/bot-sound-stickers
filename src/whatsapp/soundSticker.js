import { prepareWAMessageMedia, proto } from '@whiskeysockets/baileys';

const pendingPayloads = new Map();

function encodeVarint(num) {
  const bytes = [];
  while (num > 0x7f) {
    bytes.push((num & 0x7f) | 0x80);
    num >>>= 7;
  }
  bytes.push(num);
  return Buffer.from(bytes);
}

function encodeFieldBytes(fieldNumber, dataBuffer) {
  const tag = encodeVarint((fieldNumber << 3) | 2);
  const len = encodeVarint(dataBuffer.length);
  return Buffer.concat([tag, len, dataBuffer]);
}

// Parche aplicado una sola vez al cargar el módulo
const originalEncode = proto.Message.encode.bind(proto.Message);
proto.Message.encode = function (message, writer) {
  const url = message?.stickerMessage?.url;
  if (url && pendingPayloads.has(url)) {
    const raw = pendingPayloads.get(url);
    if (writer) {
      writer._push((val, buf, pos) => {
        buf.set(val, pos);
      }, raw.length, raw);
      return writer;
    }
    return { finish: () => raw };
  }
  return originalEncode(message, writer);
};

export async function enviarStickerConSonido(sock, jid, webpBuffer, oggBuffer, { isAnimated, duracion }) {
  console.log('☁️ Subiendo sticker y audio cifrados a WhatsApp...');

  const [mediaSticker, mediaAudio] = await Promise.all([
    prepareWAMessageMedia({ sticker: webpBuffer }, { upload: sock.waUploadToServer }),
    prepareWAMessageMedia({ audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus' }, { upload: sock.waUploadToServer }),
  ]);

  mediaSticker.stickerMessage.isAnimated = isAnimated;
  mediaSticker.stickerMessage.width = 512;
  mediaSticker.stickerMessage.height = 512;
  mediaAudio.audioMessage.seconds = duracion;

  const stickerBytes = Buffer.from(proto.Message.StickerMessage.encode(mediaSticker.stickerMessage).finish());
  const audioBytes = Buffer.from(proto.Message.AudioMessage.encode(mediaAudio.audioMessage).finish());

  const stickerConAudio = Buffer.concat([stickerBytes, encodeFieldBytes(26, audioBytes)]);
  const finalPayload = encodeFieldBytes(134, encodeFieldBytes(1, encodeFieldBytes(26, stickerConAudio)));

  const urlKey = mediaSticker.stickerMessage.url;
  pendingPayloads.set(urlKey, finalPayload);

  try {
    await sock.relayMessage(jid, { stickerMessage: mediaSticker.stickerMessage }, {});
    console.log('✅ ¡Sticker con sonido enviado!');
  } finally {
    pendingPayloads.delete(urlKey);
  }
}