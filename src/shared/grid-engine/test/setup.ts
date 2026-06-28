/**
 * Grid Engine 测试环境初始化。
 *
 * @remarks
 * 每个测试文件使用 vi.resetModules() 隔离 Registry 全局状态。
 * 对于 useGridEngine Hook 测试，使用 @testing-library/react 的 renderHook。
 */

import '@testing-library/jest-dom/vitest'
