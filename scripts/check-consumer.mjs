import { mkdtemp, cp, readFile, writeFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const root = fileURLToPath(new URL('../', import.meta.url))
const work = await mkdtemp(join(tmpdir(), 'v-nuxt-ui-consumer-'))
function run(args, cwd = root) {
  const result = spawnSync('pnpm', args, { cwd, stdio: 'inherit', env: { ...process.env, CI: 'true' } })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
try {
  run(['pack', '--pack-destination', work])
  await cp(join(root, 'tests/fixtures/consumer'), join(work, 'app'), { recursive: true })
  const consumer = join(work, 'app')
  const pkg = JSON.parse(await readFile(join(consumer, 'package.json'), 'utf8'))
  pkg.dependencies['v-nuxt-ui'] = `file:${join(work, (await readdir(work)).find(name => name.endsWith('.tgz')))}`
  await writeFile(join(consumer, 'package.json'), JSON.stringify(pkg, null, 2))
  const optional = ['@vue-flow/core', '@vue-flow/background', 'monaco-editor', 'shiki', 'sql-formatter', 'exceljs']
  // The fixture pins the reviewed Nuxt UI release that provides ToggleGroup.
  await writeFile(join(consumer, 'pnpm-workspace.yaml'), `minimumReleaseAge: 4320\nminimumReleaseAgeExclude: ['@nuxt/ui@4.13.0']\nignoredOptionalDependencies:\n${optional.map(name => `  - '${name}'`).join('\n')}\nonlyBuiltDependencies:\n  - esbuild\n  - '@parcel/watcher'\n  - unrs-resolver\n`)
  run(['install', '--ignore-scripts', '--no-frozen-lockfile'], consumer)
  const requireFromPackage = createRequire(join(consumer, 'node_modules/v-nuxt-ui/package.json'))
  for (const name of ['@vue-flow/core', 'monaco-editor', 'exceljs']) {
    try {
      requireFromPackage.resolve(name)
    } catch {
      continue
    }
    throw new Error(`Fixture must not install disabled feature dependency: ${name}`)
  }
  run(['exec', 'nuxt', 'typecheck'], consumer)
  run(['exec', 'nuxt', 'build'], consumer)
  console.log(`Consumer passed with optional feature dependencies absent: ${consumer}`)
} finally {
  if (!process.env.KEEP_CONSUMER_TMP) {
    await rm(work, { recursive: true, force: true })
  }
}
