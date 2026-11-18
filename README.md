# v-nuxt-ui

企业级 Nuxt 前端基础库与完整 Mock Dashboard。运行 `pnpm dev` 后访问首页体验后台管理、进阶表格、中英双语和明暗主题。

- [新版 infra 接入、示例范围与迁移](docs/infra.md)
- 新客户端从 `v-nuxt-ui/infra` 导入，资源表格使用 `VResourceTable`（playground 前缀为 Pro）。
- 新图表使用 Nuxt UI 4.12 原生 `UChart`；应用使用时安装 `@tanstack/charts`。

Nuxt 4.5+ 与 Nuxt UI 4.12+ 组件库，包含数据表格、声明式表单、流程图、查询、导出及后台管理组件。包名以 package.json 为准，应用按自己的依赖源安装当前版本。

```ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@vueuse/nuxt', 'v-nuxt-ui'],
  vNuxtUI: { prefix: 'V', api: false } // 新客户端独立使用原生 fetch
})
```

历史内置 `$api` 使用 `/api/v1`，负责 token、响应标准化和提示。仅继续使用旧 `useApi` 的应用需要此插件或提供相同 RequestResult 契约的替代实现；新客户端不依赖它。

- [前后端权限与接入](docs/authorization.md)
- [历史组件协议](docs/contracts.md)
- [模块边界、主题设置与功能开关](docs/module-architecture.md)
- 组件与示例：`pnpm dev` 启动 playground。

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm dev:build
pnpm test:consumer
```

playground 的身份和权限接口是公开演示 fixture。生产应用需按实际 infra 版本配置认证与权限服务；UI 不承担安全边界。

权限配置与角色绑定示例见 [权限中心](docs/access-management.md)。

表格列宽、拖拽、固定、尺寸参数与设置示例见 [ResourceTable 显示与交互](docs/resource-table.md)。
