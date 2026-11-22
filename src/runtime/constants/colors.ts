export const PALETTE_SHADE_MAP = {
  bg: { light: 50, dark: 950 },
  border: { light: 500, dark: 400 },
  font: { light: 600, dark: 400 }
} as const

export type PaletteColorRole = keyof typeof PALETTE_SHADE_MAP

export function resolvePaletteColor(name: string, role: PaletteColorRole, isDark: boolean): string {
  if (!name) return ''
  const shade = PALETTE_SHADE_MAP[role][isDark ? 'dark' : 'light']
  if (name === 'primary' || name === 'neutral') {
    return `var(--ui-color-${name}-${shade})`
  }
  return `var(--color-${name}-${shade})`
}
