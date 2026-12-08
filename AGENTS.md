# v-nuxt-ui 开发与设计协作约定

## 1. 权威参考与技能入口

- **视觉与组件设计基线**：[DESIGN.md](./DESIGN.md)（现有主题、间距、表格密度与交互细节以本文件为准）。
- **维护本仓库（组件库 / Playground 示例）**：修改组件、Composable 或 Playground 页面前，先阅读 [skills/v-nuxt-ui-maintainer/SKILL.md](./skills/v-nuxt-ui-maintainer/SKILL.md) 与 [skills/v-nuxt-ui-maintainer/references/ui-ux-guidelines.md](./skills/v-nuxt-ui-maintainer/references/ui-ux-guidelines.md)。
- **消费端接入规范**：面向外部 Nuxt 应用的接入方式、组件选型与页面约定维护于 [skills/v-nuxt-ui-consumer/SKILL.md](./skills/v-nuxt-ui-consumer/SKILL.md)。

## 2. UI/UX 反馈沉淀准则

- 当用户对界面布局、对齐、卡片/表格密度、导航层级或交互细节提出调整意见或审美偏好时，应同步评估该诉求是否**合理且具有跨页面/跨组件的共性**（排除仅针对单页面特例的一次性文案或临时调试需求）。
- 凡判定为合理且具共性的 UI/UX 准则：
  1. 在当前相关组件或页面中按最高一致标准完整落地；
  2. 将通用维护规范沉淀至 [skills/v-nuxt-ui-maintainer/references/ui-ux-guidelines.md](./skills/v-nuxt-ui-maintainer/references/ui-ux-guidelines.md)；
  3. 若该规范同时适用于使用 `v-nuxt-ui` 构建业务页面的接入方，一并同步简明要点至 [skills/v-nuxt-ui-consumer/SKILL.md](./skills/v-nuxt-ui-consumer/SKILL.md)，确保后续开发与扩展直接对齐、不再反复踩坑。

## 3. 核心工程约束

- **组件复用优先**：优先使用 `@nuxt/ui` v4 原生组件（`UTabs`、`UNavigationMenu`、`USplitter`、`UEmpty` 等）与本库高阶组件（`VResourceTable`、`VResourceList`、`VResourceManager`、`VScrollArea` 等）；禁止在 Playground 或新模块中手写重复的基础表格、滚动区或条件查询 UI。
- **SSR 安全**：跨组件共享状态必须使用 Nuxt `useState()`，禁止在模块顶层持有可变响应式状态；DOM / `window` 访问置于客户端生命周期或 `import.meta.client` 守卫内。
- **双语与代码风格**：用户可见文案统一使用 `useLibraryLocale().text(zh, en)`；严格遵守仓库 ESLint 规范（单引号、无尾随逗号、`1tbs` 大括号、Vue 模板缩进与属性换行规则）。
- **验证与 Git 边界**：每次改动完成后按 [skills/v-nuxt-ui-maintainer/references/verification-checklist.md](./skills/v-nuxt-ui-maintainer/references/verification-checklist.md) 执行对应测试、ESLint、构建与 TypeCheck；除非用户明确要求，禁止执行 `git commit`。
