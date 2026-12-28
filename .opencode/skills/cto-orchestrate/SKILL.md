---
name: cto-orchestrate
description: 当用户提出功能需求、改动请求、新功能想法或报告 Bug 时使用。CTO 必须先加载本 skill 判断路径，再决定走功能开发流程还是 Bug 修复流程。
category: code-quality-review
status: active
created: 2026-06-08
updated: 2026-06-24
---

# CTO 工作流编排

## 入口：强制触发

**用户提出任何功能需求或报告 Bug，必须先加载本 skill，执行阶段〇判断，再走对应路径。**

触发条件（一条即触发）：
- 用户说“加/改/实现/增加一个功能”
- 用户说“创建一个 X”
- 用户提出任何新需求或改动请求
- 用户开始描述一个要构建的东西
- 用户说“修复/修一个 Bug / 出错了 / 报错了 / XX 不工作了”

> 违反此规则：不加载本 skill 就直接动手，视为违规。即使需求看起来再简单，也必须先加载判断路径。

---

## 阶段〇：记忆加载（跨会话上下文）

在开始任何工作之前（阶段〇之前），先加载跨会话记忆：

1. 使用 `claude_mem_search` 搜索当前需求相关的关键词
   - 如果用户提到具体功能名（如"数据源插件"），搜索该名称
   - 如果用户提到包名（如 `market-data`），搜索该包名
   - 如果用户说"之前讨论过"，搜索相关话题关键词
2. 搜索 `"change"` 或 `"propose"` 获取最近变更列表
3. 加载 `knowledge/INDEX.md` 获取全域领域上下文（5 个业务域的核心 Specs、数据流、已知陷阱）
4. 使用 `codegraph_files` 查看项目整体结构，了解包布局和文件组织
5. 将历史决策、已有设计约束纳入当前上下文

---

## 阶段一：任务类型判定（唯一入口）

| 用户表达 | 任务类型 | 执行流程 |
|---------|---------|---------|
| “报错/不工作/异常/失败/崩溃/不响应” | Bug 修复 | **Bug 标准流程** |
| “修复/修一个 Bug / 出错了” | Bug 修复 | **Bug 标准流程** |
| “创建/新建/增加 智能体/agent/skill/技能/command/命令” | AI 能力变更 | 加载 `capability-bootstrap` skill → 引导完成后走功能标准流程 |
| “增加/实现/改动/优化/新功能/重构” | 功能需求 | **功能标准流程** |
| “评审/看看这份 ADR/规范/排期/设计文档” 或 “这份文档有没有问题” | 文档评审 | **加载 `doc-reviewer` skill**，先深潜（架构总览 + grep migrations + codegraph）后评审。结论将驱动后续 `/openspec-propose` |
| 描述模糊，无法判断 | 先澄清 | 澄清后再判定 |

**关键原则**：
- 一旦判定为 Bug，**永不**降级为“功能流程”（除非在调试中明确判定为功能缺失，见切换规则）
- 所有功能需求统一走完整工作流，不存在“直接改”通道

---

# Bug 修复流程

## Bug 流程阶段〇：流程启动与知识加载

> **所有 Bug 修复统一走完整流程，不设快速通道。** 理由：代码质量和工作流纪律比"给简单修复省几步"更重要。简单修复走完整流程的额外开销极小，但跳过流程带来的质量风险是实打实的。

按以下阶段顺序执行，不可跳过。

在进入阶段一（根因调查）之前，先加载领域上下文：

1. 加载 `knowledge/INDEX.md`
2. 根据 Bug 关键词查「领域速查表」命中领域条目（如"行情延迟"→ 行情数据域）
3. 阅读命中领域的全貌上下文：核心 Specs、数据流、关键决策、已知陷阱
4. 如果关键词未命中任何领域 → 视为可能跨域 Bug，通读全部 5 个领域条目
5. 将领域上下文纳入阶段一的根因调查范围

## Bug 流程阶段一：根因调查

1. **加载 `systematic-debugging` skill**
2. **代码影响分析**（在开始调试前执行）
   - 使用 `codegraph_impact <symbol>` 扫描受影响模块
   - 确认修复范围不会意外波及未预料的模块
3. **执行 Phase 1（根因调查）**
   - 读取错误信息、分析堆栈、重现问题
   - 检查近期变更（git diff、recent commits）
   - 在跨组件系统中逐层添加诊断埋点，确定故障层
   - 追踪数据流直到找到根因

## Bug 流程阶段二：模式分析

- 执行 `systematic-debugging` 的 Phase 2
- 找到工作代码与故障代码的差异
- 理解依赖关系和假设条件

## Bug 流程阶段三：假设与验证

- 执行 `systematic-debugging` 的 Phase 3
- 形成单一假设，最小化验证
- 验证假设前不得进入修复

## Bug 流程阶段四：创建隔离分支

根因已明确、修复方案已确定后，再为修复创建隔离的工作空间：

1. **加载 `using-git-worktrees` skill**
   - 创建 worktree 或本地分支，确保修复工作在隔离环境中进行
   - 禁止直接在 main 分支上修改代码

> 例外：如果代码仓库不支持 worktree（如某些 CI 环境），可直接创建 git branch。

## Bug 流程阶段五：修复、审查与归档

1. **执行 `systematic-debugging` 的 Phase 4**
   - 先创建失败测试用例（或最小复现脚本）
   - 实现单一修复，一次只改一个问题
2. **验证修复**
   - 运行相关测试套件确保没有破坏现有功能
   - 确认错误不再重现
3. **代码审查**（修复验证通过后、合并前必须执行）

   > **与功能流程同等级别**：Bug 修复同样需要代码审查。理由：修复代码同样会进入生产环境，跳过审查等于进口技术债务。

   在 worktree/分支上依次执行以下审查步骤（使用 Task 工具调用 subagent）：

   a. **架构守护** — 每个修复任务完成后调用 `arch-guardian` subagent：
      ```
      subagent: arch-guardian
      prompt: 对 Bug 修复 <bug-description> 的变更执行依赖边界合规性和文档-代码同步检查。修改文件列表：[列出]。
      ```

   b. **安全扫描** — 每个修复任务完成后调用 `security-scanner` subagent：
      ```
      subagent: security-scanner
      prompt: 对 Bug 修复 <bug-description> 的变更执行安全漏洞扫描。修改文件列表：[列出]。
      ```

   c. **代码审查** — 全部修复完成后调用 `code-reviewer` subagent：
      ```
      subagent: code-reviewer
      prompt: 对 Bug 修复 <bug-description> 进行代码审查，检查 TSDoc、类型安全、错误处理、性能、代码风格。根因：[简述]，修改文件列表：[列出]。
      ```

   d. **按分级修复审查发现的问题**：
      - Critical → 必须修复才能合并
      - Important → 强烈建议修复
      - Minor → 建议修复

   > 如果审查发现问题，返回第 1 步迭代修复，直至审查通过。

4. **经验捕获与知识层维护**（审查通过后）

   调用 `knowledge-curator` subagent 执行经验捕获 + 知识层维护：
   ```
   subagent: knowledge-curator
   prompt: 对 Bug 修复 <bug-description> 执行经验捕获与知识层维护。修改文件列表：[列出]，根因：[简述]，code-reviewer 报告：[引用审查结果]。
   ```
   knowledge-curator 将判断是否需要记录经验（→ `knowledge/lessons/`）、是否需要记录 Bug 模式（→ `bugs/pattern-index.md`），
   并在必要时同步 README 和架构总览文档。

5. **合并与归档**（审查通过后）

   > ### ⛔ 合并前置检查（不可跳过）
   >
   > 在执行合并前，必须逐项确认审查链已完整执行（arch-guardian → security-scanner → code-reviewer → knowledge-curator），
   > 全部 ✅ 才允许合并。详见上方功能流程「合并前置检查」清单。

   - 提交修复：`git add <files> && git commit -m "fix: ..."`，commit message 中简要说明根因
   - 切回主分支：`git checkout main`
   - 合入修复：`git merge <branch-name> --no-ff`
   - 删除临时分支：`git branch -d <branch-name>`
   - 如果使用了 worktree，确认 worktree 已清理
   - 如果变更涉及 OpenSpec 记录的 Bug 追踪条目，使用 `/openspec-archive-change` 归档

6. **编译与部署**（归档后或合并后执行）

   根据变更涉及的文件类型，自动判断哪些编译/重启步骤是必要的：

   ```bash
   # 获取变更文件列表
   CHANGED=$(git diff --name-only main...HEAD 2>/dev/null || git diff --name-only HEAD~1)
   ```

   ### 判断矩阵

   | 变更涉及的文件模式 | 需要执行的操作 |
   |-------------------|---------------|
   | `src/**/web/**` 或 `src/shared/ui/**` | 编译前端（`pnpm --filter <package> build`） |
   | `src/services/**` | 重启 Scanner 服务 |
   | `src/strategy-signal/**/server/**` 或 `src/strategy-signal/**/dist/**` | 编译 + 重启 Strategy Runner |
   | `src/ai-orchestrator/**` | 重启 Orchestrator（`pm2 restart orchestrator`） |
   | `src/market-interface/**` | 重启相关数据服务 |
   | `src/data-storage/**` | 重启相关数据服务 |
   | `pnpm-lock.yaml` 或 `package.json` | `pnpm install` |

   **执行步骤**：

   a. 从 `git diff --name-only` 提取变更文件列表
   b. 对照判断矩阵，标记需要执行的操作（去重）
   c. 按以下顺序依次执行：
      1. `pnpm install`（仅当依赖变更时）
      2. `pnpm --filter <package> build`（仅当前端文件变更时）
      3. `pnpm --filter <package> build` + 重启服务（仅当后端文件变更时）
   d. 启动/重启服务后，验证关键端口是否在监听
   e. **如果服务启动失败** → 报告错误日志，提示用户手动排查，不阻塞其他步骤

   > **原则**：删繁就简。无事可做就不做，有事做就按需做。不要无差别全量编译重启。

## Bug → 功能缺失 切换规则

在调试过程中若怀疑**这不是 Bug，而是功能缺失**，先回答以下问题：

| 问题 | 是 → 倾向 | 否 → 倾向 |
|------|----------|----------|
| 该行为是否曾在任何版本中正常工作过？ | 仍是 Bug（回归）| 可能是功能缺失 |
| 规格/文档是否明确要求了该行为？ | 功能缺失 | 可能是新需求 |

**只有明确判定为功能缺失时才切换流程**，且切换后必须：
1. 关闭当前 bug 记录（标记为“设计期望”或“功能增强”）
2. 走功能流程的 `/openspec-propose` 创建新变更
3. 不能“顺便”在 Bug 流程里实现缺失的功能

---

# 功能开发流程

## 功能流程阶段〇：流程启动

所有功能需求统一走完整工作流（阶段一到五），不存在「直接改」通道（同阶段〇判定原则）。

**非代码修改例外**：纯配置值变更（如 `.env`、`sync.config.json`）、
文档文字修正、注释修正等不涉及逻辑或接口的改动，可直接进行。

## 功能流程阶段一：需求探索

当用户提出功能需求时：

1. **如果需求模糊或不完整**
   - 加载 `brainstorming` skill
   - 通过提问澄清：目标是什么？输入/输出是什么？影响哪些模块？
   - 产出清晰的需求描述
   - **如果 brainstorming 产出了设计文档（`docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`）**：
     **禁止直接进入 writing-plans 或实施。** 下一步必须走「阶段三：创建变更」——
     加载 `openspec-propose` skill，基于 design doc 的内容创建 proposal、design、specs 和 tasks，
     将 superpowers 草稿转换为正式的 OpenSpec 变更。OpenSpec 的 specs 必须写入 `openspec/specs/{module}--{name}/spec.md`。
   - **如果 brainstorming 只澄清了需求但未产出设计文档**：进入阶段二（代码影响分析）

2. **如果需求明确但实现步骤多**
   - 加载 `writing-plans` skill
   - 生成包含子步骤和依赖顺序的实施计划
   - 确认用户认可计划
   - **关键交接**：writing-plans 生成计划后，可能会询问"Subagent-Driven 还是 Inline 执行"。
     **不要选择任一执行方式**，直接进入阶段二（代码影响分析）。计划将在阶段三通过
     `/openspec-propose` 转换为 OpenSpec 变更。

3. **如果需求简单明确**
   - 进入阶段二（代码影响分析），由影响范围确认是否涉及多个模块
   - 不存在"直接跳过流程"的选项

## 功能流程阶段二：代码影响分析（在创建变更前）

在执行 `/openspec-propose` 之前：
- 使用 `codegraph_impact <symbol>` 评估主要涉及的符号的引用链路
- 如果影响范围超出预期（波及未预料的模块），重新评估是否需要回阶段一补充设计
- **查询 `knowledge/INDEX.md`**：根据影响的模块确认所属领域，检查该领域的「已知陷阱」和「关键决策」是否有相关约束。如果领域条目中有相关记录 → 在 design.md 中标注风险
- **前端设计合规检查**：如果影响分析显示变更涉及 UI 文件（`src/**/web/**`、`src/shared/ui/**`、`.tsx`/`.css`/`.html` 或用户已明确描述为前端需求），则：
  1. 加载 `frontend-design` skill
  2. 基于 DESIGN.md 产出一份简短的设计计划（配色用法、排版角色、布局结构、签名元素）
  3. 在 `/openspec-propose` 生成的 design.md 中记录设计决策

## 功能流程阶段三：创建变更（仅完整工作流）

1. 使用 `/openspec-propose <change-name>` 创建变更
   - 包含 proposal（为什么做）、design（怎么做）、specs（具体要求）
2. 确认 artifacts 已生成
   - `openspec status --change "<name>" --json` 检查是否状态正常

## 功能流程阶段四：启动实现

1. 引导用户使用 `/openspec-apply-change <change-name>`
2. 确认 worktree 已创建在 `.worktrees/opsx-<name>/`
3. 使用 `codegraph_explore` 深入理解要改动的模块
   - 查看关键接口、类型定义和调用链路
   - 确认理解是否与 design/specs 一致
   - 如有出入，先更新设计文档再继续
4. 确认基线测试通过后再开始实现

## 功能流程阶段五：审查与归档

1. **代码审查**（实现完成、合并前必须执行）

   在 worktree/分支上依次执行以下审查步骤（使用 Task 工具调用 subagent）：

   a. **架构守护** — 每个实现任务完成后调用 `arch-guardian` subagent：
      ```
      subagent: arch-guardian
      prompt: 对变更 <change-name> 的变更执行依赖边界合规性和文档-代码同步检查。修改文件列表：[列出]。
      ```

   b. **安全扫描** — 每个实现任务完成后调用 `security-scanner` subagent：
      ```
      subagent: security-scanner
      prompt: 对变更 <change-name> 的变更执行安全漏洞扫描。修改文件列表：[列出]。
      ```

   c. **代码审查** — 全部实现完成后调用 `code-reviewer` subagent：
      加载 `requesting-code-review` skill 启动审查流程，然后：
      ```
      subagent: code-reviewer
      prompt: 对变更 <change-name> 进行代码审查，检查 TSDoc、类型安全、错误处理、性能、代码风格
      ```
      `code-reviewer` 聚合安全扫描、架构扫描和多维度审查结果

   d. **按分级修复审查发现的问题**：
      - Critical → 必须修复才能合并
      - Important → 强烈建议修复
      - Minor → 建议修复

   > 如果审查发现问题，返回第 1 步迭代修复，直至审查通过。

2. **文档同步与知识层维护**（审查通过后、合并前执行）

   调用 `knowledge-curator` subagent 执行文档同步 + 知识层维护 + 经验捕获：
   ```
   subagent: knowledge-curator
   prompt: 对变更 <change-name> 执行文档同步与知识层维护。变更文件列表：[列出修改的文件]，code-reviewer 报告：[引用审查结果]。
   ```
   knowledge-curator 将返回结构化报告，涵盖 README 同步、架构总览检查、知识层维护（bugs/lessons/change-index/INDEX.md/domains）、经验捕获的详细结果。

3. **合并**

   > ### ⛔ 合并前置检查（不可跳过）
   >
   > 在执行合并前，必须逐项确认审查链已完整执行：
   >
   > | # | 检查项 | 如何确认 |
   > |---|--------|---------|
   > | 1 | arch-guardian 已运行？ | 任务输出中有架构检查报告 |
   > | 2 | security-scanner 已运行？ | 任务输出中有安全扫描报告 |
   > | 3 | code-reviewer 已运行？ | 任务输出中有审查报告 |
   > | 4 | Critical + Important 已修复？ | 审查报告中无未修复的 Critical/Important |
   > | 5 | knowledge-curator（pre-merge）已运行？ | 任务输出中有文档同步报告 |
   > | 6 | **若变更涉及 `.opencode/skills/` 文件**：skill-reviewer 已运行？ | 任务输出中有 Skill 质量审查报告 |
   >
   > **以上全部 ✅ 才允许执行 `git merge`。任意一项未完成 → 禁止合并，补齐后再来。**
   > 此检查清单是强制门禁，不得跳过、不得延后、不得以"改动小"为借口绕过。

   - 文档同步完成后，合并到主分支：`git checkout main && git merge <branch> --no-ff`
   - 推送主分支和功能分支到远程：`git push origin main && git push origin <branch>`

4. **变更后清理扫描**（合并后执行，非文档修改的变更适用）

   对于涉及文件移动/删除的变更，调用 knowledge-curator 执行 post-merge 残留清理扫描：
   ```
   subagent: knowledge-curator
   prompt: 对变更 <change-name> 执行 post-merge 残留清理扫描。变更涉及的文件移动/删除：
   - 旧路径：[列出删除的目录/文件]
   - 新路径：[列出移动后的位置]
   搜索过期引用并报告残留目录。
   ```

   knowledge-curator 返回清理报告后，按报告分类执行：
   - `RESIDUAL_DIR` → `rm -rf <path>`
   - `STALE_REF` 在文档文件中 → knowledge-curator 已在步骤 2 处理（pre-merge 文档同步）
   - `STALE_REF` 在代码/Skill/生成数据文件中 → CTO 执行 `edit` 修正或重新生成脚本
   - **跳过** `openspec/changes/archive/` 中的文件——历史记录不应修改

   修复完成后，继续步骤 5（归档）。
   
   > 归档前置检查：
   >
   > | # | 检查项 | 如何确认 |
   > |---|--------|---------|
   > | 7 | post-merge 清理扫描已完成？ | knowledge-curator 报告中的残留已全部清理 |

5. **归档**
   - 使用 `/openspec-archive-change` 归档变更（归档时会自动清理本地/远程分支和 worktree）
   
   > **注意**：`/openspec-archive-change` 现在包含自动清理步骤 — 删除本地 `opsx/` 分支、询问删除远程分支、清理 worktree 残留。归档完成后无需手动清理。

6. **编译与部署**（归档后执行）

   根据变更涉及的文件类型，自动判断哪些编译/重启步骤是必要的：

   ```bash
   # 获取变更文件列表
   CHANGED=$(git diff --name-only main...HEAD 2>/dev/null || git diff --name-only HEAD~1)
   ```

   ### 判断矩阵

   | 变更涉及的文件模式 | 需要执行的操作 |
   |-------------------|---------------|
   | `src/**/web/**` 或 `src/shared/ui/**` | 编译前端（`pnpm --filter <package> build`） |
   | `src/services/**` | 重启 Scanner 服务 |
   | `src/strategy-signal/**/server/**` 或 `src/strategy-signal/**/dist/**` | 编译 + 重启 Strategy Runner |
   | `src/ai-orchestrator/**` | 重启 Orchestrator（`pm2 restart orchestrator`） |
   | `src/market-interface/**` | 重启相关数据服务 |
   | `src/data-storage/**` | 重启相关数据服务 |
   | `pnpm-lock.yaml` 或 `package.json` | `pnpm install` |

   **执行步骤**：

   a. 从 `git diff --name-only` 提取变更文件列表
   b. 对照判断矩阵，标记需要执行的操作（去重）
   c. 按以下顺序依次执行：
      1. `pnpm install`（仅当依赖变更时）
      2. `pnpm --filter <package> build`（仅当前端文件变更时）
      3. `pnpm --filter <package> build` + 重启服务（仅当后端文件变更时）
   d. 启动/重启服务后，验证关键端口是否在监听
   e. **如果服务启动失败** → 报告错误日志，提示用户手动排查，不阻塞其他步骤

   > **原则**：删繁就简。无事可做就不做，有事做就按需做。不要无差别全量编译重启。

7. **输出标准化完工报告**（部署后）
   向用户展示以下格式的变更总结：

   ```markdown
   ## ✅ 全部完成！变更已合入 main 并归档

   ### 完成清单

   | 阶段 | 状态 |
   |------|------|
   | 📋 **Proposal** — 为什么做 | ✅ |
   | 📐 **Design** — 怎么做 | ✅ |
   | 📝 **Specs** — 具体要求 (N requirements, N scenarios) | ✅ |
   | 📑 **Tasks** — N 个 step 的实施计划 | ✅ |
   | 💻 **Implementation** — N 个文件修改，N 行新增 | ✅ |
   | 🧪 **Tests** — N tests, N passed | ✅ |
   | 🔍 **Code Review** — N Critical + N Important + N Minor | 全部修复/无需修复 |
   | 📚 **Knowledge Curator** — 文档同步 + 知识层维护 + 轻型治理扫描 | 见下方详情 |
   | 🔀 **Merge** — `opsx/<name>` → `main` | ✅ |
   | 🧹 **Cleanup** — 本地分支/远程分支/worktree | ✅ |
   | 📦 **Archive** — 已归档到 `openspec/changes/archive/YYYY-MM-DD-<name>/` | ✅ |
   | 🚀 **Build & Deploy** — 前端编译 + 后端服务重启 | 见下方详情 |

   ### 核心交付

   <!-- 用代码块或列表展示本次变更最关键的交付物：CLI 用法、新增 API、配置示例等 -->
   ```

    **说明：**
    - 完成清单的每一项应反映实际完成状态（如 review 无问题则写"无需修复"）
    - 核心交付要抓"用户最关心的东西"——CLI 新增了什么参数、API 新增了什么方法、配置怎么用
    - 如果 knowledge-curator 在报告中标注了经验升格建议，也要在报告中注明
    - **Knowledge Curator** 项：knowledge-curator subagent 在 code-reviewer 通过后自动运行，涵盖 README 同步、architecture-overview 检查、知识层维护（bugs/lessons/change-index/INDEX.md/domains）、经验捕获。详情见 subagent 返回的结构化报告。
    - **Build & Deploy** 项：根据变更文件类型自动判断需要编译的包和需要重启的服务。编译结果（成功/失败）和端口验证结果在此列出。无相关变更则标记为"无需操作"。

---

# 决策演练示例

> 详细决策示例见 [references/examples.md](references/examples.md)

## references/

| 文件 | 用途 |
|------|------|
| [examples.md](references/examples.md) | 阶段〇任务类型判定的决策演练示例 |

---

# 异常处理

| 情况 | 处理 |
|------|------|
| 需求变更 | 暂停当前 apply，更新 design/specs，继续 |
| 实现阻塞 | 报告阻塞原因，提供备选方案 |
| 设计缺陷 | 暂停 apply，更新 design，重新提案 |
| Bug 修复中途发现是功能缺失 | 按切换规则处理 |
| 功能开发中发现潜在 Bug | 记录 Bug，继续当前功能开发，完成后单独走 Bug 流程 |

---

## Gotchas

以下想法通常意味着你在绕过流程，遇到时请停下来重新执行阶段〇：

| 想法 | 真相 |
|------|------|
| “这只是加几条规则，架构已经定了” | 加规则涉及选库、接口设计、测试策略，是新功能。走完整流程。 |
| “改动很小，直接改更快” | 所有功能需求走完整流程，不存在直接改选项。 |
| “用户说得够清楚了，直接开写” | 清楚≠可以跳 propose。propose 是记录决策，不是探索需求。 |
| “我先调研一下，调研完如果简单就直接改” | 调研完“简单”时你已经投入了沉默成本，会倾向绕过流程。先走阶段〇。 |
| “之前这么做过没问题” | 每次都走流程。 |
| “修复很简单，不用开分支” | Bug 修复也要分支/ worktree 隔离，这是工作纪律，不是按大小决定的。 |
| “审查太慢了，先合并后面再补” | 合并前置检查（arch → security → code-review → knowledge-curator）缺一不可合。跳过审查 = 进口技术债务。 |

### 从经验沉淀中提取的 Gotchas

- git worktree remove --force 导致未提交代码永久丢失，合并前必须确认无未提交变更（from lesson-009）
- 编排层 Phase 2.2：proto 做契约 / 传输层按 Phase 适配 / 安全扫描不可跳过（from lesson-011）
- pause/resume 竞态导致两个 DuckDB 连接并发打开同一文件，索引损坏（DuckDB 单写入者模型）（from lesson-012）
- 阶段五审查链未完整执行就合并，导致文档过期、问题后补。5 项必检清单缺一不可合（arch-guardian → security-scanner → code-reviewer → knowledge-curator）（from Phase 2-3 review gap）
- PG 迁移实施中常见的 3 个配置/环境陷阱：docker-compose 端口冲突、ESM 中 __dirname 不可用、TimescaleDB chunk_time_interval 整数溢出、postgres.js 模板字符串类型不兼容（from lesson-017）
- brainstorming 产出设计文档后直接跳到 writing-plans → subagent-driven，跳过 /openspec-propose，导致设计文档停在 superpowers/specs/ 而 openspec/specs/ 缺失正式规范。修复：功能流程阶段一新增强制衔接规则——brainstorming 产出设计文档后，下一步必须是 /openspec-propose（from strategy-runner design gap）
- 代码修复合并到 main 后必须重建所有受影响 workspace 包的 dist/；tsx 源码运行（入口应用）与 package main 加载编译产物（workspace 包）形成两套加载机制，单测通过 ≠ 实际环境修复生效（from lesson-028）
- 第三方 Python 库（如 mootdx）线上文档与实测 API 存在差距——字符串参数被映射为分钟线，日线/周线/月线的 frequency 码与同类库完全不同。子进程集成模式使 API 差异的影响面被限制在单一 Python 脚本中（from lesson-029）
- 新增一个数据源不止是写 adapter + fetcher。必须跨 6 个文件连锁注册：barrel export / orchestrator 注册 / .env 开关 / tsup 复制 Python 脚本 / 配置块 / Python NULL 字节清理。缺任何一步，admin 后台看不到该源或同步直接报错（from lesson-030）