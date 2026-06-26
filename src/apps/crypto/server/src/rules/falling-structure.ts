/**
 * 下降结构规则模版——检测 LH（更低高点）/ LL（更低低点）主导的下降结构。
 *
 * 规则本体在 `@hon/edgeloop/strategy-runner` 的 `custom/crypto/` 目录。
 * 本文件为应用层的薄 re-export，便于 crypto-server 注册使用。
 */
export { fallingStructureRule } from '@hon/edgeloop/strategy-runner/dist/lib'
