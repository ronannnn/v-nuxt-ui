export const themeFonts = ['System', 'DM Sans', 'Inter', 'Georgia', 'Mono'] as const
export const themeFontStacks: Record<string, string> = {
  'System': 'ui-sans-serif, system-ui, sans-serif',
  'DM Sans': '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  'Inter': '"Inter", ui-sans-serif, system-ui, sans-serif',
  'Georgia': 'Georgia, "Times New Roman", serif',
  'Mono': 'ui-monospace, SFMono-Regular, Menlo, monospace'
}
export const themePresets = [
  { id: 'default', label: 'Default', primary: 'sky', neutral: 'zinc', font: 'System', radius: 0.25 },
  { id: 'emerald', label: 'Emerald', primary: 'emerald', neutral: 'slate', font: 'DM Sans', radius: 0.375 },
  { id: 'violet', label: 'Violet', primary: 'violet', neutral: 'gray', font: 'Inter', radius: 0.5 },
  { id: 'stone', label: 'Stone', primary: 'orange', neutral: 'stone', font: 'Georgia', radius: 0.125 }
] as const

// Maps are explicit so icon collections can be embedded at build time.
export const themeIconPacks = [
  { value: 'lucide', label: 'Lucide', icon: 'i-lucide-shapes', icons: {
    arrowLeft: 'i-lucide-arrow-left', arrowRight: 'i-lucide-arrow-right',
    chevronDown: 'i-lucide-chevron-down', chevronUp: 'i-lucide-chevron-up', chevronLeft: 'i-lucide-chevron-left', chevronRight: 'i-lucide-chevron-right',
    check: 'i-lucide-check', close: 'i-lucide-x', search: 'i-lucide-search',
    loading: 'i-lucide-loader-circle', plus: 'i-lucide-plus', minus: 'i-lucide-minus',
    light: 'i-lucide-sun', dark: 'i-lucide-moon', system: 'i-lucide-monitor'
  } },
  { value: 'iconoir', label: 'Iconoir', icon: 'i-iconoir-triangle', icons: {
    arrowLeft: 'i-iconoir-arrow-left', arrowRight: 'i-iconoir-arrow-right',
    chevronDown: 'i-iconoir-nav-arrow-down', chevronUp: 'i-iconoir-nav-arrow-up', chevronLeft: 'i-iconoir-nav-arrow-left', chevronRight: 'i-iconoir-nav-arrow-right',
    check: 'i-iconoir-check', close: 'i-iconoir-xmark', search: 'i-iconoir-search',
    loading: 'i-iconoir-refresh', plus: 'i-iconoir-plus', minus: 'i-iconoir-minus',
    light: 'i-iconoir-sun-light', dark: 'i-iconoir-half-moon', system: 'i-iconoir-computer'
  } }
] as const
