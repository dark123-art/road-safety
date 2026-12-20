-- RoadSense: every hazard detection from every phone.
-- Run once in the Supabase SQL editor (or `supabase db push`).
create table if not exists public.detections (
  id           text primary key,
  rider_id     text not null,
  ride_id      text not null,
  at           bigint not null,          -- when it happened, ms since 1970 (phone clock)
  received_at  bigint not null,          -- when the server got it, ms (used for ?since= sync)
  type         text not null check (type in ('pothole','speed_breaker','rough_patch','bump')),
  source       text not null check (source in ('phone','test')),
  label        text check (label in ('real','false')),
  lat          double precision,
  lon          double precision,
  data         jsonb not null,           -- the full detection without the signal clip
  clip         jsonb                     -- a few seconds of sensor signal, for tuning
);

create index if not exists detections_received_at on public.detections (received_at);
create index if not exists detections_at on public.detections (at);
create index if not exists detections_rider on public.detections (rider_id);

-- Only the server (service role key) may read or write. Never put that key in the browser.
alter table public.detections enable row level security;

-- The server uses the service role key. Grant it the table explicitly
-- (needed when "Grant API access to new tables automatically" is off). Browsers get no access.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.detections to service_role;
revoke all on table public.detections from anon, authenticated;
