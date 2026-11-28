import { computed, ref, watch, type Ref } from 'vue'

const normalize = (text: string) => text.normalize('NFKC').toLowerCase()

export function useFieldSettingsSearch(open: Ref<boolean>) {
  const search = ref('')
  const term = computed(() => normalize(search.value.trim()))
  const searching = computed(() => Boolean(term.value))

  watch(open, (value) => {
    if (!value) search.value = ''
  })

  function matches(label: string, key: string) {
    const query = term.value
    return !query || normalize(label).includes(query) || normalize(key).includes(query)
  }

  return { search, searching, matches }
}
