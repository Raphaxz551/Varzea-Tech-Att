-- ===== Várzea Tech — banco de dados no Supabase =====
-- Como usar: Supabase > SQL Editor > New query > cole TUDO isto > Run.
-- Pode rodar de novo sem problema (não duplica nada).

-- ---------- perfis dos jogadores (a parte pública da conta) ----------
-- E-mail, senha e WhatsApp ficam guardados no próprio sistema de login do Supabase (auth.users), que é privado.
create table if not exists public.perfis (
  id        uuid primary key references auth.users on delete cascade,
  username  text unique not null check (username ~ '^@[a-z0-9._]{3,30}$'),
  nome      text not null,
  posicao   text default '',
  foto      text default '',
  criado_em timestamptz default now()
);
alter table public.perfis enable row level security;
drop policy if exists "perfis visíveis" on public.perfis;
create policy "perfis visíveis" on public.perfis for select using (true);
drop policy if exists "dono edita o perfil" on public.perfis;
create policy "dono edita o perfil" on public.perfis for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- cria o perfil automaticamente quando alguém se cadastra
create or replace function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, username, nome, posicao)
  values (new.id,
          lower(new.raw_user_meta_data->>'username'),
          coalesce(new.raw_user_meta_data->>'nome', ''),
          coalesce(new.raw_user_meta_data->>'posicao', ''));
  return new;
end $$;
drop trigger if exists ao_cadastrar on auth.users;
create trigger ao_cadastrar after insert on auth.users
  for each row execute function public.novo_perfil();

-- ---------- rachas ----------
-- Cada racha fica numa linha; os detalhes (jogadores, lista de espera, súmula, fotos...) ficam no campo "dados".
-- "versao" evita que duas pessoas entrando ao mesmo tempo apaguem a inscrição uma da outra.
create table if not exists public.rachas (
  id            bigint primary key,
  dados         jsonb not null,
  versao        int not null default 0,
  org_uid       uuid default auth.uid() references auth.users on delete set null,
  criado_em     timestamptz default now(),
  atualizado_em timestamptz default now()
);
alter table public.rachas enable row level security;
drop policy if exists "rachas visíveis" on public.rachas;
create policy "rachas visíveis" on public.rachas for select using (true);
drop policy if exists "logado cria racha" on public.rachas;
create policy "logado cria racha" on public.rachas for insert to authenticated with check (true);
drop policy if exists "logado atualiza racha" on public.rachas;
create policy "logado atualiza racha" on public.rachas for update to authenticated using (true) with check (true);
drop policy if exists "organizador apaga racha" on public.rachas;
create policy "organizador apaga racha" on public.rachas for delete to authenticated using (auth.uid() = org_uid);

-- ---------- avaliações entre jogadores ----------
create table if not exists public.avaliacoes (
  id        text primary key,
  racha_id  bigint references public.rachas on delete cascade,
  autor     uuid not null default auth.uid() references auth.users on delete cascade,
  dados     jsonb not null,
  criado_em timestamptz default now()
);
alter table public.avaliacoes enable row level security;
drop policy if exists "avaliações visíveis" on public.avaliacoes;
create policy "avaliações visíveis" on public.avaliacoes for select using (true);
drop policy if exists "autor cria avaliação" on public.avaliacoes;
create policy "autor cria avaliação" on public.avaliacoes for insert to authenticated with check (auth.uid() = autor);
drop policy if exists "autor edita avaliação" on public.avaliacoes;
create policy "autor edita avaliação" on public.avaliacoes for update to authenticated using (auth.uid() = autor) with check (auth.uid() = autor);
drop policy if exists "autor apaga avaliação" on public.avaliacoes;
create policy "autor apaga avaliação" on public.avaliacoes for delete to authenticated using (auth.uid() = autor);

-- ---------- funções usadas no login e no cadastro ----------
-- permite entrar com usuário, telefone ou e-mail (devolve o e-mail da conta)
create or replace function public.email_para_login(identificador text) returns text
language sql security definer set search_path = public, auth as $$
  select u.email
  from auth.users u left join public.perfis p on p.id = u.id
  where lower(u.email) = lower(trim(identificador))
     or p.username = case when trim(identificador) like '@%' then lower(trim(identificador)) else '@' || lower(trim(identificador)) end
     or (length(regexp_replace(identificador, '\D', '', 'g')) >= 10
         and u.raw_user_meta_data->>'whatsapp' = regexp_replace(identificador, '\D', '', 'g'))
  limit 1
$$;
grant execute on function public.email_para_login(text) to anon, authenticated;

create or replace function public.usuario_disponivel(nome_usuario text) returns boolean
language sql security definer set search_path = public as $$
  select not exists (select 1 from public.perfis where username = lower(nome_usuario))
$$;
grant execute on function public.usuario_disponivel(text) to anon, authenticated;

-- ---------- fotos (capa do racha, galeria e foto de perfil) ----------
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true)
  on conflict (id) do update set public = true;
drop policy if exists "fotos públicas" on storage.objects;
create policy "fotos públicas" on storage.objects for select using (bucket_id = 'fotos');
drop policy if exists "logado envia foto" on storage.objects;
create policy "logado envia foto" on storage.objects for insert to authenticated with check (bucket_id = 'fotos');

-- ---------- tempo real: a lista atualiza sozinha quando alguém mexe num racha ----------
do $$ begin
  begin alter publication supabase_realtime add table public.rachas; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.avaliacoes; exception when duplicate_object then null; end;
end $$;
