// PM2 进程管理配置
// 使用: pm2 start ecosystem.config.js
// 文档: https://pm2.keymetrics.io/docs/usage/application-declaration/
module.exports = {
  apps: [
    {
      name: 'scanner',
      cwd: './src/services/scanner',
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
    {
      name: 'orchestrator',
      cwd: './src/ai-orchestrator/server',
      script: 'src/index.ts',
      interpreter: 'node_modules/.bin/tsx',
      env: {
        PORT: '4000',
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '500M',
      error_file: './logs/orchestrator-error.log',
      out_file: './logs/orchestrator-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    {
      name: 'market-data-sync',
      cwd: './src/data-storage/sync-engine',
      script: 'dist/cli.js',
      args: '--auto',
      cron_restart: '*/15 * * * *',
      autorestart: false,
      watch: false,
      log_file: 'data/market-data-sync/sync.log',
    },
  ],
}
