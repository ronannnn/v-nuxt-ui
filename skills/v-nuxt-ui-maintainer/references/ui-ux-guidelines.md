# UI/UX 与交互一致性规范

以下准则提炼自实际页面打磨中的高频共性要求，适用于本仓库所有组件实现与 Playground 后台示例，并在调整 UI 时与 [DESIGN.md](../../../DESIGN.md) 协同生效。

## 1. 导航层级与单行顶栏

- **禁止双层横向导航紧贴堆叠**：不要在外层页面顶栏已经放置横向导航（如 `pill` 切换）的同时，在紧邻的下方内容区再放置第二层横向 `underline` / `tabs` 导航；双重横向选单会造成视觉权重打架并挤压内容区高度。
- **按职责拆分独立菜单或内收切换**：职责彼此独立的模块（例如「规则库」「权限策略」「授权管理」）应拆分为侧边栏同级目录或独立路由；若属于同一工作台内的局部视图切换，优先收进左侧局部栏（如小尺寸 `UTabs variant="pill"`）或并入唯一顶栏的同一水平线。
- **资源表与工作台页面保持紧凑单行顶栏**：标准 `VResourceTable` / `VResourceManager` 页面直接由组件自身的工具栏 `:title` 承担顶部页头；工作台及组件/表单展示页统一直接使用 `<VPageToolbar>`（`44px` 吸顶工具栏，左侧放 `UNavigationMenu` 视图切换、右侧放操作按钮）作为首行起点，不再叠加占高的 `<UPageHeader>` 大标题与副标题横幅。

## 2. 组件复用与详情展开一致

- **列表与表格统一复用库组件**：数据列表统一使用 `VResourceTable`（支持表格 / 卡片视图切换）或 `VResourceList`，滚动区统一使用 `VScrollArea`，分栏统一使用无占位宽度的 `<USplitter>`（`w-0` + `after:bg-accented` 悬停显现 + 双击重置默认比例）。`#expanded` 详情抽屉内若包含百条以上规则/明细（如策略权限规则列表），也应直接复用带分页（`default-page-size="10"`）的 `VResourceTable`，禁止手写全量 `<table>` 渲染导致卡顿。
- **行/卡展开抽屉统一结构**：`#expanded` 内容区复用统一布局：顶部使用 `UNavigationMenu`（`variant="pill" highlight`）切换子视图，下方 `<section>` 卡片头配 `bg-primary/10 text-primary` 圆角图标底块与标题。

## 3. 边缘对齐与数值排版

- **同列容器水平边缘严格对齐**：同一列表或面板从上到下（头部标题栏、`ActiveFilterBar`、分栏工具条、正文列表/卡片 `ul`）必须采用一致的水平内边距（例如统一 `px-3`），确保左侧文字、筛选标签与卡片左缘垂直成一条线。
- **行内动态数字固定列宽**：卡片或列表行内并排呈现状态胶囊、多组 `x/y` 计数与标签时，为数值列指定固定宽度与右对齐等宽数字（如 `w-14 shrink-0 text-right tabular-nums`），防止 `9/9` 与 `14/14` 位数差异导致相邻胶囊左右错位。

## 4. 克制的卡片样式与微交互

- **同屏并列卡片视觉一致**：左右相邻的多栏卡片列表（如授权对象列表与策略列表）应共享同一套卡片边框、选中态与交互样式；未选中卡片统一保留可见轻边框（如 `border-default/80 bg-default`），避免一侧有边框而另一侧 `border-transparent`。
- **可点击卡片 Hover 保持克制**：数据卡片与可点选列表卡片（含 `VResourceTable` 卡片模式及列表卡片）在 Hover 时默认**仅变化鼠标光标**（`cursor-pointer`），不要额外更改卡片边框颜色或增加阴影（`hover:border-*` / `hover:shadow-*`），减少大面积扫过时的视觉噪点。
- **悬停显现按钮配柔和过渡**：卡片右侧在 Hover / Focus 时切出的操作按钮组，统一采用原地纯透明度交叉淡入淡出（`transition-opacity duration-150 ease-out`，禁用 `translate-x` 位移、`scale` 缩放、`transition-all` 与 `animate-pulse` 等干扰动效），避免鼠标移出时按钮先向后滑动再消失的闪烁或布局重排感。

## 5. 信息密度、Badge 与弱化状态

- **卡片视图精简紧凑**：`VResourceTable` 卡片模式通过 `#card` 插槽定制紧凑单行/少行摘要，只保留核心标题、状态/动作胶囊与关键统计；明细表格与长规则收进 `#expanded` 详情抽屉，避免高矮不一的冗长 `<dl>` 撑高卡片。
- **页签 Badge 小巧单一**：`<UTabs>` 页签上的数字角标仅展示当前核心数量（如 `7`，不展示 `7/7`），统一使用 `size: 'xs'` 并收紧内边距与字号（`px-1 py-0 text-[10px] leading-4 tabular-nums`）。
- **禁用/隐藏项整体弱化**：对于「隐藏」「停用」或不可授权的条目，除了右侧状态标签外，左侧的分类徽标（避免继续使用醒目主色）、图标与名称文字也应同步置灰或降透明度（如 `opacity-45` + `font-normal text-muted`），让用户不必读到最右侧即可一眼识别失效/隐藏态。

## 6. 工具栏精简与搜索筛选体验

- **成对开关合并精简**：成对出现的工具栏动作（如「展开组件 / 收起组件」「展开全部 / 收起全部」）合并为切换按钮；在分栏或窄容器内，工具栏按钮优先采用 `square` 图标切换态 + `<UTooltip>`，保证搜索框与开关整行不折行。
- **搜索闭环：清空与高亮**：带过滤输入框的列表/树形面板统一提供 trailing 一键清空按钮（`i-lucide-x`），搜索命中时自动展开父级路径，并使用 `<mark>` 对命中的名称、路径或编码做统一高亮。
- **空条件「查询」先选字段**：`VResourceTable` 与 `VResourceList` 保持一致的二段式查询体验——当既无草稿条件又无生效筛选时，点击「查询」按钮先弹出可搜索字段选择器（`QueryAdd`），选择字段后再打开 `QueryPanel` 并自动聚焦到值输入控件，避免直接弹出“暂无查询条件”的空面板。

## 7. 多标签顶栏与一体化外壳规范

- **非按钮化系统品牌头与侧栏开关归位**：启用多标签顶栏时，顶部Chrome外壳与侧边栏统一采用 `bg-(--v-shell-bg)` 沉降底色（浅色模式采用极轻薄中性底色、深色模式采用 Linear 式四阶曜石壳层→抬升主画布→次级底面→浮层底面，与 `bg-default` 主画布形成克制且清晰的明暗层次；且在关闭多标签时同样保持外壳与主区的双层区分），托起主内容画布。顶栏左侧按侧栏宽度展示可自定义的系统 Logo + 名称（支持 `brand` 属性与 `#brand` 插槽，收起至图标栏时居中仅展示图标，无冗余“工作台”切换按钮）；侧栏折叠按钮 `[◧]` 展开时保留在侧栏顶栏右侧（紧邻主题按钮），仅在侧栏收起、移动端或内容区最大化时移至标签栏左侧。侧栏底部的用户菜单触发按钮省略尾部 `chevrons-up-down` 双向箭头，避免与右侧铃铛/主题图标按钮粘连误认。
- **双侧边界清爽、首标签齐平直下且滑轨零闪烁切页**：`USidebar` 在桌面多标签模式下显式清除自身逻辑左右边框（`border-e-0 border-s-0 border-transparent`），只由主内容区保留 `border-t border-s` 单一边界；`USplitter` 拖拽线悬停时仅切换光标（无彩色Hover高光条），且位于 `<KeepAlive>` 多标签页内的 `<USplitter>` 必须通过 `onActivated`/`onDeactivated` 绑定 `:disabled="!splitterActive"`，在切离标签时注销全局拖拽手柄，防止 `reka-ui` 在已失活 DOM 上执行 `stackingOrder.compare` 触发 `Assertion failed!`。当侧栏展开、无横向溢出且首标签处于激活态时，标签条左侧内边距归零，首标签保留左上主题圆角（`theme.radius` 限幅 `0–14px`）、隐藏左侧 SVG 凹耳并将主内容区左上圆角设为 `0px`，使首标签左壁垂直顺接主内容区左边界；切至后续标签、收起侧栏或出现溢出按钮时恢复完整双侧凹耳与主区圆角。激活与非激活页签共享完全一致的高度、`1px` 边框盒模型、内边距与字重（`font-medium`），由单一持久定位的 `activeSurface` 激活底块以 GPU `translate3d` 与 `width`（`220ms cubic-bezier(0.22, 1, 0.36, 1)`）在页签后方丝滑滑动衔接。
- **固定标签辨识、克制右侧图标组与官方样式次级导航**：固定标签展示斜置 `45°` 固定图钉图标；存在横向溢出时左右 `‹` / `›` 翻页按钮保持挂载并在触及边界时置灰禁用，溢出区采用 CSS `mask-image` 渐隐；指针跟手拖拽排序以引领边缘跨越目标中心点判定交换且禁用外框蓝环；顶栏右侧页面操作区与左侧品牌区同款采用无边框 `size="sm"` 幽灵图标按钮（`layout-grid`、`rotate-cw`、`fullscreen`/`minimize`），左侧不额外添加竖向分割线。Chrome 多标签页签下方或面板内的水平板块/分类切换（如规则库分类、授权对象切换、预览分页与组件展示页签）统一复用 `<VPageToolbar>`（基于 `PAGE_TOOLBAR_NAV_UI` 的 `h-11` 柔和胶囊悬停 + 激活主色文字图标 + 贴底 `1px` 高亮下划线）；`UTabs` 仅保留用于表单设置或紧凑分段切换控件。已被一体化外壳接管的无效布局选项（如 `sidebarVariant`）应从主题面板中移除。页签右键菜单与主题下拉菜单统一使用 `size="sm"`，布局层禁止用 `v-if` 切换 `<slot />` 包裹壳，配合轻量 GPU 加速 Nuxt 页面过渡动效保证 `KeepAlive` 标签切换零报错、顺滑无卡顿。

## 8. 多布局引擎、非遮挡全局工具栏与单据保护

- **单槽持久化多布局切换与一体沉降顶栏**：`ProLayoutDefault` 支持垂直侧栏（`sidebar`）、双列侧栏（`sidebar-mixed`）、顶部导航（`header`）、混合导航（`mixed`）四种模式，以及半暗色侧栏与定宽居中开关。切换布局时保持唯一的 `<slot />` 容器不重建；`header`/`mixed` 启用多标签时顶栏（`relative z-40` + `UNavigationMenu` `viewportWrapper`/`viewport: 'z-40'`，并对下方主体容器显式设立 `relative z-10` 层叠上下文，彻底防止表格吸顶 `thead` `z-30` 与 `z-20` 标签栏反向遮挡下拉菜单）与标签栏共用同一沉降底色（`bg-transparent` 融于壳底），避免白→灰→白三明治割裂；双列或混合模式有左侧栏墙体且展开时，首标签同样支持 `flush-start` 垂直齐平顺接主区，双列图标按钮仅在键盘 `focus-visible` 显示 `ring-inset` 聚焦环。启用多标签且 `showBreadcrumb` 为真时，在主内容区顶部内嵌一行紧凑可下拉同级切换的面包屑条（支持前缀路由归属推导）。
- **组件化滚动条、主题适配锁屏与极简表格底栏**：`UCommandPalette` 等列表浮层统一外包 `ProScrollArea`（输入框 `sticky top-0` 吸顶，或兜底使用与 `ProScrollArea` 同款的自动显隐细滚动条）；`LockScreen` 锁屏遮罩与卡片采用明暗自适应语义色（`bg-default/88 dark:bg-neutral-950/90`）及 `--ui-primary` 径向光晕，确保与当前主题色板及浅/深色模式一致；表格底部分页栏保持极简（仅保留总条数与分页控件），不在底栏堆叠金额/重量/体积等汇总统计指标。
- **通知与主题设置跟随「用户头像」全局控制簇**：`消息通知 🔔`（数字角标使用 `size="2xl"` 配合 `h-3.5 min-w-3.5 text-[9px]` 确保小巧清晰）与 `主题设置 🎨`（对齐 Nuxt UI 官方 `ThemePicker` `size="sm"` 紧凑菜单、白底悬空胶囊式与普通项等高的明暗切换器与圆形预设徽标，长颜色子菜单使用单列定高滚动画布配合自动显隐细滚动条，渲染 `neutral` 中性色圆点时回退至 `var(--color-old-neutral-500)` 避免白点循环解析）同属全局外壳能力——在 `sidebar` / `sidebar-mixed` 布局中统一放置于侧栏或左轨底部，在 `header` / `mixed` 布局中统一归位顶栏右侧；仅当侧栏完全隐藏或处于移动端时回退至顶栏/标签栏右侧；`ThemeEditor` 偏好设置抽屉通过 `useTheme().editorOpen` 状态提升并持久化挂载于布局根节点（`inset`、`:overlay="false"`、`:modal="false"` 且守卫外部弹出层点击），`USlideover` `#body` 使用 `p-0 sm:p-0` 让 `<ScrollArea>` 贴边滚动无双倍留白，内部以无嵌套外框的 `px-5` 齐平分隔区块结合 `SettingsRow` 平铺组织外观/布局/通用设置，确保后台工作区清晰可实时观察且切换任意导航布局不中断。
- **溢出页签渐隐不漏底线与首签接缝位置锁定联动**：`LayoutTabs` 水平溢出使用紧凑的 `12px` 渐隐蒙版，并通过双层 `mask-image` 保持最底部 `1px` 接缝实色，避免激活 Chrome 页签进入渐隐区时下方内容区的 `border-t` 灰线反向透出形成突兀短线；当激活页签与首个贴边位置（`flush-start`）间滑入、滑出或拖拽移动时，不可依赖固定 CSS 延时定时器，而应在 `LayoutTabs` 的同一 `requestAnimationFrame` 帧中以 `r_seam = min(R, max(0, x) / 2)` 按页签瞬时左偏移 `x` 同步更新滑动面 `transform`/`width`、左侧外折凹角 SVG 路径尺寸以及主内容区 `--v-main-start-corner-radius`（驱动 `border-top-left-radius`）：`x >= 2R` 时双侧保持完整 `R` 圆角，`0 < x < 2R` 时双侧圆弧按 `x / 2` 等比收缩或展开并在 `border-t` 相切形成连续 S 曲线，`x = 0` 时共同收拢为 `0px` 垂直齐平边线，彻底消除任意切换距离下的折角、悬空小嘴或直角跳变。
- **页签未保存保护与大单据错误汇总定位**：独立新建/编辑单据页通过 `setTabDirty(dirty)` 在页签展示未保存圆点，关闭或批量关闭前弹出确认框防误丢；超过 15 个字段的大型业务单据（如报关单、WMS 入库单）在顶部校验栏同时提供「定位首个异常字段」与可展开「错误清单 Popover」，点击任意错误条目平滑滚动定位至对应区块。
- **分栏卡片页面标题栏对齐**：左侧树形/摘要栏与右侧 `VResourceTable` 并排时，左侧顶部栏统一为 `bg-default` + `border-b border-default`，垂直分隔线 `border-e` 仅包裹下方主体区，避免竖线直接顶穿至上方激活 Chrome 页签。
- **无标签极简顶栏与收起后品牌位原位展开**：桌面端 `sidebar`（垂直）与 `sidebar-mixed`（双列）在关闭多标签（`!showTabs`）且全局工具已沉入侧栏/左轨（`toolsInSidebar`）时，主区不再额外渲染空白顶栏，直接以紧凑面包屑（按需）和页面自身工具栏作为首行起点，仅在移动端、`contentMaximized` 或 `offcanvas` 收起等无法从侧栏展开/操作时保留兜底顶栏。侧栏收起至可见图标栏/双列左轨或 `mixed` 混合导航时，左上角品牌徽标位（`sidebar`/`sidebar-mixed` 为 `size-8`，`mixed` 为 `size-7`）原位转换为展开按钮（`i-lucide-panel-left-open` / `panel-right-open` + `<UTooltip>`，品牌标题零横向位移且无并排双图标），并抑制 `LayoutTabs` 内的重复折叠按钮；垂直图标栏顶部的展开按钮与下方 `UNavigationMenu` 图标项统一为完全一致的 `32×32px` 方块与 `16×16px` 图标居中对齐。`sidebar-mixed` 在多标签态下的左轨顶部 logo 容器统一采用 `h-[45px] pt-[4px]` 与次级侧栏及 `LayoutTabs` 齐平。`<USidebar>` 必须通过 `:ui="{ header: app.isSidebarMobile.value ? ... : 'hidden', footer: ... : 'hidden' }"` 显式隐藏桌面端未启用的头部/底部槽位，避免 Vue 3 动态 `v-if` 插槽缓存在视口由小变大后残留 `44px` 空白占位。全局一级顶栏（`header`/`mixed`）统一共用同一套 `<UNavigationMenu orientation="horizontal">` 主导航组件（不启用 `highlight` 底线，仅保留主色高亮文字/图标与柔和胶囊悬停；底栏高亮线仅用于下方 `<VPageToolbar>` 次级工具栏），采用 `h-13`（`52px`）、品牌 `size-7` 徽标与 `text-base` 标题、以及右侧工具按钮组（`Search`、`Bell`、`ThemePicker`、`Fullscreen`、`UserMenu`）统一使用 Nuxt UI 原生 `size="md"`（`32px` 按钮、`size-4` 图标、`text-sm` 标签）；下方页面二级导航工具栏（`PAGE_TOOLBAR_NAV_UI`）与次级侧栏头部（`!showTabs`）统一收拢为 `--ui-header-height: 2.75rem`（`44px` = `h-11`）并采用 Nuxt UI 原生 `text-sm` + `size-4` 图标。页面工具栏通过 `h-11 min-h-0 items-stretch border-b-0 shadow-[inset_0_-1px_0_0_var(--ui-border)]` 配合 `root: 'h-full items-stretch [&>div:not([data-slot=viewportWrapper])]:h-full'`、`viewportWrapper: 'pointer-events-none'`、`list: 'h-full items-stretch'`、`item: 'flex h-full shrink-0 items-stretch py-0'` 与 `link: 'h-full py-0 before:inset-y-1.5 after:bottom-0 after:h-px'` 实现 `1px` 贴底线并防止闭合的 `viewportWrapper` 遮挡下方二级按钮点击。此外，Reka UI `<USplitter>` 会注入内联 `style="display: flex"` 覆盖 Tailwind `hidden`，响应式显隐类（如 `hidden lg:flex`）必须挂在外层包装 `<div>` 而非 `<USplitter>` 自身；三栏等复杂分栏工作区在 `< lg` 窄屏下统一降级为“左抽屉选择 + 顶部分段标签切换”的单栏交互。
- **贴边无间隙子视图、Bento 卡片画布与高工艺主从工作台**：`<VPageToolbar>` 下方的表格（`VResourceTable :fill="true"`）、分栏设置台、组件总览画布与主从工作台子页面统一采用全高 `flex min-h-0 flex-1 flex-col overflow-hidden` 贴边布局，去掉外层 `p-4`/`p-5` 留白与“框套框”外圆角边框，使子视图直接紧贴工具栏底线与主区边界。组件总览等多列不等高 Bento 场景采用贴边微灰底滚动区（`bg-muted/25 dark:bg-default`）内部放置独立圆角卡片（`rounded-xl border border-default bg-default shadow-2xs`），避免 `divide-x`/`divide-y` 因列高差异在底部留下断线残边。主从工作台左侧收件箱列表优先采用无间隙底纹分割线行布局（左侧 `2px` `border-primary` 选中竖线 + 紧凑两行摘要与单状态点），右侧详情区保持 `44px` 操作头、4 列细线元数据带、流程进度条、垂直时间线与内置快捷回复提示的统一底部编辑器。
- **克制的通知反馈与统一 Toast 规范**：就地即时可见的状态变更（如“全部已读”清空未读红点与按钮置灰）不额外弹出 Toast 打扰操作；需要异步确认或跨步提示的场景统一将 Toaster 收敛于 `bottom-right`（`expand: false`、`progress: false`、`duration: 3500`），采用 `rounded-xl` 毛玻璃轻量浮层、语义色细环（`ring-1`）及对应语义前置图标。
- **版本更新日志与行级变更审计统一原生 `<UTimeline>` 规范（扁平无阴影 + 单行工具栏 + 加载更多）**：版本更新日志（`VChangelogVersion`）默认采用 `hide-trigger` 收纳于用户头像菜单（`UserMenu`）与全局命令面板（`⌘K`），不在侧边栏表面暴露常驻按钮。`VChangelogVersion` 与 `VRowHistoryDrawer` 统一采用 `sm:max-w-xl` 抽屉宽度与 **Nuxt UI 原生 `<UTimeline size="xs">` 插槽模式**（直接使用原生 `#date`、`#title`、`#description` 与默认 `UAvatar` 图标指示器及轨道，禁止自定义覆写 `container`/`separator`/`indicator` 尺寸或破坏原生 `wrapper: mt-0.5`）：`date` 采用 `float-end ms-2 flex h-5 items-center`、`title` 采用 `flex min-h-5 items-center gap-2 leading-5`，使 `20px` 首行与原生 `size-6`（`24px`）圆形节点中心线精确垂直居中对齐（`0px` 偏差；`date` 内微按钮须控制在 `size-5` 以内，避免撑高首行），`description` 设 `clear-both mt-2`。顶部将分段分类轨（`bg-muted/60 p-0.5`，无阴影）与 `variant="subtle"` 搜索框收拢为单行紧凑工具栏；头部去除重复信息与多余头像/字段复述（历史仅保留 `版本号 + 操作人 + 右侧时间/{}`，更新日志仅保留 `版本号 + 最新 + · 作者 + 日期`），全局禁止时间线卡片或分组胶囊使用 `shadow-*`。正文统一使用原生 `rounded-md bg-default ring ring-default` 细线二列表格容器——更新日志左侧使用微圆点色标（`size-1.5 rounded-full` + `新增`/`优化`/`修复`）并取消底栏重复统计；行变更历史对短字段使用微红/微绿胶囊、长文本（>26 字符）切换 `border-s-2` 竖条上下对比并使用 `break-words`，`create`/`delete` 快照**全部直接展开展示（禁用内部折叠）**。列表底部统一使用「加载更多」（`@load-more` / 本地渐增切片）取代抽屉底部分页器。超过 15 个字段的大型单据表单禁止“外层左目录 + 区块内左标题栏”双层左列挤占输入区，统一收拢至顶部紧凑分段锚点与实时遥测条、区块顶置标题与全宽响应式网格（外层 `<ScrollArea>` 设置 `:enable-horizontal="false"` 防止宽表格撑出横向溢出）。
- **工作区主容器永久 `overflow-hidden` 与页面级浮层滚动**：布局外壳的 `<main>` 主容器必须保持永久 `flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden`，严禁随路由条件切换原生 `overflow-y-auto`；所有可滚动业务页、工作台与状态页统一由页面自身通过 `<ProScrollArea class="min-h-0 flex-1" :enable-horizontal="false">`（0px 占宽浮层滚动条）承接纵向滚动，并将 `<VPageToolbar>` 固定为 `shrink-0` 顶栏而非吸顶在原生滚动条内。针对包含满高居中子元素（如 `VStatusPage` 或 `min-h-full` 仪表盘）的页面，通过 `viewport-class="[&>div]:!flex [&>div]:min-h-full [&>div]:flex-col"` 覆盖 Reka UI Viewport 默认的 `display: table` 内层包裹节点，从而彻底杜绝切换页签或执行 `pageTransition` 位移动画时右侧原生滚动条闪现挤压 `clientWidth` 导致页面抖动。
