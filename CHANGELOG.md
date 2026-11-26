# Changelog

## 1.8.0 — Preparação para Produção, Deploy na Vercel e Publicação GitHub
- **Configuração da Vercel**: Criação do arquivo `vercel.json` com framework `vite`, output `dist`, build `npm run build` e regra de rewrite para SPA preservando rotas internas e assets públicos (`/logo.png`).
- **Segurança de Variáveis de Ambiente**:
  - `src/lib/supabase.ts` padronizado para ler `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (com suporte retrocompatível).
  - Criação do `.env.example` sem dados sensíveis.
  - Atualização do `.gitignore` bloqueando arquivos `.env`, `.env.*.local`, `node_modules`, `dist`, `.vercel`, `*.log` e arquivos de sistema.
  - Auditoria completa de segurança confirmando ausência de `service_role key`, tokens ou senhas no código.
- **Padronização de Datas PT-BR**: Todas as datas da aba Cadastros (Feriados, Semestres e Preceptores inativados) foram convertidas para o padrão brasileiro `DD/MM/AAAA`, acompanhando as telas de Lotação, Preceptores e Central de Planejamento.
- **Ajuste de Seleção de Grupo**: No dropdown da coluna "Grupo" na Central de Planejamento, opções exibem exclusivamente o nome do grupo (`A1`, `B1`, etc.).
- **Validação de Produção**: `npm run typecheck` e `npm run build` executados com zero erros.


## 1.7.0 — Relatório de Lotação em PDF (Modelo Lívia / Caruaru)
- **Geração de PDF integrada na Lotação**: Implementação completa do Relatório de Lotação em PDF, acionado diretamente pelo botão "Relatório em PDF" na tela de Lotação (`src/pages/Allocation.tsx`).
- **Regra principal ("Todas")**: Quando o filtro Disciplina for "Todas", gera um **único documento PDF** com todas as disciplinas do grupo selecionado, organizadas em blocos visuais distintos.
- **Design fiel ao modelo de Caruaru**:
  - Orientação Paisagem (Landscape A4: 297mm x 210mm, margens de 14mm, largura útil de 269mm).
  - Cabeçalho institucional: Logo oficial do sistema (`/logo.png`), título institucional em destaque, linha divisória e metadados completos (`Unidade: Unidade não informada`, `Semestre`, `Período`, `Turma`, `Grupo`, `Estudantes regulares: X`, `Alunos adicionados: Y`, `Emitido em: DD/MM/AAAA às HH:MM`).
  - Faixa de disciplina: Cabeçalho em azul-marinho institucional (`#173f5f`) com título da disciplina em branco centralizado em caixa alta.
  - Tabela com 10 colunas oficiais exatas em caixa alta: `GRUPO`, `MATRÍCULA`, `ALUNO`, `LOCAL`, `ENDEREÇO`, `DATA`, `TURNO`, `HORÁRIO`, `PRECEPTOR`, `CONTATO DO PRECEPTOR`.
  - Empilhamento de datas: Múltiplas datas para a mesma combinação de grupo, local, horário e preceptor são empilhadas verticalmente na coluna `DATA`.
  - Estudantes regulares repetidos para cada disciplina atribuída ao grupo, sem exibição de telefone/e-mail pessoal nesta tabela (apenas contato do preceptor).
  - Aluno volante identificado: Apresentado exclusivamente na linha da atividade/data em que foi inserido com a marcação `[ALUNO ADICIONADO]`, sem compor a lista regular de estudantes do grupo.
  - Rodapé em todas as páginas: `Desenvolvido por V3loz / Edgar Tavares`, título do relatório e numeração de páginas no formato `Página X de Y`.
- **Modal de Prévia e Download**:
  - Ao clicar no botão "Relatório em PDF", o PDF é gerado em tempo real no cliente e exibido em um modal interativo com `iframe` e botão "Baixar PDF".
  - Nome do arquivo normalizado: `lotacao_semestre_periodo_turma_grupo[_disciplina].pdf` (ex.: `lotacao_2027-1_1-periodo_ma_a1.pdf`).
  - Botão desabilitado com tooltip explicativo quando não houver dados para os filtros selecionados.
- **Novo serviço `src/services/relatorioLotacao.ts`**:
  - Utiliza `jspdf` e `jspdf-autotable`.
  - Processamento 100% no cliente: nenhum arquivo PDF é salvo no banco de dados ou bucket do Supabase.
- **Validação e Integridade**:
  - `npm run typecheck` e `npm run build` executados sem erros.
  - Nenhuma funcionalidade anterior (Central de Planejamento, Preceptores, Cadastros, Aluno volante, choques, logo, favicon, 3D shadow, footer) foi alterada.

## 1.6.0 — Lotação completa por grupo com dados reais do planejamento
- **Migração da Lotação**: Tela `src/pages/Allocation.tsx` completamente reconstruída para consumir os dados reais do planejamento via Supabase, descontinuando os dados mockados de `localStorage`.
- **Nenhuma tabela duplicada criada**: A Lotação é gerada dinamicamente a partir das relações existentes entre `alocacoes_grupos_pratica`, `datas_oferta_pratica`, `ofertas_pratica`, `alunos`, `grupos`, `turmas`, `disciplinas`, `preceptores` e `locais_estagio`.
- **Filtros completos e dependentes**: Semestre, Período (1º ao 8º), Turma (dependente do período), Grupo (dependente da turma), Disciplina (dependente do período), Local de estágio, Preceptor, Mês, Situação (Distribuída por padrão, Todas, Disponível, Fechada) e opção "Incluir estudantes inativos". Botão "Limpar filtros" restaurando o padrão.
- **Visão consolidada em dois blocos**:
  1. **Estudantes do grupo**: Matrícula, Nome completo, Contato (DDD), E-mail e Situação cadastral. Somente consulta, com edições mantidas em Cadastros > Alunos.
  2. **Atividades práticas atribuídas**: Disciplina, Local (com sigla e tooltip completo), Preceptor, Dia da semana, Turno, Horário inicial e final (visíveis obrigatoriamente na Lotação), Data formatada e Situação.
- **Alunos volantes identificados**: Atividades com aluno volante exibem o indicador compacto e, no drawer de detalhes, apresentam a seção clara "Alunos adicionados à atividade" com nome, matrícula, contato, e-mail, grupo da atividade e grupo de origem regular, sem misturar com a composição oficial.
- **Choques identificados**: Preserva a regra oficial `Data + Grupo + Turno`. Havendo conflito para o grupo consultado, a linha recebe destaque visual e tag `Choque` informativa.
- **Resumo do grupo**: Indicadores compactos de Estudantes, Disciplinas previstas, Dias exigidos, Dias distribuídos, Dias restantes, Datas fechadas relacionadas, Choques existentes e Alunos adicionados.
- **Drawer de detalhes e ação "Abrir na Central de Planejamento"**: Painel lateral com endereço do local, estudantes regulares, alunos volantes e botão que navega para a Central de Planejamento com os filtros da atividade preenchidos.
- **Estrutura preparada para relatório PDF**: Novo serviço `src/services/lotacao.ts` retorna a estrutura consolidada para tela, impressão e futuro relatório. Botão "Relatório em PDF" mantido desabilitado com tooltip esclarecendo que aguarda a planilha de referência de Lívia (Caruaru).
- `npm run typecheck` e `npm run build` executados sem erros. Identidade visual, logo, favicon, 3D shadow e footer preservados.

## 1.5.0 — Visão mensal da aba Preceptores
- **Aba Preceptores ativada**: Tela completa com visão mensal das datas, locais e turnos de cada preceptor, integrada ao Supabase real sem criação de tabelas de resumo e sem dados fictícios.
- **Filtros combinados**: Semestre (com seleção automática do ativo), Mês obrigatório (com seleção automática do mês atual e meses do semestre), Período, Disciplina, Preceptor, Local de estágio, Turno, Situação da data (Disponível, Distribuída, Fechada), opção "Incluir inativos" e botão "Limpar filtros".
- **Indicadores compactos**: Preceptores encontrados, Datas ativas, Datas disponíveis, Datas distribuídas (verde), Datas fechadas (vermelho) e Dias programados (com tooltip oficial esclarecendo que "dias trabalhados" não é inferido).
- **Tabela principal com agrupamento e tooltips**: Lista resumida de locais (ex.: `HSE, OSCE e +2`) com tooltip discriminando todos os locais, turnos programados, indicadores por preceptor e identificação visual por situação.
- **Painel lateral (Drawer) de detalhes**: Abertura lateral sem sair da tela, exibindo dados cadastrais (telefone, situação cadastral, data de inativação), resumo de indicadores, disciplinas, locais e turnos. Lista detalhada de datas com agrupamento de múltiplos grupos na mesma data/turno/local/disciplina, permitindo expansão dos grupos (`turma` e `tipo_distribuicao`), contagem de alunos volantes adicionados e consulta sob demanda do horário cadastrado na oferta.
- **Novo serviço `src/services/preceptoresVisao.ts`**: Consulta consolidada paralela via `Promise.all` livre de N+1 e cálculo em memória das métricas e agrupamentos. A criação de VIEW foi avaliada e justificada como desnecessária face ao excelente desempenho (<100 ms).
- **Preservação de inativos**: Preceptores inativos são preservados com histórico integral, identificados visualmente com badge e disponíveis mediante o filtro de inativos.
- `npm run typecheck` e `npm run build` executados sem erros. Nenhuma tela anterior, logo, favicon, footer ou regra foi alterada.

## 1.4.0 — Inserção de aluno volante na Central de Planejamento
- Nova migração `20261125_create_alunos_volantes_pratica.sql`: tabela `alunos_volantes_pratica` com FKs para data, alocação e aluno regular opcional, `CHECK` em `Ativo`/`Cancelado`, índices, índice único parcial por `data + matrícula` ativa, trigger de `updated_at` e RLS com SELECT/INSERT/UPDATE. Sem política de DELETE.
- Novo serviço `src/services/alunosVolantes.ts`: contexto somente leitura da atividade, listagem de alocações da data, busca por matrícula no cadastro real, validações de nome/matrícula/contato/e-mail, duplicidade ativa, criação, edição, cancelamento lógico, reativação validada, contadores por data e total previsto (`Regulares`, `Adicionados`, `Total previsto`). Componentes visuais continuam sem acesso direto ao Supabase.
- O botão **Inserir aluno volante** só é habilitado após seleção explícita de uma atividade **Distribuída**, ativa, com oferta ativa e grupo alocado. O tooltip antigo foi substituído por `Selecione uma atividade distribuída para inserir um aluno volante.`
- A linha selecionada recebe destaque; a mesma linha passa a exibir `1 aluno adicionado` ou `2 alunos adicionados`, sem nova coluna. O painel mostra contexto somente leitura, contagens reais, busca por matrícula com preenchimento automático, formulário editável, edição, cancelamento com confirmação e reativação de registros cancelados.
- Aluno adicionado aparece com a tag textual **Aluno adicionado**. Cancelar mantém o registro como **Cancelado**, remove o aluno das contagens e preserva o vínculo histórico. Nenhuma operação altera grupo oficial, dias exigidos/distribuídos/restantes, distribuição automática, capacidade ou regra de choque `Data + Grupo + Turno`.
- Validação real com o estudante `01010101`: busca localizou nome/contato/e-mail, criação atualizou `Adicionados` de `0` para `1` e `Total previsto` de `1` para `2`, edição preservou o vínculo, duplicidade exibiu exatamente `Este estudante já foi adicionado a esta atividade.`, cancelamento e reativação funcionaram com confirmação/registro preservado. O registro de teste foi cancelado ao final (`ativos = 0`) e as 4 alocações ativas permaneceram inalteradas.
- Layout validado em 1440/1280/1024/768 px com 26 linhas, rótulos não cortados, indicador visível, `gap = 0` entre cabeçalho e primeira linha e `11 px` até a tabela. `npm run typecheck` e `npm run build` executados sem erros. Nenhum dado MOCK, commit, deploy, login, usuário, permissão, relatório, PDF, aba Preceptores, Dashboard ou interface de choques foi criado.

## 1.3.2 — Topo compacto e atualização local da Central de Planejamento
- Indicadores e pesquisa reorganizados em uma única faixa compacta de 62 px em desktop.
- Cada alteração mostra feedback local na própria linha: Salvando, Salvo e mensagem de erro.

## 1.3.1 — Correção do layout da Central de Planejamento
- Ajuste do layout de tabela em largura integral e correção do gap.

## 1.3.0 — Distribuição de grupos nas datas disponíveis
- Distribuição automática e manual em `alocacoes_grupos_pratica`.

## 1.2.0 — Geração automática de datas de atividade prática
- Geração recorrente e identificação de feriados.

## 1.1.0 — Estrutura da Central de Planejamento
- Central reorganizada em tela única com dados reais.

## 1.0.0
- Reconstrução inicial do projeto.
