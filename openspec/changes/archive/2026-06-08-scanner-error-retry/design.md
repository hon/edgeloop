## Context

Scanner UI 当前只在 API 调用失败时展示静态错误信息（`ScanResult` 的 error 状态），缺乏自动恢复和用户交互能力。`App.tsx` 使用 `useState` 管理 error state，API 调用失败后只能由用户重新点击"开始扫描"重试。

新增 `withRetry` 工具函数和 `useApiCall` hook，实现三层重试架构：API 层自动重试 → 状态管理层跟踪生命周期 → 组件层渲染重试 UI。

详细设计参见 `openspec/specs/scanner-error-retry/spec.md`。

## Goals / Non-Goals

**Goals:**
- API 层对幂等操作（GET `fetchRules`、POST `scanAll`/`scanAllStream`）自动进行指数退避重试
- 自动重试过程用户可见（进度显示），不给"卡死"的感觉
- 自动重试耗尽后，用户可通过 UI 按钮手动重试（fresh start）
- 在现有代码风格上扩展（工具函数 + hook），不引入额外依赖

**Non-Goals:**
- 不实现 SSE 流中断后自动重连（流建立后中断意味着部分已扫描，重连会导致重复）
- 不实现请求超时（`AbortController`）— 后续迭代
- 不引入外部状态管理库
- 不改变现有 API 签名和行为

## Decisions

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 重试架构 | 三层分离（工具 → hook → 组件） | 全在组件层 / 全在 API 层 | API 层的 `withRetry` 覆盖基础自动重试，hook 层分离状态管理关注点，组件层只负责渲染 |
| 重试策略配置 | `RetryOptions` 接口，每层可配置 | 全局常量 | `fetchRules`（轻量请求）可用 `maxRetries: 3`，`scanAll`（重量操作）可用 `maxRetries: 2`，灵活适配 |
| 错误分类 | 内置 `isRetryable`：TypeError + 5xx 可重试，4xx 不可重试 | 让调用方自定义 | 简化使用，常见场景开箱即用 |
| SSE 重试 | 仅 HTTP 连接阶段重试，流建立后不重试 | 完全重试 / 完全不重试 | 连接阶段 5xx 可重试（幂等），流中意外断开不自动重连以避免重复扫描 |
| Hook stale closure | 使用 ref 持有最新 fetcher | 依赖数组 | 避免 App.tsx 每次渲染新建箭头函数导致 execute 频繁重建 |
| 手动重试语义 | fresh start（重置计数器，重新获得自动重试能力） | 仅重试一次 | 与用户预期一致——"重试"应像首次操作一样完整 |

## Risks / Trade-offs

- **[重复代码]** `useApiCall` hook 内联了 `isRetryable` 判断逻辑（与 API 层的 `isRetryable` 函数重复）→ 可接受，hook 不自引用 API 层，保持独立性
- **[测试复杂度]** `handleFetch` 和 `scanAllStream` 使用 `globalThis.fetch` mock 测试与 MSW 服务器可能冲突 → 使用 `vi.stubGlobal`/`vi.unstubAllGlobals` 隔离
- **[性能]** 自动重试增加额外延迟 → 指数退避策略确保最小服务端压力，默认 `maxRetries: 2` 总延迟不超过 3s
