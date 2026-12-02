import { CONFIG, EFECTOS_AUDIO, VOCES_FISHAUDIO, VOCES_TTS } from '../config.js';

function parsearTiempo(texto) {
  if (!texto) return null;
  const limpio = texto.trim();

  if (limpio.includes(':')) {
    const partes = limpio.split(':').map(Number);
    if (partes.some(isNaN)) return null;
    if (partes.length === 2) return partes[0] * 60 + partes[1];
    if (partes.length === 3) return partes[0] * 3600 + partes[1] * 60 + partes[2];
    return null;
  }

  const segundos = parseFloat(limpio);
  return isNaN(segundos) || segundos < 0 ? null : segundos;
}

export function parsearComando(texto) {
  if (!texto) return null;
  const secciones = texto.trim().split('|').map((s) => s.trim());

  let partePrincipal = secciones[0];
  let textoVoz = null;

  const matchVoz = partePrincipal.match(/\bvoz:\s*(.+)$/i);
  if (matchVoz) {
    textoVoz = matchVoz[1].trim();
    partePrincipal = partePrincipal.slice(0, matchVoz.index).trim();
  }

  const tokens = partePrincipal.split(/\s+/);
  if (tokens[0].toLowerCase() !== '.s') return null;

  let inicioSegundos = 0;
  let efecto = null;
  let url = null;
  let full = false;
  let nombreVoz = 'hombre';

  for (const token of tokens.slice(1)) {
    const lower = token.toLowerCase();
    if (/^https?:\/\//i.test(token)) {
      url = token;
    } else if (lower === 'full') {
      full = true;
    } else if (EFECTOS_AUDIO[lower]) {
      efecto = lower;
    } else if (VOCES_TTS[lower] || VOCES_FISHAUDIO[lower]) {
      nombreVoz = lower;
    } else {
      const tiempo = parsearTiempo(lower);
      if (tiempo !== null) inicioSegundos = tiempo;
    }
  }

  return {
    url,
    inicioSegundos,
    efecto,
    full,
    nombreVoz,
    textoVoz,
    pack: secciones[1] || CONFIG.packDefecto,
    autor: secciones[2] || CONFIG.autorDefecto,
  };
}