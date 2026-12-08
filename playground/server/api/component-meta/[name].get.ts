/**
 * Static component meta registry for Pro components.
 * This provides the same shape as nuxt-component-meta's API output,
 * manually defined since we don't use the nuxt-component-meta module.
 *
 * Shape matches vue-component-meta's ComponentMeta interface:
 * { props: PropertyMeta[], slots: SlotMeta[], events: EventMeta[] }
 */

interface PropMeta {
  name: string
  type: string
  required?: boolean
  default?: string
  description?: string
  tags?: Array<{ name: string, text?: string }>
  schema?: any
}

interface SlotMeta {
  name: string
  type?: string
  description?: string
}

interface EventMeta {
  name: string
  type?: string
  description?: string
}

interface ComponentMetaEntry {
  props: PropMeta[]
  slots: SlotMeta[]
  events: EventMeta[]
}

const componentMeta: Record<string, ComponentMetaEntry> = {
  ProSpin: {
    props: [
      { name: 'loading', type: 'boolean | undefined', required: true, description: 'Whether to show the loading overlay' }
    ],
    slots: [
      { name: 'default', type: '{}', description: 'Content wrapped by the spin overlay' }
    ],
    events: []
  },

  ProWatermark: {
    props: [
      { name: 'text', type: `string | string[]`, default: `'Watermark'`, description: 'Watermark text content' },
      { name: 'fontSize', type: 'number', default: '13', description: 'Font size in pixels' },
      { name: 'fontWeight', type: 'string | number', default: '300', description: 'Font weight' },
      { name: 'fontFamily', type: 'string | undefined', required: false, description: 'Font family' },
      { name: 'fontColor', type: 'string', default: `'text-neutral-200 dark:text-neutral-700'`, description: 'Font color class or value' },
      { name: 'lineHeight', type: 'number', default: '16', description: 'Line height in pixels' },
      { name: 'rotate', type: 'number', default: '-16', description: 'Rotation angle in degrees' },
      { name: 'gap', type: 'number', default: '128', description: 'Gap between watermarks in pixels' },
      { name: 'opacity', type: 'number', default: '0.6', description: 'Watermark opacity (0-1)' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Disable the watermark' },
      { name: 'debug', type: 'boolean', default: 'false', description: 'Enable debug mode' },
      { name: 'textAlign', type: `'left' | 'center' | 'right'`, default: `'center'`, description: 'Text alignment' },
      { name: 'xOffset', type: 'number', default: '0', description: 'Horizontal offset' },
      { name: 'yOffset', type: 'number', default: '0', description: 'Vertical offset' },
      { name: 'zIndex', type: 'number | undefined', required: false, description: 'CSS z-index' }
    ],
    slots: [
      { name: 'default', type: '{}', description: 'Content rendered underneath the watermark' }
    ],
    events: []
  },

  ProCircleProgress: {
    props: [
      { name: 'text', type: 'string | undefined', required: false, description: 'Center text' },
      { name: 'textColor', type: `'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'`, default: `'neutral'`, description: 'Text color' },
      { name: 'textClass', type: 'string | undefined', required: false, description: 'Additional CSS class for text' },
      { name: 'strokeWidth', type: 'number', default: '2', description: 'Width of the progress arc stroke' },
      { name: 'arcs', type: `{ percent?: number; color?: string }[]`, required: false, description: 'Array of arc segments with percent and color' }
    ],
    slots: [],
    events: []
  },

  ProBadgeCodeModal: {
    props: [
      { name: 'data', type: `string | Record<string, any> | null`, required: false, description: 'Data to display (objects are auto-serialized to JSON)' },
      { name: 'lang', type: `'json' | 'sql' | 'text'`, default: `'text'`, description: 'Syntax highlighting language' },
      { name: 'title', type: 'string', default: `'查看'`, description: 'Modal title' }
    ],
    slots: [],
    events: []
  },

  ProBadgeCodeTooltip: {
    props: [
      { name: 'data', type: `string | Record<string, any> | null`, required: false, description: 'Data to display' },
      { name: 'lang', type: `'json' | 'sql' | 'text'`, default: `'text'`, description: 'Syntax highlighting language' }
    ],
    slots: [],
    events: []
  },

  ProButtonDropdown: {
    props: [
      { name: 'groups', type: 'CommandPaletteGroup[]', required: true, description: 'Dropdown item groups' },
      { name: 'multiple', type: 'boolean', default: 'false', description: 'Enable multi-select' },
      { name: 'enableFooterToolbar', type: 'boolean', default: 'false', description: 'Show footer toolbar (select all/invert/clear)' },
      { name: 'onOpen', type: '() => Promise<void>', required: false, description: 'Async callback when popover opens' },
      { name: 'onSearch', type: '(term: string) => Promise<void>', required: false, description: 'Search handler callback' }
    ],
    slots: [
      { name: 'default', type: '{}', description: 'Trigger button content' }
    ],
    events: []
  },

  ProButtonConfirm: {
    props: [
      { name: 'button', type: 'ButtonProps', required: false, description: 'Nuxt UI button props before confirmation' },
      { name: 'confirmButton', type: 'ButtonProps', required: false, description: 'Nuxt UI button props in confirmation state' },
      { name: 'resetOnMouseleave', type: 'boolean', default: 'true', description: 'Reset confirmation state when the pointer leaves' }
    ],
    slots: [],
    events: [
      { name: 'confirm', type: '[]', description: 'Emitted on the second click' }
    ]
  },

  ProButtonTheme: {
    props: [
      { name: 'label', type: 'string', required: true, description: 'Button label' },
      { name: 'icon', type: 'string', required: false, description: 'Icon name' },
      { name: 'chip', type: 'string', required: false, description: 'Color name for the indicator dot' },
      { name: 'locale', type: 'string', required: false, description: 'Locale code for flag emoji rendering' },
      { name: 'selected', type: 'boolean', default: 'false', description: 'Selected state highlight' }
    ],
    slots: [],
    events: []
  },

  ProDeleteModal: {
    props: [
      { name: 'ids', type: 'number[]', required: false, description: 'IDs of items to delete' },
      { name: 'models', type: 'any[]', required: false, description: 'Model objects to display in the delete confirmation list' },
      { name: 'displayFn', type: '(model: any) => string | undefined', required: false, description: 'Function to render each model as a display string, falls back to model.id when returns undefined' },
      { name: 'onDelete', type: '(ids: number[]) => Promise<T>', required: false, description: 'Delete handler function' }
    ],
    slots: [],
    events: [
      { name: 'close', type: '[ok: boolean]', description: 'Emitted when the modal is closed' }
    ]
  },

  ProScrollArea: {
    props: [
      { name: 'enableTopTransparent', type: 'boolean | undefined', required: false, description: 'Enable top edge fade effect' },
      { name: 'enableBottomTransparent', type: 'boolean | undefined', required: false, description: 'Enable bottom edge fade effect' },
      { name: 'enableLeftTransparent', type: 'boolean | undefined', required: false, description: 'Enable left edge fade effect' },
      { name: 'enableRightTransparent', type: 'boolean | undefined', required: false, description: 'Enable right edge fade effect' },
      { name: 'enableHorizontalTooltip', type: 'boolean | undefined', required: false, description: 'Enable horizontal scroll tooltip' },
      { name: 'onScrollEvent', type: '(ele: HTMLElement) => void', required: false, description: 'Callback when scrolling occurs' }
    ],
    slots: [
      { name: 'default', type: '{}', description: 'Scrollable content' }
    ],
    events: []
  },

  ProDnd: {
    props: [
      { name: 'modelValue', type: 'T[]', default: '() => []', description: 'Array of items to sort' },
      { name: 'handle', type: 'string | undefined', required: false, description: 'CSS selector for drag handle' },
      { name: 'group', type: 'object | string', required: false, description: 'Sortable group configuration' },
      { name: 'sort', type: 'boolean', default: 'true', description: 'Whether sorting is enabled' },
      { name: 'chosenClass', type: 'string | undefined', required: false, description: 'CSS class for chosen item' },
      { name: 'dragClass', type: 'string | undefined', required: false, description: 'CSS class for dragged item' },
      { name: 'ghostClass', type: 'string | undefined', required: false, description: 'CSS class for ghost element' },
      { name: 'forceFallback', type: 'boolean', default: 'true', description: 'Force fallback drag implementation' },
      { name: 'clone', type: '(model: T) => T', required: false, description: 'Clone function for drag copies' },
      { name: 'onAdd', type: '(event: SortableEvent) => void', required: false, description: 'Callback when item is added' },
      { name: 'onEnd', type: '(event: SortableEvent) => void', required: false, description: 'Callback when drag ends' }
    ],
    slots: [
      { name: 'default', type: '{}', description: 'Draggable items' }
    ],
    events: []
  },

  ProPermissionWrapper: {
    props: [
      { name: 'permission', type: 'string | string[]', required: true, description: 'Required permission(s)' },
      { name: 'mode', type: `'hide' | 'disable'`, default: `'disable'`, description: 'How to handle missing permissions' },
      { name: 'fallback', type: 'boolean', default: 'false', description: 'Show fallback slot content when hidden' }
    ],
    slots: [
      { name: 'default', type: '{}', description: 'Content to wrap with permission check' },
      { name: 'fallback', type: '{}', description: 'Content shown when permission denied' }
    ],
    events: []
  },

  ProSimpleTable: {
    props: [
      { name: 'data', type: 'T[]', required: true, description: 'Table data rows' },
      { name: 'bizColumns', type: 'VColumn<T>[]', required: true, description: 'Column definitions' },
      { name: 'singleRow', type: 'boolean', default: 'true', description: 'Single row mode' },
      { name: 'singleColumn', type: 'boolean', default: 'false', description: 'Single column mode' },
      { name: 'hideLastRowBorder', type: 'boolean | undefined', required: false, description: 'Hide the last row border' },
      { name: 'extraRowActions', type: 'RowActionProps<T>[]', required: false, description: 'Extra row action buttons' },
      { name: 'disableRowActions', type: 'boolean', required: false, description: 'Disable all row actions' }
    ],
    slots: [],
    events: []
  },

  ProDatePicker: {
    props: [
      { name: 'modelValue', type: 'DateValue | DateValue[] | DateRange | null | undefined', required: false, description: 'Selected date value' },
      { name: 'size', type: `'xs' | 'sm' | 'md' | 'lg' | 'xl'`, required: false, description: 'Button size' },
      { name: 'loading', type: 'boolean', required: false, description: 'Loading state' },
      { name: 'disabled', type: 'boolean', required: false, description: 'Disabled state' },
      { name: 'range', type: 'boolean | undefined', required: false, description: 'Enable date range selection' },
      { name: 'placeholder', type: 'string | undefined', required: false, description: 'Placeholder text' },
      { name: 'timeUnit', type: `'year' | 'quarter' | 'month' | 'week' | 'day' | 'time'`, required: false, description: 'Time precision unit' },
      { name: 'leadingIcon', type: 'string', required: false, description: 'Leading icon' },
      { name: 'shortcuts', type: '{ label: string, dateFn: () => any }[]', required: false, description: 'Date shortcut presets' },
      { name: 'peerButtons', type: 'ButtonProps[]', required: false, description: 'Additional peer buttons' }
    ],
    slots: [],
    events: []
  },

  ProDatePickerInput: {
    props: [
      { name: 'value', type: 'string | undefined', required: true, description: 'Date string value (YYYY-MM-DD)' },
      { name: 'size', type: `'xs' | 'sm' | 'md' | 'lg' | 'xl'`, required: false, description: 'Input size' },
      { name: 'placeholder', type: 'string | undefined', required: false, description: 'Placeholder text' },
      { name: 'disabled', type: 'boolean', required: false, description: 'Disabled state' }
    ],
    slots: [],
    events: [
      { name: 'update:value', type: '[value: string | undefined]', description: 'Emitted when the date string changes' },
      { name: 'focus', type: '[e: FocusEvent]', description: 'Emitted on input focus' },
      { name: 'blur', type: '[e: FocusEvent]', description: 'Emitted on input blur' }
    ]
  },

  ProForm: {
    props: [
      { name: 'fields', type: 'VFormFieldProps[]', required: true, description: 'Form field configurations' },
      { name: 'modelValue', type: 'Partial<T>', required: true, description: 'Form data model' },
      { name: 'formProps', type: 'FormProps<any>', required: false, description: 'Props forwarded to UForm' },
      { name: 'onUpdateModelValue', type: '(val: Partial<T>) => void', required: false, description: 'Model change callback' }
    ],
    slots: [],
    events: [
      { name: 'submit', type: '[event: FormSubmitEvent<T>]', description: 'Form submitted' },
      { name: 'error', type: '[event: FormErrorEvent]', description: 'Validation failed' }
    ]
  },

  ProResourceTable: {
    props: [
      { name: 'source', type: 'QuerySource<T>', required: true, description: 'Infra QuerySource adapter' },
      { name: 'columns', type: 'TableColumn<T>[]', required: true, description: 'Table column definitions' },
      { name: 'settingsKey', type: 'string', required: true, description: 'Persistence key for column and filter settings' },
      { name: 'rowKey', type: 'string', default: `'id'`, description: 'Unique row identifier key' },
      { name: 'searchFields', type: 'string[]', required: false, description: 'Fields targeted by quick search' },
      { name: 'showQuickSearch', type: 'boolean', default: 'false', description: 'Show quick search input in toolbar' },
      { name: 'paginationMode', type: `'offset' | 'cursor'`, default: `'offset'`, description: 'Pagination strategy' },
      { name: 'fill', type: 'boolean', default: 'false', description: 'Expand table to fill available flex height' },
      { name: 'expandable', type: 'boolean', default: 'false', description: 'Enable expandable detail rows' },
      { name: 'tree', type: 'boolean', default: 'false', description: 'Enable hierarchical tree rows' }
    ],
    slots: [
      { name: 'toolbar-start', type: '{}', description: 'Leading toolbar slot' },
      { name: 'toolbar-end', type: '{ actions, actionGroups, size }', description: 'Trailing toolbar slot' },
      { name: 'expanded', type: '{ row }', description: 'Expanded row content' }
    ],
    events: [
      { name: 'create', type: '[]', description: 'Create action triggered' },
      { name: 'edit', type: '[row: T]', description: 'Edit action triggered' },
      { name: 'detail', type: '[row: T]', description: 'Detail action triggered' },
      { name: 'loaded', type: '[permission: ResourcePermission]', description: 'Emitted when permissions load' }
    ]
  },

  ProResourceManager: {
    props: [
      { name: 'source', type: 'QuerySource<T> & CrudActions<T>', required: true, description: 'Infra resource client' },
      { name: 'title', type: 'string', required: true, description: 'Resource title' },
      { name: 'settingsKey', type: 'string', required: true, description: 'Persistence key' },
      { name: 'columns', type: 'TableColumn<T>[]', required: true, description: 'Column definitions' },
      { name: 'formFields', type: 'VFormFieldProps[]', required: false, description: 'Create/edit form fields' },
      { name: 'detailItems', type: 'DescriptionItem<T>[]', required: false, description: 'Detail drawer fields' },
      { name: 'importColumns', type: 'ImportColumnDef[]', required: false, description: 'CSV batch import columns' }
    ],
    slots: [
      { name: 'toolbar-start', type: '{}', description: 'Leading toolbar slot' },
      { name: 'expanded', type: '{ row }', description: 'Expanded row content' }
    ],
    events: []
  },

  ProDescriptionList: {
    props: [
      { name: 'data', type: 'T | null | undefined', required: false, description: 'Record object to display' },
      { name: 'items', type: 'DescriptionItem<T>[]', required: true, description: 'Field definitions' },
      { name: 'columns', type: '1 | 2', default: '1', description: 'Grid columns' },
      { name: 'loading', type: 'boolean', default: 'false', description: 'Show skeleton loading state' }
    ],
    slots: [],
    events: []
  },

  ProDetailDrawer: {
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Drawer visibility state' },
      { name: 'title', type: 'string', required: false, description: 'Drawer title' },
      { name: 'data', type: 'T | null | undefined', required: false, description: 'Record data' },
      { name: 'items', type: 'DescriptionItem<T>[]', required: true, description: 'Field definitions' },
      { name: 'loading', type: 'boolean', default: 'false', description: 'Loading state' },
      { name: 'error', type: 'string', required: false, description: 'Error message' }
    ],
    slots: [],
    events: []
  },

  ProRowHistoryDrawer: {
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Drawer visibility state' },
      { name: 'entries', type: 'RowHistoryEntry[]', required: true, description: 'Audit history entries' },
      { name: 'pageSize', type: 'number', default: '5', description: 'Batch size for load more slicing' },
      { name: 'hasMore', type: 'boolean', default: 'false', description: 'Whether more history entries exist on server' },
      { name: 'loadingMore', type: 'boolean', default: 'false', description: 'Loading more state' },
      { name: 'total', type: 'number', required: false, description: 'Total matching history count' },
      { name: 'serverSide', type: 'boolean', default: 'false', description: 'Delegate filtering and loading to backend query' },
      { name: 'loading', type: 'boolean', default: 'false', description: 'Loading state' },
      { name: 'error', type: 'string', required: false, description: 'Error message' },
      { name: 'fieldLabels', type: 'Record<string, string>', required: false, description: 'Field label map' }
    ],
    slots: [],
    events: [
      { name: 'loadMore', type: '[]', description: 'Fired when user clicks Load more' },
      { name: 'queryChange', type: '[RowHistoryQueryPayload]', description: 'Fired when operation or search changes' },
      { name: 'refresh', type: '[]', description: 'Fired when user clicks refresh' }
    ]
  },

  ProVersionConflictDialog: {
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Modal visibility state' },
      { name: 'localDraft', type: 'Record<string, any>', required: true, description: 'Local edited draft' },
      { name: 'remoteRow', type: 'Record<string, any>', required: true, description: 'Latest remote record' },
      { name: 'fieldLabels', type: 'Record<string, string>', required: false, description: 'Field label map' }
    ],
    slots: [],
    events: [
      { name: 'useRemote', type: '[]', description: 'Discard local changes and use remote version' },
      { name: 'overwriteRemote', type: '[]', description: 'Rebase onto remote version and resubmit' }
    ]
  },

  ProAggregateChart: {
    props: [
      { name: 'source', type: 'AggregateSource<T>', required: true, description: 'Infra resource client supporting aggregate()' },
      { name: 'title', type: 'string', required: true, description: 'Panel title' },
      { name: 'index', type: 'string', required: true, description: 'X-axis field name' },
      { name: 'metrics', type: 'Metric[]', required: true, description: 'Aggregate metrics' },
      { name: 'categories', type: '{ key: string, label: string, color?: string }[]', required: true, description: 'Series definitions' },
      { name: 'defaultType', type: `'bar' | 'area' | 'line'`, default: `'bar'`, description: 'Default chart type' },
      { name: 'height', type: 'number', default: '300', description: 'Chart height in pixels' }
    ],
    slots: [
      { name: 'actions', type: '{}', description: 'Header action controls' },
      { name: 'footer', type: '{}', description: 'Panel footer' }
    ],
    events: []
  },

  ProStepForm: {
    props: [
      { name: 'modelValue', type: 'T', required: true, description: 'Form data model' },
      { name: 'steps', type: 'StepFormItem[]', required: true, description: 'Wizard step definitions' },
      { name: 'submitting', type: 'boolean', default: 'false', description: 'Submission loading state' }
    ],
    slots: [],
    events: [
      { name: 'submit', type: '[model: T]', description: 'Emitted after final step validation succeeds' }
    ]
  },

  ProImportModal: {
    props: [
      { name: 'open', type: 'boolean', required: true, description: 'Modal visibility state' },
      { name: 'columns', type: 'ImportColumnDef[]', required: true, description: 'Target import columns' },
      { name: 'onImport', type: '(rows: T[]) => Promise<void>', required: true, description: 'Import submission handler' }
    ],
    slots: [],
    events: []
  },

  ProCronInput: {
    props: [
      { name: 'modelValue', type: 'string', default: `'0 0 * * *'`, description: '5-field cron expression' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Disabled state' },
      { name: 'presets', type: '{ label: string, value: string }[]', required: false, description: 'Preset cron options' }
    ],
    slots: [],
    events: []
  },

  ProJsonViewer: {
    props: [
      { name: 'value', type: 'unknown', required: false, description: 'Single JSON value to display' },
      { name: 'oldValue', type: 'unknown', required: false, description: 'Original JSON value for diff mode' },
      { name: 'newValue', type: 'unknown', required: false, description: 'Updated JSON value for diff mode' },
      { name: 'title', type: 'string', required: false, description: 'Header title' },
      { name: 'maxHeight', type: 'string', default: `'320px'`, description: 'Max container height' }
    ],
    slots: [],
    events: []
  },

  ProEditableCell: {
    props: [
      { name: 'modelValue', type: 'string | number | boolean', required: true, description: 'Cell value' },
      { name: 'save', type: '(value: any) => Promise<void>', required: true, description: 'Async save callback' },
      { name: 'type', type: `'text' | 'number' | 'select' | 'boolean'`, default: `'text'`, description: 'Editor type' },
      { name: 'options', type: '{ label: string, value: string | number }[]', required: false, description: 'Options for select type' },
      { name: 'disabled', type: 'boolean', default: 'false', description: 'Disable inline editing' }
    ],
    slots: [],
    events: []
  }
}

export default defineEventHandler((event) => {
  const name = getRouterParam(event, 'name')
  if (!name) {
    throw createError({ statusCode: 400, message: 'Component name is required' })
  }

  // Strip .json extension if present
  const componentName = name.replace(/\.json$/, '')

  const meta = componentMeta[componentName]
  if (!meta) {
    // Return empty meta rather than 404 to avoid breaking the UI
    return { meta: { props: [], slots: [], events: [] } }
  }

  return { meta }
})
