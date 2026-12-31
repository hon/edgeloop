---
name: arch-guardian
description: 当代码变更需要检查依赖边界合规性和文档-代码同步时使用
category: code-quality-review
status: active
created: 2026-06-07
updated: 2026-12-29
---

# 架构守护者 Skill

加载技能后，按以下流程执行。从 `.opencode/skills/arch-guardian/arch-guardian.json` 读取规则配置。

## 1. 读取配置

```json
{
  "layers": [...],    // 项目分层结构
  "rules": [...],     // 边界规则
  "docSync": {...},   // 文档-代码同步规则
  "techStacks": {...} // 各技术栈检测配置
}
```

## 2. 确定检查范围

- 如果用户指定了文件或目录（如 `/arch-guardian check src/foo.ts`），只检查指定范围
- 如果用户说"检查当前改动"，用 `git diff --name-only` 获取变更文件列表
- 如果没指定，检查整个项目（但聚焦于 src/ 和 packages/ 等有效代码目录）

## 3. 执行检查（四层递进）

### 第一层～第三层：边界规则检查

通用导入扫描、技术栈专用工具调用、架构级分析（知识图谱交叉验证）。详细规则见 `references/boundary-rules.md`。

### 第四层：文档-代码结构同步

检查 openspec specs、README.md、inventory.json 与实际 src/ 代码目录是否同步。详细规则见 `references/doc-sync-rules.md`。

## 4. 输出报告

```
## 架构检查报告

### ERROR (N 项)
| 文件 | 行 | 违规规则 | 说明 |
|---|---|---|---|

### WARN (N 项)
| 文件 | 行 | 违规规则 | 说明 |
|---|---|---|---|

### DOC_SYNC (N 项) — 文档-代码同步问题
| 类型 | 目标 | 规则 | 说明 |
|------|------|------|------|
| orphan-spec | openspec/specs/xxx/ | orphan-specs | spec 无对应代码 |

### LEGACY_WARN (N 项)
来自知识图谱发现的已存在的架构债务，不阻塞但建议逐步清理。

### 通过检查
- 扫描 N 个文件
- 各层的引用统计
- 文档-代码同步：N 个 spec / N 个包 / N 个 README
```

## 5. 规则维护

当用户需要更新规则时，直接编辑 `.opencode/skills/arch-guardian/arch-guardian.json`：

```bash
# 添加新技术栈示例
techStacks: {
  "rust": {
    "extensions": [".rs"],
    "importPatterns": ["(?:use|mod)\\s+([a-zA-Z0-9_:]+)"],
    "tools": [{
      "name": "cargo-license",
      "command": "cargo deny check bans",
      "optional": true
    }]
  }
}
```

改完后立即生效，下次 `/arch-guardian` 使用新配置。

## Gotchas

- 分层违规可能被 arch-guardian 自动检测。修复模式：下层暴露 HTTP API → 上层通过 HTTP client 调用，避免编译时依赖（from lesson-020）
- 模块迁移到新层级后必须清理旧依赖——即使只有一个 import 违反依赖规则也应修复，依赖规则没有"少量豁免"（from lesson-020）
- JSON state 文件与持久化层（DB）并行作为"进度真相源"会自然漂移——状态决策应从 DB 派生，JSON 只作展示缓存。`DbWriter` 接口的 `getMaxTimestamp` 从 PG 查询真相，替换 `state.getLastTimestamp`（from lesson-021）
- 新增一个数据源不止是写 adapter + fetcher。必须跨 6 个文件连锁注册：barrel export / orchestrator 注册 / .env 开关 / tsup 复制 Python 脚本 / 配置块 / Python NULL 字节清理。缺任何一步，admin 后台看不到该源或同步直接报错（from lesson-030）
- 每个功能 ≠ 独立进程。在 services/ 下新建目录前必须过三问：独立扩缩容/独立部署节奏/进程级故障隔离。三问皆否时归入已有聚合服务，禁止 nanoservice 反模式（from lesson-033）
- workspace 子包 `package.json` 的 `name` 必须是合法两段式 scoped（`@hon/edgeloop-<name>`）；`@hon/edgeloop/<name>` 非法——pnpm 只能链接成 `node_modules/@hon/edgeloop/<name>` 嵌套目录，Node ESM / Vite / Vitest 会按「包 `@hon/edgeloop` + 子路径 `<name>`」解析并报 `ERR_UNSUPPORTED_DIR_IMPORT` / `Cannot find package`（from lesson-050）
- 基础类型包不得反向依赖框架类型：`shared/core-types` 里 `declare module` 未声明依赖的第三方类型会导致 tsup DTS 失败、下游 TS7016 连锁；`FastifyRequest.user` 增强唯一归属 `shared/auth/src/middleware.ts`（from lesson-051）

## 参考文件

以下文件包含详细内容，模型在需要时自行读取：

| 文件 | 用途 |
|------|------|
| `references/boundary-rules.md` | 13 条边界规则详细定义与三层检查流程 |
| `references/doc-sync-rules.md` | 文档-代码结构同步规则（spec↔code↔README↔inventory） |
