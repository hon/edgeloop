---
tags: [tsup, build, python, pytdx, fetcher.py, clean, build-tooling, non-ts-files]
related: [src/data-storage/sync-engine/tsup.config.ts, src/data-storage/sync-engine/src/sources/pytdx/fetcher.py]
date: 2026-06-17
importance: medium
domain: [数据管道]
---

# tsup clean 会删除非 TS 文件，需 onSuccess 钩子补回

## 上下文

`sync-engine` 包依赖一个 Python 脚本 `fetcher.py`（位于 `src/sources/pytdx/`），由 `pytdx-adapter.ts` 通过 `resolve(__dirname, 'fetcher.py')` 在运行时引用。构建工具 tsup 配置了 `clean: true`，每次构建前清空 `dist/` 目录。

## 问题/现象

执行 `npx tsup`（直接调用 tsup）后运行同步：

```
/Library/Frameworks/Python.framework/.../Python: 
can't open file '.../dist/fetcher.py': [Errno 2] No such file or directory
```

原本 `package.json` 的 `build` 脚本在 tsup 后用 `&& cp` 补回文件，但直接运行 `npx tsup` 会跳过 cp 步骤（因为 cp 在 `build` 脚本中定义，不在 tsup 配置中）。

## 根因分析

tsup 的 `clean: true` 是无差别的——它会删除 `dist/` 下的**所有文件**（包括 `.py`、`.json`、`.wasm` 等非构建产物的静态资源）。`cp` 放在 shell 脚本中而非 tsup 钩子中，本质是**隐式契约**——调用者必须知道要用 `pnpm build` 而非 `npx tsup`。这违反了"单次可重放构建"原则。

## 解决方案

将静态文件复制逻辑移入 `tsup.config.ts` 的 `onSuccess` 钩子：

```typescript
// tsup.config.ts
import { cpSync } from 'node:fs'

export default defineConfig({
  clean: true,
  async onSuccess() {
    cpSync('src/sources/pytdx/fetcher.py', 'dist/fetcher.py')
  },
})
```

此后无论通过 `npx tsup`、`pnpm build` 还是 IDE 插件触发构建，`fetcher.py` 都会自动补回。

## 适用场景

- 任何 `clean: true` + 有非 TS/JS 静态资源需保持的 tsup 项目
- 其他构建工具（webpack/rspack/esbuild）同样适用：`clean` 是无差别的，非构建产物的静态文件必须用 hook 或 plugin 处理

## 预防措施

- 项目中所有使用 `clean: true` 的包应在 `onSuccess`（或等效 hook）中显式复制静态资源
- Code review 中遇到 `&& cp` 在 build 脚本中应提醒迁移到 tsup config
