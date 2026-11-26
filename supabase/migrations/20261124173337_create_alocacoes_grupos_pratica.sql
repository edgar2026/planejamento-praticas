create table if not exists public.alocacoes_grupos_pratica (
  id uuid primary key default gen_random_uuid(),
  data_oferta_pratica_id uuid not null references public.datas_oferta_pratica (id),
  grupo_id uuid not null references public.grupos (id),
  tipo_distribuicao text not null constraint alocacoes_grupos_pratica_tipo_check check (tipo_distribuicao in ('Automática', 'Manual', 'Redistribuída')),
  observacao text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint alocacoes_grupos_pratica_data_grupo_key unique (data_oferta_pratica_id, grupo_id)
);

create index if not exists idx_alocacoes_grupos_pratica_data on public.alocacoes_grupos_pratica (data_oferta_pratica_id);
create index if not exists idx_alocacoes_grupos_pratica_grupo on public.alocacoes_grupos_pratica (grupo_id);
create index if not exists idx_alocacoes_grupos_pratica_tipo on public.alocacoes_grupos_pratica (tipo_distribuicao);
create index if not exists idx_alocacoes_grupos_pratica_ativo on public.alocacoes_grupos_pratica (ativo);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'alocacoes_grupos_pratica_set_updated_at') then
    create trigger alocacoes_grupos_pratica_set_updated_at
      before update on public.alocacoes_grupos_pratica
      for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.alocacoes_grupos_pratica enable row level security;

create policy alocacoes_grupos_pratica_select_all on public.alocacoes_grupos_pratica
  for select to public using (true);
create policy alocacoes_grupos_pratica_insert_all on public.alocacoes_grupos_pratica
  for insert to public with check (true);
create policy alocacoes_grupos_pratica_update_all on public.alocacoes_grupos_pratica
  for update to public using (true) with check (true);
