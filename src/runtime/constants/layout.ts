/**
 * Unified 44px (`h-11` = `--ui-header-height`) full-height navigation menu slot classes
 * for secondary page toolbars (`text-sm` + `size-4` native Nuxt UI scale).
 * Excludes Reka's absolute `data-slot="viewportWrapper"` from `h-full` and sets
 * `viewportWrapper: 'pointer-events-none'` so closed viewports never intercept clicks.
 */
export const PAGE_TOOLBAR_NAV_UI = {
  root: 'h-full items-stretch [&>div:not([data-slot=viewportWrapper])]:h-full',
  viewportWrapper: 'pointer-events-none',
  list: 'h-full items-stretch',
  item: 'flex h-full shrink-0 items-stretch py-0',
  link: 'h-full whitespace-nowrap py-0 text-sm before:inset-x-px before:inset-y-1.5 after:bottom-0 after:inset-x-2.5 after:h-px',
  linkLeadingIcon: 'size-4'
} as const
