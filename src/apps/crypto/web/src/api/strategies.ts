/**
 * 交易策略查询 API（crypto/web 共享模块）。
 *
 * 盘前检查模板编辑器与总结模板编辑器共用，避免跨目录 import。
 */
import { authHeaders } from '../auth/token'

/** 策略下拉选项 */
export interface StrategyOption {
  strategy_id: string
  name: string
}

/**
 * 获取策略列表（用于模板绑定策略下拉框）。
 *
 * @returns 策略选项数组；失败返回空数组（不阻塞编辑器渲染）
 */
export async function fetchStrategies(): Promise<StrategyOption[]> {
  const res = await fetch('/api/strategies', { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}
