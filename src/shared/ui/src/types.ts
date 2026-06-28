import type { ParamDef } from '@hon/edgeloop-types'

/** 规则元数据（来自 GET /api/rules） */
export interface RuleMeta {
  id: string
  name: string
  description: string
  type?: string
  /** 可调参数定义（后端 rules 返回） */
  paramsSchema?: ParamDef[]
}

/** 匹配的标的 */
export interface MatchedSymbol {
  symbol: string
  name: string
  interval: string
  evidence: Record<string, string>
}

/** 重试配置 */
export interface RetryOptions {
  /** 最大自动重试次数（不含首次调用），默认 2 */
  maxRetries?: number
  /** 基础延迟（ms），默认 1000 */
  baseDelay?: number
}
