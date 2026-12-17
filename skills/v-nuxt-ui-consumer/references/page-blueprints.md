# 业务页面蓝图与 `go-infra` 联调规范

以下蓝图对应 Playground 的 8 类核心页面，均遵守「`<VPageToolbar>` 或 `VResourceTable` 自带顶栏 + `flex min-h-0 flex-1 flex-col overflow-hidden` 铺满 + 内部 `VScrollArea`」布局规范。

## 1. 权限中心（三页套 + `go-infra` 空目录必做初始化清单）

前端仅需创建一次适配器并复用：

```ts
// app/composables/useAppAccess.ts
import { createInfraAccessAdapter, useAccessManagement } from 'v-nuxt-ui/access'

export function useAppAccess() {
  const client = useInfraClient() // createInfraClient({ baseURL: '/api', ... })
  return useAccessManagement(createInfraAccessAdapter(client))
}
```

三个路由直接挂载整页套件（支持 `:manager` 共享状态或 `:adapter` 单页独立使用）：
- `app/pages/access/catalog.vue` → `<VAccessCatalog :manager="access" />`
- `app/pages/access/policies.vue` → `<VAccessPolicies :manager="access" />`
- `app/pages/access/grants.vue` → `<VAccessGrants :manager="access" />`

### 关键排障：为什么 `go-infra + v-nuxt-ui` 初始化后规则库 / 策略目录为空？

`createInfraAccessAdapter(client)` 默认请求 `/tables/query`、`/table-columns/query`、`/apis/query`、`/components/query`、`/menu-resources/tree`、`/policies/query`、`/policy-bindings/query`、`/roles/query`、`/departments/query`、`/users/query`。由于 `go-infra` 遵循**默认拒绝（Fail-closed）**与**目录显式登记**原则，若仅建表未初始化，前端会静默拿到空数组并展示「规则库暂无资源目录」提示。服务端启动引导（Bootstrap）必须依次完成：

1. **挂载标准权限路由**：在 Chi 路由上同时注册 `permissionhttp.NewResourcesRouter`（提供 `/tables`、`/table-columns`、`/apis`、`/components`）、`PolicyRouter`（`/policies`）、`PolicyBindingRouter`（`/policy-bindings`）以及 `permissionhttp` 访问控制路由（提供 `/menu-resources/tree`、`/menu-permissions/tree`、`/policies/effective`、`/policies/inspect-subject` 等），并确保使用带 `authz.APIEvaluator` 的鉴权中间件。
2. **显式登记四类源码目录**（在带系统 Principal 的启动事务中调用，可幂等重复执行）：
   - `permission.RegisterResources(sysCtx, db, &User{}, &Department{}, &Order{}...)` —— 从 GORM 模型同步物理表与字段到 `tables` / `table_columns`；
   - `permission.RegisterAPIs(sysCtx, db, append(permissionhttp.Endpoints("/api"), permissionhttp.ComponentEndpoints("/api")...)...)` —— 将业务 CRUD 与权限接口登记到 `api_resources`；
   - `permission.RegisterMenus(sysCtx, db, menuSpecs...)` —— 登记导航菜单树；
   - `permission.RegisterComponents(sysCtx, db, componentSpecs...)` —— 登记受控按钮/页签等 UI 组件。
   - 注意：`permission.RegisterResources` 只写入事实，**不会授予任何访问权限**。
3. **初始化超级管理员引导策略与绑定**：首次启动（如库中无策略时）以系统身份创建一条启用的全量管理策略，包含：
   - 对 `table`（`policies`、`policy-bindings`、`tables`、`table-columns`、`apis`、`components`、`roles`、`departments`、`users` 等）及 `table` `policies` 的 `inspect_permissions` 授予 `allow`；
   - 对 `/apis` 中上述 `policies.*`、`policy-bindings.*`、`tables.*`、`table-columns.*`、`apis.*`、`permissions.*` 等 `api` 授予 `invoke`；
   - 对 `menu` / `component` 授予 `view`，并将该策略绑定到初始管理员角色或管理员用户。
4. **前端列表不依赖未注册关联 `expand`**：`v-nuxt-ui` 的 `createInfraAccessAdapter` 已并行拉取 `/table-columns/query` 并在规则缺失时自动通过 `GET /policies/:id` 回源明细，不再向 `/tables/query` 或 `/policies/query` 发送会导致 400 的 `expand`；若自定义了后端前缀，可通过 `createInfraAccessAdapter(client, { paths: { ... } })` 覆盖。

> 若业务层使用类似 Playground 的 BFF 聚合接口（`/context`、`/subjects/query`、`/policies/query`、`/preview`），改用 `createAccessBffAdapter({ client, workspaceResource, usersSource, onMutated })`。

## 2. 登录页（`app/pages/login.vue`）

```vue
<script setup lang="ts">
definePageMeta({ layout: false })

const { text } = useLibraryLocale()
const loading = ref(false)
async function onSubmit(payload: { username: string, password: string }) {
  loading.value = true
  try {
    await useInfraClient().system().login(payload)
    await navigateTo('/')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <VLayoutLogin
    variant="centered"
    :title="text('登录工作台', 'Sign in')"
    :subtitle="text('使用企业账号继续访问系统', 'Continue with your workspace account')"
    :loading="loading"
    @submit="onSubmit"
  >
    <template #logo>
      <UIcon name="i-lucide-layers" class="size-7 text-primary" />
    </template>
  </VLayoutLogin>
</template>
```

## 3. 工作台首页（`app/pages/index.vue`）

使用 `<VScrollArea class="min-h-0 flex-1" :enable-horizontal="false">` 包裹 `.dashboard-page`，顶层放 `<VKpiStrip>` 或网格 `<VStatCard>`，下方接 `<VAggregateChart>`、`VAnalyticsPanel` 与 `<VBreakdownList>`。

## 4. 复杂表格与流程时间线展开（如货代/订单列表）

- 使用 `<VResourceTable :source="ordersSource" :columns="columns" fill expandable row-dblclick-action="detail" :card-view="cardView" :show-history="true">`：
  - `#quick-filters` 放状态/日期胶囊与 `<VQuickFilterBar>`；
  - `#card` 配 1~2 行摘要卡片（仅 `cursor-pointer` Hover）；
  - `#expanded="{ row }"` 顶部用 `<UNavigationMenu variant="pill" highlight>` 切换「全链路节点图」与「费用/单据明细」，内嵌 `<VFlowLaneGraph>` 呈现居中对称竖直多主线与关键时间刻度。

## 5. 标准 CRUD 资源页（`VResourceManager`）

```vue
<VResourceManager
  :source="client.resource('/orders', 'orders')"
  :columns="columns"
  :fields="formFields"
  :title="text('订单管理', 'Orders')"
  show-history
  importable
/>
```

## 6. 复杂单据表单与分步向导（`VForm` / `VStepForm`）

- 字段超过 15 个的单据使用「顶部锚点摘要条 + 全宽 `<VForm :columns="24">` + 可编辑明细 `<VEditableSubtable>`」，外层放 `<VScrollArea :enable-horizontal="false">`；
- 分步向导直接用 `<VStepForm orientation="horizontal" sticky-footer :steps="steps" />`；
- 有未保存草稿时通过 `useLayoutTabs().setTabDirty(route.path, isDirty)` 与底部 `<VUnsavedBar>` 完成切页保护。

## 7. 主从分栏与组织成员管理

- **审批/工单收件箱**：`<VSplitWorkspace>` 左栏放置 `<VResourceList>`（Linear 简洁行），右栏用 `<VDescriptionList>` + `<VApprovalFlow>` + `<VActivityFeed>`。
- **组织架构与成员**：用 `<USplitter>` 左栏放置 `<UTree>` 搜索筛选组织树、右栏放置 `<VResourceTable>` 展示部门及下级成员并联动角色抽屉。

## 8. 统一系统设置页

- 左侧紧凑分组导航 + 右侧 `<VScrollArea>` 内分块渲染 `<VSettingsSection variant="card">` 与 `<VSettingsRow>`；
- 在「外观与偏好」区块直接挂载 `<VLayoutThemeEditor embedded />` 复用同一份持久化状态。
