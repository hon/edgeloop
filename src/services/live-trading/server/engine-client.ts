/**
 * TradingEngine gRPC 客户端包装器。
 *
 * 使用 @grpc/grpc-js + @grpc/proto-loader 动态加载 proto 定义，
 * 在 TS 类型安全的外壳下调用 Rust trading-engine 进程的 5 个 RPC 方法。
 *
 * @example
 * ```ts
 * const client = new TradingEngineClient('localhost:50051')
 * const reply = await client.executeOrder({
 *   exchange: 'paper',
 *   symbol: 'BTC-USDT-SWAP',
 *   side: OrderSide.BUY,
 *   orderType: OrderType.MARKET,
 *   quantity: '100',
 *   clientOrderId: uuid(),
 * })
 * ```
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'
import { createGrpcClientInterceptor } from '@hon/edgeloop-telemetry'
import type {
  ExecuteOrderParams,
  OrderReply,
  CancelOrderParams,
  CancelReply,
  GetOrderParams,
  GetPositionsParams,
  PositionsReply,
  GetAccountParams,
  AccountReply,
  GetFillsParams,
  FillsReply,
  GetOrdersHistoryParams,
  OrdersHistoryReply,
} from './types'

/** 兼容 CJS/ESM 的 __dirname */
function getDirname(): string {
  if (typeof __dirname !== 'undefined') return __dirname
  return path.dirname(fileURLToPath(import.meta.url))
}

/** proto 文件路径（相对于本文件） */
const PROTO_PATH = path.resolve(
  getDirname(),
  '../../../trading-engine/core/proto/trading-engine.proto',
)

// ── 纯函数（导出以支持单元测试） ──

/**
 * 将驼峰式 key 映射为 proto 的 snake_case 字段名。
 * executeOrder → execute_order, clientOrderId → client_order_id
 */
export function toSnake(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
}

/** 将 proto 返回的 snake_case 对象转为 TS 驼峰式 */
// ponytail: 使用 any 绕过 Record 索引签名约束，proto 响应字段在运行时总是可遍历的
export function fromSnake<T>(obj: Record<string, unknown>): T {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    const camel = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
    result[camel] = value
  }
  return result as T
}

/** proto 加载选项 */
const PROTO_OPTIONS: protoLoader.Options = {
  keepCase: false,
  longs: String,
  enums: Number,
  defaults: true,
  oneofs: true,
}

/** 加载后的 proto 定义，客户端单例共享 */
function loadProto(): grpc.GrpcObject {
  const pkgDef = protoLoader.loadSync(PROTO_PATH, PROTO_OPTIONS)
  return grpc.loadPackageDefinition(pkgDef)
}

/**
 * gRPC 调用超时（毫秒）。
 * 下单类操作默认 10s，查询类操作可放宽到 30s。
 */
const EXECUTE_TIMEOUT = 10_000
const QUERY_TIMEOUT = 30_000

/**
 * gRPC 调用时封装的超时 + 错误转换。
 */
function withTimeout<T>(
  call: (cb: grpc.requestCallback<T>) => grpc.ClientUnaryCall,
  timeout: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const deadline = Date.now() + timeout

    const callObj = call((err, response) => {
      if (settled) return
      settled = true
      if (err) {
        reject(new Error(`gRPC error: ${err.details || err.message} (code=${err.code})`))
      } else {
        resolve(response as T)
      }
    })

    // 超时处理
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        callObj.cancel()
        reject(new Error(`gRPC deadline exceeded (${timeout}ms)`))
      }
    }, timeout)

    // ponytail: 简易 deadline 检查，不依赖 grpc-js 内置 deadline 机制
    // 因为 protoLoader 构造的客户端类型不完整，传 deadline 选项需要额外类型体操
    callObj.on('status', () => clearTimeout(timer))
  })
}

/**
 * TradingEngine gRPC 客户端。
 *
 * 封装了与 Rust trading-engine 进程的 5 个 RPC 通信，
 * 自动处理：trace context 注入、超时控制、错误转换。
 */
export class TradingEngineClient {
  private client: grpc.Client
  private interceptor = createGrpcClientInterceptor()

  /**
   * @param address - gRPC 服务地址（默认从环境变量读取或 localhost:50051）
   */
  constructor(address?: string) {
    const addr = address || process.env.TRADING_ENGINE_GRPC || 'localhost:50051'
    const proto = loadProto()
    // ponytail: 类型断言绕过 protoLoader 返回的深层嵌套类型
    const ServiceType = (proto as any).trading_engine.TradingEngine
    this.client = new ServiceType(
      addr,
      grpc.credentials.createInsecure(),
    )
  }

  /** 关闭 gRPC 连接 */
  close(): void {
    this.client.close()
  }

  // ── 7 个 RPC 方法 ──

  private get clientAny(): any {
    return this.client
  }

  async executeOrder(params: ExecuteOrderParams): Promise<OrderReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.executeOrder(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      EXECUTE_TIMEOUT,
    )
    return fromSnake<OrderReply>(raw)
  }

  async cancelOrder(params: CancelOrderParams): Promise<CancelReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.cancelOrder(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      EXECUTE_TIMEOUT,
    )
    return fromSnake<CancelReply>(raw)
  }

  async getOrder(params: GetOrderParams): Promise<OrderReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getOrder(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<OrderReply>(raw)
  }

  async getPositions(params: GetPositionsParams): Promise<PositionsReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getPositions(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<PositionsReply>(raw)
  }

  async getAccount(params: GetAccountParams): Promise<AccountReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getAccount(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<AccountReply>(raw)
  }

  async getFills(params: GetFillsParams): Promise<FillsReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getFills(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<FillsReply>(raw)
  }

  async getOrdersHistory(params: GetOrdersHistoryParams): Promise<OrdersHistoryReply> {
    const meta = this.buildMetadata()
    const raw = await withTimeout<any>(
      (cb) => this.clientAny.getOrdersHistory(this.toRequest(params as unknown as Record<string, unknown>), meta, cb),
      QUERY_TIMEOUT,
    )
    return fromSnake<OrdersHistoryReply>(raw)
  }

  // ── 辅助方法 ──

  /** 构建 gRPC metadata，注入 trace context */
  private buildMetadata(): grpc.Metadata {
    const meta = new grpc.Metadata()
    const traceHeaders = this.interceptor.injectMetadata()
    for (const [key, value] of Object.entries(traceHeaders)) {
      meta.add(key, value)
    }
    return meta
  }

  /** 将 TS 驼峰参数转为 proto snake_case 字段 */
  private toRequest(params: Record<string, unknown>): Record<string, unknown> {
    const req: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        req[toSnake(key)] = value
      }
    }
    return req
  }
}
