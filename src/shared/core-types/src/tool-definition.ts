/**
 * JSON Schema 简化类型 — 描述工具参数的形状、精度和边界条件。
 *
 * Phase 2 供人阅读工具接口文档；Phase 4 喂给 LLM function calling。
 */
export interface JSONSchema {
  type: 'object'
  properties?: Record<string, {
    /** 参数类型，如 'string'、'number'、'boolean' */
    type: string
    /** 参数用途说明 */
    description?: string
    /** 数值最小值 */
    minimum?: number
    /** 数值最大值 */
    maximum?: number
    /** 枚举允许值 */
    enum?: string[]
  }>
  /** 必填参数列表 */
  required?: string[]
}

/**
 * 工具定义 — 无论调用者是硬编码路由（Phase 2）还是 LLM（Phase 4），
 * 走的都是同一套接口契约。
 *
 * @see {@link https://github.com/your-org/trading-agents/blob/main/openspec/specs/global/architecture-overview.md#63-%E5%B7%A5%E5%85%B7%E5%AE%9A%E4%B9%89%E8%A7%84%E8%8C%83phase-2-%E8%B5%B7%E7%94%9F%E6%95%88}
 */
export interface ToolDefinition {
  /** 工具名，如 'scan_market'、'execute_order' */
  name: string
  /** 自然语言描述。Phase 2 供人阅读，Phase 4 喂给 LLM */
  description: string
  /** 参数 JSON Schema，标注精度、步长等边界条件 */
  schema: JSONSchema
  /** 最小权限角色 */
  requiredRole: 'user' | 'analyst' | 'trader' | 'admin'
  /** 是否需要人工确认 */
  requiresConfirmation: boolean
}
