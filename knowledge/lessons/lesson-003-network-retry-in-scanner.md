---
tags: [scanner, network, retry, TLS, proxy, okx]
related: [apps/scanner/server/scanner-service.ts, packages/market-data-okx-plugin/src/client.ts]
date: 2026-06-08
importance: medium
domain: [策略信号]
---

# 扫描过程中瞬态网络错误应重试而非直接失败

## 上下文
扫描 OKX 永续合约时，系统通过代理（`https_proxy`）连接 OKX API。`OkxClient` 的 `requestWithProxy` 方法通过 HTTP CONNECT 隧道 + TLS 升级发送请求。扫描多个合约时，每个合约创建一个新 TLS 连接。

## 问题/现象
1. 用户选择 "OKX 永续合约" → 点击 "开始扫描"
2. 扫描正常进行一段时间后中断
3. 前端显示：`❌ TLS 握手失败: read ECONNRESET`
4. 整个扫描流程终止，无法获得部分结果

## 根因分析
- `requestWithProxy` 中 TLS socket `error` 事件被捕获，抛出含 `TLS 握手失败: ${err.message}` 的错误
- 该错误向上传播到 `fetchWithRetry`（scanner-service.ts）
- `fetchWithRetry` 原先只对 **HTTP 429（限流）** 进行重试，遇到网络错误直接抛出
- 扫描流程在 `performScanStreamed` / `performScan` 中，单个合约的网络错误导致整个扫描终止
- ECONNRESET 是典型的瞬态网络错误（远端主动断开连接），重试后通常可恢复

## 结论/方案
在 `fetchWithRetry` 中扩展重试条件，新增 `isNetworkError()` 函数识别以下错误：
- `TLS 握手失败` — 代理路径 TLS 层错误
- `代理连接失败` — 代理 TCP 连接错误
- `fetch failed` — Node.js 原生 fetch 网络错误
- `ECONNRESET` / `ECONNREFUSED` / `ETIMEDOUT` / `ENOTFOUND` / `ENETUNREACH` / `EAI_AGAIN` — 常见套接字错误码
- `network error` — 浏览器 fetch 网络错误兜底

使用与 429 相同的指数退避策略（1s → 2s → 4s），最大 3 次重试。

## 相关参考
- [Node.js 原生 fetch 不支持 https_proxy 环境变量](./2026-06-08-node-fetch-proxy-env.md) — 解释了代理路径的由来
- `apps/scanner/server/scanner-service.ts` — `fetchWithRetry` 和 `isNetworkError`
- `packages/market-data-okx-plugin/src/client.ts:204` — `TLS 握手失败` 错误产生位置
