import 'nuxt/schema'

declare module 'nuxt/schema' {
  interface AppConfigInput {
    theme?: { radius?: number, blackAsPrimary?: boolean, font?: string, icons?: string, preset?: string }
  }
  interface AppConfig {
    theme: { radius: number, blackAsPrimary: boolean, font: string, icons: string, preset: string }
  }
}
export {}
