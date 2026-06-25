/**
 * Crypto Server 入口。
 *
 * 启动时注册内置指标和规则，确保基础能力就绪。
 * 自定义规则和策略通过 `./rules/` 和 `./strategies/` 目录按需加载注册。
 *
 * @example
 * ```ts
 * import { main } from '@hon/edgeloop/crypto-server'
 * await main()
 * ```
 */
import { registerBuiltinIndicators, registerBuiltinRules, registerRule } from '@hon/edgeloop/strategy-runner/dist/lib'
import { oversoldBounceRule } from './rules/oversold-bounce'

/**
 * 初始化 crypto 服务器——注册内置指标、基础规则和 crypto 专属规则。
 *
 * 首次调用时注册所有内置指标和规则。重复调用会因"already registered"抛出异常，
 * 调用方可使用 try-catch 静默忽略。
 * 自定义规则/策略通过 `registerRule()`、`registerIndicator()` 在调用本函数后按需注册。
 */
export function main(): void {
  registerBuiltinIndicators()
  registerBuiltinRules()
  registerRule(oversoldBounceRule)
  console.log('[crypto-server] 内置指标和规则已初始化，crypto 专属规则已注册')
}
