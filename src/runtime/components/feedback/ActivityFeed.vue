<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TimelineItem } from '@nuxt/ui'
import { useLibraryLocale } from '#v/composables/useLibraryLocale'

export interface ActivityFeedItem {
  id: string | number
  author: string
  role?: string
  time: string
  content: string
  kind?: 'comment' | 'event'
  tone?: 'primary' | 'success' | 'warning' | 'error' | 'neutral'
  icon?: string
}

const props = withDefaults(defineProps<{
  items: ActivityFeedItem[]
  composer?: boolean
  placeholder?: string
  quickReplies?: string[]
  submitting?: boolean
}>(), {
  composer: true,
  placeholder: undefined,
  quickReplies: undefined,
  submitting: false
})

const emit = defineEmits<{
  submit: [content: string]
}>()

const draft = ref('')
const { text } = useLibraryLocale()

function toneColor(tone?: ActivityFeedItem['tone']) {
  if (tone === 'error') return 'error'
  if (tone === 'warning') return 'warning'
  if (tone === 'success') return 'success'
  if (tone === 'neutral') return 'neutral'
  return 'primary'
}

const timelineItems = computed<Array<TimelineItem & { raw: ActivityFeedItem }>>(() =>
  props.items.map(item => ({
    value: item.id,
    date: item.time,
    title: item.author,
    description: item.content,
    icon: item.icon ?? (item.kind === 'event' ? 'i-lucide-activity' : 'i-lucide-message-square'),
    color: toneColor(item.tone),
    raw: item
  }))
)

function handleSubmit() {
  const val = draft.value.trim()
  if (!val || props.submitting) return
  emit('submit', val)
  draft.value = ''
}
</script>

<template>
  <div class="space-y-4">
    <UTimeline
      v-if="timelineItems.length"
      :items="timelineItems"
      size="xs"
    >
      <template #date="{ item }">
        <span class="float-end ms-2 flex h-5 items-center font-mono text-[11px] tabular-nums text-dimmed">
          {{ item.date }}
        </span>
      </template>

      <template #title="{ item }">
        <div class="flex min-h-5 items-center gap-2 leading-5">
          <span class="text-xs font-semibold text-highlighted">{{ item.title }}</span>
          <UBadge
            v-if="item.raw.role"
            :label="item.raw.role"
            color="neutral"
            variant="subtle"
            size="xs"
          />
        </div>
      </template>

      <template #description="{ item }">
        <div class="clear-both mt-1.5 rounded-lg border border-default/80 bg-muted/25 px-3 py-2 text-xs leading-5 text-default">
          {{ item.description }}
        </div>
      </template>
    </UTimeline>

    <div
      v-if="composer"
      class="space-y-2 border-t border-default pt-3"
    >
      <div
        v-if="quickReplies?.length"
        class="flex flex-wrap items-center gap-1.5"
      >
        <UButton
          v-for="reply in quickReplies"
          :key="reply"
          size="xs"
          color="neutral"
          variant="outline"
          :label="reply"
          @click="draft = draft ? `${draft} ${reply}` : reply"
        />
      </div>

      <UChatPrompt
        v-model="draft"
        :rows="2"
        :disabled="submitting"
        :loading="submitting"
        :placeholder="placeholder ?? text('输入审批意见或沟通记录，Enter 发送...', 'Write a comment or decision note, press Enter to send...')"
        variant="outline"
        @submit="handleSubmit"
      >
        <template #footer>
          <div class="flex w-full items-center justify-between gap-2">
            <span class="text-[11px] text-dimmed">
              {{ text('Enter 发送，Shift+Enter 换行', 'Enter to send, Shift+Enter for newline') }}
            </span>
            <UChatPromptSubmit
              size="xs"
              color="primary"
              :disabled="!draft.trim() || submitting"
              :status="submitting ? 'submitted' : 'ready'"
            />
          </div>
        </template>
      </UChatPrompt>
    </div>
  </div>
</template>
