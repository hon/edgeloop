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
  /** 对应的 URL path（HashRouter 格式，如 "/sync"） */
  path: string
  /** 子菜单项（支持无限嵌套） */
  children?: MenuItem[]
  /** 仅 admin 角色可见（前端过滤） */
  adminOnly?: boolean
}

/** 菜单配置 — 修改此数组即可增删菜单 */
export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    path: '/overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail', path: '/sync' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config', path: '/config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs', path: '/logs' },
    ],
  },
  {
    key: 'system',
    label: '系统管理',
    icon: '⚙️',
    page: 'users',
    path: '/users',
    /** 仅 admin 角色可见。前端通过 Sidebar 组件过滤 */
    adminOnly: true,
  },
]

/** Page key → 页面标题映射 */
export const PAGE_TITLES: Record<string, string> = {
  'overview': '数据同步',
  'sync-detail': '同步详情',
  'sync-config': '配置管理',
  'sync-logs': '日志查看',
  'users': '用户管理',
}

/** Hash path → Page key 映射，用于从 URL hash 解析当前页面 */
export const PATH_TO_PAGE: Record<string, string> = {
  '/overview': 'overview',
  '/sync': 'sync-detail',
  '/config': 'sync-config',
  '/logs': 'sync-logs',
  '/users': 'users',
}
