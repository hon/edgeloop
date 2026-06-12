/** sleep 工具函数（可复用于 http/ 各模块） */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}
