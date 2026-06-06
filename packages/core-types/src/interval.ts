export type Interval = string & { __brand: 'Interval' }

export function interval(s: string): Interval {
  if (!/^\d+[mhdw]$/.test(s)) throw new Error('无效的周期格式')
  return s as Interval
}
