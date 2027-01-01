// PM2 进程管理配置
// 使用: pm2 start ecosystem.config.js
// 文档: https://pm2.keymetrics.io/docs/usage/application-declaration/
// 读取仓库根 .env（trading 服务只读 process.env，自身不加载 .env）
const fs = require('node:fs')
const path = require('node:path')
const envFromFile = (() => {
  const envPath = path.join(__dirname, '.env')
  if (!fs.existsSync(envPath)) return {}
  return Object.fromEntries(
    fs
      .readFileSync(envPath, 'utf8')
      .split('\n')
      .map((line) => line.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/))
      .filter((m) => m !== null)
      .map((m) => [m[1], m[2]])
  )
})()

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
      name: 'strategy-runner',
      cwd: './src/strategy-signal/strategy-runner',
      script: 'dist/server/index.cjs',
      env: {
        STRATEGY_RUNNER_PORT: '3001',
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '500M',
      error_file: './logs/strategy-runner-error.log',
      out_file: './logs/strategy-runner-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    {
      name: 'orchestrator',
      cwd: './src/ai-orchestrator/server',
      // 使用 tsup 构建产物（CJS）而非 tsx 源码模式：
      // 1) 旧三段 scoped 包名时代 Node ESM resolver 不解析其 exports（只支持两段 scoped），
      //    tsx 文件模式同样受影响；
      // 2) CJS require 可正常解析 workspace 包。
      script: 'dist/index.cjs',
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
      // 一次 auto 同步会依次跑 3m/15m/1h/4h/1D 五个周期，正常约 1 小时（追数据时更久）；
      // 每 15 分钟重启会在半途杀掉进程，导致后面的周期永远轮不到
      cron_restart: '0 */2 * * *',
      autorestart: false,
      watch: false,
      log_file: 'data/market-data-sync/sync.log',
    },
    {
      name: 'trading-engine',
      cwd: './src/trading-engine/core',
      script: '../../../target/release/trading-engine-server',
      args: '--port 50051 --log-format json',
      env: {
        RUST_LOG: 'info',
        // DATABASE_URL 由项目根 .env 提供（server.rs 内 dotenvy 加载）。
        // 注意：勿在此设为空字符串——clap 会把 '' 解析为 Some("")，
        // 导致 PgPool::connect("") 抛 RelativeUrlWithoutBase 崩溃。
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '500M',
      error_file: './logs/trading-engine-error.log',
      out_file: './logs/trading-engine-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
      kill_timeout: 5000,
    },
    {
      name: 'live-trading',
      cwd: './src/services/live-trading',
      script: 'dist/index.cjs',
      env: {
        LIVE_TRADING_PORT: '3010',
        HOST: '0.0.0.0',
        TRADING_ENGINE_GRPC: 'localhost:50051',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '300M',
      error_file: './logs/live-trading-error.log',
      out_file: './logs/live-trading-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
      kill_timeout: 5000,
    },
    {
      // 交易域聚合服务：策略 CRUD / 盘前检查 / 总结 / RoundTrip 结算器
      // crypto 前端 proxy 与 scanner 反代都指向 :3003
      name: 'trading',
      cwd: './src/services/trading',
      script: 'dist/index.cjs',
      env: {
        TRADING_PORT: '3003',
        HOST: '0.0.0.0',
        DATABASE_URL: envFromFile.DATABASE_URL ?? process.env.DATABASE_URL ?? '',
        DEFAULT_USER_ID: envFromFile.DEFAULT_USER_ID ?? process.env.DEFAULT_USER_ID ?? '',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '300M',
      error_file: './logs/trading-error.log',
      out_file: './logs/trading-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    {
      name: 'crypto-server',
      cwd: './src/apps/crypto/server',
      script: 'dist/index.cjs',
      env: {
        CRYPTO_SERVER_PORT: '3002',
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '300M',
      error_file: './logs/crypto-server-error.log',
      out_file: './logs/crypto-server-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    {
      name: 'a-shares-server',
      cwd: './src/apps/a-shares/server',
      script: 'dist/index.cjs',
      env: {
        A_SHARES_SERVER_PORT: '3004',
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '300M',
      error_file: './logs/a-shares-server-error.log',
      out_file: './logs/a-shares-server-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    {
      name: 'admin-web',
      cwd: './src/apps/admin/web',
      script: 'pnpm',
      args: 'dev',
      interpreter: 'none',
      env: {
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '500M',
      error_file: './logs/admin-web-error.log',
      out_file: './logs/admin-web-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
    {
      name: 'a-shares-web',
      cwd: './src/apps/a-shares/web',
      script: 'pnpm',
      args: 'dev',
      // PM2 默认用 node 解释 script，pnpm 是 shell 脚本会报 SyntaxError
      interpreter: 'none',
      env: {
        PORT: '5175',
        HOST: '0.0.0.0',
      },
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '500M',
      error_file: './logs/a-shares-web-error.log',
      out_file: './logs/a-shares-web-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      autorestart: true,
    },
  ],
}
