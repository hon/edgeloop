import type { MatchedSymbol, ScanRequest, ScanResponse } from './types'
import type { OneShotRequest, OneShotResult } from '@hon/edgeloop/strategy-runner'

const RUNNER_URL = process.env.RUNNER_URL || 'http://localhost:3001'

/**
 * 执行扫描——委托给 Strategy Runner 的 one-shot API。
 *
 * @param _store - 保留参数兼容性，不再使用（Runner 自行查询 PgDataStore）
 * @param request - 扫描请求
 * @returns 扫描结果
 */
export async function performScan(
  _store: unknown,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
): Promise<ScanResponse> {
  const oneShotReq: OneShotRequest = {
    ruleIds: request.rules.map(r => r.type),
    symbols: request.symbols,
    interval: request.interval,
    from: request.from,
    to: request.to,
    params: Object.fromEntries(request.rules.map(r => [r.type, r.params])),
  }

  const res = await fetch(`${RUNNER_URL}/api/one-shot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(oneShotReq),
  })

  if (!res.ok) {
    throw new Error(`Runner returned ${res.status}: ${await res.text()}`)
  }

  const result: OneShotResult = await res.json()
  return {
    matched: result.matched.map(m => ({
      symbol: m.symbol,
      name: m.symbol,
      interval: request.interval,
      evidence: Object.fromEntries(m.signals.map(s => [s.ruleId, s.evidence])),
    })),
  }
}

/** SSE 进度数据 */
export interface ScanProgress {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 发射器回调接口 */
export interface SSEEmitter {
  onProgress(progress: ScanProgress): void
  onMatched(symbol: MatchedSymbol): void
}

/**
 * SSE 流式扫描——内部调 Runner oneShot 后逐标的回放进度。
 *
 * Phase 2 过渡方案。Phase 3 Runner 支持流式 one-shot 后可改为直接透传。
 */
export async function performScanStreamed(
  _store: unknown,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
  emitter: SSEEmitter,
): Promise<number> {
  const result = await performScan(_store, request)
  const total = request.symbols.length

  // 逐标的回放进度
  const matchedSet = new Set(result.matched.map(m => m.symbol))
  for (let i = 0; i < total; i++) {
    const symbol = request.symbols[i]
    if (matchedSet.has(symbol)) {
      const m = result.matched.find(x => x.symbol === symbol)!
      emitter.onMatched(m)
    }
    emitter.onProgress({
      scanned: i + 1,
      total,
      matched: result.matched.length,
      percent: Math.round(((i + 1) / total) * 100),
    })
  }

  return result.matched.length
}
