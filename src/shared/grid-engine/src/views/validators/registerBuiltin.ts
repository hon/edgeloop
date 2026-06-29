/**
 * 自动注册内置校验处理器。
 *
 * import side-effect: 导入时注册 required / positive 等内建校验规则。
 *
 * @packageDocumentation
 */

import { registerValidator } from './executeValidators'

/** required — 非空校验 */
registerValidator('required', (value) => {
  if (value === null || value === undefined || value === '') {
    return '不能为空'
  }
  return null
})

/** positive — 必须大于 0 */
registerValidator('positive', (value) => {
  const n = Number(value)
  if (Number.isNaN(n) || n <= 0) {
    return '必须大于 0'
  }
  return null
})
