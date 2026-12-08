<script setup lang="ts">
import { computed } from 'vue'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

const props = withDefaults(defineProps<{
  status?: '403' | '404' | '500' | '503' | 'maintenance' | 'empty' | number | string
  code?: string
  icon?: string
  toneClass?: string
  title?: string
  description?: string
  card?: boolean
  fullHeight?: boolean
}>(), {
  status: '500',
  card: false,
  fullHeight: false
})

const { text } = useLibraryLocale()

const defaults = computed(() => {
  const normalized = String(props.status ?? '500').toLowerCase()
  if (normalized === '403') {
    return {
      code: '403',
      icon: 'i-lucide-shield-ban',
      toneClass: 'bg-warning/10 text-warning',
      title: text('暂无访问权限', 'Access denied'),
      description: text('当前账号没有访问该资源或执行此操作的权限。', 'You do not have permission to access this resource.')
    }
  }
  if (normalized === '404') {
    return {
      code: '404',
      icon: 'i-lucide-file-question',
      toneClass: 'bg-primary/10 text-primary',
      title: text('页面不存在', 'Page not found'),
      description: text('请求的地址可能已迁移、删除或拼写有误。', 'The requested page could not be found.')
    }
  }
  if (normalized === '503' || normalized === 'maintenance') {
    return {
      code: '503',
      icon: 'i-lucide-wrench',
      toneClass: 'bg-info/10 text-info',
      title: text('系统维护中', 'Scheduled maintenance'),
      description: text('系统正在进行升级维护，请稍后再试。', 'The service is undergoing scheduled maintenance.')
    }
  }
  if (normalized === 'empty') {
    return {
      code: 'EMPTY',
      icon: 'i-lucide-inbox',
      toneClass: 'bg-muted text-muted',
      title: text('暂无数据', 'Nothing here yet'),
      description: text('当前列表或工作区还没有可展示的数据。', 'There are no items to display right now.')
    }
  }
  return {
    code: String(props.status || '500'),
    icon: 'i-lucide-server-crash',
    toneClass: 'bg-error/10 text-error',
    title: text('服务暂时异常', 'Something went wrong'),
    description: text('处理当前请求时发生内部错误，请稍后重试。', 'An unexpected error occurred while processing your request.')
  }
})

const resolvedCode = computed(() => props.code ?? defaults.value.code)
const resolvedIcon = computed(() => props.icon ?? defaults.value.icon)
const resolvedTone = computed(() => props.toneClass ?? defaults.value.toneClass)
const resolvedTitle = computed(() => props.title ?? defaults.value.title)
const resolvedDescription = computed(() => props.description ?? defaults.value.description)
</script>

<template>
  <div
    class="flex flex-1 flex-col items-center justify-center bg-default p-6 text-center sm:p-10"
    :class="fullHeight ? 'min-h-dvh' : 'min-h-0'"
  >
    <div
      :class="card
        ? 'flex w-full max-w-lg flex-col items-center rounded-xl border border-default bg-default px-6 py-12 shadow-xs'
        : 'flex w-full max-w-md flex-col items-center'"
    >
      <slot name="icon">
        <div
          class="flex size-14 items-center justify-center rounded-2xl"
          :class="resolvedTone"
        >
          <UIcon :name="resolvedIcon" class="size-7" />
        </div>
      </slot>

      <UBadge
        v-if="card"
        :label="resolvedCode"
        color="neutral"
        variant="subtle"
        size="xs"
        class="mt-4 font-mono tabular-nums"
      />
      <p
        v-else
        class="mt-5 font-mono text-sm font-semibold text-muted tabular-nums"
      >
        {{ resolvedCode }}
      </p>

      <h1
        class="font-semibold tracking-tight text-highlighted"
        :class="card ? 'mt-3 text-xl' : 'mt-2 text-2xl sm:text-3xl'"
      >
        {{ resolvedTitle }}
      </h1>

      <p class="mt-2 text-sm leading-6 text-muted">
        {{ resolvedDescription }}
      </p>

      <div
        v-if="$slots.actions"
        class="mt-6 flex flex-wrap items-center justify-center gap-2.5"
      >
        <slot name="actions" />
      </div>

      <div v-if="$slots.footer" class="mt-4">
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>
