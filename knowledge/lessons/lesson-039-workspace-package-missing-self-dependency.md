---
topic: workspace-package-missing-self-dependency
related_skills: []
gotcha: "pnpm 严格布局下，workspace 包若漏声明对另一个内部包的依赖（即使源码已 import），symlink 不会建立，TS 报 TS2307 且该包所有内部类型的导入连锁退化为 TS7006（隐式 any）。修复是在该包的 package.json 补 `workspace:*` 依赖并重新 install。"
---

# workspace 包漏声明内部依赖导致 typecheck 连锁失败

## 上下文

`src/shared/ui/`（`@hon/edgeloop/shared-ui`）源码中 `import ... from '@hon/edgeloop-types'`（即 `src/shared/core-types` 的包名），但 `shared/ui/package.json` 的 `dependencies` 中从未声明 `@hon/edgeloop-types`。pnpm 使用严格 node_modules 布局（symlink + 隔离），**未被 package.json 声明的依赖不会建立软链**。

## 问题

运行 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 时，`shared/ui` 内爆出大量错误：
- `TS2307: Cannot find module '@hon/edgeloop-types'`
- 连锁 `TS7006: Parameter 'x' implicitly has an 'any' type` —— 因为从该模块导入的类型全部解析失败，下游每个用到这些类型的函数参数都塌成隐式 any。

根因不在业务代码，而在包的依赖清单不完整。表面看是"20 个 typecheck 错误"，实际 19 个都由这一个缺失声明引发，其余 1 个才是真正的代码问题。

## 根因

pnpm 的严格隔离布局（非 flat node_modules）要求每个包显式声明它 import 的所有依赖，包括 monorepo 内部的其它 workspace 包。漏声明 → 无 symlink → 模块解析失败 → 该模块导出全部为 `any` → 所有消费点退化为隐式 any。这与 `lesson-024`（Vite 需 alias 解析 .ts 源码）是同一类"workspace 包配置不完整"陷阱的两个侧面。

## 解决方案

在 `src/shared/ui/package.json` 补声明并重新 install 建立软链：

```jsonc
// src/shared/ui/package.json
{
  "dependencies": {
    "@hon/edgeloop-types": "workspace:*",  // 补这一行
    "date-fns": "^4.4.0",
    "react-day-picker": "^10.0.1"
  }
}
```

```bash
pnpm install --force   # 重建 node_modules 软链
pnpm --filter @hon/edgeloop-types build   # 生成 dist/（build 产物 gitignored，不提交）
```

软链建立 + core-types 的 `dist/` 存在后，`shared/ui` 的 TS2307 与连锁 TS7006 立即消失。

## 排查清单（遇到 workspace 内 TS2307/TS7006 连锁时）

1. 先确认报错模块是否为某个内部包（`@hon/edgeloop-*`）
2. 检查**消费该模块的包**的 `package.json` 是否声明了对应 `workspace:*` 依赖
3. `ls node_modules/@hon/edgeloop-types` 是否存在软链（缺失即未声明依赖）
4. 确认被依赖包的 `dist/` 已构建（若该包 `main`/`types` 指向 `dist/`）

## 关联经验

- `lesson-024`：Vite 需 `resolve.alias` 才能解析 workspace 包的 `.ts` 源码入口（构建期分离的同类问题）
- `lesson-028`：修复合并后必须重建 workspace 包的 `dist/`（tsx 运行源码 ≠ package main 加载编译产物）
