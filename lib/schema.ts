export const SCHEMA = `
create extension if not exists btree_gist;

create table if not exists users (
  id integer generated always as identity primary key,
  email text not null unique check (email = lower(email)),
  name text not null,
  phone text not null default '',
  password_hash text not null,
  role text not null default 'player' check (role in ('player','admin')),
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id integer not null references users on delete cascade,
  expires_at timestamptz not null
);

create table if not exists password_resets (
  token_hash text primary key,
  user_id integer not null references users on delete cascade,
  expires_at timestamptz not null
);

create table if not exists attempts (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists attempts_key on attempts (key, at);

create table if not exists courts (
  id integer generated always as identity primary key,
  name text not null,
  active boolean not null default true
);

create table if not exists settings (
  id integer primary key default 1 check (id = 1),
  club_name text not null default 'Pista Cinco',
  club_address text not null default '',
  club_phone text not null default '',
  club_email text not null default '',
  open_min integer not null default 540,
  close_min integer not null default 1320,
  duration integer not null default 90,
  step integer not null default 30,
  price_cents integer not null default 2400,
  days_ahead integer not null default 14,
  max_active integer not null default 3,
  cancel_hours integer not null default 12
);

create table if not exists bookings (
  id integer generated always as identity primary key,
  court_id integer not null references courts,
  user_id integer references users on delete set null,
  kind text not null default 'booking' check (kind in ('booking','block')),
  guest_name text not null default '',
  guest_phone text not null default '',
  guest_email text not null default '',
  day date not null,
  start_min integer not null,
  end_min integer not null check (end_min > start_min),
  price_cents integer not null default 0,
  paid boolean not null default false,
  status text not null default 'active' check (status in ('active','cancelled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  reminded_at timestamptz,
  -- La base de datos impide dos reservas activas solapadas en la misma pista,
  -- aunque lleguen en el mismo instante.
  constraint no_overlap exclude using gist (
    court_id with =, day with =, int4range(start_min, end_min) with &&
  ) where (status = 'active')
);
create index if not exists bookings_day on bookings (day) where status = 'active';
create index if not exists bookings_user on bookings (user_id, day);

create table if not exists emails (
  id integer generated always as identity primary key,
  recipient text not null,
  subject text not null,
  html text not null,
  status text not null check (status in ('sent','simulated','failed')),
  error text not null default '',
  created_at timestamptz not null default now()
);
`;
