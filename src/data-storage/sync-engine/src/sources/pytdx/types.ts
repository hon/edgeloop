/**
 * pytdx 数据源相关类型定义和错误类型。
 *
 * @see {@link ../../../../../../../openspec/specs/data-storage--sync-engine--pytdx-source/spec.md | pytdx 数据源规范}
 */

/** pytdx 数据获取统一错误基类 */
export class PytdxFetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxFetchError'
  }
}

/** 连接通达信服务器失败 — 可重试 */
export class PytdxConnectionError extends PytdxFetchError {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxConnectionError'
  }
}

/** 子进程超时 — 可重试 */
export class PytdxTimeoutError extends PytdxFetchError {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxTimeoutError'
  }
}

/** 返回数据格式异常 — 不可重试（数据问题，重试不会改变） */
export class PytdxDataError extends PytdxFetchError {
  constructor(message: string) {
    super(message)
    this.name = 'PytdxDataError'
  }
}

/**
 * 子进程非零退出错误。
 *
 * 需视 stderr 内容判断是否可重试——包含"连接"字样的可重试，其他不可重试。
 */
export class PytdxProcessError extends PytdxFetchError {
  /** 子进程退出码 */
  readonly exitCode: number
  /** 子进程 stderr 输出 */
  readonly stderr: string

  /**
   * @param message - 错误描述
   * @param exitCode - 子进程退出码
   * @param stderr - 子进程 stderr 输出
   */
  constructor(message: string, exitCode: number, stderr: string) {
    super(message)
    this.name = 'PytdxProcessError'
    this.exitCode = exitCode
    this.stderr = stderr
  }
}

/** Python 子进程输出的单条 K 线记录 */
export interface PytdxKlineRecord {
  /** 证券代码 */
  code: string
  /** 开盘价 */
  open: number
  /** 最高价 */
  high: number
  /** 最低价 */
  low: number
  /** 收盘价 */
  close: number
  /** 成交量（手） */
  vol: number
  /** 成交额（元） */
  amount: number
  /** 日期时间 */
  datetime: string
}
