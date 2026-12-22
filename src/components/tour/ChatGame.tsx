// Three in a row and four in a row, played inside the chat. The rules are in lib/chatGames.ts.
import { BOARD, playGame, type GameKind, type Move } from '../../lib/chatGames'
import { Sheet } from '../Sheet'
import { t } from '../../lib/i18n'

export const GAME_NAME: Record<GameKind, string> = { three: 'Three in a row', four: 'Four in a row' }

export function GameCard({ id, kind, starter, moves, me, nameOf, canPlay, onMove, onAgain }: {
  id: string
  kind: GameKind
  starter: string
  moves: Move[]
  me: string
  nameOf: (id: string | null) => string
  canPlay: boolean
  onMove: (game: string, c: number) => void
  onAgain: (kind: GameKind) => void
}) {
  const { cols } = BOARD[kind]
  const g = playGame(kind, starter, moves)
  const myTurn = canPlay && !g.over && (g.turn ? g.turn === me : me !== starter)
  const who = (p: string | null) => (p === starter ? t('red') : t('yellow'))
  const status = g.winner
    ? g.winner === me ? t('You won!') : t('{name} won', { name: nameOf(g.winner) })
    : g.over ? t('Nobody won this time') : myTurn ? t('Your turn') : g.turn ? t('{name} plays next', { name: nameOf(g.turn) }) : t('Waiting for someone to play')
  return (
    <div className="chat-game">
      <p className="text-[15px] font-semibold">{t(GAME_NAME[kind])}</p>
      <div className={`chat-board is-${kind}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {g.cells.map((p, i) => {
          const c = kind === 'four' ? i % cols : i
          const place = kind === 'four' ? t('Column {n}', { n: c + 1 }) : t('Square {n}', { n: i + 1 })
          return (
            <button
              key={i}
              type="button"
              // four in a row: the whole column is one target, so the keyboard stops at its top square only
              tabIndex={kind === 'four' && i >= cols ? -1 : 0}
              disabled={!myTurn || Boolean(kind === 'four' ? g.cells[c] : p)}
              aria-label={p ? `${place}, ${who(p)}` : place}
              className={g.line.includes(i) ? 'is-line' : ''}
              onClick={() => onMove(id, c)}
            >
              {p && <span className={`chat-piece ${p === starter ? 'is-a' : 'is-b'}`} />}
            </button>
          )
        })}
      </div>
      <p className="flex items-center gap-2 text-sm" role="status">
        {(me === starter || !g.players[1] || g.players[1] === me) && <span className={`chat-piece is-key ${me === starter ? 'is-a' : 'is-b'}`} aria-hidden />} {status}
      </p>
      {g.over && canPlay && (
        <button type="button" className="chat-chip mt-1" onClick={() => onAgain(kind)}>{t('Play again')}</button>
      )}
    </div>
  )
}

export function GamePicker({ onPick, onClose }: { onPick: (k: GameKind) => void; onClose: () => void }) {
  return (
    <Sheet title={t('Play in the chat')} subtitle={t('You start. The first person to answer plays with you.')} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        {(['three', 'four'] as const).map((k) => (
          <button key={k} type="button" className="chat-setting-tile h-auto! p-3" onClick={() => onPick(k)}>
            <span className={`chat-board is-${k} is-small`} style={{ gridTemplateColumns: `repeat(${BOARD[k].cols}, minmax(0, 1fr))` }} aria-hidden>
              {Array.from({ length: BOARD[k].cols * BOARD[k].rows }, (_, i) => {
                const p = (k === 'three' ? { 0: 'a', 4: 'a', 8: 'a', 2: 'b', 3: 'b' } : { 35: 'a', 36: 'b', 37: 'a', 38: 'b', 29: 'a', 30: 'b', 31: 'a', 23: 'a' } as Record<number, string>)[i as 0]
                return <span key={i}>{p && <span className={`chat-piece is-${p}`} />}</span>
              })}
            </span>
            <span className="text-[15px] font-medium text-ink-950">{t(GAME_NAME[k])}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
