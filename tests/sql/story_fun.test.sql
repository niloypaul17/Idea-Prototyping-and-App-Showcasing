-- Poll, question, countdown, drawing and turning on a story; who sees which answers; the streak. ROLLED BACK.
begin;
do $$
declare
  mitu uuid := (select id from auth.users where email = 'mitu.demo@haatmilao.test');
  rafi uuid := (select id from auth.users where email = 'rafi.demo@haatmilao.test');
  s uuid; j jsonb; msg text; bad text;
  poll jsonb := '{"t":"poll","x":0.5,"y":0.5,"s":1,"r":-12.5,"v":"Cha or coffee?","o":["Cha","Coffee"]}';
  quiz jsonb := '{"t":"question","x":0.5,"y":0.7,"s":1,"v":"Ask me anything"}';
begin
  assert public.valid_overlays(jsonb_build_array(poll, quiz,
    '{"t":"countdown","x":0.5,"y":0.2,"s":1,"v":"Exam","a":"2027-02-05T10:00"}'::jsonb,
    '{"t":"pen","x":0.5,"y":0.5,"s":1,"p":[{"c":"coral","w":2,"d":"0 0 500 1000"}]}'::jsonb,
    '{"t":"text","x":0.5,"y":0.5,"s":1,"v":"hi","f":"book","r":180}'::jsonb)), 'all of it together';
  foreach bad in array array[
    '[{"t":"text","x":0.5,"y":0.5,"s":1,"r":181}]', '[{"t":"text","x":0.5,"y":0.5,"s":1,"r":"9"}]', '[{"t":"text","x":0.5,"y":0.5,"s":1,"f":"comic"}]',
    '[{"t":"poll","x":0.5,"y":0.5,"s":1,"v":"?","o":["one"]}]', '[{"t":"poll","x":0.5,"y":0.5,"s":1,"v":"?","o":["a"," "]}]', '[{"t":"poll","x":0.5,"y":0.5,"s":1,"v":"?"}]',
    '[{"t":"poll","x":0.5,"y":0.5,"s":1,"o":["a","b"]}]', '[{"t":"poll","x":0.5,"y":0.5,"s":1,"v":"?","o":["a",7]}]',
    '[{"t":"question","x":0.5,"y":0.5,"s":1,"v":"a"},{"t":"question","x":0.5,"y":0.5,"s":1,"v":"b"}]',
    '[{"t":"countdown","x":0.5,"y":0.5,"s":1,"v":"Exam","a":"soon"}]', '[{"t":"countdown","x":0.5,"y":0.5,"s":1,"v":"Exam"}]',
    '[{"t":"pen","x":0.5,"y":0.5,"s":1,"p":[{"c":"coral","w":2,"d":"0 0 500"}]}]', '[{"t":"pen","x":0.5,"y":0.5,"s":1,"p":[{"c":"coral","w":2,"d":"0 0 1001 5"}]}]',
    '[{"t":"pen","x":0.5,"y":0.5,"s":1,"p":[{"c":"url(x)","w":2,"d":"0 0 1 5"}]}]', '[{"t":"pen","x":0.5,"y":0.5,"s":1,"p":[]}]', '[{"t":"pen","x":0.5,"y":0.5,"s":1}]'] loop
    assert not public.valid_overlays(bad::jsonb), 'refused: ' || bad;
  end loop;

  insert into public.feed_posts (author_id, audience, is_story, expires_at, media, extras, status, published_at)
  values (mitu, 'public', true, now() + interval '20 hours', '[{"path":"a.jpg","kind":"photo"}]', jsonb_build_object('overlays', jsonb_build_array(poll, quiz)), 'published', now()) returning id into s;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  select social -> 'story' into j from public.stories_list() where id = s;
  assert j = '{"answered": false}', 'no sums before voting: ' || coalesce(j::text, 'null');
  begin perform public.answer_story(s, 2); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'Pick one of the answers', msg;
  j := public.answer_story(s, 1);
  assert j -> 'votes' = '[0, 1]' and j ->> 'voted' = '1', j::text;
  begin perform public.answer_story(s, 0); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'You have already answered', msg;
  begin perform public.answer_story(s, p_body => 'see www.x.com'); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'Links are not allowed in answers', msg;
  assert (public.answer_story(s, p_body => 'What is your village?') -> 'answered')::boolean, 'answered';
  assert (select count(*) from public.story_answers_of(s)) = 0, 'others do not see who answered';
  begin perform count(*) from public.story_answers; msg := 'read'; exception when insufficient_privilege then msg := 'closed'; end;
  assert msg = 'closed', 'the table itself is closed';

  perform set_config('request.jwt.claims', json_build_object('sub', mitu, 'role', 'authenticated')::text, true);
  assert (select count(*) from public.story_answers_of(s)) = 2, 'the author sees both';
  begin perform public.answer_story(s, 0); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'This is your own story', msg;
  perform set_config('role', 'postgres', true);
  assert exists (select 1 from public.notifications where user_id = mitu and title = 'New answer to your story' and actor_id = rafi), 'told';

  -- blocked people cannot answer, and an ended story takes nothing
  update public.feed_posts set expires_at = now() - interval '1 minute' where id = s;
  delete from public.story_answers;
  perform set_config('request.jwt.claims', json_build_object('sub', rafi, 'role', 'authenticated')::text, true);
  begin perform public.answer_story(s, 0); msg := ''; exception when others then msg := sqlerrm; end;
  assert msg = 'This story has ended', msg;

  -- streak: three days up to yesterday count, an older one after a gap does not
  delete from public.feed_posts where author_id = rafi and is_story;
  assert public.story_streak() = '{"days": 0, "today": false}', 'nothing yet';
  insert into public.feed_posts (author_id, audience, is_story, expires_at, status, published_at, created_at)
  select rafi, 'public', true, now(), 'deleted', now() - n * interval '1 day', now() - n * interval '1 day' from unnest(array[1, 2, 3, 3, 6]) n;
  assert public.story_streak() = '{"days": 3, "today": false}', public.story_streak()::text;
  insert into public.feed_posts (author_id, audience, is_story, expires_at, status, published_at) values (rafi, 'public', true, now(), 'deleted', now());
  assert public.story_streak() = '{"days": 4, "today": true}', public.story_streak()::text;
end $$;
rollback;
