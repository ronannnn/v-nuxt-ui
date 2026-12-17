<script setup lang="ts">
import { ref } from 'vue'
import * as z from 'zod'
import type { FormTemplateProps } from 'v-nuxt-ui/types'
import { createAccessBffAdapter } from 'v-nuxt-ui/access'
import { createInfraClient, createDirtyPatch } from 'v-nuxt-ui/infra'
import type { QueryRequest } from 'v-nuxt-ui/infra'

const request: QueryRequest = { filter: { field: 'title', op: 'contains', value: 'test' }, page: { size: 10 } }
const source = createInfraClient({ baseURL: '/api' }).resource<{ id: number, version: number, title: string }>('/items', 'items')
const accessAdapter = createAccessBffAdapter({ client: createInfraClient({ baseURL: '/api/access' }) })
const patch = createDirtyPatch({ enabled: true }, { enabled: false }, ['enabled'])
void request
void patch

const model = ref({ title: '' })
const fields: FormTemplateProps<typeof model.value>['fields'] = [{ name: 'title', label: '标题', type: 'input', zodType: z.string().min(1) }]
</script>

<template>
  <UApp>
    <div class="p-6">
      <UPageHeader title="Consumer dashboard" description="Public infra exports and components" />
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
      <VResourceTable
        :source="source"
        :columns="[{ accessorKey: 'title', header: 'Title' }]"
        :bulk-menu-items="rows => [{ label: `Selected: ${rows.map(row => row.title).join(', ')}` }]"
        settings-key="items"
        title="Items"
      >
        <template #title-cell="{ row }">
          <VTableCellText :text="row.original.title" />
        </template>
      </VResourceTable>
      <VEditableCell model-value="Edit me" :save="async () => {}" />
      <VSettingsSection title="Appearance">
        <VSettingsRow label="Theme">
          <VLayoutButtonThemePicker />
        </VSettingsRow>
      </VSettingsSection>
      <UEmpty description="消费者可以收到上游属性和插槽。" />
      <VForm :model-value="model" :fields="fields" />
      <VAccessCatalog :adapter="accessAdapter" />
      <VAccessPolicies :adapter="accessAdapter" />
      <VAccessGrants :adapter="accessAdapter" />
    </div>
  </UApp>
</template>
