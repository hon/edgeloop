---
topic: "proxy-connection"
gotcha: "HTTP CONNECT 代理隧道不复用导致频繁 ECONNRESET，扫描中断"
related_skills: ["error-handling-guide"]
domain: "market-data"
lesson_number: 2
created: 2026-06-08
updated: 2026-06-18
---

# HTTP CONNECT 代理隧道应复用连接而非每次新建

## 上下文
扫描 OKX 永续合约（~200+ 个合约）时，每个合约需要调用一次 `getCandles()` 获取 K 线数据。OKX 客户端通过 `https_proxy` 环境变量走代理，使用手动实现的 HTTP CONNECT 隧道发送请求。

## 问题/现象
1. 扫描开始后，前几十个合约正常，然后出现 `TLS 握手失败: read ECONNRESET`
2. 重试机制（指数退避 1s→2s→4s）只能推迟失败，不能根治
3. `fetchWithRetry` 重试耗尽后扫描中断

## 根因分析
- `requestWithProxy()` 对 **每次 API 调用都新建一条完整的连接链路**：
  1. `net.connect(代理)` — TCP 连到代理
  2. `CONNECT www.okx.com:443` — 在代理上建隧道
  3. `tls.connect(...)` — TLS 握手到 OKX
  4. HTTP 请求 + 响应
  5. `cleanup()` — 销毁 socket
- 请求头包含 `Connection: close`，显式禁止连接复用
- 扫描 200 个合约 = 200 条独立 TCP + TLS 连接，几分钟内产生大量新连接
- ECONNRESET 的可能触发点：
  - 代理层限制单客户端最大连接数
  - 本地 ephemeral port 耗尽
  - OKX 侧将高频新连接识别为爬虫/攻击流量

## 结论/方案
在 `OkxClient` 中实现 HTTP keep-alive 连接复用：

- 首次调用 `requestWithProxy()` 时建立代理隧道 + TLS 连接，存储在 `this.proxyTlsSocket`
- 后续调用检查 socket 是否存活，存活则直接复用
- 请求头改为 `Connection: keep-alive`
- 使用 `Content-Length` 头部确定 HTTP 响应边界（`tryExtractOneResponse`），替代原来的等待 `'end'` 事件
- 新增 `readNextResponse()` 方法从持久 socket 中读取单条响应而不关闭连接
- socket 意外关闭时自动清空引用，下次调用自动重建
- 新增 `close()` 方法用于显式关闭连接（`OkxPlugin.disconnect()` 中调用）

这样扫描 200 个合约只需 **1 条 TCP + TLS 连接**，从 O(n) 降到 O(1)。

## 关键代码
- `getOrCreateProxySocket()` — 获取或创建持久代理 TLS socket
- `readNextResponse()` — 从持久 socket 读取一条完整响应（通过 Content-Length 判定边界）
- `tryExtractOneResponse()` — 从累积 buffer 中提取单条 HTTP 响应
- `close()` — 关闭持久连接

## 相关参考
- [Node.js 原生 fetch 不支持 https_proxy 环境变量](./2026-06-08-node-fetch-proxy-env.md) — 解释了为什么需要手撸 CONNECT 隧道
- [扫描过程中瞬态网络错误应重试而非直接失败](./2026-06-08-network-retry-in-scanner.md) — 之前的重试修复，在不解决根因的情况下只能缓解
- `packages/market-data-okx-plugin/src/client.ts` — 实现文件
