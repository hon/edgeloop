/**
 * 数据源返回的原始 K 线数据（不含 exchange/symbol/interval 身份字段，
 * 由 SyncManager 在写入时补充）。
 */
export interface RawKlineRow {
  /** K 线起始时间戳（Unix 毫秒） */
  timestampStart: number
  /** 开盘价 */
  open: number
  /** 最高价 */
  high: number
  /** 最低价 */
  low: number
  /** 收盘价 */
  close: number
  /** 成交量 */
  volume: number
}

/** Crypto 扩展字段 */
export interface CryptoRawRow extends RawKlineRow {
  /** quote 成交量 */
  quoteVolume: number
  /** 成交笔数 */
  tradesCount: number
  /** Taker 主动买入量 */
  takerBuyVolume: number
  /** Taker 主动买入额 */
  takerBuyQuote: number
  /** 持仓量 */
  openInterest: number
  /** K 线是否完整（已结束） */
  isComplete: boolean
}

/** A 股扩展字段 */
export interface ARawRow extends RawKlineRow {
  /** 日期（YYYY-MM-DD），A 股 K 线按日期而非时间戳索引 */
  dateClosed: string
  /** 成交额（元） */
  amount: number
  /** 复权标记 */
  adjustFlag: string
  /** 涨跌幅 */
  changeRatio: number | null
  /** 换手率 */
  turnoverRate: number | null
  /** 交易天数 */
  tradeDays: number | null
  /** 数据来源标识（TICKFLOW / PYTDX 等） */
  dataSource: string
}

/** 同步报告 */
export interface SyncReport {
  /** 交易所标识 */
  exchange: string
  /** 同步的标的数量 */
  symbolCount: number
  /** 总插入行数 */
  totalRowsInserted: number
  /** 总耗时（毫秒） */
  totalDurationMs: number
  /** 同步过程中的错误 */
  errors: { symbol: string; interval: string; error: string }[]
}

/** 数据源同步适配器接口 */
export interface SyncSource {
  /** 交易所标识 */
  readonly exchange: string
  /** 数据类型，用于路由到正确的 DuckDB 表 */
  readonly kind: 'crypto' | 'a-stock'

  /**
   * 建立数据源连接。
   * 在 fetchSymbols / fetchKlines 前必须先调用。
   *
   * @param config - 连接配置
   */
  connect(config: Record<string, unknown>): Promise<void>

  /** 获取所有可同步的标的 ID 列表 */
  fetchSymbols(): Promise<string[]>

  /**
   * 拉取指定标的、周期、时间范围的 K 线。
   *
   * @param symbol - 标的 ID（不含交易所前缀）
   * @param interval - K 线周期
   * @param from - 起始时间戳 (Unix ms)
   * @param to - 结束时间戳 (Unix ms)
   * @returns K 线行记录数组（按时间升序）
   */
  fetchKlines(
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<RawKlineRow[]>

  /**
   * 可选：批量拉取多个标的的 K 线数据。
   *
   * 不支持批量查询的 source 不实现此方法。
   * SyncManager 通过 `typeof source.fetchKlinesBatch === 'function'` 进行 feature detection。
   *
   * @param symbols - 标的 ID 列表
   * @param interval - K 线周期
   * @param options - 可选查询参数
   * @returns 每个标的的 K 线行记录数组映射
   */
  fetchKlinesBatch?(
    symbols: string[],
    interval: string,
    options?: { from?: number; to?: number; count?: number; adjust?: string },
  ): Promise<Record<string, RawKlineRow[]>>

  /**
   * 可选：获取标的的中文名称。
   *
   * 用于在同步日志中显示标的名称+代码（如"平安银行(000001)"）。
   * 不支持的数据源不实现此方法。
   *
   * @param symbol - 标的代码
   * @returns 标的名称，无名称时返回 undefined
   */
  getSymbolName?(symbol: string): string | undefined
}

/** 带批量查询能力的 SyncSource 类型 */
export interface SyncSourceWithBatch extends SyncSource {
  fetchKlinesBatch: NonNullable<SyncSource['fetchKlinesBatch']>
}

/**
 * 判断 SyncSource 是否支持批量 K 线查询。
 *
 * @param source - 同步源实例
 * @returns source 是否实现了 fetchKlinesBatch
 */
export function hasFetchKlinesBatch(source: SyncSource): source is SyncSourceWithBatch {
  return typeof source.fetchKlinesBatch === 'function'
}
