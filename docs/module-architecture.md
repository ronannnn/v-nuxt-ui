# 模块边界与兼容性

本轮以 Nuxt UI 4.12 为基线，保留用户配置的组件前缀和原有 112 个组件注册名。版本依赖与 lockfile 同步更新。组件库源码和 playground 使用本地模块；尚未发布 npm 版本。

## 目录

- `src/module.ts`：选项、兼容别名、注册、样式及依赖预构建。
- `src/registrations/components.ts`：稳定的组件名称与文件路径映射，目录不再决定公开名称。
- `src/registrations/imports.ts`：每个公开值只从定义文件注册一次。
- `src/runtime/components`、`composables`、`types`、`utils`：通用控件、表格、表单和公共协议。
- `src/runtime/admin`：用户、角色、组织等业务组件与 sys API。
- `src/runtime/flow`：流程组件、状态和常量；工具栏按颜色、节点、连线设置拆分。
- `src/runtime/code`：SQL 编辑器及代码展示。
- `tests/unit`：日期、乱序请求、流程颜色及注册兼容性回归；测试不再进入 runtime 扫描路径。
- `tests/fixtures/consumer`：从发布包安装的最小 SSR 消费者。

内部代码直接引用定义文件，不经聚合入口加载其他功能。旧的 `#v/components/sys`、`#v/composables/api/sys`、flow、SQL、badge 和表单 diff 导入通过 Nuxt alias 保留；公开类型仍可从 `v-nuxt-ui/types` 导入。

表格查询组件集中在 `components/table/query`，条件和排序分别位于 `filter`、`sort`。原有 `query/where`、`query/order` 导入路径和组件注册名仍可使用。

## 功能开关

```ts
vNuxtUI: {
  prefix: 'Pro',
  api: true,
  features: { admin: true, flow: true, code: true },
  legacyComponents: true
}
```

以上是兼容默认值。关闭功能后，不再注册其组件、自动导入或专用 optimizeDeps。`code: false` 时，声明式表单中的 SQL 字段显示未启用提示，不加载编辑器。

`legacyComponents: false` 可停止注册历史内部组件名；通用公开组件及启用的业务组件仍可用。内部面板始终使用显式引用。

VueFlows、Monaco、Shiki 等维持可选依赖；默认安装保持旧使用方式。要省去这些安装项，应同时关闭对应功能并在宿主包管理器配置中排除对应可选依赖。`test:consumer` 覆盖了未安装 VueFlows、Monaco 等功能依赖时，基础组件、主题选择器、表单和旧 API 别名的类型检查与 SSR 构建。

## 主题

主题入口参考 Nuxt UI 官网的 ThemeStudioPresetPicker，使用 DropdownMenu 子菜单与内嵌明暗模式 Tabs。支持预设、主色、中性色、字体、公共控件图标、圆角和侧栏样式；编辑入口打开即时设置面板。颜色、字体、图标与圆角保存在本地配置，明暗模式使用 Nuxt color-mode 的同一状态源，语言与 i18n 联动。

DM Sans / Inter 在选用时加载字体样式，系统字体栈负责未加载时的回退。图标切换影响 Nuxt UI 公共控件的图标；业务显式指定的图标保持原指定值。

## 行为修复

- 日期统一严格解析并拒绝越界日期，季度覆盖全部月份。
- 异步选项使用请求代次与 AbortController，旧响应及旧 finally 不覆盖新状态；查询变更和关闭时失效。fetchAll 使用有界分页，pageSize=0 不再用作全量。
- Select / AsyncSelect 的 afterSelect、空选项参数得到实现；树选择支持多选值回写。
- Empty 转发 props 与 slots；Dnd 转发拖拽样式参数；日期输入尊重 size；密码输入采用每实例唯一关联。
- Form 增加原生 formProps、submit/error 事件及错误/dirty 暴露。
- Table 与 SimpleTable 共用固定列阴影和滚动容器定位。
- 后台侧栏与其移动菜单判断使用相同 breakpoint，其他紧凑布局判断保持独立。
- 菜单配置采用 Nuxt useState，避免模块顶层共享可变用户状态。
- CSS 扫描入口不再设置宿主 html/body/#__nuxt 高度，后台布局自身使用视口高度，宿主可按嵌入场景覆盖。
- 单次请求参数使用 ofetch 选项类型，不再把 Nuxt useFetch 的生命周期选项当作支持能力。

## 验证

```bash
pnpm lint
pnpm test
pnpm typecheck
pnpm build
pnpm dev:build
pnpm test:consumer
```

消费者检查在临时目录打包、安装、检查缺席的功能依赖、类型检查并进行 SSR 生产构建。默认不提交临时安装目录、打包文件或构建产物。

图表统一使用 Nuxt UI `UChart`，宿主安装 `@tanstack/charts`。已破坏性删除 `ProEChart`、`useEChart`、旧导入别名和 `features.charts`，不提供兼容层。
