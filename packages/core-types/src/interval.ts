/** K 线周期类型 —  branded string，格式如 `'1m'`, `'5m'`, `'1h'`, `'1d'` */
export type Interval = string & { __brand: 'Interval' }

/**
 * 创建 Interval 值。
 *
 * @param s - 周期字符串，格式：数字 + 单位（`m`=分钟, `h`=小时, `d`=天, `w`=周）
 * @returns 类型安全的 Interval
 * @throws 格式不匹配时抛出错误
 *
 * @example
 * ```ts
 * interval('15m') // => '15m' as Interval
 * interval('1d')  // => '1d' as Interval
 * interval('x')   // throws Error
 * ```
 */
export function interval(s: string): Interval {
  if (!/^\d+[mhdw]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
