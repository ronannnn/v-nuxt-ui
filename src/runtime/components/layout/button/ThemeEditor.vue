<script setup lang="ts">
import { useToast } from '#imports'
import { computed } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { useApp } from '#v/composables/useApp'
import { useTheme } from '#v/composables/useTheme'
import { copyTextWithToast } from '#v/utils/clipboard'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import ScrollArea from '#v/components/common/ScrollArea.vue'
import type { LayoutMode } from '#v/types/app'

const props = withDefaults(defineProps<{
  embedded?: boolean
  bordered?: boolean
}>(), {
  embedded: false,
  bordered: true
})

const open = defineModel<boolean>('open', { default: false })
const [DefineContent, ReuseContent] = createReusableTemplate()
const [DefineFooterActions, ReuseFooterActions] = createReusableTemplate()
const [DefineSwatchGrid, ReuseSwatchGrid] = createReusableTemplate<{
  title: string
  activeLabel: string
  includeBlack?: boolean
  colors: readonly string[]
  isSelected: (color: string) => boolean
  onSelect: (color: string) => void
  bgStyle: (color: string) => string
}>()
const app = useApp()
const theme = useTheme()
const toast = useToast()
const { text } = useLibraryLocale()

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

const colorNamesZh: Record<string, string> = {
  black: '曜石黑',
  red: '绯红',
  orange: '暖橙',
  amber: '琥珀',
  yellow: '明黄',
  lime: '青柠',
  green: '翠绿',
  emerald: '祖母绿',
  teal: '青碧',
  cyan: '天青',
  sky: '晴空蓝',
  blue: '标准蓝',
  indigo: '靛蓝',
  violet: '紫罗兰',
  purple: '绛紫',
  fuchsia: '品红',
  pink: '樱粉',
  rose: '玫红',
  slate: '板岩灰',
  gray: '冷灰',
  zinc: '锌灰',
  neutral: '中性灰',
  stone: '暖石灰',
  taupe: '灰褐',
  mauve: '紫灰',
  mist: '雾蓝灰',
  olive: '橄榄灰'
}

const colorLabel = (color: string) => {
  const zh = colorNamesZh[color]
  const en = titleCase(color)
  return zh ? text(zh, en) : en
}

const neutralSwatch = (color: string) =>
  color === 'neutral' ? 'var(--color-old-neutral-500, oklch(55.6% 0 none))' : `var(--color-${color}-500)`

const layoutOptions = computed<Array<{ value: LayoutMode, label: string }>>(() => [
  { value: 'sidebar', label: text('垂直侧栏', 'Sidebar') },
  { value: 'sidebar-mixed', label: text('双列侧栏', 'Double rail') },
  { value: 'header', label: text('顶部导航', 'Top nav') },
  { value: 'mixed', label: text('混合导航', 'Mixed nav') }
])

const isSidebarSplitMode = computed(() => theme.layoutMode.value === 'sidebar' || theme.layoutMode.value === 'sidebar-mixed')
const activePrimaryLabel = computed(() =>
  theme.blackAsPrimary.value
    ? text('曜石黑 · Black', 'Black')
    : text(`${colorNamesZh[theme.primary.value] ?? titleCase(theme.primary.value)} · ${titleCase(theme.primary.value)}`, titleCase(theme.primary.value))
)
const activeNeutralLabel = computed(() =>
  text(`${colorNamesZh[theme.neutral.value] ?? titleCase(theme.neutral.value)} · ${titleCase(theme.neutral.value)}`, titleCase(theme.neutral.value))
)

const compactTabsUi = {
  list: 'rounded-md bg-elevated/80 p-0.5',
  indicator: 'inset-y-0.5 rounded-sm bg-default shadow-xs ring-1 ring-default/60',
  trigger: 'px-2.5 py-1 text-xs text-muted data-[state=active]:text-highlighted'
}

const slideoverContentProps = {
  onFocusOutside: (event: Event) => {
    event.preventDefault()
  },
  onPointerDownOutside: (event: Event) => {
    const customEvent = event as CustomEvent<{ originalEvent?: Event }>
    const target = customEvent.detail?.originalEvent?.target ?? event.target
    if (target instanceof Element && target.closest('[data-reka-popper-content-wrapper], [role="listbox"]')) {
      event.preventDefault()
    }
  }
}

function copyThemeConfig() {
  return copyTextWithToast(theme.exportConfig(), toast, {
    success: text('配置 JSON 已复制到剪贴板', 'Config JSON copied to clipboard'),
    error: text('复制失败，请检查剪贴板权限', 'Copy failed'),
    icon: 'i-lucide-check'
  })
}

function resetAllPreferences() {
  app.resetAppConfig()
  theme.applyPreset('default')
  toast.add({
    title: text('已恢复默认外观与布局', 'Restored default preferences'),
    color: 'neutral'
  })
}
</script>

<template>
  <DefineSwatchGrid v-slot="{ title, activeLabel, includeBlack, colors, isSelected, onSelect, bgStyle }">
    <div class="space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-medium text-highlighted">{{ title }}</span>
        <span class="font-mono text-[11px] text-muted">{{ activeLabel }}</span>
      </div>
      <div
        class="grid gap-1.5"
        :class="props.embedded ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6' : 'grid-cols-3'"
      >
        <button
          v-if="includeBlack"
          type="button"
          class="flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2 text-left text-xs transition-colors"
          :class="theme.blackAsPrimary.value
            ? 'border-primary bg-primary/[0.08] font-medium text-highlighted ring-1 ring-primary/25'
            : 'border-default bg-default text-toned hover:border-accented hover:bg-muted/40 hover:text-highlighted'"
          :aria-label="colorLabel('black')"
          @click="theme.blackAsPrimary.value = true"
        >
          <span class="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white ring-1 ring-black/15 dark:bg-white dark:text-neutral-900 dark:ring-white/20">
            <UIcon
              v-if="theme.blackAsPrimary.value"
              name="i-lucide-check"
              class="size-2.5"
            />
          </span>
          <span class="truncate">{{ colorLabel('black') }}</span>
        </button>

        <button
          v-for="color in colors"
          :key="color"
          type="button"
          class="flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2 text-left text-xs transition-colors"
          :class="isSelected(color)
            ? 'border-primary bg-primary/[0.08] font-medium text-highlighted ring-1 ring-primary/25'
            : 'border-default bg-default text-toned hover:border-accented hover:bg-muted/40 hover:text-highlighted'"
          :aria-label="colorLabel(color)"
          @click="onSelect(color)"
        >
          <span
            class="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full text-white ring-1 ring-black/10 dark:ring-white/15"
            :style="{ backgroundColor: bgStyle(color) }"
          >
            <UIcon
              v-if="isSelected(color)"
              name="i-lucide-check"
              class="size-2.5"
            />
          </span>
          <span class="truncate">{{ colorLabel(color) }}</span>
        </button>
      </div>
    </div>
  </DefineSwatchGrid>

  <DefineContent>
    <div class="divide-y divide-default">
      <!-- Section 1: Appearance -->
      <section class="space-y-4 px-5 py-4">
        <h2 class="text-xs font-semibold text-muted">
          {{ text('外观', 'Appearance') }}
        </h2>

        <ReuseSwatchGrid
          :title="text('主色调', 'Primary')"
          :active-label="activePrimaryLabel"
          :include-black="true"
          :colors="theme.primaryColors"
          :is-selected="color => !theme.blackAsPrimary.value && theme.primary.value === color"
          :on-select="color => { theme.primary.value = color as typeof theme.primary.value }"
          :bg-style="color => `var(--color-${color}-500)`"
        />

        <ReuseSwatchGrid
          :title="text('中性色', 'Neutral')"
          :active-label="activeNeutralLabel"
          :colors="theme.neutralColors"
          :is-selected="color => theme.neutral.value === color"
          :on-select="color => { theme.neutral.value = color as typeof theme.neutral.value }"
          :bg-style="neutralSwatch"
        />

        <!-- Radius -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-highlighted">{{ text('组件圆角', 'Radius') }}</span>
            <span class="font-mono text-[11px] text-muted tabular-nums">{{ theme.radius.value }}rem</span>
          </div>
          <div class="grid grid-cols-6 gap-1.5">
            <button
              v-for="r in theme.radiuses"
              :key="r"
              type="button"
              class="flex cursor-pointer flex-col items-center gap-1 rounded-lg border py-1.5 text-center transition-colors"
              :class="theme.radius.value === r
                ? 'border-primary bg-primary/[0.08] font-semibold text-primary'
                : 'border-default bg-default text-muted hover:text-highlighted'"
              @click="theme.radius.value = r"
            >
              <span
                class="size-3 border-s-2 border-t-2 border-current"
                :style="{ borderTopLeftRadius: `${Math.min(10, Math.round(r * 16))}px` }"
              />
              <span class="font-mono text-[10px] tabular-nums">{{ r }}</span>
            </button>
          </div>
        </div>

        <!-- Inline Controls -->
        <div class="space-y-2.5 pt-1">
          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('明暗模式', 'Color mode') }}</span>
            <UTabs
              v-model="theme.mode.value"
              :items="theme.modes.value"
              :content="false"
              color="neutral"
              size="xs"
              :aria-label="text('明暗模式', 'Color mode')"
              :ui="{
                label: 'sr-only',
                list: 'rounded-md bg-elevated/80 p-0.5',
                indicator: 'inset-y-0.5 rounded-sm bg-default shadow-xs ring-1 ring-default/60',
                trigger: 'size-6 justify-center gap-0 p-0 text-muted data-[state=active]:text-highlighted',
                leadingIcon: 'size-3.5'
              }"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('深色侧边栏', 'Semi-dark sidebar') }}</span>
            <USwitch
              v-model="theme.semiDarkSidebar.value"
              :aria-label="text('深色侧边栏', 'Semi-dark sidebar')"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('字体', 'Font') }}</span>
            <USelect
              v-model="theme.font.value"
              size="xs"
              :items="theme.fonts.map(font => String(font))"
              :ui="{ content: 'z-[60]' }"
              class="w-28"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('图标集', 'Icon pack') }}</span>
            <USelect
              v-model="theme.icon.value"
              size="xs"
              :items="theme.icons.map(item => ({ label: item.label, value: String(item.value) }))"
              :ui="{ content: 'z-[60]' }"
              class="w-28"
            />
          </div>
        </div>
      </section>

      <!-- Section 2: Layout -->
      <section class="space-y-4 px-5 py-4">
        <h2 class="text-xs font-semibold text-muted">
          {{ text('布局', 'Layout') }}
        </h2>

        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="opt in layoutOptions"
            :key="opt.value"
            type="button"
            class="flex cursor-pointer flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors"
            :class="theme.layoutMode.value === opt.value
              ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/25'
              : 'border-default bg-default hover:border-accented'"
            @click="theme.layoutMode.value = opt.value"
          >
            <div class="flex h-10 w-full overflow-hidden rounded border border-default/80 bg-muted/30">
              <div
                v-if="opt.value === 'sidebar-mixed'"
                class="w-2.5 shrink-0 bg-primary/45"
              />
              <div
                v-if="opt.value === 'sidebar' || opt.value === 'sidebar-mixed'"
                class="shrink-0 border-e border-default/70"
                :class="opt.value === 'sidebar' ? 'w-4 bg-primary/25' : 'w-3.5 bg-primary/15'"
              />
              <div class="flex flex-1 flex-col">
                <div
                  class="border-b border-default/70"
                  :class="opt.value === 'header' ? 'h-3 bg-primary/25' : opt.value === 'mixed' ? 'h-3 bg-primary/35' : 'h-2.5 bg-elevated'"
                />
                <div class="flex flex-1">
                  <div
                    v-if="opt.value === 'mixed'"
                    class="w-4 shrink-0 border-e border-default/70 bg-primary/15"
                  />
                  <div class="flex-1 bg-default/70" />
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between gap-1 text-xs font-medium text-highlighted">
              <span>{{ opt.label }}</span>
              <UIcon
                v-if="theme.layoutMode.value === opt.value"
                name="i-lucide-circle-check"
                class="size-3.5 text-primary"
              />
            </div>
          </button>
        </div>

        <div class="space-y-2.5 pt-1">
          <div
            v-if="isSidebarSplitMode"
            class="flex items-center justify-between gap-3 py-1"
          >
            <span class="text-xs font-medium text-highlighted">{{ text('侧边栏位置', 'Sidebar side') }}</span>
            <UTabs
              v-model="theme.sidebarSide.value"
              :items="[
                { label: text('左侧', 'Left'), value: 'left' },
                { label: text('右侧', 'Right'), value: 'right' }
              ]"
              :content="false"
              color="neutral"
              size="xs"
              :ui="compactTabsUi"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('内容区宽度', 'Content width') }}</span>
            <UTabs
              v-model="theme.contentWidth.value"
              :items="[
                { label: text('铺满', 'Fluid'), value: 'fluid' },
                { label: text('定宽', 'Fixed'), value: 'fixed' }
              ]"
              :content="false"
              color="neutral"
              size="xs"
              :ui="compactTabsUi"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('启用多标签页', 'Page tabs') }}</span>
            <USwitch
              :model-value="!app.appConfig.value.hideTab"
              :aria-label="text('启用多标签页', 'Page tabs')"
              @update:model-value="value => { app.appConfig.value = { ...app.appConfig.value, hideTab: !value } }"
            />
          </div>

          <div
            v-if="!app.appConfig.value.hideTab"
            class="flex items-center justify-between gap-3 py-1"
          >
            <span class="text-xs font-medium text-highlighted">{{ text('标签页风格', 'Tab style') }}</span>
            <UTabs
              :model-value="app.appConfig.value.tabStyle ?? 'chrome'"
              :items="[
                { label: text('融合', 'Chrome'), value: 'chrome' },
                { label: text('胶囊', 'Minimal'), value: 'minimal' }
              ]"
              :content="false"
              color="neutral"
              size="xs"
              :ui="compactTabsUi"
              @update:model-value="value => { app.appConfig.value = { ...app.appConfig.value, tabStyle: value as 'chrome' | 'minimal' } }"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('面包屑导航', 'Breadcrumbs') }}</span>
            <USwitch
              v-model="theme.showBreadcrumb.value"
              :aria-label="text('面包屑导航', 'Breadcrumbs')"
            />
          </div>
        </div>
      </section>

      <!-- Section 3: General -->
      <section class="space-y-4 px-5 py-4">
        <h2 class="text-xs font-semibold text-muted">
          {{ text('通用', 'General') }}
        </h2>

        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('界面语言', 'Language') }}</span>
            <USelect
              v-model="theme.locale.value"
              size="xs"
              :items="[{ label: '简体中文', value: 'zh-CN' }, { label: 'English', value: 'en' }]"
              :ui="{ content: 'z-[60]' }"
              class="w-28"
            />
          </div>

          <div class="flex items-center justify-between gap-3 py-1">
            <span class="text-xs font-medium text-highlighted">{{ text('页面切换动画', 'Page transition') }}</span>
            <USwitch
              :model-value="app.appConfig.value.pageAnimate ?? true"
              :aria-label="text('页面切换动画', 'Page transition')"
              @update:model-value="value => { app.appConfig.value = { ...app.appConfig.value, pageAnimate: Boolean(value) } }"
            />
          </div>

          <div
            v-if="app.appConfig.value.pageAnimate ?? true"
            class="flex items-center justify-between gap-3 py-1"
          >
            <span class="text-xs font-medium text-highlighted">{{ text('过渡样式', 'Animation style') }}</span>
            <USelect
              :model-value="app.appConfig.value.pageAnimateMode ?? 'fade-slide'"
              size="xs"
              :items="[
                { label: text('淡入滑动', 'Fade slide'), value: 'fade-slide' },
                { label: text('柔和淡入', 'Fade'), value: 'fade' },
                { label: text('上浮淡入', 'Fade up'), value: 'fade-bottom' },
                { label: text('轻盈缩放', 'Fade scale'), value: 'fade-scale' },
                { label: text('缩放淡入', 'Zoom fade'), value: 'zoom-fade' }
              ]"
              :ui="{ content: 'z-[60]' }"
              class="w-28"
              @update:model-value="value => { app.appConfig.value = { ...app.appConfig.value, pageAnimateMode: value as typeof app.appConfig.value.pageAnimateMode } }"
            />
          </div>

          <div
            v-if="!props.embedded"
            class="flex items-center justify-between gap-3 py-1"
          >
            <span class="text-xs font-medium text-highlighted">{{ text('安全锁屏', 'Lock screen') }}</span>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-lock"
              :label="text('立即锁屏', 'Lock')"
              @click="() => { open = false; app.lockScreen() }"
            />
          </div>
        </div>
      </section>
    </div>
  </DefineContent>

  <DefineFooterActions>
    <div class="flex items-center gap-2">
      <UButton
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-copy"
        :label="text('复制配置', 'Copy JSON')"
        @click="copyThemeConfig"
      />
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-rotate-ccw"
        :label="text('重置', 'Reset')"
        @click="resetAllPreferences"
      />
    </div>
  </DefineFooterActions>

  <div
    v-if="props.embedded"
    :class="props.bordered ? 'overflow-hidden rounded-xl border border-default bg-default' : ''"
  >
    <ReuseContent />
    <div class="flex flex-wrap items-center justify-between gap-2 border-t border-default bg-muted/15 px-5 py-3">
      <span class="text-xs text-muted">{{ text('所有调整实时同步至右上角「偏好设置」抽屉。', 'Synced live with the header Preferences drawer.') }}</span>
      <ReuseFooterActions />
    </div>
  </div>

  <USlideover
    v-else
    v-model:open="open"
    inset
    :overlay="false"
    :modal="false"
    :content="slideoverContentProps"
    :title="text('偏好设置', 'Preferences')"
    :description="text('背景实时可见，外观与布局切换即时生效。', 'Live preview without backdrop blur; changes apply instantly.')"
    :ui="{
      content: 'z-[45] sm:max-w-[368px] rounded-xl bg-default/98 shadow-2xl ring-1 ring-default backdrop-blur-md',
      header: 'px-5 py-3.5 sm:px-5 min-h-0',
      title: 'text-sm font-semibold text-highlighted',
      description: 'mt-0.5 text-xs text-muted',
      close: 'top-3.5 end-4',
      body: 'flex-1 overflow-hidden bg-default p-0 sm:p-0',
      footer: 'px-5 py-3 sm:px-5 bg-default'
    }"
  >
    <template #body>
      <ScrollArea :enable-horizontal="false">
        <ReuseContent />
      </ScrollArea>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <ReuseFooterActions />
        <UButton
          size="xs"
          :label="text('完成', 'Done')"
          @click="open = false"
        />
      </div>
    </template>
  </USlideover>
</template>
