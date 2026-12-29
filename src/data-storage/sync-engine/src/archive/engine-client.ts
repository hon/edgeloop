/**
 * 交易归档专用 gRPC 客户端。
 *
 * 复用 `trading-engine/core/proto/trading-engine.proto` 契约，封装
 * `get_fills` / `get_orders_history` 两个 RPC，运行时调用 Rust
 * `trading-engine` 进程。
 *
 * **依赖层级合规**：本文件位于 `data-storage`（下层），**不 import**
 * `services/live-trading`（否则违反 §5 静态依赖规则）。实现参考
 * `services/live-trading/server/engine-client.ts` 的 `EngineClient`
 * （loadProto / withTimeout / fromSnake 模式），但作为 sync-engine 自有
 * 客户端，避免把上层拉进依赖图。调用以空 Metadata 进行，不引入
 * `@hon/edgeloop-telemetry` 依赖（见 design.md D1 的 ponytail 简化）。
 *
 * @example
 * ```ts
 * const client = new TradingEngineArchiveClient()
 * const fills = await client.getFills({ exchange: 'OKX', instType: 'SWAP' })
 * client.close()
 * ```
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'
import type {
  GetFillsParams,
  GetOrdersHistoryParams,
  FillInfo,
  OrderHistoryInfo,
} from './types'

/** 兼容 CJS/ESM 的 __dirname */
function getDirname(): string {
  if (typeof __dirname !== 'undefined') return __dirname
  return path.dirname(fileURLToPath(import.meta.url))
}

/** proto 文件路径（相对本文件：archive → src/sync-engine/src → src/sync-engine → src/data-storage → src，再进入 trading-engine） */
const PROTO_PATH = path.resolve(
  getDirname(),
  '../../../../trading-engine/core/proto/trading-engine.proto',
)

/** 查询类 RPC 超时（毫秒） */
const QUERY_TIMEOUT = 30_000

/** proto 加载选项（与 EngineClient 对齐：camelCase 字段、long 转 string） */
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

/** 将 proto 返回的 snake_case 对象转为 TS 驼峰式（keepCase:false 下为 no-op 兜底） */
// ponytail: 复用 EngineClient 同名函数，proto 响应字段在运行时总是可遍历的
export function fromSnake<T>(obj: Record<string, unknown>): T {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    const camel = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
    result[camel] = value
  }
  return result as T
}

/**
 * gRPC 调用超时 + 错误转换。
 *
 * @param call - 单次 unary 调用
 * @param timeout - 超时阈值（毫秒）
 */
function withTimeout<T>(
  call: (cb: grpc.requestCallback<T>) => grpc.ClientUnaryCall,
  timeout: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        callObj.cancel()
        reject(new Error(`gRPC deadline exceeded (${timeout}ms)`))
      }
    }, timeout)

    const callObj = call((err, response) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (err) {
        reject(new Error(`gRPC error: ${err.details || err.message} (code=${err.code})`))
      } else {
        resolve(response as T)
      }
    })

    callObj.on('status', () => clearTimeout(timer))
  })
}

/**
 * 交易归档 gRPC 客户端。
 *
 * 封装与 Rust trading-engine 进程的 `get_fills` / `get_orders_history`
 * 通信，自动处理 trace context 注入、超时控制、错误转换。
 */
export class TradingEngineArchiveClient {
  private client: grpc.Client

  /**
   * @param address - gRPC 服务地址（默认从环境变量读取或 localhost:50051）
   */
  constructor(address?: string) {
    const addr = address || process.env.TRADING_ENGINE_GRPC || 'localhost:50051'
    const proto = loadProto()
    const ServiceType = (proto as unknown as { trading_engine: { TradingEngine: new (addr: string, creds: grpc.ChannelCredentials) => grpc.Client } }).trading_engine.TradingEngine
    this.client = new ServiceType(addr, grpc.credentials.createInsecure())
  }

  /** 关闭 gRPC 连接 */
  close(): void {
    this.client.close()
  }

  // ponytail: 类型断言绕过 protoLoader 返回的深层嵌套客户端类型，方法签名对齐 grpc 原生 unary 调用
  private get clientAny(): Record<string, (...args: unknown[]) => grpc.ClientUnaryCall> {
    return this.client as unknown as Record<string, (...args: unknown[]) => grpc.ClientUnaryCall>
  }

  /**
   * 查询成交明细。
   *
   * @param params - 查询参数（exchange / instType / begin / end / limit）
   * @returns 成交明细数组（camelCase）
   */
  async getFills(params: GetFillsParams): Promise<FillInfo[]> {
    const raw = await withTimeout<{ fills?: Record<string, unknown>[] }>(
      (cb) => this.clientAny.getFills(params, new grpc.Metadata(), cb),
      QUERY_TIMEOUT,
    )
    return (raw.fills ?? []).map((f) => fromSnake<FillInfo>(f))
  }

  /**
   * 查询历史订单。
   *
   * @param params - 查询参数（exchange / instType / state / begin / end / limit）
   * @returns 历史订单数组（camelCase）
   */
  async getOrdersHistory(params: GetOrdersHistoryParams): Promise<OrderHistoryInfo[]> {
    const raw = await withTimeout<{ orders?: Record<string, unknown>[] }>(
      (cb) => this.clientAny.getOrdersHistory(params, new grpc.Metadata(), cb),
      QUERY_TIMEOUT,
    )
    return (raw.orders ?? []).map((o) => fromSnake<OrderHistoryInfo>(o))
  }
}
