import { limpiarTemporales } from './utils/queue.js';
import { iniciarWhatsApp } from './whatsapp/client.js';

process.on('unhandledRejection', (reason) => {
  console.error('⚠️ Promesa rechazada sin manejar:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('⚠️ Excepción no capturada:', err);
});

limpiarTemporales();
iniciarWhatsApp();