# `v-nuxt-ui` 组件与 `v-nuxt-ui/infra` 速查参考

> 应用级搭建模板与页面蓝图请参阅 [app-bootstrap.md](./app-bootstrap.md) 与 [page-blueprints.md](./page-blueprints.md)。模块已在 `src/runtime/constants/appConfig.ts` 与全局样式中默认打包 Playground 同款 `@nuxt/ui` 主题配置及所有目录 `@source` 扫描（`defaultAppSettings.showBreadcrumb` 默认 `false`）。

## 一、核心导出入口

| 导出入口 | 说明 |
|---|---|
| `v-nuxt-ui` | Nuxt 模块主入口（按 `prefix` 自动注册全部 94 个组件、Composables 与工具函数） |
| `v-nuxt-ui/infra` | Go `ronannnn/infra` 标准协议客户端、本地查询源与响应式 Query / Aggregate / Form / Session Hooks |
| `v-nuxt-ui/access` | 权限中心纯算法引擎、溯源图谱构图、`createInfraAccessAdapter` / `createAccessBffAdapter` 与 `useAccessManagement` |
| `v-nuxt-ui/types` | 表单、表格、布局、工作流、权限中心、主题、审计与时间线完整 TypeScript 类型定义 |

## 二、全量注册组件清单（默认前缀 `V`，共 94 个）

### 1. 表格与资源工作台（`table/` & `workspace/`）
- `VResourceTable`：全功能资源表（支持 `layout: 'table' | 'card'`、`:card-view`、`#card`、`#quick-filters`、`:fill`、`:show-history`、`j`/`k`/`ArrowUp`/`ArrowDown`/`Enter` 行导航、游标/偏移分页、CSV/Excel 流式导出、单按钮 `⋯` 行菜单）
- `VResourceList`：轻量卡片/选择器列表（搜索、筛选、排序、分页）
- `VResourceManager`：开箱即用的 CRUD 工作台（组合 `VResourceTable`、`VForm`、`VDetailDrawer`、`VRowHistoryDrawer`、`VVersionConflictDialog`、`VImportModal`）
- `VSimpleTable`、`VAdvancedGrid`、`VEditableCell`、`VTableCellText`、`VTableCellBadge`、`VTableExpansionLayout`、`VTableExpansionField`
- `VSplitWorkspace`：响应式主从分栏工作台
- `VFlowLaneGraph`：Linear 风格居中对称竖直多主线流程与时间轴图（支持阶段折叠、阻断根因剖析与待办清单）

### 2. 表单与选择器（`form/`、`input/`、`date-picker/`）
- `VForm`、`VStepForm`（`orientation` / `stickyFooter`）、`VFormSaveModalTemplate`、`VFormSaveModalTemplateWithApi`（`presentation: 'modal' | 'slideover'`）
- `VSelect`、`VTreeSelect`、`VAsyncSelect`、`VAsyncTreeSelect`、`VDatePicker`、`VDatePickerInput`、`VCronInput`（实时预览未来 5 次执行）

### 3. 布局与系统外壳（`layout/`、`dashboard/`、`button/`）
- `VLayoutDefault`、`VLayoutTabs`、`VLayoutBreadcrumb`、`VLayoutLockScreen`（默认 6 位 PIN + 密码切换）、`VLayoutThemeEditor`（`embedded` / `bordered`）、`VLayoutLogin`（企业居中/分栏登录页 + `#logo`/`#sso`）、`VPageToolbar`（`44px` 次级工具栏）、`VStatusPage`
- `VLayoutButtonCollapse`、`VLayoutButtonModuleMenu`、`VLayoutButtonThemePicker`、`VLayoutButtonUserMenu`
- `VSettingsSection`（`variant: 'card' | 'plain'`、`unboxed`）、`VSettingsRow`、`VStatCard`、`VAnalyticsPanel`、`VBreakdownList`
- `VButtonCircleColor`、`VButtonConfirm`、`VButtonDropdown`、`VButtonTheme`

### 4. 数据展示与企业级高阶套件（`data/`、`feedback/`、`files/`、`overlay/`、`common/`）
- **数据展示**：`VAggregateChart`、`VCircleProgress`、`VDescriptionList`、`VDiffViewer`、`VEditableSubtable`、`VJsonViewer`、`VKpiStrip`、`VQuickFilterBar`、`VSparkline`
- **审计、反馈与浮层**：`VActivityFeed`、`VApprovalFlow`、`VBatchTaskCenter`、`VChangelogVersion`（默认 `hide-trigger` + 增量加载）、`VDeleteModal`、`VDetailDrawer`、`VNotificationCenter`、`VRowHistoryDrawer`、`VUnsavedBar`、`VVersionConflictDialog`、`VCommandCenter`、`VShortcutHelp`
- **文件附件**：`VAttachmentList`、`VDocumentPreview`、`VExportModal`、`VFileUploader`、`VImportModal`
- **基础能力**：`VCopyableText`、`VSensitiveText`、`VScrollArea`、`VTruncateTooltip`、`VWatermark`、`VGlowBorder`、`VPermissionWrapper`、`VDnd`、`VSpin`、`VPlaceholderSvg`

### 5. 可选特性组件（受 `vNuxtUI.features` 开关控制）
- `features.access`（默认 `true`）：`VAccessCatalog`（规则库）、`VAccessPolicies`（策略表与编辑/展开）、`VAccessGrants`（角色/部门/成员三轨授权台）、`VAccessPermissionPreview`（生效权限预览与溯源图谱；图谱本身由 `features.flow` 控制并按需降级）
- `features.flow`：`VFlowEditor`、`VFlowNode`、`VFlowEdge`、`VFlowToolbar`、`VFlowToolbarItemWrapper`、`VFlowStats`
- `features.code`：`VSqlEditor`、`VBadgeCodeModal`、`VBadgeCodeTooltip`

## 三、常用场景标准代码模式

### 1. 本地内存列表接入 `VResourceTable` 并启用卡片与导出

```ts
const source = createLocalQuerySource({
  rows,
  fields,
  resource: 'freight-orders',
  permissions: computed(() => ({
    resource: 'freight-orders',
    controlled: true,
    rowControlled: false,
    actions: { view: true, create: true, edit: true, delete: false, export: true },
    columns: Object.fromEntries(fields.map(f => [f.key, {
      view: true, create: true, edit: true, export: true, filter: f.filterable, sort: f.sortable
    }]))
  }))
})
```

### 2. 企业级组件类型导入（推荐规范子路径）

```ts
import type { EditableSubtableColumn } from '#v/components/data/EditableSubtable.vue'
import type { KpiStripItem } from '#v/components/data/KpiStrip.vue'
import type { UploadedAttachment } from '#v/components/files/FileUploader.vue'
import type { ApprovalFlowStep } from '#v/components/feedback/ApprovalFlow.vue'
import type { ActivityFeedItem } from '#v/components/feedback/ActivityFeed.vue'
```

## 四、核心自动导入 Composables、工具与 `v-nuxt-ui/infra`

- **外壳与状态**：`useApp`、`useTheme`、`useLayoutTabs`、`useSidebarMenus`、`usePermission`、`useLibraryLocale`、`PAGE_TOOLBAR_NAV_UI`
- **文件、时间与差异工具**：`triggerFileDownload`、`triggerFileDownloadFromUrl`、`getNextCronDates`、`cronToCn`、`computeLineDiff`、`smartDiff`、`parseDateStrict`、`calendarQuarter`
- **表格与表单 Hooks**：`useResourceTableActions`、`useResourceTableColumns`、`useResourceTableFilters`、`useResourceColumnSettings`、`useFormValues`、`useFormSubmission`、`useConfirmDiff`
- **`v-nuxt-ui/infra` 与 `v-nuxt-ui/access`**：
  - `createInfraClient` / `useInfraSession`：统一认证刷新、并发 401 重放与领域客户端（`client.views()`、`client.audit()`、`client.permissions()`、`client.system()`）。
  - `useResourceQuery(source, initial)`：自动加载 `metadata` + `permissions`，支持偏移分页与游标分页。
  - `useResourceAggregate(source, initial)`：配合 `VAggregateChart` 完成分桶聚合查询。
  - `useInfraForm(source, options)`：自动生成 `createDirtyPatch`（保留 `false`、`0`、`null`）并在 HTTP 409 冲突时对接 `VVersionConflictDialog`。
