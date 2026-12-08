# `v-nuxt-ui` 组件与 `v-nuxt-ui/infra` 速查参考

## 一、核心导出路径

| 导出入口 | 说明 |
|---|---|
| `v-nuxt-ui` | Nuxt 模块主入口（自动注册 `V*` 组件与 Composables） |
| `v-nuxt-ui/infra` | Go `ronannnn/infra` 标准协议客户端、本地过滤适配与响应式查询/聚合/表单 Composables |
| `v-nuxt-ui/types` | 表单、表格、布局、工作流与通用 TypeScript 类型定义 |

## 二、常用组件与工具清单（默认前缀 `V`）

- **表格与资源管理**：`VResourceTable`、`VResourceList`、`VResourceManager`、`VSimpleTable`、`VAdvancedGrid`、`VEditableCell`、`VTableCellText`、`VTableCellBadge`、`VTableExpansionLayout`、`VTableExpansionField`
- **表单与选择器**：`VForm`、`VStepForm`、`VFormSaveModalTemplate`、`VFormSaveModalTemplateWithApi`、`VSelect`、`VTreeSelect`、`VAsyncSelect`、`VAsyncTreeSelect`、`VDatePicker`、`VDatePickerInput`、`VCronInput`
- **详情、审计与弹窗**：`VDescriptionList`、`VDetailDrawer`、`VRowHistoryDrawer`、`VVersionConflictDialog`、`VImportModal`、`VDeleteModal`
- **仪表盘与数据展示**：`VAnalyticsPanel`、`VStatCard`、`VBreakdownList`、`VAggregateChart`、`VSettingsSection`、`VSettingsRow`、`VJsonViewer`、`VCircleProgress`
- **多布局外壳、工具栏与状态页**：`VLayoutDefault`、`VLayoutTabs`、`VLayoutBreadcrumb`、`VLayoutLockScreen`、`VPageToolbar`、`VStatusPage`、`VLayoutLogin`、`VScrollArea`、`VTruncateTooltip`、`VWatermark`、`VGlowBorder`、`VPermissionWrapper`、`VDnd`
- **核心 Composables 与常量**：`useApp`、`useTheme`、`useLayoutTabs`、`useSidebarMenus`、`usePermission`、`useLibraryLocale`、`PAGE_TOOLBAR_NAV_UI`
- **可选特性模块**：
  - `features.flow`: `VFlowEditor`、`VFlowNode`、`VFlowEdge`、`VFlowToolbar`、`VFlowStats`
  - `features.code`: `VSqlEditor`、`VBadgeCodeModal`、`VBadgeCodeTooltip`

## 三、`v-nuxt-ui/infra` 标准用法

```ts
import {
  createInfraClient,
  createLocalQuerySource,
  matchesFilter,
  useResourceQuery,
  useResourceAggregate,
  useInfraForm,
  createDirtyPatch
} from 'v-nuxt-ui/infra'
```

1. **`useResourceQuery(source, initial)`**：自动加载 `metadata` + `permissions`，校验请求合法性，支持偏移分页（`mode: 'offset'`）与游标分页（`mode: 'cursor'`，`nextCursorPage()` / `prevCursorPage()`）。
2. **`createLocalQuerySource({ rows, fields, resource, permissions? })` & `matchesFilter(row, filter, options?)`**：将响应式内存数组包装为标准只读 `QuerySource`，复用同一套 Infra Filter AST、多列排序与分页协议对接 `VResourceTable` / `VResourceList`。
3. **`useResourceAggregate(source, initial)`**：响应式驱动 `POST {base}/aggregate`，配合 `VAggregateChart` 直接渲染分组/时区分桶图表。
4. **`useInfraForm(source, options)`**：自动计算 `createDirtyPatch`（保留用户显式填写的 `false`、`0`、`null`），并在遇到 HTTP 409 `resource.version_conflict` 时自动拉取最新详情打开 `VVersionConflictDialog`。
5. **`client.permissions()` 与 `client.system()`**：覆盖资源权限快照、API/组件与菜单目录/权限查询（`/api-permissions/*`、`/apis/query`、`/component-permissions/*`、`/components/query`、`/menu-permissions/tree`、`/menu-resources/tree`）、角色/委派边界（`/role-permissions`、`/delegations/current`）、主体穿透诊断（`/policies/inspect-subject`、`/policies/effective`、`/policies/evaluate/*`）及部门角色配置（`/departments/:id/roles`）。
