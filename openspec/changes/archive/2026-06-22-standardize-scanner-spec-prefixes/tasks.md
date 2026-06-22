## 1. 重命名 apps/scanner 相关 spec（4 个）

- [x] 1.1 `git mv openspec/specs/strategy-signal--scanner openspec/specs/apps--scanner`
- [x] 1.2 `git mv openspec/specs/strategy-signal--scanner--scan-progress openspec/specs/apps--scanner--scan-progress`
- [x] 1.3 `git mv openspec/specs/strategy-signal--scanner--error-retry openspec/specs/apps--scanner--error-retry`
- [x] 1.4 `git mv openspec/specs/strategy-signal--scanner--observability openspec/specs/apps--scanner--observability`

## 2. 重命名 strategy-runner 相关 spec（4 个）

- [x] 2.1 `git mv openspec/specs/strategy-signal--scanner--rsi openspec/specs/strategy-signal--strategy-runner--rsi`
- [x] 2.2 `git mv openspec/specs/strategy-signal--scanner--macd openspec/specs/strategy-signal--strategy-runner--macd`
- [x] 2.3 `git mv openspec/specs/strategy-signal--scanner--bollinger openspec/specs/strategy-signal--strategy-runner--bollinger`
- [x] 2.4 `git mv openspec/specs/strategy-signal--scanner--stochastic openspec/specs/strategy-signal--strategy-runner--stochastic`

## 3. 更新主 spec 的内部引用

- [x] 3.1 在 `apps--scanner/spec.md` 中：删除文件顶部的过时 banner（fix-scanner-boundary-violation 引用）
- [x] 3.2 在 `apps--scanner/spec.md` 中：将第 115-118 行对 `strategy-signal--scanner--rsi/macd/bollinger/stochastic` 的引用更新为 `strategy-signal--strategy-runner--rsi/--macd/--bollinger/--stochastic`
- [x] 3.3 确认 `apps--scanner/spec.md` 中其他内部引用（如路径描述）已同步

## 4. 更新外部引用

- [x] 4.1 更新 `AGENTS.md`：将 `strategy-signal--scanner--{name}` 行拆分为 `apps--scanner--{name}` 和 `strategy-signal--strategy-runner--{name}`
- [x] 4.2 更新 `src/apps/scanner/README.md`：将 spec 链接从 `strategy-signal--scanner/spec.md` 改为 `apps--scanner/spec.md`
- [x] 4.3 更新 `src/apps/dashboard/web/README.md`：将 spec 链接从 `strategy-signal--scanner/spec.md` 改为 `apps--scanner/spec.md`
- [x] 4.4 更新 `src/shared/proto/README.md`：将 spec 链接从 `strategy-signal--scanner/spec.md` 改为 `apps--scanner/spec.md`
- [x] 4.5 更新 `knowledge/INDEX.md`：将 `strategy-signal--scanner--*` 引用拆分为 `apps--scanner--*` 和 `strategy-signal--strategy-runner--*`；删除对不存在 changes 路径 `fix-scanner-boundary-violation` 的引用

## 5. 验证

- [x] 5.1 确认所有 8 个旧 spec 目录已不存在：`ls openspec/specs/strategy-signal--scanner* 2>&1` 应全部返回 not found
- [x] 5.2 确认所有 8 个新 spec 目录已就位：`ls -d openspec/specs/apps--scanner* openspec/specs/strategy-signal--strategy-runner--*`
- [x] 5.3 确认无残留的旧路径引用：`grep -r "strategy-signal--scanner" openspec/specs/ --include="*.md"`（排除 archive/ 和当前 change/）
- [x] 5.4 运行 openspec status 验证 spec 变更一致性
