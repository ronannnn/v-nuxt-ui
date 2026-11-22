// Register each public export from its defining module, once.
export const importEntries = [
  { name: 'useTableAppearance', path: 'composables/table/useTableAppearance' },
  { name: 'useInfraSession', path: 'infra/useInfraSession' },
  { name: 'useLibraryLocale', path: 'composables/useLibraryLocale' },
  { name: 'createInfraClient', path: 'infra/client' },
  { name: 'useResourceQuery', path: 'infra/useResourceQuery' },
  { name: 'createDirtyPatch', path: 'infra/query' },
  {
    name: 'useResourcePermission',
    path: 'composables/useResourcePermission'
  },
  {
    name: 'useRouterPush',
    path: 'composables/useRouterPush'
  },
  {
    name: 'usePermission',
    path: 'composables/usePermission'
  },
  {
    name: 'useDate',
    path: 'composables/useDate'
  },
  {
    name: 'setGlobalSidebarMenus',
    path: 'composables/useSidebarMenu'
  },
  {
    name: 'useSidebarMenus',
    path: 'composables/useSidebarMenu'
  },
  {
    name: 'defaultAppSettings',
    path: 'composables/useApp'
  },
  {
    name: 'useApp',
    path: 'composables/useApp'
  },
  {
    name: 'useAuth',
    path: 'composables/useAuth'
  },
  {
    name: 'useBoolean',
    path: 'composables/useBoolean'
  },
  {
    name: 'useLoading',
    path: 'composables/useBoolean'
  },
  {
    name: 'useFetching',
    path: 'composables/useBoolean'
  },
  {
    name: 'useSubmitting',
    path: 'composables/useBoolean'
  },
  {
    name: 'useDeleting',
    path: 'composables/useBoolean'
  },
  {
    name: 'useUploading',
    path: 'composables/useBoolean'
  },
  {
    name: 'useDownloading',
    path: 'composables/useBoolean'
  },
  {
    name: 'useSearching',
    path: 'composables/useBoolean'
  },
  {
    name: 'useExporting',
    path: 'composables/useBoolean'
  },
  {
    name: 'useCopying',
    path: 'composables/useBoolean'
  },
  {
    name: 'useLoadingFn',
    path: 'composables/useBoolean'
  },
  {
    name: 'useTheme',
    path: 'composables/useTheme'
  },
  {
    name: 'tableWhereQueryItemIconMap',
    path: 'constants/table'
  },
  {
    name: 'MenuType',
    path: 'constants/menu'
  },
  {
    name: 'menuTypeOptions',
    path: 'constants/menu'
  },
  {
    name: 'getCreateAtColumn',
    path: 'constants/columns'
  },
  {
    name: 'getOprColumns',
    path: 'constants/columns'
  },
  {
    name: 'calendarEventTypeOptions',
    path: 'constants/calendar'
  },
  {
    name: 'calendarEventTypeShortNameMap',
    path: 'constants/calendar'
  },
  {
    name: 'LoginType',
    path: 'constants/user'
  },
  {
    name: 'loginTypeOptions',
    path: 'constants/user'
  },
  {
    name: 'booleanOptions',
    path: 'constants/options'
  },
  {
    name: 'Gender',
    path: 'constants/options'
  },
  {
    name: 'genderOptions',
    path: 'constants/options'
  },
  {
    name: 'TIME_ZONE',
    path: 'constants/time'
  },
  {
    name: 'timeUnitOptions',
    path: 'constants/time'
  },
  {
    name: 'weekEnLabels',
    path: 'constants/time'
  },
  {
    name: 'weekCnLabels',
    path: 'constants/time'
  },
  {
    name: 'dateFormat',
    path: 'constants/time'
  },
  {
    name: 'dateTimeFormat',
    path: 'constants/time'
  },
  {
    name: 'focusElement',
    path: 'utils/focus'
  },
  {
    name: 'focusWhenPositionStable',
    path: 'utils/focus'
  },
  {
    name: 'useCnTimeAgo',
    path: 'utils/vueuse'
  },
  {
    name: 'noDupPrimitiveArray',
    path: 'utils/array'
  },
  {
    name: 'cloneJson',
    path: 'utils/string'
  },
  {
    name: 'isEmptyString',
    path: 'utils/string'
  },
  {
    name: 'onlyAllowNumberAndDot',
    path: 'utils/string'
  },
  {
    name: 'filterNumberAndDot',
    path: 'utils/string'
  },
  {
    name: 'uuid',
    path: 'utils/string'
  },
  {
    name: 'stringsJoin',
    path: 'utils/string'
  },
  {
    name: 'compareObjArrays',
    path: 'utils/diff'
  },
  {
    name: 'getObjWithModifiedFields',
    path: 'utils/diff'
  },
  {
    name: 'canAccess',
    path: 'utils/permissions'
  },
  {
    name: 'canAccessColumn',
    path: 'utils/permissions'
  },
  {
    name: 'permissionSettingsKey',
    path: 'utils/permissions'
  },
  {
    name: 'preventQueryTriggerDismiss',
    path: 'utils/tableQuery'
  },
  {
    name: 'getColSpanClass',
    path: 'utils/form'
  },
  {
    name: 'getColSpanClassFromResponsive',
    path: 'utils/form'
  },
  {
    name: 'getColumnKey',
    path: 'utils/columns'
  },
  {
    name: 'normalizeColumnPreferences',
    path: 'utils/columns'
  },
  {
    name: 'genTableExcel',
    path: 'utils/excel'
  },
  {
    name: 'getVisualWidth',
    path: 'utils/excel'
  },
  {
    name: 'isObject',
    path: 'utils/type'
  },
  {
    name: 'showTypeHeader',
    path: 'utils/request'
  },
  {
    name: 'handleRequestResult',
    path: 'utils/request'
  },
  {
    name: 'cronToCn',
    path: 'utils/cron'
  },
  {
    name: 'getEmojiFlag',
    path: 'utils/emoji'
  },
  {
    name: 'pruneQueryTemplate',
    path: 'utils/transport'
  },
  {
    name: 'pruneWritePayload',
    path: 'utils/transport'
  },
  {
    name: 'buildRowTree',
    path: 'utils/tree'
  },
  {
    name: 'treeifyModels',
    path: 'utils/tree'
  },
  {
    name: 'flattenTree',
    path: 'utils/tree'
  },
  {
    name: 'treeifyOptions',
    path: 'utils/tree'
  },
  {
    name: 'useFormValues',
    path: 'composables/form/useForm'
  },
  {
    name: 'useFormSubmission',
    path: 'composables/form/useForm'
  },
  {
    name: 'useConfirmDiff',
    path: 'composables/form/useForm'
  },
  {
    name: 'useTableData',
    path: 'composables/table/useTableData'
  },
  {
    name: 'useTableWhereQuery',
    path: 'composables/table/useTableWhereQuery'
  },
  {
    name: 'useTableColumns',
    path: 'composables/table/useTableColumns'
  },
  {
    name: 'useProTableView',
    path: 'composables/table/useTableView'
  },
  {
    name: 'useColumnMetadata',
    path: 'composables/table/useColumnMetadata'
  },
  {
    name: 'useTable',
    path: 'composables/table/useTable'
  },
  {
    name: 'useTableRowSelection',
    path: 'composables/table/useTableRowSelection'
  },
  {
    name: 'useTableWhereQueryRules',
    path: 'composables/table/useTableWhereQueryRules'
  },
  {
    name: 'useTableQuery',
    path: 'composables/table/useTableQuery'
  },
  {
    name: 'useTableRowActions',
    path: 'composables/table/useTableRowActions'
  },
  {
    name: 'useTablePagination',
    path: 'composables/table/useTablePagination'
  },
  {
    name: 'useTableOpr',
    path: 'composables/table/useTableOpr'
  },
  {
    name: 'useColumnMetaApi',
    path: 'composables/api/useColumnMetaApi'
  },
  {
    name: 'useTableColumnApi',
    path: 'composables/api/useTableColumnApi'
  },
  {
    name: 'useBizModel',
    path: 'composables/api/useModel'
  },
  {
    name: 'usePolicyApi',
    path: 'composables/api/usePolicyApi'
  },
  {
    name: 'useRowPolicyApi',
    path: 'composables/api/usePolicyApi'
  },
  {
    name: 'getResourcePermission',
    path: 'composables/api/usePolicyApi'
  },
  {
    name: 'useApiFetch',
    path: 'composables/api/useApi'
  },
  {
    name: 'usePostFetch',
    path: 'composables/api/useApi'
  },
  {
    name: 'usePutFetch',
    path: 'composables/api/useApi'
  },
  {
    name: 'useGetFetch',
    path: 'composables/api/useApi'
  },
  {
    name: 'useDeleteFetch',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiCreate',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiBatchCreate',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiUpdate',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiBatchUpdate',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiGetById',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiGetByString',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiDeleteById',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiBatchDelete',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiCount',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiList',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiCountAndList',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApiExport',
    path: 'composables/api/useApi'
  },
  {
    name: 'fetchAllPages',
    path: 'composables/api/useApi'
  },
  {
    name: 'useApi',
    path: 'composables/api/useApi'
  },
  {
    name: 'useTableApi',
    path: 'composables/api/useTableApi'
  },
  {
    name: 'useFlowEdgeApi',
    path: 'admin/composables/api/useFlowEdgeApi',
    feature: 'admin'
  },
  {
    name: 'useRoleApi',
    path: 'admin/composables/api/useRoleApi',
    feature: 'admin'
  },
  {
    name: 'useCompanyApi',
    path: 'admin/composables/api/useCompanyApi',
    feature: 'admin'
  },
  {
    name: 'useAuthApi',
    path: 'admin/composables/api/useAuthApi',
    feature: 'admin'
  },
  {
    name: 'useCalendarApi',
    path: 'admin/composables/api/useCalendarApi',
    feature: 'admin'
  },
  {
    name: 'useFlowApi',
    path: 'admin/composables/api/useFlowApi',
    feature: 'admin'
  },
  {
    name: 'useUserApi',
    path: 'admin/composables/api/useUserApi',
    feature: 'admin'
  },
  {
    name: 'useDepartmentApi',
    path: 'admin/composables/api/useDepartmentApi',
    feature: 'admin'
  },
  {
    name: 'useLoginApi',
    path: 'admin/composables/api/useLoginApi',
    feature: 'admin'
  },
  {
    name: 'useJobTitleApi',
    path: 'admin/composables/api/useJobTitleApi',
    feature: 'admin'
  },
  {
    name: 'useIssueRecordApi',
    path: 'admin/composables/api/useIssueRecordApi',
    feature: 'admin'
  },
  {
    name: 'useRowRecordApi',
    path: 'admin/composables/api/useRowRecord',
    feature: 'admin'
  },
  {
    name: 'useMenuApi',
    path: 'admin/composables/api/useMenuApi',
    feature: 'admin'
  },
  {
    name: 'useFlowNodeApi',
    path: 'admin/composables/api/useFlowNodeApi',
    feature: 'admin'
  },
  {
    name: 'resolveSelectLabel',
    path: 'utils/form/display'
  },
  {
    name: 'resolveDisplayValue',
    path: 'utils/form/display'
  },
  {
    name: 'smartDiff',
    path: 'utils/form/display'
  },
  {
    name: 'diffEligibleTypes',
    path: 'utils/form/display'
  },
  {
    name: 'formatValue',
    path: 'utils/form/display'
  },
  {
    name: 'triggerFileDownload',
    path: 'utils/download/tagA'
  },
  {
    name: 'triggerFileDownloadFromUrl',
    path: 'utils/download/tagA'
  },
  {
    name: 'handleSizePreview',
    path: 'flow/composables/useFlowStyles',
    feature: 'flow'
  },
  {
    name: 'useFlowStyles',
    path: 'flow/composables/useFlowStyles',
    feature: 'flow'
  },
  {
    name: 'useFlowNode',
    path: 'flow/composables/useFlowNode',
    feature: 'flow'
  },
  {
    name: 'useFlowResize',
    path: 'flow/composables/useFlowResize',
    feature: 'flow'
  },
  {
    name: 'useFlow',
    path: 'flow/composables/useFlow',
    feature: 'flow'
  },
  {
    name: 'GRID_SIZE',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_MOUSE_POSITION_KEY',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_EDITABLE_KEY',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_HANDLES',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_HANDLE_TIER_THRESHOLDS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_EDGE_STROKE_TYPES',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_EDGE_PATH_TYPES',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_COLORS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_SHADE_MAP',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'resolveFlowColor',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_ARROW_TYPES',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_WIDTH_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_STROKE_TYPE_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_PATH_TYPE_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_ARROW_TYPE_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_BORDER_RADIUS_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_FONT_SIZE_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_HANDLE_SIZE_ITEMS',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_PATH_PREVIEW',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_ARROW_PREVIEW_START',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_ARROW_PREVIEW_END',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_NODE_PROXIMITY_THRESHOLD',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  {
    name: 'FLOW_RESIZE_HANDLES',
    path: 'flow/constants/flow',
    feature: 'flow'
  },
  { name: 'useAsyncOptions', path: 'composables/useAsyncOptions' },
  { name: 'parseDateStrict', path: 'utils/date' },
  { name: 'calendarQuarter', path: 'utils/date' }
] as const
