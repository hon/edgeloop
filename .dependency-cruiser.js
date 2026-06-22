/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    /* 依赖边界规则 — 7 层单向依赖架构 */
    {
      name: 'shared-no-business-deps',
      comment: 'shared 层不能依赖任何业务层',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/(apps|ai-orchestrator|strategy-signal|trading-engine|market-interface|data-storage)/' },
    },
    {
      name: 'data-storage-scope',
      comment: 'data-storage 只能依赖 shared',
      severity: 'error',
      from: { path: '^src/data-storage/' },
      to: { path: '^src/(market-interface|trading-engine|strategy-signal|ai-orchestrator|apps)/' },
    },
    {
      name: 'market-interface-scope',
      comment: 'market-interface 只能依赖 data-storage 和 shared',
      severity: 'error',
      from: { path: '^src/market-interface/' },
      to: { path: '^src/(trading-engine|strategy-signal|ai-orchestrator|apps)/' },
    },
    {
      name: 'trading-engine-scope',
      comment: 'trading-engine 只能依赖 market-interface, data-storage 和 shared',
      severity: 'error',
      from: { path: '^src/trading-engine/' },
      to: { path: '^src/(strategy-signal|ai-orchestrator|apps)/' },
    },
    {
      name: 'strategy-signal-scope',
      comment: 'strategy-signal 只能依赖 trading-engine, market-interface, data-storage, shared',
      severity: 'error',
      from: { path: '^src/strategy-signal/' },
      to: { path: '^src/(ai-orchestrator|apps)/' },
    },
    {
      name: 'apps-scope',
      comment: 'apps 只能依赖 ai-orchestrator 和 shared',
      severity: 'error',
      from: { path: '^src/apps/' },
      to: { path: '^src/(strategy-signal|trading-engine|market-interface|data-storage)/' },
    },
    {
      name: 'no-circular',
      comment: '禁止循环依赖',
      severity: 'warn',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    includeOnly: '^src/',
    exclude: {
      path: '(node_modules|__tests__|test/|\\.test\\.|\\.spec\\.|dist/)',
    },
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    reporterOptions: {
      dot: {
        collapsePattern: 'node_modules/[^/]+',
      },
      text: {
        highlightFocused: true,
      },
    },
  },
};
