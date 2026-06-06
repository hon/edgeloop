import type { Candle } from '@hon/trading-agents-types'

/**
 * 扫描规则接口。
 *
 * 每条规则独立实现此接口，通过 rules/index.ts 注册到规则查找表中。
 */
export interface ScanRule {
  /** 规则类型 ID，对应请求中的 type */
  id: string
  /** 规则显示名称 */
  name: string
  /** 规则描述 */
  description: string
  /**
   * 对一组 K 线执行规则判定。
   *
   * @param candles - 完整的 K 线序列（时间升序）
   * @param params - 规则参数
   * @returns 匹配摘要字符串，不匹配则返回 null
   */
  evaluate(candles: Candle[], params: Record<string, unknown>): string | null
}
