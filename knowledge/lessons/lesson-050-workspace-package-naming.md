---
title: workspace 包名必须两段式 scoped 命名
topic: workspace-package-naming
related_skills: [arch-guardian]
gotcha: "workspace 子包 package.json 的 name 必须是合法两段式 scoped（`@hon/edgeloop-<name>`）；`@hon/edgeloop/<name>` 非法——pnpm 只能把它链接成 `node_modules/@hon/edgeloop/<name>` 嵌套目录，Node ESM / Vite / Vitest 会按「包 `@hon/edgeloop` + 子路径 `<name>`」解析，报 `ERR_UNSUPPORTED_DIR_IMPORT` 或 `Cannot find package`。各处 resolve.alias 只是掩盖症状，改名后仍需保留（它们解决的是另一件事：.ts 源码 exports）。"
date: 2026-12-29
updated: 2026-12-29
---

# workspace 包名必须两段式 scoped 命名

- domain: `architecture`
- related: lesson-024（Vite 需 resolve.alias 解析 workspace .ts 源码）、lesson-039（workspace 包漏声明依赖导致 typecheck 连锁失败）

## 上下文

`src/` 下 17 个 workspace 子包长期使用三段式包名 `@hon/edgeloop/<name>`（源自项目改名时的批量替换），只有 `@hon/edgeloop-types` 是两段式。消费端陆续出现「测试跑不起来」现象：orchestrator 的 `admin.test.ts` 报 `Cannot find package '@hon/edgeloop/errors'`，前端 Vite 报 `Failed to resolve import "@hon/edgeloop/shared-ui"`。每次都是就地补一条 `resolve.alias`（admin/crypto/a-shares web、crypto server、orchestrator、trading 共 6 处）绕过去。

## 问题

同一份 import 在不同解析器下表现分裂：

- `tsx`、esbuild/tsup、CJS `require`：按目录路径解析，正常工作。
- Node ESM `import`、Vite/Vitest import analysis：报 `ERR_UNSUPPORTED_DIR_IMPORT` / `Cannot find package` / `Failed to resolve import`。

工作区里 `resolve.alias`、`preserveSymlinks` 的成功让问题看起来像「Vite 不支持 workspace .ts 源码」，实际是三段式包名本身的缺陷。

## 根因

npm 包名规范只允许两段式 scoped 包名 `@scope/name`（scope 和 name 各一段，不能含 `/`）。`@hon/edgeloop/market-data` 不是合法包名：pnpm 只能把实体链接成 `node_modules/@hon/edgeloop/market-data` 嵌套目录。

Node ESM / Vite 的解析器把 `@hon/edgeloop/market-data` 解释为「包 `@hon/edgeloop` + 子路径 `market-data`」：找 `node_modules/@hon/edgeloop` 作为包目录时没有 `package.json`/`exports` 声明该子路径 → 解析失败。CJS/tsx 走目录解析不关心包名合法性，所以 CJS 能跑、ESM 不能。

## 解决方案

把 17 个子包统一改为合法两段式 `@hon/edgeloop-<name>`（沿用 `@hon/edgeloop-types` 的风格），一次改到位：

1. 各子包 `package.json` 的 `name` 与 `dependencies`/`devDependencies` 内部引用键。
2. `src/`、`scripts/`、`ecosystem.config.js` 中的 import、`vi.mock`、注释。
3. `vite.config.ts` / `vitest.config.ts` 中 alias key；orchestrator vitest 顺带补 `@hon/edgeloop-errors` 源码 alias。
4. 根 `package.json` 的 `--filter`（顺带修正 `scanner:build` 指向不存在的 `@hon/edgeloop/scanner` → `@hon/edgeloop-service-scanner`）。
5. 重新生成 `pnpm-lock.yaml`（`pnpm install`，不手改锁文件）。
6. 活跃文档与 `openspec/specs/` 非归档文件同步；带日期的 `docs/superpowers/` 与 `openspec/changes/archive/` 保持原样。

**注意**：`resolve.alias` 不能删——合法包名解决 Node ESM 解析，`.ts` 源码 exports 在 Vite 预打包下仍需 alias（lesson-024）。

## 排查清单（workspace 包在部分解析器下解析失败时）

1. 先看包名是否合法：`name` 是否 `@scope/name` 两段式（不要先怀疑 alias / exports）。
2. `ls node_modules/@hon/` 看是否有嵌套的 `<scope>/<pkg>` 目录残留（改名后也要清理）。
3. 现象分裂（CJS 通 / ESM 挂、tsx 通 / vitest 挂）→ 大概率是包名解析问题，不是代码问题。
4. 全局替换时按白名单排除 `openspec/changes/archive/`、`docs/superpowers/`、`knowledge/lessons/` 等历史记录。

## 关联

- `openspec/changes/rename-workspace-packages/` — 本变更
- `openspec/changes/rename-workspace-packages/specs/global--workspace-package-naming/spec.md` — 命名规范
- `src/ai-orchestrator/server/vitest.config.ts` — 新增 `@hon/edgeloop-errors` 源码 alias
