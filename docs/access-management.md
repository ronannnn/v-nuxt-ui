# 权限中心（Playground Mock）

入口：`/examples/manage/policies`，左侧“权限策略”。用户和角色表格的行操作也提供“角色与权限”入口。

## 使用

- **权限策略**：按接口、表、列、行四个页签选择资源，策略可绑定角色或用户。设置动作、允许/拒绝、优先级、启停；更新使用 id/version。
- **用户角色**：为用户选择角色并保存整组角色 ID；可从角色查看成员、进入角色策略，配置精确角色 ID 的分配授权。更改旧/新角色集合都要通过分配权限检查。
- **权限预览**：选择用户与资源，查看接口调用、表动作、列能力、实际可见记录及匹配策略；“切换为该用户体验”会隔离并重新加载资源状态。右上角“··· → Mock → 管理员视角”可回到示例管理账户。

表、列和接口策略按 priority 降序取首条匹配，同优先级 deny 优先。用户直授没有额外的天然优先级；需要显式提高 priority。行策略合并允许范围并排除拒绝范围，与表/列的优先级语义不同。

示例中用户 #1 绑定系统管理员角色；#2 绑定团队负责人，用户数据范围限定为研发中心；#48 绑定只读访客，邮箱不能读取、导出、筛选和排序。所有权限由显式种子策略实现，不根据角色名称跳过授权。

## 实际执行

Mock 服务端在查询、详情、聚合、导出、创建、编辑和删除时重新检查接口、表、列、行权限。列投影不会返回被拒绝字段；筛选/排序被拒绝时返回错误，不静默删除条件；更新检查原行和候选行，批量先检查全部项。权限变更后重新获取能力和元数据；保存视图与列偏好按当前用户 ID 隔离。

权限中心本身受 policies 管理能力保护，预览另外需要 inspect_permissions。角色绑定还检查 users.edit、users.roles.edit 和旧/新集合每个角色的 role.assign。Mock 不提供委托边界编辑功能。

## 与 Go infra 的边界

本次核对的源码为本机 `github.com/ronannnn/infra` checkout `352a2f3`，依据 `docs/frontend/permissions.md`、`modules.md` 及仓库内前端技能。没有修改或联调 Go 后端。

演示管理适配器位于 `/api/access`，提供 context、policies、users/:id/roles、preview。真实应用应映射到当前部署的 /policies、/row-policies、/apis、/tables、/table-columns、/role-permissions，以及用户更新接口；不能把 Mock 路径视为后端默认路由。

策略编辑使用 subjectType/subjectId 和目录资源 ID。行条件使用 RowPolicyCondition 的 fieldKey/operator/valueSource/valueLiteral/valueExpr，而不是 Query.Filter。Mock 将行策略和其他策略放在一个 UI 集合；真实 RowPolicy 写入需单独路由，并移除 UI 的 resourceType/resourceId 字段。真实接入还要读取后端批准的委托边界；Mock 管理权限不能代替该批准。

Mock 的身份切换仅为演示，通过 X-Demo-User/X-Demo-Role；数据与策略保存在进程内，服务重启恢复种子。生产应用继续使用认证会话和服务端身份，不采用这些演示头。

## 验证

- `pnpm test`：包含优先级、角色匹配、精确角色分配、行 allow/deny 和上下文条件测试。
- 启动独立的 Mock 示例服务后，`pnpm test:access`：验证 HTTP 拒绝、列投影、字段写入、行范围、角色绑定、预览和临时策略清理。默认 `http://127.0.0.1:3001/api`，可用 `DEMO_API_BASE` 覆盖。
