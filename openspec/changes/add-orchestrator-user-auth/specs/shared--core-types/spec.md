# 共享类型规范 — Delta Spec

> Baseline: `openspec/specs/shared--core-types/spec.md`

## ADDED Requirements

### Requirement: UserRole 联合类型

系统 SHALL 在 `shared/core-types/` 中定义 `UserRole` 类型，取值为 `'admin' | 'trader' | 'analyst' | 'user'`。所有层通过 import 此类型获得一致的角色定义。

详见 `shared--core-types--user/spec.md`。

#### Scenario: UserRole 仅允许四个值
- **WHEN** TypeScript 编译检查
- **THEN** 仅 `'admin'`、`'trader'`、`'analyst'`、`'user'` 可赋值给 `UserRole`

### Requirement: User 接口导出

`@hon/edgeloop/types` SHALL 从入口 `index.ts` 导出 `User` 接口。

详见 `shared--core-types--user/spec.md`。

#### Scenario: 导入 User 类型
- **WHEN** `import { User } from '@hon/edgeloop/types'`
- **THEN** 类型可正常使用

### Requirement: JwtPayload 接口导出

`@hon/edgeloop/types` SHALL 从入口 `index.ts` 导出 `JwtPayload` 接口。

详见 `shared--core-types--user/spec.md`。

#### Scenario: 导入 JwtPayload 类型
- **WHEN** `import { JwtPayload } from '@hon/edgeloop/types'`
- **THEN** 类型可正常使用
