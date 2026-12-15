-- Orange is the colour theme now (owner, 15 Dec). New accounts get 'orange', and accounts still on the old
-- default 'green' move to orange. (We cannot tell an old default from a deliberate green, so everyone moves once;
-- green stays a choice in Settings > Appearance.)
alter table public.profile_private alter column theme set default 'orange';
update public.profile_private set theme = 'orange' where theme = 'green';
