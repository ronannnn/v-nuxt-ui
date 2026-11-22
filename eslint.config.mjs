import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

let nuxtUIConfigs = []
try {
  await import('eslint-plugin-better-tailwindcss')
  const { default: nuxtUI } = await import('@nuxt/ui/eslint')
  nuxtUIConfigs = nuxtUI({
    entryPoint: './playground/app/assets/css/main.css'
  })
} catch {
  // Optional until eslint-plugin-better-tailwindcss is installed.
}

export default createConfigForNuxt({
  features: {
    stylistic: true
  }
}).append(...nuxtUIConfigs, {
  rules: {
    '@typescript-eslint/no-explicit-any': 'off',
    '@stylistic/comma-dangle': ['error', 'never'],
    '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: false }],
    'vue/max-attributes-per-line': ['error', {
      singleline: {
        max: 3
      },
      multiline: {
        max: 1
      }
    }],
    'vue/comma-dangle': ['error', 'never'],
    'vue/multi-word-component-names': 'off'
  }
})
