create table if not exists public.saved_plans (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  title text not null check (pg_catalog.char_length(title) between 1 and 80),
  inputs jsonb not null,
  created_at timestamptz not null default pg_catalog.now()
);

alter table public.saved_plans enable row level security;
revoke all on table public.saved_plans from public, anon, authenticated;

create or replace function public.create_saved_plan(p_title text, p_inputs jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_title text := pg_catalog.btrim(p_title);
  v_roof numeric;
  v_runoff numeric;
  v_people numeric;
  v_per_person numeric;
begin
  if v_title is null or pg_catalog.char_length(v_title) not between 1 and 80 then
    raise exception 'Plan name must be between 1 and 80 characters';
  end if;
  if p_inputs is null
    or pg_catalog.jsonb_typeof(p_inputs) is distinct from 'object'
    or pg_catalog.octet_length(p_inputs::text) > 20000 then
    raise exception 'Plan inputs are invalid';
  end if;
  if pg_catalog.jsonb_typeof(p_inputs->'roof') is distinct from 'number'
    or pg_catalog.jsonb_typeof(p_inputs->'runoff') is distinct from 'number'
    or pg_catalog.jsonb_typeof(p_inputs->'people') is distinct from 'number'
    or pg_catalog.jsonb_typeof(p_inputs->'perPerson') is distinct from 'number'
    or pg_catalog.jsonb_typeof(p_inputs->'rainfall') is distinct from 'array' then
    raise exception 'Plan inputs are incomplete';
  end if;
  if pg_catalog.jsonb_array_length(p_inputs->'rainfall') <> 12 then
    raise exception 'Exactly 12 monthly rainfall values are required';
  end if;

  v_roof := (p_inputs->>'roof')::numeric;
  v_runoff := (p_inputs->>'runoff')::numeric;
  v_people := (p_inputs->>'people')::numeric;
  v_per_person := (p_inputs->>'perPerson')::numeric;
  if v_roof not between 1 and 100000
    or v_runoff not between 0.1 and 1
    or v_people not between 1 and 30
    or v_per_person not between 1 and 1000 then
    raise exception 'Plan values are outside the allowed ranges';
  end if;
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_inputs->'rainfall') as rainfall(value)
    where pg_catalog.jsonb_typeof(rainfall.value) is distinct from 'number'
  ) then
    raise exception 'Rainfall values must be numeric';
  end if;
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_inputs->'rainfall') as rainfall(value)
    where (rainfall.value::text)::numeric not between 0 and 2000
  ) then
    raise exception 'Rainfall values must be between 0 and 2000 mm';
  end if;

  insert into public.saved_plans (title, inputs)
  values (v_title, p_inputs)
  returning id into v_id;

  return pg_catalog.jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.get_saved_plan(p_share_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'id', plan.id,
    'title', plan.title,
    'inputs', plan.inputs,
    'createdAt', plan.created_at
  )
  from public.saved_plans as plan
  where plan.id = p_share_id
  limit 1
$$;

revoke all on function public.create_saved_plan(text, jsonb) from public, anon, authenticated;
revoke all on function public.get_saved_plan(uuid) from public, anon, authenticated;
grant execute on function public.create_saved_plan(text, jsonb) to anon;
grant execute on function public.get_saved_plan(uuid) to anon;
