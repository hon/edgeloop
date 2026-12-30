import type { MatchedSymbol, ScanRequest, ScanResponse } from './types'
import type { OneShotRequest, OneShotResult, SignalAssessment } from '@hon/edgeloop-types'

const RUNNER_URL = process.env.RUNNER_URL || 'http://localhost:3001'

/**
 * 执行扫描——委托给 Strategy Runner 的 one-shot API。
 *
 * @param _store - 保留参数兼容性，不再使用（Runner 自行查询 DataStore）
 * @param request - 扫描请求
 * @returns 扫描结果
 */
export async function performScan(
  _store: unknown,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'> & { nameMap?: Map<string, string> },
): Promise<ScanResponse> {
  const { nameMap } = request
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

  const result = (await res.json()) as OneShotResult
  return {
    matched: result.matched.map(m => ({
      symbol: m.symbol,
      name: nameMap?.get(m.symbol) ?? m.symbol,
      interval: request.interval,
      evidence: Object.fromEntries(m.signals.map((s: SignalAssessment) => [s.factorId, s.evidence])),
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
 * SSE 流式扫描——逐标的调用 Runner oneShot，每扫完一个标的立即推送进度。
 *
 * 与 performScan（批量模式）不同，本函数逐标的构建请求并调用 Runner，
 * 使前端能实时看到"已扫描 N/M，匹配 K 个"的进度。
 */
export async function performScanStreamed(
  _store: unknown,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'> & { nameMap?: Map<string, string> },
  emitter: SSEEmitter,
): Promise<number> {
  const total = request.symbols.length
  const matchedList: MatchedSymbol[] = []

  for (let i = 0; i < total; i++) {
    const symbol = request.symbols[i]
    try {
      const result = await performScan(_store, {
        symbols: [symbol],
        interval: request.interval,
        from: request.from,
        to: request.to,
        rules: request.rules,
        nameMap: request.nameMap,
      })
      if (result.matched.length > 0) {
        matchedList.push(result.matched[0])
        emitter.onMatched(result.matched[0])
      }
    } catch (err) {
      // 单个标的扫描失败不中断整体流程，但仍记录告警以保持可观测性
      console.warn(`[scanner] symbol=${symbol} failed:`, err instanceof Error ? err.message : err)
    }
    emitter.onProgress({
      scanned: i + 1,
      total,
      matched: matchedList.length,
      percent: Math.round(((i + 1) / total) * 100),
    })
  }

  return matchedList.length
}
