// Cấu hình PM2:  pm2 start ecosystem.config.js
module.exports = {
  apps: [{
    name: 'joycoder',
    script: 'server/server.js',
    instances: 1,            // SQLite: chạy 1 tiến trình
    autorestart: true,
    max_memory_restart: '400M',
    time: true,
  }],
};
