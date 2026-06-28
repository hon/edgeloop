---
topic: "test-isolation"
gotcha: "单元测试中，闭包内数组引用赋值（rows = data）会导致跨测试 mutation 污染。引擎内部状态管理需要防御式浅拷贝。"
related_skills: []
domain: "shared-infra"
lesson_number: 31
created: 2026-06-28
updated: 2026-06-28
---

# 引擎状态管理：闭包引用共享导致跨测试数据污染

## 上下文

Grid Engine 的 `createGridEngine` 工厂函数内部使用闭包 `rows` 数组管理数据。`doFetch()` 通过 `rows = data` 将 `dataFetcher` 返回的数组引用赋给内部状态。测试中多个 `it` 块共享同一个 `sampleData` 常量数组。

## 问题/现象

`deleteRow` 和 `filter` 测试出现非确定性失败：
- `deleteRow` 删除后 `getRows().length` 仍为 3（预期 2）
- `filter` 返回空数组（预期 1 项匹配）

根因：`rows = data` 赋值引用，`splice` / `push` 等原地操作同时修改了 `sampleData`。后续测试的 `reload()` 通过 `dataFetcher` 再次拿到已被污染的 `sampleData`。

`useGridEngine` Hook 测试全部超时（status 卡在 loading）。根因：`useEffect` 依赖数组含 `options.dataFetcher`，每次渲染内联函数引用变化触发 cleanup（`cancelled = true`），截断了正在执行的 `load()` 异步逻辑。

## 结论/方案

1. **引擎内部数据获取后必须浅拷贝**：`rows = [...data]` 而非 `rows = data`
2. **Hook 的 useEffect 不依赖内联函数引用**：使用 `useRef` 稳定化 options 引用，deps 仅依赖 schema（或 engine 实例）
3. **模块级 `Map` Registry 在多测试间共享时**：每个 `describe` 块用 `vi.resetModules()` 或自定义 reset 函数隔离
