---
topic: "proxy-connection"
gotcha: "Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理"
related_skills: ["error-handling-guide"]
domain: "market-data"
lesson_number: 1
created: 2026-06-08
updated: 2026-06-18
---

# Node.js 原生 fetch 不支持 https_proxy 环境变量

## 上下文

在 macOS 上使用代理工具（Surge/Clash 等）访问外网时，系统通常配置了 `https_proxy` 环境变量指向本地代理端口。OKX 永续合约扫描功能（`market-data-okx-plugin`）需要调用 `https://www.okx.com`，但在有代理的机器上一直报 `fetch failed`。

## 问题/现象

点击"OKX 永续合约" → "开始扫描"后，前端显示：

```
❌ {"statusCode":500,"error":"Internal Server Error","message":"fetch failed"}
```

服务器日志显示 POST `/api/scan-all` 返回 500，响应时间约 8-13 秒（超时）。

## 根因分析

1. **代理工具 DNS 劫持**：本地的 Surge/Clash 类代理工具会对被代理域名做 DNS 劫持，将 `www.okx.com` 解析为 `169.254.0.2`（代理的内部地址）。
2. **Node.js 原生 `fetch()` 不支持 `https_proxy` 环境变量**：`curl` 遵循该变量，但 Node.js 18+/24+ 的内置 fetch（基于 undici）不读取 `https_proxy` / `http_proxy`。
3. **直连失败**：Node.js 直接向 `169.254.0.2:443` 发起连接，由于没有走 CONNECT 隧道，连接被拒绝（`EHOSTDOWN`）。
4. TickFlow 插件没有此问题，因为其域名 `api.tickflow.org` 不在代理工具的劫持规则中。

验证方法：
```bash
# curl 能成功（走代理）
curl -s -o /dev/null -w "%{http_code}" "https://www.okx.com/api/v5/public/instruments?instType=SWAP"
# → 200

# Node.js fetch 失败（不走代理）
node -e "fetch('https://www.okx.com/api/v5/public/instruments?instType=SWAP').then(r => console.log(r.status)).catch(e => console.error(e.message))"
# → fetch failed connect EHOSTDOWN 169.254.0.2:443
```

## 结论/方案

在 `OkxClient` 中实现 **HTTP CONNECT 隧道**，当检测到 `https_proxy` / `http_proxy` 环境变量时，使用 Node.js 内置的 `net` 和 `tls` 模块通过代理建立 TLS 隧道，绕过 `fetch()` 的限制。

### 关键设计决策

1. **自动检测代理**：从环境变量自动读取，用户无需额外配置。
2. **测试兼容**：在模块加载时保存 `globalThis.fetch` 的原始引用；只有当 `fetchFn` 是原生 fetch 且未被 mock 替换时才启用代理。这样测试中使用 `vi.fn()` mock 时不会受影响。
3. **Chunked encoding**：OKX API 使用 `Transfer-Encoding: chunked`，需要手动解码块编码。
4. **Connection: close**：在隧道请求中设置 `Connection: close` 确保响应完毕后连接关闭，简化响应读取。

### 修改的文件

- `packages/market-data-okx-plugin/src/client.ts` — 添加 `requestWithProxy()` CONNECT 隧道、`parseRawHttpResponse()` 支持 chunked 解码、`ORIGINAL_FETCH` 引用
- `packages/market-data-okx-plugin/src/types.ts` — 添加 `proxyUrl` 配置项

## 相关参考

- [Node.js fetch 不支持 proxy env vars](https://github.com/nodejs/undici/issues/1650) — undici 仓库的长期讨论
- HTTP CONNECT 隧道：[RFC 7231 §4.3.6](https://tools.ietf.org/html/rfc7231#section-4.3.6)
