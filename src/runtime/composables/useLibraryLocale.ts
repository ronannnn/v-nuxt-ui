import { computed } from 'vue'
import { useNuxtApp } from 'nuxt/app'

export function useLibraryLocale() {
  const app = useNuxtApp()
  const locale = computed(() => app.$i18n?.locale.value ?? 'zh-CN')
  const text = (zh: string, en: string) => (locale.value.toLowerCase().startsWith('en') ? en : zh)
  const number = (value: number, options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(locale.value, options).format(value)
  return { locale, text, number }
}
