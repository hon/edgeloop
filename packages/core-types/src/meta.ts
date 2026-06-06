/** 市场数据事件的元信息，记录数据来源、归属和时效 */
export interface EventMeta {
  /** 数据源标识，如 `'okx'`, `'tickflow'`, `'alpaca'` */
  source: string
  /** 交易对字符串（完整格式 `EXCHANGE:BASE/QUOTE`） */
  symbol: string
  /** 事件发生时间（Unix 毫秒时间戳） */
  timestamp: number
  /** 本地接收时间（Unix 毫秒时间戳） */
  receivedAt: number
}
