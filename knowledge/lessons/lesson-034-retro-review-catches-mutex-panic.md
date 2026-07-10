---
topic: "review-chain-value"
gotcha: "追溯审查发现已经合并的代码中 Mutex::lock().unwrap() 可能导致生产环境 panic"
related_skills: ["code-reviewer"]
domain: "trading-engine"
lesson_number: 34
created: 2026-07-10
updated: 2026-07-10
---

# 追溯代码审查的价值：已合并代码中的 Mutex 污染风险

## 上下文

P2.3f gRPC Server 实现直接合并到了 main，跳过了标准审查链（arch-guardian → security-scanner → code-reviewer → knowledge-curator）。事后补跑审查时，code-reviewer 在 `server/mod.rs` 中发现了两处 `std::sync::Mutex::lock().unwrap()`。

## 问题/现象

`get_positions` 和 `get_account` 两个 RPC handler 中：

```rust
let reg = self.broker_registry.lock().unwrap();
```

如果同一进程中另一个 handler 先 panic 导致 Mutex 被污染（poisoned），后续所有访问该 Mutex 的 handler 都会在 `unwrap()` 处直接 panic，整个 gRPC server 进程崩溃。

## 根因

`std::sync::Mutex` 在 Rust 中默认是 poison 感知的。当持有锁的线程 panic 时，Mutex 进入 poisoned 状态，后续 `lock()` 返回 `Err(PoisonError)`。`unwrap()` 在此处直接 panic，将单个 handler 的故障扩散为进程级崩溃。

## 解决方案

使用 `map_err` 将锁污染错误转换为 gRPC 错误响应而非 panic：

```rust
let reg = self.broker_registry.lock()
    .map_err(|e| tonic::Status::internal(format!("broker registry lock: {e}")))?;
```

这样即便 Mutex 被污染，单个 handler 返回内部错误，server 仍可继续服务其他请求。

## 教训

1. **审查链不可跳过** — P2.3f 如果走了完整审查链，这个问题在合并前就能被发现
2. **`unwrap()` 在生产路径上的风险** — 即使是"不可能失败"的 Mutex lock，poison 机制使它在 panic 传播场景下成为生产隐患
3. **追溯审查仍然有效** — 对已合并代码补跑审查不是形式主义，真实地发现了问题并得到了修复
