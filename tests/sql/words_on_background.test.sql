-- Words on a background, and longer words on a story (migration 20270118090000). ROLLED BACK.
begin;
do $$
declare
  long jsonb := jsonb_build_array(jsonb_build_object('t', 'text', 'x', 0.5, 'y', 0.5, 's', 1, 'v', repeat('a', 280)));
begin
  assert public.clean_studio('{"paper": "rickshaw"}', 0) = '{"paper": "rickshaw"}', 'a drawing';
  assert public.clean_studio('{"paper": "#0b6f65"}', 0) = '{"paper": "#0b6f65"}', 'a colour';
  assert public.clean_studio('{"paper": "photo", "mute": true, "fit": "whole"}', 1) = '{"paper": "photo", "mute": true, "fit": "whole"}', 'with the rest';
  assert public.clean_studio('{"paper": "url(x)"}', 0) = '{}' and public.clean_studio('{"paper": "#0B6F65;x"}', 0) = '{}' and public.clean_studio('{"paper": ["rain"]}', 0) = '{}', 'anything else is dropped';
  assert public.valid_overlays(long), '280 letters on a story';
  assert not public.valid_overlays(jsonb_set(long, '{0,v}', to_jsonb(repeat('a', 281)))), 'not 281';
  assert not public.valid_overlays(jsonb_set(long, '{0,t}', '"location"')), 'a place stays short';
  assert not has_function_privilege('authenticated', 'public.clean_studio(jsonb, integer)', 'execute'), 'not for the app';
end $$;
rollback;
