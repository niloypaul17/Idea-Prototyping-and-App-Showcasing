# What we collect, and why (reviewed 15 Dec 2026)

Rule: collect only what a feature needs. Everything is private to the person (and main admins for safety reports).

| Data | Why we need it | Required? | Decision |
|---|---|---|---|
| Email | Sign in, codes, safety notices | Yes | Keep |
| Name | Shown to people you help or tour with | Yes | Keep |
| Date of birth | The app is 18+ only | Yes | Keep. The rule only needs "is over 18"; storing the date lets us re-check. Possible later change: store only an over-18 flag (needs a migration and the sign-up form changed) |
| Mobile (+880) | Reaching someone in a safety problem, one account per person | Yes | Keep, private |
| City | Finds help and trips near you | Yes | Keep |
| Terms version and date | Proof of consent | Yes | Keep |
| Colour theme | Your own setting | No | Keep |
| CV | Only when you apply for a job or internship | No | Optional, private bucket, you can delete it |
| Exact location | Only while a map or "near me" feature is open | No | Asked by the browser each time; not stored except an area you pick |
| Tour chat | Messages and files | No | Locked on your phone (AES-256-GCM); server holds locked data |
| Hotel search | Area box sent to our own function, which asks OpenStreetMap; no name or account is sent | No | Cached 24 h on your phone |

Not collected: analytics, advertising IDs, contacts, payment details. No third-party script loads before or after consent.
Delete: Settings > Delete account removes the account and its data. Download: Settings > Download my data.
