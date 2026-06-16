# ADR-003：Python 子进程集成模式

> **状态**：已接受 | **日期**：2026-06-13 | **决策者**：CTO | **相关 ADR**：—

---

## 背景

引入 pytdx（通达信 Python SDK）获取 A 股数据时，面临语言选择问题。pytdx 是纯 Python 库，而项目主体是 TypeScript。核心约束：不想引入长期运行的 Python 服务增加运维复杂度。

## 决策

使用 Python 子进程 + stdout NDJSON 通信模式：
- TypeScript 侧通过 `execa` 启动 Python 脚本（`fetcher.py`）作为子进程
- 子进程从 stdin 接收 JSON 参数，计算结果以 NDJSON（每行一个 JSON）输出到 stdout
- stderr 用于错误诊断日志

## 备选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| Python HTTP 微服务 | 解耦好、可独立扩展 | 需要额外进程管理、端口分配、健康检查 |
| Node.js 重写 pytdx | 语言统一 | 工作量大、需维护协议兼容性 |
| WASM/WASI | 沙箱安全 | pytdx 依赖原生 socket，无法编译为 WASM |
| **子进程（采用）** | 零运维、启动快、进程隔离 | stdout 解析需处理错误边界、大数据量时内存压力 |

## 影响范围

- `src/data-storage/sync-engine/sources/pytdx/fetcher.py` — Python 脚本（pytdx 调用 + NDJSON 输出）
- `src/data-storage/sync-engine/sources/pytdx/pytdx-adapter.ts` — TypeScript 适配器（execa 子进程管理 + NDJSON 解析）
- 根 `requirements.txt` — Python 依赖声明

## 相关领域

- [数据管道](../INDEX.md#领域数据管道-data-pipeline)

## 后果

- ✅ 零运维成本：无独立 Python 服务，子进程随 TypeScript 进程启停
- ✅ 为未来更多 Python 数据科学库（talib、pandas）接入建立了可复用模式
- ⚠️ stdout NDJSON 解析需处理半行数据（子进程崩溃时可能输出不完整的行）
- ⚠️ Python 环境依赖（需预装 pytdx），`pnpm install` 不会自动处理
