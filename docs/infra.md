# infra 前端适配与 Dashboard 示例

协议来源是 `ronannnn/infra` 的实际 `docs/frontend`、HTTP Handler 与 DTO，而不是全局 go-infra 技能。当前实现按本机 infra checkout 核对（HEAD `352a2f3`，2026-11-08；本地工作树可能包含后续改动），不代表已完成远程部署联调。

## 运行示例

```sh
pnpm install
pnpm dev
```

首页即 Dashboard。侧栏包含用户、角色、组织、菜单、策略、只读日志、原生图表、表单组件和设置。中文/英文及明暗主题从右上角切换，设置会保存在浏览器。

所有业务服务运行在 playground Nitro Mock 中，不需要 Go、数据库或外部账户。业务数据在服务端进程内共享，服务重启后重置；设置、列布局、保存视图和拖拽示例在浏览器中持久化。图表趋势明确标注为演示数据；指标总额、最近订单和区域分布由 Mock 查询/聚合接口计算。

右上角 Mock 菜单切换管理员与只读访客。访客能力响应禁用写入，Mock 服务也拒绝写入请求。这是演示身份，不是生产认证或授权。

## 新公共 API

默认组件前缀为 V；playground 使用 Pro。

| 能力 | API |
| --- | --- |
| 企业资源表格 | `VResourceTable` |
| 树形、分组、虚拟滚动 | `VAdvancedGrid` |
| 异步行内保存与冲突反馈 | `VEditableCell` |
| 页面标题与分析面板 | `VPageHeader`、`VStatCard`、`VAnalyticsPanel`、`VBreakdownList` |
| 设置分组 | `VSettingsSection`、`VSettingsRow` |
| 声明式表单 | `VForm`，无校验 schema 的字段默认非必填 |
| infra 客户端 | `createInfraClient` |
| 浏览器会话与跨标签页刷新锁 | `useInfraSession` |
| 元数据、权限与请求取消 | `useResourceQuery` |
| 增量写入、查询校验与导出 | `createDirtyPatch`、`validateQuery`、`rowsToCSV`、`consumeInfraExport` |
| 中英文文案与数字格式化 | `useLibraryLocale` |

客户端、协议声明和相关工具可从 `v-nuxt-ui/infra` 显式导入。Nuxt 中也可使用注册的自动导入；`#v/infra/*` 是模块提供的源码别名。

```ts
import { createInfraClient } from 'v-nuxt-ui/infra'
import type { QueryRequest } from 'v-nuxt-ui/infra'

interface OrderRow { id: number; version: number; title: string; amount: number }
interface OrderCreate { title: string; amount: number }

const client = createInfraClient({ baseURL: '/api/v1' })
// 路径与权限资源名分别配置，不能从 URL 猜资源名。
const orders = client.resource<OrderRow, OrderCreate, Partial<OrderCreate>>(
  '/orders', 'example_orders'
)
const query: QueryRequest = {
  filter: { field: 'amount', op: 'between', value: { start: 0, end: 10000 } },
  sort: [{ field: 'id', direction: 'desc' }],
  page: { mode: 'offset', number: 1, size: 20 },
  includeTotal: true
}
const result = await orders.query(query)
// result.items, result.pageInfo, result.total（可以是 0 或缺省）
await orders.update({ id: 12, version: 3, amount: 0 })
```

`createInfraClient` 使用原生 fetch，不依赖旧 `$api` 插件。`fetch`、请求头、baseURL 和 session 均可注入。错误抛出 `InfraError`，包含真实 HTTP status、reason、字段错误和 requestId；网络错误保留传输异常。写请求不自动重试。只有明确的 401 `auth.access_token_invalid` 触发单次刷新并最多重放一次。刷新服务失败保留会话；明确的 `auth.refresh_token_invalid` 清除会话。刷新期间退出不会恢复旧会话。

`useInfraSession` 将令牌对作为一个存储项原子替换，并通过 Web Locks 在支持的浏览器中协调标签页。登录调用 `/auth/login`，身份读取 `/auth/me`，退出调用 `/auth/logout`。应用应在每个 Nuxt app/backend 下共享一个实例，并使用 `identityKey` 作为私有页面和查询组件的 key；退出、账户切换与授权改变时销毁/失效私有查询。没有 Web Locks 的环境需通过 `createInfraClient.session.coordinate` 提供自己的跨客户端协调机制。

## ResourceTable

```vue
<script setup lang="ts">
const source = createInfraClient({ baseURL: '/api/v1' })
  .resource('/orders', 'example_orders')
const columns = [
  { accessorKey: 'title', header: '订单' },
  { accessorKey: 'amount', header: '金额' }
]
</script>

<template>
  <VResourceTable
    :source="source"
    :columns="columns"
    settings-key="backend:identity:orders"
    :search-fields="['title']"
    @create="openCreate"
    @edit="openEdit"
    @detail="openDetail"
  />
</template>
```

表格读取 metadata 和权限后再请求数据，缺失能力默认拒绝。查询请求通过取消和序号防止旧响应覆盖。筛选 UI 输出新的 Filter AST，支持 AND/OR 嵌套、between、空值、集合条件，字段与算子来自 metadata。排序由服务端完成。分页、勾选、固定列、列宽、列顺序、显示列、密度、局部详情、导出和批量删除均有示例。

列配置与保存视图是**本地偏好**，不伪装成后端 `modules/views` 接口；它们不授予数据权限。使用者负责提供身份隔离的 settingsKey。详情、表单与专用动作由事件交给应用；playground 的 ResourceManager 展示完整组合。

`VAdvancedGrid` 为已加载数据提供树形（treeField/labelField）、分组（groupBy/aggregationFn）与 virtualize；不是服务端全量聚合。行内编辑组件调用应用提供的异步 save 函数，保存成功才退出编辑，失败保留草稿并展示原因。

## Mock 与真实服务的边界

- Mock 使用 `/api/workspace/{resource}`，其查询、元数据、聚合、写入回执和错误 envelope 遵循 infra 形状。
- 组织、状态、备注等业务字段是示例 DTO，不声称是所有 infra 内置模型的完整写入 DTO。接入应用时应定义自己的 Row/Create/Patch，显式配置路径、权限资源名和可选端点。
- Mock 支持 offset，不发布 cursor、关系展开与时间桶能力。客户端协议类型保留这些能力，实际可用性以部署的 metadata 与路由为准。
- Mock 中策略列表用于编辑策略 DTO，未实现真实 Casbin/委托授权求值。演示读写能力由 Mock 角色决定；生产中必须由后端执行。
- `exportAll` 按 NDJSON 增量解析，只有 count 一致的 complete 才完成。流错误、取消、截断或半行 JSON 均失败，不下载部分结果。ResourceTable 完整收到数据后才生成 CSV，并处理公式注入和 CSV 转义。
- 标准 CRUD 的删除没有版本 body；更新必须携带正版本，只提交可编辑业务字段。`createDirtyPatch` 保留 false、0、空串和 null，排除未编辑和只读字段。

## 迁移

新的 Dashboard 和新消费者使用 `v-nuxt-ui/infra` + `ResourceTable`。历史 `Table`、`useApi`、`QueryTemplate` 与 `/api/v1` fixtures 仍保留为已有示例能力，**不代表支持当前 infra Query 协议**，也不提供从旧 WhereQuery 到新协议的隐式兼容转换。迁移时替换查询 DTO 为 QueryRequest、行集合为 items、分页为 page/pageInfo，并将表单详情与写入 Patch 分开。图表统一使用 Nuxt UI 原生 UChart，需要安装 @tanstack/charts。

## 验证

```sh
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm dev:build
pnpm test:consumer
# 启动示例后，验证真实 HTTP Mock 契约：
V_NUXT_UI_BASE_URL=http://127.0.0.1:3000 pnpm test:workspace
```

测试覆盖结构化失败、单次刷新、刷新失败保留会话、退出期间刷新、字段 presence、版本输入、元数据拒绝和分块 UTF-8/NDJSON 导出。真实后端部署、CORS、组织自己的权限策略和可选模块接线不在本次 Mock 验收内。
