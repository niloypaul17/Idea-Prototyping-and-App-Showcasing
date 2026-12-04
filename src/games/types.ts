// What every game screen gets from GamePlay.tsx: the puzzle, a callback with the finished answer,
// the game's colour, and `busy` while today's answer is being sent.
export type ScreenProps<P, A> = {
  puzzle: P
  onDone: (answer: A) => void
  color: string
  busy?: boolean
}
