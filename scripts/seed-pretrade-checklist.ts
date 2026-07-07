/**
 * seed-pretrade-checklist.ts — 用 _temp/crypto-checklist.json 数据填充盘前检查模版
 *
 * 用法:
 *   DATABASE_URL=postgres://ta:ta_dev@localhost:5432/edgeloop npx tsx scripts/seed-pretrade-checklist.ts
 */
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('错误: DATABASE_URL 环境变量未设置')
  process.exit(1)
}

const sql = postgres(DATABASE_URL)

async function main() {
  const raw = JSON.parse(readFileSync('_temp/crypto-checklist.json', 'utf-8'))
  const { suggestions, items } = raw

  const result = await sql`
    UPDATE pretrade_templates SET
      suggestions = ${sql.json(suggestions)},
      items = ${sql.json(items)}
    WHERE id = 'ptmpl_3b308383-6703-4a94-af2d-1fac40b64b22'
    RETURNING id, name
  `

  if (result.length === 0) {
    console.error('模版 ptmpl_3b308383-... 不存在，请先创建')
    process.exit(1)
  }

  console.log(`✅ 已更新模版: ${result[0].name} (${result[0].id})`)
  console.log(`   suggestions: ${suggestions.length} 条`)
  console.log(`   items: ${items.length} 个`)

  await sql.end()
}

main().catch((err) => {
  console.error('❌ 失败:', err)
  process.exit(1)
})
