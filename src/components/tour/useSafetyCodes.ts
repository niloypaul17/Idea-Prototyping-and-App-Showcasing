// Safety codes: the same code on two phones = the chat key went to the right person. One per person, from their
// newest phone (the recovery code's own key is not a phone, so it is left out).
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { safetyCode } from '../../lib/e2ee'

export function useSafetyCodes(users: string[]) {
  const [codes, setCodes] = useState<Record<string, string>>({})
  const key = users.join()
  useEffect(() => {
    let live = true
    void supabase
      .from('device_keys')
      .select('user_id, public_key, created_at')
      .in('user_id', key.split(','))
      .eq('is_backup', false)
      .order('created_at', { ascending: false })
      .then(async ({ data }) => {
        const out: Record<string, string> = {}
        for (const d of data ?? []) if (!out[d.user_id]) out[d.user_id] = await safetyCode(d.public_key)
        if (live) setCodes(out)
      })
    return () => {
      live = false
    }
  }, [key])
  return codes
}
