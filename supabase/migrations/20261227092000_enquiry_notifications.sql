-- A new message in a to-let chat shows up in the other person's notifications (and as a phone push, which the
-- push function already sends for every notification). Adds the kind 'enquiry' and makes send_listing_message
-- write one notification for the other person in the chat.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('mention', 'everyone', 'tour', 'admin', 'enquiry'));

create or replace function public.send_listing_message(p_application uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
  v_listing uuid;
  v_title text;
  v_other uuid;
begin
  if me is null then raise exception 'Please sign in first'; end if;
  if public.is_banned(me) then raise exception 'Your account is deactivated'; end if;
  if char_length(v_body) not between 1 and 1000 then raise exception 'Write 1 to 1000 characters'; end if;
  if not public.is_enquiry_member(p_application) then raise exception 'Chat not found'; end if;
  select l.id, l.title, case when a.applicant_id = me then l.poster_id else a.applicant_id end
  into v_listing, v_title, v_other
  from public.applications a join public.listings l on l.id = a.listing_id
  where a.id = p_application and l.active;
  if v_listing is null then raise exception 'This ad is closed'; end if;
  if (select count(*) from public.application_messages
      where sender_id = me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little: 20 messages a minute at most.';
  end if;
  insert into public.application_messages (application_id, sender_id, body) values (p_application, me, v_body)
  returning id into v_id;
  if v_other is not null then
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_other, 'enquiry', left('New message about ' || v_title, 120), left(v_body, 200), '/to-let/' || v_listing);
  end if;
  return v_id;
end;
$$;
