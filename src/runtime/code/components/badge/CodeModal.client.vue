<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useClipboard } from '@vueuse/core'
import { useColorMode } from '#imports'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'
import { codeToHtml } from 'shiki'

const props = withDefaults(defineProps<{
  data: string | Record<string, any> | undefined | null
  lang?: 'json' | 'sql' | 'text'
  title?: string
  btnTxt?: string
}>(), {
  lang: 'text'
})

const { text } = useLibraryLocale()
const modalTitle = computed(() => props.title ?? text('查看', 'View'))
const buttonLabel = computed(() => props.btnTxt ?? text('查看', 'View'))

const open = ref(false)
const colorMode = useColorMode()
const { copy, copied } = useClipboard()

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
  <UModal v-model:open="open" :title="modalTitle">
    <UBadge
      icon="i-lucide-expand"
      color="neutral"
      variant="subtle"
      :label="buttonLabel"
      class="cursor-pointer"
      @click="(e: MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        open = true
      }"
    />
    <template #body>
      <div class="overflow-hidden text-sm">
        <template v-if="highlightedHtml">
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="overflow-auto" v-html="highlightedHtml" />
        </template>
        <pre v-else class="whitespace-pre-wrap">{{ codeText }}</pre>
      </div>
    </template>
    <template #footer="{ close }">
      <UButton
        icon="i-lucide-x"
        :label="text('关闭', 'Close')"
        color="neutral"
        variant="outline"
        @click="close"
      />
      <UButton
        :icon="copied ? 'i-lucide-copy-check' : 'i-lucide-copy'"
        :label="text('复制', 'Copy')"
        color="neutral"
        variant="outline"
        @click="copy(codeText)"
      />
    </template>
  </UModal>
</template>
