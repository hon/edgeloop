---
title: 前端 dev-only 默认凭据/调试开关用 import.meta.env.DEV 守卫，双分支测试 + 产物 grep 验证
topic: frontend-dev-only-gate
related_skills: [test-quality]
gotcha: "用 `import.meta.env.DEV` 做条件守卫时 Vite 在 `vite build` 阶段把它静态替换为 `false`，死分支（含默认凭据字面量）会被剔除——所以预填默认账号/调试开关可以只靠 `const isDev = import.meta.env.DEV`，不需要自定义 `VITE_*` env；但测试必须补 `vi.stubEnv('DEV', false)` 分支（断言不预填、不渲染提示，`afterEach` 调 `vi.unstubAllEnvs()`），并在 build 后 grep `dist/` 确认凭据字面量未进生产产物。注意 seed 脚本的默认密码需与预填值一致，否则「一键登录」不成立。"
date: 2027-01-01
updated: 2027-01-01
---

# 前端 dev-only 默认凭据/调试开关用 import.meta.env.DEV 守卫，双分支测试 + 产物 grep 验证

- domain: `orchestration-ai`
- related: 变更 `admin-login-hint-and-logout`

## 上下文

Admin 登录页需要「开发环境预填 admin/admin123 并提示，生产构建不出现任何凭据」，同时不能给运维留一个需要维护的自定义 env 开关。

## 问题

1. 自定义 `VITE_SHOW_DEMO_LOGIN` 开关要多一份配置与文档，且默认值仍要写死，与「仅 dev」诉求等价却更啰嗦。
2. 只测 dev 分支的测试在 CI（DEV 默认 `true`）全绿，但生产分支渲染出凭据也不会被发现。
3. 预填值 `admin123` 与 `scripts/seed-admin-user.ts` 的 `SEED_ADMIN_PASSWORD`（必填、无默认）不一致时，预填的「默认账号」根本登不上。

## 解决方案

1. `Login.tsx` 里 `const isDev = import.meta.env.DEV`，用 `useState(isDev ? 'admin' : '')` 初始化，并把提示行放在 `isDev && (...)` 中。`vite build` 时 `DEV` 被静态折叠为 `false`，死分支与凭据字面量不进入产物。
2. 测试必须覆盖两条分支：默认（DEV）断言预填 + 提示可见；`vi.stubEnv('DEV', false)` 断言输入框为空且无提示文字，`afterEach` 调 `vi.unstubAllEnvs()` 防泄漏到其他用例。
3. 交付前 `pnpm --filter @hon/edgeloop-admin build && grep -r admin123 dist/` 确认生产产物不含凭据。
4. README「使用」一节写明 seed 命令需 `SEED_ADMIN_PASSWORD=admin123`，否则预填与实际密码不一致。

## 关联

- `src/apps/admin/web/src/pages/Login.tsx`、`src/apps/admin/web/src/pages/Login.test.tsx`
- `scripts/seed-admin-user.ts`
- 变更 `admin-login-hint-and-logout` 的 `design.md` D2
