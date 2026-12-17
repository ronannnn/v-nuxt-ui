---
name: v-nuxt-ui-maintainer
description: 维护 v-nuxt-ui 仓库的组件、composable、示例或依赖时使用。检查公开注册和消费端边界，提取共享能力，并用实际构建与示例验证变更。
---

# 维护 v-nuxt-ui

## 1. 架构与目录边界
- 运行时源码位于 `src/runtime/`：
  - `src/runtime/infra/`：纯协议与本地查询适配层（`contracts.ts`、`client.ts`、`query.ts`、`local.ts`、`useResourceQuery.ts`、`useResourceAggregate.ts`、`useInfraForm.ts`、`useInfraSession.ts`）。
  - `src/runtime/components/`：核心组件库，按职责拆分为领域子目录（不再在根目录散落单文件）：
    - `common/`（`CopyableText`、`Dnd.client`、`FeatureUnavailable`、`GlowBorder`、`PermissionWrapper`、`ScrollArea`、`SensitiveText`、`Spin`、`TruncateTooltip`、`Watermark`）
    - `data/`（`AggregateChart`、`CircleProgress`、`DescriptionList`、`DiffViewer`、`EditableSubtable`、`JsonViewer`、`KpiStrip`、`QuickFilterBar`、`Sparkline`）
    - `feedback/`（`ActivityFeed`、`ApprovalFlow`、`BatchTaskCenter`、`ChangelogVersion`、`DeleteModal`、`DetailDrawer`、`NotificationCenter`、`RowHistoryDrawer`、`TimelineDrawer`、`UnsavedBar`、`VersionConflictDialog`）
    - `files/`（`AttachmentList`、`DocumentPreview`、`ExportModal`、`FileUploader`、`ImportModal`）
    - `input/`（`AsyncSelect`、`AsyncTreeSelect`、`CronInput`、`SearchInput`、`Select`、`TreeSelect`）
    - `overlay/`（`CommandCenter`、`ShortcutHelp`）
    - `workspace/`（`FlowLaneGraph`、`ResourceManager`、`SplitWorkspace`）
    - `table/`（含 `SimpleTable.vue`、`ResourceTable.vue` 等）、`form/`、`date-picker/`、`dashboard/`、`layout/`（含 `Default.vue`、`Login.vue`、`PageToolbar.vue`、`StatusPage.vue`、`Breadcrumb.vue`、`LockScreen.vue`、`Tabs.vue`）、`button/`、`placeholder/`
  - `src/runtime/composables/` & `src/runtime/utils/`：优先复用共享基础设施，禁止回退重复实现：
    - 抽屉时间线底座：`components/feedback/TimelineDrawer.vue` + `composables/useTimelineFeed.ts`
    - 剪贴板与下载/文件辅助：`utils/clipboard.ts`（`writeClipboardText`、`copyTextWithToast`）、`utils/download.ts`（`triggerFileDownload*`、`formatFileSize`、`detectFileKind`）
    - 零依赖差异计算与缓存日期：`utils/lineDiff.ts`（`computeLineDiff`、`diffTextTokens`、`stringifyDiffValue`、`countDiffStats`）、`utils/date.ts`（`formatDateTimeCached`）
  - `src/runtime/constants/`：共享常量（如 `layout.ts` 中的 `PAGE_TOOLBAR_NAV_UI`）。
  - `src/runtime/access/`：可独立开关（`features.access`）且经 `v-nuxt-ui/access` 导出的权限中心套件，含纯引擎（`engine.ts`）、溯源图谱计算（`provenance.ts`）、Adapter 适配层（`adapter.ts`，含 `createInfraAccessAdapter` 与 `createAccessBffAdapter`）、状态管理（`useAccessManagement.ts`）与 `components/`（`AccessCatalog`、`AccessPolicies`、`AccessGrants`、`AccessPermissionPreview`、`AccessProvenanceGraph.client` 及降级组件 `ProvenanceGraphUnavailable`）。
  - `src/runtime/flow/` 与 `src/runtime/code/`：按 `vNuxtUI.features` 隔离的可选模块。
- 组件与自动导入注册表：
  - 新增或迁移公开组件时同步更新 `src/registrations/components.ts` 与 `tests/fixtures/component-names.json`。
  - 新增公开 Composable 或工具函数时同步更新 `src/registrations/imports.ts`（确保每个导出名唯一）。
  - 目录移动时在 `src/module.ts` 的兼容别名表中登记旧路径映射。

## 2. 编码与质量准则
- **SSR 安全**：跨组件共享状态必须使用 Nuxt `useState()`，禁止在模块顶层持有可变响应式单例；浏览器 DOM / `window` 访问必须置于客户端生命周期或 `import.meta.client` 守卫内。
- **双语国际化**：所有组件内面向用户的文案统一通过 `useLibraryLocale().text(zh, en)` 输出中英双语。
- **代码风格**：遵守 `@nuxt/eslint-config` 与 Nuxt UI stylistic 规则（无尾随逗号、1tbs 大括号风格）。

## 3. UI/UX 与交互一致性规范
- **视觉与一致性同步**：设计系统基线以 [DESIGN.md](../../DESIGN.md) 为准；全局 `@nuxt/ui` 主题默认值统一维护在 `src/runtime/constants/appConfig.ts`（`showBreadcrumb` 默认为 `false`），跨页面交互与排版准则详见 [references/ui-ux-guidelines.md](./references/ui-ux-guidelines.md)。
- 每次调整 Playground 外壳、主题基线、权限中心或核心页面范式后，须同步更新 `skills/v-nuxt-ui-consumer/references/app-bootstrap.md`、`page-blueprints.md` 与 `references/ui-ux-guidelines.md`，确保外部消费端按 Skill 即可 1:1 复现效果。

## 4. 验证门禁
每次修改完成后依次运行以下验证（详见 [references/verification-checklist.md](./references/verification-checklist.md)）：
1. `node --experimental-strip-types --test tests/*.test.mjs tests/unit/*.test.mjs`
2. `./node_modules/.bin/eslint .`
3. `./node_modules/.bin/nuxt-module-build build`
4. `./node_modules/.bin/nuxi prepare playground && ./node_modules/.bin/nuxi typecheck playground`
