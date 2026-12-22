// "Create": one glass button that opens into the things you can make (ACTIONS in navItems.ts). In the left bar on
// computers and in the side bar on phones. The glass part is downloaded after the page is on screen.
import { lazy, Suspense } from 'react'
import { Plus } from 'lucide-react'
import { prepareGlass } from '../lib/prepareGlass'
import { t } from '../lib/i18n'

const CreateGlass = lazy(() => prepareGlass().then(() => import('./CreateGlass')))

export function CreateMenu() {
  return (
    <Suspense
      fallback={
        <div className="flex h-12 items-center justify-center gap-2 text-[15px] font-semibold text-ink-950" aria-hidden>
          <Plus size={18} /> {t('Create')}
        </div>
      }
    >
      <CreateGlass />
    </Suspense>
  )
}
