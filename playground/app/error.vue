<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{
  error: NuxtError
}>()

const { text } = useLibraryLocale()

const statusCode = computed(() => props.error?.statusCode || 500)

const meta = computed(() => {
  if (statusCode.value === 403) {
    return {
      title: text('暂无访问权限', 'Access denied'),
      description: text('当前演示身份未获授该资源权限，可返回工作台或在右上角切换演示视角。', 'Your current identity lacks permission for this route.')
    }
  }
  if (statusCode.value === 404) {
    return {
      title: text('页面不存在', 'Page not found'),
      description: text('请求的地址可能已迁移、删除或拼写有误。', 'The requested page could not be found.')
    }
  }
  return {
    title: text('服务暂时异常', 'Something went wrong'),
    description: props.error?.statusMessage || text('处理当前请求时发生内部错误，请稍后重试。', 'An unexpected error occurred while processing your request.')
  }
})

function goHome() {
  void clearError({ redirect: '/' })
}

function goBack() {
  if (import.meta.client && window.history.length > 1) {
    window.history.back()
  } else {
    goHome()
  }
}
</script>

<template>
  <UApp>
    <ProStatusPage
      full-height
      :status="statusCode"
      :code="`HTTP ${statusCode}`"
      :title="meta.title"
      :description="meta.description"
    >
      <template #actions>
        <UButton
          color="primary"
          icon="i-lucide-layout-dashboard"
          :label="text('返回工作台', 'Back to overview')"
          @click="goHome"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-arrow-left"
          :label="text('返回上一页', 'Go back')"
          @click="goBack"
        />
      </template>
    </ProStatusPage>
  </UApp>
</template>
