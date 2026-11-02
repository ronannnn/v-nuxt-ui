# 前后端权限接入

后端 go-infra 提供接口、表、列、行四层强制授权。前端只消费当前用户能力，不能从菜单推导数据权限。

## 当前用户能力

`useResourcePermission(resource)` 调用 `GET /api/v1/permissions/{resource}`，返回 permission/loading/error/ready、reload、can(action)、canColumn(key, capability)。用户变更和资源变更立即清空旧结果；旧请求不能覆盖新身份的结果。

接口不传 userId，不返回策略 Trace 或 SQL。登录流程或应用的认证插件通过 `useAuth().setUserInfo(user)` 设置已认证用户；logout 同时清除用户、角色、菜单。不得把 playground 的演示身份用于生产。

## 表格与表单

VTable/VTablePage 通过 API 组的 resource（缺失时用 name，可显式传 resource）获取能力。权限未就绪或失败时不挂载取数视图。允许查看后过滤列、筛选与排序选项，控制新增、编辑、复制、删除和导出。显示设置按用户与能力版本分开，避免身份/授权变化后复用旧筛选条件。

能力是资源级提示，不代表每一行都能编辑；后端仍在执行 SQL 时检查当前行和候选新状态。额外自定义按钮/操作必须按其业务动作控制，并由对应后端用例授权。

`useFormSubmission` 读取 API 组的资源能力，创建只提交可创建字段，更新拒绝尝试改写禁止字段。返回的 resourcePermission 传给 FormSaveModalTemplate 后，表单只渲染当前操作允许的字段。写入结果只包含 id/version，保存回调合并本地草稿与回执；要展示服务器值则重新读取。

独立资源的关联详情不随父表自动授权。关联 ID 可以显示为 `#ID`；标签/详情必须从目标资源的受保护 API 获取。不要根据 ID 自行拼接未授权的详情对象。

## 管理策略

用户和角色的保存弹窗通过 PolicyManager 独立管理 `/policies` 与 `/row-policies`，不是在用户/角色 payload 嵌入旧 tablePermissions。主体必须先保存获得 ID。表、列策略指定资源及动作；行规则使用已注册逻辑字段与 literal/当前身份来源。

资源选择来自 `/tables`、`/table-columns`；这些接口同样需要管理权限。字段定义由后端 schema 注册，界面只维护允许的展示配置。列偏好使用 `/column-metas/merged?tblName=...` 与 `/column-metas/user-overrides`，不能提升查看权限。

PermissionWrapper 和 usePermission 仍可用于菜单/页面提示；缺少注入检查函数时 Wrapper 拒绝，不能替代资源能力或后端 API。导出使用独立 `/export`，不再通过 countlist 绕过 export 动作。
