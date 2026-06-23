## Context

当前 `src/apps/scanner/server/` 包含一个完整的 Fastify 扫描后端服务，通过 `source` 参数实现市场无关化，被 orchestrator 通过 HTTP 调用。`architecture-overview.md` v8 已新增 `services/` 层，Scanner 是该层的第一个匹配项。

## Goals / Non-Goals

**Goals：**
- 将 Scanner 后端从 `src/apps/scanner/server/` 物理迁移至 `src/services/scanner/server/`
- 更新包名和相关引用
- 保持 Scanner 的 HTTP API 契约完全不变
- orchestrator 和 admin 等下游引用无缝切换

**Non-Goals：**
- 不修改 Scanner 的业务逻辑和 API
- 不新增 Premarket Scoring / Trade Journal 等其它服务
- 不迁移 Dashboard UI（apps 层重组为后续 Phase）

## Decisions

### D1：目录迁移策略 — 物理移动

`src/apps/scanner/server/` 内所有 `.ts` 源文件整体移动到 `src/services/scanner/server/`，包括：
- `index.ts`, `scanner-routes.ts`, `scanner-all-routes.ts`
- `scanner-service.ts`, `orchestrator-client.ts`, `scanner-metadata-routes.ts`
- `types.ts` 和所有 `*.test.ts`

构建配置文件（`package.json`, `tsconfig.json`, `tsup.config.ts`, `vitest.config.ts`）移到 `src/services/scanner/` 根目录。

**原因**：代码零改动，仅移动位置，降低回归风险。

### D2：包名策略 — 改名 + 过渡别名

| 状态 | 包名 |
|------|------|
| 新包 | `@hon/edgeloop/service-scanner` |
| 过渡别名 | `@hon/edgeloop/scanner`（`package.json` 仅包含指向新包的依赖，标记 deprecated） |

旧包目录 `src/apps/scanner/` 保留，内容精简为：
```
src/apps/scanner/
├── package.json    ← { "name": "@hon/edgeloop/scanner", "dependencies": { "@hon/edgeloop/service-scanner": "workspace:*" }, "private": true }
└── README.md      ← 说明已迁移
```

**原因**：`apps--scanner/spec.md` 已记录依赖移除历史，直接删除会让引用追溯困难。过渡别名给下游 2-4 周的缓冲期。

### D3：workspace 配置

`pnpm-workspace.yaml` 新增一行：`- src/services/*`

**原因**：与现有通配符模式一致（如 `src/strategy-signal/*`），pnpm 自动发现新包。

### D4：orchestrator 导入路径

orchestrator 中 `scanner-client.ts` 对 Scanner 的调用是纯 HTTP（`fetch`），不通过 TypeScript import 依赖 Scanner 包。因此 orchestrator **无需修改代码**，只需更新环境变量 `SCANNER_URL`（值不变：`http://localhost:3000`）。

admin 同理——通过 HTTP 调用 orchestrator，indirect 依赖 Scanner。

**原因**：Scanner 已是独立 Fastify 进程，下游通过 HTTP 通信，import 路径变更的影响面最小。

## Risks / Trade-offs

- **[R] 迁移过程短暂中断** → Scanner 服务重启即可，无状态，中断 < 5 秒
- **[R] 旧包名残留引用** → 通过过渡别名包 + deprecation warning 引导升级，定期搜索引用
- **[R] 两个 Scanner 同时存在（旧目录未清理）** → Phase 1 最后一步显式删除旧 `server/` 目录，避免端口冲突
- **[T] 包名 `service-scanner`（单数 service）与目录 `services/`（复数）不一致** → 采纳 `service-scanner`，保持与 `service-premarket` 等未来包名的单数一致性；目录复数 `services/` 遵循业界惯例（类似 `node_modules`）

## Migration Plan

1. 创建 `src/services/scanner/` 目录结构
2. 移动源文件 + 配置文件
3. 更新 `pnpm-workspace.yaml`
4. 运行测试确认 Scanner 正常工作
5. 清理旧 `src/apps/scanner/server/`，保留过渡别名
6. 验证 orchestrator → scanner 通信正常

## Open Questions

- 旧 `src/apps/scanner/` 目录完全删除的时间窗口？（建议：过渡期 4 周后在下一个 change 中清理）
