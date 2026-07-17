/**
 * 存量迁移脚本：将 `pretrade_templates` / `pretrade_checks` 的 `user_id`
 * 从 `VARCHAR(128)` 升为 `UUID REFERENCES users(id)`。
 *
 * 背景：trading-authz-extension 变更前，`user_id` 为 `VARCHAR(128) NOT NULL DEFAULT ''`，
 * 老数据中存在空串（''）等非法 UUID。本脚本先把孤立行回退到 dev-user（兼容模式默认用户），
 * 再改列类型并加外键约束，保证现有数据不丢、新约束可建立。
 *
 * 使用方式:
 *   DATABASE_URL=postgres://... tsx scripts/migrate-pretrade-userid-to-uuid.ts
 */

import postgres from 'postgres'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('错误: DATABASE_URL 环境变量未设置')
  process.exit(1)
}

async function main(): Promise<void> {
  const sql = postgres(DATABASE_URL)
  try {
    // 解析 dev-user 的 UUID（兼容模式默认用户）；不存在则跳过回退，仅执行类型转换
    const devRows = await sql<{ id: string }[]>`
      SELECT id FROM users WHERE username = 'dev-user' LIMIT 1
    `
    const devUserId = devRows[0]?.id ?? null

    if (devUserId) {
      const t = await sql`
        UPDATE pretrade_templates SET user_id = ${devUserId}
        WHERE user_id IS NULL OR user_id = '' OR user_id !~ '^[0-9a-fA-F-]{36}$'
      `
      console.log(`✓ pretrade_templates 回退 ${t.count} 行孤立 user_id → dev-user`)
      const c = await sql`
        UPDATE pretrade_checks SET user_id = ${devUserId}
        WHERE user_id IS NULL OR user_id = '' OR user_id !~ '^[0-9a-fA-F-]{36}$'
      `
      console.log(`✓ pretrade_checks 回退 ${c.count} 行孤立 user_id → dev-user`)
    } else {
      console.warn('⚠ 未找到 dev-user，跳过孤立行回退（请先运行 tsx scripts/seed-admin-user.ts）')
    }

    // 改列类型 + 加 FK（幂等：先去约束/索引，再 ALTER）
    await sql`ALTER TABLE pretrade_templates ALTER COLUMN user_id TYPE UUID USING user_id::uuid`
    await sql`ALTER TABLE pretrade_templates ADD CONSTRAINT IF NOT EXISTS pretrade_templates_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id)`
    await sql`ALTER TABLE pretrade_checks ALTER COLUMN user_id TYPE UUID USING user_id::uuid`
    await sql`ALTER TABLE pretrade_checks ADD CONSTRAINT IF NOT EXISTS pretrade_checks_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id)`

    console.log('✓ pretrade_*.user_id 已升为 UUID REFERENCES users(id)')
  } finally {
    await sql.end()
  }
}

main().catch((err) => {
  console.error('迁移失败:', err)
  process.exit(1)
})
