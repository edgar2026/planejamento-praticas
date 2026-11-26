# Arquitetura

## Camadas

- **Componentes visuais** (`src/pages`, `src/components`): Não realizam chamadas diretas ao banco de dados; consomem exclusivamente a camada de serviços.
- **Camada de serviços** (`src/services/`):
  - `cadastros.ts`: leitura e CRUD de semestres, períodos, turmas, grupos, alunos, disciplinas, preceptores, locais de estágio e feriados.
  - `ofertas.ts`: criação, atualização, inativação e validação de ofertas práticas.
  - `datasOferta.ts`: geração idempotente de datas, listagens enriquecidas, fechamentos, reaberturas e cálculo de feriados.
  - `alocacoesGrupos.ts`: distribuição automática e manual de grupos, redistribuição e checagem preventiva de combinações `Data + Grupo + Turno`.
  - `alunosVolantes.ts`: vinculação de aluno volante em atividades distribuídas com tag "Aluno adicionado" sem alterar a composição oficial do grupo.
  - `preceptoresVisao.ts`: agregação mensal e cálculo de indicadores por preceptor (datas ativas, disponíveis, distribuídas, fechadas e dias programados).
  - `lotacao.ts`: consolidação do planejamento por grupo em tempo real (sem duplicação de tabelas no PostgreSQL).
  - `relatorioLotacao.ts`: geração e download do Relatório de Lotação em PDF fiel ao modelo de Caruaru / Lívia via `jspdf` e `jspdf-autotable`.
- **Cliente Supabase** (`src/lib/supabase.ts`): Ponto único de inicialização utilizando `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (com fallback retrocompatível para `VITE_SUPABASE_PUBLISHABLE_KEY`).
- **Segurança de Variáveis de Ambiente**:
  - Somente chaves públicas (`anon` / `publishable`) são lidas no cliente.
  - `service_role key` é estritamente proibida no frontend.
  - Arquivos `.env` locais são mantidos fora do controle de versão pelo `.gitignore`.

## Deploy e Infraestrutura (Vercel)

- **Single Page Application (SPA):** Roteamento gerenciado no cliente pelo React Router.
- **`vercel.json`:** Configuração declarativa definindo o preset `vite`, diretório de saída `dist`, comando de compilação `npm run build` e regras de `rewrites` para garantir que rotas profundas recarreguem em `/index.html` sem erros 404, preservando simultaneamente os arquivos estáticos de `public/` (como `/logo.png`).
