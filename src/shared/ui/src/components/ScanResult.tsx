import type { FC } from 'react'
import type { MatchedSymbol } from '../types'
import { Card, CardContent } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { cn } from '../lib/utils'

const LABELS = {
  error: (msg: string) => `❌ ${msg}`,
  retry: '🔄 重试',
  connecting: '正在连接扫描服务...',
  progress: (scanned: number, total: number, matched: number) =>
    `已扫描 ${scanned}/${total}，匹配 ${matched} 个`,
  retrying: (n: number, max: number) => `⏳ 重试中 (${n}/${max})...`,
  resultTitle: (n: number) => `扫描结果（${n} 个匹配）`,
  empty: '扫描完成，没有匹配标的',
} as const

interface Props {
  matched: MatchedSymbol[]
  scanning: boolean
  error: string | null
  total?: number
  scanned?: number
  matchedCount?: number
  onRetry?: () => void
  autoRetrying?: boolean
  retryAttempt?: number
  maxRetries?: number
  needsManualRetry?: boolean
  scanCompleted?: boolean
  /** 当前页码（从 1 开始） */
  page?: number
  /** 每页显示条数 */
  pageSize?: number
  /** 页码变化回调 */
  onPageChange?: (page: number) => void
}

/**
 * 扫描结果展示面板，涵盖进度、匹配列表、错误与重试。
 *
 * @param matched - 匹配的标的列表
 * @param scanning - 是否正在扫描
 * @param error - 错误信息
 * @param total - 总扫描数
 * @param scanned - 已扫描数
 * @param matchedCount - 匹配数
 * @param onRetry - 重试回调
 * @param autoRetrying - 是否正在自动重试
 * @param retryAttempt - 当前重试次数
 * @param maxRetries - 最大重试次数
 * @param needsManualRetry - 是否需要手动重试
 * @param scanCompleted - 扫描是否已完成（区别于"从未扫描"）
 * @param page - 当前页码，开启分页
 * @param pageSize - 每页条数，默认 10
 * @param onPageChange - 翻页回调
 */
const ScanResult: FC<Props> = ({
  matched,
  scanning,
  error,
  total = 0,
  scanned = 0,
  matchedCount = 0,
  onRetry,
  autoRetrying,
  retryAttempt = 0,
  maxRetries = 0,
  needsManualRetry,
  scanCompleted = false,
  page = 1,
  pageSize = 10,
  onPageChange,
}) => {
  if (error) {
    return (
      <div>
        <Card className="border-destructive bg-destructive/10">
          <CardContent className="py-3">{LABELS.error(error)}</CardContent>
        </Card>
        {needsManualRetry && onRetry && (
          <Button variant="outline" className="mt-3" onClick={onRetry}>
            {LABELS.retry}
          </Button>
        )}
      </div>
    )
  }

  if (scanning) {
    if (total === 0 && !autoRetrying) {
      return (
        <div className="flex animate-pulse flex-col items-center gap-2.5 py-6">
          <span className="text-sm text-muted-foreground">{LABELS.connecting}</span>
        </div>
      )
    }
    const percent = total > 0 ? Math.round((scanned / total) * 100) : 0
    return (
      <div className="flex flex-col items-center gap-2.5 py-6" role="progressbar" aria-label="扫描进度" aria-valuenow={scanned} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
          <div className="h-full rounded-full bg-gradient-to-r from-[var(--brand-500)] to-[#6366f1] transition-all duration-300" style={{ width: `${percent}%` }} />
        </div>
        <span className="animate-pulse text-sm text-muted-foreground">
          {autoRetrying
            ? LABELS.retrying(retryAttempt, maxRetries)
            : LABELS.progress(scanned, total, matchedCount)
          }
        </span>
      </div>
    )
  }

  // 有匹配时始终渲染结果
  if (matched.length > 0) {
    const totalPages = Math.ceil(matched.length / pageSize)
    const startIdx = (page - 1) * pageSize
    const pageItems = matched.slice(startIdx, startIdx + pageSize)

    const renderPagination = () => {
      if (totalPages <= 1) return null
      const pages: number[] = []
      for (let i = 1; i <= totalPages; i++) pages.push(i)

      return (
        <div className="mt-4 flex flex-wrap justify-center gap-1">
          <button
            className="inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-border bg-surface text-sm transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-30"
            disabled={page <= 1}
            onClick={() => onPageChange?.(page - 1)}
          >
            ‹
          </button>
          {pages.map((p) => (
            <button
              key={p}
              className={cn(
                'inline-flex h-8 min-w-8 items-center justify-center rounded-md border text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-30',
                p === page
                  ? 'border-brand bg-brand/20 font-semibold text-brand'
                  : 'border-border bg-surface hover:border-brand hover:text-brand',
              )}
              onClick={() => onPageChange?.(p)}
            >
              {p}
            </button>
          ))}
          <button
            className="inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-border bg-surface text-sm transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-30"
            disabled={page >= totalPages}
            onClick={() => onPageChange?.(page + 1)}
          >
            ›
          </button>
        </div>
      )
    }

    return (
      <div>
        <label className="mb-2 mt-4 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {LABELS.resultTitle(matched.length)}
        </label>
        <div className="flex flex-col gap-1.5">
          {pageItems.map((item) => (
            <Card key={item.symbol} className="py-2">
              <CardContent className="flex items-center justify-between py-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{item.symbol}</span>
                  <span className="text-xs text-muted-foreground">{item.name}</span>
                </div>
                <div className="flex gap-1">
                  {Object.entries(item.evidence).map(([key, val]) => (
                    <Badge key={key} variant="secondary">{val}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {renderPagination()}
      </div>
    )
  }

  // 扫描完成无线索（scanCompleted 区分"从未扫描"和"扫描完成"）
  if (scanCompleted) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        {LABELS.empty}
      </div>
    )
  }

  return null
}

export default ScanResult
