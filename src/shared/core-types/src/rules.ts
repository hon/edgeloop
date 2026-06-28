/**
 * 规则参数定义——描述规则可调参数的元数据。
 *
 * 用于前端渲染参数控件（number input / select dropdown）。
 */
export interface ParamDef {
  /** 参数键名，如 'period' */
  key: string
  /** 显示标签，如 'RSI 周期' */
  label: string
  /** UI 控件类型 */
  type: 'number' | 'select' | 'checkbox'
  /** 默认值 */
  default: number | string | boolean
  /** 数值最小值（type='number' 时） */
  min?: number
  /** 数值最大值（type='number' 时） */
  max?: number
  /** 数值步进（type='number' 时） */
  step?: number
  /** select 选项列表（type='select' 时） */
  options?: { value: string; label: string }[]
}
