-- The games Edge Function runs with the server key (role service_role). In this project new tables give
-- that role no read/write rights by themselves, so name them: it saves round-by-round answers and the
-- Handshake Beat start time in game_progress, and checks game_plays for today's scored play.
grant select, insert, update on public.game_progress to service_role;
grant select on public.game_plays to service_role;
