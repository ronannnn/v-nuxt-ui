import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import type { ResourceCardField, ResourceCardSettings, ResourceCardView, ResourceTableLayout } from '#v/types'
import { resourceCardBreakpoint, resourceCardColumnCounts, resourceCardDensities, resourceCardGaps, resourceCardLayouts } from '#v/constants/table'

interface Preferences {
  layout?: ResourceTableLayout
  settings?: ResourceCardSettings
}

export function isResourceTableLayout(value: unknown): value is ResourceTableLayout {
  return typeof value === 'string' && Object.hasOwn(resourceCardLayouts, value)
}

export function useResourceCardView(options: {
  settingsKey: () => string
  tree: () => boolean | undefined
  layout: () => ResourceTableLayout | undefined
  cardView: () => ResourceCardView | undefined
  width: MaybeRefOrGetter<number>
  fields: MaybeRefOrGetter<ResourceCardField[]>
}) {
  const preferences = useLocalStorage<Preferences>(() => `v:resource-card-view:${options.settingsKey()}`, {}, { initOnMounted: true, writeDefaults: false })
  const enabled = computed(() => !options.tree() && Boolean(options.layout() || options.cardView()))
  const switchable = computed(() => enabled.value && !options.layout())
  const layout = computed<ResourceTableLayout>(() => {
    if (!enabled.value) return 'table'
    const preferred = preferences.value?.layout
    return options.layout()
      ?? (isResourceTableLayout(preferred) ? preferred : options.cardView()?.defaultLayout)
      ?? 'table'
  })
  const activeLayout = computed<'table' | 'cards' | undefined>((previous) => {
    if (layout.value !== 'auto') return layout.value
    const width = toValue(options.width)
    if (!width) return previous
    return width < resourceCardBreakpoint ? 'cards' : 'table'
  })
  const available = computed(() => new Set(toValue(options.fields).map(field => field.key)))

  const defaults = computed<ResourceCardSettings>(() => {
    const config = options.cardView()
    const fields = available.value
    const titleField = [config?.titleField, 'title', 'displayName', 'name']
      .find((key): key is string => !!key && fields.has(key)) ?? fields.values().next().value ?? ''
    const statusField = config?.statusField !== undefined
      ? config.statusField && fields.has(config.statusField) ? config.statusField : null
      : fields.has('status') && titleField !== 'status' ? 'status' : null
    const properties = [...fields].filter(key => key !== titleField && key !== statusField)
    const columns = config?.columns
    return {
      columns: columns && resourceCardColumnCounts.includes(columns) ? columns : 1,
      gap: resourceCardGaps.find(gap => gap === config?.gap) ?? 12,
      density: resourceCardDensities.find(({ value }) => value === config?.density)?.value ?? 'standard',
      titleField,
      statusField,
      fields: config?.fields ?? properties.slice(0, 3),
      fullWidthFields: config?.fullWidthFields
    }
  })

  function normalize(settings: ResourceCardSettings): ResourceCardSettings {
    const keys = available.value
    const titleField = keys.has(settings.titleField) ? settings.titleField : defaults.value.titleField
    const statusField = settings.statusField && settings.statusField !== titleField && keys.has(settings.statusField)
      ? settings.statusField
      : null
    return {
      columns: resourceCardColumnCounts.includes(settings.columns) ? settings.columns : defaults.value.columns,
      gap: resourceCardGaps.find(gap => gap === settings.gap) ?? defaults.value.gap,
      density: resourceCardDensities.find(({ value }) => value === settings.density)?.value ?? defaults.value.density,
      titleField,
      statusField,
      fields: [...new Set(Array.isArray(settings.fields) ? settings.fields : defaults.value.fields)]
        .filter(key => keys.has(key) && key !== titleField && key !== statusField),
      fullWidthFields: [...new Set(Array.isArray(settings.fullWidthFields) ? settings.fullWidthFields : defaults.value.fullWidthFields)]
        .filter(key => keys.has(key))
    }
  }

  const settings = computed({
    get: () => normalize(preferences.value?.settings ?? defaults.value),
    set: (value) => {
      preferences.value = { ...preferences.value, settings: normalize(value) }
    }
  })

  function setLayout(value: unknown) {
    if (switchable.value && isResourceTableLayout(value)) {
      preferences.value = { ...preferences.value, layout: value }
    }
  }

  function resetSettings() {
    const { layout } = preferences.value ?? {}
    preferences.value = { layout }
  }

  function reset() {
    preferences.value = {}
  }

  return { enabled, switchable, layout, activeLayout, settings, setLayout, resetSettings, reset }
}
