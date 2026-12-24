-- Lomo · esquema de Supabase
-- Pegá este archivo completo en Supabase > SQL Editor > New query > Run.
-- Es idempotente: se puede correr más de una vez sin romper nada.
-- RLS está activado en TODAS las tablas. Nunca uses la service_role en el frontend.

-- ───────────────────────── Tablas ─────────────────────────

create table if not exists public.profiles (
  id                   uuid primary key references auth.users on delete cascade,
  name                 text not null default '',
  yearly_goal          int  not null default 24 check (yearly_goal between 1 and 999),
  locale               text not null default 'es' check (locale in ('es', 'en')),
  onboarding_completed boolean not null default false,
  updated_at           timestamptz not null default now()
);

-- Catálogo compartido de libros. `created_by` permite que solo quien creó
-- la ficha pueda corregirla (evita que un usuario pise datos de otro).
create table if not exists public.books (
  id             text primary key,
  title          text not null,
  author         text not null default '',
  cover_url      text,
  pages          int,
  description    text,
  published_year int,
  isbn           text,
  created_by     uuid default auth.uid() references auth.users on delete set null
);

create table if not exists public.user_books (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users on delete cascade,
  book_id           text not null references public.books(id),
  status            text not null default 'want' check (status in ('want', 'reading', 'read')),
  rating            numeric check (rating is null or (rating >= 0.5 and rating <= 5)),
  review            text,
  note              text,              -- nota de versiones anteriores (reviewOf = review ?? note)
  custom_synopsis   text,
  favorite_position int check (favorite_position is null or favorite_position between 1 and 4),
  added_at          timestamptz not null default now(),
  finished_at       timestamptz,
  updated_at        timestamptz not null default now(),
  unique (user_id, book_id)
);

create table if not exists public.book_quotes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  book_id    text not null references public.books(id),
  text       text not null,
  page       int,
  created_at timestamptz not null default now()
);

create table if not exists public.book_journal_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  book_id    text not null references public.books(id),
  text       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.lists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.list_items (
  list_id  uuid not null references public.lists(id) on delete cascade,
  book_id  text not null references public.books(id),
  position int  not null default 0,
  primary key (list_id, book_id)
);

create table if not exists public.reading_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  book_id    text not null references public.books(id),
  date       date not null,
  pages_read int  not null default 0 check (pages_read >= 0),
  end_page   int,
  created_at timestamptz not null default now()
);

-- Columnas nuevas sobre tablas que ya existían (idempotente)
alter table public.user_books         add column if not exists current_page int check (current_page is null or current_page >= 0);
alter table public.user_books         add column if not exists has_spoilers boolean not null default false;  -- la reseña tiene spoilers
alter table public.book_journal_notes add column if not exists has_spoilers boolean not null default false;

alter table public.user_books add column if not exists finished_exact   boolean not null default true;
alter table public.user_books add column if not exists ownership        text not null default 'own' check (ownership in ('own', 'borrowed', 'wish'));
alter table public.user_books add column if not exists lent_by          text;
alter table public.user_books add column if not exists synopsis_es      text;
alter table public.user_books add column if not exists custom_title     text;
alter table public.user_books add column if not exists custom_pages     int check (custom_pages is null or custom_pages > 0);
alter table public.user_books add column if not exists custom_cover_url text;
alter table public.profiles   add column if not exists hide_synopsis    boolean not null default false;

alter table public.profiles   add column if not exists daily_page_goal  int not null default 0 check (daily_page_goal between 0 and 1000);  -- 0 = sin meta

create index if not exists user_books_user_idx   on public.user_books (user_id);
create index if not exists book_quotes_user_idx  on public.book_quotes (user_id, book_id);
create index if not exists book_notes_user_idx   on public.book_journal_notes (user_id, book_id);
create index if not exists lists_user_idx        on public.lists (user_id);
create index if not exists reading_sessions_user_idx on public.reading_sessions (user_id, date);

-- ───────────────────────── Límites y validación ─────────────────────────
-- La app no tiene API propia: el "servidor" que valida es la base. Mismos números que
-- src/lib/validate.ts. NOT VALID = no revisa (ni borra) filas que ya existían; se aplica
-- a lo que se inserte o edite de acá en adelante.

do $$
declare c record;
begin
  for c in select * from (values
    ('profiles',           'profiles_name_len',       'char_length(name) <= 80'),
    ('profiles',           'profiles_goal_max',       'yearly_goal between 1 and 365'),
    ('books',              'books_id_len',            'char_length(id) between 1 and 200'),
    ('books',              'books_title_len',         'char_length(title) between 1 and 500'),
    ('books',              'books_author_len',        'char_length(author) <= 300'),
    ('books',              'books_pages_range',       'pages is null or pages between 1 and 100000'),
    ('books',              'books_description_len',   'description is null or char_length(description) <= 20000'),
    ('books',              'books_isbn_len',          'isbn is null or char_length(isbn) <= 20'),
    ('books',              'books_cover_url_safe',    'cover_url is null or (char_length(cover_url) <= 2000 and cover_url ~* ''^(https?://|/covers/)'')'),
    ('user_books',         'user_books_rating_step',  'rating is null or rating * 2 = floor(rating * 2)'),
    ('user_books',         'user_books_text_len',     'coalesce(char_length(review), 0) <= 20000 and coalesce(char_length(note), 0) <= 20000 and coalesce(char_length(custom_synopsis), 0) <= 20000 and coalesce(char_length(synopsis_es), 0) <= 20000'),
    ('user_books',         'user_books_short_len',    'coalesce(char_length(lent_by), 0) <= 80 and coalesce(char_length(custom_title), 0) <= 500'),
    ('user_books',         'user_books_custom_pages', 'custom_pages is null or custom_pages <= 100000'),
    ('user_books',         'user_books_current_page', 'current_page is null or current_page <= 100000'),
    ('user_books',         'user_books_cover_safe',   'custom_cover_url is null or (char_length(custom_cover_url) <= 2000 and custom_cover_url ~* ''^(https?://|/covers/)'')'),
    ('book_quotes',        'book_quotes_text_len',    'char_length(text) between 1 and 5000'),
    ('book_quotes',        'book_quotes_page_range',  'page is null or page between 1 and 100000'),
    ('book_journal_notes', 'book_notes_text_len',     'char_length(text) between 1 and 5000'),
    ('lists',              'lists_name_len',          'char_length(name) between 1 and 80'),
    ('reading_sessions',   'sessions_pages_range',    'pages_read <= 100000 and (end_page is null or end_page between 0 and 100000)')
  ) as v(tbl, name, expr)
  loop
    if not exists (select 1 from pg_constraint where conname = c.name and conrelid = format('public.%I', c.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I check (%s) not valid', c.tbl, c.name, c.expr);
    end if;
  end loop;
end $$;

-- ───────────────────────── Row Level Security ─────────────────────────

alter table public.profiles           enable row level security;
alter table public.books              enable row level security;
alter table public.user_books         enable row level security;
alter table public.book_quotes        enable row level security;
alter table public.book_journal_notes enable row level security;
alter table public.lists              enable row level security;
alter table public.reading_sessions   enable row level security;
alter table public.list_items         enable row level security;

-- profiles: cada quien solo ve y edita su fila
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_delete_own" on public.profiles for delete to authenticated using (auth.uid() = id);

-- books: lectura para usuarios autenticados; alta para cualquier autenticado;
-- edición/baja solo de las fichas que creó cada quien.
drop policy if exists "books_select_authenticated" on public.books;
drop policy if exists "books_insert_authenticated" on public.books;
drop policy if exists "books_update_creator"       on public.books;
create policy "books_select_authenticated" on public.books for select to authenticated using (true);
create policy "books_insert_authenticated" on public.books for insert to authenticated with check (created_by = auth.uid());
create policy "books_update_creator"       on public.books for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());

-- user_books / book_quotes / book_journal_notes / lists / reading_sessions: solo del dueño
do $$
declare t text;
begin
  foreach t in array array['user_books', 'book_quotes', 'book_journal_notes', 'lists', 'reading_sessions'] loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$s', t);
    execute format('drop policy if exists "%1$s_insert_own" on public.%1$s', t);
    execute format('drop policy if exists "%1$s_update_own" on public.%1$s', t);
    execute format('drop policy if exists "%1$s_delete_own" on public.%1$s', t);
    execute format('create policy "%1$s_select_own" on public.%1$s for select to authenticated using (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$s for insert to authenticated with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$s for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$s for delete to authenticated using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- list_items: la lista tiene que pertenecer a auth.uid()
drop policy if exists "list_items_select_own" on public.list_items;
drop policy if exists "list_items_insert_own" on public.list_items;
drop policy if exists "list_items_update_own" on public.list_items;
drop policy if exists "list_items_delete_own" on public.list_items;
create policy "list_items_select_own" on public.list_items for select to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));
create policy "list_items_insert_own" on public.list_items for insert to authenticated
  with check (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));
create policy "list_items_update_own" on public.list_items for update to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()))
  with check (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));
create policy "list_items_delete_own" on public.list_items for delete to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));

-- ───────────────────────── Perfil automático al registrarse ─────────────────────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfiles de usuarios que ya existían antes de correr este script
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;
