import { defineNuxtModule, createResolver, addComponent, addImports, addPlugin, addTypeTemplate, tryResolveModule } from '@nuxt/kit'
import { defu } from 'defu'
import { componentEntries } from './registrations/components'
import { importEntries } from './registrations/imports'
import { defaultVNuxtUIAppConfig } from './runtime/constants/appConfig'

export interface ModuleOptions {
  /** Component prefix. @default 'V' */
  prefix?: string
  /** Keep optional feature registrations enabled unless explicitly disabled. */
  features?: { flow?: boolean, code?: boolean, excel?: boolean, access?: boolean }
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
    features: { flow: true, code: true, excel: true, access: true }
  },
  async setup(options, nuxt) {
    const { resolve } = createResolver(import.meta.url)
    const enabled = (feature?: string) => !feature || options.features?.[feature as keyof NonNullable<ModuleOptions['features']>] !== false
    // Preserve domain subpath aliases while keeping feature and component directories cohesive.
    for (const [previous, current] of Object.entries({
      'components/admin': 'components/dashboard',
      'components/flow': 'flow/components',
      'composables/flow': 'flow/composables',
      'constants/flow': 'flow/constants/flow',
      'components/SqlEditor.vue': 'code/components/SqlEditor.vue',
      'components/badge': 'code/components/badge',
      'components/layout/default.vue': 'components/layout/Default.vue',
      'components/simple-table/index.vue': 'components/table/SimpleTable.vue',
      'components/FeatureUnavailable.vue': 'components/common/FeatureUnavailable.vue',
      'composables/form/useFormUpdate': 'utils/form/display',
      'utils/download/tagA': 'utils/download'
    })) nuxt.options.alias[`#v/${previous}`] = resolve(`./runtime/${current}`)

    // Keep backwards-compatible `#v/components/<File>.vue` aliases for components organized into subfolders.
    for (const entry of componentEntries) {
      const prefixMatch = entry.path.match(/^components\/(common|data|feedback|files|input|overlay|workspace)\/(.+\.vue)$/)
      if (prefixMatch) {
        nuxt.options.alias[`#v/components/${prefixMatch[2]}`] = resolve(`./runtime/${entry.path}`)
      }
    }

    nuxt.options.alias['#v'] = resolve('./runtime')
    nuxt.options.alias['#v-resource-excel'] = resolve(enabled('excel') && await tryResolveModule('exceljs', import.meta.url)
      ? './runtime/utils/excel'
      : './runtime/utils/resourceExcelUnavailable')
    nuxt.options.alias['#v-code-editor'] = resolve(enabled('code') ? './runtime/code/components/SqlEditor.vue' : './runtime/components/common/FeatureUnavailable.vue')
    const hasVueFlow = enabled('flow') && Boolean(
      await tryResolveModule('@vue-flow/core', import.meta.url)
      || await tryResolveModule('@vue-flow/core', nuxt.options.rootDir)
    )
    nuxt.options.alias['#v-access-provenance-graph'] = resolve(hasVueFlow
      ? './runtime/access/components/AccessProvenanceGraph.client.vue'
      : './runtime/access/components/ProvenanceGraphUnavailable.vue')
    for (const entry of componentEntries) {
      if (!enabled('feature' in entry ? entry.feature : undefined)) continue
      addComponent({ name: `${options.prefix}${entry.name}`, filePath: resolve(`./runtime/${entry.path}`), ...entry.path.endsWith('.client.vue') && { mode: 'client' as const } })
    }
    addImports(importEntries.filter(entry => enabled('feature' in entry ? entry.feature : undefined)).map(entry => ({ name: entry.name, from: resolve(`./runtime/${entry.path}`) })))

    nuxt.options.appConfig = defu(nuxt.options.appConfig, defaultVNuxtUIAppConfig as Record<string, any>)
    for (const plugin of ['02.dayjs', '03.theme', '04.head']) addPlugin(resolve(`./runtime/plugins/${plugin}`))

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
