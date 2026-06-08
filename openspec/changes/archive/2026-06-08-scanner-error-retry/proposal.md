## Why

Scanner UI 当前只在 API 调用失败时展示静态错误信息，缺乏自动恢复能力和用户交互。网络抖动或服务器短暂不可用时，用户只能手动重试整个操作，体验不流畅。需要增加系统自动重试（指数退避）和用户手动重试能力。

## What Changes

- 新增 `withRetry` 工具函数，在 API 层对可重试错误（网络错误、5xx）自动进行指数退避重试
- 新增 `useApiCall` hook，管理 API 调用的 loading / auto-retrying / manual-retry / success 全生命周期状态
- `handleFetch` 内部使用 `withRetry`，`fetchRules`、`scanAll` 自动获得重试能力
- `scanAllStream` 的 HTTP 连接建立阶段使用 `withRetry`
- `ScanResult` 组件增加自动重试进度显示和手动重试按钮
- `ScanButton` 组件在自动重试阶段显示重试进度文字
- `App.tsx` 使用 `useApiCall` 管理规则加载和扫描调用的状态

## Capabilities

### New Capabilities
- `scanner-error-retry`: Scanner UI 错误处理与重试能力，包括 API 层自动重试、状态管理 hook、组件级重试 UI

### Modified Capabilities

（无，不改变现有接口行为）

## Impact

- `apps/scanner/web/src/api/scan.ts` — 新增 `withRetry`/`isRetryable`/`sleep`；`handleFetch` 和 `scanAllStream` 使用 `withRetry`
- `apps/scanner/web/src/hooks/useApiCall.ts` — 新建 hook 文件
- `apps/scanner/web/src/types.ts` — 新增 `RetryOptions` 接口
- `apps/scanner/web/src/App.tsx` — 集成 `useApiCall`
- `apps/scanner/web/src/components/ScanResult.tsx` — 新增重试按钮
- `apps/scanner/web/src/components/ScanButton.tsx` — 显示重试进度
- `apps/scanner/web/src/App.css` — 新增重试按钮样式
- 新增对应的测试文件/测试用例
