/** K 线周期类型 — branded string，格式：
 *  - 日线以下（秒/分/时）用小写: `'30s'`, `'5m'`, `'1h'`
 *  - 日线以上（含）（日/周/月）用大写: `'1D'`, `'1W'`, `'1M'` */
export type Interval = string & { __brand: 'Interval' }

/**
 * 创建 Interval 值。
 *
 * @param s - 周期字符串，格式：数字 + 单位
 *   `s`=秒, `m`=分钟（小写）, `h`=小时（小写）,
 *   `D`=天（大写）, `W`=周（大写）, `M`=月（大写）
 * @returns 类型安全的 Interval
 * @throws 格式不匹配时抛出错误
 *
 * @example
 * ```ts
 * interval('15m') // => '15m' as Interval
 * interval('1D')  // => '1D' as Interval
 * interval('1W')  // => '1W' as Interval
 * interval('1M')  // => '1M' as Interval
 * interval('x')   // throws Error
 * ```
 */
export function interval(s: string): Interval {
  if (!/^\d+[smhDWM]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
