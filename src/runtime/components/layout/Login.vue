<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'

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
  brandName?: string
  brandIcon?: string
  footerText?: string
  footerRight?: string
  embedded?: boolean
}>(), {
  subtitle: undefined,
  variant: 'centered',
  backgroundImage: undefined,
  backgroundImageClass: undefined,
  backgroundAlt: undefined,
  logo: undefined,
  logoAlt: undefined,
  logoClass: undefined,
  brandName: 'V-Nuxt-UI',
  brandIcon: 'i-lucide-layers',
  footerText: 'V-Nuxt-UI Enterprise Admin',
  footerRight: 'Nuxt 4 · Nuxt UI v4',
  embedded: false
})

const [DefineLogo, ReuseLogo] = createReusableTemplate<{ centered?: boolean }>()
</script>

<template>
  <div
    class="relative flex w-full flex-col bg-default"
    :class="embedded ? 'min-h-full flex-1' : 'min-h-dvh'"
  >
    <DefineLogo v-slot="{ centered }">
      <slot name="logo">
        <img
          v-if="logo"
          :src="logo"
          :alt="logoAlt ?? brandName ?? title"
          :class="[centered ? 'h-7 w-auto' : 'h-8 w-auto', logoClass]"
        >
        <div
          v-else
          class="flex items-center gap-2.5"
        >
          <span class="flex size-8 items-center justify-center rounded-lg bg-primary text-inverted">
            <UIcon :name="brandIcon" class="size-4" />
          </span>
          <span
            v-if="!centered"
            class="text-sm font-semibold tracking-tight text-highlighted"
          >
            {{ brandName }}
          </span>
        </div>
      </slot>
    </DefineLogo>
    <div
      v-if="$slots['header-extra']"
      class="z-20 flex flex-wrap items-center justify-end gap-1.5 px-4 pt-4 sm:absolute sm:top-5 sm:end-5 sm:p-0"
    >
      <slot name="header-extra" />
    </div>

    <!-- Split Layout -->
    <div
      v-if="variant === 'split'"
      class="grid w-full flex-1 lg:grid-cols-12"
    >
      <div class="relative hidden flex-col justify-between overflow-hidden border-e border-default bg-muted/35 p-10 dark:bg-elevated/40 lg:col-span-6 lg:flex xl:col-span-7">
        <img
          v-if="backgroundImage"
          :src="backgroundImage"
          :alt="backgroundAlt ?? title"
          class="pointer-events-none absolute inset-0 size-full object-cover object-left opacity-[0.06] dark:opacity-[0.1]"
          :class="backgroundImageClass"
        >
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,color-mix(in_srgb,var(--ui-primary)_16%,transparent),transparent_58%)]"
        />
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 bg-[radial-gradient(color-mix(in_srgb,var(--ui-border-accented)_55%,transparent)_1px,transparent_1px)] [background-size:20px_20px] opacity-40"
        />

        <!-- Dedicated Brand / Logo Slot -->
        <div class="relative z-10 flex items-center gap-3">
          <ReuseLogo />
        </div>

        <div class="relative z-10 my-auto max-w-xl">
          <slot name="showcase">
            <h1 class="text-3xl font-semibold tracking-tight text-highlighted">
              {{ title }}
            </h1>
            <p
              v-if="subtitle"
              class="mt-3 text-sm leading-6 text-muted"
            >
              {{ subtitle }}
            </p>
          </slot>
        </div>

        <div class="relative z-10 flex items-center justify-between text-xs text-muted">
          <span>{{ footerText }}</span>
          <span>{{ footerRight }}</span>
        </div>
      </div>

      <div class="relative flex flex-col justify-center bg-default px-6 py-10 sm:px-10 sm:pt-16 lg:col-span-6 xl:col-span-5">
        <div class="mx-auto w-full max-w-sm space-y-6">
          <div class="space-y-2">
            <div class="flex items-center gap-2.5 pb-1 lg:hidden">
              <ReuseLogo />
            </div>
            <h2 class="text-2xl font-semibold tracking-tight text-highlighted">
              {{ title }}
            </h2>
            <p
              v-if="subtitle"
              class="text-sm leading-5 text-muted"
            >
              {{ subtitle }}
            </p>
          </div>

          <slot />

          <div
            v-if="$slots.footer"
            class="pt-2 text-center text-xs text-muted"
          >
            <slot name="footer" />
          </div>
        </div>
      </div>
    </div>

    <!-- Centered Card Layout (Default) -->
    <div
      v-else
      class="relative flex w-full flex-1 flex-col items-center justify-center overflow-hidden bg-default px-4 py-12 sm:pt-16"
    >
      <img
        v-if="backgroundImage"
        :src="backgroundImage"
        :alt="backgroundAlt ?? title"
        class="pointer-events-none absolute inset-0 size-full object-cover object-left opacity-[0.20] dark:opacity-[0.10]"
        :class="backgroundImageClass"
      >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0"
        :style="{
          background: [
            'radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--ui-bg) 52%, transparent), transparent 62%)',
            'linear-gradient(to bottom, color-mix(in srgb, var(--ui-bg) 32%, transparent), color-mix(in srgb, var(--ui-bg) 16%, transparent) 46%, color-mix(in srgb, var(--ui-bg) 82%, transparent))'
          ].join(', ')
        }"
      />

      <div class="relative z-10 w-full max-w-[408px] space-y-4">
        <div class="overflow-hidden rounded-2xl border border-default/90 bg-default/95 shadow-md backdrop-blur-md">
          <div class="flex items-center justify-between gap-4 border-b border-default/80 bg-muted/15 px-6 py-4">
            <div class="flex shrink-0 items-center">
              <ReuseLogo :centered="true" />
            </div>
            <h2 class="truncate text-[13.5px] font-semibold tracking-tight text-highlighted">
              {{ title }}
            </h2>
          </div>

          <div class="px-6 py-6">
            <slot />
          </div>
        </div>

        <div
          v-if="$slots.footer"
          class="pt-1 text-center text-xs text-muted"
        >
          <slot name="footer" />
        </div>
      </div>
    </div>
  </div>
</template>
