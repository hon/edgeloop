use std::net::SocketAddr;
use std::sync::Arc;
use prometheus::{Registry, TextEncoder};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tracing::{info, warn};

/// 启动简单的 HTTP 服务器提供 Prometheus `/metrics` 端点。
///
/// ponytail: 使用 tokio TcpListener 手动写 HTTP 响应，零额外依赖。
/// 生产环境应通过反向代理暴露此端点。
pub async fn serve_metrics(addr: SocketAddr, registry: Arc<Registry>) -> Result<(), std::io::Error> {
    let listener = TcpListener::bind(addr).await?;
    info!(addr = %addr, "metrics HTTP server started");

    loop {
        let (mut stream, peer) = match listener.accept().await {
            Ok(conn) => conn,
            Err(e) => {
                warn!(error = %e, "metrics accept failed");
                continue;
            }
        };

        let reg = registry.clone();
        tokio::spawn(async move {
            let mut buf = [0u8; 1024];
            if let Err(e) = stream.read(&mut buf).await {
                warn!(error = %e, peer = %peer, "metrics read failed");
                return;
            }

            let metric_families = reg.gather();
            let encoder = TextEncoder::new();
            let text = encoder.encode_to_string(&metric_families)
                .unwrap_or_else(|_| "encode error".into());

            let response = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/plain; version=0.0.4\r\nContent-Length: {}\r\n\r\n{}",
                text.len(),
                text
            );

            if let Err(e) = stream.write_all(response.as_bytes()).await {
                warn!(error = %e, peer = %peer, "metrics write failed");
            }
        });
    }
}
