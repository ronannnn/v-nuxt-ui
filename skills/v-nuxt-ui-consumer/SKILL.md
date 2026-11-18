---
name: v-nuxt-ui-consumer
description: 在 Nuxt 应用接入 v-nuxt-ui 的资源表格、表单、仪表盘和 infra 客户端时使用。根据实际库版本选择组件、配置前缀并验证宿主中的权限和数据流程。
---

# 接入 v-nuxt-ui

1. 确认可解析的库版本、Nuxt 和 Nuxt UI 版本、组件前缀及宿主已有模块配置。读取已安装包的类型声明或对应版本源码。使用文档示例时按宿主的前缀调整组件名，库默认用 `V`，仓库示例用 `Pro`。
2. 按能力选择现有组件。资源查询、筛选与操作使用 `VResourceTable`，声明式输入和校验使用 `VForm`。简单数据预览使用 Nuxt UI `UTable`，指标和分析面板使用 `VStatCard`、`VAnalyticsPanel`、`VBreakdownList`。图表使用 Nuxt UI `UChart` 并在宿主安装匹配的 `@tanstack/charts`。
3. 有资源元数据和权限接口时，从 `v-nuxt-ui/infra` 使用 `createInfraClient`。分别配置端点路径、权限资源名和稳定行标识。根据服务端元数据选择过滤字段和操作符。旧 `$api` 应用先核对路由和响应契约，迁移时保持两套客户端的协议边界。
4. 分离查询、详情和写入。构造更新 Patch 时保留用户显式提交的 `false`、`0` 和 `null`。用按资源及身份区分的 `settingsKey` 存储表格偏好。能力变化或身份切换时刷新权限并使旧请求失效。
5. 在实际宿主验证加载、空结果、失败和只读权限。验证修改、筛选、分页和刷新是否走通，并从服务端确认拒绝未授权请求。Mock 身份只适用于示例环境。

在本仓库内，按需查阅根 README 的接入入口和 `docs/infra.md`、`docs/resource-table.md`。缺少源码时以已安装包的类型声明和宿主验证为准。
