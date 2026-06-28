---
title: "第三方 Python 库集成时需实测 API 而非依赖线上文档"
date: 2026-06-28
topic: python-library-integration
related_skills: ["cto-orchestrate", "error-handling-guide"]
gotcha: "网上文档（CSDN/博客）显示 mootdx `frequency` 支持字符串（'1d', '1w'），但实际字符串传入被映射为分钟线；日线/周线/月线的 frequency 码为 9/10/11，与 pytdx 的 4/5/6 完全不同。子进程集成模式使 API 差异的影响面被限制在单一 Python 脚本中。"
---

## 上下文

集成 mootdx（通达信 Python SDK 继任者）作为 A 股数据源时，需要将项目的周期格式映射为 mootdx 的 API 参数。

## 问题

1. **CSDN 等博客文档声称 mootdx `frequency` 支持字符串**（如 `'1d'`, `'1w'`, `'60m'`），但实测 `frequency='1d'` 返回的是 5 分钟线而非日线
2. **`client.bars()` 返回 DataFrame 而非 list of dict**，导致 `if not data:` 检查抛出 `ValueError: The truth value of a DataFrame is ambiguous`
3. **`count` 参数不存在**，应使用 `offset` 参数指定返回条数；传错参数名不会报错，静默返回空 DataFrame

## 根因

- mootdx 内部使用 tdxpy 的**数字 frequency 码**（与 pytdx 的 category 码部分重叠但不同），字符串 `'1d'` 未被显式支持，可能被 fallback 到默认值
- mootdx v0.11.7 的 `bars()` 和 `stocks()` 返回 pandas DataFrame，需要适应 DataFrame API（`.empty`, `.to_dict('records')`）
- mootdx 的 `bars()` 参数名是 `start` + `offset`，传入 `count` 被静默忽略

## 方案

1. **数字 frequency 码映射**：在 `fetcher.py` 中维护 `PERIOD_MAP`，使用数字码：
   - 分钟/小时：0=5m, 1=15m, 2=30m, 3=60m, 7=1m（与 pytdx 相同）
   - 日/周/月：9=日, 10=周, 11=月（不同于 pytdx 的 4/5/6）
2. **DataFrame 适配**：`if data is None or (hasattr(data, 'empty') and data.empty)` + `data.to_dict('records')` 迭代
3. **参数修正**：`client.bars(symbol=code, frequency=period, start=0, offset=count)`

## 教训

集成第三方 Python 库时，**必须用一个最小脚真实调用 API 并打印返回结果**，不要依赖网上博客文档。Python 子进程集成模式的优势在于：API 差异的影响被限制在单一 `fetcher.py` 中，TypeScript 侧完全不感知。
