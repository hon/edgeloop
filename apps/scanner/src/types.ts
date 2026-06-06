/**
 * 扫描请求。
 */
export interface ScanRequest {
  /** 数据源 ID，如 'okx'、'tickflow' */
  source: string
  /** 待扫描的交易对列表 */
  symbols: string[]
  /** K 线周期，如 '1m'、'5m'、'1h'、'1d' */
  interval: string
  /** 起始时间戳 (Unix ms) */
  from: number
  /** 截止时间戳 (Unix ms) */
  to: number
  /** 规则列表（AND 条件，必须全部满足） */
  rules: ScanRuleConfig[]
}

/** 单条规则配置 */
export interface ScanRuleConfig {
  /** 规则类型 ID，如 'volume_spike' */
  type: string
  /** 规则参数 */
  params: Record<string, unknown>
}

/**
 * 扫描响应。
 */
export interface ScanResponse {
  /** 匹配的标的列表 */
  matched: MatchedSymbol[]
}

/** 匹配的标的 */
export interface MatchedSymbol {
  /** 交易对，如 'OKX:BTC-USDT-SWAP' */
  symbol: string
  /** 标的名称 */
  name: string
  /** K 线周期 */
  interval: string
  /** 每条规则的匹配摘要，key 为规则 type */
  evidence: Record<string, string>
  /** 扩展字段（保持弹性） */
  meta?: Record<string, unknown>
}
