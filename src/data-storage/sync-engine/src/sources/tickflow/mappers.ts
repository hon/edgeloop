import type { Interval } from '@hon/trading-agents-types'
import type { ARawRow } from '../../source/base'
import type { CompactKlineData } from './types'

/**
 * 将 TickFlow 紧凑 K 线数据转换为 ARawRow 数组。
 *
 * 列式结构（每个字段是等长数组）转为行式 ARawRow 对象列表，
 * 按数组下标一一对应。
 *
 * @param data - 紧凑格式 K 线数据
 * @param interval - K 线周期
 * @returns ARawRow 数组
 */
export function compactKlineToRows(data: CompactKlineData, interval: string): ARawRow[] {
  const result: ARawRow[] = []
  for (let i = 0; i < data.timestamp.length; i++) {
    result.push({
      timestampStart: data.timestamp[i],
      dateClosed: new Date(data.timestamp[i]).toISOString().slice(0, 10),
      open: data.open[i],
      high: data.high[i],
      low: data.low[i],
      close: data.close[i],
      volume: data.volume[i],
      amount: data.amount?.[i] ?? 0,
      adjustFlag: 'none',
      changeRatio: null,
      turnoverRate: null,
      tradeDays: null,
      dataSource: 'TICKFLOW',
    })
  }
  return result
}
