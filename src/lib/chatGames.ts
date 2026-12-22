// Two small games inside a chat: three in a row (3 x 3) and four in a row (7 x 6, pieces fall down).
// The game is one chat message; every move is a hidden locked message. Each phone replays the moves in the
// order the server got them and skips the ones that are not allowed, so everyone sees the same board and
// nobody can cheat by sending odd moves. No React (tested in tests/privateChat.test.ts).

export type GameKind = 'three' | 'four'
export const BOARD = {
  three: { cols: 3, rows: 3, need: 3 },
  four: { cols: 7, rows: 6, need: 4 },
} as const

export type Move = { by: string; c: number } // c: the square (three) or the column (four)
export type Game = {
  cells: (string | null)[] // whose piece, row by row from the top
  players: [string, string | null] // who started it, and the first other person who moved
  turn: string | null // null = anyone but the starter (or the game is over)
  winner: string | null
  line: number[] // the winning squares
  over: boolean
}

export function playGame(kind: GameKind, starter: string, moves: Move[]): Game {
  const { cols, rows } = BOARD[kind]
  const g: Game = { cells: Array(cols * rows).fill(null), players: [starter, null], turn: starter, winner: null, line: [], over: false }
  for (const m of moves) {
    if (g.over || !Number.isInteger(m.c)) continue
    if (g.turn ? m.by !== g.turn : m.by === starter) continue // not your turn
    let at = m.c
    if (kind === 'four') {
      if (m.c < 0 || m.c >= cols) continue
      at = -1
      for (let r = rows - 1; r >= 0 && at < 0; r--) if (!g.cells[r * cols + m.c]) at = r * cols + m.c
    }
    if (at < 0 || at >= g.cells.length || g.cells[at]) continue // full column or taken square
    g.cells[at] = m.by
    if (m.by !== starter) g.players[1] = m.by
    g.line = winLine(kind, g.cells, at)
    g.winner = g.line.length ? m.by : null
    g.over = Boolean(g.winner) || g.cells.every(Boolean)
    g.turn = g.over ? null : m.by === starter ? g.players[1] : starter
  }
  return g
}

function winLine(kind: GameKind, cells: Game['cells'], at: number): number[] {
  const { cols, rows, need } = BOARD[kind]
  const [row, col] = [Math.floor(at / cols), at % cols]
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [at]
    for (const s of [1, -1])
      for (let r = row + dr * s, c = col + dc * s; r >= 0 && r < rows && c >= 0 && c < cols && cells[r * cols + c] === cells[at]; r += dr * s, c += dc * s)
        line.push(r * cols + c)
    if (line.length >= need) return line
  }
  return []
}
