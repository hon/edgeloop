/** 菜单项定义，支持递归嵌套子菜单 */
export interface MenuItem {
  /** 唯一标识，用于页面切换和激活态判断 */
  key: string
  /** 显示文本 */
  label: string
  /** 图标标识（当前使用 emoji） */
  icon?: string
  /** 对应的页面组件标识。有 children 时，点击父项导航到此页 */
  page: string
  /** 子菜单项（支持无限嵌套） */
  children?: MenuItem[]
}

/** 菜单配置 — 修改此数组即可增删菜单 */
export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs' },
    ],
  },
]

/** Page key → 页面标题映射 */
export const PAGE_TITLES: Record<string, string> = {
  'overview': '数据同步',
  'sync-detail': '同步详情',
  'sync-config': '配置管理',
  'sync-logs': '日志查看',
}
