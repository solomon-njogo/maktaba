-- Bootstrap schema for Maktaba Neon Postgres.
-- Apply with the direct (unpooled) URL:
--   node scripts/db-migrate.mjs

create table if not exists app_meta (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into app_meta (key, value)
values ('schema_version', '1')
on conflict (key) do update
set value = excluded.value,
    updated_at = now();
