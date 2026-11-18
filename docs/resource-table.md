# ResourceTable 的显示与交互

默认前缀为 `V`，以下使用 playground 的 `Pro` 前缀。查询和写入行为由资源的元数据和能力控制，宿主仍负责在服务端执行权限检查。

```vue
<ProResourceTable
  :source="source"
  :columns="columns"
  settings-key="users:current-user"
  size="sm"
  pagination-size="xs"
  toolbar-size="sm"
  row-action-size="xs"
  :icon-size="16"
  :expand-icon-size="14"
  :query-columns="2"
  :default-column-width="200"
  expandable
/>
```


## 尺寸与列

| 密度 | 行高 | 行内按钮默认尺寸 |
| --- | --- | --- |
| `compact` | 32px | xs |
| `standard` | 40px | sm |
| `comfortable` | 48px | md |
| `spacious` | 64px | md |

表头统一为 36px。工具栏和分页默认使用 xs，可分别传入 `toolbarSize` 和 `paginationSize`。行内控件可以用 `size`、`rowActionSize`、`iconSize` 和 `expandIconSize` 覆盖。

业务列优先使用 `columns[].size`。拖动表头右缘可调整宽度，双击恢复该列默认宽度，手柄也支持键盘方向键。选择列和展开列宽 48px，操作列固定 40px。列设置可跨区拖拽固定列，也可调整顺序、宽度和可见性。外观与列设置分开，偏好以 `settingsKey` 存在当前浏览器，可包含路由、资源和身份标识。

## 查询与行详情

- 筛选面板和表格可视区同宽，字段条件与高级规则以 AND 合并。点查询后应用，排序即时生效。
- 列菜单可直接查询当前列、调整排序和固定位置。已保存的过滤条件与视图以 `settingsKey` 隔离。
- 分页显示记录总数，支持每页数量、页码直达和从省略号选页。
- `expandable` 通过 `expanded` 插槽渲染详情。详情宽度随可视区调整，父数据行在详情可见时纵向吸顶。
- `tree` 使用 `parentKey` 和 `treeColumn` 构建层级，默认分别为 `parentId`、`name`。通用 `buildRowTree` 也可将平铺记录转换为带 `subRows` 的表格数据。生产场景需要按业务选择完整树或子节点加载策略。

接口、权限和迁移见 [infra 接入](infra.md)。UI 实例可在工作台侧栏的用户、组织、菜单和订单页查看。
