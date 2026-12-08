---
name: v-nuxt-ui-consumer
description: 在 Nuxt 应用接入 v-nuxt-ui 的资源表格、表单、仪表盘、多布局外壳和 infra 客户端时使用。根据实际库版本选择组件、配置前缀并验证宿主中的权限和数据流程。
---

# 接入 v-nuxt-ui

## 1. 模块配置与前缀规范
- 确认宿主 `nuxt.config.ts` 中已注册 `v-nuxt-ui` 与 `@nuxt/ui`（`>=4.13.0`）。
- 默认组件前缀为 `V`（仓库 Playground 示例中配置为 `Pro`）。可选功能模块通过 `vNuxtUI.features: { flow, code, excel }` 控制（对应 `@vue-flow/*`、`monaco-editor`、`exceljs` 可选 peerDependencies）。

## 2. 组件选型矩阵（严守 Nuxt UI v4 原生优先原则）
- **多布局外壳与多页签体系**：使用 `VLayoutDefault`（支持 `sidebar` 垂直侧栏、`sidebar-mixed` 双列侧栏、`header` 顶部导航、`mixed` 混合导航四种模式，支持 `tabs` Chrome 风格多页签 + `keepalive`、`brand`、`#sidebar-bottom` 槽位、`onLogout` 与 `onUnlock` 锁屏校验）、`VLayoutTabs`、`VLayoutBreadcrumb`、`VLayoutLockScreen`、`VPageToolbar`（`44px` 次级页头导航工具栏）、`VStatusPage`（`403`/`404`/`500`/`503`/`empty` 统一状态页）、`VChangelogVersion`（侧栏静默版本更新日志与抽屉时间线）与 `useLayoutTabs`（含页签未保存保护 `setTabDirty`）。
- **资源 CRUD、高级表格与列表**：使用 `VResourceManager`（全生命周期 CRUD 容器）、`VResourceTable`（对接 `v-nuxt-ui/infra` `QuerySource`，支持表格/卡片视图切换、高级筛选 AST、列固定/拖拽调整宽度、树形行、游标/偏移分页、流式 NDJSON/CSV/Excel 导出）或 `VResourceList`（轻量侧栏/选择器卡片列表，内置搜索、字段筛选与排序）。
- **声明式表单与选择器**：使用 `VForm`（24 栅格 + Zod 校验，内置 `input`、`select`、`tags`、`date-picker`、`async-select`、`async-tree-select`、`sql-editor` 等字段）、`VTreeSelect`（树形单选/搜索定位选择器）或 `VStepForm`（基于 `UStepper` + `VForm`）。
- **详情、审计历史与 409 冲突处理**：使用 `VDescriptionList`、`VDetailDrawer`、`VRowHistoryDrawer`（对接 `client.audit().rowHistory`）、`VVersionConflictDialog`（409 乐观锁冲突对比）与 `VImportModal`（CSV 预览导入）。
- **仪表盘与可视化**：使用 `VStatCard`、`VAnalyticsPanel`、`VBreakdownList`、`VAggregateChart`（对接 `POST {base}/aggregate`）、`VCronInput`、`VJsonViewer`。
- **原生 Nuxt UI 组件直接复用**：空状态直接用 `UEmpty`，页头直接用 `UPageHeader`，命令面板用 `UCommandPalette` / `UContentSearch`。

## 3. `v-nuxt-ui/infra` 协议接入
- 从 `v-nuxt-ui/infra` 导入 `createInfraClient`、`createLocalQuerySource`、`matchesFilter`、`useResourceQuery`、`useResourceAggregate`、`useInfraForm`、`useInfraSession`、`createDirtyPatch`。
- 资源客户端：`const orders = client.resource<OrderRow>('/orders', 'orders')`；纯前端内存列表可通过 `createLocalQuerySource({ rows, fields, resource })` 直接接入 `VResourceTable` / `VResourceList`。
- 领域客户端：
  - `client.views()`：`/query-views/` 查询视图与 `/column-metas/*` 列覆盖
  - `client.audit()`：`/row-records/history` 行变更历史
  - `client.permissions()`：`/permissions/*`、`/api-permissions/*`、`/apis/query`、`/component-permissions/*`、`/components/query`、`/menu-permissions/tree`、`/menu-resources/tree`、`/role-permissions`、`/delegations/current`、`/policies/inspect-subject`、`/policies/effective` 与 `/policies/evaluate/*`
  - `client.system()`：`/auth/*`、`/users/pwd/*`、`/departments/:id/roles`
- 详细组件清单与协议参考见 [references/components-and-infra.md](./references/components-and-infra.md)。

## 4. 页面编排与 UI/UX 约定

- **单层顶栏、贴边子视图与大型单据排版**：职责独立的业务模块拆为独立侧栏菜单或路由；全局一级顶栏（`header`/`mixed`）采用 `52px` 高度与 Nuxt UI 原生 `size="md"` 控件，页面级次级横向切换栏统一复用 `<VPageToolbar>`，将 `UTabs` 留给表单设置等紧凑分段控件。布局 `<main>` 容器须保持永久 `overflow-hidden`，所有需要纵向滚动的页面（含工作台、设置页、状态页与表格）统一委托页面内的 `<VScrollArea class="min-h-0 flex-1" :enable-horizontal="false">`（0px 占宽浮层滚动条）承接滚动；需要居中/撑满一屏的子视图可为 `viewport-class` 补充 `[&>div]:!flex [&>div]:min-h-full [&>div]:flex-col`，彻底消除切换页签时右侧原生滚动条闪现引发的内容宽度抖动。`<VPageToolbar>` 下方的表格、分栏工作台与多分组设置台应采用全高 `min-h-0 flex-1 overflow-hidden` 贴边布局；不等高 Bento 卡片网格保持贴边微灰底画布与内部独立圆角卡片。超过 15 个字段的大型单据优先使用顶部紧凑锚点/遥测条 + 全宽输入网格（外层 `<VScrollArea :enable-horizontal="false">`），避免双层左列挤占输入宽度或引发横向溢出。
- **审计变更历史与 `VChangelogVersion`**：可审计资源表推荐开启 `showHistory` 与 `VRowHistoryDrawer`（支持 `server-side` + `hasMore` + `@load-more` + `@query-change` 接入 `client.audit().rowHistory` 服务端筛选与增量加载），在行菜单、展开行与详情抽屉直达；版本更新说明使用 `VChangelogVersion`（推荐 `hide-trigger` 收纳于用户菜单或命令面板中触发，并支持 `:page-size` 增量加载与 `server-side` 扩展）。两者统一采用 `sm:max-w-xl` 抽屉、顶部单行分组筛选与搜索条、原生 `<UTimeline size="xs">`（`#date` `float-end h-5`、`#title` `min-h-5`、`#description` `clear-both` + `ring ring-default rounded-md` 零阴影细线列表，保持 `24px` 节点与首行中心精准居中）、去重头部、`create` 快照全量直接展开，以及底部「加载更多」按钮。
- **响应式 `<USplitter>` 与小屏降级**：Reka UI `<USplitter>` 会注入内联 `display: flex` 样式，响应式显隐类（如 `hidden lg:flex`）必须挂在外层包装 `<div>` 上而非 `<USplitter>` 本身；多栏复杂分栏页面在 `< lg` 窄屏下应降级为侧抽屉 + 分段标签的单栏交互。
- **统一对齐与固定数字列宽**：同一容器的顶栏、已选筛选条与列表卡片保持一致水平内边距以对齐左缘；卡片行内并排出现的动态计数设置固定列宽与 `tabular-nums` 右对齐，表格金额/指标数值同样使用 `tabular-nums` 与语义主题色 token，防止位数变化引起错位或硬编码色彩割裂。
- **Toast 与克制的卡片反馈**：就地即时生效的状态更新（如全部标为已读）无需弹 Toast；需要浮层反馈时统一使用 `bottom-right`（`expand: false`、`progress: false`、`duration: 3500`）并搭配语义色 `icon`。同屏多栏卡片列表统一未选中边框风格；可点击卡片（含 `VResourceTable` 卡片模式）Hover 默认仅使用 `cursor-pointer`，不额外变更边框或添加阴影；悬停浮现的操作按钮统一使用原地纯透明度交叉淡入淡出 `transition-opacity duration-150 ease-out`（禁用位移、缩放与 `transition-all`）。
- **紧凑信息与视觉弱化**：卡片内容保持精简摘要并将明细收进 `#expanded`；页签上的统计 Badge 使用紧凑尺寸（`size="xs"`）且仅显示当前数量；隐藏、停用或无权限项的前部徽标与标题同步降透明度/置灰，树形与列表搜索支持一键清空和命中关键词高亮。
