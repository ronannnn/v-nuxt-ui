# `v-nuxt-ui` 组件与 `v-nuxt-ui/infra` 速查参考

## 一、核心导出路径

| 导出入口 | 说明 |
|---|---|
| `v-nuxt-ui` | Nuxt 模块主入口（自动注册 `V*` 组件与 Composables） |
| `v-nuxt-ui/infra` | Go `ronannnn/infra` 标准协议客户端与响应式查询/聚合/表单 Composables |
| `v-nuxt-ui/types` | 表单、表格、布局、工作流与通用 TypeScript 类型定义 |

## 二、常用组件清单（默认前缀 `V`）

- **表格与资源管理**：`VResourceTable`、`VResourceManager`、`VSimpleTable`、`VAdvancedGrid`、`VEditableCell`、`VTableCellText`、`VTableCellBadge`、`VTableExpansionLayout`、`VTableExpansionField`
- **表单与选择器**：`VForm`、`VStepForm`、`VFormSaveModalTemplate`、`VFormSaveModalTemplateWithApi`、`VSelect`、`VAsyncSelect`、`VAsyncTreeSelect`、`VDatePicker`、`VDatePickerInput`、`VCronInput`
- **详情、审计与弹窗**：`VDescriptionList`、`VDetailDrawer`、`VRowHistoryDrawer`、`VVersionConflictDialog`、`VImportModal`、`VDeleteModal`
- **仪表盘与数据展示**：`VAnalyticsPanel`、`VStatCard`、`VBreakdownList`、`VAggregateChart`、`VSettingsSection`、`VSettingsRow`、`VJsonViewer`、`VCircleProgress`
- **布局与交互增强**：`VLayoutDefault`、`VLayoutLogin`、`VScrollArea`、`VTruncateTooltip`、`VWatermark`、`VGlowBorder`、`VPermissionWrapper`、`VDnd`
- **可选特性模块**：
  - `features.flow`: `VFlowEditor`、`VFlowNode`、`VFlowEdge`、`VFlowToolbar`、`VFlowStats`
  - `features.code`: `VSqlEditor`、`VBadgeCodeModal`、`VBadgeCodeTooltip`

## 三、`v-nuxt-ui/infra` 标准用法

```ts
import {
  createInfraClient,
  useResourceQuery,
  useResourceAggregate,
  useInfraForm,
  createDirtyPatch
} from 'v-nuxt-ui/infra'
```

1. **`useResourceQuery(source, initial)`**：自动加载 `metadata` + `permissions`，校验请求合法性，支持偏移分页（`mode: 'offset'`）与游标分页（`mode: 'cursor'`，`nextCursorPage()` / `prevCursorPage()`）。
2. **`useResourceAggregate(source, initial)`**：响应式驱动 `POST {base}/aggregate`，配合 `VAggregateChart` 直接渲染分组/时区分桶图表。
3. **`useInfraForm(source, options)`**：自动计算 `createDirtyPatch`（保留用户显式填写的 `false`、`0`、`null`），并在遇到 HTTP 409 `resource.version_conflict` 时自动拉取最新详情打开 `VVersionConflictDialog`。
