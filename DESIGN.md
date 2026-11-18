# Existing visual system is authoritative

The user's existing styles take precedence. Nuxt UI templates may inform capabilities and component choices, but must not replace the library's visual conventions.

- Preserve playground/app/app.config.ts: sky/zinc colors, radius, table slots, pinned backgrounds and row hover behavior.
- Reuse ProLayoutDefault for the example shell, including the existing sidebar, module picker, theme controls and account menu.
- Table views follow the original TableView/useTableView, TableColumnActionHeader and TablePagination: flat full-width surfaces, existing header height, original row density, separators and outline pagination.
- New resource tables reuse the existing column action header and pagination components; do not introduce separate gray headers, large row padding, rounded card frames or independent global table themes.
- Preserve existing source styles and user changes. Add capabilities without changing shared visual defaults. Obtain a new explicit design direction before a future style replacement.
- New chart examples continue using UChart with the existing theme colors. Chinese/English and light/dark functionality remain available.

- Resource tables reuse `ScrollArea.vue` and `PINNED_SHADOW_CLASSES` from the original TableView. Do not replace fixed-column edge shadows with full-height gradient overlays or use native browser scrollbars.
- Keep the sidebar and table footer divider on the preceding content region (`divide-y`), with the original footer height. Do not add a separate pagination top border that shifts the visible divider by one pixel.

- The approved compact shell uses a 48px header and 40px footer. Resource tables offer compact/standard/comfortable presets (32/40/48px rows), with independent row height, button size and pagination size controls. Preserve the original table surfaces and scrolling while changing density.
- Use Nuxt UI Splitter for the desktop sidebar, preserving the existing sidebar content and mobile Slideover. Keep table actions centered within their actual column and show the active column-menu trigger with a soft variant.

- Keep sidebar and main headers exactly 48px including borders. Splitter handles consume no layout width, have stable generous hit margins, neutral hover, and release focus after dragging; animate panel collapse over 200ms.
- Resource table toolbars use equal-height controls, including refresh and bulk delete. Pagination presets are xs/xs/sm; badges follow button size through ProTableCellBadge. Table More menus contain only table operations.
- Column settings reuse the original three drag regions (pinned left, pinned right, unfixed), including cross-region dragging; pair compact density previews with an aligned size settings list. Settings apply immediately; place Reset at the top and omit Done or confirmation footers. Empty regions describe their drop action.

- Query popovers reuse the original grouped field controls and explicit AND/OR groups; place Apply, Clear, and named Save actions immediately after the editor. Surface reusable local filter groups. Show applied filter and sort counts as inline standalone UChip indicators inside the trigger, and use subtle for the sort trigger.
- Center empty results within the visible content viewport, independently of fixed table widths and horizontal scrolling.

- Sort rules have a single outer border and borderless inner selectors. Show auto-apply as a status badge beside the heading, without a bottom separator or footnote.

- Field and advanced filters coexist and combine with AND. Collapsing advanced conditions is a presentation choice, not a query-mode switch. Use the same heading/count/status hierarchy and nearby actions for filtering and sorting; filtering gets a wider anchored popover and sorting a compact one.
- Keep toolbar controls compact with comfortable vertical whitespace; inactive Filter and Sort both use outline and active/open triggers use subtle. Use a readable expand-all glyph at least 16px.

- Table density changes only table content and pagination; toolbar buttons and icons remain fixed unless toolbarSize is explicitly provided.

- Separate table appearance and column configuration with the native docs-style NavigationMenu. Offer table-specific display/interaction settings; label row-control sizing separately from column widths.
- Settings route navigation persists across child pages and does not participate in page transitions; follow the official Dashboard toolbar structure. Sidebar header and footer use matching horizontal insets, and the two header icon buttons are 28px with 16px icons.

- Filtering and sorting use anchored popovers without a page overlay. Advanced rules are flat rows with indentation/guide lines for groups. Keep query-panel title and actions visible when scrolling.
- Column-menu Query must ensure the target field is rendered and focus its original editor after opening; prevent the closing column menu from restoring focus to its trigger.

表格外观设置采用逐行配置：布局密度、行高、行内控件尺寸各占一行；分页固定中号，不受密度影响。列配置保留左右固定区域和拖拽，每列单独设置宽度，不提供全局默认列宽控件。当前页记录范围文字14px；侧栏菜单恢复 Nuxt UI 原生尺寸与间距。

表格设置的重置与收起位于固定 footer；外观按尺寸、单元格和滚动分类。列行保留宽度、显隐和更多菜单，降低按钮密度；部分展开使用横线中间态，拖动列宽高亮当前列。

表格设置与列设置采用独立入口。查询浮层对齐表格可视区宽度；高级条件参考 Notion 的逐行规则与嵌套组，字段可搜索，连接词可切换且 / 或。拖动列宽只突出对应表头按钮，不改变数据单元格。

查询统一为顶栏字段入口与唯一高级规则入口，下方编辑内容。普通与高级添加统一可搜索菜单和虚线空状态；面板左右各留12px，不贴表格边界。

排序与查询使用同一 QueryAdd；空状态整块点击添加，有内容才显示虚线新增按钮。菜单支持搜索，尺寸和交互一致。

页码输入、每页数量与翻页控件合并在右下角的轻边框组内。左侧信息使用同字号带图标的轻底色块。工具栏控件统一32px高、18px图标；查询新增入口位于字段列表下方。

分页当前采用用户确认的极简方向：保留原生 UPagination 和 xs 尺寸，默认 ghost，当前页 soft。40px平面底栏不加外框或阴影；页码输入轻底色，每页数量 ghost，辅助设置与翻页控件通过留白及一条细分隔线区分，文字沿用表格的中性色。

分页进一步参考 Carbon 的表尾分区和 Atlassian 的数字导航：总数留左，右侧把每页数量与可编辑当前页合为一个无边框轻底色辅助区，数字导航独立，保留40px底栏、原生xs控件及现有表格主题。

分页按用户新参考调整为导航优先、设置和跳转随后；非当前页保持轻量，当前页使用primary outline。省略号成为原生可搜索页码菜单，仍保持24px原生xs控件和40px表尾，无外层框。

最新分页约定：Naive UI 仅作为布局和视觉层级参考；实现尽量使用 Nuxt UI 原生 variant/size/ui 与 Tailwind 主题类，不保留手写分页CSS皮肤。普通页ghost、当前页outline、前后按钮outline，沿用Nuxt UI圆角、主题色与焦点状态；保留xs尺寸及省略页码菜单。

工作台分析界面采用连贯指标带与主次分析面板；不重复页面标题。时间范围与业务入口保留在 shell header。数字使用等宽数字、中性文字，主色只表达数据系列；收入趋势支持面积/折线切换，区域贡献用紧凑环图与同色占比排行。明细表格使用浅底表头、右侧紧凑工作区入口列表。通用 AnalyticsPanel 提供 actions/footer 插槽，BreakdownList 统一金额和占比轨道，StatCard integrated 模式去除独立边框。模拟趋势必须明确标注，不能虚构环比。
