# @hon/edgeloop/scanner（已废弃）

> ⚠️ Scanner 已迁移至 [`@hon/edgeloop/service-scanner`](../../services/scanner/)（`src/services/scanner/`）。
>
> 本包作为过渡别名继续存在，引用 `@hon/edgeloop/service-scanner`。
> 请将 import 语句改为新包名，本过渡包将在后续版本中移除。

## 迁移指南

```diff
- import { performScan } from '@hon/edgeloop/scanner'
+ import { performScan } from '@hon/edgeloop/service-scanner'
```

API 契约完全不变，仅包名和目录位置变更。

## 关联文档

- [系统架构总览](../../../openspec/specs/global/architecture-overview.md) v8
- [Scanner 迁移规范](../../../openspec/changes/add-services-layer/specs/services--scanner--migration/spec.md)
