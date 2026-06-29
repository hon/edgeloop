/**
 * 校验管道桶导出。
 *
 * @packageDocumentation
 */

// import side-effect: 自动注册 required / positive 等内建校验规则
import './registerBuiltin'

export { executeValidators, registerValidator } from './executeValidators'
