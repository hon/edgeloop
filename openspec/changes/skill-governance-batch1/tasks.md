## 1. docs-curator → knowledge-curator 改名

- [x] 1.1 重命名 agent 文件：`git mv .opencode/agent/docs-curator.md .opencode/agent/knowledge-curator.md`，修改文件内部 head frontmatter `description` 追加"轻型治理扫描"，body 中 `docs-curator` → `knowledge-curator`
- [x] 1.2 重命名 skill 目录：`git mv .opencode/skills/docs-curator .opencode/skills/knowledge-curator`，修改 `SKILL.md` frontmatter 的 `name: docs-curator` → `name: knowledge-curator`、`description` 改为"当"格式并追加轻型治理，body 中所有 `docs-curator` 引用替换为 `knowledge-curator`
- [x] 1.3 验证：`ls .opencode/agent/knowledge-curator.md .opencode/skills/knowledge-curator/SKILL.md` 均存在，旧路径不存在

## 2. 交叉引用更新（docs-curator → knowledge-curator）

- [x] 2.1 更新 `.opencode/agent/cto.md`：第 13 行 subagent 列表、第 28 行 subagent 表、第 37 行技能列表中的 `docs-curator` → `knowledge-curator`，追加 knowledge-curator 技能条目
- [x] 2.2 更新 `.opencode/skills/cto-orchestrate/SKILL.md`：Bug 流程阶段五（subagent 调用 + prompt）、功能流程阶段五（subagent 调用 + prompt）、完工报告中的 "Docs Curator" 标签 → "Knowledge Curator"
- [x] 2.3 更新 `openspec/specs/global/ai-coding-capability.md`：§2.1 Agent 表 knowledge-curator 行文件名路径、§2.2 Skill 表文件名路径 + 描述（追加"轻型治理扫描"）、§2.5 拓扑图 docs-curator → knowledge-curator、§3.3.5 缺口条目状态从"已完成"改为与实际情况一致、§5.1/§5.2 集成点引用
- [x] 2.4 更新 `openspec/specs/global/knowledge-layer.md`：§8.4 维护表格、§9 原则段落和所有维护操作描述中的 `docs-curator` → `knowledge-curator`
- [x] 2.5 更新 `openspec/specs/global/skill-governance.md`：§1.1 当前状态描述（移除"knowledge-curator 尚在开发中"，标注第一批已实施）

## 3. Skill frontmatter 补全（项目 Skill）

为 9 个项目自定义 Skill 补充 `category`、`status`、`created`、`updated` 字段：

- [x] 3.1 `arch-guardian/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-07`、`updated: 2026-06-18`
- [x] 3.2 `capability-bootstrap/SKILL.md`：追加 `category: code-scaffolding`、`status: active`、`created: 2026-06-11`、`updated: 2026-06-18`
- [x] 3.3 `code-reviewer/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-11`、`updated: 2026-06-18`
- [x] 3.4 `cto-orchestrate/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 3.5 `cto-progress/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-10`、`updated: 2026-06-18`
- [x] 3.6 `error-handling-guide/SKILL.md`：追加 `category: library-api-reference`、`status: active`、`created: 2026-06-11`、`updated: 2026-06-18`
- [x] 3.7 `knowledge-curator/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-16`、`updated: 2026-06-18`
- [x] 3.8 `security-scanner/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-11`、`updated: 2026-06-18`
- [x] 3.9 `test-quality/SKILL.md`：追加 `category: code-quality-review`、`status: active`、`created: 2026-06-11`、`updated: 2026-06-18`

## 4. Skill frontmatter 补全（OpenSpec Skill）

为 4 个 OpenSpec 标准 Skill 补充字段（保留其原有 frontmatter 结构）：

- [x] 4.1 `openspec-propose/SKILL.md`：追加 `category: code-scaffolding`、`status: active`、`created: unknown`、`updated: 2026-06-18`（不修改其 `license`/`compatibility`/`metadata` 字段）
- [x] 4.2 `openspec-apply-change/SKILL.md`：追加 `category: code-scaffolding`、`status: active`、`created: unknown`、`updated: 2026-06-18`
- [x] 4.3 `openspec-archive-change/SKILL.md`：追加 `category: code-scaffolding`、`status: active`、`created: unknown`、`updated: 2026-06-18`
- [x] 4.4 `openspec-explore/SKILL.md`：追加 `category: code-scaffolding`、`status: active`、`created: unknown`、`updated: 2026-06-18`

## 5. description 格式修正

- [x] 5.1 `arch-guardian/SKILL.md`：`description` 从 `"项目架构守护者 - 跨技术栈检查 Monorepo 依赖边界合规性、文档-代码结构同步、README 完整性"` 改为 `"当代码变更需要检查依赖边界合规性和文档-代码同步时使用"`
- [x] 5.2 `cto-progress/SKILL.md`：`description` 从 `"项目进度统计与展示。当 CTO agent 需要展示项目整体进度、变更状态、规范覆盖率时使用"` 改为 `"当需要展示项目整体进度、变更状态、规范覆盖率时使用"`
- [x] 5.3 `knowledge-curator/SKILL.md`：`description` 从 `"文档维护者 — 变更实施后自动同步 README、架构总览、知识层，捕获经验。code-reviewer 通过后由 CTO 调用。"` 改为 `"当代码变更实施完成后需要同步文档、维护知识层、捕获经验、执行轻型治理扫描时使用"`

## 6. `## Gotchas` 段补全

为 8 个缺失 Gotchas 段的 Skill 追加占位注释：

- [x] 6.1 `arch-guardian/SKILL.md`：在文件末尾（最后一个 `---` 或主要内容后）追加 `## Gotchas` + 占位注释
- [x] 6.2 `cto-progress/SKILL.md`：同 6.1
- [x] 6.3 `error-handling-guide/SKILL.md`：同 6.1
- [x] 6.4 `knowledge-curator/SKILL.md`：同 6.1
- [x] 6.5 `openspec-propose/SKILL.md`：同 6.1
- [x] 6.6 `openspec-apply-change/SKILL.md`：同 6.1
- [x] 6.7 `openspec-archive-change/SKILL.md`：同 6.1
- [x] 6.8 `openspec-explore/SKILL.md`：同 6.1

（已有等效段的 `cto-orchestrate`/`capability-bootstrap`/`code-reviewer`/`security-scanner`/`test-quality` 保持不变）

## 7. Lesson frontmatter 升级 — 行情数据域 (lessons 1-2)

- [x] 7.1 `lesson-001-node-fetch-proxy.md`：旧字段 `tags`/`date`/`importance`/`domain`/`related` 替换为 `topic: "proxy-connection"`、`gotcha: "Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理"`、`related_skills: ["error-handling-guide"]`、`domain: "market-data"`、`lesson_number: 1`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 7.2 `lesson-002-proxy-connection-reuse.md`：替换为 `topic: "proxy-connection"`、`gotcha: "HTTP CONNECT 代理隧道不复用导致频繁 ECONNRESET，扫描中断"`、`related_skills: ["error-handling-guide"]`、`domain: "market-data"`、`lesson_number: 2`、`created: 2026-06-08`、`updated: 2026-06-18`

## 8. Lesson frontmatter 升级 — 策略信号域 + 数据管道域 (lessons 3-4, 12-13)

- [x] 8.1 `lesson-003-network-retry-in-scanner.md`：替换为 `topic: "network-retry"`、`gotcha: "单合约网络错误不应终止整个扫描流程，单个合约失败应跳过并继续"`、`related_skills: ["error-handling-guide"]`、`domain: "strategy-signal"`、`lesson_number: 3`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 8.2 `lesson-004-external-api-smoke-test.md`：替换为 `topic: "integration-testing"`、`gotcha: "mock 测试通过 ≠ 真实环境能跑通，外部 API 集成必须有真实冒烟测试"`、`related_skills: ["test-quality"]`、`domain: "data-pipeline"`、`lesson_number: 4`、`created: 2026-06-13`、`updated: 2026-06-18`
- [x] 8.3 `lesson-012-duckdb-concurrent-pause-resume.md`：替换为 `topic: "duckdb-concurrency"`、`gotcha: "pause/resume 竞态导致两个 DuckDB 连接并发打开同一文件，索引损坏（DuckDB 单写入者模型）"`、`related_skills: ["cto-orchestrate"]`、`domain: "data-pipeline"`、`lesson_number: 12`、`created: 2026-06-16`、`updated: 2026-06-18`
- [x] 8.4 `lesson-013-tsup-clean-deletes-non-ts-files.md`：替换为 `topic: "build-tooling"`、`gotcha: "tsup clean: true 无差别删除 dist/，非 TS 静态资源需 onSuccess 钩子补回"`、`related_skills: []`、`domain: "data-pipeline"`、`lesson_number: 13`、`created: 2026-06-17`、`updated: 2026-06-18`

## 9. Lesson frontmatter 升级 — 编排与AI域 (lessons 5-7, 11)

- [x] 9.1 `lesson-005-react19-act-settimeout-test.md`：替换为 `topic: "react-testing"`、`gotcha: "React 19 中 act() 不自动 flush setTimeout，macrotask 状态需显式等待"`、`related_skills: ["test-quality"]`、`domain: "orchestration-ai"`、`lesson_number: 5`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 9.2 `lesson-006-useref-staleness-pattern.md`：替换为 `topic: "react-stale-closure"`、`gotcha: "useRef + useCallback 稳定回调引用 + 永远拿到最新值的标准模式"`、`related_skills: []`、`domain: "orchestration-ai"`、`lesson_number: 6`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 9.3 `lesson-007-callback-to-promise-status-loss.md`：替换为 `topic: "error-bridge"`、`gotcha: "回调到 Promise 桥接时，只传字符串导致 Promise 端结构化错误信息（status/headers）丢失"`、`related_skills: ["error-handling-guide"]`、`domain: "orchestration-ai"`、`lesson_number: 7`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 9.4 `lesson-011-orchestrator-foundation-http-not-grpc.md`：替换为 `topic: "orchestrator-design"`、`gotcha: "编排层 Phase 2.2：proto 做契约 / 传输层按 Phase 适配 / 安全扫描不可跳过"`、`related_skills: ["cto-orchestrate"]`、`domain: "orchestration-ai"`、`lesson_number: 11`、`created: 2026-06-14`、`updated: 2026-06-18`

## 10. Lesson frontmatter 升级 — 架构总览域 (lessons 8-10)

- [x] 10.1 `lesson-008-tsup-dts-types-node.md`：替换为 `topic: "build-tooling"`、`gotcha: "tsup DTS worker 不自动加载 @types/node，需显式配置 types: ['node']"`、`related_skills: []`、`domain: "architecture"`、`lesson_number: 8`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 10.2 `lesson-009-worktree-merge-lost-changes.md`：替换为 `topic: "worktree-safety"`、`gotcha: "git worktree remove --force 导致未提交代码永久丢失，合并前必须确认无未提交变更"`、`related_skills: ["cto-orchestrate"]`、`domain: "architecture"`、`lesson_number: 9`、`created: 2026-06-08`、`updated: 2026-06-18`
- [x] 10.3 `lesson-010-decorator-retry-pattern.md`：替换为 `topic: "error-handling-pattern"`、`gotcha: "基础设施层错误处理用装饰器模式：不改接口、不侵入插件、消费者可选的最小侵入方案"`、`related_skills: ["error-handling-guide"]`、`domain: "architecture"`、`lesson_number: 10`、`created: 2026-06-08`、`updated: 2026-06-18`

## 11. lesson-index.md 更新

- [x] 11.1 更新 `knowledge/lessons/lesson-index.md`：索引表追加 `topic` 列，每行填充对应 Lesson 的 topic 值

## 12. 最终验证

- [x] 12.1 运行 `git diff --stat` 确认所有变更文件符合预期（约 40 个文件）
- [x] 12.2 用 `grep -r "docs-curator" .opencode/ --include="*.md"` 和 `grep -r "docs-curator" openspec/ --include="*.md"` 确认无残留引用（skill-governance.md §11 的路线图说明文字可保留）
- [x] 12.3 用 `grep "category:" .opencode/skills/*/SKILL.md | wc -l` 确认 13 个 Skill 均有 category
- [x] 12.4 用 `grep "topic:" knowledge/lessons/lesson-*.md | wc -l` 确认 13 条 Lesson 均有 topic
- [x] 12.5 用 `grep "## Gotchas" .opencode/skills/*/SKILL.md | wc -l` 确认 13 个 Skill 均有 Gotchas 段
