/**
 * executeValidators — 校验管道执行器。
 *
 * 顺序执行校验规则列表，返回 ValidationResult。
 * 任何校验失败即停止后继规则。
 *
 * @see {@link ../../types.ts} ValidatorConfig, ValidationResult
 * @packageDocumentation
 */

import type { ValidatorConfig, ValidationResult } from '../../types'

/** 校验规则处理器签名 */
type ValidatorHandler = (value: unknown, config: ValidatorConfig) => string | null

/** 内置校验处理器注册表 */
const validatorHandlers = new Map<string, ValidatorHandler>()

/**
 * 注册一个校验处理器。
 *
 * @param rule - 规则名（对应 ValidatorConfig.rule）
 * @param handler - 处理器：返回 null 表示通过，返回 string 表示错误消息
 */
export function registerValidator(rule: string, handler: ValidatorHandler): void {
  validatorHandlers.set(rule, handler)
}

/**
 * 顺序执行校验规则列表。
 *
 * @param validators - 校验规则配置列表
 * @param value - 待校验的值
 * @returns 校验结果
 */
export function executeValidators(validators: ValidatorConfig[], value: unknown): ValidationResult {
  for (const v of validators) {
    const handler = validatorHandlers.get(v.rule)
    if (!handler) continue

    const errorMsg = handler(value, v)
    if (errorMsg !== null) {
      return {
        valid: false,
        errors: [
          {
            columnId: '',
            rowIndex: -1,
            rule: v.rule,
            message: v.message ?? errorMsg,
          },
        ],
      }
    }
  }

  return { valid: true, errors: [] }
}
