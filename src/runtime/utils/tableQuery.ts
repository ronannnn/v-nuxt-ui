/** Treat the owning table's query toggle as part of its modal interaction boundary. */
export function preventQueryTriggerDismiss(event: Event, triggerId: string) {
  const originalEvent = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent
  const target = originalEvent?.target
  if (!(target instanceof Element)) return
  const trigger = target.closest('[data-table-query-trigger]')
  if (trigger?.getAttribute('data-table-query-trigger') === triggerId) {
    event.preventDefault()
  }
}
