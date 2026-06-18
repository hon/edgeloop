---
topic: "build-tooling"
gotcha: "tsup DTS worker 不自动加载 @types/node，需显式配置 types: ['node']"
related_skills: []
domain: "architecture"
lesson_number: 8
created: 2026-06-08
updated: 2026-06-18
---

# tsup DTS 构建需要 tsconfig 中显式配置 types: ["node"]

## 上下文

在 `packages/market-data/` 中使用 `tsup` 构建时，源代码使用 `setTimeout`（来自 Node.js 运行时），DTS 构建阶段报错 `TS2304: Cannot find name 'setTimeout'`。

即使 `@types/node` 已安装到 devDependencies 中，tsup 的 DTS 构建 worker 也不会自动加载它。

## 问题/现象

```
// CJS/ESM 构建正常，DTS 构建失败
src/retry.ts(47,40): error TS2304: Cannot find name 'setTimeout'.
Error: error occurred in dts build
```

此问题影响到多个包（`market-data`, `market-data-okx-plugin` 等），因为 root tsconfig 的 `lib` 只配了 `["ES2022"]`，不包含 DOM 或 Node 类型。

## 根因分析

tsup 的 DTS 构建在独立的 worker 进程中运行，它读取 `tsconfig.json` 但不会自动推断 `@types/node` —— 需要显式在 `compilerOptions.types` 中声明。

## 结论/方案

在包的 `tsconfig.json` 中添加：

```json
{
  "compilerOptions": {
    "types": ["node"]
  }
}
```

同时确保 `@types/node` 在 `devDependencies` 中：

```json
{
  "devDependencies": {
    "@types/node": "^22.19.20"
  }
}
```

**注意：** 使用 `timers/promises` 等 Node.js 原生模块的 import 同样依赖此配置。

## 相关参考
- `packages/market-data/tsconfig.json`
- `packages/market-data/package.json`
