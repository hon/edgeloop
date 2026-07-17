/**
 * 总结字段类型注册表（后端）。
 *
 * 7 种内置类型：text / number / select / score / tags / date / multi-select。
 * 扩展性：新增第 8 种 = `fieldTypeRegistry.set('new-type', def)`，不动主流程。
 *
 * @example
 * ```ts
 * import { validateAnswer } from './field-type-registry'
 * const r = validateAnswer(field, value) // { ok: true } | { ok: false, error }
 * ```
 */
/** 支持的字段类型 */
export type FieldType =
  | 'text' | 'number' | 'select' | 'score'
  | 'tags' | 'date' | 'multi-select'

/** 单字段定义（来自模板 `fields` JSONB 的一项） */
export interface FieldDef {
  id: string
  type: FieldType
  label: string
  required?: boolean
  options?: Array<{ label: string; value: unknown }>
}

/** 类型校验定义 */
export interface FieldTypeDef {
  type: FieldType
  validate(value: unknown, options?: Array<{ label: string; value: unknown }>):
    { ok: true } | { ok: false; error: string }
  defaultValue(): unknown
}

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0

const fieldTypeRegistry = new Map<FieldType, FieldTypeDef>()

fieldTypeRegistry.set('text', {
  type: 'text',
  validate: (v) => (isNonEmptyString(v) ? { ok: true }
    : { ok: false, error: 'text 类型需为非空字符串' }),
  defaultValue: () => '',
})

fieldTypeRegistry.set('number', {
  type: 'number',
  validate: (v) => (typeof v === 'number' && !Number.isNaN(v) ? { ok: true }
    : { ok: false, error: 'number 类型需为数字' }),
  defaultValue: () => 0,
})

fieldTypeRegistry.set('select', {
  type: 'select',
  validate: (v, opts) => {
    if (!isNonEmptyString(v)) return { ok: false, error: 'select 类型需为非空字符串' }
    const allowed = (opts ?? []).map((o) => String(o.value))
    return allowed.includes(v)
      ? { ok: true }
      : { ok: false, error: `select 值必须在选项内: ${allowed.join(', ')}` }
  },
  defaultValue: () => '',
})

fieldTypeRegistry.set('score', {
  type: 'score',
  validate: (v) => (typeof v === 'number' && v >= 0 && v <= 100 ? { ok: true }
    : { ok: false, error: 'score 类型需为 0-100 的数字' }),
  defaultValue: () => 0,
})

fieldTypeRegistry.set('tags', {
  type: 'tags',
  validate: (v) => (Array.isArray(v) && v.every(isNonEmptyString) ? { ok: true }
    : { ok: false, error: 'tags 类型需为字符串数组' }),
  defaultValue: () => [],
})

fieldTypeRegistry.set('date', {
  type: 'date',
  validate: (v) => {
    if (!isNonEmptyString(v)) return { ok: false, error: 'date 类型需为非空字符串' }
    return !Number.isNaN(Date.parse(v)) ? { ok: true } : { ok: false, error: 'date 类型需为合法日期' }
  },
  defaultValue: () => '',
})

fieldTypeRegistry.set('multi-select', {
  type: 'multi-select',
  validate: (v, opts) => {
    if (!Array.isArray(v) || !v.every(isNonEmptyString))
      return { ok: false, error: 'multi-select 类型需为字符串数组' }
    const allowed = (opts ?? []).map((o) => String(o.value))
    return v.every((x) => allowed.includes(x))
      ? { ok: true }
      : { ok: false, error: `multi-select 值必须在选项内: ${allowed.join(', ')}` }
  },
  defaultValue: () => [],
})

/**
 * 校验单个字段的作答值。
 *
 * @param field - 字段定义（含 type / required / options）
 * @param value - 用户作答值
 * @returns 校验结果
 */
export function validateAnswer(
  field: FieldDef,
  value: unknown,
): { ok: true } | { ok: false; error: string } {
  const def = fieldTypeRegistry.get(field.type)
  if (!def) return { ok: false, error: `未知字段类型: ${field.type}` }
  if (value === undefined || value === null || value === '') {
    return field.required ? { ok: false, error: `必填字段缺失: ${field.id}` } : { ok: true }
  }
  return def.validate(value, field.options)
}

/**
 * 注册新的字段类型（扩展性入口：新增第 8 种类型只调此函数，不动主流程）。
 *
 * @param type - 类型标识（如 'new-type'）
 * @param def - 该类型的校验与默认值定义
 */
export function registerFieldType(type: FieldType, def: FieldTypeDef): void {
  fieldTypeRegistry.set(type, def)
}

/**
 * 取某类型的默认值（供前端初始化表单 / 缺省作答使用）。
 *
 * @param type - 字段类型标识
 * @returns 该类型的默认值；未知类型返回 null
 */
export function defaultValueFor(type: FieldType): unknown {
  return fieldTypeRegistry.get(type)?.defaultValue() ?? null
}
