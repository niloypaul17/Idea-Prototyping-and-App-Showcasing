-- The Edge Functions' role gets no rights on tables by itself in this project. These were missing, and the calls failed
-- without a sound: the old "push" function could never read a notification, so none was ever sent.
grant select on public.notifications, public.push_subscriptions to service_role;
grant update (pushed_at) on public.notifications to service_role;
grant delete on public.push_subscriptions to service_role;
grant insert on public.ai_requests to service_role; -- ai-writer: its daily numbers
grant select (id, author_id, status, reject_reason) on public.feed_posts to service_role; -- feed-scan: "is it checked already?"
