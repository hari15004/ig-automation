create table if not exists rules (
  id bigint generated always as identity primary key,
  keyword text not null,
  public_reply text,
  dm_text text,
  active boolean default true,
  created_at timestamptz default now()
);

create table if not exists logs (
  id bigint generated always as identity primary key,
  comment_id text unique,
  username text,
  comment_text text,
  matched_keyword text,
  result text,
  created_at timestamptz default now()
);

alter table rules enable row level security;
alter table logs enable row level security;
