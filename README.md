# Bot de Stickers con Sonido (WhatsApp v2) 🔊

Bot modular de WhatsApp construido con **Node.js** y **Baileys** para crear stickers animados con sonido, stickers estáticos con notas de voz o texto a voz (TTS), efectos de audio y descargas directas desde TikTok, Reels y Shorts.

## Funciones principales

- **Video a sticker con sonido:** convierte videos de hasta 7 segundos ajustando automáticamente resolución y FPS para cumplir con el límite de peso de WhatsApp.
- **Foto o sticker + audio / nota de voz:** fusiona imágenes o stickers existentes con audios de hasta 10 segundos.
- **Texto a voz (TTS):**
  - Voces neuronales gratuitas de Microsoft Edge (`hombre`, `mujer`, `mexico`, `argentina`, `colombia`, `espana`).
  - Voces personalizadas mediante **Fish Audio** (`loquendo`, `closs` / `mariano`).
- **Descarga desde enlaces:** descarga y convierte videos de TikTok, Instagram Reels y YouTube Shorts usando `yt-dlp`.
- **Opciones combinables:** recorte por segundo exacto (`12`, `1:05`), cuadro completo sin recorte (`full`), efectos (`bass`, `ardilla`, `lento`, `eco`) y metadatos de pack/autor (`| Pack | Autor`).
- **Arquitectura estable:** cola de concurrencia para `ffmpeg` y `yt-dlp`, caché de llaves Signal, vinculación por QR o código de 8 dígitos y ejecución en segundo plano con **PM2**.

## Estructura del proyecto

```text
bot-sound-stickers/
├── .env.example
├── ecosystem.config.cjs
├── package.json
└── src/
    ├── index.js
    ├── config.js
    ├── commands/
    │   ├── handler.js
    │   └── parser.js
    ├── media/
    │   └── processor.js
    ├── tts/
    │   └── service.js
    ├── utils/
    │   └── queue.js
    └── whatsapp/
        ├── client.js
        └── soundSticker.js
```

## Requisitos

- **Node.js 18** o superior.
- **[yt-dlp](https://github.com/yt-dlp/yt-dlp/releases):** coloca `yt-dlp.exe` en la raíz del proyecto en Windows, o instala `yt-dlp` en tu sistema en Linux.
- **PM2** instalado globalmente para ejecución continua: `npm install -g pm2`.
- Clave de API de **Fish Audio** (opcional, solo necesaria para las voces `loquendo` y `closs`).

## Instalación

1. Clona el repositorio e instala las dependencias:
   ```bash
   git clone [https://github.com/TU_USUARIO/TU_REPOSITORIO.git](https://github.com/TU_USUARIO/TU_REPOSITORIO.git)
   cd TU_REPOSITORIO
   npm install
   ```

2. Crea tu archivo `.env` a partir de la plantilla:
   ```bash
   cp .env.example .env
   ```
   Edita `.env` y agrega tu `FISH_API_KEY`. Si prefieres vincular con código de 8 dígitos en lugar de QR, añade tu número con código de país (sin `+` ni espacios) en `PHONE_NUMBER`.

3. En Windows, copia `yt-dlp.exe` en la carpeta raíz del proyecto.

## Uso

### Primera vinculación
```bash
npm start
```
Escanea el QR o ingresa el código de 8 dígitos desde **WhatsApp → Dispositivos vinculados**. Una vez muestre `Bot v2 conectado y listo`, presiona `Ctrl + C`.

### Ejecución en segundo plano (PM2)
```bash
npm run pm2:start
```

Comandos útiles de PM2:
- `npm run pm2:logs` — ver la consola en tiempo real.
- `npm run pm2:restart` — reiniciar tras cambios en código o `.env`.
- `npm run pm2:stop` — detener el bot.

## Comandos en WhatsApp

| Comando | Descripción |
|---|---|
| `.menu` o `.ayuda` | Muestra el menú de ayuda completo |
| `.s` | Convierte un video o foto enviado o citado en sticker |
| `.s <enlace>` | Descarga y convierte un video de TikTok, Reels o Shorts |
| `.s [voz] voz:Texto` | Crea un sticker con narración TTS a partir de una foto o sticker |
| `.s 0:10 bass full \| Pack \| Autor` | Combina tiempo de inicio, efecto, modo sin recorte y metadatos |

### Reacciones de estado
`⏳` Procesando · `🎙️` Esperando nota de voz · `✅` Listo · `❌` Error