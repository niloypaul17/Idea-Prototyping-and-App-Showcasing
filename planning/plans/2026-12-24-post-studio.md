# Post studio: layouts, music, tags with both photos, places per photo (24 Dec 2026)

Owner's list: story photo layouts (own shapes) · posts with many photos and videos in more styles than Facebook, swipe when opened ·
music with search and part picker for posts and stories · tag handshakes with both profile pictures, animated · one or many places.

Decisions
- Song list is ours (`songs` table), made from Wikimedia Commons: CC0, public domain, CC BY only. Openverse allows 10 searches a day per
  network without an account, so not used. A post stores only the song id and the part; name, artist and licence come from the table, so
  nobody can attach another file or a wrong credit. The credit line is always shown (CC BY asks for it).
- Story layout = one JPEG drawn on the phone (lib/collage.ts), so filters, stickers, the AI check and old phones work as before.
- Post styles = CSS only, chosen by `extras.look`. Opened photos swipe with the browser's own scroll snap.
- Places per photo: `extras.places` (same order as the files). The database also writes them all into `extras.location`, which the live
  AI check already reads: no new function deploy needed.
- Up to 10 files, 3 of them videos. Copies share 13 MB because the check reads them in one go; originals share 60 MB.
- Tags: my handshakes are listed first with their photos; `post_social` also returns avatar and whether you shook hands.

Release order: migrations (additive) -> app -> live check with demo users -> SETUP guide -> push.
