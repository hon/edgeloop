import type { SyncSource, CryptoRawRow } from '../../source/base'
import type { Interval } from '@hon/trading-agents-types'
import { OkxClient } from './client'
import { okxCandlesToRows, intervalToOkxBar } from './mappers'
import type { OkxClientConfig } from './types'

/**
 * OKX 同步数据源适配器。
 *
 * 实现 {@link SyncSource} 接口，直连 OKX HTTP API，不再经过 DataSourcePlugin。
 * 直接将 API 原始数据映射为 {@link CryptoRawRow}，由 SyncManager 写入 DuckDB。
 *
 * @example
 * ```ts
 * const adapter = new OkxAdapter({
 *   apiKey: '...',
 *   secretKey: '...',
 *   passphrase: '...',
 * })
 * await adapter.connect({})
 * const symbols = await adapter.fetchSymbols()
 * const rows = await adapter.fetchKlines('BTC-USDT', '1h', from, to)
 * adapter.disconnect()
 * ```
 */
export class OkxAdapter implements SyncSource {
  readonly exchange = 'OKX'
  readonly kind = 'crypto' as const
  private client: OkxClient

  /**
   * @param config - OKX 客户端配置，含 API 凭证和可选的代理 fetch 函数
   */
  constructor(config: OkxClientConfig) {
    this.client = new OkxClient(config)
  }

  /** 无需额外连接操作（OkxClient 已在构造时初始化） */
  async connect(_config: Record<string, unknown>): Promise<void> {
    // OkxClient 在构造时已完成初始化，无需额外连接
  }

  /**
   * 获取所有可交易的永续合约列表。
   *
   * @returns 合约 ID 列表
   */
  async fetchSymbols(): Promise<string[]> {
    const instruments = await this.client.getInstruments()
    return instruments.map(i => i.instId)
  }

  /**
   * 拉取 K 线数据并直接映射为 CryptoRawRow。
   *
   * @param symbol - 合约 ID（如 'BTC-USDT-SWAP'）
   * @param interval - K 线周期
   * @param from - 起始时间戳（Unix ms）
   * @param to - 结束时间戳（Unix ms）
   * @returns CryptoRawRow 数组
   */
  async fetchKlines(
    symbol: string,
    interval: Interval,
    from: number,
    to: number,
  ): Promise<CryptoRawRow[]> {
    const raw = await this.client.getCandles({
      instId: symbol,
      bar: intervalToOkxBar(interval),
      after: to,
      before: from,
    })
    return okxCandlesToRows(raw, interval)
  }

  /** 关闭 HTTP 客户端连接（包括持久代理隧道） */
  async disconnect(): Promise<void> {
    this.client.close()
  }
}
