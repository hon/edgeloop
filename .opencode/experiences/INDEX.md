# 项目经验仓库

## 为什么要有 experiences

在开发过程中反复遇到的问题、踩过的坑、验证过的模式，不应该留在个人的短期记忆中，也不应该分散在 git log 或对话记录里。experiences 是项目级的长时记忆，让每个会话都能继承之前积累的工程智慧，避免重复犯同样的错误。

## 为什么放在 `.opencode/experiences/`

- 在 `AGENTS.md` 的感知范围内，默认会被加载
- 不与 `openspec/specs/`（设计文档）、`.opencode/skills/`（流程）混淆，关注点分离
- 独立，一条经验可被多个 skill 引用
- 放在 git 仓库中，可版本控制、可 Review、可共享

## 格式约定

每条经验一个 `.md` 文件，文件名格式：`YYYY-MM-short-description.md`

### frontmatter 字段

| 字段 | 必填 | 说明 |
|------|------|------|
| `tags` | 是 | 标签列表，用于检索和分类 |
| `related` | 否 | 关联的包路径、文件路径或 skill 名称 |
| `date` | 是 | 记录日期 `YYYY-MM-DD` |
| `importance` | 是 | `high` / `medium` / `low` |

### 内容结构

```markdown
---
tags: [tag1, tag2]
related: [packages/xxx, .opencode/skills/xxx]
date: YYYY-MM-DD
importance: high
---

# 标题：用一句话概括经验

## 上下文
在什么场景下遇到的问题？当时的背景和条件是什么？

## 问题/现象
具体发生了什么？错误信息、异常行为、性能瓶颈是什么？

## 根因分析
为什么会出现这个问题？根本原因是什么？

## 结论/方案
最终怎么解决的？采用了什么方案？为什么选这个方案？

## 相关参考
- 链接到相关代码文件、设计文档、外部资料
```

## 经验捕获

### 什么值得记录

| 场景 | 示例 | 是否记录 |
|------|------|---------|
| 修了一个非显而易见的 bug | 某种 API 的返回格式与文档不符 | ✅ |
| 发现一个模式或技巧 | RxJS bufferTime 比 throttleTime 更适合行情推送 | ✅ |
| 做了影响面大的设计决策 | 为什么选 Fastify 不选 Express | ✅ |
| 纯语法或拼写修正 | 忘了加分号、改了个变量名 | ❌ |
| 单纯的配置修正 | 改了端口号 | ❌ |

### 什么时候问

- **深度开发 / 复杂调试中** → 不打断，我自行记住，结束后统一整理询问
- **工作流自然断点**（提交前、归档前、会话结束前）→ 回顾性捕获

## 升格机制

当一条经验被识别为**第二次（及以上）遇到同一话题**时，主动询问是否升格为 skill。

升格的含义：将经验中的**核心原则**提炼后嵌入对应 skill 的流程或注意事项中，而非整篇复制。

**升格必须使用 `writing-skills` skill 执行**，确保 skill 格式规范、测试完备。

升格后原经验文件保留，作为详细参考。

### 已升格记录

| 升格日期 | 原始经验 | 升格为 |
|----------|---------|--------|
| 2026-06-11 | `decorator-retry-pattern` + `callback-to-promise-status-loss` + `network-retry-in-scanner` | `skills/error-handling-guide/` |

## 标签索引

### architecture / design-pattern

- [装饰器模式用于基础设施层错误处理](./2026-06-08-decorator-retry-pattern.md)
  - `tags: [error-handling, decorator, retry, pattern, infrastructure, design]`
  - 教训：不改已有接口，用 `withRetry(plugin)` 装饰器为 DataSourcePlugin 增加重试能力

### build / tsup

- [tsup DTS 构建需要 tsconfig 中显式配置 types: ["node"]](./2026-06-08-tsup-dts-types-node.md)
  - `tags: [tsup, dts, build, typescript, node, types]`
  - 教训：即使安装了 @types/node，tsup DTS worker 也不会自动加载，需在 tsconfig 中显式声明

### callback / promise

- [Callback → Promise 桥接时错误状态码信息丢失](./2026-06-08-callback-to-promise-status-loss.md)
  - `tags: [callback, promise, error-handling, status-code, bridge]`
  - 教训：设计回调接口时，应传递结构化错误对象而非纯字符串，以便下游 Promise 桥接时保留元数据

### react / hooks

- [useRef + useCallback 避免 stale closure 的模式](./2026-06-08-useref-staleness-pattern.md)
  - `tags: [react, hooks, useRef, closure, stale-closure, useCallback]`
  - 教训：`useRef` + 空依赖 `useCallback` 是保持引用稳定同时避免 stale closure 的标准模式

### react / testing

- [React 19 中 act() 不 flush setTimeout 的 macrotask 状态更新](./2026-06-08-react19-act-settimeout-test.md)
  - `tags: [react, testing, act, setTimeout, vitest, react-19, test]`
  - 教训：React 19 的 `act()` 不再自动 flush `setTimeout` 的 macrotask 更新，测试需显式 `await async` 操作

### git / worktree

- [worktree 合并到主分支后，构建产物和未提交修改容易丢失](./2026-06-08-worktree-merge-lost-changes.md)
  - `tags: [worktree, git, merge, build, frontend]`
  - 教训：合并前检查未提交修改；合并后重建前端

### testing / integration-test

- [与外部 API 交互必须用真实数据验证连通性和格式](./2026-06-13-external-api-smoke-test.md)
  - `tags: [testing, integration-test, external-api, pytdx, data-sync]`
  - 教训：mock 测试通过 ≠ 真实环境能跑通。与外部 API 交互的代码，必须至少有一条冒烟测试实际调用真实服务验证连通性和数据格式

### orchestrator / architecture / security

- [Phase 2.2 编排层骨架与共享基础设施建设经验](./2026-06-14-orchestrator-foundation-http-not-grpc.md)
  - `tags: [orchestrator, architecture, http, grpc, phase-planning, security, review]`
  - 教训：Phase 顺序可基于依赖分析调整（2.2 早于 2.1 执行）；传输层可低于接口契约（proto 先行、HTTP 过渡、gRPC 后上）；安全扫描标注的 CRITICAL 必须修复；代码审查不可跳过即使小修改

### network / proxy

- [Node.js 原生 fetch 不支持 https_proxy 环境变量](./2026-06-08-node-fetch-proxy-env.md)
  - `tags: [network, proxy, fetch, nodejs, dns, okx]`
  - 教训：Node 内置 fetch 不走系统代理，需手动实现 CONNECT 隧道；测试中需通过 `ORIGINAL_FETCH` 区分原生 fetch 和 mock
- [扫描过程中瞬态网络错误应重试而非直接失败](./2026-06-08-network-retry-in-scanner.md)
  - `tags: [scanner, network, retry, TLS, proxy, okx]`
  - 教训：`fetchWithRetry` 不仅应重试 429 限流，还应重试 TLS 握手失败等瞬态网络错误，确保扫描不因单次网络波动中断
- [HTTP CONNECT 代理隧道应复用连接而非每次新建](./2026-06-08-proxy-connection-reuse.md)
  - `tags: [network, proxy, keep-alive, okx, scanner, TLS, performance]`
  - 教训：手动实现 CONNECT 隧道时务必复用连接，否则扫描 200+ 合约产生数百条独立 TCP+TLS 连接，触发 ECONNRESET
