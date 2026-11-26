alter table public.ofertas_pratica
  add column if not exists recorrencia text not null default 'Semanal';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ofertas_pratica_recorrencia_check') then
    alter table public.ofertas_pratica
      add constraint ofertas_pratica_recorrencia_check
      check (recorrencia in ('Semanal', 'Quinzenal'));
  end if;
end $$;

create table if not exists public.datas_oferta_pratica (
  id uuid primary key default gen_random_uuid(),
  oferta_pratica_id uuid not null references public.ofertas_pratica (id),
  data_atividade date not null,
  situacao text not null default 'Disponível' constraint datas_oferta_pratica_situacao_check check (situacao in ('Disponível', 'Fechada', 'Distribuída')),
  feriado_id uuid references public.feriados (id),
  motivo_fechamento text,
  observacao text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint datas_oferta_pratica_oferta_data_key unique (oferta_pratica_id, data_atividade)
);

create index if not exists idx_datas_oferta_pratica_oferta on public.datas_oferta_pratica (oferta_pratica_id);
create index if not exists idx_datas_oferta_pratica_data on public.datas_oferta_pratica (data_atividade);
create index if not exists idx_datas_oferta_pratica_situacao on public.datas_oferta_pratica (situacao);
create index if not exists idx_datas_oferta_pratica_feriado on public.datas_oferta_pratica (feriado_id);
create index if not exists idx_datas_oferta_pratica_ativo on public.datas_oferta_pratica (ativo);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'datas_oferta_pratica_set_updated_at') then
    create trigger datas_oferta_pratica_set_updated_at
      before update on public.datas_oferta_pratica
      for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.datas_oferta_pratica enable row level security;

create policy datas_oferta_pratica_select_all on public.datas_oferta_pratica
  for select to public using (true);
create policy datas_oferta_pratica_insert_all on public.datas_oferta_pratica
  for insert to public with check (true);
create policy datas_oferta_pratica_update_all on public.datas_oferta_pratica
  for update to public using (true) with check (true);
