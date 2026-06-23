# Scanner 应用层规范（delta）

## REMOVED Requirements

### Requirement：Scanner server 代码位于 apps/scanner/
**Reason**：Scanner 后端服务迁移至 `src/services/scanner/`，作为共享服务层的一部分。
**Migration**：使用新包名 `@hon/edgeloop/service-scanner`（代码位置 `src/services/scanner/`）。过渡期可通过旧包名 `@hon/edgeloop/scanner` 引用（过渡别名包）。

## MODIFIED Requirements

### Requirement：Scanner 目录结构
`src/apps/scanner/` SHALL 仅保留过渡别名包，其内容为：

```
src/apps/scanner/
├── package.json    ← name: "@hon/edgeloop/scanner"，依赖 "@hon/edgeloop/service-scanner": "workspace:*"
└── README.md      ← 说明已迁移，指向新位置
```

所有原 `server/` 目录下的源文件、构建配置文件 SHALL 移除。

#### Scenario：旧目录不包含服务端代码
- **WHEN** 检查 `src/apps/scanner/` 目录
- **THEN** 不存在 `server/` 子目录
- **AND** 不存在 `tsup.config.ts`、`vitest.config.ts`、`tsconfig.json`
