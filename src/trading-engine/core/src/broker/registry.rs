use super::BrokerGateway;
use std::collections::HashMap;
use std::sync::Arc;

type BrokerFactory = Box<dyn Fn(&serde_json::Value) -> Box<dyn BrokerGateway> + Send>;

/// Broker 工厂注册表 + 已初始化 Adapter 实例缓存。
///
/// # 设计
///
/// - `factories`：按名称注册的工厂闭包（接收配置，返回 Adapter 实例）
/// - `instances`：已初始化的 Adapter 实例（首次 `get()` 时自动从工厂创建）
///
/// ponytail: 当前工厂闭包签名固定为 `(&BrokerConfig) -> Box<dyn BrokerGateway>`。
/// 如果未来需要更灵活的构造参数（如依赖注入），可改为 `Fn(...) + Send + Sync` 并引入 async factory。
pub struct BrokerRegistry {
    factories: HashMap<String, BrokerFactory>,
    instances: HashMap<String, Arc<dyn BrokerGateway>>,
}

impl BrokerRegistry {
    pub fn new() -> Self {
        Self {
            factories: HashMap::new(),
            instances: HashMap::new(),
        }
    }

    /// 注册 Broker 工厂。
    pub fn register<F>(&mut self, name: &str, factory: F)
    where
        F: Fn(&serde_json::Value) -> Box<dyn BrokerGateway> + Send + 'static,
    {
        self.factories.insert(name.to_string(), Box::new(factory));
    }

    /// 获取 Broker Adapter 实例（首次调用时自动从工厂创建）。
    pub fn get(&mut self, name: &str) -> Result<Arc<dyn BrokerGateway>, super::super::Error> {
        if let Some(instance) = self.instances.get(name) {
            return Ok(instance.clone());
        }
        let factory = self.factories
            .get(name)
            .ok_or_else(|| super::super::Error::BrokerNotRegistered(name.to_string()))?;
        let broker = factory(&serde_json::Value::Null);
        let broker = Arc::<dyn BrokerGateway>::from(broker);
        self.instances.insert(name.to_string(), broker.clone());
        Ok(broker)
    }

    /// 返回已注册的 Broker 名称列表。
    pub fn registered_names(&self) -> Vec<String> {
        self.factories.keys().cloned().collect()
    }
}

impl Default for BrokerRegistry {
    fn default() -> Self {
        Self::new()
    }
}
