// The glass inside CreateMenu.tsx, on its own so its code loads later.
import { useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu'
import { ACTIONS } from './navItems'
import { t } from '../lib/i18n'

export default function CreateGlass() {
  const navigate = useNavigate()
  return (
    <GlassDropdownMenu>
      <GlassDropdownMenuTrigger className="h-12 w-full text-[15px] font-semibold">
        <Plus aria-hidden />
        {t('Create')}
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent>
        {ACTIONS.map(({ to, label, icon: Icon }) => (
          <GlassDropdownMenuItem key={to} onSelect={() => void navigate(to)}>
            <Icon aria-hidden />
            {t(label)}
          </GlassDropdownMenuItem>
        ))}
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  )
}
