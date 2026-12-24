// Ask the first model. When it fails, or has not answered after `patience` ms, the next one is asked too: the first good
// answer wins. When all have failed: the last error.
export function firstAnswer<M, T>(models: readonly M[], ask: (m: M) => Promise<T>, patience: number): Promise<T> {
  return new Promise((win, lose) => {
    let next = 0, open = 0, over = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = () => {
      clearTimeout(timer)
      if (over || next === models.length) return
      open++
      timer = setTimeout(start, patience)
      ask(models[next++]).then(
        (v) => {
          over = true
          clearTimeout(timer)
          win(v)
        },
        (e) => {
          open--
          start()
          if (!open) lose(e)
        },
      )
    }
    start()
  })
}
