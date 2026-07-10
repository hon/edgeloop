//! # trading-engine-core
//!
//! Edgeloop 交易引擎核心库。
//!
//! 提供订单状态机、风控检查链、Broker Adapter 框架、gRPC 服务定义等交易执行核心能力。
//!
//! ## 模块结构
//!
//! | 模块 | 职责 | 状态 |
//! |------|------|------|
//! | `state` | 订单、持仓、账户等核心类型 | ✅ 已实现 |
//! | `market_type` | 市场类型枚举 | ✅ 已实现 |
//! | `broker` | BrokerGateway trait、注册表 | ✅ 骨架 |
//! | `engine` | OrderManager、风控链 | ✅ 已实现 |
//! | `pg` | PostgreSQL 持久化 | ✅ 已实现 |
//! | `server` | gRPC server | ✅ 已实现 |
//! | `telemetry` | 追踪与可观测性 | ✅ 已实现 |
//! | `pb` | protobuf 生成代码 | 🔄 build.rs 生成 |
//!
//! ## 架构文档
//!
//! 见 `openspec/specs/global/broker-gateway-architecture.md`

pub mod state;
pub mod market_type;

pub mod broker;

// ponytail: telemetry 模块当前为骨架占位，
// 后续 Phase 2.3f（第二阶段）逐步实现完整逻辑。
pub mod engine;
pub mod store;
pub mod server;
pub mod telemetry;

/// protobuf 生成的 gRPC 类型和服务。
pub mod pb {
    tonic::include_proto!("trading_engine");
}

// ---------------------------------------------------------------------------
// 统一错误类型
// ---------------------------------------------------------------------------

use thiserror::Error;

/// 交易引擎统一错误类型。
#[derive(Error, Debug)]
pub enum Error {
    #[error("Broker 未注册: {0}")]
    BrokerNotRegistered(String),

    #[error("Broker 错误: {0}")]
    Broker(String),

    #[error("状态机错误: {0}")]
    StateMachine(String),

    #[error("风控拒绝: {rule} - {reason}")]
    RiskRejection {
        rule: String,
        reason: String,
    },

    #[error("持久化错误: {0}")]
    Persistence(String),

    #[error("gRPC 错误: {0}")]
    Grpc(Box<tonic::Status>),
}

impl From<Box<dyn std::error::Error>> for Error {
    fn from(e: Box<dyn std::error::Error>) -> Self {
        Error::Broker(e.to_string())
    }
}

impl From<tonic::Status> for Error {
    fn from(s: tonic::Status) -> Self {
        Error::Grpc(Box::new(s))
    }
}
