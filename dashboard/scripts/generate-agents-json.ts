/**
 * Agent 团队数据生成脚本
 *
 * 用法: npx tsx dashboard/scripts/generate-agents-json.ts
 * 功能: 从 .opencode/agent/*.md 解析 frontmatter 生成 agents.json 骨架
 * 注意: 生成的 JSON 仅包含基础信息，详细职责和技能列表仍需手动维护
 */

import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const ROOT = join(import.meta.dirname, '../..')
const AGENT_DIR = join(ROOT, '.opencode/agent')

interface AgentInfo {
  id: string
  name: string
  mode: string
  description: string
  responsibilities: string[]
  skills: string[]
  triggers: string
}

function parseFrontmatter(content: string): Record<string, string> {
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return {}
  const frontmatter: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const sep = line.indexOf(': ')
    if (sep > 0) {
      frontmatter[line.slice(0, sep).trim()] = line.slice(sep + 2).trim()
    }
  }
  return frontmatter
}

function extractDescription(content: string): string {
  const body = content.replace(/^---[\s\S]*?---\n/, '').replace(/^# .*\n/, '').trim()
  return body.split('\n\n')[0].replace(/\n/g, ' ').trim()
}

function main() {
  const files = readdirSync(AGENT_DIR).filter(f => f.endsWith('.md'))
  const agents: AgentInfo[] = []

  for (const file of files) {
    const content = readFileSync(join(AGENT_DIR, file), 'utf-8')
    const fm = parseFrontmatter(content)
    const id = file.replace('.md', '')
    agents.push({
      id,
      name: fm.description?.split(' - ')[0] || id,
      mode: fm.mode || 'unknown',
      description: extractDescription(content),
      responsibilities: [],
      skills: [],
      triggers: '',
    })
  }

  console.log(JSON.stringify(agents, null, 2))
}

main()
