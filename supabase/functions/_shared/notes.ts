// The sentences of notifications, in Bangla. The database writes them in English; the app (src/lib/dbText.ts) and the
// push messages to phones (functions/worker) both translate them with this one list.
// {name} and {title} are people's and events' own words and stay as they are; {n} is a number.

export const NOTE_TEMPLATES: Record<string, string> = {
  // the longer ones first: "{name} reacted" would also fit "Mitu and 3 others reacted"
  '{name} and 1 other reacted to your post.': '{name} এবং আরও ১ জন আপনার পোস্টে রিঅ্যাক্ট করেছেন।',
  '{name} and {n} others reacted to your post.': '{name} এবং আরও {n} জন আপনার পোস্টে রিঅ্যাক্ট করেছেন।',
  '{name} and 1 other reacted to your story.': '{name} এবং আরও ১ জন আপনার স্টোরিতে রিঅ্যাক্ট করেছেন।',
  '{name} and {n} others reacted to your story.': '{name} এবং আরও {n} জন আপনার স্টোরিতে রিঅ্যাক্ট করেছেন।',
  '{name} also commented on a post you wrote under.': 'আপনি যে পোস্টে মন্তব্য করেছিলেন, {name} সেখানে মন্তব্য করেছেন।',
  '{name} shook hands with you.': '{name} আপনার সঙ্গে হাত মিলিয়েছেন।',
  '{name} lets you follow them.': '{name} আপনাকে অনুসরণের অনুমতি দিয়েছেন।',
  'Tomorrow: {title}': 'আগামীকাল: {title}',
  'In 1 hour: {title}': '১ ঘণ্টা পরে: {title}',
  'Cancelled: {title}': 'বাতিল: {title}',
  'Tour cancelled: {title}': 'বাতিল: {title}',
  'You are now the admin of {title}': 'আপনি এখন "{title}"-এর অ্যাডমিন',
  'You were added to {title}.': 'আপনাকে "{title}"-এ নেওয়া হয়েছে।',
  'New message about {title}': '"{title}" নিয়ে নতুন মেসেজ',
  '{name} wrote to everyone in {title}': '{name} "{title}"-এ সবাইকে লিখেছেন',
  '{name} mentioned you in {title}': '{name} "{title}"-এ আপনার নাম নিয়েছেন',
  'The admin of {title} said no. You can ask again after 24 hours.': '"{title}"-এর অ্যাডমিন না বলেছেন। ২৪ ঘণ্টা পর আবার অনুরোধ করতে পারবেন।',
  'The admin of {title} said no.': '"{title}"-এর অ্যাডমিন না বলেছেন।',
  '{name} wants to join {title}.': '{name} "{title}"-এ যোগ দিতে চান।',
  '{name} tagged you.': '{name} আপনাকে ট্যাগ করেছেন।',
  '{name} wants to follow you.': '{name} আপনাকে অনুসরণ করতে চান।',
  '{name} wants to shake hands.': '{name} হাত মেলাতে চান।',
  '{name} reacted to your post.': '{name} আপনার পোস্টে রিঅ্যাক্ট করেছেন।',
  '{name} reacted to your story.': '{name} আপনার স্টোরিতে রিঅ্যাক্ট করেছেন।',
  '{name} follows you.': '{name} আপনাকে অনুসরণ করছেন।',
  '{n} % of the free room for files is used.': 'ফাইলের বিনামূল্যের জায়গার {n}% ব্যবহার হয়েছে।',
  '{name} shared your post.': '{name} আপনার পোস্ট শেয়ার করেছেন।',
}

export const NOTE_TITLES: Record<string, string> = {
  'Is calling you': 'আপনাকে কল করছেন',
  'New reply': 'নতুন উত্তর',
  'Missed call': 'মিসড কল',
  'Someone will help you': 'একজন আপনাকে সাহায্য করবেন',
  'Someone took your offer': 'একজন আপনার প্রস্তাব নিয়েছেন',
  'Your helper stepped back': 'আপনার সাহায্যকারী সরে গেছেন',
  'They stepped back': 'তিনি সরে গেছেন',
  'This was cancelled': 'এটি বাতিল হয়েছে',
  'Help finished': 'সাহায্য শেষ হয়েছে',
  'New application': 'নতুন আবেদন',
  'New enquiry': 'নতুন প্রশ্ন এসেছে',
  'You are on the shortlist': 'আপনি বাছাই তালিকায় আছেন',
  'Not this time': 'এবার হলো না',
  'Handshake accepted': 'হাত মেলানোর অনুরোধ গ্রহণ করেছেন',
  'Follow accepted': 'অনুসরণের অনুরোধ গ্রহণ করেছেন',
  'Your game is live': 'আপনার গেম চালু হয়েছে',
  'Your game was turned down': 'আপনার গেম নেওয়া হয়নি',
  'Notifications work': 'নোটিফিকেশন কাজ করছে',
  'This is the test you asked for.': 'আপনি যে পরীক্ষা চেয়েছিলেন, এটি সেটি।',
  'New reaction': 'নতুন রিঅ্যাকশন',
  'New comment on your post': 'আপনার পোস্টে নতুন মন্তব্য',
  'Your post was shared': 'আপনার পোস্ট শেয়ার হয়েছে',
  'New follower': 'নতুন অনুসারী',
  'Follow request': 'অনুসরণের অনুরোধ',
  'Handshake request': 'হাত মেলানোর অনুরোধ',
  'You were tagged': 'আপনাকে ট্যাগ করা হয়েছে',
  'Your post is up': 'আপনার পোস্ট চালু হয়েছে',
  'Your story is up': 'আপনার স্টোরি চালু হয়েছে',
  'Your post is not allowed': 'আপনার পোস্ট নেওয়া যায়নি',
  'Your story is not allowed': 'আপনার স্টোরি নেওয়া যায়নি',
  'Your post is blurred now': 'আপনার পোস্ট এখন ঝাপসা দেখাচ্ছে',
  'Your story is blurred now': 'আপনার স্টোরি এখন ঝাপসা দেখাচ্ছে',
  'Others see it after a tap.': 'অন্যরা ট্যাপ করলে দেখতে পাবেন।',
  'Haatmilao AI checked it.': 'হাতমিলাও এআই এটি যাচাই করেছে।',
  'Storage is getting full': 'ফাইলের জায়গা ফুরিয়ে আসছে',
  'You are in': 'আপনি যোগ দিয়েছেন',
  'New answer to your story': 'আপনার স্টোরিতে নতুন উত্তর',
  'Join request': 'যোগ দেওয়ার অনুরোধ',
  'New message': 'নতুন মেসেজ',
  'Sent a photo': 'একটি ছবি পাঠিয়েছেন',
  'Sent a voice note': 'একটি ভয়েস নোট পাঠিয়েছেন',
  'Sent a file': 'একটি ফাইল পাঠিয়েছেন',
  'The admin cancelled this event.': 'অ্যাডমিন আয়োজনটি বাতিল করেছেন।',
  'The last admin left, so the group is yours now.': 'আগের অ্যাডমিন চলে গেছেন, তাই দলটি এখন আপনার হাতে।',
}

/** Which template a sentence was made from, and what was filled in. One-letter names are numbers. */
export function matchTemplate(s: string, list: string[]): [string, Record<string, string>] | null {
  for (const key of list) {
    const names = [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
    const re = new RegExp('^' + key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, k) => (k.length === 1 ? '(\\d+)' : '(.+?)')) + '$', 's')
    const m = re.exec(s)
    if (m) return [key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]]))]
  }
  return null
}

/** A notification's line in Bangla, for a push message. What is not in the lists (a name, a comment) stays as it is. */
export function noteInBangla(s: string): string {
  const m = matchTemplate(s, Object.keys(NOTE_TEMPLATES))
  if (!m) return NOTE_TITLES[s] ?? s
  return NOTE_TEMPLATES[m[0]].replace(/\{(\w+)\}/g, (_, k: string) => (k.length === 1 ? m[1][k].replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : m[1][k]))
}
