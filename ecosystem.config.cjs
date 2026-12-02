module.exports = {
  apps: [
    {
      name: 'sound-stickers-bot',
      script: './src/index.js',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      restart_delay: 4000,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};