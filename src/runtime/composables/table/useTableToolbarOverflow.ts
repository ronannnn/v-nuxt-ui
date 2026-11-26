import { shallowRef, useTemplateRef } from 'vue'
import { useResizeObserver } from '@vueuse/core'

const foldOrder = ['refresh', 'sort', 'filter', 'create'] as const
type ToolbarAction = typeof foldOrder[number]

export function useTableToolbarOverflow() {
  const toolbar = useTemplateRef<HTMLElement>('toolbar')
  const start = useTemplateRef<HTMLElement>('toolbarStart')
  const title = useTemplateRef<HTMLElement>('toolbarTitle')
  const end = useTemplateRef<HTMLElement>('toolbarEnd')
  const actions = {
    create: useTemplateRef<HTMLElement>('toolbarCreate'),
    refresh: useTemplateRef<HTMLElement>('toolbarRefresh'),
    filter: useTemplateRef<HTMLElement>('toolbarFilter'),
    sort: useTemplateRef<HTMLElement>('toolbarSort')
  }
  const overflowed = shallowRef(new Set<ToolbarAction>())
  const width = (element: HTMLElement | null) => element?.getBoundingClientRect().width ?? 0

  function update() {
    const bar = toolbar.value
    if (!bar?.clientWidth) return
    const style = getComputedStyle(bar)
    const gap = Number.parseFloat(style.columnGap) || 0
    const available = bar.clientWidth - Number.parseFloat(style.paddingInlineStart) - Number.parseFloat(style.paddingInlineEnd)
    const label = title.value
    let labelWidth = 0
    if (label) {
      const { marginInlineStart, marginInlineEnd } = getComputedStyle(label)
      labelWidth = Math.min(label.scrollWidth, 112) + Number.parseFloat(marginInlineStart) + Number.parseFloat(marginInlineEnd)
    }
    const widths = foldOrder.map(key => width(actions[key].value))
    const next = new Set<ToolbarAction>()
    let used = width(start.value) + labelWidth + gap + width(end.value)
      + widths.reduce((sum, size) => sum + (size ? size + gap : 0), 0)
    for (const [index, key] of foldOrder.entries()) {
      if (used <= available) break
      const size = widths[index] ?? 0
      if (!size) continue
      next.add(key)
      used -= size + gap
    }
    if (next.size !== overflowed.value.size || [...next].some(key => !overflowed.value.has(key))) {
      overflowed.value = next
    }
  }

  useResizeObserver(() => [toolbar.value, start.value, title.value, end.value, ...foldOrder.map(key => actions[key].value)], update)

  function actionAttrs(key: ToolbarAction) {
    const hidden = overflowed.value.has(key)
    // Keep a positioned trigger for popovers that were opened from the more menu.
    return {
      'class': hidden ? 'resource-overflow-anchor' : undefined,
      'inert': hidden,
      'aria-hidden': hidden ? true : undefined
    }
  }

  return { overflowed, actionAttrs }
}
