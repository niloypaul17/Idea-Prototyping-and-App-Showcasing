# When Haatmilao grows

Measured on 28 Dec 2026: database 26 MB, files 1.2 MB, 10 demo people. Everything runs on free plans.

## The walls, and when to pay

The limits come from the suppliers' pages and from articles (Dec 2026). Look at the pricing page again before a decision.

| What | Free wall | Look closer at | What to do first (free) | Then |
| --- | --- | --- | --- | --- |
| Database (Supabase) | 500 MB | 350 MB | Delete old notifications and months of the AI log | Supabase Pro, about $25 a month |
| Files (Supabase) | 1 GB | 900 MB: the app itself refuses new big files then (Admin > Storage) | Ask people to delete old videos | Supabase Pro (100 GB) |
| Data sent out (Supabase) | 5 GB a month | 4 GB. One 25 MB video watched 200 times is 5 GB, so this wall comes first | Smaller copies are played first already | Supabase Pro |
| People who sign in | 50,000 a month | 40,000 | | Supabase Pro |
| Function calls | 500,000 a month (one source) | 400,000 | | Supabase Pro |
| Website (Vercel) | Free plan is for non-commercial use | The day there are ads or fees | Move to Cloudflare (open decision) | Vercel Pro |
| AI (Gemini, Groq) | Free daily limits | When posts wait for the check for hours | The queue tries again later by itself | A paid key |

The website and the functions get more machines by themselves. The database does not: it is one small computer.

## What was done so that it lasts

- Lists read the newest rows by date and ask for more by date, never "page 7".
- With 50,000 made-up posts on a test database the public feed took 1,654 ms. With the index `feed_posts_newest` it takes 19 ms.
  "Following" and "Handshakes" take about 0.2 s there: they look through posts until ten fit. Later step, at about 50,000 real
  posts: start from the people one follows instead of from the posts.
- Every table a person can add to has a limit an hour and a day, held by the database (`at_most`). The test
  `tests/sql/server_checks.test.sql` fails when a new table has none.
- Slow work (pushes, AI checks of big files) waits in the table `jobs`.
- The app shares equal reads, keeps lists on the device and draws only what is near the screen.

## Parts by month (partitions)

`ai_requests` lies in one part a month, in the schema `private`. A timer makes the parts for the next two months every night;
what fits no month lands in `ai_requests_rest`. Deleting an old month is one step: `drop table private.ai_requests_2026_12`.
Next candidates: `notifications`, then `tour_messages`, each at about 5 million rows. Not `feed_posts`: reactions and comments
point to it by its id alone, and a table in parts needs the date in its key.

## Copies of the database for reading (read replicas)

Only on paid plans, so not built. What we use instead: the lists kept on the device, the shared reads and the indexes. Worth
paying for when the database is busy above 70 % most of the day and the slow part is reading.

## Is it up?

`https://haatmilao.vercel.app/api/health` answers 200 when the website and the database answer, and 503 when the database does
not. A free UptimeRobot account can ask it every 5 minutes and push to a phone. Sources disagree about business use of its free
plan, so read its terms before there are ads or fees. The question also reaches the database, so the free project should not fall
asleep after 7 quiet days.
