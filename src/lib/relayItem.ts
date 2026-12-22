// Rules for what Relay Chain carries. The database enforces the same rules (relay_item_banned,
// declare_relay_item); this copy gives instant feedback while typing.
import { locale, t } from './i18n.ts'

export const MAX_ITEM_VALUE = 1500 // taka

const BANNED_EN =
  /\b(cash|money|taka|bkash|nagad|phone|mobile|iphone|laptop|tablet|passport|nid|certificate|documents?|cheque|card|medicines?|pills?|gold|jewel|jewellery|jewelry|ring|necklace|knife|weapon|alcohol|drugs?|yaba)\b/i
const BANNED_BN = /টাকা|ফোন|মোবাইল|পাসপোর্ট|ওষুধ|সোনা|গহনা|ল্যাপটপ|নগদ|কার্ড|অস্ত্র|মাদক/

export const isBannedItem = (text: string) => BANNED_EN.test(text) || BANNED_BN.test(text)

/** A plain message when the item can't be sent, or '' when it is fine. */
export function itemProblem(note: string, value: number | null): string {
  if (note.trim().length < 3) return t('Describe what you are sending.')
  if (isBannedItem(note))
    return t('Relay Chain does not carry cash, phones, documents, medicine, jewellery or similar things.')
  if (value == null || value < 0 || value > MAX_ITEM_VALUE)
    return t('Relay is for small things worth up to {v} taka.', { v: MAX_ITEM_VALUE.toLocaleString(locale()) })
  return ''
}
