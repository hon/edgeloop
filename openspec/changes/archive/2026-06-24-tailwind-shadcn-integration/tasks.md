## 1. 安装依赖

- [x] 1.1 admin/web 安装 Tailwind CSS 4：`tailwindcss@latest @tailwindcss/vite@latest`
- [x] 1.2 admin/web 安装 shadcn 所需依赖：`tailwindcss-animate class-variance-authority clsx tailwind-merge lucide-react`
- [x] 1.3 admin/web 配置 Tailwind + 手写 components.json + lib/utils（跳过交互式 init）
- [x] 1.4 安装 button 组件：`npx shadcn@latest add button`
- [x] 1.5 安装 dialog、select、table、tabs、card、badge、input 组件

## 2. 配置 Tailwind 4 与 Vite

- [x] 2.1 admin/web 的 `vite.config.ts` 添加 `@tailwindcss/vite` 插件
- [x] 2.2 `components.json` 已创建
- [x] 2.3 `lib/utils.ts`（cn() 函数）已创建
- [x] 2.4 `index.css` 已更新为 `@import "tailwindcss"` + shadcn 主题变量

## 3. 验证

- [x] 3.1 运行 `pnpm --filter @hon/edgeloop/admin test` 确认现有测试通过（16/16 ✅）
- [x] 3.2 更新 vite.config.ts 添加 `resolve.alias` 修复 workspace 包解析
- [x] 3.3 构建验证通过（`vite build` 输出 35.59 kB CSS + 269.38 kB JS）
