use std::net::SocketAddr;
use std::sync::Arc;
use clap::Parser;
use tokio::signal;
use tonic::transport::Server;
use tracing::{info, warn};

use trading_engine_core::broker::registry::BrokerRegistry;
use trading_engine_core::engine::OrderManager;
use trading_engine_core::store::run_migrations;
use trading_engine_core::server::TradingEngineService;
use trading_engine_core::pb::trading_engine_server::TradingEngineServer;
use trading_engine_core::telemetry;

#[derive(Parser, Debug)]
#[command(name = "trading-engine-server", about = "Edgeloop Trading Engine gRPC Server")]
struct Cli {
    /// gRPC server 监听端口
    #[arg(long, default_value = "50051", env = "TRADING_ENGINE_PORT")]
    port: u16,

    /// Metrics HTTP 端口（/metrics 端点）
    #[arg(long, default_value = "50052", env = "TRADING_ENGINE_METRICS_PORT")]
    metrics_port: u16,

    /// PostgreSQL 连接串（可选，不传则无持久化）
    #[arg(long, env = "DATABASE_URL")]
    pg_url: Option<String>,

    /// 日志格式：compact（默认）或 json
    #[arg(long, default_value = "compact", env = "LOG_FORMAT")]
    log_format: String,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 从项目根 .env 加载环境变量（幂等，已存在的变量不会被覆盖）
    dotenvy::dotenv().ok();

    let cli = Cli::parse();

    // 初始化 tracing
    telemetry::init_tracing(cli.log_format.as_str() == "json");

    // 初始化 metrics
    let metrics = telemetry::create_metrics();

    // 启动 metrics HTTP server
    let metrics_addr: SocketAddr = ([0, 0, 0, 0], cli.metrics_port).into();
    let metrics_handle = tokio::spawn(
        telemetry::http::serve_metrics(metrics_addr, Arc::new(metrics.registry.clone()))
    );

    info!(
        port = %cli.port,
        metrics_port = %cli.metrics_port,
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
        let risk_chain = Arc::new(trading_engine_core::engine::risk::RiskChain::new(vec![]));
        OrderManager::with_pg(pool.clone(), risk_chain)
    } else {
        OrderManager::new()
    };

    // BrokerRegistry — 注册可用 Broker
    let mut broker_registry = BrokerRegistry::new();
    broker_registry.register("paper", trading_engine_core::broker::paper::create_paper_broker);
    broker_registry.register("okx", trading_engine_core::broker::okx::create_okx_broker);

    let service = TradingEngineService::new(order_manager, broker_registry, pg_pool);

    let addr: SocketAddr = ([0, 0, 0, 0], cli.port).into();
    info!("gRPC server listening on {}", addr);

    Server::builder()
        .layer(telemetry::MetricsLayer::new(metrics))
        .add_service(TradingEngineServer::new(service))
        .serve_with_shutdown(addr, async {
            signal::ctrl_c().await.expect("failed to listen for SIGINT");
            info!("received SIGINT, shutting down gracefully");
        })
        .await?;

    // 关闭 metrics server
    metrics_handle.abort();

    info!("server stopped");
    Ok(())
}
