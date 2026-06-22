# Scanner 迁移到 apps 层 — 实施任务

## 1. Runner 暴露规则元数据端点

**文件：** `src/strategy-signal/strategy-runner/src/server/runner-routes.ts`

添加 `GET /api/rules` 端点，返回已注册的 Rule 元数据列表（id, name, description）。

```typescript
const { getRule } = await import('../rules/registry')
app.get('/api/rules', async () => {
  return [...ruleRegistry.entries()].map(([id, r]) => ({ id: r.id, name: r.name, description: r.description }))
})
```

验证：`curl http://localhost:3001/api/rules` 返回 JSON 数组

## 2. 创建 apps/scanner/ 目录结构

**命令：**
```bash
mkdir -p apps/scanner/server apps/scanner/dist-public apps/scanner/logs
```

复制 scanner 目录内容（使用 `cp` 而非 `git mv` 以保留历史对比）：
```bash
cp -r src/strategy-signal/scanner/* apps/scanner/
```

## 3. 更新 scanner package.json

**文件：** `apps/scanner/package.json`

添加依赖：`"@hon/edgeloop/strategy-runner": "workspace:*"`

更新路径：`dist-public/`、`logs/` 相对路径不变（仍在 scanner 目录内）

## 4. 删除 scanner 内的 rules/ 目录

```bash
rm -rf apps/scanner/server/rules/
```

Scanner 不再持有规则代码。更新 `server/index.ts` 中 `import './rules'` → 删除。

## 5. 重写 scanner-service.ts

**文件：** `apps/scanner/server/scanner-service.ts`

用 Runner `runOneShot()` 替换原有 `performScan()`：

```typescript
import type { OneShotRequest, OneShotResult } from '@hon/edgeloop/strategy-runner'

const RUNNER_URL = process.env.RUNNER_URL || 'http://localhost:3001'

export async function performScan(
  store: PgDataStore, // 保留参数签名兼容性，但不再使用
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
```

## 6. 更新 scanner-metadata-routes.ts

**文件：** `apps/scanner/server/scanner-metadata-routes.ts`

`GET /api/rules` 改为代理 Runner：

```typescript
const res = await fetch(`${RUNNER_URL}/api/rules`)
const rules = await res.json()
return rules
```

## 7. 更新 scanner/index.ts

删除 `import './rules'`，移除对本地 `ruleRegistry` 的依赖。

## 8. 更新外部引用

- `src/ai-orchestrator/server/src/clients/scanner-client.ts`：更新 scanner URL 常量
- `package.json`（根目录）：更新 `scanner:build` 脚本路径
- `ecosystem.config.js`：更新 scanner 启动路径
- `AGENTS.md`：目录结构中 `src/strategy-signal/scanner/` → `apps/scanner/`
- `architecture-overview.md`：§3 目录树和 §10 状态表中 scanner 位置
- `knowledge-layer.md`：scanner 代码入口路径
- `inventory.json`：`archLayer` 和 `path` 字段

## 9. 移除旧 scanner 目录

```bash
rm -rf src/strategy-signal/scanner/
```

## 10. 安装依赖并运行测试

```bash
pnpm install
pnpm --filter @hon/edgeloop/scanner test
pnpm --filter @hon/edgeloop/scanner typecheck
```

## 验证清单

- [ ] Scanner 测试全部通过
- [ ] Scanner typecheck 零错误
- [ ] `POST /scan` 返回正确的匹配标的
- [ ] `GET /api/rules` 返回 Runner 的规则列表
- [ ] `POST /api/scan-all` SSE 正常工作
- [ ] ai-orchestrator 与 scanner 通信正常
- [ ] architecture-overview 文档更新
- [ ] git 历史中 scanner 路径迁移可追溯
