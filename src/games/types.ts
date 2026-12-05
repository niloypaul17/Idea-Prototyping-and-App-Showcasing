// What every game screen gets from GamePlay.tsx: the puzzle, a callback with the finished answer,
// the game's colour, and `busy` while today's answer is being sent.
// Anti-cheat (owner, 6 Dec): `reveal` saves one round's answer on the server and returns what to show
// (Safe or Not?, How Far?); `onStart` tells the server a scored Handshake Beat play begins.
export type ScreenProps<P, A> = {
  puzzle: P
  onDone: (answer: A) => void
  color: string
  busy?: boolean
  reveal?: (index: number, answer: unknown) => Promise<unknown>
  onStart?: () => Promise<void>
}
