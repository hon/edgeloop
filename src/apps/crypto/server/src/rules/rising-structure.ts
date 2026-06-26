/**
 * 上升结构规则模版——检测 HH（更高高点）/ HL（更高低点）主导的上升结构。
 *
 * 规则本体在 `@hon/edgeloop/strategy-runner` 的 `custom/crypto/` 目录。
 * 本文件为应用层的薄 re-export，便于 crypto-server 注册使用。
 */
export { risingStructureRule } from '@hon/edgeloop/strategy-runner/dist/lib'
