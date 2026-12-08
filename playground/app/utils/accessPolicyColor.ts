const POLICY_DOT_CLASSES = [
  'bg-sky-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-indigo-500',
  'bg-teal-500',
  'bg-orange-500',
  'bg-pink-500',
  'bg-lime-500',
  'bg-fuchsia-500'
] as const

export function accessPolicyDotClass(policyId?: number): string {
  if (!policyId || policyId <= 0) return POLICY_DOT_CLASSES[0]
  return POLICY_DOT_CLASSES[(policyId - 1) % POLICY_DOT_CLASSES.length] ?? POLICY_DOT_CLASSES[0]
}
