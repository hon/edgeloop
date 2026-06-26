/**
 * 超卖反弹规则模版——RSI 超卖 + MACD 金叉组合信号。
 *
 * 规则本体在 `@hon/edgeloop/strategy-runner` 的 `custom/crypto/` 目录。
 * 本文件为应用层的薄 re-export，便于 crypto-server 注册使用。
 */
export { oversoldBounceRule } from '@hon/edgeloop/strategy-runner/dist/lib'
