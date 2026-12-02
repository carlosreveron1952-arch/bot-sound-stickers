import ffmpegPath from 'ffmpeg-static';
import webp from 'node-webpmux';
import { execFile } from 'child_process';
import { promisify } from 'util';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { CONFIG, EFECTOS_AUDIO, TMP_DIR, YT_DLP_PATH } from '../config.js';

const execFileAsync = promisify(execFile);

function crearRutaTmp(prefijo, ext) {
  const id = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  return path.join(TMP_DIR, `${prefijo}_${id}.${ext}`);
}

function borrarArchivos(rutas) {
  for (const f of rutas) {
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // Ignorar errores de limpieza
      }
    }
  }
}

function construirFiltroEscala(size, full, fps = null) {
  const base = full
    ? `scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:-1:-1:color=0x00000000`
    : `scale=${size}:${size}:force_original_aspect_ratio=increase,crop=${size}:${size}`;
  return fps ? `${base},fps=${fps}` : base;
}

export async function descargarVideoDesdeUrl(url) {
  if (process.platform === 'win32' && !fs.existsSync(YT_DLP_PATH)) {
    throw new Error('No se encontró yt-dlp.exe en la carpeta raíz del bot.');
  }

  const outPath = crearRutaTmp('dl', 'mp4');
  try {
    await execFileAsync(YT_DLP_PATH, [
      '--no-playlist',
      '--ffmpeg-location', ffmpegPath,
      '-f', 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b',
      '--merge-output-format', 'mp4',
      '--max-filesize', '50M',
      '-o', outPath,
      url,
    ], { timeout: 90_000 });

    return fs.readFileSync(outPath);
  } finally {
    borrarArchivos([outPath]);
  }
}

export async function agregarExifWebP(webpBuffer, packname, author) {
  const img = new webp.Image();
  await img.load(webpBuffer);

  const json = {
    'sticker-pack-id': 'com.bot.soundstickers',
    'sticker-pack-name': packname,
    'sticker-pack-publisher': author,
    emojis: ['🔊'],
  };

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8');
  const exif = Buffer.concat([exifAttr, jsonBuff]);
  exif.writeUIntLE(jsonBuff.length, 14, 4);

  img.exif = exif;
  return await img.save(null);
}

export async function convertirImagenAWebP(imageBuffer, { full, pack, autor }) {
  const inPath = crearRutaTmp('img', 'jpg');
  const outPath = crearRutaTmp('img', 'webp');
  fs.writeFileSync(inPath, imageBuffer);

  try {
    await execFileAsync(ffmpegPath, [
      '-y', '-i', inPath,
      '-vf', construirFiltroEscala(512, full),
      '-vcodec', 'libwebp',
      '-lossless', '0',
      '-q:v', '75',
      outPath,
    ], { timeout: 30_000 });

    return await agregarExifWebP(fs.readFileSync(outPath), pack, autor);
  } finally {
    borrarArchivos([inPath, outPath]);
  }
}

export async function convertirAudioAOgg(audioBuffer, { inicioSegundos, efecto }, duracionMax) {
  const inPath = crearRutaTmp('aud', 'bin');
  const outPath = crearRutaTmp('aud', 'ogg');
  fs.writeFileSync(inPath, audioBuffer);

  try {
    const args = [
      '-y',
      '-ss', String(inicioSegundos),
      '-i', inPath,
      '-t', String(duracionMax),
      '-vn',
    ];
    if (efecto && EFECTOS_AUDIO[efecto]) {
      args.push('-af', EFECTOS_AUDIO[efecto]);
    }
    args.push('-c:a', 'libopus', '-b:a', '48k', outPath);

    await execFileAsync(ffmpegPath, args, { timeout: 30_000 });
    return fs.readFileSync(outPath);
  } finally {
    borrarArchivos([inPath, outPath]);
  }
}

export async function convertirVideoAStickerYAudio(videoBuffer, { inicioSegundos, efecto, full, pack, autor }) {
  const inputPath = crearRutaTmp('vid', 'mp4');
  const webpPath = crearRutaTmp('vid', 'webp');
  const oggPath = crearRutaTmp('vid', 'ogg');
  fs.writeFileSync(inputPath, videoBuffer);

  try {
    const perfiles = [
      { size: 320, fps: 10, quality: 32 },
      { size: 256, fps: 8, quality: 25 },
      { size: 200, fps: 7, quality: 20 },
    ];

    let webpSinExif;
    for (const perfil of perfiles) {
      await execFileAsync(ffmpegPath, [
        '-y',
        '-ss', String(inicioSegundos),
        '-i', inputPath,
        '-t', String(CONFIG.duracionVideo),
        '-vf', construirFiltroEscala(perfil.size, full, perfil.fps),
        '-vcodec', 'libwebp',
        '-lossless', '0',
        '-compression_level', '6',
        '-q:v', String(perfil.quality),
        '-loop', '0',
        '-an',
        webpPath,
      ], { timeout: 45_000 });

      webpSinExif = fs.readFileSync(webpPath);
      console.log(`📦 WebP (${perfil.size}px, ${perfil.fps}fps): ${(webpSinExif.length / 1024).toFixed(1)} KB`);
      if (webpSinExif.length <= CONFIG.pesoMaxBytes) break;
    }

    let oggBuffer = null;
    try {
      const argsAudio = [
        '-y',
        '-ss', String(inicioSegundos),
        '-i', inputPath,
        '-t', String(CONFIG.duracionVideo),
        '-vn',
      ];
      if (efecto && EFECTOS_AUDIO[efecto]) {
        argsAudio.push('-af', EFECTOS_AUDIO[efecto]);
      }
      argsAudio.push('-c:a', 'libopus', '-b:a', '48k', oggPath);
      await execFileAsync(ffmpegPath, argsAudio, { timeout: 30_000 });
      oggBuffer = fs.readFileSync(oggPath);
    } catch {
      console.log('ℹ️ El video no tiene pista de audio; se enviará como sticker animado normal.');
    }

    const webpBuffer = await agregarExifWebP(webpSinExif, pack, autor);
    return { webpBuffer, oggBuffer };
  } finally {
    borrarArchivos([inputPath, webpPath, oggPath]);
  }
}