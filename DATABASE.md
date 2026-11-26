# Banco de dados

Projeto Supabase: `ujsypwhnfgsatcsvlyxv`. Migrações aplicadas: `supabase/migrations/20261124165437_create_datas_oferta_pratica.sql`, `supabase/migrations/20261124173337_create_alocacoes_grupos_pratica.sql` e `supabase/migrations/20261125_create_alunos_volantes_pratica.sql`.

## Ausência de tabelas duplicadas para Lotação
A Lotação é uma visualização consolidada do planejamento existente. Nenhuma tabela duplicada foi criada no banco:
- Não existem tabelas permanentes como `lotacoes`, `lotacao_grupos`, `relatorios_lotacao` ou `escalas_lotacao`.
- Não existem dados duplicados ou cópias do planejamento.
- A consulta é consolidada e executada em tempo real pela camada de serviços (`src/services/lotacao.ts`) sobre as relações entre `alocacoes_grupos_pratica`, `datas_oferta_pratica`, `ofertas_pratica`, `alunos`, `grupos`, `turmas`, `disciplinas`, `preceptores`, `locais_estagio` e `alunos_volantes_pratica`.

## Alteração em tabela existente
`public.ofertas_pratica` recebeu somente a coluna necessária:

| Coluna | Tipo | Regra |
|---|---|---|
| `recorrencia` | `TEXT NOT NULL DEFAULT 'Semanal'` | `CHECK (recorrencia IN ('Semanal', 'Quinzenal'))` |

Nenhuma outra coluna foi criada.

## Tabela `public.datas_oferta_pratica`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | `UUID` | chave primária, `gen_random_uuid()` |
| `oferta_pratica_id` | `UUID NOT NULL` | FK para `ofertas_pratica(id)` |
| `data_atividade` | `DATE NOT NULL` | data real da atividade |
| `situacao` | `TEXT NOT NULL DEFAULT 'Disponível'` | `CHECK` em `Disponível`, `Fechada`, `Distribuída` |
| `feriado_id` | `UUID` | FK opcional para `feriados(id)` |
| `motivo_fechamento` | `TEXT` | opcional; preenchido com o nome do feriado ou motivo manual |
| `observacao` | `TEXT` | opcional |
| `ativo` | `BOOLEAN NOT NULL DEFAULT TRUE` | exclusão lógica |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | criação |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | atualização automática por trigger |

### Restrições e índices
- `UNIQUE (oferta_pratica_id, data_atividade)` — impede duplicidade por oferta e data.
- FK `datas_oferta_pratica_oferta_pratica_id_fkey` e FK opcional `datas_oferta_pratica_feriado_id_fkey`.
- Índices: `oferta_pratica_id`, `data_atividade`, `situacao`, `feriado_id` e `ativo`.
- Trigger `datas_oferta_pratica_set_updated_at` usa a função existente `public.set_updated_at()`.

## Tabela `public.alocacoes_grupos_pratica`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | `UUID` | chave primária, `gen_random_uuid()` |
| `data_oferta_pratica_id` | `UUID NOT NULL` | FK para `datas_oferta_pratica(id)` |
| `grupo_id` | `UUID NOT NULL` | FK para `grupos(id)` |
| `tipo_distribuicao` | `TEXT NOT NULL` | `CHECK` em `Automática`, `Manual`, `Redistribuída` |
| `observacao` | `TEXT` | opcional |
| `ativo` | `BOOLEAN NOT NULL DEFAULT TRUE` | exclusão lógica; preserva vínculos anteriores |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | criação |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | atualização automática por trigger |

### Restrições e índices
- `UNIQUE (data_oferta_pratica_id, grupo_id)` — evita duplicar o mesmo grupo na mesma data.
- FKs `alocacoes_grupos_pratica_data_oferta_pratica_id_fkey` e `alocacoes_grupos_pratica_grupo_id_fkey`.
- Índices em `data_oferta_pratica_id`, `grupo_id`, `tipo_distribuicao` e `ativo`.
- Trigger `alocacoes_grupos_pratica_set_updated_at` usa `public.set_updated_at()`.

## Tabela `public.alunos_volantes_pratica`

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | `UUID` | chave primária, `gen_random_uuid()` |
| `data_oferta_pratica_id` | `UUID NOT NULL` | FK para `datas_oferta_pratica(id)` |
| `alocacao_grupo_pratica_id` | `UUID NOT NULL` | FK para `alocacoes_grupos_pratica(id)` |
| `aluno_id` | `UUID` | FK opcional para `alunos(id)`; preenchido quando a matrícula existe no cadastro regular |
| `nome_completo` | `TEXT NOT NULL` | nome da participação; obrigatório |
| `matricula` | `TEXT NOT NULL` | obrigatória, 8 dígitos |
| `telefone` | `TEXT NOT NULL` | obrigatório, com DDD |
| `email` | `TEXT NOT NULL` | obrigatório, normalizado para minúsculas |
| `observacao` | `TEXT` | opcional |
| `situacao` | `TEXT NOT NULL DEFAULT 'Ativo'` | `CHECK` em `Ativo`, `Cancelado` |
| `ativo` | `BOOLEAN NOT NULL DEFAULT TRUE` | exclusão lógica; cancelamento preserva o registro |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | criação |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | atualização automática por trigger |

### Restrições e índices
- Índice único parcial `alunos_volantes_pratica_data_matricula_ativa_key` em `(data_oferta_pratica_id, matricula)` onde `ativo = true` e `situacao = 'Ativo'`.
- FKs para `datas_oferta_pratica`, `alocacoes_grupos_pratica` e `alunos` (opcional).
- Índices em `data_oferta_pratica_id`, `alocacao_grupo_pratica_id`, `aluno_id`, `matricula`, `ativo` e `situacao`.
- Trigger `alunos_volantes_pratica_set_updated_at` usa `public.set_updated_at()`.

## Segurança
- RLS habilitado em `datas_oferta_pratica`, `alocacoes_grupos_pratica` e `alunos_volantes_pratica`.
- Políticas: `*_select_all` (SELECT), `*_insert_all` (INSERT) e `*_update_all` (UPDATE), todas com papel `public`, seguindo o padrão já usado em `ofertas_pratica`.
- Sem política de DELETE. Nenhuma política existente foi alterada e nenhuma tabela anterior foi recriada.

## Convenções
UUID, chaves estrangeiras, timestamps, exclusão lógica, RLS e contratos mantidos na camada de serviços. Nenhuma tabela de lotação, aprovação, login, usuários, perfis ou isolamento por unidade foi criada. Nenhum dado de demonstração foi inserido.
