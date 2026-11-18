/** Invalidates completed or in-flight work without letting it mutate newer state. */
export function createRequestGate() {
  let generation = 0
  return {
    next: () => ++generation,
    isCurrent: (token: number) => token === generation,
    invalidate: () => {
      generation++
    }
  }
}
