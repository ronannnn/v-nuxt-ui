<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  subtitle?: string
  variant?: 'centered' | 'split'
  backgroundImage?: string
  backgroundImageClass?: string
  backgroundAlt?: string
  logo?: string
  logoAlt?: string
  logoClass?: string
}>(), {
  subtitle: undefined,
  variant: 'centered',
  backgroundImage: undefined,
  backgroundImageClass: undefined,
  backgroundAlt: undefined,
  logo: undefined,
  logoAlt: undefined,
  logoClass: undefined
})
</script>

<template>
  <div
    v-if="variant === 'split'"
    class="relative grid min-h-dvh w-full bg-default lg:grid-cols-12"
  >
    <div class="relative hidden flex-col justify-between overflow-hidden bg-neutral-950 p-10 text-white lg:col-span-6 lg:flex xl:col-span-7">
      <img
        v-if="backgroundImage"
        :src="backgroundImage"
        :alt="backgroundAlt ?? title"
        class="pointer-events-none absolute inset-0 size-full object-cover object-left opacity-20"
        :class="backgroundImageClass"
      >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,color-mix(in_srgb,var(--ui-primary)_32%,transparent),transparent_55%),linear-gradient(to_bottom_right,rgba(9,9,11,0.4),rgba(9,9,11,0.92))]"
      />
      <div class="relative z-10 flex items-center gap-3">
        <img
          v-if="logo"
          :src="logo"
          :alt="logoAlt ?? title"
          class="h-8 brightness-0 invert"
          :class="logoClass"
        >
        <span
          v-else
          class="flex size-8 items-center justify-center rounded-lg bg-primary text-white"
        >
          <UIcon name="i-lucide-layers" class="size-4" />
        </span>
      </div>

      <div class="relative z-10 my-auto max-w-xl">
        <slot name="showcase">
          <h1 class="text-3xl font-semibold tracking-tight text-white">
            {{ title }}
          </h1>
          <p
            v-if="subtitle"
            class="mt-3 text-sm leading-6 text-white/70"
          >
            {{ subtitle }}
          </p>
        </slot>
      </div>

      <div class="relative z-10 flex items-center justify-between text-xs text-white/50">
        <span>V-Nuxt-UI Enterprise Admin</span>
        <span>Nuxt 4 · Nuxt UI v4</span>
      </div>
    </div>

    <div class="relative flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-6 xl:col-span-5">
      <div
        v-if="$slots['header-extra']"
        class="absolute top-5 end-5 flex items-center gap-2"
      >
        <slot name="header-extra" />
      </div>

      <div class="mx-auto w-full max-w-md space-y-6">
        <div class="space-y-1.5">
          <div class="flex items-center gap-2.5 lg:hidden">
            <img
              v-if="logo"
              :src="logo"
              :alt="logoAlt ?? title"
              class="h-8"
              :class="logoClass"
            >
          </div>
          <h2 class="text-2xl font-semibold tracking-tight text-highlighted">
            {{ title }}
          </h2>
          <p
            v-if="subtitle"
            class="text-sm text-muted"
          >
            {{ subtitle }}
          </p>
        </div>

        <slot />
      </div>
    </div>
  </div>

  <div
    v-else
    class="fixed inset-0 flex flex-col items-center justify-center px-3"
  >
    <img
      v-if="backgroundImage"
      :src="backgroundImage"
      :alt="backgroundAlt ?? title"
      class="absolute h-screen w-screen object-cover object-left opacity-8"
      :class="backgroundImageClass"
    >
    <UCard class="z-10 w-full max-w-md">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <img
            v-if="logo"
            :src="logo"
            :alt="logoAlt ?? title"
            class="h-9"
            :class="logoClass"
          >
          <div class="text-lg font-semibold text-highlighted">
            {{ title }}
          </div>
        </div>
      </template>
      <slot />
    </UCard>
  </div>
</template>
