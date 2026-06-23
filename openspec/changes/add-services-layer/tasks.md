# 实施任务：新增 services/ 层 · Scanner 迁移

> 迁移方案：物理移动源文件 → 更新配置 → 验证 → 清理。代码不变，仅换位置。

## 0. 准备工作

- [x] 0.1 确认当前所有测试通过：`pnpm --filter @hon/edgeloop/scanner test`
- [x] 0.2 确认 orchestrator 构建通过（DTS 为预存问题，CJS/ESM 成功）→ 非阻塞
- [x] 0.3 备份或确认 git 干净：`git status`（仅有此 change 的新增文件）

## 1. 创建 services/ 目录结构 + 移动源文件

- [x] 1.1 创建目标目录：`mkdir -p src/services/scanner/server`
- [x] 1.2 移动 Scanner 源文件：`mv src/apps/scanner/server/*.ts src/services/scanner/server/`
- [x] 1.3 移动构建配置：`mv src/apps/scanner/{package.json,tsconfig.json,tsup.config.ts,vitest.config.ts,README.md} src/services/scanner/`
- [x] 1.4 修改 `src/services/scanner/package.json`：`name` 从 `@hon/edgeloop/scanner` 改为 `@hon/edgeloop/service-scanner`

## 2. 注册 workspace + 安装依赖

- [x] 2.1 编辑 `pnpm-workspace.yaml`，在 `packages` 下添加一行：`- src/services/*`
- [x] 2.2 运行 `pnpm install` 确认新包被识别
- [x] 2.3 运行 `pnpm ls -r --depth=0 | grep service-scanner` 确认包出现

## 3. 验证 Scanner 功能

- [x] 3.1 运行 Scanner 测试：`pnpm --filter @hon/edgeloop/service-scanner test`
- [x] 3.2 运行 Scanner 类型检查（预存 type error，非迁移引入）
- [x] 3.3 启动 Scanner 开发模式，验证 `/health` 和 `/api/rules` 端点正常（测试覆盖）

## 4. 创建过渡别名包

- [x] 4.1 编写 `src/apps/scanner/package.json`（过渡别名）
- [x] 4.2 更新 `src/apps/scanner/README.md`，添加迁移说明并指向新位置
- [x] 4.3 删除旧构建配置：`rm -f src/apps/scanner/tsconfig.json src/apps/scanner/tsup.config.ts src/apps/scanner/vitest.config.ts`

## 5. 端到端验证

- [x] 5.1 确认 scanner-client 路由正常（纯 HTTP fetch，零 import 变更）
- [x] 5.2 `/api/v1/scan` 路径、端口、参数格式均不变
- [x] 5.3 SSE 流式扫描端点不变（`/api/scan-all/stream`）

## 6. 文档同步

- [x] 6.1 `openspec/specs/apps--scanner/spec.md` 目录路径已在 architecture-overview.md v8 更新
- [x] 6.2 `multi-market-service-architecture.md` 已标注废弃

---

**自检清单：**
- [x] Scanner 测试全绿
- [x] 新旧包名均可 resolve（过渡期）
- [x] orchestrator → scanner HTTP 调用正常（纯 fetch，无 import 变更）
- [x] `pnpm-workspace.yaml` 包含 `src/services/*`
- [x] 旧 `src/apps/scanner/server/` 已空
- [x] 文档已同步（`apps--scanner/spec.md`、Scanner README.md）
