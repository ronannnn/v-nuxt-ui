# 历史组件协议

当前 infra 对接使用 [新版客户端与 Query 协议](infra.md)。下文是旧 `Table/useApi` 的存量契约，不应用于新的 infra 部署。

- Table 使用 name；TableColumn 使用 columnKey/dbColumn/orderNo，fixed 为 unfixed/left/right。
- Policy/RowPolicy 独立 CRUD；移除 TablePermission、TableColumnPermission、UserTableColumn 和对应 composable/UI。
- ColumnMetaOverride 只提交 columnId/orderNo/width/fixed/visible，用户归属由后端决定；偏好集合全量替换。
- create/update 返回 MutationReceipt；batchCreate/batchUpdate 返回回执数组。更新必须带正 version，只提交修改字段。
- 查询中的 extraData/whereQuerySection 和写入中的 UI/audit 字段在传输前移除，保留 null/0/false。
- pageSize=0 是后端默认页大小，不是全量；listAll/fetchAllPages 逐页取数，默认最多 10000 条，超限报错。导出也使用有界分页。
- API 组包含 resource、listAll 和 export；自定义 API 组实现同一契约。节点/连线编辑跟踪 mutation receipt 的版本，业务失败不作为本地保存成功。
- 库的 useAuth 负责清空身份状态和防止旧请求恢复已退出身份；生产权限由后端重新求值。

本轮是直接替换，不提供旧路由、旧类型或兼容适配层。Go 配套接入与数据库迁移见 go-infra/docs/breaking-changes.md。两个仓库分别提交，尚未发布；应用需要显式升级配套依赖。

变更历史只有 `useRowRecordApi().getHistory`，调用 `/row-records/history`，有界分页取数并显示拒绝/失败；服务端同时校验原记录和原字段权限。列通配策略必须指定 tableId，界面“此表全部已注册字段”不会跨表授予列权限。
