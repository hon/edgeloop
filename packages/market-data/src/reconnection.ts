/**
 * 流式重连配置。
 *
 * 定义 DataSourcePlugin 的 subscribe() 在连接断开时的自动重连策略。
 * 当前为蓝图阶段，仅定义类型和默认值。
 * 等 WebSocket subscribe 实现后，插件可直接引用此配置接入 RxJS retryWhen。
 */
export interface ReconnectionConfig {
  /** 最大重连次数，默认 3 */
  maxRetries: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay: number
  /** 是否启用指数退避，默认 true */
  exponentialBackoff: boolean
  /**
   * 自定义判断：给定错误是否应触发重连。
   * 默认规则：网络错误 + WebSocket 非正常关闭（暂未实现）。
   */
  shouldReconnect?: (error: unknown) => boolean
}

/** 默认重连配置 */
export const DEFAULT_RECONNECTION_CONFIG: ReconnectionConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  exponentialBackoff: true,
}
