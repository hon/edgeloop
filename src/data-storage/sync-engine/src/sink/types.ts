/**
 * DbWriter 接口 — 数据库写入端抽象契约
 *
 * 统一 DuckDB 和 PostgreSQL 的写入接口，使 SyncManager
 * 无需感知底层数据库实现差异。
 *
 * @see {@link ../pg-writer.ts | PgWriter} PostgreSQL 实现
 * @see {@link ./db-writer.ts | DuckDBWriter} DuckDB 实现
 * @see {@link ../../../../openspec/specs/global/postgresql-timescaledb-migration.md | 迁移设计}
 */
import type { CryptoKlineRow, AKlineRow, InstrumentsRow } from './schema'

/** A 股复权因子行 */
export interface AdjustFactorRow {
  /** 证券代码 */
  instrumentId: string
  /** 数据来源（TICKFLOW / PYTDX） */
  dataSource: string
  /** 除权日期 */
  date: string
  /** 复权因子 */
  adjFactor: number
}

/** 股票基本信息行 */
export interface StockInfoRow {
  /** 证券代码 */
  instrumentId: string
  /** 数据来源 */
  dataSource: string
  /** 股票名称 */
  stockName: string | null
  /** 上市日期 */
  listDate: string | null
  /** 退市日期 */
  delistDate: string | null
  /** 市场 */
  market: string | null
  /** 行业 */
  industry: string | null
  /** 上市状态 */
  status: string | null
}

/** 财务数据行 */
export interface PytdxFinancialRow {
  /** 证券代码 */
  instrumentId: string
  /** 数据来源（固定 PYTDX） */
  dataSource: string
  /** 报告日期 */
  reportDate: string
  /** 每股收益 */
  eps: number | null
  /** ROE */
  roe: number | null
  /** 利润同比 */
  profitYoy: number | null
  /** 毛利率 */
  grossMargin: number | null
  /** 负债率 */
  debtRatio: number | null
}

/** 除权除息行 */
export interface PytdxXdxrRow {
  /** 证券代码 */
  instrumentId: string
  /** 数据来源（固定 PYTDX） */
  dataSource: string
  /** 除权日期 */
  exDate: string
  /** 类别 */
  category: string | null
  /** 分红前价格 */
  fenghongBefore: number | null
  /** 分红后价格 */
  fenghongAfter: number | null
}

/** 行业分类行 */
export interface PytdxCategoryRow {
  /** 证券代码 */
  instrumentId: string
  /** 数据来源（固定 PYTDX） */
  dataSource: string
  /** 行业名称 */
  categoryName: string
  /** 行业类型 */
  categoryType: string
}

/**
 * 数据库写入器接口。
 *
 * 定义 8 张表的写入方法、初始化方法和关闭方法。
 * 所有方法均为异步，调用者无需关心底层是 DuckDB 还是 PostgreSQL。
 */
export interface DbWriter {
  /**
   * 初始化表结构。
   *
   * 首次调用时创建所有表和索引（幂等）。
   * PgWriter 同时执行连接就绪检查。
   */
  initialize(): Promise<void>

  /** 批量插入 crypto K 线数据 */
  insertCrypto(rows: CryptoKlineRow[]): Promise<void>

  /** 批量插入 A 股 K 线数据 */
  insertAStock(rows: AKlineRow[]): Promise<void>

  /** 批量插入复权因子 */
  insertAdjustFactor(rows: AdjustFactorRow[]): Promise<void>

  /** 批量插入股票基本信息 */
  insertStockInfo(rows: StockInfoRow[]): Promise<void>

  /** 批量插入财务数据 */
  insertPytdxFinancial(rows: PytdxFinancialRow[]): Promise<void>

  /** 批量插入除权除息数据 */
  insertPytdxXdxr(rows: PytdxXdxrRow[]): Promise<void>

  /** 批量插入行业分类数据 */
  insertPytdxCategory(rows: PytdxCategoryRow[]): Promise<void>

  /** 批量插入标的元数据 */
  insertInstruments(rows: InstrumentsRow[]): Promise<void>

  /**
   * 查询指定标的指定周期在 DB 中的最大时间戳。
   *
   * @param exchange - 交易所名称（crypto）或数据源名称（A 股）
   * @param symbol - 交易对或证券代码
   * @param interval - K 线周期
   * @returns 最大 timestamp_start 值（Unix ms），无数据时返回 null
   */
  getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null>

  /**
   * 关闭数据库连接。
   *
   * 关闭后不可再调用写入方法。
   */
  close(): Promise<void>
}

/**
 * 数据库后端类型。
 *
 * - `duckdb`：使用本地 DuckDB 文件存储
 * - `postgresql`：使用 PostgreSQL + TimescaleDB
 */
export type DbWriterKind = 'duckdb' | 'postgresql'
