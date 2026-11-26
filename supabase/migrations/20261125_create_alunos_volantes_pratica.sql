create table if not exists public.alunos_volantes_pratica (
  id uuid primary key default gen_random_uuid(),
  data_oferta_pratica_id uuid not null references public.datas_oferta_pratica (id),
  alocacao_grupo_pratica_id uuid not null references public.alocacoes_grupos_pratica (id),
  aluno_id uuid references public.alunos (id),
  nome_completo text not null,
  matricula text not null,
  telefone text not null,
  email text not null,
  observacao text,
  situacao text not null default 'Ativo' constraint alunos_volantes_pratica_situacao_check check (situacao in ('Ativo', 'Cancelado')),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_alunos_volantes_pratica_data on public.alunos_volantes_pratica (data_oferta_pratica_id);
create index if not exists idx_alunos_volantes_pratica_alocacao on public.alunos_volantes_pratica (alocacao_grupo_pratica_id);
create index if not exists idx_alunos_volantes_pratica_aluno on public.alunos_volantes_pratica (aluno_id);
create index if not exists idx_alunos_volantes_pratica_matricula on public.alunos_volantes_pratica (matricula);
create index if not exists idx_alunos_volantes_pratica_ativo on public.alunos_volantes_pratica (ativo);
create index if not exists idx_alunos_volantes_pratica_situacao on public.alunos_volantes_pratica (situacao);
create unique index if not exists alunos_volantes_pratica_data_matricula_ativa_key
  on public.alunos_volantes_pratica (data_oferta_pratica_id, matricula)
  where ativo = true and situacao = 'Ativo';

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'alunos_volantes_pratica_set_updated_at') then
    create trigger alunos_volantes_pratica_set_updated_at
      before update on public.alunos_volantes_pratica
      for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.alunos_volantes_pratica enable row level security;

create policy alunos_volantes_pratica_select_all on public.alunos_volantes_pratica
  for select to public using (true);
create policy alunos_volantes_pratica_insert_all on public.alunos_volantes_pratica
  for insert to public with check (true);
create policy alunos_volantes_pratica_update_all on public.alunos_volantes_pratica
  for update to public using (true) with check (true);
