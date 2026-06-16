# 经验沉淀

> **目的**：记录项目开发中积累的实战经验和避坑指南。
> **来源**：从 `.opencode/experiences/` 迁移而来，共 11 条经验，按话题分类。
>
> 最后更新: 2026-06-16

---

## 经验索引

| # | 话题 | 关联领域 | 来源 |
|---|------|---------|------|
| 1 | 代理/网络 | 行情数据 | `node-fetch-proxy-env`, `proxy-connection-reuse` |
| 2 | 扫描/重试 | 策略信号 | `network-retry-in-scanner` |
| 3 | 测试策略 | 数据管道 | `external-api-smoke-test` |
| 4 | React/Hooks | 编排与AI | `useref-staleness-pattern`, `react19-act-settimeout-test` |
| 5 | 错误处理/回调 | 编排与AI | `callback-to-promise-status-loss` |
| 6 | 构建/工具链 | 架构总览 | `tsup-dts-types-node`, `worktree-merge-lost-changes` |
| 7 | 架构/模式 | 架构总览 | `decorator-retry-pattern` |
| 8 | 编排/安全 | 编排与AI | `orchestrator-foundation-http-not-grpc` |

---

## 添加规则

当在开发或 Bug 修复中产生可复用的经验：

1. 对照 [.opencode/experiences/INDEX.md](../../.opencode/experiences/INDEX.md) 的捕获规则判断是否值得记录
2. 如果是非显而易见的根因（API 行为与文档不符、环境差异、第三方库限制）→ 写入本文档
3. 在 `knowledge/INDEX.md` 中对应领域的「已知陷阱」小节追加链接
4. 如果该经验被第二次遇到 → 考虑升格为 skill

---

## 网络/代理 {#network-proxy}

### lesson-001：Node.js 原生 fetch 不支持 https_proxy

- **场景**：在 macOS 使用代理工具（Surge/Clash）访问 OKX API 时，`fetch()` 一直报 `fetch failed`。
- **问题**：Node.js 18+/24+ 内置 fetch（基于 undici）不读取 `https_proxy` 环境变量，直连被代理 DNS 劫持的地址导致 `EHOSTDOWN`。
- **原因**：代理工具 DNS 劫持 → Node.js fetch 直连被劫持地址 → 连接失败。
- **方案**：在 `OkxClient` 中手撸 HTTP CONNECT 隧道，检测 `https_proxy` 环境变量后通过 `net.connect` + `tls.connect` 走代理。
- **关联领域**：[行情数据](../INDEX.md#领域行情数据-market-data)
- **来源**：`.opencode/experiences/2026-06-08-node-fetch-proxy-env.md`

### lesson-002：HTTP CONNECT 代理隧道应复用连接

- **场景**：扫描 OKX ~200 个合约时，每个合约新建 TCP+TLS 连接，扫描中途出现 `ECONNRESET`。
- **问题**：每次 API 调用都新建完整连接链路（TCP → CONNECT → TLS → HTTP），200 个合约 = 200 条独立连接，触发代理/远端连接限制。
- **原因**：`requestWithProxy()` 每请求都 `net.connect` 新 socket，且请求头含 `Connection: close`。
- **方案**：实现 keep-alive 连接复用，首次建立后存储在 `this.proxyTlsSocket`，后续调用复用同一 socket，扫描 200 合约只需 1 条连接。
- **关联领域**：[行情数据](../INDEX.md#领域行情数据-market-data)
- **来源**：`.opencode/experiences/2026-06-08-proxy-connection-reuse.md`

---

## 扫描/重试 {#scanner-retry}

### lesson-003：瞬态网络错误应重试而非直接失败

- **场景**：扫描 OKX 永续合约时，单个合约的网络错误（`ECONNRESET`、`TLS 握手失败`）导致整个扫描终止。
- **问题**：`fetchWithRetry` 原先只对 HTTP 429 重试，遇到网络错误直接向上抛出，扫描流程中断。
- **原因**：`ECONNRESET` 等是典型的瞬态错误（远端主动断开），重试后通常可恢复。
- **方案**：扩展 `isNetworkError()` 识别 TLS 握手失败、代理连接失败、fetch failed、`ECONNRESET`/`ETIMEDOUT` 等，使用与 429 相同的指数退避策略。
- **关联领域**：[策略信号](../INDEX.md#领域策略信号-strategy-signal)
- **来源**：`.opencode/experiences/2026-06-08-network-retry-in-scanner.md`

---

## 测试策略 {#testing-strategy}

### lesson-004：外部 API 交互必须有真实冒烟测试

- **场景**：PYTDX 适配器所有单元测试通过（mock 数据），但首次实际运行出现 4 个阻断性错误（主站超时、日期解析 NaN、GBK 解码崩溃、分页限制）。
- **问题**：mock 测试覆盖不到真实世界的边界——连通性假设、未文档化的限制、数据格式偏差。
- **原因**：代码假设主站 IP 有效、日期格式标准、证券名全 ASCII——这些假设只在 mock 中成立。
- **方案**：分层测试策略：单元测试（mock 数据，快）+ 冒烟测试（真实调用，验证连通性和真实数据格式）。开发完成的定义不是"单元测试通过"，而是"至少一条冒烟测试在真实环境跑通"。
- **关联领域**：[数据管道](../INDEX.md#领域数据管道-data-pipeline)
- **来源**：`.opencode/experiences/2026-06-13-external-api-smoke-test.md`

### lesson-005：React 19 中 act() 不自动 flush setTimeout

- **场景**：`useApiCall` hook 测试中，使用 `renderHook` + `act` + `vi.useFakeTimers` 组合。
- **问题**：React 19 收紧了 `act()` 实现，不再自动 flush `setTimeout` 产生的 macrotask 状态更新，导致测试中断言时状态未更新。
- **原因**：`useApiCall` 内部用 `setTimeout` 实现重试延迟，`setState` 在 macrotask 中执行。
- **方案**：在 `act()` 内 `await` 完整 Promise 链；或使用 `waitFor` 轮询。避免 `vi.useFakeTimers` 与 `act` 组合。
- **关联领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)
- **来源**：`.opencode/experiences/2026-06-08-react19-act-settimeout-test.md`

---

## React/Hooks {#react-hooks}

### lesson-006：useRef + useCallback 避免 stale closure

- **场景**：`useApiCall` hook 的 `execute` 需要调用外部 `fetcher`，依赖数组包含 `fetcher` 导致引用不稳定。
- **问题**：标准闭包陷阱——不列依赖 → stale closure，列依赖 → 引用不稳定影响子组件优化。
- **方案**：`fetcherRef = useRef(fetcher)` 在 render 阶段更新 `.current`，`execute = useCallback(fn, [])` 通过 `.current` 读取永远拿到最新值，引用稳定。
- **关联领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)
- **来源**：`.opencode/experiences/2026-06-08-useref-staleness-pattern.md`

### lesson-007：Callback → Promise 桥接丢失错误元数据

- **场景**：`scanAllStream` 回调 `onError` 只传字符串，`useApiCall` 桥接成 Promise 时失去 `status` 属性。
- **问题**：`isRetryable` 判断依赖 `error.status`，但 `reject(new Error(message))` 没有 status，导致 UI 层重试状态机永不激活。
- **原因**：设计回调接口时未预期下游需要结构化错误信息（Promise 桥接场景）。
- **方案**：回调传递结构化错误对象（含 `message` + `status` + `code`），桥接时保留元数据。设计回调接口时优先传递结构化对象而非纯字符串。
- **关联领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)
- **来源**：`.opencode/experiences/2026-06-08-callback-to-promise-status-loss.md`

---

## 构建/工具链 {#build-toolchain}

### lesson-008：tsup DTS 构建需显式配置 types: ["node"]

- **场景**：`packages/market-data/` 使用 tsup 构建，源码用 `setTimeout` 等 Node.js API。
- **问题**：DTS 构建 worker 不自动加载 `@types/node`，报 `TS2304: Cannot find name 'setTimeout'`。
- **原因**：tsup DTS worker 读取 tsconfig 但不自动推断类型包，需显式声明。
- **方案**：在包的 `tsconfig.json` 中 `compilerOptions.types: ["node"]`，确保 `@types/node` 在 devDependencies。
- **关联领域**：[架构总览](../architecture/system-overview.md)
- **来源**：`.opencode/experiences/2026-06-08-tsup-dts-types-node.md`

### lesson-009：worktree 合并后构建产物和未提交修改易丢失

- **场景**：worktree 中开发前端功能，合并到 main 后功能消失。
- **问题**：(1) 前端构建产物 `dist-public/` 不被 git 追踪，合并后忘记 `vite build`；(2) `git worktree remove --force` 丢弃了未提交的代码修改。
- **方案**：合并前检查 `git status` 未提交修改；合并后如果分支含 web 改动，执行 `vite build`；worktree 清理优先用 `git worktree remove` 无 `--force`。
- **关联领域**：[架构总览](../architecture/system-overview.md)
- **来源**：`.opencode/experiences/2026-06-08-worktree-merge-lost-changes.md`

---

## 架构/模式 {#architecture-patterns}

### lesson-010：基础设施层错误处理用装饰器模式

- **场景**：需要为 `DataSourcePlugin` 接口增加重试能力，已有多个消费者和插件实现。
- **问题**：改接口波及所有消费者；插件自行实现造成重复代码。
- **方案**：装饰器模式 `withRetry(plugin)` 不改接口、不侵入插件、消费者可选。当需要为已有接口增加通用横切关注点且不适合改接口时，装饰器是最小侵入方案。
- **关联领域**：[架构总览](../architecture/system-overview.md)
- **来源**：`.opencode/experiences/2026-06-08-decorator-retry-pattern.md`

### lesson-011：编排层 Phase 2.2 实施决策经验

- **场景**：实施编排层骨架时发现架构文档与实际有偏差。
- **关键决策**：(1) 交换 Phase 2.1/2.2 执行顺序（无依赖关系可并行或调整）；(2) 选 HTTP Client 而非 gRPC（不改已稳定模块）；(3) 安全扫描 CRITICAL 必须修复即使 stub 实现；(4) 代码审查不可跳过即使小修改。
- **核心教训**：proto 做契约 / 传输层按 Phase 适配；delta specs 归档前强制同步主 specs；安全扫描归档前强制运行。
- **关联领域**：[编排与AI](../INDEX.md#领域编排与-ai-orchestration)
- **来源**：`.opencode/experiences/2026-06-14-orchestrator-foundation-http-not-grpc.md`
