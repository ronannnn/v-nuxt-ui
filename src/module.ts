import { defineNuxtModule, createResolver, addComponent, addImports, addPlugin, addTypeTemplate, tryResolveModule } from '@nuxt/kit'
import { defu } from 'defu'
import { componentEntries } from './registrations/components'
import { importEntries } from './registrations/imports'

export interface ModuleOptions {
  /** Component prefix. @default 'V' */
  prefix?: string
  /** Built-in API transport. @default true */
  api?: boolean
  /** Keep existing feature registrations enabled unless explicitly disabled. */
  features?: { admin?: boolean, flow?: boolean, code?: boolean }
  /** Register legacy internal component names. @default true */
  legacyComponents?: boolean
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'v-nuxt-ui',
    configKey: 'vNuxtUI',
    compatibility: { nuxt: '>=4.5.0' },
    dependencies: ['@nuxt/ui']
  },
  defaults: {
    prefix: 'V',
    api: true,
    legacyComponents: true,
    features: { admin: true, flow: true, code: true }
  },
  async setup(options, nuxt) {
    const { resolve } = createResolver(import.meta.url)
    const enabled = (feature?: string) => !feature || options.features?.[feature as keyof NonNullable<ModuleOptions['features']>] !== false
    // Preserve supported deep imports while keeping domain code together.
    for (const [previous, current] of Object.entries({
      'components/sys': 'admin/components',
      'components/flow': 'flow/components',
      'composables/api/sys': 'admin/composables/api',
      'composables/flow': 'flow/composables',
      'constants/flow': 'flow/constants/flow',
      'components/SqlEditor.vue': 'code/components/SqlEditor.vue',
      'components/badge': 'code/components/badge',
      'components/table/query/where': 'components/table/query/filter',
      'components/table/query/order/newer.vue': 'components/table/query/sort/Newer.vue',
      'components/table/query/order': 'components/table/query/sort',
      'composables/form/useFormUpdate': 'utils/form/display'
    })) nuxt.options.alias[`#v/${previous}`] = resolve(`./runtime/${current}`)

    nuxt.options.alias['#v'] = resolve('./runtime')
    nuxt.options.alias['#v-resource-excel'] = resolve(await tryResolveModule('exceljs', import.meta.url)
      ? './runtime/utils/excel'
      : './runtime/utils/resourceExcelUnavailable')
    nuxt.options.alias['#v-code-editor'] = resolve(enabled('code') ? './runtime/code/components/SqlEditor.vue' : './runtime/components/FeatureUnavailable.vue')
    for (const entry of componentEntries) {
      if (!enabled('feature' in entry ? entry.feature : undefined)) continue
      if ('internal' in entry && entry.internal && !options.legacyComponents) continue
      addComponent({ name: `${options.prefix}${entry.name}`, filePath: resolve(`./runtime/${entry.path}`), ...entry.path.endsWith('.client.vue') && { mode: 'client' as const } })
    }
    addImports(importEntries.filter(entry => enabled('feature' in entry ? entry.feature : undefined)).map(entry => ({ name: entry.name, from: resolve(`./runtime/${entry.path}`) })))

    nuxt.options.appConfig = defu(nuxt.options.appConfig, { theme: { radius: 0.25, blackAsPrimary: false, font: 'System', icons: 'lucide', preset: 'default' } })
    for (const plugin of ['01.nuxtUIEnhancement', '02.dayjs', '03.theme', '04.head']) addPlugin(resolve(`./runtime/plugins/${plugin}`))
    if (options.api) addPlugin(resolve('./runtime/plugins/05.api'))

    nuxt.options.vite ??= {}
    nuxt.options.vite.optimizeDeps ??= {}
    const prebundle = ['dayjs', 'dayjs/plugin/utc', 'dayjs/plugin/timezone', 'dayjs/plugin/customParseFormat', 'defu', 'maska/vue']
    if (enabled('flow')) prebundle.push('@vue-flow/core', '@vue-flow/background')
    if (enabled('code')) prebundle.push('sql-formatter')
    nuxt.options.vite.optimizeDeps.include = [...new Set([...(nuxt.options.vite.optimizeDeps.include ?? []), ...prebundle])]
    nuxt.options.css.push(resolve('./runtime/assets/css/main.css'), resolve('./runtime/assets/css/transition.css'))
    nuxt.hook('prepare:types', ({ references }) => {
      references.push({ path: resolve('./runtime/types/app-config.d.ts') })
    })
    addTypeTemplate({ filename: 'types/v-nuxt-ui.d.ts', getContents: () => `export * from '${resolve('./runtime/types/index')}'` })
  }
})
