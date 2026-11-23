---
name: v-nuxt-ui-consumer
description: 在 Nuxt 应用接入 v-nuxt-ui 的资源表格、表单、仪表盘和 infra 客户端时使用。根据实际库版本选择组件、配置前缀并验证宿主中的权限和数据流程。
---

# 接入 v-nuxt-ui

## 1. 模块配置与前缀规范
- 确认宿主 `nuxt.config.ts` 中已注册 `v-nuxt-ui` 与 `@nuxt/ui`（`>=4.13.0`）。
- 默认组件前缀为 `V`（仓库 Playground 示例中配置为 `Pro`）。可选功能模块通过 `vNuxtUI.features: { flow, code, excel }` 控制（对应 `@vue-flow/*`、`monaco-editor`、`exceljs` 可选 peerDependencies）。

## 2. 组件选型矩阵（严守 Nuxt UI v4 原生优先原则）
- **资源 CRUD 与高级表格**：使用 `VResourceManager`（全生命周期 CRUD 容器）或 `VResourceTable`（对接 `v-nuxt-ui/infra` `QuerySource`，支持高级筛选 AST、列固定/拖拽调整宽度、树形行、游标/偏移分页、流式 NDJSON/CSV/Excel 导出）。
- **声明式表单与分步向导**：使用 `VForm`（24 栅格 + Zod 校验，内置 `input`、`select`、`tags`、`date-picker`、`async-select`、`async-tree-select`、`sql-editor` 等字段）或 `VStepForm`（基于 `UStepper` + `VForm`）。
- **详情、审计历史与 409 冲突处理**：使用 `VDescriptionList`、`VDetailDrawer`、`VRowHistoryDrawer`（对接 `client.audit().rowHistory`）、`VVersionConflictDialog`（409 乐观锁冲突对比）与 `VImportModal`（CSV 预览导入）。
- **仪表盘与可视化**：使用 `VStatCard`、`VAnalyticsPanel`、`VBreakdownList`、`VAggregateChart`（对接 `POST {base}/aggregate`）、`VCronInput`、`VJsonViewer`。
- **原生 Nuxt UI 组件直接复用**：空状态直接用 `UEmpty`，页头直接用 `UPageHeader`，命令面板用 `UCommandPalette` / `UContentSearch`。

## 3. `v-nuxt-ui/infra` 协议接入
- 从 `v-nuxt-ui/infra` 导入 `createInfraClient`、`useResourceQuery`、`useResourceAggregate`、`useInfraForm`、`useInfraSession`、`createDirtyPatch`。
- 资源客户端：`const orders = client.resource<OrderRow>('/orders', 'orders')`。
- 领域客户端：`client.views()`（`/query-views/` 查询视图与 `/column-metas/*` 列覆盖）、`client.audit()`（`/row-records/history` 行变更历史）、`client.permissions()`（`/permissions/*`、`/api-permissions/*`、`/apis/query`、`/role-permissions`、`/delegations/current`、`/policies/evaluate/*`）、`client.system()`（`/auth/*`、`/users/pwd/*`、`/menus/current`）。
- 详细组件清单与协议参考见 [references/components-and-infra.md](./references/components-and-infra.md)。
