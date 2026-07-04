/**
 * 内建列类型自动注册。
 *
 * 此文件被 import 时自动执行，将 9 种内建列类型注册到
 * 全局 ColumnTypeRegistry。
 *
 * Phase 1 内建: text / number / price / date / select / checkbox / rating / tag / link
 * 后续版本按需扩展 (percent、datetime、multi-select、emotion、symbol、direction、markdown、screenshot、formula)。
 */

import React from 'react'
import { registerColumnType } from './ColumnTypeRegistry'
import type { CellEditor, CellFilterMatcher, CellFormatter, CellRenderer, CellSorter } from '../types'

// ═══════════════════════════════════════════════════════════════════
// 通用辅助
// ═══════════════════════════════════════════════════════════════════

/** 文本编辑器 — `<input type="text">` */
const textEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'text',
    value: String(value ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
    onBlur,
    autoFocus,
  })

/** 数字编辑器 — `<input type="number">` */
const INPUT_CLS = 'h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'
const numberEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'number',
    className: INPUT_CLS,
    defaultValue: value ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(parseFloat(e.target.value as string)),
    onBlur,
    autoFocus,
  })

/** 价格编辑器 — `<input type="number" step="0.01">` */
const priceEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'number',
    step: '0.01',
    className: INPUT_CLS,
    defaultValue: value ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(parseFloat(e.target.value as string)),
    onBlur,
    autoFocus,
  })

/** 日期编辑器 — `<input type="date">` */
const dateEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'date',
    value: String(value ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
    onBlur,
    autoFocus,
  })

/** 单选编辑器 — `<select>` */
const selectEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement(
    'select',
    {
      value: String(value ?? ''),
      onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value),
      onBlur,
      autoFocus,
    },
    React.createElement('option', { value: '' }, '--'),
  )

/** 复选框编辑器 — `<input type="checkbox">` */
const checkboxEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'checkbox',
    checked: Boolean(value),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.checked),
    onBlur,
    autoFocus,
  })

/** 评分编辑器 — 5 个可点击星号 */
const ratingEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement(
    'span',
    { style: { cursor: 'pointer', fontSize: '1.2em' } },
    [1, 2, 3, 4, 5].map((star) =>
      React.createElement(
        'span',
        {
          key: star,
          onClick: () => { onChange(star); onBlur() },
          style: { color: star <= Number(value) ? '#f59e0b' : '#d1d5db' },
        },
        '★',
      ),
    ),
  )

/** 标签编辑器 — `<input type="text">` */
const tagEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'text',
    value: String(value ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
    onBlur,
    autoFocus,
  })

/** 链接编辑器 — `<input type="url">` */
const linkEditor: CellEditor = ({ value, onChange, onBlur, autoFocus }) =>
  React.createElement('input', {
    type: 'url',
    value: String(value ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
    onBlur,
    autoFocus,
  })

/** 文本排序比较器 */
const textSorter: CellSorter = (a, b) => String(a).localeCompare(String(b))

/** 数字排序比较器 */
const numberSorter: CellSorter = (a, b) => (a as number) - (b as number)

/** 布尔排序比较器 */
const booleanSorter: CellSorter = (a, b) => Number(a) - Number(b)

// ═══════════════════════════════════════════════════════════════════
// 9 种内建类型注册
// ═══════════════════════════════════════════════════════════════════

// 1. text — 纯文本
registerColumnType({
  type: 'text',
  renderer: ((value) => String(value ?? '')) as CellRenderer,
  editor: textEditor,
  formatter: ((value) => String(value ?? '')) as CellFormatter,
  sorter: textSorter,
})

// 2. number — 数字
registerColumnType({
  type: 'number',
  renderer: ((value) => String(value ?? '')) as CellRenderer,
  editor: numberEditor,
  formatter: ((value, opts) => {
    const n = Number(value)
    if (Number.isNaN(n)) return String(value ?? '')
    const locales = (opts?.locales as string) ?? 'zh-CN'
    return n.toLocaleString(locales)
  }) as CellFormatter,
  sorter: numberSorter,
})

// 3. price — 价格（含正负色标注）
registerColumnType({
  type: 'price',
  renderer: ((value) => {
    const n = Number(value)
    const cls = n >= 0 ? 'grid-cell-price-positive' : 'grid-cell-price-negative'
    return React.createElement('span', { className: cls }, formatPriceValue(n, 2))
  }) as CellRenderer,
  editor: priceEditor,
  formatter: ((value, opts) => formatPriceValue(Number(value), (opts?.decimals as number) ?? 2)) as CellFormatter,
  defaultValidators: [
    { rule: 'required', message: '价格不能为空' },
    { rule: 'positive', message: '价格必须大于 0' },
  ],
  sorter: numberSorter,
})

// 4. date — 日期
registerColumnType({
  type: 'date',
  renderer: ((value) => formatDateValue(value)) as CellRenderer,
  editor: dateEditor,
  formatter: ((value) => formatDateValue(value)) as CellFormatter,
  sorter: numberSorter as CellSorter,
})

// 5. select — 单选
registerColumnType({
  type: 'select',
  renderer: ((value) => String(value ?? '')) as CellRenderer,
  editor: selectEditor,
  formatter: ((value) => String(value ?? '')) as CellFormatter,
  sorter: textSorter,
})

// 6. checkbox — 复选框
registerColumnType({
  type: 'checkbox',
  renderer: ((value) => (value ? '☑' : '☐')) as CellRenderer,
  editor: checkboxEditor,
  formatter: ((value) => (value ? '是' : '否')) as CellFormatter,
  sorter: booleanSorter,
})

// 7. rating — 评分 (★)
registerColumnType({
  type: 'rating',
  renderer: ((value) => {
    const n = Math.max(0, Math.min(5, Number(value) || 0))
    return '★'.repeat(n)
  }) as CellRenderer,
  editor: ratingEditor,
  formatter: ((value) => {
    const n = Math.max(0, Math.min(5, Number(value) || 0))
    return '★'.repeat(n)
  }) as CellFormatter,
  sorter: numberSorter,
})

// 8. tag — 标签
registerColumnType({
  type: 'tag',
  renderer: ((value) => String(value ?? '')) as CellRenderer,
  editor: tagEditor,
  formatter: ((value) => String(value ?? '')) as CellFormatter,
  sorter: textSorter,
})

// 9. link — 超链接
const linkRenderer: CellRenderer = (value) =>
  React.createElement(
    'a',
    {
      href: String(value ?? '#'),
      target: '_blank',
      rel: 'noopener noreferrer',
    },
    String(value ?? ''),
  )

registerColumnType({
  type: 'link',
  renderer: linkRenderer,
  editor: linkEditor,
  formatter: ((value) => String(value ?? '')) as CellFormatter,
  sorter: textSorter,
})

// ═══════════════════════════════════════════════════════════════════
// 内建格式化辅助
// ═══════════════════════════════════════════════════════════════════

/**
 * 格式化价格值。
 *
 * @param value - 原始价格
 * @param decimals - 小数位数，默认 2
 * @returns 格式化后的价格字符串
 *
 * @internal
 */
function formatPriceValue(value: number, decimals: number): string {
  const n = Number(value)
  if (Number.isNaN(n)) return String(value ?? '')
  return n.toFixed(decimals)
}

/**
 * 格式化日期值。
 *
 * @param value - 原始日期值（时间戳毫秒或 ISO 字符串）
 * @returns 本地化日期字符串
 *
 * @internal
 */
function formatDateValue(value: unknown): string {
  if (value == null) return ''
  const d = value instanceof Date ? value : new Date(value as string | number)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('zh-CN')
}
