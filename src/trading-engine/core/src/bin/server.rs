use std::net::SocketAddr;
use clap::Parser;
use tokio::signal;
use tonic::transport::Server;
use tracing::{info, warn};

use trading_engine_core::broker::registry::BrokerRegistry;
use trading_engine_core::engine::OrderManager;
use trading_engine_core::pg::run_migrations;
use trading_engine_core::server::TradingEngineService;
use trading_engine_core::pb::trading_engine_server::TradingEngineServer;

#[derive(Parser, Debug)]
#[command(name = "trading-engine-server", about = "Edgeloop Trading Engine gRPC Server")]
struct Cli {
    /// gRPC server 监听端口
    #[arg(long, default_value = "50051", env = "TRADING_ENGINE_PORT")]
    port: u16,

    /// PostgreSQL 连接串（可选，不传则无持久化）
    #[arg(long, env = "DATABASE_URL")]
    pg_url: Option<String>,

    /// 日志格式：compact（默认）或 json
    #[arg(long, default_value = "compact", env = "LOG_FORMAT")]
    log_format: String,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cli = Cli::parse();

    // 初始化 tracing
    match cli.log_format.as_str() {
        "json" => {
            tracing_subscriber::fmt()
                .json()
                .init();
        }
        _ => {
            tracing_subscriber::fmt()
                .compact()
                .init();
        }
    }

    info!(
        port = %cli.port,
        pg = %cli.pg_url.is_some(),
        log_format = %cli.log_format,
        "starting trading-engine-server"
    );

    // 初始化 PG 连接池
    let pg_pool = if let Some(ref url) = cli.pg_url {
        let pool = sqlx::PgPool::connect(url).await
            .map_err(|e| {
                warn!(error = %e, "failed to connect to PostgreSQL, continuing without persistence");
                e
            })?;
        run_migrations(&pool).await
            .map_err(|e| {
                warn!(error = %e, "migration failed, continuing");
            })
            .ok();
        Some(pool)
    } else {
        None
    };

    // 构造 OrderManager
    let order_manager = if let Some(pool) = pg_pool.as_ref() {
        let risk_chain = std::sync::Arc::new(trading_engine_core::engine::risk::RiskChain::new(vec![]));
        OrderManager::with_pg(pool.clone(), risk_chain)
    } else {
        OrderManager::new()
    };

    // BrokerRegistry — ponytail: 当前无外部 Broker 注册，仅创建空注册表
    let broker_registry = BrokerRegistry::new();

    let service = TradingEngineService::new(order_manager, broker_registry, pg_pool);

    let addr: SocketAddr = ([0, 0, 0, 0], cli.port).into();
    info!("gRPC server listening on {}", addr);

    Server::builder()
        .add_service(TradingEngineServer::new(service))
        .serve_with_shutdown(addr, async {
            signal::ctrl_c().await.expect("failed to listen for SIGINT");
            info!("received SIGINT, shutting down gracefully");
        })
        .await?;

    info!("server stopped");
    Ok(())
}
