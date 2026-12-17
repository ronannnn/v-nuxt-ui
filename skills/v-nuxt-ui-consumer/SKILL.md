---
name: v-nuxt-ui-consumer
description: 在 Nuxt 应用接入 v-nuxt-ui，或从零搭建与 v-nuxt-ui Playground 视觉规范、多布局外壳、权限中心、复杂表格和表单一致的企业后台时使用。覆盖依赖配置、主题基线、go-infra 联调、权限规则库初始化与页面蓝图。
---

# 接入与搭建 `v-nuxt-ui` 应用

## 1. 从零搭建 Playground 同款应用的标准顺序

按以下顺序落盘可 1:1 复刻 Playground 的布局骨架、暗黑四阶层级、权限中心与表单表格交互（全部按默认前缀 `V` 编写）：

1. **底座初始化**：阅读 [references/app-bootstrap.md](./references/app-bootstrap.md)，安装核心与按需特性依赖，配置 `nuxt.config.ts`、`app/assets/css/main.css`、`app/app.config.ts`、`app/app.vue`（多页签 `KeepAlive` + 滚动记忆）、`app/layouts/default.vue`（`VLayoutDefault` + 全局菜单）与 `app/error.vue`。
2. **理解内置样式与默认行为（零额外样板代码）**：
   - `v-nuxt-ui` 已自动合并 Playground 完整的 `@nuxt/ui` 主题微调（`src/runtime/constants/appConfig.ts`，含 `sky`/`zinc` 主色调、`table` 零缝隙与固定列底色、右下角毛玻璃 `toast`、`button.base = 'cursor-pointer'` 等）与基础 CSS（`--ui-container`、`html/body/#__nuxt` 全高、`.dashboard-page` 与暗黑 `--v-shell-bg`），无需重复复制样板覆盖；宿主 `app/app.config.ts` 仅写需要个性化覆盖的键值即可。
   - **面包屑默认关闭**（`defaultAppSettings.showBreadcrumb = false`），配合 Chrome 多页签与紧凑顶栏不占高度；仅在需要时于外观设置中开启。
   - 无需安装 `@nuxt/content`；权限中心已内置独立资源导航组件。
3. **按场景生成业务页面与 `go-infra` 联动**：阅读 [references/page-blueprints.md](./references/page-blueprints.md)，按需生成登录、工作台首页、权限中心三页套、复杂表格 + 流程展开、标准 CRUD、大型表单/向导、主从工作台与系统设置页。
4. **查阅组件与协议清单**：94 个注册组件、`v-nuxt-ui/infra`、`v-nuxt-ui/access` 与类型子路径详情见 [references/components-and-infra.md](./references/components-and-infra.md)。

## 2. 快速配置与可选特性开关

```ts
export default defineNuxtConfig({
  modules: ['v-nuxt-ui', '@nuxt/ui', '@nuxtjs/i18n', '@vueuse/nuxt'],
  vNuxtUI: {
    prefix: 'V', // 默认前缀；仓库 Playground 配置为 'Pro'
    features: { access: true, flow: true, code: true, excel: true }
  }
})
```

- `features.access`（默认 `true`）：注册 `VAccessCatalog`、`VAccessPolicies`、`VAccessGrants`、`VAccessPermissionPreview`。
- `features.flow`（默认 `true`）：对应 `@vue-flow/core`、`@vue-flow/background`；权限溯源 DAG 需要保留 `true` 且宿主安装 `@vue-flow/core`，否则自动安全降级为提示占位。
- `features.code`（默认 `true`）：对应 `monaco-editor`、`shiki`、`sql-formatter`（`VSqlEditor`）。
- `features.excel`（默认 `true`）：对应 `exceljs`（Excel 导出）。
- 用户可见文案统一调用 `useLibraryLocale().text(zh, en)` 与 `@nuxtjs/i18n` 协同。

## 3. 组件选型速览（默认前缀 `V`，严守 `@nuxt/ui` v4 原生优先）

- **多布局外壳与系统基础**：`VLayoutDefault`、`VLayoutLogin`、`VLayoutLockScreen`、`VLayoutThemeEditor`、`VPageToolbar`、`VStatusPage`、`VChangelogVersion`、`VLayoutTabs`、`VLayoutBreadcrumb`、`useLayoutTabs`（`setTabDirty`）。
- **权限中心套件（`v-nuxt-ui/access`）**：`VAccessCatalog`、`VAccessPolicies`、`VAccessGrants`、`VAccessPermissionPreview`，通过 `useAccessManagement(createInfraAccessAdapter(client))` 直连 `go-infra` 后端（或 `createAccessBffAdapter` 对接自建 BFF）。
  - **初始化必查**：若接 `go-infra` 后规则库为空，务必检查后端是否在启动引导中显式执行 `RegisterResources` / `RegisterAPIs` / `RegisterMenus` / `RegisterComponents` 并为初始管理员授予 `/tables`、`/table-columns`、`/apis`、`/menu-resources` 查询权限（详见 [references/page-blueprints.md](./references/page-blueprints.md)）。
- **资源 CRUD、复杂表格与表单**：`VResourceManager`、`VResourceTable`（`:fill`、`#quick-filters`、`:card-view` + `#card`、`:show-history`、`#expanded`、`j`/`k`/`Enter` 键鼠导航）、`VResourceList`、`VSimpleTable`、`VAdvancedGrid`、`VForm`、`VStepForm`、`VFormSaveModalTemplate`、`VSelect`、`VTreeSelect`、`VAsyncSelect`、`VAsyncTreeSelect`、`VDatePicker`、`VCronInput`。
- **审计、可视化与工作台套件**：`VDetailDrawer`、`VRowHistoryDrawer`、`VVersionConflictDialog`、`VImportModal`、`VExportModal`、`VDeleteModal`、`VStatCard`、`VAnalyticsPanel`、`VBreakdownList`、`VAggregateChart`、`VJsonViewer`、`VDiffViewer`、`VKpiStrip`、`VSparkline`、`VEditableSubtable`、`VQuickFilterBar`、`VFlowLaneGraph`、`VSplitWorkspace`、`VApprovalFlow`、`VActivityFeed`、`VCommandCenter`、`VNotificationCenter`、`VShortcutHelp`、`VUnsavedBar`、`VCopyableText`、`VSensitiveText`、`VFileUploader`、`VAttachmentList`、`VDocumentPreview`、`VBatchTaskCenter`、`VSettingsSection`、`VSettingsRow`。
- **基础原生组件优先**：空态用 `UEmpty`，弹窗/抽屉用 `UModal` / `USlideover`，命令面板底座用 `UCommandPalette`。

## 4. `v-nuxt-ui/infra` 关键提醒

- 从 `v-nuxt-ui/infra` 导入 `createInfraClient`、`createLocalQuerySource`、`matchesFilter`、`useResourceQuery`、`useResourceAggregate`、`useInfraForm`、`useInfraSession`、`createDirtyPatch`。
- 使用纯前端内存源 `createLocalQuerySource` 时，默认 `permissions.actions.export` 与各列 `export` 均为 `false`；需显式授予后才开放 `VResourceTable` 导出按钮。

## 5. UI/UX 与页面编排避坑

- **单层顶栏与零溢出滚动**：`<VPageToolbar>` 或 `VResourceTable` 下方主容器使用 `flex min-h-0 flex-1 flex-col overflow-hidden`，纵向滚动统一由内部 `<VScrollArea class="min-h-0 flex-1" :enable-horizontal="false">` 承担。
- **大型单据表单**：超过 15 个字段优先采用顶部紧凑锚点 + 全宽 `<VForm>` 网格，避免双层左栏挤占输入宽度。
- **响应式 `<USplitter>` 与 `<KeepAlive>`**：Reka UI `<USplitter>` 会注入内联 `display: flex`，`hidden lg:flex` 必须挂在外层 `<div>` 上；同一多页签目录下同名路由（如 `index.vue`、`[id].vue`）须声明唯一 `defineOptions({ name })`。
- **微交互与圆角规范**：数字统一 `tabular-nums`；可点击卡片 Hover 仅 `cursor-pointer`；悬停按钮使用 `transition-opacity duration-150 ease-out`；带 `p-0.5` 边框分段开关使用外 `rounded-md` 配内 `rounded-sm`；交互图谱直接复用 `VFlowEditor`。
