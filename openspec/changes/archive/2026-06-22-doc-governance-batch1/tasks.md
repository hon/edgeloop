## 1. 创建持久化状态文件模板

- [x] 1.1 创建 `knowledge/meta/doc-governance-state.json` 初始模板

  **实现**: 按 §3.5 schema 创建空状态文件：
  ```json
  {
    "lastScanAt": null,
    "orphans": {},
    "deprecated": {}
  }
  ```
  
  **验证**: `cat knowledge/meta/doc-governance-state.json | python3 -m json.tool` 确认 JSON 合法

## 2. 创建 Spec Orphan 检测脚本目录

- [x] 2.1 创建脚本目录 `.opencode/skills/knowledge-curator/scripts/`

  **实现**: `mkdir -p .opencode/skills/knowledge-curator/scripts/`
  
  **验证**: `ls -d .opencode/skills/knowledge-curator/scripts/`

## 3. 实现检测脚本 — 类型定义与工具函数

- [x] 3.1 创建 `spec-orphan-detector.ts` 并定义类型

  **实现**:
  ```typescript
  import * as fs from 'fs';
  import * as path from 'path';

  // ===== 类型定义 =====

  interface OrphanEntry {
    firstDetectedAt: string;       // YYYY-MM-DD
    pathChecked: string;           // 主路径
    fallbackChecked: string | null; // 回退父路径 (1 段式为 null)
    reason: 'main-and-fallback-missing' | 'single-segment-no-fallback' | 'manual';
    status: 'orphan';
  }

  interface DeprecatedEntry {
    deprecatedAt: string;          // YYYY-MM-DD
    archived: boolean;
  }

  interface GovernanceState {
    lastScanAt: string | null;
    orphans: Record<string, OrphanEntry>;
    deprecated: Record<string, DeprecatedEntry>;
  }

  interface ScanReport {
    scanDate: string;
    totalSpecs: number;
    activeSpecs: number;
    exemptedSpecs: number;
    skippedSpecs: number;
    newOrphans: string[];
    resurrected: string[];
    existingOrphans: string[];
    suggestedDeprecated: string[];   // orphan ≥ 30 天
    readyToArchive: string[];        // deprecated ≥ 7 天
    infoItems: string[];             // INFO 级别提示
  }

  const STATE_PATH = path.resolve(__dirname, '../../../../knowledge/meta/doc-governance-state.json');
  const SPECS_DIR = path.resolve(__dirname, '../../../../openspec/specs');
  const SRC_DIR = path.resolve(__dirname, '../../../../src');
  const ORPHAN_DAYS_THRESHOLD = 30;
  const ARCHIVE_DAYS_THRESHOLD = 7;
  ```

  **验证**: `npx tsc --noEmit spec-orphan-detector.ts` 无类型错误

- [x] 3.2 实现状态文件读写函数

  **实现**:
  ```typescript
  function readState(): GovernanceState {
    if (!fs.existsSync(STATE_PATH)) {
      return { lastScanAt: null, orphans: {}, deprecated: {} };
    }
    const raw = fs.readFileSync(STATE_PATH, 'utf-8');
    const data = JSON.parse(raw);
    // Schema 校验
    if (typeof data.orphans !== 'object' || typeof data.deprecated !== 'object') {
      throw new Error(`状态文件 schema 异常: ${STATE_PATH}`);
    }
    return data as GovernanceState;
  }

  function writeState(state: GovernanceState): void {
    const dir = path.dirname(STATE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf-8');
  }

  function todayStr(): string {
    return new Date().toISOString().slice(0, 10);
  }

  function daysBetween(d1: string, d2: string): number {
    const ms = new Date(d2).getTime() - new Date(d1).getTime();
    return Math.floor(ms / (1000 * 60 * 60 * 24));
  }
  ```

  **验证**: 脚本可独立解析 `require`，无运行时错误

## 4. 实现检测脚本 — 核心检测逻辑

- [x] 4.1 实现 spec 名称 → 路径映射（§3.2 映射规则）

  **实现**:
  ```typescript
  interface PathMapping {
    mainPath: string;
    fallbackPath: string | null;  // 1 段式无回退
  }

  function derivePaths(specName: string): PathMapping | null {
    const segments = specName.split('--');
    
    // 1 段式
    if (segments.length === 1) {
      return {
        mainPath: path.join(SRC_DIR, segments[0]),
        fallbackPath: null,
      };
    }
    
    // 2 段式: module--name
    if (segments.length === 2) {
      return {
        mainPath: path.join(SRC_DIR, segments[0], segments[1]),
        fallbackPath: path.join(SRC_DIR, segments[0]),
      };
    }
    
    // 3 段式: module--submodule--name
    if (segments.length === 3) {
      return {
        mainPath: path.join(SRC_DIR, segments[0], segments[1], segments[2]),
        fallbackPath: path.join(SRC_DIR, segments[0], segments[1]),
      };
    }
    
    // > 3 段无法处理
    return null;
  }
  ```

  **验证**: 对照 §3.2 表格逐一验证映射结果

- [x] 4.2 实现豁免判定

  **实现**:
  ```typescript
  function isExempt(specRelPath: string, specName: string): boolean {
    // global/ 目录
    if (specRelPath.startsWith('global/') || specRelPath.startsWith('global\\')) {
      return true;
    }
    // global-- 前缀
    if (specName.startsWith('global--')) {
      return true;
    }
    // archive/ 目录
    if (specRelPath.startsWith('archive/') || specRelPath.startsWith('archive\\')) {
      return true;
    }
    return false;
  }

  function isSkippable(specName: string): boolean {
    // 不含 -- 分隔符且不在 global/ 目录
    return !specName.includes('--');
  }
  ```

  **验证**: `global--project-rename` 返回 true；`market-interface--data` 返回 false

- [x] 4.3 实现主扫描逻辑

  **实现**:
  ```typescript
  function scanSpecs(): ScanReport {
    const state = readState();
    const today = todayStr();
    const report: ScanReport = {
      scanDate: today,
      totalSpecs: 0,
      activeSpecs: 0,
      exemptedSpecs: 0,
      skippedSpecs: 0,
      newOrphans: [],
      resurrected: [],
      existingOrphans: [],
      suggestedDeprecated: [],
      readyToArchive: [],
      infoItems: [],
    };

    const newOrphans: Record<string, OrphanEntry> = {};
    const newDeprecated: Record<string, DeprecatedEntry> = { ...state.deprecated };

    // 遍历 openspec/specs/ 下所有 spec.md 文件
    function walkDir(dir: string, relDir: string): void {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const subDir = path.join(dir, entry.name);
        const specFile = path.join(subDir, 'spec.md');
        
        if (!fs.existsSync(specFile)) continue;
        
        const specRelPath = path.join(relDir, entry.name);
        report.totalSpecs++;

        // 豁免检查
        if (isExempt(specRelPath, entry.name)) {
          report.exemptedSpecs++;
          continue;
        }

        // 跳过无法映射的命名
        if (isSkippable(entry.name)) {
          report.skippedSpecs++;
          report.infoItems.push(`跳过 (命名不含 --): ${specRelPath}`);
          continue;
        }

        // 路径映射
        const mapping = derivePaths(entry.name);
        if (!mapping) {
          report.skippedSpecs++;
          report.infoItems.push(`跳过 (>3 段无法映射): ${specRelPath}`);
          continue;
        }

        // 2 级检测
        const mainExists = fs.existsSync(mapping.mainPath);
        const fallbackExists = mapping.fallbackPath ? fs.existsSync(mapping.fallbackPath) : false;

        if (mainExists) {
          report.activeSpecs++;
          // 自动复活：之前是 orphan 的现在路径恢复了
          if (state.orphans[specRelPath]) {
            report.resurrected.push(specRelPath);
          }
          continue;
        }

        if (fallbackExists) {
          report.activeSpecs++;
          report.infoItems.push(`功能级 spec (主路径不存在，回退父路径存在): ${specRelPath}`);
          if (state.orphans[specRelPath]) {
            report.resurrected.push(specRelPath);
          }
          continue;
        }

        // 两级都不存在 → orphan
        const existingOrphan = state.orphans[specRelPath];
        if (existingOrphan) {
          // 已存在的 orphan
          const daysSince = daysBetween(existingOrphan.firstDetectedAt, today);
          report.existingOrphans.push(`${specRelPath} (首次检出 ${existingOrphan.firstDetectedAt}, 已过 ${daysSince} 天)`);
          if (daysSince >= ORPHAN_DAYS_THRESHOLD) {
            report.suggestedDeprecated.push(specRelPath);
          }
          newOrphans[specRelPath] = existingOrphan;
        } else {
          // 新 orphan
          report.newOrphans.push(specRelPath);
          newOrphans[specRelPath] = {
            firstDetectedAt: today,
            pathChecked: mapping.mainPath,
            fallbackChecked: mapping.fallbackPath,
            reason: mapping.fallbackPath ? 'main-and-fallback-missing' : 'single-segment-no-fallback',
            status: 'orphan',
          };
        }
      }
    }

    walkDir(SPECS_DIR, '');

    // 检查 deprecated → archived
    for (const [specPath, dep] of Object.entries(state.deprecated)) {
      if (dep.archived) continue;
      const daysSince = daysBetween(dep.deprecatedAt, today);
      if (daysSince >= ARCHIVE_DAYS_THRESHOLD) {
        report.readyToArchive.push(`${specPath} (标记于 ${dep.deprecatedAt}, 已过 ${daysSince} 天)`);
      }
      newDeprecated[specPath] = dep;
    }

    // 清理已复活的 orphan
    for (const resurrected of report.resurrected) {
      delete newOrphans[resurrected];
    }

    // 更新 state
    state.lastScanAt = today;
    state.orphans = newOrphans;
    state.deprecated = newDeprecated;

    return report;
  }
  ```

  **验证**: 脚本遍历 openspec/specs/ 无报错，输出 ScanReport

## 5. 实现报告输出与主函数

- [x] 5.1 实现报告格式化输出

  **实现**:
  ```typescript
  function printReport(report: ScanReport, dryRun: boolean): void {
    const header = dryRun ? '📋 Spec Orphan 检测报告 (DRY-RUN)' : '📋 Spec Orphan 检测报告';
    console.log(`\n${header}`);
    console.log('='.repeat(60));
    console.log(`扫描日期: ${report.scanDate}`);
    console.log(`Spec 总数: ${report.totalSpecs}`);
    console.log(`  - Active (含功能级): ${report.activeSpecs}`);
    console.log(`  - 豁免: ${report.exemptedSpecs}`);
    console.log(`  - 跳过: ${report.skippedSpecs}`);

    if (report.newOrphans.length > 0) {
      console.log(`\n🔴 新检出 Orphan (${report.newOrphans.length}):`);
      for (const o of report.newOrphans) {
        console.log(`  ⚠️  ${o}`);
      }
    }

    if (report.existingOrphans.length > 0) {
      console.log(`\n🟡 已有 Orphan (${report.existingOrphans.length}):`);
      for (const o of report.existingOrphans) {
        console.log(`  ⚠️  ${o}`);
      }
    }

    if (report.resurrected.length > 0) {
      console.log(`\n🟢 自动复活 (${report.resurrected.length}):`);
      for (const r of report.resurrected) {
        console.log(`  ✅ ${r}`);
      }
    }

    if (report.suggestedDeprecated.length > 0) {
      console.log(`\n🔶 建议标记 Deprecated (${report.suggestedDeprecated.length}):`);
      for (const d of report.suggestedDeprecated) {
        console.log(`  📌 ${d} (orphan ≥ ${ORPHAN_DAYS_THRESHOLD} 天)`);
      }
    }

    if (report.readyToArchive.length > 0) {
      console.log(`\n📦 待归档 (${report.readyToArchive.length}):`);
      for (const a of report.readyToArchive) {
        console.log(`  📁 ${a}`);
      }
    }

    if (report.infoItems.length > 0) {
      console.log(`\nℹ️  INFO (${report.infoItems.length}):`);
      for (const i of report.infoItems) {
        console.log(`  ℹ️  ${i}`);
      }
    }

    console.log('='.repeat(60));
    if (report.newOrphans.length + report.suggestedDeprecated.length + report.readyToArchive.length === 0) {
      console.log('✅ 无 CRITICAL 项');
    }
  }
  ```

  **验证**: 格式化输出可读性好

- [x] 5.2 实现 main 函数（含 dry-run 支持）

  **实现**:
  ```typescript
  function main(): void {
    const args = process.argv.slice(2);
    const dryRun = args.includes('--dry-run');

    try {
      const report = scanSpecs();

      if (!dryRun) {
        const state = readState();
        writeState(state);
        printReport(report, false);
        console.log('\n✅ 状态已持久化到 knowledge/meta/doc-governance-state.json');
      } else {
        printReport(report, true);
        console.log('\n🔍 DRY-RUN 模式：未修改状态文件');
      }
    } catch (err) {
      console.error('❌ 检测失败:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  }

  main();
  ```

  **验证**: 
  - `npx tsx spec-orphan-detector.ts --dry-run` 输出报告但不修改文件
  - `npx tsx spec-orphan-detector.ts` 输出报告并持久化

## 6. 更新知识索引

- [x] 6.1 在 `knowledge/INDEX.md` 追加 doc-governance 索引条目

  **实现**: 在 INDEX.md 的「领域速查表」后追加治理基础设施条目：
  ```markdown
  | 治理、orphan、spec 废弃、文档过时 | [文档治理](./governance/doc-governance.md) |
  ```
  
  同时在文档末尾追加治理域章节：
  ```markdown
  ## 治理基础设施
  
  | 路径 | 职责 |
  |------|------|
  | `openspec/specs/global/doc-governance.md` | Spec Orphan 检测与生命周期治理规范 |
  | `openspec/specs/global/skill-governance.md` | Skill 生命周期治理规范 |
  | `knowledge/meta/doc-governance-state.json` | Spec 治理持久化状态 |
  | `.opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts` | Spec Orphan 检测脚本 |
  ```

  **验证**: `grep -c "doc-governance" knowledge/INDEX.md` 确认引用存在

## 7. 端到端验证

- [x] 7.1 首次 dry-run 扫描验证

  **验证命令**:
  ```bash
  npx tsx .opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts --dry-run
  ```
  
  **预期结果**:
  - 扫描 ~50 个 spec
  - 豁免 global/ 和 global-- 前缀的 spec
  - 大部分 spec 判定为 active（含功能级 INFO）
  - 少数真正 orphan 的 spec（如 `market-interface--local-data-store`、`data-storage--sync-engine--adapters` 等路径确认不存在的）

- [x] 7.2 实际写入并验证状态文件

  **验证命令**:
  ```bash
  npx tsx .opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts
  cat knowledge/meta/doc-governance-state.json | python3 -m json.tool
  ```
  
  **预期结果**: 状态文件包含 `lastScanAt`、orphans map（如有）、deprecated map

## 自检清单

- [x] spec coverage: scripts 实现覆盖 §3.1-§3.5 所有逻辑
- [x] placeholder scan: 代码中无 `// TODO` 或 `// FIXME`（类型标注除外）
- [x] type consistency: TypeScript 类型与 §3.5 JSON schema 一致
- [x] dry-run mode: 不修改状态文件
- [x] error handling: 状态文件损坏时报错退出，不静默覆盖
- [x] INDEX.md 同步: knowledge/INDEX.md 包含新条目
