/**
 * 错误码定义结构。
 * 包含数字 code 和默认 message。
 */
export interface ErrorCodeDef {
  code: number
  message: string
}

/**
 * 统一错误码常量集。
 *
 * 按层级编码：
 * - `1xxxx` — market-interface（行情源不可用、数据超时）
 * - `2xxxx` — strategy-signal（规则执行超时、未知规则）
 * - `3xxxx` — trading-engine（风控拒绝、订单被拒）
 * - `4xxxx` — ai-orchestrator（LLM 超时、工具未找到、下游不可用）
 * - `5xxxx` — data-storage（数据查询失败）
 * - `9xxxx` — shared（参数校验失败、认证失败）
 *
 * AI Agent 可根据 code 范围决定重试或降级策略。
 */
export const ErrorCodes = {
  // 1xxxx — market-interface
  /** 行情源不可用 */
  MARKET_SOURCE_UNAVAILABLE:    { code: 10001, message: '行情源不可用' },
  /** 行情数据获取超时 */
  MARKET_DATA_TIMEOUT:          { code: 10002, message: '行情数据获取超时' },

  // 2xxxx — strategy-signal
  /** 规则执行超时 */
  STRATEGY_RULE_TIMEOUT:        { code: 20001, message: '规则执行超时' },
  /** 未知规则类型 */
  STRATEGY_UNKNOWN_RULE:        { code: 20002, message: '未知规则类型' },

  // 3xxxx — trading-engine
  /** 风控规则拒绝下单 */
  ENGINE_RISK_REJECTED:         { code: 30001, message: '风控拒绝' },
  /** Broker 返回订单被拒 */
  ENGINE_ORDER_REJECTED:        { code: 30002, message: '订单被拒' },

  // 4xxxx — ai-orchestrator
  /** LLM 调用超时 */
  ORCHESTRATOR_LLM_TIMEOUT:     { code: 40001, message: 'LLM 超时' },
  /** 请求的工具未在注册表中找到 */
  ORCHESTRATOR_TOOL_NOT_FOUND:  { code: 40002, message: '工具未找到' },
  /** 下游服务（Scanner / Engine）不可用 */
  ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE: { code: 40003, message: '下游服务不可用' },
  /** 编排请求处理超时 */
  ORCHESTRATOR_TIMEOUT:         { code: 40004, message: '编排请求超时' },

  // 5xxxx — data-storage
  /** 数据查询执行失败 */
  STORAGE_QUERY_FAILED:         { code: 50001, message: '数据查询失败' },

  // 9xxxx — shared
  /** 请求参数校验未通过 */
  SHARED_PARAM_INVALID:         { code: 90001, message: '参数校验失败' },
  /** 认证失败 */
  SHARED_AUTH_FAILED:           { code: 90002, message: '认证失败' },
} as const satisfies Record<string, ErrorCodeDef>
