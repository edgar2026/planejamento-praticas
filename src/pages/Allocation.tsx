import {useCallback, useEffect, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  UsersRound,
  Printer,
  FileDown,
  X,
  AlertTriangle,
  ExternalLink,
  AlertCircle,
  HelpCircle,
  Building2,
  Stethoscope,
  Clock,
  ArrowUpDown,
  BookOpen,
  Calendar,
  CalendarDays,
  Info,
  Loader2,
  Download,
} from 'lucide-react';
import {useCadastros} from '../hooks/useCadastros';
import {Botao} from '../components/UI';
import {
  consultarLotacao,
  formatarDataBr,
  type AtividadeLotacao,
  type EstudanteLotacao,
  type FiltrosLotacao,
  type ResultadoLotacao,
} from '../services/lotacao';
import {
  montarEstruturaRelatorio,
  gerarRelatorioLotacaoPDF,
  baixarArquivoPDF,
  type ResultadoGeracaoPDF,
} from '../services/relatorioLotacao';

type CampoOrdenacao = 'data' | 'turno' | 'disciplina' | 'local' | 'preceptor';

export default function Allocation() {
  const navigate = useNavigate();
  const {cadastros, loading: loadingCadastros, erro: erroCadastros} = useCadastros();

  const semestres = cadastros?.semestres ?? [];
  const periodos = cadastros?.periodos ?? [];
  const turmas = cadastros?.turmas ?? [];
  const grupos = cadastros?.grupos ?? [];
  const disciplinas = cadastros?.disciplinas ?? [];
  const locais = cadastros?.locais ?? [];
  const preceptores = cadastros?.preceptores ?? [];

  const semestreAtivo = useMemo(() => semestres.find((s) => s.ativo), [semestres]);

  // Filtros
  const [semestreId, setSemestreId] = useState('');
  const [periodoId, setPeriodoId] = useState('');
  const [turmaId, setTurmaId] = useState('');
  const [grupoId, setGrupoId] = useState('');
  const [disciplinaId, setDisciplinaId] = useState('');
  const [localId, setLocalId] = useState('');
  const [preceptorId, setPreceptorId] = useState('');
  const [mes, setMes] = useState('');
  const [situacao, setSituacao] = useState('Distribuída');
  const [incluirInativos, setIncluirInativos] = useState(false);

  // Ordenação das atividades
  const [campoOrdenacao, setCampoOrdenacao] = useState<CampoOrdenacao>('data');
  const [direcaoOrdenacao, setDirecaoOrdenacao] = useState<'asc' | 'desc'>('asc');

  // Atividade selecionada para o Drawer de detalhes
  const [atividadeSelecionada, setAtividadeSelecionada] = useState<AtividadeLotacao | null>(null);

  // Estados de dados da Lotação
  const [dados, setDados] = useState<ResultadoLotacao | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  // Estados do Relatório em PDF
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [relatorioResultado, setRelatorioResultado] = useState<ResultadoGeracaoPDF | null>(null);
  const [modalPreviewAberto, setModalPreviewAberto] = useState(false);
  const [erroPdf, setErroPdf] = useState<string | null>(null);

  // Seleciona automaticamente o semestre ativo ao carregar cadastros
  useEffect(() => {
    if (semestreAtivo && !semestreId) {
      setSemestreId(semestreAtivo.id);
    }
  }, [semestreAtivo, semestreId]);

  // Seleciona automaticamente o primeiro período e primeira turma/grupo se nada estiver selecionado
  useEffect(() => {
    if (periodos.length > 0 && !periodoId) {
      const primeiroPeriodo = periodos[0];
      setPeriodoId(primeiroPeriodo.id);

      const turmasDoPeriodo = turmas.filter((t) => t.periodo_id === primeiroPeriodo.id);
      if (turmasDoPeriodo.length > 0 && !turmaId) {
        const primeiraTurma = turmasDoPeriodo[0];
        setTurmaId(primeiraTurma.id);

        const gruposDaTurma = grupos.filter((g) => g.turma_id === primeiraTurma.id);
        if (gruposDaTurma.length > 0 && !grupoId) {
          setGrupoId(gruposDaTurma[0].id);
        }
      }
    }
  }, [periodos, turmas, grupos, periodoId, turmaId, grupoId]);

  // Turmas filtradas pelo período selecionado
  const turmasFiltradas = useMemo(() => {
    if (!periodoId) return turmas;
    return turmas.filter((t) => t.periodo_id === periodoId);
  }, [turmas, periodoId]);

  // Grupos filtrados pela turma selecionada
  const gruposFiltrados = useMemo(() => {
    if (!turmaId) return grupos;
    return grupos.filter((g) => g.turma_id === turmaId);
  }, [grupos, turmaId]);

  // Disciplinas filtradas pelo período selecionado
  const disciplinasFiltradas = useMemo(() => {
    if (!periodoId) return disciplinas;
    return disciplinas.filter((d) => d.periodo_id === periodoId);
  }, [disciplinas, periodoId]);

  // Lista de meses baseada no semestre
  const opcoesMeses = useMemo(() => {
    const sem = semestres.find((s) => s.id === semestreId);
    if (!sem?.data_inicio || !sem?.data_fim) return [];
    const mesesSet = new Set<string>();
    const inicio = new Date(`${sem.data_inicio}T00:00:00Z`);
    const fim = new Date(`${sem.data_fim}T00:00:00Z`);
    const cursor = new Date(inicio.getUTCFullYear(), inicio.getUTCMonth(), 1);
    const limite = new Date(fim.getUTCFullYear(), fim.getUTCMonth(), 1);

    while (cursor <= limite) {
      const ano = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      mesesSet.add(`${ano}-${m}`);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return [...mesesSet].sort();
  }, [semestres, semestreId]);

  // Carregar dados de Lotação
  const carregarLotacao = useCallback(async () => {
    if (!grupoId) {
      setDados(null);
      return;
    }
    setCarregando(true);
    setErro('');
    try {
      const filtros: FiltrosLotacao = {
        semestre_id: semestreId,
        periodo_id: periodoId,
        turma_id: turmaId,
        grupo_id: grupoId,
        disciplina_id: disciplinaId,
        local_id: localId,
        preceptor_id: preceptorId,
        mes,
        situacao,
        incluir_inativos: incluirInativos,
      };
      const resultado = await consultarLotacao(filtros);
      setDados(resultado);
    } catch (e) {
      setDados(null);
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar a lotação.');
    } finally {
      setCarregando(false);
    }
  }, [
    semestreId,
    periodoId,
    turmaId,
    grupoId,
    disciplinaId,
    localId,
    preceptorId,
    mes,
    situacao,
    incluirInativos,
  ]);

  useEffect(() => {
    void carregarLotacao();
  }, [carregarLotacao]);

  // Limpar filtros voltando para o padrão
  const limparFiltros = () => {
    setSemestreId(semestreAtivo?.id ?? '');
    setDisciplinaId('');
    setLocalId('');
    setPreceptorId('');
    setMes('');
    setSituacao('Distribuída');
    setIncluirInativos(false);
    setAtividadeSelecionada(null);
  };

  const alternarOrdenacao = (campo: CampoOrdenacao) => {
    if (campoOrdenacao === campo) {
      setDirecaoOrdenacao((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setCampoOrdenacao(campo);
      setDirecaoOrdenacao('asc');
    }
  };

  // Atividades ordenadas
  const atividadesOrdenadas = useMemo(() => {
    const lista = [...(dados?.atividades ?? [])];
    lista.sort((a, b) => {
      let resultado = 0;
      if (campoOrdenacao === 'data') {
        resultado = a.data_atividade.localeCompare(b.data_atividade);
        if (resultado === 0) resultado = a.turno.localeCompare(b.turno);
      } else if (campoOrdenacao === 'turno') {
        resultado = a.turno.localeCompare(b.turno);
        if (resultado === 0) resultado = a.data_atividade.localeCompare(b.data_atividade);
      } else if (campoOrdenacao === 'disciplina') {
        resultado = a.disciplina_nome.localeCompare(b.disciplina_nome);
      } else if (campoOrdenacao === 'local') {
        resultado = a.local_sigla.localeCompare(b.local_sigla);
      } else if (campoOrdenacao === 'preceptor') {
        resultado = a.preceptor_nome.localeCompare(b.preceptor_nome);
      }
      return direcaoOrdenacao === 'asc' ? resultado : -resultado;
    });
    return lista;
  }, [dados?.atividades, campoOrdenacao, direcaoOrdenacao]);

  // Navegar para a Central de Planejamento com os filtros aplicados
  const abrirNaCentral = (atividade: AtividadeLotacao) => {
    const params = new URLSearchParams();
    if (atividade.semestre_id) params.set('semestre_id', atividade.semestre_id);
    if (atividade.periodo_id) params.set('periodo_id', atividade.periodo_id);
    if (atividade.disciplina_id) params.set('disciplina_id', atividade.disciplina_id);
    if (atividade.turma_id) params.set('turma_id', atividade.turma_id);
    if (atividade.grupo_id) params.set('grupo_id', atividade.grupo_id);
    navigate(`/?${params.toString()}`);
  };

  const grupoAtual = grupos.find((g) => g.id === grupoId);
  const turmaAtual = turmas.find((t) => t.id === turmaId);
  const periodoAtual = periodos.find((p) => p.id === periodoId);

  const resumo = dados?.resumo ?? {
    quantidade_estudantes: 0,
    disciplinas_previstas: 0,
    dias_exigidos: 0,
    dias_distribuidos: 0,
    dias_restantes: 0,
    datas_fechadas_relacionadas: 0,
    choques_existentes: 0,
    alunos_adicionados: 0,
  };

  const temFiltroAtivo =
    semestreId !== (semestreAtivo?.id ?? '') ||
    !!disciplinaId ||
    !!localId ||
    !!preceptorId ||
    !!mes ||
    situacao !== 'Distribuída' ||
    incluirInativos;

  const podeGerarPdf = !!dados && dados.atividades.length > 0;

  const handleAbrirRelatorioPdf = async () => {
    if (!podeGerarPdf || !dados) return;
    try {
      setGerandoPdf(true);
      setErroPdf(null);

      const semestreNome = semestres.find((s) => s.id === semestreId)?.nome ?? '';
      const periodoNome = periodos.find((p) => p.id === periodoId)?.nome ?? '';
      const turmaNome = turmas.find((t) => t.id === turmaId)?.nome ?? '';
      const grupoNome = grupos.find((g) => g.id === grupoId)?.nome ?? '';
      const disciplinaNome = disciplinaId
        ? (disciplinas.find((d) => d.id === disciplinaId)?.nome ?? '')
        : 'Todas';

      const estrutura = montarEstruturaRelatorio({
        filtros: {
          semestre_nome: semestreNome,
          periodo_nome: periodoNome,
          turma_nome: turmaNome,
          grupo_nome: grupoNome,
          disciplina_filtro: disciplinaNome,
          local_filtro: localId ? locais.find((l) => l.id === localId)?.sigla : undefined,
          preceptor_filtro: preceptorId
            ? preceptores.find((p) => p.id === preceptorId)?.nome_completo
            : undefined,
          mes_filtro: mes || undefined,
          situacao_filtro: situacao || undefined,
        },
        estudantes: dados.estudantes,
        atividades: atividadesOrdenadas,
      });

      const resultado = await gerarRelatorioLotacaoPDF(estrutura);
      setRelatorioResultado(resultado);
      setModalPreviewAberto(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao gerar o relatório em PDF.';
      setErroPdf(msg);
      alert(`Erro ao gerar PDF: ${msg}`);
    } finally {
      setGerandoPdf(false);
    }
  };

  const fecharModalPreview = () => {
    if (relatorioResultado?.url) {
      URL.revokeObjectURL(relatorioResultado.url);
    }
    setModalPreviewAberto(false);
    setRelatorioResultado(null);
  };

  return (
    <div className="plan lotacao-page">
      {/* CABEÇALHO */}
      <div className="title">
        <div>
          <h1>Lotação</h1>
          <p>
            Resultado do planejamento organizado por grupo ·{' '}
            <strong>
              Turma {turmaAtual?.nome.trim() ?? '—'} · Grupo {grupoAtual?.nome.trim() ?? '—'}
            </strong>
          </p>
        </div>
        <div className="plan-actions">
          <button
            type="button"
            className="btn secondary"
            disabled={!podeGerarPdf || gerandoPdf}
            onClick={() => void handleAbrirRelatorioPdf()}
            title={
              !podeGerarPdf
                ? 'Não existem dados de Lotação para gerar o relatório com os filtros selecionados.'
                : 'Gerar e visualizar Relatório de Lotação em PDF'
            }
            style={!podeGerarPdf ? {opacity: 0.6, cursor: 'not-allowed'} : undefined}
          >
            {gerandoPdf ? (
              <>
                <Loader2 size={14} className="spin" /> Gerando PDF…
              </>
            ) : (
              <>
                <FileDown size={14} /> Relatório em PDF
              </>
            )}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => window.print()}
            title="Imprimir quadro de lotação"
          >
            <Printer size={14} /> Imprimir
          </button>
          {temFiltroAtivo && (
            <button type="button" className="btn secondary" onClick={limparFiltros} title="Limpar filtros">
              <X size={14} /> Limpar filtros
            </button>
          )}
        </div>
      </div>

      {/* FILTROS NO TOPO */}
      <div className="filters plan-filters">
        <label className="f">
          <span>Semestre</span>
          <select value={semestreId} onChange={(e) => setSemestreId(e.target.value)}>
            <option value="">Todos</option>
            {semestres.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome} {s.ativo ? '(Ativo)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Período</span>
          <select
            value={periodoId}
            onChange={(e) => {
              setPeriodoId(e.target.value);
              setTurmaId('');
              setGrupoId('');
            }}
          >
            <option value="">Todos</option>
            {periodos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome.trim()}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Turma</span>
          <select
            value={turmaId}
            onChange={(e) => {
              setTurmaId(e.target.value);
              const gruposDaTurma = grupos.filter((g) => g.turma_id === e.target.value);
              setGrupoId(gruposDaTurma[0]?.id ?? '');
            }}
            disabled={!periodoId}
          >
            <option value="">{periodoId ? 'Selecione' : 'Selecione o período'}</option>
            {turmasFiltradas.map((t) => (
              <option key={t.id} value={t.id}>
                Turma {t.nome.trim()}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Grupo</span>
          <select
            value={grupoId}
            onChange={(e) => setGrupoId(e.target.value)}
            disabled={!turmaId}
          >
            <option value="">{turmaId ? 'Selecione' : 'Selecione a turma'}</option>
            {gruposFiltrados.map((g) => (
              <option key={g.id} value={g.id}>
                Grupo {g.nome.trim()}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Disciplina</span>
          <select
            value={disciplinaId}
            onChange={(e) => setDisciplinaId(e.target.value)}
            disabled={!periodoId}
          >
            <option value="">Todas</option>
            {disciplinasFiltradas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Local de estágio</span>
          <select value={localId} onChange={(e) => setLocalId(e.target.value)}>
            <option value="">Todos</option>
            {locais.map((l) => (
              <option key={l.id} value={l.id}>
                {l.sigla} — {l.nome_completo}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Preceptor</span>
          <select value={preceptorId} onChange={(e) => setPreceptorId(e.target.value)}>
            <option value="">Todos</option>
            {preceptores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome_completo.trim()} {!p.ativo ? '(Inativo)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Mês</span>
          <select value={mes} onChange={(e) => setMes(e.target.value)}>
            <option value="">Todos os meses</option>
            {opcoesMeses.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Situação</span>
          <select value={situacao} onChange={(e) => setSituacao(e.target.value)}>
            <option value="Distribuída">Distribuída (Padrão)</option>
            <option value="Todas">Todas as situações</option>
            <option value="Disponível">Disponível</option>
            <option value="Fechada">Fechada</option>
          </select>
        </label>

        <label className="preceptor-check-inativos" title="Incluir estudantes inativos no cadastro do grupo">
          <input
            type="checkbox"
            checked={incluirInativos}
            onChange={(e) => setIncluirInativos(e.target.checked)}
          />
          <span>Incluir estudantes inativos</span>
        </label>
      </div>

      {/* INDICADORES COMPACTOS DO GRUPO */}
      <div className="metrics plan-resumo lotacao-resumo">
        <div>
          <b>{resumo.quantidade_estudantes}</b>
          <span>Estudantes no grupo</span>
        </div>
        <div>
          <b>{resumo.disciplinas_previstas}</b>
          <span>Disciplinas previstas</span>
        </div>
        <div>
          <b>{resumo.dias_exigidos}</b>
          <span>Dias exigidos</span>
        </div>
        <div>
          <b style={{color: '#176d4b'}}>{resumo.dias_distribuidos}</b>
          <span>Dias distribuídos</span>
        </div>
        <div>
          <b style={{color: resumo.dias_restantes > 0 ? 'var(--blue)' : 'var(--muted)'}}>
            {resumo.dias_restantes}
          </b>
          <span>Dias restantes</span>
        </div>
        <div>
          <b style={{color: resumo.datas_fechadas_relacionadas > 0 ? 'var(--red)' : 'var(--muted)'}}>
            {resumo.datas_fechadas_relacionadas}
          </b>
          <span>Datas fechadas</span>
        </div>
        <div>
          <b style={{color: resumo.choques_existentes > 0 ? 'var(--red)' : 'var(--muted)'}}>
            {resumo.choques_existentes}
          </b>
          <span>Choques existentes</span>
        </div>
        <div>
          <b style={{color: resumo.alunos_adicionados > 0 ? '#12655f' : 'var(--muted)'}}>
            {resumo.alunos_adicionados}
          </b>
          <span>Alunos adicionados</span>
        </div>
      </div>

      {/* ÁREA PRINCIPAL: ESTUDANTES + ATIVIDADES PRÁTICAS */}
      {loadingCadastros || carregando ? (
        <div className="card plan-msg">
          <div className="carregando">Carregando lotação do Supabase…</div>
        </div>
      ) : erro || erroCadastros ? (
        <div className="card plan-msg">
          <div className="empty">
            <AlertCircle size={32} style={{color: 'var(--red)', marginBottom: 8}} />
            <p>Não foi possível consultar a lotação.</p>
            <p>{erro || erroCadastros}</p>
            <Botao onClick={() => void carregarLotacao()}>Tentar novamente</Botao>
          </div>
        </div>
      ) : !grupoId ? (
        <div className="card plan-msg">
          <div className="empty">
            <UsersRound size={36} style={{color: 'var(--blue)', marginBottom: 8}} />
            <h2>Selecione um grupo</h2>
            <p>Selecione um período, turma e grupo para visualizar os estudantes e a lotação das atividades práticas.</p>
          </div>
        </div>
      ) : (
        <div className="lotacao-workspace">
          {/* BLOCO 1: DADOS DOS ESTUDANTES */}
          <section className="card lotacao-estudantes">
            <div className="lotacao-secao-header">
              <h2>
                <UsersRound size={16} /> Estudantes do Grupo {grupoAtual?.nome.trim()}
              </h2>
              <span className="badge" style={{background: '#edf4f8', color: 'var(--navy)'}}>
                {dados?.estudantes.length ?? 0} estudante(s)
              </span>
            </div>

            <div className="scroll">
              <table>
                <colgroup>
                  <col style={{width: '24%'}} />
                  <col style={{width: '38%'}} />
                  <col style={{width: '22%'}} />
                  <col style={{width: '16%'}} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Matrícula</th>
                    <th>Nome completo</th>
                    <th>Contato</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {(dados?.estudantes ?? []).map((aluno: EstudanteLotacao) => (
                    <tr key={aluno.id}>
                      <td>
                        <span style={{fontFamily: 'monospace', fontWeight: 600}}>
                          {aluno.matricula}
                        </span>
                      </td>
                      <td>
                        <strong style={{color: 'var(--navy)'}}>{aluno.nome_completo}</strong>
                        {aluno.email && (
                          <small style={{display: 'block', color: 'var(--muted)'}}>
                            {aluno.email}
                          </small>
                        )}
                      </td>
                      <td>{aluno.telefone || '—'}</td>
                      <td>
                        <span className={`badge ${aluno.ativo ? 'green' : 'red'}`}>
                          {aluno.situacao}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {(dados?.estudantes.length ?? 0) === 0 && (
                <div className="empty" style={{padding: '32px 12px'}}>
                  <p>Nenhum estudante ativo foi encontrado para este grupo.</p>
                  <small style={{color: 'var(--muted)'}}>
                    Cadastre ou vincule estudantes a este grupo em Cadastros &gt; Alunos.
                  </small>
                </div>
              )}
            </div>
          </section>

          {/* BLOCO 2: LOTAÇÃO DAS ATIVIDADES PRÁTICAS */}
          <section className="card lotacao-atividades">
            <div className="lotacao-secao-header">
              <h2>
                <CalendarDays size={16} /> Atividades Práticas do Grupo {grupoAtual?.nome.trim()}
              </h2>
              <span className="badge" style={{background: '#edf4f8', color: 'var(--navy)'}}>
                {atividadesOrdenadas.length} atividade(s)
              </span>
            </div>

            <div className="scroll">
              <table>
                <colgroup>
                  <col style={{width: '12%'}} />
                  <col style={{width: '10%'}} />
                  <col style={{width: '11%'}} />
                  <col style={{width: '21%'}} />
                  <col style={{width: '18%'}} />
                  <col style={{width: '16%'}} />
                  <col style={{width: '12%'}} />
                </colgroup>
                <thead>
                  <tr>
                    <th onClick={() => alternarOrdenacao('data')} style={{cursor: 'pointer'}} title="Ordenar por data">
                      <span style={{display: 'inline-flex', alignItems: 'center', gap: 4}}>
                        Data <ArrowUpDown size={11} />
                      </span>
                    </th>
                    <th onClick={() => alternarOrdenacao('turno')} style={{cursor: 'pointer'}} title="Ordenar por turno">
                      <span style={{display: 'inline-flex', alignItems: 'center', gap: 4}}>
                        Turno <ArrowUpDown size={11} />
                      </span>
                    </th>
                    <th>Horário</th>
                    <th onClick={() => alternarOrdenacao('disciplina')} style={{cursor: 'pointer'}} title="Ordenar por disciplina">
                      <span style={{display: 'inline-flex', alignItems: 'center', gap: 4}}>
                        Disciplina <ArrowUpDown size={11} />
                      </span>
                    </th>
                    <th onClick={() => alternarOrdenacao('local')} style={{cursor: 'pointer'}} title="Ordenar por local">
                      <span style={{display: 'inline-flex', alignItems: 'center', gap: 4}}>
                        Local <ArrowUpDown size={11} />
                      </span>
                    </th>
                    <th onClick={() => alternarOrdenacao('preceptor')} style={{cursor: 'pointer'}} title="Ordenar por preceptor">
                      <span style={{display: 'inline-flex', alignItems: 'center', gap: 4}}>
                        Preceptor <ArrowUpDown size={11} />
                      </span>
                    </th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {atividadesOrdenadas.map((ativ: AtividadeLotacao) => {
                    const selecionada = atividadeSelecionada?.id === ativ.id;
                    const temVolantes = ativ.volantes.length > 0;

                    return (
                      <tr
                        key={ativ.id}
                        className={`linha-clicavel ${ativ.tem_choque ? 'linha-choque' : ''} ${selecionada ? 'linha-atividade-selecionada' : ''}`}
                        onClick={() => setAtividadeSelecionada(ativ)}
                        title="Clique para visualizar o detalhamento completo desta atividade"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setAtividadeSelecionada(ativ);
                          }
                        }}
                      >
                        <td>
                          <span style={{fontWeight: 600, color: 'var(--navy)'}}>
                            {formatarDataBr(ativ.data_atividade)}
                          </span>
                          <small style={{display: 'block', color: 'var(--muted)'}}>
                            {ativ.dia_semana}
                          </small>
                        </td>
                        <td>
                          <span>{ativ.turno}</span>
                        </td>
                        <td>
                          {/* HORÁRIOS OBRIGATÓRIOS NA LOTAÇÃO */}
                          <span className="horario-lotacao">
                            <Clock size={11} /> {ativ.horario_inicio}–{ativ.horario_fim}
                          </span>
                        </td>
                        <td>
                          <span style={{fontWeight: 600, color: '#173f5f'}}>
                            {ativ.disciplina_nome}
                          </span>
                        </td>
                        <td>
                          <span title={ativ.local_nome} style={{fontWeight: 600}}>
                            {ativ.local_sigla}
                          </span>
                          <small style={{display: 'block', color: 'var(--muted)'}}>
                            {ativ.local_nome}
                          </small>
                        </td>
                        <td>
                          <span>{ativ.preceptor_nome}</span>
                        </td>
                        <td>
                          <div style={{display: 'flex', flexDirection: 'column', gap: 3}}>
                            <span
                              className={`badge ${
                                ativ.situacao === 'Distribuída'
                                  ? 'green'
                                  : ativ.situacao === 'Fechada'
                                    ? 'red'
                                    : 'blue'
                              }`}
                            >
                              {ativ.situacao}
                            </span>
                            {ativ.tem_choque && (
                              <span
                                className="badge red"
                                style={{fontSize: 9, padding: '2px 4px'}}
                                title={ativ.choque_detalhe}
                              >
                                <AlertTriangle size={10} style={{marginRight: 2}} /> Choque
                              </span>
                            )}
                            {temVolantes && (
                              <span className="volante-indicador" style={{fontSize: 9, padding: '1px 5px'}}>
                                +{ativ.volantes.length} volante{ativ.volantes.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {atividadesOrdenadas.length === 0 && (
                <div className="empty" style={{padding: '36px 12px'}}>
                  <p>Nenhuma atividade prática distribuída foi encontrada para os filtros selecionados.</p>
                  <small style={{color: 'var(--muted)'}}>
                    Realize a distribuição de grupos para esta disciplina e período na Central de Planejamento.
                  </small>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* PAINEL LATERAL (DRAWER) DE DETALHES DA ATIVIDADE */}
      {atividadeSelecionada && (
        <div
          className="preceptores-drawer-backdrop"
          onClick={() => setAtividadeSelecionada(null)}
          role="dialog"
          aria-modal="true"
        >
          <aside
            className="preceptores-drawer lotacao-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Detalhes da atividade"
          >
            {/* CABEÇALHO DO DRAWER */}
            <header className="drawer-header">
              <div style={{minWidth: 0}}>
                <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                  <BookOpen size={18} style={{color: 'var(--blue)'}} />
                  <h2 style={{margin: 0, fontSize: 16, color: 'var(--navy)'}}>
                    {atividadeSelecionada.disciplina_nome}
                  </h2>
                </div>
                <div className="drawer-subtitulo">
                  <span>
                    Data: <b>{formatarDataBr(atividadeSelecionada.data_atividade)}</b> (
                    {atividadeSelecionada.dia_semana})
                  </span>
                  <span
                    className={`badge ${
                      atividadeSelecionada.situacao === 'Distribuída'
                        ? 'green'
                        : atividadeSelecionada.situacao === 'Fechada'
                          ? 'red'
                          : 'blue'
                    }`}
                  >
                    {atividadeSelecionada.situacao}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn secondary"
                style={{padding: '6px 8px'}}
                onClick={() => setAtividadeSelecionada(null)}
                title="Fechar detalhes"
                aria-label="Fechar detalhes"
              >
                <X size={16} />
              </button>
            </header>

            {/* CORPO DO DRAWER */}
            <div className="drawer-corpo">
              {/* ALERTA DE CHOQUE SE HOUVER */}
              {atividadeSelecionada.tem_choque && (
                <div className="alerta-choque-box">
                  <AlertTriangle size={16} style={{color: 'var(--red)', flexShrink: 0}} />
                  <div>
                    <strong style={{color: 'var(--red)'}}>Choque Identificado</strong>
                    <p style={{margin: '2px 0 0', fontSize: 12}}>
                      {atividadeSelecionada.choque_detalhe}
                    </p>
                  </div>
                </div>
              )}

              {/* DADOS DA ATIVIDADE */}
              <div className="drawer-secao cadastral">
                <div className="cadastral-item">
                  <Clock size={13} style={{color: 'var(--muted)'}} />
                  <span>Turno e Horário:</span>
                  <b>
                    {atividadeSelecionada.turno} ({atividadeSelecionada.horario_inicio} às{' '}
                    {atividadeSelecionada.horario_fim})
                  </b>
                </div>
                <div className="cadastral-item">
                  <Stethoscope size={13} style={{color: 'var(--muted)'}} />
                  <span>Preceptor:</span>
                  <b>{atividadeSelecionada.preceptor_nome}</b>
                  {atividadeSelecionada.preceptor_telefone && (
                    <small style={{color: 'var(--muted)', marginLeft: 4}}>
                      ({atividadeSelecionada.preceptor_telefone})
                    </small>
                  )}
                </div>
                <div className="cadastral-item">
                  <Building2 size={13} style={{color: 'var(--muted)'}} />
                  <span>Local:</span>
                  <b>
                    {atividadeSelecionada.local_sigla} — {atividadeSelecionada.local_nome}
                  </b>
                </div>
                <div className="cadastral-item">
                  <span style={{marginLeft: 19, color: 'var(--muted)'}}>Endereço:</span>
                  <span>{atividadeSelecionada.local_endereco || 'Não informado'}</span>
                </div>
                <div className="cadastral-item">
                  <UsersRound size={13} style={{color: 'var(--muted)'}} />
                  <span>Grupo:</span>
                  <b>Grupo {atividadeSelecionada.grupo_nome}</b>
                </div>
                {atividadeSelecionada.motivo_fechamento && (
                  <div className="cadastral-item" style={{color: 'var(--red)'}}>
                    <AlertCircle size={13} />
                    <span>Motivo fechamento:</span>
                    <b>{atividadeSelecionada.motivo_fechamento}</b>
                  </div>
                )}
                {atividadeSelecionada.observacao && (
                  <div className="cadastral-item">
                    <Info size={13} style={{color: 'var(--muted)'}} />
                    <span>Observação:</span>
                    <span>{atividadeSelecionada.observacao}</span>
                  </div>
                )}
              </div>

              {/* ALUNOS VOLANTES ADICIONADOS À ATIVIDADE */}
              {atividadeSelecionada.volantes.length > 0 && (
                <div className="drawer-secao">
                  <div className="drawer-datas-cabecalho">
                    <h3 style={{margin: 0, fontSize: 14, color: '#12655f'}}>
                      Alunos adicionados à atividade ({atividadeSelecionada.volantes.length})
                    </h3>
                  </div>
                  <div className="drawer-datas-lista">
                    {atividadeSelecionada.volantes.map((v) => (
                      <div key={v.id} className="volante-card-detalhe">
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                          <strong style={{color: 'var(--navy)'}}>{v.nome_completo}</strong>
                          <span className="badge green" style={{fontSize: 9, padding: '2px 5px'}}>
                            Aluno adicionado
                          </span>
                        </div>
                        <div style={{fontSize: 11, color: 'var(--muted)', display: 'grid', gap: 2, marginTop: 4}}>
                          <div>Matrícula: <b>{v.matricula}</b></div>
                          <div>Contato: <b>{v.telefone}</b> · E-mail: <b>{v.email}</b></div>
                          <div>
                            Grupo da atividade: <b>{v.grupo_atividade_nome}</b>
                            {v.grupo_oficial_nome && (
                              <span> · Grupo de origem: <b>{v.grupo_oficial_nome}</b></span>
                            )}
                          </div>
                          {v.observacao && <div>Observação: {v.observacao}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ESTUDANTES REGULARES DO GRUPO */}
              <div className="drawer-secao">
                <div className="drawer-datas-cabecalho">
                  <h3 style={{margin: 0, fontSize: 14, color: 'var(--navy)'}}>
                    Estudantes regulares do grupo ({dados?.estudantes.length ?? 0})
                  </h3>
                </div>
                <div className="drawer-estudantes-mini">
                  {(dados?.estudantes ?? []).map((e) => (
                    <div key={e.id} className="estudante-mini-linha">
                      <span>{e.nome_completo}</span>
                      <small style={{color: 'var(--muted)'}}>{e.matricula}</small>
                    </div>
                  ))}
                </div>
              </div>

              {/* AÇÃO: ABRIR NA CENTRAL DE PLANEJAMENTO */}
              <div style={{marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)'}}>
                <button
                  type="button"
                  className="btn"
                  style={{width: '100%', justifyContent: 'center'}}
                  onClick={() => abrirNaCentral(atividadeSelecionada)}
                >
                  <ExternalLink size={14} /> Abrir na Central de Planejamento
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* MODAL DE PRÉVIA DO RELATÓRIO DE LOTAÇÃO EM PDF */}
      {modalPreviewAberto && relatorioResultado && (
        <div
          className="pdf-preview-backdrop"
          onClick={fecharModalPreview}
          role="dialog"
          aria-modal="true"
          aria-label="Prévia do Relatório de Lotação em PDF"
        >
          <div className="pdf-preview-modal" onClick={(e) => e.stopPropagation()}>
            <header className="pdf-preview-header">
              <div className="pdf-preview-header-info">
                <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                  <FileDown size={20} style={{color: 'var(--blue)'}} />
                  <h2 style={{margin: 0, fontSize: 16, color: 'var(--navy)'}}>
                    Relatório de Lotação das Atividades Práticas
                  </h2>
                </div>
                <p style={{margin: '2px 0 0 0', fontSize: 12, color: 'var(--muted)'}}>
                  Grupo <b>{grupoAtual?.nome.trim()}</b> · {relatorioResultado.totalDisciplinas} disciplina(s) · {relatorioResultado.totalPaginas} página(s) gerada(s)
                </p>
              </div>
              <button
                type="button"
                className="btn-fechar"
                onClick={fecharModalPreview}
                title="Fechar prévia"
              >
                <X size={18} />
              </button>
            </header>

            <div className="pdf-preview-body">
              <iframe
                src={relatorioResultado.url}
                className="pdf-preview-iframe"
                title="Prévia do Relatório de Lotação em PDF"
              />
            </div>

            <footer className="pdf-preview-footer">
              <div className="pdf-preview-filename">
                <span>Arquivo:</span>
                <code>{relatorioResultado.nomeArquivo}</code>
              </div>
              <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={fecharModalPreview}
                >
                  Fechar
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => baixarArquivoPDF(relatorioResultado.blob, relatorioResultado.nomeArquivo)}
                >
                  <Download size={14} /> Baixar PDF
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
