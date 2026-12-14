<script setup lang="ts">
const { text } = useLibraryLocale()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-default">
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default bg-default px-4 py-2.5">
      <div class="flex items-center gap-2.5">
        <span class="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UIcon name="i-lucide-log-in" class="size-4" />
        </span>
        <div>
          <h2 class="text-sm font-semibold text-highlighted">
            {{ text('企业级登录页', 'Enterprise login page') }}
          </h2>
          <p class="text-xs text-muted">
            {{ text('大厦实景浅底居中卡片，含独立 Logo 顶栏、工号密码校验与 4 项企业单点登录入口。', 'Building-backdrop centered enterprise card with Logo header, credential validation & 4 SSO providers.') }}
          </p>
        </div>
      </div>

      <UButton
        to="/login/pwd"
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-external-link"
        :label="text('全屏打开', 'Open full page')"
      />
    </div>

    <ProScrollArea
      class="min-h-0 flex-1"
      viewport-class="bg-default [&>div]:!flex [&>div]:min-h-full [&>div]:flex-col"
      :enable-horizontal="false"
    >
      <AuthLoginExperience embedded />
    </ProScrollArea>
  </div>
</template>
