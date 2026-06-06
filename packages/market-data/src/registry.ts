import type { DataSourcePlugin } from './plugin'

export class Registry {
  private plugins = new Map<string, DataSourcePlugin>()

  register(id: string, plugin: DataSourcePlugin): void {
    if (this.plugins.has(id)) {
      throw new Error(`Plugin "${id}" is already registered`)
    }
    this.plugins.set(id, plugin)
  }

  create(id: string, _config: Record<string, unknown>): DataSourcePlugin {
    const factory = this.plugins.get(id)
    if (!factory) {
      throw new Error(`Plugin "${id}" is not registered`)
    }
    return factory
  }

  availablePlugins(): string[] {
    return Array.from(this.plugins.keys())
  }
}

export const registry = new Registry()

export function createSource(id: string, config: Record<string, unknown>): DataSourcePlugin {
  return registry.create(id, config)
}
