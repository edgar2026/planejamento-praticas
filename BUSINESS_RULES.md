# Regras de negócio

## Oferta e vigência
- Planejamento construído por semestre, período e disciplina.
- A oferta relaciona preceptor, local de estágio, dia da semana, turno, horários de controle, data inicial, data final, situação e recorrência.
- A recorrência é **Semanal** ou **Quinzenal**; o padrão do banco é Semanal.
- Horários são usados para controle e Lotação. **Não aparecem na Central de Planejamento**, mas **aparecem obrigatoriamente na Lotação**.

## Geração de datas
- O sistema localiza o primeiro dia da semana cadastrado dentro do intervalo e avança de 7 em 7 dias (Semanal) ou de 14 em 14 dias (Quinzenal).
- Sábados e domingos são permitidos: se a oferta estiver cadastrada para Sábado ou Domingo, esses dias são gerados e identificados visualmente como fim de semana.
- A geração considera vigência da oferta, vigência do semestre, situação ativa da oferta e a situação ativa de semestre, disciplina, preceptor e local de estágio.

## Situações das datas
- **Disponível**, **Distribuída** e **Fechada** são as situações utilizadas.
- A distribuição automática/manual altera a situação para **Distribuída**. Retirar o grupo ou fechar a data (com inativação da alocação) devolve a data para **Disponível**.

## Distribuição de grupos
- A disciplina define **Dias exigidos**, carga horária prática e carga horária diária. Os indicadores usam **Dias exigidos**, **Dias distribuídos** e **Dias restantes**.
- Grupos pertencem às turmas. Não existe vínculo permanente entre grupo e disciplina.
- A distribuição manual permite escolher o grupo na coluna **Grupo**, trocar o grupo em data já distribuída e retirar o grupo. Ao exceder os dias exigidos, é obrigatória uma confirmação específica antes de gravar.

## Regra oficial de choque
- Choque existe exclusivamente quando o mesmo **Grupo** aparece na mesma **Data** e no mesmo **Turno**, ainda que em disciplinas diferentes.
- Horários são apenas informações de controle e **não entram na regra de choque**.
- Na Lotação, se um grupo possuir mais de uma atividade na mesma data e turno, a linha recebe a tag visual **Choque** e destaque discreto, sem correção automática nem ocultação de dados.

## Aluno volante
- A inserção só é permitida em atividade **Distribuída**, ativa, com oferta ativa e ao menos um grupo alocado.
- O vínculo gravado é com `data_oferta_pratica_id` e `alocacao_grupo_pratica_id`, nunca com um novo vínculo permanente em `alunos.grupo_id`.
- Participantes ativos aparecem como **Aluno adicionado**.
- Na Lotação, os alunos volantes aparecem destacados na seção "Alunos adicionados à atividade" e nunca são misturados com a composição oficial dos estudantes do grupo.

## Regras da Lotação (Por Grupo) e Relatório em PDF
- A Lotação é derivada do planejamento e organizada por grupo. Nenhuma tabela física duplicada é mantida.
- Ao selecionar um grupo, a tela atualiza simultaneamente:
  1. **Estudantes do grupo**: listagem somente leitura dos estudantes vinculados ao grupo (matrícula, nome completo, contato com DDD, e-mail e situação cadastral). Estudantes inativos são ocultos por padrão e exibidos apenas com a opção "Incluir estudantes inativos". Edições permanecem centralizadas em Cadastros > Alunos.
  2. **Atividades práticas atribuídas**: listagem das atividades atribuídas ao grupo ordenadas inicialmente por data, turno e disciplina, com ordenação interativa disponível.
- **Horários visíveis**: Diferente da Central, a Lotação exibe os horários inicial e final (ex.: `08:00–12:00`).
- **Resumo do grupo**: Apresenta indicadores compactos de Estudantes, Disciplinas previstas, Dias exigidos, Dias distribuídos, Dias restantes, Datas fechadas relacionadas, Choques existentes e Alunos adicionados.
- **Relatório de Lotação em PDF**:
  - Formato: A4 paisagem (`landscape`), margens de 14mm.
  - Quando a disciplina for "Todas", gera um **único documento PDF** com todas as disciplinas encontradas para o grupo, cada uma em um bloco com faixa azul-marinho (`#173f5f`) e título branco em caixa alta.
  - 10 colunas oficiais na tabela: `GRUPO`, `MATRÍCULA`, `ALUNO`, `LOCAL`, `ENDEREÇO`, `DATA`, `TURNO`, `HORÁRIO`, `PRECEPTOR`, `CONTATO DO PRECEPTOR`.
  - As datas de uma mesma combinação de grupo, local, horário e preceptor são empilhadas na coluna `DATA`.
  - Estudantes regulares são repetidos para cada disciplina atribuída ao grupo, sem contato telefônico do estudante no PDF (apenas contato do preceptor).
  - Aluno volante aparece exclusivamente na data/atividade para a qual foi adicionado, com a identificação `[ALUNO ADICIONADO]`, sem integrar a lista regular do grupo.
  - Rodapé obrigatório em todas as páginas: `Desenvolvido por V3loz / Edgar Tavares`, nome do relatório e numeração `Página X de Y`.
  - Nenhuma persistência em banco ou bucket é realizada para os arquivos PDF gerados.

## Visão de Preceptores (Regras Mensais)
- **Datas ativas**: total de registros ativos em `datas_oferta_pratica` vinculados ao preceptor no mês selecionado.
- **Datas fechadas**: datas ativas do preceptor com situação `Fechada`.
- **Datas distribuídas**: datas ativas do preceptor com situação `Distribuída`.
- **Datas disponíveis**: datas ativas do preceptor com situação `Disponível`.
- **Dias programados**: quantidade de **datas distintas** no calendário com grupo distribuído para o preceptor no mês consultado. A expressão "Dias trabalhados" **não é utilizada** por não haver confirmação de execução/presença.
- Preceptores inativos são preservados e mantêm histórico completo.

## Etapas futuras (não implementadas)
- Relatório em PDF final (aguardando modelo de Lívia / Caruaru); aprovação de escala; login; usuários; perfis; permissões; isolamento por unidade; Dashboard; confirmação de presença e dias trabalhados.
