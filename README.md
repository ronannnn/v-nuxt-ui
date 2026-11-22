# v-nuxt-ui

面向 Nuxt 4.5+ 和 Nuxt UI 4.13+ 的 UI 库、交互示例与仓库内 Agent Skills。

| 入口 | 内容 |
| --- | --- |
| UI 库 | 资源表格、声明式表单、异步选择、布局、导出和分析面板 |
| 示例库 | 工作台、用户和订单管理、权限中心、图表、组件与设置 |
| Skill 库 | [应用接入](skills/v-nuxt-ui-consumer/SKILL.md) · [仓库维护](skills/v-nuxt-ui-maintainer/SKILL.md) |

Agent 可以直接读取仓库内的 `SKILL.md` 执行对应工作流。Skill 随仓库版本管理，npm 包发布运行时与类型。

## 接入 UI 库

```ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@vueuse/nuxt', 'v-nuxt-ui'],
  vNuxtUI: { prefix: 'V', api: false }
})
```

新应用用 `v-nuxt-ui/infra` 的客户端和协议类型接入资源接口，用 `VResourceTable` 渲染数据表格。历史 `useApi` 应用需要保留内置 `$api` 插件或提供同契约的替代实现。图表使用 Nuxt UI `UChart`，由宿主安装 `@tanstack/charts`。

- [infra 接入与迁移](docs/infra.md)
- [ResourceTable 配置与交互](docs/resource-table.md)
- [模块边界与功能开关](docs/module-architecture.md)
- [历史组件协议](docs/contracts.md)

## 启动示例

```sh
pnpm install
pnpm dev
```

首页是工作台，`/examples/components` 可交互试用库组件，`/examples/chart` 展示原生图表。业务接口由 playground 的 Mock 服务提供，生产应用应接入实际认证与权限服务。参见 [权限接入](docs/authorization.md) 和 [权限中心示例](docs/access-management.md)。

## 验证

```sh
pnpm lint
pnpm test
pnpm typecheck
pnpm build
pnpm dev:build
pnpm test:consumer
```

`test:consumer` 从发布包检查消费者的类型与 SSR 构建。针对隔离启动的 Mock 服务，可用 `test:workspace`、`test:access` 和 `test:settings` 验证接口流程。
