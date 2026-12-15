// Chạy bằng PM2:  pm2 start deploy/ecosystem.config.js  &&  pm2 save  &&  pm2 startup
module.exports = {
  apps: [{
    name: 'joytype',
    script: 'server/index.js',
    cwd: __dirname + '/..',
    instances: 1, // giới hạn tần suất đang lưu trong bộ nhớ; muốn chạy nhiều tiến trình hãy chuyển sang Redis
    env: { NODE_ENV: 'production' },
    max_memory_restart: '400M',
  }],
};
