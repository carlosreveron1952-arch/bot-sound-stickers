import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { CONFIG, VOCES_FISHAUDIO, VOCES_TTS } from '../config.js';

async function generarAudioFishAudio(texto, referenceId) {
  if (!CONFIG.fishApiKey || CONFIG.fishApiKey.includes('PEGAR_TU_API_KEY')) {
    throw new Error('Falta configurar FISH_API_KEY en el archivo .env');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const res = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${CONFIG.fishApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: texto.slice(0, 300),
        reference_id: referenceId,
        format: 'mp3',
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`Fish Audio HTTP ${res.status}: ${errTxt.slice(0, 150)}`);
    }

    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(timeout);
  }
}

export async function generarAudioTTS(texto, nombreVoz = 'hombre') {
  if (VOCES_FISHAUDIO[nombreVoz]) {
    return await generarAudioFishAudio(texto, VOCES_FISHAUDIO[nombreVoz]);
  }

  const vozId = VOCES_TTS[nombreVoz] || VOCES_TTS.hombre;
  const tts = new MsEdgeTTS();
  await tts.setMetadata(vozId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(texto.slice(0, 300));

  const chunks = [];
  for await (const chunk of audioStream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}