#!/usr/bin/env npx tsx
/**
 * Spec Orphan 检测器
 *
 * 依据 `openspec/specs/global/doc-governance.md` §3 定义的规则，
 * 遍历 openspec/specs/ 下所有 spec，执行 2 级回退路径检测，
 * 自动发现已不反映当前代码结构的 orphan spec。
 *
 * 用法:
 *   npx tsx spec-orphan-detector.ts             # 执行扫描并持久化状态
 *   npx tsx spec-orphan-detector.ts --dry-run   # 预览模式，不修改状态文件
 *
 * @see {@link ../../../../openspec/specs/global/doc-governance.md}
 */

import * as fs from 'fs';
import * as path from 'path';

// ===== 常量 =====

/** 项目根目录（脚本位于 .opencode/skills/knowledge-curator/scripts/） */
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

/** 持久化状态文件路径 */
const STATE_PATH = path.join(PROJECT_ROOT, 'knowledge', 'meta', 'doc-governance-state.json');

/** Spec 目录 */
const SPECS_DIR = path.join(PROJECT_ROOT, 'openspec', 'specs');

/** 源代码目录 */
const SRC_DIR = path.join(PROJECT_ROOT, 'src');

/** orphan 持续多少天后自动建议 deprecated */
const ORPHAN_DAYS_THRESHOLD = 30;

/** deprecated 标记多少天后自动归档 */
const ARCHIVE_DAYS_THRESHOLD = 7;

// ===== 类型定义 =====

/** Spec Orphan 记录，对应 §3.5 doc-governance-state.json orphans map 的 value */
interface OrphanEntry {
  /** 首次检出日期 (YYYY-MM-DD) */
  firstDetectedAt: string;
  /** 检查的主路径 */
  pathChecked: string;
  /** 回退检查的父路径（1 段式 spec 无回退路径时为 null） */
  fallbackChecked: string | null;
  /** orphan 原因 */
  reason: 'main-and-fallback-missing' | 'single-segment-no-fallback' | 'manual';
  /** 当前状态 */
  status: 'orphan';
}

/** Deprecated 记录，对应 §3.5 doc-governance-state.json deprecated map 的 value */
interface DeprecatedEntry {
  /** 标记 deprecated 的日期 (YYYY-MM-DD) */
  deprecatedAt: string;
  /** 是否已完成归档 */
  archived: boolean;
}

/** 持久化治理状态，对应 §3.5 doc-governance-state.json 顶层结构 */
interface GovernanceState {
  /** 上次全量扫描日期 (YYYY-MM-DD) */
  lastScanAt: string | null;
  /** 当前所有 orphan spec 的 map，key 为 spec 相对路径 */
  orphans: Record<string, OrphanEntry>;
  /** 已标记 deprecated 的 spec */
  deprecated: Record<string, DeprecatedEntry>;
}

/** 路径映射结果，由 derivePaths() 返回 */
interface PathMapping {
  /** 完整映射主路径 */
  mainPath: string;
  /** 回退父路径（1 段式无回退时为 null） */
  fallbackPath: string | null;
}

/** 扫描报告，汇总一次全量扫描的所有发现 */
interface ScanReport {
  scanDate: string;
  totalSpecs: number;
  activeSpecs: number;
  exemptedSpecs: number;
  skippedSpecs: number;
  newOrphans: string[];
  resurrected: string[];
  existingOrphans: string[];
  suggestedDeprecated: string[];
  readyToArchive: string[];
  infoItems: string[];
}

// ===== 工具函数 =====

/**
 * 读取持久化状态文件
 * @returns 治理状态对象；文件不存在时返回空模板
 * @throws 状态文件 schema 异常时抛出
 */
function readState(): GovernanceState {
  if (!fs.existsSync(STATE_PATH)) {
    return { lastScanAt: null, orphans: {}, deprecated: {} };
  }
  const raw = fs.readFileSync(STATE_PATH, 'utf-8');
  const data = JSON.parse(raw);
  // Schema 校验
  if (typeof data.orphans !== 'object' || data.orphans === null) {
    throw new Error(`状态文件 schema 异常 (orphans 字段): ${STATE_PATH}`);
  }
  if (typeof data.deprecated !== 'object' || data.deprecated === null) {
    throw new Error(`状态文件 schema 异常 (deprecated 字段): ${STATE_PATH}`);
  }
  return data as GovernanceState;
}

/**
 * 写入持久化状态文件
 * @param state - 治理状态对象
 */
function writeState(state: GovernanceState): void {
  const dir = path.dirname(STATE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf-8');
}

/** @returns 当前日期字符串 YYYY-MM-DD */
function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * 计算两个日期之间的天数
 * @param d1 - 较早日期 YYYY-MM-DD
 * @param d2 - 较晚日期 YYYY-MM-DD
 * @returns 间隔天数
 */
function daysBetween(d1: string, d2: string): number {
  const ms = new Date(d2).getTime() - new Date(d1).getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

/**
 * 检查相对路径是否以指定前缀开头（跨平台兼容）
 * @param relPath - 相对路径
 * @param prefix - 前缀
 */
function startsWith(relPath: string, prefix: string): boolean {
  return relPath.startsWith(prefix + '/') || relPath.startsWith(prefix + '\\') || relPath === prefix;
}

// ===== 路径映射 =====

/**
 * 根据 spec 命名规约推导 src/ 路径映射
 *
 * 映射规则（§3.2）:
 *   3 段式 module--submodule--name → src/module/submodule/name/
 *   2 段式 module--name             → src/module/name/
 *   1 段式 module                   → src/module/
 *
 * @param specName - spec 目录名（如 "market-interface--data"）
 * @returns 路径映射，> 3 段无法映射时返回 null
 */
function derivePaths(specName: string): PathMapping | null {
  const segments = specName.split('--');

  if (segments.length === 1) {
    return {
      mainPath: path.join(SRC_DIR, segments[0]),
      fallbackPath: null,
    };
  }

  if (segments.length === 2) {
    return {
      mainPath: path.join(SRC_DIR, segments[0], segments[1]),
      fallbackPath: path.join(SRC_DIR, segments[0]),
    };
  }

  if (segments.length === 3) {
    return {
      mainPath: path.join(SRC_DIR, segments[0], segments[1], segments[2]),
      fallbackPath: path.join(SRC_DIR, segments[0], segments[1]),
    };
  }

  return null;
}

// ===== 豁免与跳过判定 =====

/**
 * 判定 spec 是否豁免 orphan 检测
 *
 * 豁免条件（§3.3）:
 *   - global/ 目录下
 *   - 名称以 `global--` 开头
 *   - archive/ 目录下
 *
 * @param specRelPath - spec 在 openspec/specs/ 下的相对路径
 * @param specName - spec 目录名
 * @returns 是否豁免
 */
function isExempt(specRelPath: string, specName: string): boolean {
  if (startsWith(specRelPath, 'global')) return true;
  if (startsWith(specRelPath, 'archive')) return true;
  if (specName.startsWith('global--')) return true;
  return false;
}

/**
 * 判定 spec 是否无法自动映射（跳过检测）
 *
 * 仅当命名段数 > 3 时跳过（derivePaths 无法处理）。
 * 1 段式和 2 段式均可由 derivePaths 映射，不应跳过。
 *
 * @param specName - spec 目录名
 * @returns 是否跳过
 */
function isSkippable(specName: string): boolean {
  return derivePaths(specName) === null;
}

// ===== 核心扫描逻辑 =====

/**
 * 执行全量 Spec Orphan 检测
 *
 * 按 §3.1 步骤执行:
 *   1. 遍历 openspec/specs/（排除豁免目录）
 *   2. 对每个 spec 推导主路径
 *   3. 检查主路径 → 不存在则回退父路径
 *   4. 两级均不存在 → 标记 orphan
 *   5. 检查时间阈值 → 建议 deprecated / 归档
 *
 * @param state - 当前治理状态（调用方负责读取，本函数负责更新）
 * @returns 包含更新后 state 和扫描报告的对象
 */
function scanSpecs(state: GovernanceState): { state: GovernanceState; report: ScanReport } {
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
  // 浅拷贝现有 deprecated 条目（本脚本仅检测 deprecated 超时并报告，
  // 不修改 deprecated 条目内容——标记/撤销 deprecated 由 CTO 审查流程手动操作）
  const existingDeprecated: Record<string, DeprecatedEntry> = { ...state.deprecated };

  /**
   * 递归遍历目录，处理每个 spec
   * @param dir - 当前目录绝对路径
   * @param relDir - 当前目录在 openspec/specs/ 下的相对路径
   */
  function walkDir(dir: string, relDir: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // 目录不存在或不可读，跳过
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const subDir = path.join(dir, entry.name);
      const specFile = path.join(subDir, 'spec.md');

      if (!fs.existsSync(specFile)) continue;

      const specRelPath = relDir ? path.join(relDir, entry.name) : entry.name;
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
        report.infoItems.push(`跳过 (> 3 段无法映射): ${specRelPath}`);
        continue;
      }

      // === 2 级检测 ===
      const mainExists = fs.existsSync(mapping.mainPath);
      const fallbackExists = mapping.fallbackPath ? fs.existsSync(mapping.fallbackPath) : false;

      if (mainExists) {
        report.activeSpecs++;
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
        const daysSince = daysBetween(existingOrphan.firstDetectedAt, today);
        report.existingOrphans.push(
          `${specRelPath} (首次检出 ${existingOrphan.firstDetectedAt}, 已过 ${daysSince} 天)`,
        );
        if (daysSince >= ORPHAN_DAYS_THRESHOLD) {
          report.suggestedDeprecated.push(specRelPath);
        }
        newOrphans[specRelPath] = existingOrphan;
      } else {
        report.newOrphans.push(specRelPath);
        newOrphans[specRelPath] = {
          firstDetectedAt: today,
          pathChecked: mapping.mainPath,
          fallbackChecked: mapping.fallbackPath,
          reason: mapping.fallbackPath
            ? 'main-and-fallback-missing'
            : 'single-segment-no-fallback',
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
      report.readyToArchive.push(
        `${specPath} (标记于 ${dep.deprecatedAt}, 已过 ${daysSince} 天)`,
      );
    }
  }

  // 清理已复活的 orphan
  for (const resurrected of report.resurrected) {
    delete newOrphans[resurrected];
  }

  // 更新内存中的 state（调用方决定是否持久化）
  state.lastScanAt = today;
  state.orphans = newOrphans;
  state.deprecated = existingDeprecated;

  return { state, report };
}

// ===== 报告输出 =====

/**
 * 格式化并输出扫描报告
 * @param report - 扫描报告
 * @param dryRun - 是否为预览模式
 */
function printReport(report: ScanReport, dryRun: boolean): void {
  const header = dryRun
    ? '\n📋 Spec Orphan 检测报告 (DRY-RUN — 未修改状态文件)'
    : '\n📋 Spec Orphan 检测报告';
  console.log(header);
  console.log('='.repeat(60));
  console.log(`扫描日期 : ${report.scanDate}`);
  console.log(`Spec 总数: ${report.totalSpecs}`);
  console.log(`  - Active (含功能级): ${report.activeSpecs}`);
  console.log(`  - 豁免              : ${report.exemptedSpecs}`);
  console.log(`  - 跳过              : ${report.skippedSpecs}`);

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
  const criticalCount =
    report.newOrphans.length +
    report.suggestedDeprecated.length +
    report.readyToArchive.length;
  if (criticalCount === 0) {
    console.log('✅ 无 CRITICAL 项');
  } else {
    console.log(`⚠️  CRITICAL 项合计: ${criticalCount}`);
  }
}

// ===== 主入口 =====

/**
 * 主函数
 *
 * 解析命令行参数，执行扫描，根据模式决定是否持久化。
 * 支持 `--dry-run` 预览模式。
 */
function main(): void {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');

  try {
    const state = readState();

    const { state: updatedState, report } = scanSpecs(state);

    if (!dryRun) {
      writeState(updatedState);
      printReport(report, false);
      console.log('\n✅ 状态已持久化到 knowledge/meta/doc-governance-state.json');
    } else {
      printReport(report, true);
    }
  } catch (err) {
    console.error('❌ 检测失败:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
