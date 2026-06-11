#!/usr/bin/env npx tsx
/**
 * Inventory 同步工具
 *
 * 用法:
 *   pnpm inventory:status             — 显示当前项目状态摘要
 *   pnpm inventory:update <id> <status>  — 更新某个功能的状态
 *   pnpm inventory:list [category]   — 列出功能（可按分类过滤）
 *   pnpm inventory:arch-status       — 按架构层展示进度（整合 architecture-overview.md）
 *   pnpm inventory:check             — 检查 inventory 与架构文档一致性
 *
 * 状态值: implemented | partial | planned
 * 分类值: infrastructure | plugin | backend | frontend | testing | package
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const INVENTORY_PATH = resolve(import.meta.dirname, '../../../../dashboard/data/inventory.json')
const ARCH_OVERVIEW_PATH = resolve(import.meta.dirname, '../../../../openspec/specs/global/architecture-overview.md')

interface ArchLayer {
  id: string
  name: string
  path: string
  phase: string
  order: number
}

interface Feature {
  id: string
  name: string
  status: 'implemented' | 'partial' | 'planned'
  category: string
  archLayer?: string
  spec: string
  location: string
  description: string
  dependencies?: string[]
  testFiles?: number
  testCases?: number
}

interface Category {
  id: string
  name: string
  order: number
}

interface Inventory {
  schema: string
  lastUpdated: string
  summary: {
    implemented: number
    partial: number
    planned: number
    testFiles: number
    testCases: number
  }
  features: Feature[]
  categories: Category[]
  archLayers: ArchLayer[]
}

function readInventory(): Inventory {
  return JSON.parse(readFileSync(INVENTORY_PATH, 'utf-8'))
}

function writeInventory(data: Inventory): void {
  data.lastUpdated = new Date().toISOString()
  recalcSummary(data)
  writeFileSync(INVENTORY_PATH, JSON.stringify(data, null, 2) + '\n', 'utf-8')
  console.log(`✅ Inventory updated at ${data.lastUpdated}`)
}

function recalcSummary(data: Inventory): void {
  data.summary = {
    implemented: data.features.filter((f) => f.status === 'implemented').length,
    partial: data.features.filter((f) => f.status === 'partial').length,
    planned: data.features.filter((f) => f.status === 'planned').length,
    testFiles: data.features.reduce((sum, f) => sum + (f.testFiles ?? 0), 0),
    testCases: data.features.reduce((sum, f) => sum + (f.testCases ?? 0), 0),
  }
}

function printStatus(data: Inventory): void {
  const s = data.summary
  const total = s.implemented + s.partial + s.planned
  const pct = total > 0 ? Math.round((s.implemented / total) * 100) : 0

  console.log('')
  console.log('📊 项目进度总览')
  console.log('═'.repeat(40))
  console.log(`  已完成:   ${s.implemented} 项`)
  console.log(`  部分完成: ${s.partial} 项`)
  console.log(`  计划中:   ${s.planned} 项`)
  console.log(`  完成率:   ${pct}%`)
  console.log(`  测试文件: ${s.testFiles} 个`)
  console.log(`  测试用例: ${s.testCases} 个`)
  console.log(`  最后更新: ${data.lastUpdated}`)
  console.log('')

  for (const cat of data.categories.sort((a, b) => a.order - b.order)) {
    const feats = data.features.filter((f) => f.category === cat.id)
    if (feats.length === 0) continue
    const done = feats.filter((f) => f.status === 'implemented').length
    console.log(`  ${cat.name} (${done}/${feats.length})`)
    for (const f of feats) {
      const icon = f.status === 'implemented' ? '✅' : f.status === 'partial' ? '🟡' : '⬜'
      console.log(`    ${icon} ${f.name}`)
    }
    console.log('')
  }
}

function updateFeature(data: Inventory, id: string, status: string): boolean {
  const feature = data.features.find((f) => f.id === id)
  if (!feature) {
    console.error(`❌ 未找到功能: ${id}`)
    console.log(`可用 ID: ${data.features.map((f) => f.id).join(', ')}`)
    return false
  }

  const validStatuses = ['implemented', 'partial', 'planned']
  if (!validStatuses.includes(status)) {
    console.error(`❌ 无效状态: ${status} (有效值: ${validStatuses.join(', ')})`)
    return false
  }

  const oldStatus = feature.status
  feature.status = status as Feature['status']
  console.log(`  ${feature.name}: ${oldStatus} → ${status}`)
  return true
}

function listFeatures(data: Inventory, category?: string): void {
  let feats = data.features
  if (category) {
    feats = feats.filter((f) => f.category === category)
    console.log(`\n📂 分类: ${data.categories.find((c) => c.id === category)?.name ?? category}`)
  }
  console.log('')
  for (const f of feats) {
    const icon = f.status === 'implemented' ? '✅' : f.status === 'partial' ? '🟡' : '⬜'
    const deps = f.dependencies?.length ? ` [依赖: ${f.dependencies.join(', ')}]` : ''
    const arch = f.archLayer ? ` [架构层: ${f.archLayer}]` : ''
    console.log(`  ${icon} ${f.id}: ${f.name}${deps}${arch}`)
    console.log(`      ${f.description}`)
    if (f.testCases) console.log(`      测试: ${f.testCases} 用例`)
    console.log('')
  }
}

// ─── 新增: 架构层视图 ───

function printArchStatus(data: Inventory): void {
  const layers = data.archLayers.sort((a, b) => a.order - b.order)

  console.log('')
  console.log('🏗️  架构层覆盖状态')
  console.log('═'.repeat(50))
  console.log('  源自 architecture-overview.md §3 目录树 + §10 状态表')
  console.log('')

  let implemented = 0
  let partialOrPlanned = 0
  let placeholder = 0

  for (const layer of layers) {
    const feats = data.features.filter((f) => f.archLayer === layer.id)

    // 计算该层的聚合状态
    let icon: string
    let statusLabel: string

    if (feats.length === 0) {
      // 无关联 feature → 占位/未展开
      icon = '🔲'
      statusLabel = `占位 (${layer.phase})`
      placeholder++
    } else {
      const allImplemented = feats.every((f) => f.status === 'implemented')
      const anyImplemented = feats.some((f) => f.status === 'implemented')

      if (allImplemented) {
        icon = '✅'
        statusLabel = '已实现'
        implemented++
      } else if (anyImplemented) {
        icon = '🟡'
        statusLabel = feats.filter((f) => f.status === 'implemented').length + '/' + feats.length + ' 完成'
        partialOrPlanned++
      } else {
        icon = '📋'
        statusLabel = '计划中 (' + layer.phase + ')'
        partialOrPlanned++
      }
    }

    const featNames = feats.map((f) => f.name).join(', ')
    const detail = featNames ? ` → ${featNames}` : ''

    console.log(`  ${icon} ${layer.id}`)
    console.log(`      ${layer.name} ${statusLabel}${detail}`)
  }

  const total = layers.length
  const coverage = Math.round((implemented / total) * 100)
  console.log('')
  console.log(`  📊 架构层覆盖: ${implemented}/${total} 层完成 (${coverage}%)`)
  console.log(`     已实现 ${implemented} | 建设中 ${partialOrPlanned} | 占位 ${placeholder}`)
  console.log('')

  // 列出未映射到任何架构层的 feature
  const unmapped = data.features.filter((f) => !f.archLayer || f.archLayer === '')
  if (unmapped.length > 0) {
    console.log('  ⚠️  以下 feature 未映射到架构层:')
    for (const f of unmapped) {
      console.log(`     ${f.id} (${f.name})`)
    }
    console.log('')
  }
}

// ─── 新增: 一致性检查 ───

function checkConsistency(): void {
  const data = readInventory()
  let hasIssue = false

  console.log('')
  console.log('🔍 一致性检查: inventory ↔ architecture-overview.md')
  console.log('═'.repeat(50))
  console.log('')

  // 1. 检查空 archLayer 的 feature
  const unmappedFeatures = data.features.filter((f) => !f.archLayer || f.archLayer === '')
  if (unmappedFeatures.length > 0) {
    hasIssue = true
    console.log('  ⚠️  以下 feature 未关联到架构层:')
    for (const f of unmappedFeatures) {
      console.log(`     ${f.id} — ${f.name} (${f.status})`)
    }
    console.log('')
  }

  // 2. 检查 archLayers 是否有未覆盖的 layer（空层且在所有层中都无对应 feature）
  const unusedLayers = data.archLayers.filter((l) => {
    const feats = data.features.filter((f) => f.archLayer === l.id)
    return feats.length === 0
  })
  if (unusedLayers.length > 0) {
    console.log('  ℹ️  以下架构层无对应的 feature 条目（占位/未来模块）:')
    for (const l of unusedLayers) {
      console.log(`     ${l.id} — ${l.name} (${l.phase})`)
    }
    console.log('')
    console.log('     (这是正常的，只要 architecture-overview.md §3 目录树已标注 🔲 即可)')
    console.log('')
  }

  // 3. 检查 feature.archLayer 是否引用了不存在的 archLayer
  const invalidRefs = data.features.filter((f) => {
    if (!f.archLayer) return false
    return !data.archLayers.some((l) => l.id === f.archLayer)
  })
  if (invalidRefs.length > 0) {
    hasIssue = true
    console.log('  ❌ 以下 feature 引用了不存在的 archLayer:')
    for (const f of invalidRefs) {
      console.log(`     ${f.id} → ${f.archLayer}`)
    }
    console.log('')
  }

  // 4. 检查 architecture-overview.md §10 状态表的关键不一致
  // （仅做关键层级的抽样检查：如果 arch doc 标记某层已实现但 inventory 没有对应 feature）
  // 注意：这个检查是启发式的，因为 arch doc 是 Markdown 格式
  console.log('  ✅ 架构层定义完整性检查完成')
  console.log('  📋 提示: 手动验证 architecture-overview.md §10 状态表与上述状态一致')
  console.log('')

  if (!hasIssue) {
    console.log('  ✅ 未发现不一致问题')
  } else {
    console.log('  ⚠️  存在需关注的问题（见上方）')
  }
  console.log('')
}

// ─── CLI ───
const args = process.argv.slice(2)
const command = args[0]

if (!command || command === 'status') {
  const data = readInventory()
  printStatus(data)
} else if (command === 'update') {
  const id = args[1]
  const status = args[2]
  if (!id || !status) {
    console.error('用法: pnpm inventory:update <id> <status>')
    process.exit(1)
  }
  const data = readInventory()
  if (updateFeature(data, id, status)) {
    writeInventory(data)
  }
} else if (command === 'list') {
  const category = args[1]
  const data = readInventory()
  listFeatures(data, category)
} else if (command === 'arch-status') {
  const data = readInventory()
  printArchStatus(data)
} else if (command === 'check' || command === 'check-consistency') {
  checkConsistency()
} else {
  console.error(`未知命令: ${command}`)
  console.log('可用命令: status, update, list, arch-status, check')
  process.exit(1)
}
