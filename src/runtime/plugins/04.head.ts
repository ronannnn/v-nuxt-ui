import { defineNuxtPlugin, useAppConfig, useHead } from 'nuxt/app'
import { computed } from 'vue'
import { themeFontStacks } from '../constants/theme'

export default defineNuxtPlugin({
  enforce: 'post',
  setup() {
    const config = useAppConfig()
    const font = computed(() => config.theme.font ?? 'System')
    useHead({
      style: [
        { id: 'v-nuxt-ui-theme', innerHTML: computed(() => `:root { --ui-radius: ${config.theme.radius ?? 0.25}rem; --font-sans: ${themeFontStacks[font.value] ?? themeFontStacks.System}; }${config.theme.blackAsPrimary ? ':root { --ui-primary: black; } .dark { --ui-primary: white; }' : ''}`) }
      ],
      link: computed(() => ['DM Sans', 'Inter'].includes(font.value) ? [{ rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${font.value.replaceAll(' ', '+')}:wght@400;500;600;700&display=swap` }] : [])
    })
  }
})
