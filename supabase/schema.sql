-- KPI tables for the PRD (sections 13 and 14). Run in the Supabase SQL editor (EU region).
-- No position is ever stored.

create table if not exists events (
  id bigint generated always as identity primary key,
  session_id text not null,
  type text not null,            -- question_sent | route_clicked | gps_refused
  place_id text,
  created_at timestamptz not null default now()
);

create table if not exists ai_logs (
  id bigint generated always as identity primary key,
  session_id text not null,
  model text,
  latency_ms integer,
  fallback boolean not null,
  fallback_reason text,
  attempts integer,
  input_tokens integer,
  output_tokens integer,
  candidates integer,
  created_at timestamptz not null default now()
);

-- Writes come only from the server (service role key); keep RLS on with no public policies.
alter table events enable row level security;
alter table ai_logs enable row level security;

-- Newer Supabase projects no longer grant table rights to service_role by default.
grant usage on schema public to service_role;
grant select, insert on table events, ai_logs to service_role;
grant usage, select on all sequences in schema public to service_role;

-- KPI queries
-- Golden path completion rate:
-- select count(distinct session_id) filter (where type = 'route_clicked')::float
--      / nullif(count(distinct session_id) filter (where type = 'question_sent'), 0) from events;
-- Fallback rate and latency p50 / p95:
-- select avg(fallback::int), percentile_cont(0.5) within group (order by latency_ms),
--        percentile_cont(0.95) within group (order by latency_ms) from ai_logs where not fallback or fallback_reason <> 'no_api_key';
