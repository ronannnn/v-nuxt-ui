---
name: v-nuxt-ui-maintainer
description: 维护 v-nuxt-ui 仓库的组件、composable、示例或依赖时使用。检查公开注册和消费端边界，提取共享能力，并用实际构建与示例验证变更。
---

# 维护 v-nuxt-ui

## 1. 架构与目录边界
- 运行时源码位于 `src/runtime/`：
  - `src/runtime/infra/`：纯协议与本地查询适配层（`contracts.ts`、`client.ts`、`query.ts`、`local.ts`、`useResourceQuery.ts`、`useResourceAggregate.ts`、`useInfraForm.ts`、`useInfraSession.ts`）。
  - `src/runtime/components/`：核心组件库（`table/`、`form/`、`date-picker/`、`dashboard/`、`layout/`（含 `PageToolbar.vue`、`StatusPage.vue`、`Breadcrumb.vue`、`LockScreen.vue`、`Tabs.vue`）、`button/` 及企业级通用组件）。
  - `src/runtime/constants/`：共享常量（如 `layout.ts` 中的 `PAGE_TOOLBAR_NAV_UI`）。
  - `src/runtime/flow/` 与 `src/runtime/code/`：按 `vNuxtUI.features` 隔离的可选模块。
- 组件与自动导入注册表：
  - 新增或迁移公开组件时同步更新 `src/registrations/components.ts` 与 `tests/fixtures/component-names.json`。
  - 新增公开 Composable 或工具函数时同步更新 `src/registrations/imports.ts`（确保每个导出名唯一）。
  - 目录移动时在 `src/module.ts` 的兼容别名表中登记旧路径映射。

## 2. 编码与质量准则
- **SSR 安全**：跨组件共享状态必须使用 Nuxt `useState()`，禁止在模块顶层持有可变响应式单例；浏览器 DOM / `window` 访问必须置于客户端生命周期或 `import.meta.client` 守卫内。
- **双语国际化**：所有组件内面向用户的文案统一通过 `useLibraryLocale().text(zh, en)` 输出中英双语。
- **代码风格**：遵守 `@nuxt/eslint-config` 与 Nuxt UI stylistic 规则（无尾随逗号、1tbs 大括号风格）。

## 3. UI/UX 与交互一致性规范
- 设计系统基线以 [DESIGN.md](../../DESIGN.md) 为准，跨页面与跨组件的通用排版、导航层级、卡片微交互与工具栏规范详见 [references/ui-ux-guidelines.md](./references/ui-ux-guidelines.md)。
- 每次处理用户的 UI/UX 纠偏或审美反馈后，评估其是否合理且具共性；合理共性准则需同步补充到 `references/ui-ux-guidelines.md`（若同时面向业务消费端，则同步精简要点到 `v-nuxt-ui-consumer`）。

## 4. 验证门禁
每次修改完成后依次运行以下验证（详见 [references/verification-checklist.md](./references/verification-checklist.md)）：
1. `node --experimental-strip-types --test tests/*.test.mjs tests/unit/*.test.mjs`
2. `./node_modules/.bin/eslint .`
3. `./node_modules/.bin/nuxt-module-build build`
4. `./node_modules/.bin/nuxi prepare playground && ./node_modules/.bin/nuxi typecheck playground`
