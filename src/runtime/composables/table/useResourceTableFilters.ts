import { computed, ref, shallowRef, type ShallowRef } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import type { FieldMetadata, Filter } from '#v/infra/contracts'
import { expandDateListFilters, filterPanelWidth, type FilterChoice } from '#v/components/table/query/filter/filterConditions'
import { compactResourceFilters, removeMatchingDraftRule, restoreResourceFilterDraft, type LegacyWhereQuery } from '#v/utils/resourceWhere'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import {
  collectFilterFields,
  formatFilterChipValue,
  serializeFilterSnapshot,
  type ActiveFilterChip
} from '#v/utils/tableFilterMeta'

export type QuickFilterRule = { field: string, op: 'eq', value: FilterChoice['value'] }

export interface ResourceFilterSnapshot {
  rules: Filter[]
  logic: 'and' | 'or'
  search: string
  quickRules: QuickFilterRule[]
}

export interface SavedFilterGroup<T> {
  name: string
  rules: Filter[]
  search: string
  quickRules?: QuickFilterRule[]
  logic?: 'and' | 'or'
  mode?: 'simple' | 'advanced'
  combined?: boolean
  simpleQuery?: LegacyWhereQuery<T>
  format?: 'rules'
}

const operatorChipLabels: Record<string, [string, string]> = {
  eq: ['=', '='],
  ne: ['≠', '≠'],
  contains: ['包含', 'contains'],
  not_contains: ['不包含', 'not contains'],
  starts_with: ['开头是', 'starts with'],
  ends_with: ['结尾是', 'ends with'],
  gt: ['>', '>'],
  gte: ['≥', '≥'],
  lt: ['<', '<'],
  lte: ['≤', '≤'],
  between: ['介于', 'between'],
  in: ['属于', 'in'],
  not_in: ['不属于', 'not in'],
  contains_any: ['包含任一', 'contains any'],
  contains_all: ['包含全部', 'contains all'],
  is_null: ['为空', 'is null'],
  is_not_null: ['不为空', 'is not null'],
  is_empty: ['空文本', 'is empty'],
  is_not_empty: ['非空文本', 'is not empty']
}

function countConditions(filter: Filter): number {
  if ('and' in filter) return filter.and.reduce((sum, rule) => sum + countConditions(rule), 0)
  if ('or' in filter) return filter.or.reduce((sum, rule) => sum + countConditions(rule), 0)
  if ('not' in filter) return countConditions(filter.not)
  return 1
}

export function useResourceTableFilters<T>(options: {
  settingsKey: () => string
  fields: () => FieldMetadata[] | undefined
  searchFields: () => string[] | undefined
  fieldLabels?: () => Record<string, string> | undefined
  fieldChoices?: () => Record<string, FilterChoice[]> | undefined
  searchLabel?: () => string
  filter: ShallowRef<Filter | undefined>
}) {
  const { filter } = options
  const { text } = useLibraryLocale()
  const search = ref('')
  const rules = shallowRef<Filter[]>([])
  const ruleLogic = ref<'and' | 'or'>('and')
  const filterWidth = computed(() => filterPanelWidth(rules.value))
  const savedFilterGroups = useLocalStorage<SavedFilterGroup<T>[]>(() => `v:resource-views:${options.settingsKey()}`, [])
  const readyRules = computed(() => compactResourceFilters(rules.value))
  const quickRules = shallowRef<QuickFilterRule[]>([])
  const applied = shallowRef<{ request: Filter | undefined, snapshot: ResourceFilterSnapshot, count: number }>({
    request: undefined, snapshot: { rules: [], logic: 'and', search: '', quickRules: [] }, count: 0
  })
  const appliedSnapshot = computed<ResourceFilterSnapshot>(() => {
    if (applied.value.request === filter.value) return applied.value.snapshot
    const request = filter.value
    const rules = !request ? [] : 'and' in request ? request.and : 'or' in request ? request.or : [request]
    return { rules, logic: request && 'or' in request ? 'or' : 'and', search: '', quickRules: [] }
  })
  const draftSnapshot = computed<ResourceFilterSnapshot>(() => ({
    rules: readyRules.value, logic: ruleLogic.value, search: search.value, quickRules: quickRules.value
  }))
  const preferredSavedName = ref<string | undefined>(undefined)

  function filterContentKey({ rules, logic, search, quickRules }: ResourceFilterSnapshot) {
    return serializeFilterSnapshot(rules, rules.length > 1 ? logic : 'and', search, quickRules)
  }
  function savedGroupSnapshot(group: SavedFilterGroup<T>): ResourceFilterSnapshot {
    const draft = group.format === 'rules'
      ? { rules: group.rules, logic: group.logic ?? 'and' as const }
      : restoreResourceFilterDraft(group)
    return { rules: compactResourceFilters(draft.rules), logic: draft.logic, search: group.search, quickRules: group.quickRules ?? [] }
  }

  const activeFilterCount = computed(() => {
    const request = filter.value
    if (!request) return 0
    const previous = applied.value
    return previous?.request === request ? previous.count : countConditions(request)
  })
  const draftFilterCount = computed(() => readyRules.value.reduce((sum, rule) => sum + countConditions(rule), 0))
  const draftContentKey = computed(() => filterContentKey(draftSnapshot.value))
  const matchingSavedGroup = computed(() => {
    if (!draftFilterCount.value && !search.value.trim() && !quickRules.value.length) return undefined
    const key = draftContentKey.value
    if (preferredSavedName.value) {
      const preferred = savedFilterGroups.value.find(group => group.name === preferredSavedName.value)
      if (preferred && filterContentKey(savedGroupSnapshot(preferred)) === key) return preferred
    }
    return savedFilterGroups.value.find(group => filterContentKey(savedGroupSnapshot(group)) === key)
  })
  const activeSavedName = computed(() => matchingSavedGroup.value?.name)
  const isDraftDirty = computed(() => draftContentKey.value !== filterContentKey(appliedSnapshot.value))
  const activeFilterFields = computed(() => collectFilterFields(filter.value))
  const activeRuleLogic = computed(() => appliedSnapshot.value.logic)

  const activeFilterChips = computed<ActiveFilterChip[]>(() => {
    const snapshot = appliedSnapshot.value
    const labels = options.fieldLabels?.() ?? {}
    const choicesMap = options.fieldChoices?.()
    function ruleChip(rule: Filter, index: number): ActiveFilterChip {
      if ('field' in rule) {
        const opPair = operatorChipLabels[rule.op]
        const choices = choicesMap?.[rule.field]
        const valueLabels = choices?.length
          ? new Map(choices.map(choice => [JSON.stringify(choice.value), choice.label]))
          : undefined
        return {
          id: `rule-${index}-${rule.field}`,
          kind: 'rule',
          field: rule.field,
          op: rule.op,
          opLabel: opPair ? text(...opPair) : rule.op,
          label: labels[rule.field] ?? rule.field,
          valueText: formatFilterChipValue(rule.op, 'value' in rule ? rule.value : undefined, {
            yes: text('是', 'Yes'),
            no: text('否', 'No')
          }, valueLabels),
          ruleIndex: index
        }
      }
      const count = countConditions(rule)
      return {
        id: `group-${index}`,
        kind: 'group',
        label: 'or' in rule ? text('或条件组', 'OR group') : 'and' in rule ? text('且条件组', 'AND group') : text('条件组', 'Condition group'),
        valueText: text(`${count} 项`, `${count} rules`),
        ruleIndex: index
      }
    }

    const chips = snapshot.rules.map(ruleChip)
    if (snapshot.search) {
      chips.push({
        id: 'search',
        kind: 'search',
        label: options.searchLabel?.() ?? text('关键词', 'Keyword'),
        valueText: snapshot.search
      })
    }
    chips.push(...snapshot.quickRules.map((rule, index): ActiveFilterChip => ({
      ...ruleChip(rule, index),
      id: `quick-${rule.field}`,
      kind: 'quick',
      ruleIndex: undefined
    })))
    return chips
  })

  function resetFilterDraft() {
    rules.value = []
    ruleLogic.value = 'and'
    search.value = ''
    quickRules.value = []
    preferredSavedName.value = undefined
  }
  function removeSavedFilterGroup(name: string): SavedFilterGroup<T> | undefined {
    const removed = savedFilterGroups.value.find(group => group.name === name)
    savedFilterGroups.value = savedFilterGroups.value.filter(group => group.name !== name)
    if (preferredSavedName.value === name) preferredSavedName.value = undefined
    return removed
  }
  function restoreSavedFilterGroup(group: SavedFilterGroup<T>) {
    savedFilterGroups.value = [
      ...savedFilterGroups.value.filter(item => item.name !== group.name),
      group
    ]
  }
  function saveFilterGroup(name: string): boolean {
    const trimmed = name.trim()
    if (!trimmed) return false
    const key = draftContentKey.value
    const duplicate = savedFilterGroups.value.find(group => filterContentKey(savedGroupSnapshot(group)) === key)
    if (duplicate) return false
    savedFilterGroups.value = [
      ...savedFilterGroups.value.filter(group => group.name !== trimmed),
      { name: trimmed, ...draftSnapshot.value, format: 'rules' }
    ]
    preferredSavedName.value = trimmed
    return true
  }
  function setDraft(snapshot: ResourceFilterSnapshot) {
    rules.value = snapshot.rules
    ruleLogic.value = snapshot.logic
    search.value = snapshot.search
    quickRules.value = snapshot.quickRules
    preferredSavedName.value = undefined
  }
  function loadFilterGroup(view: SavedFilterGroup<T>) {
    setDraft(savedGroupSnapshot(view))
    preferredSavedName.value = view.name
  }
  function filterRequest(snapshot: ResourceFilterSnapshot) {
    const fields = options.searchFields()
    const keyword = fields?.length ? snapshot.search.trim() : ''
    const conditions = snapshot.logic === 'or' && snapshot.rules.length > 1
      ? [{ or: snapshot.rules }, ...snapshot.quickRules]
      : [...snapshot.rules, ...snapshot.quickRules]
    if (keyword && fields) {
      conditions.push({ or: fields.map(field => ({ field, op: 'contains', value: keyword })) })
    }
    const filter = conditions.length
      ? expandDateListFilters({ and: conditions }, new Map(options.fields()?.map(field => [field.key, field])))
      : undefined
    const count = snapshot.rules.reduce((sum, rule) => sum + countConditions(rule), 0)
      + snapshot.quickRules.length + Number(Boolean(keyword))
    return { request: filter, snapshot: { ...snapshot, search: keyword }, count }
  }
  function applySnapshot(snapshot: ResourceFilterSnapshot) {
    const next = filterRequest(snapshot)
    filter.value = next.request
    applied.value = next
  }
  function applyFilterDraft() {
    applySnapshot(draftSnapshot.value)
  }
  function restoreAppliedFilters(snapshot: ResourceFilterSnapshot) {
    applySnapshot(snapshot)
    setDraft(applied.value.snapshot)
  }
  function setQuickSearch(value: string) {
    const keyword = value.trim()
    if (keyword === appliedSnapshot.value.search) return false
    search.value = keyword
    applySnapshot({ ...appliedSnapshot.value, search: keyword })
    return true
  }
  function setQuickFilter(field: string, value?: QuickFilterRule['value']) {
    function update(rules: QuickFilterRule[]): QuickFilterRule[] {
      const remaining = rules.filter(rule => rule.field !== field)
      return value === undefined ? remaining : [...remaining, { field, op: 'eq', value }]
    }
    const current = appliedSnapshot.value
    if (current.quickRules.find(rule => rule.field === field)?.value === value) return false
    quickRules.value = update(quickRules.value)
    applySnapshot({ ...current, quickRules: update(current.quickRules) })
    return true
  }
  function removeActiveFilterChip(chip: ActiveFilterChip) {
    if (chip.kind === 'search') return setQuickSearch('')
    if (chip.kind === 'quick' && chip.field) return setQuickFilter(chip.field)
    const current = appliedSnapshot.value
    const index = chip.ruleIndex
    if (index === undefined || !current.rules[index]) return false
    rules.value = removeMatchingDraftRule(rules.value, current.rules, index)
    applySnapshot({ ...current, rules: current.rules.toSpliced(index, 1) })
    return true
  }

  return {
    search,
    rules,
    ruleLogic,
    filterWidth,
    savedFilterGroups,
    activeFilterCount,
    draftFilterCount,
    isDraftDirty,
    activeFilterFields,
    activeFilterChips,
    activeRuleLogic,
    appliedSnapshot,
    quickRules,
    filterRequest,
    restoreAppliedFilters,
    setQuickFilter,
    setQuickSearch,
    activeSavedName,
    resetFilterDraft,
    saveFilterGroup,
    loadFilterGroup,
    removeSavedFilterGroup,
    restoreSavedFilterGroup,
    applyFilterDraft,
    removeActiveFilterChip
  }
}
