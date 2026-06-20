/**
 * 管理员用户 seed 脚本。
 *
 * 创建初始 admin 用户，用于首次登录。
 * 可重复执行（ON CONFLICT DO NOTHING 保证幂等）。
 *
 * 使用方式:
 *   tsx scripts/seed-admin-user.ts
 *
 * 环境变量:
 *   DATABASE_URL — PostgreSQL 连接字符串
 *   SEED_ADMIN_USERNAME — 用户名 (默认: admin)
 *   SEED_ADMIN_PASSWORD — 密码 (默认: admin123，生产环境务必修改)
 */
import postgres from 'postgres'
import bcrypt from 'bcrypt'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('错误: DATABASE_URL 环境变量未设置')
  process.exit(1)
}

const USERNAME = process.env.SEED_ADMIN_USERNAME || 'admin'
const PASSWORD = process.env.SEED_ADMIN_PASSWORD
if (!PASSWORD) {
  console.error('错误: SEED_ADMIN_PASSWORD 环境变量未设置。请设置后重试。')
  console.error('示例: SEED_ADMIN_PASSWORD=your-secure-password tsx scripts/seed-admin-user.ts')
  process.exit(1)
}

async function main(): Promise<void> {
  const sql = postgres(DATABASE_URL)

  try {
    // 执行 user 表迁移（幂等）
    const fs = await import('node:fs')
    const path = await import('node:path')
    const migrationPath = path.resolve(
      process.cwd(),
      'src/ai-orchestrator/server/migrations/002-users.sql'
    )
    if (fs.existsSync(migrationPath)) {
      const ddl = fs.readFileSync(migrationPath, 'utf-8')
      await sql.unsafe(ddl)
      console.log('✓ users 表迁移已执行')
    }

    const passwordHash = await bcrypt.hash(PASSWORD, 12)

    const rows = await sql`
      INSERT INTO users (username, password_hash, role, display_name, email)
      VALUES (${USERNAME}, ${passwordHash}, 'admin', '系统管理员', NULL)
      ON CONFLICT (username) DO UPDATE
        SET password_hash = EXCLUDED.password_hash,
            updated_at = now()
      RETURNING id, username, role
    `

    const user = rows[0]
    console.log(`✓ 管理员用户已就绪: ${user.username} (role: ${user.role}, id: ${user.id})`)

  } finally {
    await sql.end()
  }
}

main().catch((err) => {
  console.error('Seed 失败:', err)
  process.exit(1)
})
