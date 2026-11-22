<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useColorMode } from '#imports'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { codeToHtml } from 'shiki'

const props = withDefaults(defineProps<{
  data: string | Record<string, any> | undefined | null
  lang?: 'json' | 'sql' | 'text'
  btnTxt?: string
}>(), {
  lang: 'text'
})

const { text } = useLibraryLocale()
const buttonLabel = computed(() => props.btnTxt ?? text('查看', 'View'))

const open = ref(false)
const colorMode = useColorMode()

const codeText = computed(() => {
  if (props.data == null) return ''
  if (typeof props.data === 'string') return props.data
  return JSON.stringify(props.data, null, 2)
})

const highlightedHtml = ref('')
let highlightRun = 0

const updateHighlight = async () => {
  const runId = ++highlightRun
  const content = codeText.value
  if (!open.value || !content || props.lang === 'text') {
    highlightedHtml.value = ''
    return
  }

  try {
    const html = await codeToHtml(content, {
      lang: props.lang,
      theme: colorMode.value === 'dark' ? 'github-dark' : 'github-light'
    })
    if (runId === highlightRun) {
      highlightedHtml.value = html
    }
  } catch {
    if (runId === highlightRun) {
      highlightedHtml.value = ''
    }
  }
}

watch([open, codeText, () => props.lang, () => colorMode.value], updateHighlight)
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ side: 'top' }"
    mode="hover"
    :open-delay="100"
  >
    <UBadge
      icon="i-lucide-eye"
      color="neutral"
      variant="subtle"
      :label="buttonLabel"
      class="cursor-pointer"
    />
    <template #content>
      <div class="max-w-2xl max-h-96 overflow-auto p-3 text-xs">
        <template v-if="highlightedHtml">
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="overflow-auto" v-html="highlightedHtml" />
        </template>
        <pre v-else class="whitespace-pre-wrap">{{ codeText }}</pre>
      </div>
    </template>
  </UPopover>
</template>
