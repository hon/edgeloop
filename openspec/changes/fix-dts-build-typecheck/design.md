# Design

## Context

见 proposal.md - Why。当前状态（2026-12-29 main，`pnpm install` 后）：

| 命令 | 结果 |
|------|------|
| `pnpm -r --no-bail build` | 5 包失败：`core-types`、`market-data`、`shared-auth`、`market-data-sync`、`strategy-runner`（均为 DTS 阶段） |
| `pnpm -r --no-bail typecheck` | 12 包有错；其中 81 处 TS7016 由 `@hon/edgeloop-types` 无 `.d.ts` 级联 |
| `pnpm typecheck`（根） | `tsc --noEmit` 用根 `tsconfig.json`（无 `include`、无 DOM lib）→ 1848 个伪错误 |

根因链：

1. `src/shared/core-types/src/user.ts` 引用 `fastify`（`import type { FastifyRequest }` + `declare module 'fastify'`），但 `@hon/edgeloop-types` 未声明 fastify 依赖 → `TS2307`/`TS2664` → DTS 失败 → 无 `.d.ts` → 下游全部 TS7016。
2. `shared/auth/src/middleware.ts` 已有一份完全相同的 `declare module 'fastify'` 增强（注释称是为 tsup dts 隔离保留），所以 Fastify 增强不必留在 core-types。
3. 其余独立问题：`sync-engine` 无 `typecheck` 脚本且 `writer.ts:391` `sql.json(Record<string, unknown>)` 不满足 postgres.js `JSONValue`；`shared/ui` tsconfig 缺 DOM lib；`admin/web` tsconfig `baseUrl` 在 TS6 报 `TS5101`；`scanner` 的 `performScanStreamed` 请求类型少 `nameMap`（实现体内却在用）；`strategy-runner` 8 个规则测试的 `RuleContext` mock 缺 `evaluateRule`；orchestrator 的 `SyncSessionParams`→`Record<string, unknown>` 直接断言等少量真实错误。
4. 跨包类型来自各包 `exports` 指向的 `dist/*.d.ts`，所以 `typecheck` 依赖已构建产物。

## Goals / Non-Goals

**Goals:**

- `pnpm build` 与 `pnpm typecheck` 从干净安装后一次 exit 0（见 spec `global--build-typecheck-gate`）。
- 不新增依赖、不改 `pnpm-lock.yaml`、不使用 `as any` / `@ts-ignore` / `@ts-expect-error`。

**Non-Goals:**

- 不修已有失败的运行时测试（scanner、orchestrator admin/market、strategy-runner 各 1 处）——与类型无关。
- 不动 `preserveSymlinks`、Vite/Vitest 源码 alias。
- 不重构 `RuleContext` 接口或 postgres.js 写入层设计。
- 不处理 `add-exchange-market-tables`（在途 change）。

## Decisions

### D1：把 Fastify `request.user` 增强的唯一归属放在 `@hon/edgeloop-shared-auth`

删除 `core-types/src/user.ts` 的 `declare module 'fastify'` 块与未使用的 `import type { FastifyRequest }`；`shared/auth/src/middleware.ts` 已保留同名增强。

- 备选 A：给 `@hon/edgeloop-types` 加 `fastify` devDependency。改动更小，但核心类型包反向耦合 web 框架类型，且 tsup/rollup-plugin-dts 对外部包的 ambient 模块增强可能不产出 → 消费方仍失败。否决。
- 备选 B：在消费方（orchestrator、trading）各自声明增强。重复且易漏。否决。
- 已确认 `request.user` 的消费方（`services/trading`、`ai-orchestrator`）都直接依赖 `@hon/edgeloop-shared-auth`，增强经其 `.d.ts` 可达。

### D2：根 `typecheck` 入口 = 先全量构建再逐包 typecheck

根 `package.json`：`"typecheck": "pnpm build && pnpm -r --no-bail typecheck"`。

- 备选 A：各包 tsconfig 加 `paths` 让 workspace 包指向源码。要改 18 个 tsconfig，且与 `exports` 指向 `dist` 的现有约定冲突。否决。
- 备选 B：保留裸 `tsc --noEmit` 并给根 tsconfig 加 `include`/DOM lib。根 tsconfig 被 Node 包继承，塞 DOM lib 会污染后端类型环境；且仍不覆盖各包独立编译选项。否决。
- 代价：根 `typecheck` 变慢（包含一次 build），开发期用 `pnpm --filter <pkg> typecheck` 迭代。

### D3：`sync-engine` 的 `writer.ts` 边界转换

`sql.json()` 处用 `import type { JSONValue } from 'postgres'` + `as unknown as JSONValue`，不改 `InstrumentsRow.metadata: Record<string, unknown>` 的对外形状（避免级联改动写下数据的调用方）。

`sync-engine` 新增 `"typecheck": "tsc --noEmit"`；沿用现有 `tsconfig.json`（已 `exclude: **/*.test.ts`），实测 `tsc --noEmit` 与该配置不冲突。

### D4：tsconfig 缺项按包补齐

- `src/shared/ui/tsconfig.json` 加 `"lib": ["ES2023", "DOM", "DOM.Iterable"]`（与三个 web 包 tsconfig 保持一致）。
- `src/apps/admin/web/tsconfig.json` 加 `"ignoreDeprecations": "6.0"`（与其它继承根 tsconfig 的包写法一致）。

### D5：`scanner` 的 `performScanStreamed` 补齐 `nameMap`

请求类型改为 `Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'> & { nameMap?: Map<string, string> }`，与 `performScan` 的签名一致（实现体已读取并透传 `request.nameMap`）。

### D6：`strategy-runner` 测试 mock 补 `evaluateRule`

8 个测试文件的 `makeCtx()`/内联 ctx 增加 `evaluateRule: () => null`；不改 `RuleContext` 接口（生产代码 `evaluateRule` 为必需能力）。不改测试断言。

### D7：orchestrator（及其它包）剩余类型错误按诊断逐项修

以每包 `typecheck` 实际输出为准；已知类别与修法：

| 错误 | 位置示例 | 修法 |
|------|---------|------|
| TS2352 `SyncSessionParams` → `Record<string, unknown>` | `routes/admin.ts:202/794/795` | `as unknown as Record<string, unknown>`（或收紧 `deepEqualParams` 入参为 `object`） |
| TS2749 `SyncRecordManager` 当类型用 | `routes/admin-records.test.ts:81` | `InstanceType<typeof SyncRecordManager>` |
| TS2339 `ErrnoException` 无 `address/port/hostname` | `routes/market.ts:16/19` | 用 `'address' in err` 收窄或断言 `NodeJS.ErrnoException` 后取字段 |
| TS2322 `unknown` 传给 postgres 参数 | `routes/auth.ts:209` | 显式收窄/断言为参数类型 |
| 依赖 DTS 就绪后消失的 TS7016/TS7006/TS2339(`user`) | 各包 | 不单独改代码，靠 D1 + 构建链修复 |

每包以 `pnpm --filter <pkg> typecheck` 归零为准；实施中新暴露的错误同法处理（同属本 change 的验收）。

## Risks / Trade-offs

- [tsup DTS 产物可能不保留 `shared/auth` 的 `declare module 'fastify'`] → 构建后 `grep "declare module 'fastify'" src/shared/auth/dist/index.d.ts` 验证；若丢失，把增强移到被入口 import 的独立模块（如 `src/fastify-augmentation.ts` + `import './fastify-augmentation'`），仍留在 shared-auth，不在消费方重复。
- [DTS 修好后暴露被 `any` 掩盖的真实类型错误，数量未知] → 按 spec 逐包 `typecheck` 到 0；若单包错误量大且牵涉行为修正，回报用户再决定是否拆分。
- [根 `typecheck` 包含 build，CI 耗时上升] → 接受；确认是否需要单独 `typecheck:only` 在下个 change 评估。
- [已有运行时失败测试不受本次影响] → 不属于本 gate；报告时注明。

## Migration Plan

单次 PR 内完成，无数据迁移。回滚为 revert 单个 merge commit。归档时把 `global--build-typecheck-gate` 并入主 specs。
