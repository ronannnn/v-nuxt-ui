<script setup lang="ts">
import { ref } from 'vue'
import * as z from 'zod'
import { useUserApi } from '#v/composables/api/sys/useUserApi'
import type { FormTemplateProps } from 'v-nuxt-ui/types'
import { createInfraClient, createDirtyPatch } from 'v-nuxt-ui/infra'
import type { QueryRequest } from 'v-nuxt-ui/infra'

const request: QueryRequest = { filter: { field: 'title', op: 'contains', value: 'test' }, page: { size: 10 } }
const source = createInfraClient({ baseURL: '/api' }).resource<{ id: number, version: number, title: string }>('/items', 'items')
const patch = createDirtyPatch({ enabled: true }, { enabled: false }, ['enabled'])
void request
void source
void patch

const model = ref({ title: '' })
const fields: FormTemplateProps<typeof model.value>['fields'] = [{ name: 'title', label: '标题', type: 'input', zodType: z.string().min(1) }]
// Existing deep imports are preserved after moving the admin feature.
const apiFactory = useUserApi
void apiFactory
</script>

<template>
  <UApp>
    <div class="p-6">
      <VPageHeader title="Consumer dashboard" description="Public infra exports and components" />
      <VAnalyticsPanel title="Metrics">
        <VStatCard
          label="Records"
          :value="0"
          icon="i-lucide-table"
          integrated
        />
        <VBreakdownList label="Records by status" :items="[{ label: 'Open', value: 0 }]" />
      </VAnalyticsPanel>
      <VAdvancedGrid :data="[{ id: 1, title: 'Test' }]" :columns="[{ accessorKey: 'title', header: 'Title' }]" />
      <VEditableCell model-value="Edit me" :save="async () => {}" />
      <VSettingsSection title="Appearance">
        <VSettingsRow label="Theme">
          <VLayoutButtonThemePicker />
        </VSettingsRow>
      </VSettingsSection>
      <VEmpty description="消费者可以收到上游属性和插槽。" />
      <VForm :model-value="model" :fields="fields" />
    </div>
  </UApp>
</template>
