# @hon/edgeloop/shared-ui

前端共享 UI 组件库，为 Edgeloop 的多个前端应用（admin、dashboard、crypto）提供统一的可复用 hooks、工具函数和业务组件。

## 快速开始

```bash
# 安装依赖
pnpm --filter @hon/edgeloop/shared-ui install

# 运行测试
pnpm --filter @hon/edgeloop/shared-ui test

# 类型检查
pnpm --filter @hon/edgeloop/shared-ui typecheck
```

### 在应用中使用

```tsx
import { useApiCall, withRetry } from '@hon/edgeloop/shared-ui'
import { MarketSelector, ScanButton } from '@hon/edgeloop/shared-ui'
```

## API 概览

### Hooks

| 导出 | 说明 |
|------|------|
| `useApiCall<T>(fetcher, options?)` | 管理异步 API 调用的 loading / autoRetry / error / manualRetry 状态机 |

### 工具函数

| 导出 | 说明 |
|------|------|
| `withRetry<T>(fn, options?)` | 对可重试错误进行指数退避自动重试 |
| `sleep(ms)` | 延迟指定毫秒数后 resolve |
| `isRetryable(error)` | 判断错误是否可重试（TypeError / 5xx） |

### 组件

| 组件 | 说明 |
|------|------|
| `MarketSelector` | 数据源/交易所选择器，支持自定义选项和标题 |
| `RulePicker` | 规则选择器，从规则列表中多选（AND 组合扫描） |
| `ScanButton` | 扫描触发按钮，含自动重试状态指示 |
| `ScanResult` | 扫描结果展示面板（进度、匹配列表、错误、重试） |

### 类型

| 导出 | 说明 |
|------|------|
| `RuleMeta` | 规则元数据（id, name, description） |
| `MatchedSymbol` | 匹配的标的（symbol, name, interval, evidence） |
| `RetryOptions` | 重试配置（maxRetries, baseDelay） |
| `MarketOption` | 市场选择选项（value, label, desc） |

## 关联文档

- [共享 UI 组件库规范](../../../../openspec/changes/shared-ui-package/specs/shared--ui-kit/spec.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
