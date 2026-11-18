import { z } from 'zod'
import { requestAccessActor, requireAccessManagement, requireAccess, tableAllowed } from '../../utils/access'

const schema = z.object({
  version: z.number().int().positive(), enabled: z.boolean(),
  recipients: z.string().max(2000).refine((value) => {
    const emails = value.split(/[,;\n]/).map(v => v.trim()).filter(Boolean)
    return emails.length > 0 && emails.length <= 20 && emails.every(v => z.email().safeParse(v).success)
  }),
  health: z.boolean(), sync: z.boolean(), circuit: z.boolean(), queue: z.boolean(), toolChange: z.boolean(), recovery: z.boolean(),
  queueSeconds: z.number().int().min(5).max(86400), repeatSeconds: z.number().int().min(60).max(604800), recoverySeconds: z.number().int().min(0).max(86400)
}).strict()
let settings: z.infer<typeof schema> = { version: 1, enabled: false, recipients: 'admin@example.com', health: true, sync: true, circuit: true, queue: false, toolChange: false, recovery: true, queueSeconds: 60, repeatSeconds: 3600, recoverySeconds: 60 }

export default defineEventHandler(async (event) => {
  const actor = requestAccessActor(event)
  requireAccessManagement(actor)
  if (event.method === 'GET') return { data: settings }
  requireAccess(tableAllowed(actor, 'policies', 'edit'), '需要管理员权限修改邮件配置')
  if (event.method === 'PUT') {
    const parsed = schema.safeParse(await readBody(event))
    if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid mail settings', data: parsed.error.flatten() })
    if (parsed.data.version !== settings.version) throw createError({ statusCode: 409, statusMessage: 'Settings changed; reload before saving' })
    settings = { ...parsed.data, version: settings.version + 1 }
    return { data: settings }
  }
  if (event.method === 'POST') {
    if (!settings.enabled) throw createError({ statusCode: 400, statusMessage: 'Enable and save email alerts first' })
    return { data: settings, mock: true, sent: false }
  }
  throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
})
