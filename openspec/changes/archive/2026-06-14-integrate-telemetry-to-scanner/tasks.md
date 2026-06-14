# Scanner Telemetry 集成 — 实施任务

## 1. 添加 telemetry 依赖

为 Scanner 服务添加 `@hon/trading-agents/telemetry` 运行时依赖。

**文件：** `src/strategy-signal/scanner/package.json`

在现有 `dependencies` 块中添加一行：
```json
    "@hon/trading-agents/telemetry": "workspace:*",
```

**验证：** `pnpm install` 后，`ls node_modules/@hon/trading-agents/telemetry` 存在。

## 2. 集成 telemetry 初始化代码

在 Scanner 启动入口中添加 telemetry 初始化 + Fastify 钩子注册。

**文件：** `src/strategy-signal/scanner/server/index.ts`

在文件头部 imports 区域添加：
```typescript
import { initialize, setupTelemetry } from '@hon/trading-agents/telemetry'
```

在 `main()` 函数开头，创建 Fastify 实例之前添加：
```typescript
async function main() {
  // 初始化 OpenTelemetry（幂等，多次调用安全）
  initialize({
    serviceName: 'scanner',
    systemMetrics: process.env.TELEMETRY_SYSTEM_METRICS === 'true',
  })

  const app = Fastify({ logger: true })

  // 注册遥测钩子（自动 Span、x-trace-id、/metrics 端点）
  setupTelemetry(app)
```

**验证：**
```bash
pnpm --filter @hon/trading-agents/scanner build
pnpm --filter @hon/trading-agents/scanner typecheck
```

## 3. 验证端到端

确认 telemetry 集成后 Scanner 正常运行。

```bash
# 安装新依赖
pnpm install

# 构建
pnpm --filter @hon/trading-agents/scanner build

# 类型检查
pnpm --filter @hon/trading-agents/scanner typecheck

# 测试
pnpm --filter @hon/trading-agents/scanner test
```

手动验证（可选，需启动服务）：
- `curl http://localhost:3000/health` 应返回 `x-trace-id` 响应头
- `curl http://localhost:3000/metrics` 应返回 Prometheus 格式指标

## 4. 自检清单

- [ ] Spec 覆盖率：`specs/scanner-observability/spec.md` 中两项 Requirement 均对应代码实现
- [ ] 无占位符：`grep -rn "TODO\|FIXME\|placeholder" src/strategy-signal/scanner/server/`
- [ ] 类型一致性：`pnpm --filter @hon/trading-agents/scanner typecheck` 通过
- [ ] 构建通过：`pnpm build` 全量构建通过
- [ ] 全量测试：`pnpm test` 全部通过（已知 pre-existing scanner tsconfig 无输入问题不在此范围）
