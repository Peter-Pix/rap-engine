-- 4RAP Sentinel — privátní evidence důkazů a verzí faktů.
-- Schéma běží na existujícím Supabase projektu (nsfycxntydcutavekocl), schema `sentinel`.
-- DDL se aplikuje přes Supabase Management API (archiv_app nemá CREATE).
-- Každý příkaz zvlášť: API bere jen první statement.

create schema if not exists sentinel;

create table sentinel.source_registry (
  source_id text primary key,
  domain text not null,
  owner text,
  allowed_fact_types text[] not null default '{}',
  upstream_family text,
  retrieval_method text,
  retention_rules text,
  status text not null default 'proposed',
  created_at timestamptz not null default now()
);

create table sentinel.source_snapshot (
  snapshot_id uuid primary key default gen_random_uuid(),
  source_id text not null references sentinel.source_registry(source_id),
  url text not null,
  external_id text,
  retrieved_at timestamptz not null,
  doc_published_at text,
  content_hash text not null,
  adapter_version text not null default 'pilot-1',
  evidence_ref text,
  retention_ok boolean not null default true
);

create table sentinel.observation (
  observation_id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references sentinel.source_snapshot(snapshot_id),
  json_pointer text,
  selector text,
  media_ref text,
  value_excerpt text not null,
  excerpt_hash text not null,
  collector text not null,
  run_id text,
  created_at timestamptz not null default now()
);

create table sentinel.identity (
  identity_id text primary key,
  kind text not null,
  external_system text not null,
  external_id text not null,
  object_type text not null,
  decision text not null default 'proposed',
  created_at timestamptz not null default now(),
  unique (external_system, external_id)
);

create table sentinel.fact_version (
  fact_id text not null,
  version int not null default 1,
  subject text not null,
  predicate text not null,
  value text,
  target_id text,
  value_type text not null,
  role text,
  edition text,
  valid_from date,
  valid_to date,
  date_precision text,
  risk text not null default 'standard',
  original_value text,
  content_hash text not null,
  status text not null default 'collected',
  created_at timestamptz not null default now(),
  primary key (fact_id, version)
);

create table sentinel.fact_evidence (
  fact_id text not null,
  version int not null,
  observation_id uuid not null references sentinel.observation(observation_id),
  relation text not null default 'supports' check (relation in ('supports','contradicts')),
  transformation text,
  primary key (fact_id, version, observation_id)
);

create table sentinel.decision (
  decision_id uuid primary key default gen_random_uuid(),
  fact_id text not null,
  version int not null,
  decision text not null check (decision in ('approve','reject','revoke','request_evidence','merge')),
  decided_by text not null,
  reason text,
  policy_version text,
  reviewed_hash text not null,
  decided_at timestamptz not null default now()
);

create table sentinel.review_case (
  case_id text primary key,
  queue text not null,
  priority int not null default 3,
  owner text,
  due_date date,
  history jsonb not null default '[]',
  dependents text[] not null default '{}',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table sentinel.run (
  run_id text primary key,
  kind text not null,
  provider text,
  started_at timestamptz not null,
  finished_at timestamptz,
  coverage jsonb not null default '{}',
  errors jsonb not null default '[]',
  cursor jsonb not null default '{}',
  ok boolean
);

grant usage on schema sentinel to archiv_app;
grant select, insert, update, delete on all tables in schema sentinel to archiv_app;
alter default privileges in schema sentinel grant select, insert, update, delete on tables to archiv_app;
