<script setup lang="ts">
const route = useRoute()
const { desktopLinks } = useHeader()
</script>

<template>
  <UHeader
    :ui="{
      left: 'min-w-0'
    }"
    class="flex flex-col"
  >
    <template #left>
      <HeaderLogo />
    </template>

    <UNavigationMenu
      :items="desktopLinks"
      variant="link"
      content-orientation="vertical"
    />

    <template #right>
      <UTooltip
        text="Search"
        :kbds="['meta', 'K']"
      >
        <UContentSearchButton />
      </UTooltip>

      <UTooltip
        text="Open on GitHub"
        class="hidden lg:flex"
      >
        <UButton
          color="neutral"
          variant="ghost"
          to="https://github.com/ronannnn/v-nuxt-ui"
          target="_blank"
          icon="i-lucide-github"
          aria-label="GitHub"
        />
      </UTooltip>

      <ProLayoutButtonThemePicker />
    </template>

    <template #body>
      <HeaderBody />
    </template>

    <template
      v-if="route.path.startsWith('/docs/')"
      #bottom
    >
      <HeaderBottom />
    </template>
  </UHeader>
</template>
