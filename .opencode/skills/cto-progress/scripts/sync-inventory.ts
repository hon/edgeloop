#!/usr/bin/env npx tsx
/**
 * Inventory 同步工具
 *
 * 用法:
 *   pnpm inventory:status             — 显示当前项目状态摘要
 *   pnpm inventory:update <id> <status>  — 更新某个功能的状态
 *   pnpm inventory:list [category]   — 列出功能（可按分类过滤）
 *
 * 状态值: implemented | partial | planned
 * 分类值: infrastructure | plugin | backend | frontend | testing | package
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const INVENTORY_PATH = resolve(import.meta.dirname, '../../../../openspec/dashboard/inventory.json')

interface Feature {
  id: string
  name: string
  status: 'implemented' | 'partial' | 'planned'
  category: string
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
    console.log(`  ${icon} ${f.id}: ${f.name}${deps}`)
    console.log(`      ${f.description}`)
    if (f.testCases) console.log(`      测试: ${f.testCases} 用例`)
    console.log('')
  }
}

// --- CLI ---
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
} else {
  console.error(`未知命令: ${command}`)
  console.log('可用命令: status, update, list')
  process.exit(1)
}
