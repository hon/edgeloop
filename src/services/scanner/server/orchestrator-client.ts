/**
 * Orchestrator HTTP 客户端。
 *
 * 通过 ai-orchestrator 的 HTTP API 获取标的列表等市场数据，
 * 避免 app 层直接依赖 market-interface 层。
 */

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:4000'

/** 交易对描述符（与 @hon/edgeloop-types SymbolDescriptor 兼容） */
export interface SymbolDescriptor {
  exchange: string
  base: string
  quote?: string
  suffix?: string
  /** 标的名称（A 股为 stock_name，Crypto 与 base 相同） */
  name?: string
}

/**
 * 通过 ai-orchestrator 获取指定数据源的可用标的列表。
 *
 * 内部调用 GET /api/v1/market/symbols?source=<source>。
 *
 * @param source - 数据源 ID，如 'OKX'、'TICKFLOW'、'PYTDX'
 * @returns SymbolDescriptor 数组
 * @throws 当 orchestrator 返回非 200 状态时抛出异常
 */
export async function getAvailableSymbols(source: string): Promise<SymbolDescriptor[]> {
  const url = `${ORCHESTRATOR_URL}/api/v1/market/symbols?source=${encodeURIComponent(source)}`
  const response = await fetch(url)

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    let detail = body
    try {
      const parsed = JSON.parse(body)
      detail = parsed.error ?? body
    } catch { /* 非 JSON 响应体，使用原始文本 */ }
    if (!detail.trim()) {
      detail = response.statusText || `HTTP ${response.status}`
    }
    throw new Error(`Orchestrator 返回错误 (${response.status}): ${detail}`)
  }

  const data = await response.json() as { symbols: Array<{ exchange: string; symbol: string; name?: string }> }
  return data.symbols.map(s => ({
    exchange: s.exchange,
    base: s.symbol,
    name: s.name,
  }))
}
