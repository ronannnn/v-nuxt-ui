# v-nuxt-ui

Nuxt 4 与 Nuxt UI 4 组件库，包含数据表格、声明式表单、流程图、查询、导出及后台管理组件。包名以 package.json 为准，应用按自己的依赖源安装当前版本。

```ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@vueuse/nuxt', 'v-nuxt-ui'],
  vNuxtUI: { prefix: 'V', api: true }
})
```

内置 `$api` 使用 `/api/v1`，负责 token、响应标准化和提示。已有自定义传输时设置 `api: false` 并提供相同 RequestResult 契约。

- [前后端权限与接入](docs/authorization.md)
- [当前协议与破坏性变更](docs/contracts.md)
- 组件与示例：`pnpm dev` 启动 playground。

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm dev:build
```

playground 的身份和权限接口是公开演示 fixture。生产应用使用真实认证及 go-infra 权限服务；UI 不承担安全边界。
