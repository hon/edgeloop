---
name: openspec-apply-change
description: Implement tasks from an OpenSpec change. Use when the user wants to start implementing, continue implementation, or work through tasks.
license: MIT
compatibility: Requires openspec CLI.
metadata:
  author: openspec
  version: "1.0"
  generatedBy: "1.3.1"
category: code-scaffolding
status: active
created: unknown
updated: 2026-06-18
---

Implement tasks from an OpenSpec change.

**Input**: Optionally specify a change name. If omitted, check if it can be inferred from conversation context. If vague or ambiguous you MUST prompt for available changes.

**Steps**

1. **Select the change**

   If a name is provided, use it. Otherwise:
   - Infer from conversation context if the user mentioned a change
   - Auto-select if only one active change exists
   - If ambiguous, run `openspec list --json` to get available changes and use the **AskUserQuestion tool** to let the user select

   Always announce: "Using change: <name>" and how to override (e.g., `/opsx-apply <other>`).

1.b **Create isolated worktree (superpowers:using-git-worktrees)**

   Load the `using-git-worktrees` skill to set up an isolated workspace:
   - Run step 0 detection: if already in a linked worktree, skip creation
   - If not isolated, create worktree at `.worktrees/opsx-<change-name>/` on branch `opsx/<change-name>`
   - Verify `.worktrees/` is gitignored; add if not
   - Run `pnpm install` and baseline tests in worktree
   - Announce worktree path and continue execution in the worktree directory

2. **Check status to understand the schema**
   ```bash
   openspec status --change "<name>" --json
   ```
   Parse the JSON to understand:
   - `schemaName`: The workflow being used (e.g., "spec-driven")
   - Which artifact contains the tasks (typically "tasks" for spec-driven, check status for others)

3. **Get apply instructions**

   ```bash
   openspec instructions apply --change "<name>" --json
   ```

   This returns:
   - `contextFiles`: artifact ID -> array of concrete file paths (varies by schema - could be proposal/specs/design/tasks or spec/tests/implementation/docs)
   - Progress (total, complete, remaining)
   - Task list with status
   - Dynamic instruction based on current state

   **Handle states:**
   - If `state: "blocked"` (missing artifacts): show message, suggest using openspec-continue-change
   - If `state: "all_done"`: congratulate, suggest archive
   - Otherwise: proceed to implementation

4. **Read context files**

   Read every file path listed under `contextFiles` from the apply instructions output.
   The files depend on the schema being used:
   - **spec-driven**: proposal, specs, design, tasks
   - Other schemas: follow the contextFiles from CLI output

5. **Show current progress**

   Display:
   - Schema being used
   - Progress: "N/M tasks complete"
   - Remaining tasks overview
   - Dynamic instruction from CLI

6. **Apply implementation guidance (superpowers)**

   Before entering the implementation loop, invoke superpowers skills to guide the approach:

   - If remaining tasks span multiple packages or involve non-trivial logic chains, load the `writing-plans` skill to generate a detailed execution roadmap with dependency ordering and sub-steps for each task
   - The `writing-plans` output breaks down coarse tasks (e.g., "Implement Registry class") into concrete sub-tasks (e.g., "define interface", "implement register()", "implement create()", "write tests")

7. **Implement tasks (loop until done or blocked)**

   For each pending task:

   a. **Classify the task:**
      - **Configuration/setup** (e.g., create `package.json`, config files) → implement directly
      - **Code implementation** (e.g., implement a class, function, type) → load the `test-driven-development` skill before writing any code, then follow red-green-refactor cycle

   b. **Execute:**
      - Show which task is being worked on
      - Make the code changes required following the skill guidance
      - Keep changes minimal and focused
      - Mark task complete in the tasks file: `- [ ]` → `- [x]`

   c. **After each task, load `verification-before-completion`** to run relevant checks (`pnpm build`, `pnpm test`, `pnpm lint`) and confirm the task is genuinely complete before proceeding

   d. Continue to next task

   **Pause if:**
   - Task is unclear → ask for clarification
   - Implementation reveals a design issue → suggest updating artifacts
   - Error or blocker encountered → report and wait for guidance
   - User interrupts

8. **On completion or pause, show status**

   Display:
   - Tasks completed this session
   - Overall progress: "N/M tasks complete"
   - If all done:
      1. Load `verification-before-completion` once more for a full project-wide build/test
      2. **⛔ 合并阻断检查** — 逐项确认审查链已完整执行：
         - `arch-guardian` 已运行？
         - `security-scanner` 已运行？
         - `code-reviewer` 已运行？Critical + Important 已修复？
         - `knowledge-curator` 已运行？
         - **若变更涉及 `.opencode/skills/` 文件**：`skill-reviewer` 已运行？
         - 以上全部 ✅ → 继续步骤 3。任意一项 ❌ → 禁止提示合并，改为显示：
           `"## ⛔ 合并被阻断 — 审查未完成。请先补齐 arch-guardian → security-scanner → code-reviewer → [skill-reviewer] → knowledge-curator。"`
      3. Ask user: merge `opsx/<change-name>` → `main` and delete worktree, or keep worktree for review
      4. If merge confirmed: `git checkout main && git merge opsx/<change-name> && git push origin main && git worktree remove .worktrees/opsx-<change-name>/`
      5. Then suggest archive with `/opsx-archive`
   - If paused: explain why and wait for guidance

**Output During Implementation**

```
## Implementing: <change-name> (schema: <schema-name>)

Working on task 3/7: <task description>
[...implementation happening...]
✓ Task complete

Working on task 4/7: <task description>
[...implementation happening...]
✓ Task complete
```

**Output On Completion**

```
## Implementation Complete

**Change:** <change-name>
**Schema:** <schema-name>
**Progress:** 7/7 tasks complete ✓

### Completed This Session
- [x] Task 1
- [x] Task 2
...

All tasks complete! Ready to archive this change.
```

**Output On Pause (Issue Encountered)**

```
## Implementation Paused

**Change:** <change-name>
**Schema:** <schema-name>
**Progress:** 4/7 tasks complete

### Issue Encountered
<description of the issue>

**Options:**
1. <option 1>
2. <option 2>
3. Other approach

What would you like to do?
```

**Guardrails**
- Keep going through tasks until done or blocked
- Always read context files before starting (from the apply instructions output)
- If task is ambiguous, pause and ask before implementing
- If implementation reveals issues, pause and suggest artifact updates
- Keep code changes minimal and scoped to each task
- Update task checkbox immediately after completing each task
- Pause on errors, blockers, or unclear requirements - don't guess
- Use contextFiles from CLI output, don't assume specific file names

**Fluid Workflow Integration**

This skill supports the "actions on a change" model:

- **Can be invoked anytime**: Before all artifacts are done (if tasks exist), after partial implementation, interleaved with other actions
- **Allows artifact updates**: If implementation reveals design issues, suggest updating artifacts - not phase-locked, work fluidly

## Gotchas

- 合并前必须确认审查链（arch-guardian → security-scanner → code-reviewer → knowledge-curator）已完整执行。跳过审查直接提示合并是违规操作，必须显示阻断信息而非合并选项。<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->
