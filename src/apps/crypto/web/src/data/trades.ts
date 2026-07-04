import type { TradeRecord } from './types'

/** Mock 交易记录 — 模拟 2026 年 6 月的一批交易 */
export const mockTradeData: TradeRecord[] = [
  { time: '09:32:15', date: '2026-06-09', symbol: '600519', name: '贵州茅台', side: 'long',  price: 1688.50, qty: 100, amount: 168850.00, fee: 253.28,  pnl: 0,     status: 'open' },
  { time: '09:45:08', date: '2026-06-09', exitTime: '10:15:00', exitDate: '2026-06-09', symbol: '300750', name: '宁德时代', side: 'short', price: 218.30,  qty: 500, amount: 109150.00, fee: 163.73,  pnl: 4250,  status: 'closed' },
  { time: '09:51:42', date: '2026-06-09', symbol: '002594', name: '比亚迪',   side: 'long',  price: 267.80,  qty: 300, amount: 80340.00,  fee: 120.51,  pnl: 0,     status: 'open' },
  { time: '10:03:21', date: '2026-06-09', exitTime: '10:45:00', exitDate: '2026-06-09', symbol: '688981', name: '中芯国际', side: 'short', price: 48.65,   qty: 2000, amount: 97300.00,  fee: 146.00,  pnl: -1860, status: 'closed' },
  { time: '10:15:33', date: '2026-06-09', exitTime: '14:30:00', exitDate: '2026-06-09', symbol: '601012', name: '隆基绿能', side: 'long',  price: 27.45,   qty: 1000, amount: 27450.00,  fee: 82.35,   pnl: 0,     status: 'partial' },
  { time: '10:28:07', date: '2026-06-09', exitTime: '11:00:00', exitDate: '2026-06-09', symbol: '600519', name: '贵州茅台', side: 'short', price: 1702.00, qty: 100,  amount: 170200.00, fee: 255.30,  pnl: 1350,  status: 'closed' },
  { time: '10:42:55', date: '2026-06-09', symbol: '603259', name: '药明康德', side: 'long',  price: 68.90,   qty: 800,  amount: 55120.00,  fee: 165.36,  pnl: 0,     status: 'open' },
  { time: '11:02:18', date: '2026-06-09', exitTime: '11:30:00', exitDate: '2026-06-09', symbol: '002594', name: '比亚迪',   side: 'short', price: 271.50,  qty: 300,  amount: 81450.00,  fee: 122.18,  pnl: 1110,  status: 'closed' },
  { time: '13:05:42', date: '2026-06-09', symbol: '688041', name: '海光信息', side: 'long',  price: 89.20,   qty: 600,  amount: 53520.00,  fee: 160.56,  pnl: 0,     status: 'open' },
  { time: '13:18:09', date: '2026-06-09', symbol: '300750', name: '宁德时代', side: 'long',  price: 216.50,  qty: 400,  amount: 86600.00,  fee: 129.90,  pnl: 0,     status: 'open' },
  { time: '13:35:27', date: '2026-06-09', symbol: '688981', name: '中芯国际', side: 'long',  price: 47.80,   qty: 3000, amount: 143400.00, fee: 215.10,  pnl: 0,     status: 'open' },
  { time: '13:52:14', date: '2026-06-09', exitTime: '14:20:00', exitDate: '2026-06-09', symbol: '601012', name: '隆基绿能', side: 'short', price: 28.10,   qty: 500,  amount: 14050.00,  fee: 42.15,   pnl: 325,   status: 'closed' },
  { time: '14:08:33', date: '2026-06-09', exitTime: '14:50:00', exitDate: '2026-06-09', symbol: '603259', name: '药明康德', side: 'short', price: 67.50,   qty: 800,  amount: 54000.00,  fee: 162.00,  pnl: -1120, status: 'closed' },
  { time: '14:22:51', date: '2026-06-09', exitTime: '14:55:00', exitDate: '2026-06-09', symbol: '688041', name: '海光信息', side: 'short', price: 91.80,   qty: 600,  amount: 55080.00,  fee: 165.24,  pnl: 1560,  status: 'closed' },
  { time: '14:45:08', date: '2026-06-09', symbol: '600519', name: '贵州茅台', side: 'long',  price: 1695.00, qty: 50,   amount: 84750.00,  fee: 127.13,  pnl: 0,     status: 'open' },
  { time: '09:15:22', date: '2026-06-08', exitTime: '09:50:00', exitDate: '2026-06-08', symbol: '300750', name: '宁德时代', side: 'long',  price: 212.00,  qty: 300,  amount: 63600.00,  fee: 95.40,   pnl: 1890,  status: 'closed' },
  { time: '10:30:44', date: '2026-06-08', exitTime: '11:30:00', exitDate: '2026-06-08', symbol: '002594', name: '比亚迪',   side: 'long',  price: 265.00,  qty: 200,  amount: 53000.00,  fee: 79.50,   pnl: 1300,  status: 'closed' },
  { time: '11:20:10', date: '2026-06-07', exitTime: '14:10:00', exitDate: '2026-06-07', symbol: '688981', name: '中芯国际', side: 'long',  price: 46.50,   qty: 1500, amount: 69750.00,  fee: 139.50,  pnl: 3225,  status: 'closed' },
  { time: '14:00:30', date: '2026-06-07', exitTime: '14:40:00', exitDate: '2026-06-07', symbol: '601012', name: '隆基绿能', side: 'short', price: 26.80,   qty: 800,  amount: 21440.00,  fee: 32.16,   pnl: -560,  status: 'closed' },
]

/**
 * 获取所有不重复的品种名称列表。
 *
 * @returns 去重后的品种名称数组
 */
export function getUniqueSymbols(): string[] {
  return [...new Set(mockTradeData.map(t => t.name))]
}

/**
 * 按年份和月份筛选交易记录。
 *
 * @param data - 待筛选的交易记录数组
 * @param year - 年份（四位数）
 * @param month - 月份（1-12）
 * @returns 匹配指定月份的交易记录
 */
export function filterByMonth(data: TradeRecord[], year: number, month: number): TradeRecord[] {
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  return data.filter(t => t.date.startsWith(prefix))
}

/**
 * 按品种名称分组并计算每组的交易笔数和占比。
 *
 * @param data - 交易记录数组
 * @returns 按交易笔数降序排列的品种统计列表（label: 品种名, count: 笔数, pct: 百分比）
 */
export function getSymbolDistribution(data: TradeRecord[]): { label: string; count: number; pct: number }[] {
  const groups: Record<string, number> = {}
  data.forEach(t => {
    groups[t.name] = (groups[t.name] ?? 0) + 1
  })
  const total = Object.values(groups).reduce((a, b) => a + b, 0)
  return Object.entries(groups)
    .map(([label, count]) => ({ label, count, pct: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count)
}
