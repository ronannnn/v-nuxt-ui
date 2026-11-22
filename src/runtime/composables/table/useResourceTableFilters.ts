import { computed, ref, shallowRef, type ShallowRef } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import type { FieldMetadata, Filter } from '#v/infra/contracts'
import type { WhereQuery } from '#v/types'
import { expandDateListFilters, filterPanelWidth } from '#v/components/table/query/filter/filterConditions'
import { compactResourceFilters, restoreResourceFilterDraft } from '#v/utils/resourceWhere'

interface SavedFilterGroup<T> {
  name: string
  rules: Filter[]
  search: string
  logic?: 'and' | 'or'
  mode?: 'simple' | 'advanced'
  combined?: boolean
  simpleQuery?: WhereQuery<T>
  format?: 'rules'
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
  filter: ShallowRef<Filter | undefined>
}) {
  const { filter } = options
  const search = ref('')
  const rules = shallowRef<Filter[]>([])
  const ruleLogic = ref<'and' | 'or'>('and')
  const filterWidth = computed(() => filterPanelWidth(rules.value))
  const savedFilterGroups = useLocalStorage<SavedFilterGroup<T>[]>(() => `v:resource-views:${options.settingsKey()}`, [])
  const readyRules = computed(() => compactResourceFilters(rules.value))
  const applied = shallowRef<{ request: Filter, count: number }>()
  const activeFilterCount = computed(() => {
    const request = filter.value
    if (!request) return 0
    const previous = applied.value
    return previous?.request === request ? previous.count : countConditions(request)
  })
  const draftFilterCount = computed(() => readyRules.value.reduce((sum, rule) => sum + countConditions(rule), 0))

  function resetFilterDraft() {
    rules.value = []
    ruleLogic.value = 'and'
    search.value = ''
  }
  function removeSavedFilterGroup(name: string) {
    savedFilterGroups.value = savedFilterGroups.value.filter(group => group.name !== name)
  }
  function saveFilterGroup(name: string) {
    savedFilterGroups.value = [
      ...savedFilterGroups.value.filter(group => group.name !== name),
      { name, rules: readyRules.value, logic: ruleLogic.value, format: 'rules', search: search.value }
    ]
  }
  function loadFilterGroup(view: SavedFilterGroup<T>) {
    const draft = view.format === 'rules'
      ? { rules: view.rules, logic: view.logic ?? 'and' as const }
      : restoreResourceFilterDraft(view)
    rules.value = draft.rules
    ruleLogic.value = draft.logic
    search.value = view.search
  }
  function applyFilterDraft() {
    const conditions: Filter[] = ruleLogic.value === 'or' && readyRules.value.length > 1
      ? [{ or: readyRules.value }]
      : [...readyRules.value]
    const keyword = search.value.trim()
    const fields = options.searchFields()
    if (keyword && fields?.length) {
      conditions.push({ or: fields.map(field => ({ field, op: 'contains', value: keyword })) })
    }
    if (!conditions.length) {
      filter.value = undefined
      applied.value = undefined
      return
    }
    const draft = { and: conditions }
    const metadata = new Map(options.fields()?.map(field => [field.key, field]))
    const request = expandDateListFilters(draft, metadata)
    filter.value = request
    applied.value = { request, count: countConditions(draft) }
  }

  return {
    search, rules, ruleLogic, filterWidth, savedFilterGroups, activeFilterCount, draftFilterCount,
    resetFilterDraft, saveFilterGroup, loadFilterGroup, removeSavedFilterGroup, applyFilterDraft
  }
}
