# Existing visual system is authoritative

The user's existing styles take precedence. Nuxt UI templates may inform capabilities and component choices, but must not replace the library's visual conventions.

- Preserve playground/app/app.config.ts: sky/zinc colors, radius, table slots, pinned backgrounds and row hover behavior.
- Reuse ProLayoutDefault for the example shell, including the existing sidebar, module picker, theme controls and account menu.
- Table views follow the original TableView/useTableView, TableColumnActionHeader and TablePagination: flat full-width surfaces, existing header height, original row density, separators and Nuxt UI pagination controls.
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

- Filter and sort panels have full-width dividers above and below the scrolling rules. Sort direction uses Nuxt UI's default ToggleGroup; the drag handle remains visible and is disabled for a single rule. Filter conditions and groups share a trailing actions column at each nesting level.

- Queries use a single editor for individual rules and nested groups. The first connector controls how rules at the same level combine.
- Keep toolbar controls compact with comfortable vertical whitespace; inactive Filter and Sort both use outline and active/open triggers use subtle. Use a readable expand-all glyph at least 16px.

- Global row height controls the data rows. The top action buttons use sm, and pagination uses its own size.

- Global table appearance and per-table column settings have separate entries.
- Settings route navigation persists across child pages and does not participate in page transitions; follow the official Dashboard toolbar structure. Sidebar header and footer use matching horizontal insets, and the two header icon buttons are 28px with 16px icons.

- Query and sort use toolbar-anchored popovers with explicit apply actions and 12px minimum viewport margins. Advanced rules are flat rows with indentation/guide lines for groups. Keep query-panel title and actions visible when scrolling.
- Column-menu Query must ensure the target field is rendered and focus its original editor after opening; prevent the closing column menu from restoring focus to its trigger.

列配置保留左右固定区域和拖拽，每列单独设置宽度。当前页记录范围文字14px；侧栏菜单恢复 Nuxt UI 原生尺寸与间距。

列设置的重置与收起位于固定 footer。列行保留宽度、显隐和更多菜单，降低按钮密度；部分展开使用横线中间态，拖动列宽高亮当前列。

全局行高和外观共用表格设置面板，列设置有独立入口。查询浮层比排序宽，窄屏保留两侧留白；高级条件参考 Notion 的逐行规则与嵌套组，字段可搜索，连接词可切换且 / 或。拖动列宽只突出对应表头按钮，不改变数据单元格。

查询从顶栏进入。无条件时直接打开可搜索的字段菜单，有条件时在面板底栏添加规则或条件组。窄屏面板左右各留 12px。

排序与查询共用字段菜单。有条件时使用同样的虚线「添加条件」按钮。

工具栏控件统一 32px 高、18px 图标。查询新增入口位于字段列表下方。

表尾保持 40px 平面底栏。左侧在记录总数、匹配条数和查询结果导出进度之间切换。右侧依次是直接输入页码的「跳至」、Nuxt UI 原生 `UPagination` 和「每页 10 行」选择器。窄表格优先保留记录条数，选择器简写为「10 行」。根据表格宽度调整页码和首末页按钮的显示，分页默认尺寸为 `xs`。游标分页显示本页条数并提供前后翻页。左侧状态切换使用短淡入淡出，右侧分页保留原位。

工作台分析界面采用连贯指标带与主次分析面板；不重复页面标题。时间范围与业务入口保留在 shell header。数字使用等宽数字、中性文字，主色只表达数据系列；收入趋势支持面积/折线切换，区域贡献用紧凑环图与同色占比排行。明细表格使用浅底表头、右侧紧凑工作区入口列表。通用 AnalyticsPanel 提供 actions/footer 插槽，BreakdownList 统一金额和占比轨道，StatCard integrated 模式去除独立边框。模拟趋势必须明确标注，不能虚构环比。

表格设置和列设置使用相同的侧边面板，设置行最小高度分别为 56px 和 44px。行高和表头高度使用默认 ToggleGroup，四档为特小、小、中、大，默认选「中」。单元格左右留白为 16px，表头和单元格字号使用 text-sm。表格控件固定使用 sm。列宽、显隐、顺序和固定位置按 settingsKey 保存。查询规则使用 FieldGroup 拼接字段、运算符和值。面板根据运算符和条件组层级调整宽度。排序使用默认 ToggleGroup。

- 多布局外壳主次比例更新：`header` / `mixed` 布局的一级顶栏使用 52px（`h-13`）与 Nuxt UI 原生 `size="md"` 导航/控制钮；次级页面工具栏（`VPageToolbar` / `PAGE_TOOLBAR_NAV_UI`）与未启用多标签时的次级侧栏头部统一使用 `--ui-header-height: 2.75rem`（44px、`h-11`）及 `text-sm` + `size-4` 尺度，表格底部栏维持 40px（`h-10`）。
- 桌面端 `sidebar` / `sidebar-mixed` 在关闭多标签且工具已沉入侧栏时省略冗余顶栏，收起态由左上角品牌位原位切换为展开按钮；`status` / `error` 页面统一由 `VStatusPage` 承载。
