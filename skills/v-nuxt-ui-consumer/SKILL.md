---
name: v-nuxt-ui-consumer
description: 在 Nuxt 应用接入 v-nuxt-ui 的资源表格、表单、仪表盘、多布局外壳、企业级高阶套件和 infra 客户端时使用。根据实际库版本选择组件、配置前缀并验证宿主中的权限、导出与数据流程。
---

# 接入 v-nuxt-ui

## 1. 快速配置与前缀规范

- 在宿主 `nuxt.config.ts` 注册 `@nuxt/ui`（`>=4.13.0`）与 `v-nuxt-ui`：

```ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', 'v-nuxt-ui'],
  vNuxtUI: {
    prefix: 'V', // 默认前缀；仓库 Playground 配置为 'Pro'
    features: { flow: true, code: true, excel: true, access: true }
  }
})
```

- 按需裁剪可选依赖：`features.access`（默认 `true`）注册开箱即用的权限中心套件；`features.flow` 对应 `@vue-flow/core`、`@vue-flow/background`（若需在权限中心渲染权限溯源图谱 `VAccessPermissionPreview`，需保留 `features.flow: true` 并安装 `@vue-flow/core` 与 `@vue-flow/background`，否则自动降级为提示占位）；`features.code` 对应 `monaco-editor`、`shiki`、`sql-formatter`；`features.excel` 对应 `exceljs`。
- 所有用户界面文案内置中英双语切换，直接调用 `useLibraryLocale()` 即可与 `@nuxtjs/i18n` 协同。

## 2. 组件选型矩阵（默认前缀 `V`，严守 `@nuxt/ui` v4 原生优先）

- **多布局外壳、工具栏与状态页**：
  - `VLayoutDefault`：统一多布局容器（`sidebar` / `sidebar-mixed` / `header` / `mixed`），支持 Chrome 多页签 + `keepalive`、`brand`、`#sidebar-bottom` 槽位、菜单 `shortLabel`（双列左轨短标签）、`onLogout` 与 `onUnlock`；
  - `VLayoutLogin`：企业居中登录页与分栏布局（`variant="centered" | "split"`、`#logo` / `#sso` / `#footer` 槽位、`embedded` 模式）；
  - `VLayoutLockScreen`：6 位 OTP PIN / 密码锁屏（`mode="pin" | "password"`，按锁屏态按需启停计时器）；
  - `VLayoutThemeEditor`：外观/布局偏好抽屉（支持 `embedded` 嵌入独立设置页）；
  - `VPageToolbar`：`44px` 次级页头导航工具栏（左侧 `UNavigationMenu`、右侧操作区）；
  - `VStatusPage`：`403`/`404`/`500`/`503`/`empty` 统一状态页；
  - `VChangelogVersion`：版本更新日志与时间线抽屉（推荐开启 `hide-trigger` 由用户菜单/命令面板触发，支持 `:page-size` 与 `server-side` 增量加载）；
  - 辅助外壳与标签管理：`VLayoutTabs`、`VLayoutBreadcrumb`、`useLayoutTabs`（含 `setTabDirty` 页签未保存保护）。
- **资源 CRUD、复杂表格与列表**：
  - `VResourceManager`：集成查询表、创建/编辑弹窗、详情抽屉、变更历史、CSV 导入与 409 冲突处理的完整 CRUD 容器；
  - `VResourceTable`：对接 `QuerySource`，支持 `:fill` 贴边铺满、`:card-view` + `#card` 卡片视图、`:layout`（`'table' | 'card'`）、`#quick-filters`、`:show-history`、`#expanded` 展开区、`j`/`k`/`ArrowUp`/`ArrowDown`/`Enter` 键盘行导航、列固定/宽度持久化、树形行、偏移/游标分页、NDJSON/CSV/Excel 导出与单一 `⋯` 行操作菜单；
  - `VResourceList`、`VSimpleTable`、`VAdvancedGrid`：轻量选择器/侧栏列表与高性能数据栅格。
- **声明式表单与选择器**：
  - `VForm`（24 栅格 + Zod 校验，内置 `input`、`select`、`tags`、`date-picker`、`async-select`、`async-tree-select`、`sql-editor` 等字段）；
  - `VStepForm`（`UStepper` + `VForm`，支持 `orientation` 与 `stickyFooter`）；
  - `VFormSaveModalTemplate` / `VFormSaveModalTemplateWithApi`（支持 `presentation="modal" | "slideover"` 与字段级变更确认 Diff）；
  - `VSelect`、`VTreeSelect`、`VAsyncSelect`、`VAsyncTreeSelect`、`VDatePicker`、`VDatePickerInput`、`VCronInput`（附带 `getNextCronDates` 预览未来 5 次执行）。
- **详情、审计历史与导入导出**：
  - `VDescriptionList`、`VDetailDrawer`、`VRowHistoryDrawer`（对接 `client.audit().rowHistory`，内置按操作类型筛选、防抖检索、`JSON` 差异展开与加载更多）、`VVersionConflictDialog`（409 乐观锁冲突解决）、`VImportModal`、`VExportModal`、`VDeleteModal`。
- **仪表盘、数据可视化与企业级高阶套件**：
  - 数据展示：`VStatCard`、`VAnalyticsPanel`、`VBreakdownList`、`VAggregateChart`（`POST {base}/aggregate`）、`VCircleProgress`、`VJsonViewer`（搜索、只看差异与 `computeLineDiff`）、`VDiffViewer`（`unified` / `split`）、`VKpiStrip`、`VSparkline`、`VEditableSubtable`、`VQuickFilterBar`；
  - 流程与工作台：`VFlowLaneGraph`（居中对称竖直多主线有向图 + 重要时间刻度 + 阻断诊断面板）、`VSplitWorkspace`、`VApprovalFlow`、`VActivityFeed`；
  - 交互与附件基建：`VCommandCenter`、`VNotificationCenter`、`VShortcutHelp`、`VUnsavedBar`、`VCopyableText`、`VSensitiveText`、`VFileUploader`、`VAttachmentList`、`VDocumentPreview`、`VBatchTaskCenter`、`VSettingsSection`（`variant="card" | "plain"`、`unboxed`）、`VSettingsRow`。
- **基础原生组件优先**：空态用 `UEmpty`，通用弹窗/抽屉用 `UModal` / `USlideover`，命令面板底座用 `UCommandPalette`。

## 3. `v-nuxt-ui/infra` 协议与本地数据源

- 从 `v-nuxt-ui/infra` 导入 `createInfraClient`、`createLocalQuerySource`、`matchesFilter`、`useResourceQuery`、`useResourceAggregate`、`useInfraForm`、`useInfraSession`、`createDirtyPatch`。
- **远程资源**：`const orders = client.resource<OrderRow>('/orders', 'orders')`。
- **纯前端内存数据源**：`createLocalQuerySource({ rows, fields, resource, permissions })` 默认已实现 `query`、`exportAll`、`metadata`、`permissions`。
  - **关键提醒**：默认 `permissions.actions.export` 与各列 `export` 为 `false`；若要在本地表中使用 `VResourceTable` 原生 `Excel`/`CSV` 导出，需在 `permissions` 中显式授予 `actions: { ..., export: true }` 及对应列的 `export: true`。
- **领域客户端**：`client.views()`（查询视图与列元数据）、`client.audit()`（行变更历史）、`client.permissions()`（RBAC/策略诊断/菜单权限）、`client.system()`（认证与部门角色）。
- 全量 94 个组件目录与协议详情见 [references/components-and-infra.md](./references/components-and-infra.md)。

### 3.1 权限中心套件（`v-nuxt-ui/access`，1:1 复用库内规范界面与交互）

- **内置整页套件**（由 `features.access` 控制，默认开启）：
  - `VAccessCatalog`：规则库视图（左栏资源目录导航 + 右栏全量接口/表/列/行/菜单/组件/委派能力清单与动作映射）。
  - `VAccessPolicies`：权限策略工作台（`VResourceTable` + 策略分类展开 `rules` 与行范围 `rowRules` + 新建/编辑策略与规则抽屉 + 单策略生效预览）。
  - `VAccessGrants`：授权管理工作台（按角色 / 按部门 / 按成员三轨矩阵、批量授权与继承关系说明、`VAccessPermissionPreview` 生效权限预览、单点权限诊断 + 权限溯源 DAG 图谱）。
  - `VAccessPermissionPreview`：独立可复用的生效权限预览 + 权限溯源组件（支持 `target-type="user" | "role" | "department" | "policy"`）。
- **直连 `go-infra` 后端（标准接入模式，推荐）**：

```ts
// app/composables/useAppAccess.ts
import { createInfraAccessAdapter, useAccessManagement } from 'v-nuxt-ui/access'

export function useAppAccess() {
  const client = useInfraClient() // 宿主封装好的 createInfraClient({ baseURL: '/api', ... })
  const adapter = createInfraAccessAdapter(client, {
    // 默认按 go-infra 约定路径映射，可按后端路由覆盖：
    // paths: { policies: '/policies', bindings: '/policy-bindings', tables: '/tables', columns: '/columns', roles: '/roles', departments: '/departments', users: '/users' }
  })
  return useAccessManagement(adapter)
}
```

```vue
<!-- app/pages/access/grants.vue（catalog.vue / policies.vue 同理使用 <VAccessCatalog> / <VAccessPolicies>） -->
<script setup lang="ts">
const access = useAppAccess()
</script>

<template>
  <VAccessGrants :manager="access" />
</template>
```

- **直连自定义 BFF**：若业务层像 Playground 一样自建了聚合 BFF（`/context`、`/subjects`、`/policies`、`/preview` 等），使用 `createAccessBffAdapter({ client, workspaceResource, usersSource, onMutated })` 创建适配器后传入 `<VAccessGrants :adapter="adapter" />` 或 `useAccessManagement(adapter)`；若多页面共享状态或需追加自定义按钮，可由宿主 composable 创建一次 `manager` 并通过 `:manager="access"` 传入，利用 `#header-end`（`VAccessCatalog`）、`#toolbar-start`（`VAccessPolicies`）、`#readonly-banner-action`（`VAccessGrants`）与 `#no-access-actions` 插槽扩展交互。
- **溯源图谱依赖**：权限溯源 DAG 需要安装 `@vue-flow/core`、`@vue-flow/background` 且保持 `vNuxtUI.features.flow: true`；未启用时组件自动安全降级为 `UEmpty`/`UAlert` 提示，不阻断构建与运行。

## 4. 类型导入与子路径约定

- 从 `v-nuxt-ui/types` 或按领域子目录导入组件导出类型（推荐规范子路径，均由模块自动建立 `#v` 别名）：
  - `v-nuxt-ui/access`：`AccessManagementAdapter`、`AccessManagementState`、`AccessContext`、`AccessPolicy`、`AccessPolicyRule`、`AccessPolicyRowRule`、`AccessPolicyBinding`、`AccessPreview`、`AccessCapabilities`、`createInfraAccessAdapter`、`createAccessBffAdapter`、`useAccessManagement`、`buildLocalAccessPreview`、`buildProvenanceGraph`、`evaluatePermissionTrace`
  - `#v/components/data/EditableSubtable.vue`（`EditableSubtableColumn`）
  - `#v/components/data/DescriptionList.vue`（`DescriptionItem`）
  - `#v/components/data/KpiStrip.vue`（`KpiStripItem`）
  - `#v/components/files/FileUploader.vue`（`UploadedAttachment`）
  - `#v/components/files/ExportModal.vue`（`ExportColumnOption`、`ExportFormat`）
  - `#v/components/feedback/ApprovalFlow.vue`（`ApprovalFlowStep`）
  - `#v/components/feedback/ActivityFeed.vue`（`ActivityFeedItem`）
  - `#v/components/feedback/NotificationCenter.vue`（`NotificationCenterItem`）
  - `#v/utils/download`（`triggerFileDownload`、`triggerFileDownloadFromUrl`）
- 历史直接路径 `#v/components/<File>.vue`、`#v/components/layout/default.vue`、`#v/components/simple-table/index.vue` 与 `#v/utils/download/tagA` 均已在模块中保留向后兼容别名，已有代码不会中断。

## 5. 页面编排与 UI/UX 关键避坑

- **单层顶栏与防滚动抖动**：`<VPageToolbar>` 下方的表格、设置台与工作台统一采用 `flex min-h-0 flex-1 flex-col overflow-hidden` 贴边铺满；外层 `<main>` 始终 `overflow-hidden`，纵向滚动统一由页面内 `<VScrollArea class="min-h-0 flex-1" :enable-horizontal="false">` 承接。需要垂直居中的容器为 `viewport-class` 传入 `[&>div]:!flex [&>div]:min-h-full [&>div]:flex-col`。
- **大型表单防溢出**：超过 15 个字段的单据优先使用顶部紧凑锚点 + 全宽输入网格（外层 `<VScrollArea :enable-horizontal="false">`），避免双层左栏挤占填写宽度。
- **响应式 `<USplitter>` 与 `<KeepAlive>` 缓存**：Reka UI `<USplitter>` 会注入内联 `display: flex`，`hidden lg:flex` 必须挂在外层包装 `<div>` 上；同一多页签路由目录下同名页面（如 `index.vue`、`[id].vue`）须声明唯一 `defineOptions({ name })`。
- **克制微交互、同心圆角与图谱规范**：动态数字与表格金额统一使用 `tabular-nums`；可点击卡片 Hover 仅用 `cursor-pointer`，悬停操作按钮使用 `transition-opacity duration-150 ease-out`；带 `p-0.5` 边框的分段按钮组统一使用同心圆角（外 `rounded-md` 配内 `rounded-sm`）；全局状态变更统一在 `bottom-right` 发出轻量语义 Toast 确认，不叠加冗杂跨页签跳转箭头；定制交互图谱直接复用 `VFlowEditor`（关闭 `no-flow-node-border` 时按 `#node` 自定义卡片，`FlowEdge` 通过 `var(--ui-...)` 语义 CSS 变量着色）。
