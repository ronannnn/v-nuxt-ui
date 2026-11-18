> 图表迁移更新：ECharts 相关保留建议已废弃；现统一使用 UChart。旧组件、composable 和 charts 功能开关已删除。

# Nuxt UI 升级与 v-nuxt-ui 架构审查

实施状态：本轮已按用户要求执行修复、升级及模块整理，当前结构与验证入口见 [模块架构](module-architecture.md)。以下保留变更前的审查依据。

审查日期：2026-11-06。范围：`src/module.ts`、runtime 组件/composables/types/plugins/CSS、依赖及构建配置、playground 和现有测试。此报告没有修改运行时代码、依赖或公开 API。

## 结论

建议升级 Nuxt UI，并分阶段整理模块边界。当前最优先的是兼容性声明、发布依赖与封装行为；目录迁移应在公开名称与注册方式稳定之后进行。

保留 ProTable、声明式表单、异步选择、权限和流程编辑等增强能力。基础控件尽量复用上游；图表、日期和滚动组件采取内部替换或适配，不做无条件删除。现阶段一个包内分模块足够，尚不需要立即拆成多个 npm 包。

## 1. 版本核对

| 项目 | 当前状态 | 建议 |
| --- | --- | --- |
| Nuxt UI 最新稳定版 | npm `latest` 与官网均为 `4.12.0`，2026-10-15 发布 | 以此作为升级目标 |
| 本地实际安装、lockfile | `4.10.0` | 先在隔离环境升级并回归 |
| 开发依赖范围 | `^4.10.0` | 升级依赖和 lockfile，不能只改范围 |
| 对消费者声明 | peer `^4.5.0` | 与实际支持版本、回归矩阵对齐 |

已读取 npm 发布包的 `4.12.0` 实际组件源码；另对 `4.5.0` 发布包检查组件是否存在。未安装新版到本仓库，因此以下是升级建议，不能视为已验证 4.12.0 完全兼容。

与本库直接相关的上游变化：

- 4.11.0 新增 Splitter、ProgressGroup，并调整动效及主题行为。[发布说明](https://ui.nuxt.com/docs/releases/v4.11.0)
- 4.11.2 / 4.11.3 修复嵌套表单、dirty/validation 同步、选择后焦点和固定列 footer 分隔线。[4.11.2](https://ui.nuxt.com/docs/releases/v4.11.2)、[4.11.3](https://ui.nuxt.com/docs/releases/v4.11.3)
- 4.12.0 的 App 自动跟随 `@nuxtjs/i18n`，Sidebar 可配置 breakpoint，Table 修复可变行高虚拟化及 defaultColumn，另增加 Chart。[发布说明](https://ui.nuxt.com/docs/releases)

## 2. 应优先修复的问题

### P1：Nuxt UI 最低版本声明不成立

证据：`package.json:42` 声明 `@nuxt/ui: ^4.5.0`；`components/layout/default.vue:73` 和 `composables/useTheme.ts` 使用 USidebar / SidebarProps。4.5.0 发布包没有 Sidebar，官方在 4.6.0 才引入。[上游依据](https://ui.nuxt.com/docs/releases/v4.6.0)

消费者使用被允许的 4.5.x 时，布局组件和相关类型无法满足要求。至少移除这段不成立的兼容范围；若本轮采用 4.12 的 breakpoint 等能力，可直接以 4.12 为新基线。若需要保留更低版本，必须分别测试最低版本与最新版本。

### P1：运行时依赖与开发依赖混在一起

`package.json:83`、`:84` 只在 devDependencies 声明 `@vue-flow/background` 和 `@vue-flow/core`；但 `components/flow/FlowEditor.client.vue:3`、多个 flow composable 和 `constants/flow.ts` 直接导入它们，`module.ts:78` 还无条件预构建它们。

发布后的消费者不会继承本包 devDependencies，仓库内构建通过不能证明新项目可以安装运行。直接导入的 `@vueuse/core`、`reka-ui`、`@internationalized/date` 等同样应逐一确定为直接 dependency 或 peer，而不是依靠其他包的传递依赖；Vue、Nuxt 等宿主依赖应声明明确的 peer 契约。`@tanstack/table-core`、Sortable 的类型导入也需要检查消费者类型解析。

建议：基础运行时依赖补全；VueFlow、ECharts、编辑器等按功能声明 optional peer，并只在启用功能时注册对应组件、导入和 optimizeDeps。同步检查静态导入、barrel re-export、CSS import 和公共类型引用，避免只给依赖加 optional 标记。

这是发布清单与导入关系的静态核查结论；本轮没有执行全新消费者安装测试。

### P1：日期严格解析实际没有生效

`components/date-picker/Input.vue:50`、日期选择器和表单日期组件调用 `dayjs(value, format, true)`，但 `plugins/02.dayjs.ts:7` 只注册 utc/timezone，整个源码没有注册 customParseFormat。

本地执行同一表达式：

```text
dayjs('2026-02-31', 'YYYY-MM-DD', true).isValid() -> true
format('YYYY-MM-DD') -> 2026-03-03
```

用户输入的非法日期会被当作合法值。需要先加载严格解析插件并补日期边界回归；后续评估 UInputDate 时仍要保留明确的日期、时间、时区和空值转换契约。[Day.js 官方要求](https://day.js.org/docs/en/parse/string-format)

### P2：异步选择器存在请求竞态与失效参数

`components/AsyncSelect.vue:54` 的多个请求都会直接写入 searchedModel，防抖不会保证返回顺序。旧请求后返回会覆盖新关键词结果；任意请求的 finally 都会结束同一个 loading 状态。

另有已声明但未兑现的契约：

- `VAsyncSelectProps.fetchAll` 在 AsyncSelect 中没有读取；仍固定请求第一页 10 条。
- Select 和 AsyncSelect 声明 `afterSelect`，组件没有调用。
- Select 声明 `enableEmptyOption`，组件没有实现。
- AsyncTreeSelect 在 `:78` 无条件插入“无”，即使 `enableEmptyOption=false`。
- AsyncTreeSelect 的 `fetchAll=true` 使用 `pageSize=0`，而 `docs/contracts.md` 明确它只是后端默认页大小。树数据会有被截断的可能。

建议提取 `useAsyncOptions` 管理请求序号、取消/失效、loading、已选值缓存和有界分页；普通/树选择器共享数据逻辑，各自保留展示。对公开参数选择补实现或明确废弃，不能静默忽略。

### P2：部分基础封装收窄了上游能力，却声明接受完整 API

`components/Empty.vue:4` 接受完整 EmptyProps，模板只绑定 variant/icon/title/size/extraClass。description/actions/ui 等已声明 props 不会自动作为 attrs 传给 UEmpty，slots 也没有转发。

建议默认值交给 UTheme；若保留 VEmpty 作为兼容入口，完整转发 props/slots。Dnd 的 dragClass/ghostClass、date-picker/Input 的 size 等也应纳入相同的封装契约检查，避免类型上可用、运行时无效。

### P2：侧栏断点与应用移动端判断不同

`composables/useApp.ts:77` 使用小于 sm（640px）判定移动端；USidebar 默认在 lg（1024px）切换菜单。`layout/default.vue:47` 的路由后关闭和 `:90` 的折叠按钮却使用前者。

640–1023px 区间会出现侧栏已进入移动菜单、应用逻辑仍按桌面处理的情况。升级到 4.12 后应统一布局 breakpoint 与对应判断，而不是把所有组件的 isMobile 一并改为 lg；日期面板、拖拽延迟可保留独立的尺寸策略。[Sidebar 源码](https://github.com/nuxt/ui/blob/v4.12.0/src/runtime/components/Sidebar.vue)

### P2：主题和语言状态缺少单一来源

`composables/useTheme.ts:19` 使用 VueUse useColorMode，而文档页的 UColorModeButton 使用 Nuxt 的 color-mode 机制，存在不同存储和状态来源。`useTheme.ts:95` 的 locale 只更新本地配置，源码没有对应 setLocale 联动；升级到 4.12 后，UApp 跟随 i18n，更需要统一语言来源。

此外 `useTheme.ts:68` 直接访问 `appConfig.theme.radius`，这个 theme 默认对象目前来自 playground 的 app.config，模块没有保证消费者也存在该对象。ThemePicker 在最小消费者中有报错风险。

建议：Nuxt 环境统一使用 `#imports` 的 useColorMode 与 i18n；v-nuxt-ui 的持久化配置只做同步适配。把本库主题默认值和类型声明放到模块提供的配置里，避免通过 any 依赖演示项目初始化。

### P2：自动导入、公开组件与内部文件没有隔离

`module.ts:39` 扫描整个 components，内部 FormField、查询操作数、列设置项与 sys 业务组件一起参与全局注册。组件文件共有 112 个，这不是 112 个独立公开产品能力。

`module.ts:46` 起又同时扫描根 composables 和多个子目录；`composables/api/sys/index.ts:12` 将上层 4 个 API 再导出。实际 typecheck 出现这 4 个文件的 already scanned 警告。

建议维护显式的公共组件/自动导入清单；内部组件使用相对或具体文件导入。内部 composable 不从聚合入口反向导入自身模块，避免形成循环关系。消费者需要的 barrel 可以保留，但不要同时把所有层级都作为自动扫描入口。

## 3. 组件取舍

| 当前能力 | 上游可复用部分 | 建议 |
| --- | --- | --- |
| Table / TablePage、查询、权限、列偏好 | UTable、分页、菜单 | 保留业务增强，整合公共渲染与固定列逻辑 |
| SimpleTable | UTable | 保留轻量入口；与 Table 共用样式、阴影和列构建，避免两套修复 |
| Form、保存模态框、更新差异确认 | UForm / UFormField / UModal | 保留声明式编排和权限；透传所需表单事件/方法，回归 nested/dirty 行为 |
| Select | UInputMenu 自带筛选、清空、键值映射 | 简化本地重复过滤，仅保留稳定焦点及多选标签增强 |
| AsyncSelect / AsyncTreeSelect | UInputMenu / UTree | 保留异步查询和已选模型缓存；修复上述契约与竞态 |
| 日期输入、日期选择器 | UInputDate / UCalendar / UPopover | 共用底层输入和日期适配，保留快捷范围、ISO UTC 转换和业务外观 |
| ScrollArea | 上游已支持 shadow、虚拟列表、外部滚动元素 | 普通场景复用上游；双轴滚动条、KeepAlive 恢复、水平提示保留适配 |
| EChart / useEChart | 4.12 新增 UChart | 简单折线/面积/柱/环图可用上游；雷达图、ECharts option 和图片导出继续保留 |
| CircleProgress | ProgressGroup 是线性分段进度 | 保留圆形 SVG，不能视为同一能力；补语义与颜色映射 |
| Dnd、流程编辑、SQL 编辑、水印 | 未发现可完整替代的对应能力 | 保留，按功能注册及加载 |
| Empty | UEmpty + UTheme 默认 props | 优先收敛为配置；旧组件可作兼容转发 |
| Spin、TruncateTooltip、Confirm | 布局/Tooltip/Popover 等基础件 | 保留有行为价值的薄封装，补 loading/键盘等语义 |
| useBoolean 及各 loading 别名 | VueUse useToggle 等 | 低优先级精简，可兼容封装，不值得先做批量替换 |

依据：[ScrollArea 4.12 源码](https://github.com/nuxt/ui/blob/v4.12.0/src/runtime/components/ScrollArea.vue)、[InputDate 源码](https://github.com/nuxt/ui/blob/v4.12.0/src/runtime/components/InputDate.vue)、[Chart 源码](https://github.com/nuxt/ui/blob/v4.12.0/src/runtime/components/Chart.vue)、[4.11 ProgressGroup/Splitter](https://ui.nuxt.com/docs/releases/v4.11.0)。UChart 使用可选 peer `@tanstack/charts`，不是升级 Nuxt UI 就能直接使用，也不是 ECharts 的等价替代。

## 4. 推荐目录与边界

维持现有 Nuxt module 结构，先在单包里分清通用 UI、后台业务与独立功能：

```text
src/
  module.ts                      # 配置解析与注册编排
  registrations/                 # 公共组件、自动导入、插件注册清单
  runtime/
    components/                  # 通用表格/表单/选择/日期/滚动等
      table/
        internal/                # header、列设置、查询操作数等
      form/
        internal/                # 字段渲染、确认框等
    composables/                 # 通用能力，保留 table/、form/ 分组
    types/                       # 通用公开类型
    utils/                       # 纯函数
    plugins/                     # 基础插件，功能插件按配置注册
    assets/css/
    admin/
      components/                # 从 components/sys 移入
      composables/               # sys API、认证、业务菜单
      types/                     # 业务模型和命令
    flow/
      components/
      composables/
      types/
      constants/
    charts/                      # ECharts 适配
    code/                        # Monaco、SQL、Shiki 展示
    index.css                    # 主题/样式扫描入口
playground/
  app/                           # 演示应用、文档组件与页面
  content/                       # 用户文档
  server/                        # 公开演示 fixtures
tests/
  unit/
  components/
  fixtures/consumer/             # 打包后的最小消费者
docs/                            # 维护、架构、接入协议
```

具体取舍：

1. `sys` 不是演示代码：角色、用户、组织、流程 API 对部分消费者是产品能力，迁入 admin 模块，不直接删除或全移到 playground。
2. 通用 Table 的 HTTP/query/权限契约可以保留；但不应为了格式化列值或日期而加载所有后台业务 API。transport、纯函数和业务 API 分开导入。
3. TableView 中 DOM 尺寸、固定列偏移/阴影和溢出检测按职责提取；SimpleTable 共用对应 composable。不要只根据行数把文件机械拆小。
4. FlowToolbar 的节点属性表单、背景/布局设置、导入导出分别有独立职责，可以拆成内部面板。
5. `useFormUpdate.ts` 中显示值/文本 diff 等纯函数可移到 `utils/form/`；保留 composables/form 的响应式和提交编排。
6. `constants/flow.test.ts` 移到 tests/unit；不要让测试位于 runtime 自动扫描路径。现有 test 脚本只匹配 tests/*.test.mjs，没有运行它。
7. `runtime/index.css` 的 html/body/#__nuxt 高度属于应用布局约束，宜由 admin 布局或宿主显式启用；通用 UI 引入时不应无条件接管全页高度。
8. 原有 docs/ 与 playground/content/ 用途不同，保持区分即可。

### 迁移前必须稳定公开名称

目前使用 `addComponentsDir({ pathPrefix: true })`，目录路径参与生成组件名。把 components/sys/user/Table.vue 直接搬走，会改变自动注册行为；给目录加 internal 也不会自动让它私有。

先建立“旧组件名 → 新文件路径”的显式映射，继续保留用户配置的 prefix。明确哪些 `#v/...` 深层导入属于支持契约；需要迁移的提供适配或明确版本变更。然后再移动文件，并检查文档、playground 和消费者。不要让目录清理意外成为 API 重命名。

模块配置可逐步扩展为 admin/flow/charts/code 等功能开关；已有用户在同一兼容版本内保持原默认行为。是否改成默认关闭应单独作为版本契约决定，不与目录迁移混做。

## 5. 其他完善项

- `useDate.ts:35` 的季度公式是 `Math.ceil(date.month() + 1 / 3)`，括号错误；应按 `(month + 1) / 3` 分组。当前 3 月会计算成 Q3，年末可能输出 undefined。
- `CircleProgress.vue` 动态拼 `text-${color}`，应改成可静态扫描的语义颜色映射，并加进度可访问名称；不能依靠其他组件恰好包含这些类。
- `InputPassword.vue` 固定 aria-controls="password"，但输入没有保证这个 id；改成每实例唯一且匹配的关联。
- `useSidebarMenu.ts` 的 module-scope ref 在 SSR 多请求间共享。若支持 SSR，应改为 Nuxt 每应用/请求状态；当前 ssr:false playground 不覆盖这项能力。
- `useApiFetch` 实际执行一次性 `$api/$fetch`，却接收 UseFetchOptions：watch/server/lazy 等选项会让消费者误解。建议使用传输层的选项类型，再明确 API composable 与 Nuxt useFetch 的差别。
- `pnpm-workspace.yaml` 的 allowBuilds 目前是占位字符串，package.json 同时有旧的构建配置。命令已提示其中部分配置被忽略；后续统一包管理器版本与一份真实布尔配置。

## 6. 验证结果和边界

| 检查 | 结果 |
| --- | --- |
| pnpm test | 5/5 通过，仅覆盖当前授权/传输/列偏好纯函数 |
| pnpm typecheck | 通过；有 4 个 API 文件重复扫描警告 |
| pnpm build | 通过，dist 约 877 kB（文件大小，不是浏览器入口体积） |
| pnpm lint | 失败：useRouterPush.ts:15，no-useless-assignment |
| 非法日期解析 | 已执行同一 Day.js 调用并复现接受非法日期 |
| 上游版本 | 官网发布记录 + npm latest + 4.12/4.5 发布包源码核对 |
| 4.12 消费者/交互回归 | 尚未执行；本轮未改依赖 |

下一轮升级验证应覆盖：打包后最小消费者启动与类型解析；form/flow/code 未启用且未安装相应可选依赖的项目；最低支持版本和最新版本；日期无效值与时区往返；选择器乱序响应；表格固定列/展开行/虚拟滚动；表单必填/空值/提交确认；640–1023px 侧栏；亮暗模式和语言同步。

## 7. 推荐实施顺序

1. 修正日期解析、选择器契约、发布依赖和最低版本声明，清理现有 lint 错误。
2. 增加最小消费者验证，以 Nuxt UI 4.12.0 做实际升级和交互回归；分别判断 peer 下限。
3. 稳定公开注册清单和名称，去除重复自动导入，让可选功能的注册与依赖一致。
4. 迁移 admin/flow/charts/code，保留外部名称，整理 table/form 内部职责。
5. 收敛 Empty/Select/日期输入/ScrollArea 的重复实现，最后再处理布尔别名等小收益清理。

不建议将升级、所有目录重命名、删除基础封装及发布打成一个变更。分别交付可以清楚判断问题来自上游升级、行为修复还是路径迁移。
