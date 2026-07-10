use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};
use std::time::Instant;
use tonic::body::BoxBody;
use tower::{Layer, Service};
use tracing::Instrument as _;

use super::MetricsRegistry;

type BoxFuture<T, E> = Pin<Box<dyn Future<Output = Result<T, E>> + Send>>;

/// Tonic Tower layer，为每个 gRPC 请求注入 tracing span + 指标记录。
#[derive(Clone)]
pub struct MetricsLayer {
    metrics: Arc<MetricsRegistry>,
}

impl MetricsLayer {
    pub fn new(metrics: Arc<MetricsRegistry>) -> Self {
        Self { metrics }
    }
}

impl<S> Layer<S> for MetricsLayer {
    type Service = MetricsService<S>;

    fn layer(&self, service: S) -> Self::Service {
        MetricsService {
            inner: service,
            metrics: self.metrics.clone(),
        }
    }
}

#[derive(Clone)]
pub struct MetricsService<S> {
    inner: S,
    metrics: Arc<MetricsRegistry>,
}

impl<S, ReqBody> Service<http::Request<ReqBody>> for MetricsService<S>
where
    S: Service<http::Request<ReqBody>, Response = http::Response<BoxBody>> + Clone + Send + 'static,
    S::Future: Send,
    ReqBody: Send + 'static,
{
    type Response = S::Response;
    type Error = S::Error;
    type Future = BoxFuture<Self::Response, Self::Error>;

    fn poll_ready(&mut self, cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.inner.poll_ready(cx)
    }

    fn call(&mut self, req: http::Request<ReqBody>) -> Self::Future {
        let method = req.uri().path()
            .rsplit('/')
            .next()
            .unwrap_or("unknown")
            .to_string();

        self.metrics.active_requests.inc();
        let start = Instant::now();
        let metrics = self.metrics.clone();
        let span = tracing::info_span!("grpc_request", method = %method);

        // ponytail: clone 以规避 Service 的 &mut self 签名限制
        let mut inner = self.inner.clone();

        let fut = async move {
            let result = inner.call(req).await;
            let elapsed = start.elapsed().as_secs_f64() * 1000.0;

            metrics.active_requests.dec();
            metrics.request_duration_ms
                .with_label_values(&[&method])
                .observe(elapsed);

            let status = match &result {
                Ok(_) => "ok",
                Err(_) => "error",
            };
            metrics.requests_total
                .with_label_values(&[&method, status])
                .inc();

            result
        };

        Box::pin(fut.instrument(span))
    }
}
