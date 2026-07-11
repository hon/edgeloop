## 1. 修复端口冲突

- [ ] 1.1 将 `src/apps/a-shares/server/src/index.ts` 的默认端口从 3003 改为 3004：`A_SHARES_SERVER_PORT || 3004`
- [ ] 1.2 将 `src/services/scanner/server/index.ts` 的 env var 从 `PORT` 改为 `SCANNER_PORT`：`process.env.SCANNER_PORT || 3000`
- [ ] 1.3 将 `src/ai-orchestrator/server/src/index.ts` 的 env var 从 `PORT` 改为 `ORCHESTRATOR_PORT`：`process.env.ORCHESTRATOR_PORT || 4000`

## 2. 验证

- [ ] 2.1 确认没有其他代码引用 `SCANNER_URL` 以外的 scanner 端口配置
- [ ] 2.2 确认 TSDoc 注释中的示例命令与环境变量名一致
- [ ] 2.3 确认 TypeScript 编译通过（`pnpm -r build` 或各 affected package 编译）
