## 1. 重命名 spec 目录（第一批：market-interface 模块）

上下文：将 market-interface 相关的 spec 目录按 `{module}--{name}` 规约重命名。

```bash
# 重命名
mv openspec/specs/tickflow-plugin openspec/specs/market-interface--tickflow-plugin
mv openspec/specs/okx-plugin openspec/specs/market-interface--okx-plugin
mv openspec/specs/market-data openspec/specs/market-interface--data
```

验证：
```bash
ls -d openspec/specs/market-interface--*
# 应显示三个目录
openspec list --specs | grep market-interface
# 应显示 market-interface--tickflow-plugin 等
```

- [x] 1.1 重命名 tickflow-plugin → market-interface--tickflow-plugin
- [x] 1.2 重命名 okx-plugin → market-interface--okx-plugin
- [x] 1.3 重命名 market-data → market-interface--data

## 2. 重命名 spec 目录（第二批：strategy-signal 模块）

上下文：将 strategy-signal/scanner 相关的 spec 目录重命名。

```bash
mv openspec/specs/scanner openspec/specs/strategy-signal--scanner
mv openspec/specs/bollinger openspec/specs/strategy-signal--scanner--bollinger
mv openspec/specs/macd openspec/specs/strategy-signal--scanner--macd
mv openspec/specs/rsi openspec/specs/strategy-signal--scanner--rsi
mv openspec/specs/stochastic openspec/specs/strategy-signal--scanner--stochastic
mv openspec/specs/scanner-error-retry openspec/specs/strategy-signal--scanner--error-retry
mv openspec/specs/scanner-scan-progress openspec/specs/strategy-signal--scanner--scan-progress
```

验证：
```bash
ls -d openspec/specs/strategy-signal--*
openspec list --specs | grep strategy-signal
```

- [x] 2.1 重命名 scanner → strategy-signal--scanner
- [x] 2.2 重命名 bollinger → strategy-signal--scanner--bollinger
- [x] 2.3 重命名 macd → strategy-signal--scanner--macd
- [x] 2.4 重命名 rsi → strategy-signal--scanner--rsi
- [x] 2.5 重命名 stochastic → strategy-signal--scanner--stochastic
- [x] 2.6 重命名 scanner-error-retry → strategy-signal--scanner--error-retry
- [x] 2.7 重命名 scanner-scan-progress → strategy-signal--scanner--scan-progress

## 3. 重命名 spec 目录（第三批：data-storage / apps / shared）

上下文：剩余模块的 spec 目录重命名。

```bash
mv openspec/specs/auto-sync openspec/specs/data-storage--sync-engine--auto-sync
mv openspec/specs/sync-pagination openspec/specs/data-storage--sync-engine--pagination
mv openspec/specs/sync-symbol-filter openspec/specs/data-storage--sync-engine--symbol-filter
mv openspec/specs/scanner-ui openspec/specs/apps--dashboard--scanner-ui
mv openspec/specs/data-types openspec/specs/shared--core-types
mv openspec/specs/error-handling openspec/specs/shared--error-handling
```

验证：
```bash
ls -d openspec/specs/data-storage--* openspec/specs/apps--* openspec/specs/shared--*
openspec list --specs | grep -E "data-storage|apps|shared"
```

- [x] 3.1 重命名 auto-sync → data-storage--sync-engine--auto-sync
- [x] 3.2 重命名 sync-pagination → data-storage--sync-engine--pagination
- [x] 3.3 重命名 sync-symbol-filter → data-storage--sync-engine--symbol-filter
- [x] 3.4 重命名 scanner-ui → apps--dashboard--scanner-ui
- [x] 3.5 重命名 data-types → shared--core-types
- [x] 3.6 重命名 error-handling → shared--error-handling

## 4. 转换 local-market-data-sync.md 为目录格式

上下文：该文件是单文件 spec，需要转为 `dir/spec.md` 结构与命名规约对齐。

```bash
mkdir openspec/specs/data-storage--sync-engine--local-sync
mv openspec/specs/local-market-data-sync.md openspec/specs/data-storage--sync-engine--local-sync/spec.md
```

验证：
```bash
openspec list --specs | grep local-sync
cat openspec/specs/data-storage--sync-engine--local-sync/spec.md | head -3
```

- [x] 4.1 创建目录并移动文件

## 5. 更新内部交叉引用

上下文：scanner/spec.md 引用了 4 个旧 spec 路径，infrastructure/spec.md 引用了 1 个旧路径。

编辑 `openspec/specs/strategy-signal--scanner/spec.md`（原 scanner/spec.md）：
- `specs/rsi/spec.md` → `specs/strategy-signal--scanner--rsi/spec.md`
- `specs/macd/spec.md` → `specs/strategy-signal--scanner--macd/spec.md`
- `specs/bollinger/spec.md` → `specs/strategy-signal--scanner--bollinger/spec.md`
- `specs/stochastic/spec.md` → `specs/strategy-signal--scanner--stochastic/spec.md`

编辑 `openspec/specs/infrastructure/spec.md`：
- `openspec/specs/data-types/spec.md` → `openspec/specs/shared--core-types/spec.md`

验证：
```bash
# 确认不再有旧路径引用
grep -n "specs/rsi/spec\|specs/macd/spec\|specs/bollinger/spec\|specs/stochastic/spec\|specs/data-types/spec" openspec/specs/strategy-signal--scanner/spec.md openspec/specs/infrastructure/spec.md
# 应无输出
```

- [x] 5.1 更新 scanner/spec.md 中 4 处路径引用
- [x] 5.2 更新 infrastructure/spec.md 中 1 处路径引用

## 6. 固化命名规约到项目配置

上下文：在 AGENTS.md 的「约定规范」中添加命名规约，在 openspec/config.yaml 的 context 中添加规约说明。

编辑 `AGENTS.md`，在「约定规范/目录与命名规范」下新增段落：

```markdown
### Spec 命名规约
`openspec/specs/` 下的 spec 名称使用 `{module}--{submodule}--{name}` 前缀规约与 `src/` 模块层级对齐：
- `market-interface--{name}` → `src/market-interface/`
- `strategy-signal--scanner--{name}` → `src/strategy-signal/scanner/`
- `data-storage--sync-engine--{name}` → `src/data-storage/sync-engine/`
- `apps--dashboard--{name}` → `src/apps/dashboard/`
- `shared--{name}` → `src/shared/`
- 跨模块/全局性 spec 不使用前缀（如 `architecture-overview.md`）
- 分隔符 `--`（双横线），最多 3 段
```

编辑 `openspec/config.yaml`，在 `context` 中添加：
```yaml
context: |
  ...
  Spec naming convention: openspec/specs/ uses {module}--{submodule}--{name} prefixes
  to align with src/ hierarchy. E.g., tickflow-plugin → market-interface--tickflow-plugin.
```

验证：
```bash
grep -A5 "Spec 命名规约" AGENTS.md
grep "naming convention" openspec/config.yaml
```

- [x] 6.1 更新 AGENTS.md 添加 Spec 命名规约
- [x] 6.2 更新 openspec/config.yaml 添加规约 context

## 7. 最终验证

上下文：确认所有重命名生效，openspec CLI 功能正常。

```bash
# 列出所有 spec
openspec list --specs

# 验证几个关键 spec 可正常查看
openspec show strategy-signal--scanner --no-interactive
openspec show market-interface--tickflow-plugin --no-interactive
openspec show shared--core-types --no-interactive

# 确认无残留旧目录
ls openspec/specs/ | grep -vE '^(_|ai-coding|architecture|frontend|infrastructure|project-data|market-interface|strategy-signal|data-storage|apps|shared)'
# 应只显示跨模块文件
```

- [x] 7.1 运行最终验证

## 自检清单

- [x] 所有旧 spec 路径不再被引用
- [x] `openspec list --specs` 输出完整无遗漏
- [x] 跨模块 spec（infrastructure、project-data-layout 等）保持不变
- [x] AGENTS.md 规约已添加
- [x] openspec/config.yaml 已更新
