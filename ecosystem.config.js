// PM2 进程管理配置
// 使用: pm2 start ecosystem.config.js
// 文档: https://pm2.keymetrics.io/docs/usage/application-declaration/
module.exports = {
  apps: [
    {
      name: 'scanner',
      cwd: './apps/scanner',
      script: 'dist/index.cjs',
      env: {
        PORT: '3000',
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '500M',
      error_file: './logs/scanner-error.log',
      out_file: './logs/scanner-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    // 后续 app 在此追加，如：
    // {
    //   name: 'dashboard',
    //   cwd: './apps/dashboard',
    //   script: 'dist/index.cjs',
    //   env: { PORT: '3001' },
    // },
  ],
}
