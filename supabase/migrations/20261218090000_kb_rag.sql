-- Knowledge base for Haatmilao AI (RAG): short chunks of how the app works, with a vector
-- (Gemini embedding, 768 numbers) and a keyword index as the fallback. Free: pgvector is part of
-- Supabase, and the embeddings come from the Gemini free tier. Chunks come only from
-- supabase/kb/*.md through the admin-only kb-sync function. Nobody reads the table directly.
create extension if not exists vector with schema extensions;

create table public.kb_chunks (
  id text primary key,
  source text not null,
  title text not null,
  body text not null check (char_length(body) <= 1500),
  hash text not null,
  embedding extensions.vector(768),
  tsv tsvector generated always as (to_tsvector('simple', title || ' ' || body)) stored,
  updated_at timestamptz not null default now()
);
create index kb_chunks_tsv on public.kb_chunks using gin (tsv);
create index kb_chunks_embedding on public.kb_chunks using hnsw (embedding extensions.vector_cosine_ops);
alter table public.kb_chunks enable row level security;
-- no policies: read only through match_kb, written only by kb_upsert (service role)

-- The best chunks for a question: by meaning when there is an embedding, by keywords when not.
create function public.match_kb(p_embedding extensions.vector(768) default null, p_query text default '', p_k integer default 4)
returns table (id text, title text, body text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_k < 1 or p_k > 8 then p_k := 4; end if;
  if p_embedding is not null then
    return query
      select c.id, c.title, c.body from public.kb_chunks c
      where c.embedding is not null
      order by c.embedding operator(extensions.<=>) p_embedding
      limit p_k;
  else
    return query
      select c.id, c.title, c.body from public.kb_chunks c
      where c.tsv @@ websearch_to_tsquery('simple', left(coalesce(p_query, ''), 200))
      order by ts_rank(c.tsv, websearch_to_tsquery('simple', left(coalesce(p_query, ''), 200))) desc
      limit p_k;
  end if;
end;
$$;

create function public.kb_hashes()
returns table (id text, hash text, has_vector boolean) language sql stable security definer set search_path = '' as $$
  select c.id, c.hash, c.embedding is not null from public.kb_chunks c;
$$;

-- p_row: {id, source, title, body, hash, embedding: "[0.1, ...]" or null}
create function public.kb_upsert(p_row jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.kb_chunks (id, source, title, body, hash, embedding, updated_at)
  values (
    p_row ->> 'id', p_row ->> 'source', p_row ->> 'title', p_row ->> 'body', p_row ->> 'hash',
    (p_row ->> 'embedding')::extensions.vector(768), now()
  )
  on conflict (id) do update set
    source = excluded.source, title = excluded.title, body = excluded.body, hash = excluded.hash,
    embedding = excluded.embedding, updated_at = now();
end;
$$;

create function public.kb_keep_only(p_ids text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.kb_chunks where not (id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.match_kb(extensions.vector, text, integer) from public, anon;
revoke execute on function public.kb_hashes() from public, anon, authenticated;
revoke execute on function public.kb_upsert(jsonb) from public, anon, authenticated;
revoke execute on function public.kb_keep_only(text[]) from public, anon, authenticated;
grant execute on function public.match_kb(extensions.vector, text, integer) to authenticated;
grant execute on function public.kb_hashes() to service_role;
grant execute on function public.kb_upsert(jsonb) to service_role;
grant execute on function public.kb_keep_only(text[]) to service_role;
