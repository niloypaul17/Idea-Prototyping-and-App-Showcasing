# 25 Dec 2026: bars, side bars, settings, fast and whole photos, story reactions

Asked by the owner on 25 Dec. Free and safe only.

## Decisions

| Asked | Chosen |
|---|---|
| Phone bottom bar | Home, Messages (with the unread number), Help, Games, Events, Profile (own photo) |
| Phone top bar | 3 bars open the side bar, community, search, bell, AI. `position: fixed` and no bounce at the ends of a page |
| Phone side bar | Only what is not on Home and not in a bar: Create, eight shortcuts, History, About, Settings, language, look |
| PC side bar | First group: Home, Messages (number), Profile (own photo). Then Community, then You. Messages leaves the top right corner |
| Two community choosers | One: the switcher in the bar. The feed follows it and only asks My community / Following / Public |
| Settings | Facebook's idea: a list in groups, one page per topic. PC: list on the left, topic on the right. Old links keep working |
| Cropped posts | Photos and videos are shown whole at their own shape; the room beside a tall photo is filled with a soft copy of it. Several photos: rows in which every photo keeps its shape. Looks the author chose (Kite, Marigold...) stay cut on purpose |
| Slow photos and videos | A small copy (`n-s.jpg`, about 0.15 MB) for the feed, for videos their first picture; the video itself loads on Play. Links are asked for once per page of posts and kept, so the browser uses what it already has |
| The + of the stories | It was big and empty. Now the + is a sun over a river: rays turn, kites rise, a boat crosses. Drawn as SVG, no files to load |
| Reactions on stories | The same 7. The author sees who gave which. Others see only their own |

## Measured before (live, phone, 10 Mbit)

First visit: video 2.4 s and 1.7 MB before Play, photo 1.3 s and 0.51 MB. Second visit: everything downloaded again.

## Steps

- [x] Bars and side bars
- [x] Settings in topics
- [x] One community chooser
- [x] Whole photos and videos
- [x] Small copies: feed-scan reads them, migration 20270111090000, app (built and tested)
- [x] Story reactions: same migration
- [x] Bangla, help texts, tests, all sizes light and dark
- [x] The + of the stories: a river scene behind it (sun with turning rays, kites, boat, waves; still with reduced motion)
- [x] Notes
- [x] Commit and push
- [x] Live, in this order: feed-scan, database, website, kb-sync (commands in planning/HANDOFF.md)

## Safety

The small copy is a file of its own, so the AI check reads it too: otherwise someone could send a good photo with a bad
small copy. That is why feed-scan goes live before the database accepts small copies.
