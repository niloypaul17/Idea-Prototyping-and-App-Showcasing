import { t } from '../../lib/i18n'
// Emoji for the tour chat: a plain grid in three groups (no library, works offline).
// Tapping one adds it to the message; the parent decides where (at the caret).
const GROUPS: { name: string; list: string[] }[] = [
  {
    name: 'Smileys',
    list: ['😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤩', '🥳', '😅', '😇', '🙂', '😉', '😋', '🤔',
      '😴', '😮', '😢', '😭', '😤', '😡', '🥺', '😬', '🤗', '🤭', '🙄', '😱', '🤯', '🥶', '🥵', '🤒'],
  },
  {
    name: 'Hands and hearts',
    list: ['👍', '👎', '👏', '🙌', '🙏', '👋', '🤝', '✌️', '🤞', '👌', '💪', '👀', '❤️', '🧡', '💛', '💚',
      '💙', '🤍', '💯', '🔥', '✨', '🎉', '✅', '❌'],
  },
  {
    name: 'Travel',
    list: ['🚌', '🚆', '🚗', '🛺', '⛵', '🚢', '✈️', '🏍️', '🏞️', '🏔️', '🏖️', '🌊', '🌴', '⛺', '🌅', '🌧️',
      '☀️', '🌙', '📍', '🗺️', '🎒', '📸', '🍛', '🍵', '☕', '🥭', '🐟', '🍚', '🎫', '💸'],
  },
]

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <div className="chat-emoji-grid" role="group" aria-label={t('Emoji')}>
      {GROUPS.map((g) => (
        <div key={t(g.name)}>
          <p className="chat-emoji-head">{g.name}</p>
          <div className="grid grid-cols-8 gap-0.5">
            {g.list.map((e) => (
              <button
                key={e}
                type="button"
                className="chat-emoji"
                aria-label={t('Add {e}', { e })}
                // keep the keyboard / caret where it is
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={() => onPick(e)}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** One-tap emoji choices for chat settings. */
export const QUICK_EMOJI = ['👍', '❤️', '😂', '🔥', '🎉', '🙏', '🚌', '🏞️', '✅', '💚']
