import type { DataSourcePlugin } from './plugin'

/**
 * 数据源插件注册中心。
 *
 * 采用单例模式管理所有已注册的插件实例，
 * 支持按 ID 注册、查找和创建数据源。
 */
export class Registry {
  private plugins = new Map<string, DataSourcePlugin>()

  /**
   * 注册一个数据源插件。
   *
   * @param id - 插件唯一标识
   * @param plugin - 插件实例
   * @throws 同一 ID 重复注册时抛出错误
   */
  register(id: string, plugin: DataSourcePlugin): void {
    if (this.plugins.has(id)) {
      throw new Error(`Plugin "${id}" is already registered`)
    }
    this.plugins.set(id, plugin)
  }

  /**
   * 获取已注册的插件实例。
   *
   * @param id - 插件标识
   * @param _config - 运行时配置（当前保留，未来用于工厂模式）
   * @returns 插件实例
   * @throws 未注册时抛出错误
   */
  create(id: string, _config: Record<string, unknown>): DataSourcePlugin {
    const factory = this.plugins.get(id)
    if (!factory) {
      throw new Error(`Plugin "${id}" is not registered`)
    }
    return factory
  }

  /** 返回所有已注册的插件 ID 列表 */
  availablePlugins(): string[] {
    return Array.from(this.plugins.keys())
  }
}

/** 全局默认的注册中心实例 */
export const registry = new Registry()

/**
 * 便捷函数：从全局注册中心创建数据源。
 *
 * @param id - 插件标识
 * @param config - 连接配置
 * @returns 数据源插件实例
 */
export function createSource(id: string, config: Record<string, unknown>): DataSourcePlugin {
  return registry.create(id, config)
}
