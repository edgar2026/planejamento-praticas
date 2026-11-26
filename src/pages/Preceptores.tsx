import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Stethoscope,
  X,
  Search,
  ChevronDown,
  ChevronRight,
  Clock,
  Phone,
  UserCheck,
  UserX,
  AlertCircle,
  HelpCircle,
  Info,
  Building2,
  BookOpen,
} from 'lucide-react';
import {useCadastros} from '../hooks/useCadastros';
import {Botao} from '../components/UI';
import {
  consultarVisaoPreceptores,
  formatarDataBr,
  formatarLocaisResumo,
  formatarMesExtenso,
  formatarTurnosResumo,
  type LinhaPreceptorVisao,
  type DataPreceptorAgrupada,
  type FiltrosPreceptores,
  type ResultadoPreceptoresVisao,
} from '../services/preceptoresVisao';

const TOOLTIP_DIAS_PROGRAMADOS =
  'Este indicador considera as datas com grupos distribuídos. A confirmação de dias efetivamente trabalhados será implementada quando o fluxo de execução for definido.';

const TURNOS = ['Manhã', 'Tarde', 'Noite'];
const SITUACOES = ['Disponível', 'Distribuída', 'Fechada'];

export default function Preceptores() {
  const {cadastros, loading: loadingCadastros, erro: erroCadastros} = useCadastros();

  const mesAtualPadrao = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const semestres = cadastros?.semestres ?? [];
  const periodos = cadastros?.periodos ?? [];
  const disciplinas = cadastros?.disciplinas ?? [];
  const preceptoresCadastrados = cadastros?.preceptores ?? [];
  const locais = cadastros?.locais ?? [];

  // Semestre ativo padrão
  const semestreAtivo = useMemo(() => semestres.find((s) => s.ativo), [semestres]);

  const [semestreId, setSemestreId] = useState('');
  const [mes, setMes] = useState(mesAtualPadrao);
  const [periodoId, setPeriodoId] = useState('');
  const [disciplinaId, setDisciplinaId] = useState('');
  const [preceptorId, setPreceptorId] = useState('');
  const [localId, setLocalId] = useState('');
  const [turno, setTurno] = useState('');
  const [situacao, setSituacao] = useState('');
  const [incluirInativos, setIncluirInativos] = useState(false);
  const [busca, setBusca] = useState('');

  // Preceptor selecionado para o painel lateral
  const [preceptorSelecionadoId, setPreceptorSelecionadoId] = useState<string | null>(null);
  const [expandirHorarios, setExpandirHorarios] = useState<Record<string, boolean>>({});
  const [expandirGrupos, setExpandirGrupos] = useState<Record<string, boolean>>({});

  // Estados de dados
  const [dados, setDados] = useState<ResultadoPreceptoresVisao | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  // Seleciona automaticamente o semestre ativo ao carregar cadastros
  useEffect(() => {
    if (semestreAtivo && !semestreId) {
      setSemestreId(semestreAtivo.id);
    }
  }, [semestreAtivo, semestreId]);

  // Lista de meses disponíveis para o filtro
  const opcoesMeses = useMemo(() => {
    const mesesSet = new Set<string>();
    // Sempre inclui o mês atual
    mesesSet.add(mesAtualPadrao);

    // Se houver semestre selecionado ou ativo, inclui todos os meses do semestre
    const sem = semestres.find((s) => s.id === (semestreId || semestreAtivo?.id));
    if (sem?.data_inicio && sem?.data_fim) {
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
    }

    return [...mesesSet].sort();
  }, [mesAtualPadrao, semestreId, semestreAtivo, semestres]);

  // Consulta de dados
  const carregarPreceptores = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const filtros: FiltrosPreceptores = {
        semestre_id: semestreId,
        mes,
        periodo_id: periodoId,
        disciplina_id: disciplinaId,
        preceptor_id: preceptorId,
        local_id: localId,
        turno,
        situacao,
        incluir_inativos: incluirInativos,
      };
      const resultado = await consultarVisaoPreceptores(filtros);
      setDados(resultado);
    } catch (e) {
      setDados(null);
      setErro(e instanceof Error ? e.message : 'Não foi possível consultar os preceptores no Supabase.');
    } finally {
      setCarregando(false);
    }
  }, [
    semestreId,
    mes,
    periodoId,
    disciplinaId,
    preceptorId,
    localId,
    turno,
    situacao,
    incluirInativos,
  ]);

  useEffect(() => {
    void carregarPreceptores();
  }, [carregarPreceptores]);

  // Limpar filtros voltando para o padrão (semestre ativo, mês atual, demais Todos)
  const limparFiltros = () => {
    setSemestreId(semestreAtivo?.id ?? '');
    setMes(mesAtualPadrao);
    setPeriodoId('');
    setDisciplinaId('');
    setPreceptorId('');
    setLocalId('');
    setTurno('');
    setSituacao('');
    setIncluirInativos(false);
    setBusca('');
    setPreceptorSelecionadoId(null);
  };

  const temFiltroAtivo =
    semestreId !== (semestreAtivo?.id ?? '') ||
    mes !== mesAtualPadrao ||
    !!periodoId ||
    !!disciplinaId ||
    !!preceptorId ||
    !!localId ||
    !!turno ||
    !!situacao ||
    incluirInativos ||
    !!busca;

  // Filtragem local por texto de busca
  const preceptoresFiltrados = useMemo(() => {
    const lista = dados?.preceptores ?? [];
    if (!busca.trim()) return lista;
    const termo = busca.trim().toLowerCase();
    return lista.filter((p) => {
      const nome = p.nome_completo.toLowerCase();
      const locaisNomes = p.locais.map((l) => `${l.sigla} ${l.nome}`.toLowerCase()).join(' ');
      const turnosNomes = p.turnos.map((t) => t.toLowerCase()).join(' ');
      const discNomes = p.disciplinas.map((d) => d.nome.toLowerCase()).join(' ');
      return (
        nome.includes(termo) ||
        locaisNomes.includes(termo) ||
        turnosNomes.includes(termo) ||
        discNomes.includes(termo)
      );
    });
  }, [dados?.preceptores, busca]);

  // Preceptor selecionado para o Drawer
  const preceptorSelecionado: LinhaPreceptorVisao | null = useMemo(() => {
    if (!preceptorSelecionadoId || !dados?.preceptores) return null;
    return dados.preceptores.find((p) => p.preceptor_id === preceptorSelecionadoId) ?? null;
  }, [preceptorSelecionadoId, dados?.preceptores]);

  // Disciplinas filtradas pelo período selecionado
  const disciplinasFiltradas = useMemo(() => {
    if (!periodoId) return disciplinas;
    return disciplinas.filter((d) => d.periodo_id === periodoId);
  }, [disciplinas, periodoId]);

  // Alterna expansão de horário da oferta
  const toggleHorario = (chave: string) => {
    setExpandirHorarios((prev) => ({...prev, [chave]: !prev[chave]}));
  };

  // Alterna expansão de grupos da data
  const toggleGrupos = (chave: string) => {
    setExpandirGrupos((prev) => ({...prev, [chave]: !prev[chave]}));
  };

  const totais = dados?.totais ?? {
    preceptores_encontrados: 0,
    datas_ativas: 0,
    datas_disponiveis: 0,
    datas_distribuidas: 0,
    datas_fechadas: 0,
    dias_programados: 0,
  };

  return (
    <div className="plan preceptores-page">
      <div className="title">
        <div>
          <h1>Preceptores</h1>
          <p>Visão mensal das datas, locais e turnos de atuação de cada preceptor.</p>
        </div>
        <div className="plan-actions">
          {temFiltroAtivo && (
            <button className="btn secondary" onClick={limparFiltros} title="Limpar todos os filtros">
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
          <span>Mês (Obrigatório)</span>
          <select value={mes} onChange={(e) => setMes(e.target.value)}>
            {opcoesMeses.map((m) => (
              <option key={m} value={m}>
                {formatarMesExtenso(m)} {m === mesAtualPadrao ? '• Atual' : ''}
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
              setDisciplinaId('');
            }}
          >
            <option value="">Todos</option>
            {periodos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Disciplina</span>
          <select value={disciplinaId} onChange={(e) => setDisciplinaId(e.target.value)}>
            <option value="">Todas</option>
            {disciplinasFiltradas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Preceptor</span>
          <select value={preceptorId} onChange={(e) => setPreceptorId(e.target.value)}>
            <option value="">Todos</option>
            {preceptoresCadastrados.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome_completo.trim()} {!p.ativo ? '(Inativo)' : ''}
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
          <span>Turno</span>
          <select value={turno} onChange={(e) => setTurno(e.target.value)}>
            <option value="">Todos</option>
            {TURNOS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Situação da data</span>
          <select value={situacao} onChange={(e) => setSituacao(e.target.value)}>
            <option value="">Todas</option>
            {SITUACOES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="preceptor-check-inativos" title="Incluir preceptores inativos para consulta histórica">
          <input
            type="checkbox"
            checked={incluirInativos}
            onChange={(e) => setIncluirInativos(e.target.checked)}
          />
          <span>Incluir inativos</span>
        </label>
      </div>

      {/* INDICADORES COMPACTOS */}
      <div className="metrics six plan-resumo">
        <div>
          <b>{totais.preceptores_encontrados}</b>
          <span>Preceptores encontrados</span>
        </div>
        <div>
          <b>{totais.datas_ativas}</b>
          <span>Datas ativas</span>
        </div>
        <div>
          <b style={{color: 'var(--blue)'}}>{totais.datas_disponiveis}</b>
          <span>Datas disponíveis</span>
        </div>
        <div>
          <b style={{color: '#176d4b'}}>{totais.datas_distribuidas}</b>
          <span>Datas distribuídas</span>
        </div>
        <div>
          <b style={{color: 'var(--red)'}}>{totais.datas_fechadas}</b>
          <span>Datas fechadas</span>
        </div>
        <div title={TOOLTIP_DIAS_PROGRAMADOS} style={{cursor: 'help'}}>
          <b style={{color: 'var(--navy)'}}>{totais.dias_programados}</b>
          <span style={{display: 'inline-flex', alignItems: 'center', gap: 4}}>
            Dias programados <HelpCircle size={11} aria-hidden="true" />
          </span>
        </div>
        <div className="resumo-pesquisa">
          <div className="search">
            <Search size={15} />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar preceptor, local ou disciplina"
              aria-label="Buscar preceptor, local ou disciplina"
            />
          </div>
          <button
            className="btn secondary limpar-pesquisa"
            title="Limpar busca"
            disabled={!busca}
            onClick={() => setBusca('')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* ÁREA PRINCIPAL DA TABELA */}
      {loadingCadastros || carregando ? (
        <div className="card plan-msg">
          <div className="carregando">Carregando dados dos preceptores no Supabase…</div>
        </div>
      ) : erro || erroCadastros ? (
        <div className="card plan-msg">
          <div className="empty">
            <AlertCircle size={32} style={{color: 'var(--red)', marginBottom: 8}} />
            <p>Não foi possível consultar os preceptores.</p>
            <p>{erro || erroCadastros}</p>
            <Botao onClick={() => void carregarPreceptores()}>Tentar novamente</Botao>
          </div>
        </div>
      ) : (
        <div className="workspace plan-workspace">
          <div className="card plan-tabela">
            <div className="scroll">
              <table>
                <colgroup>
                  <col style={{width: '26%'}} />
                  <col style={{width: '9%'}} />
                  <col style={{width: '9%'}} />
                  <col style={{width: '9%'}} />
                  <col style={{width: '9%'}} />
                  <col style={{width: '10%'}} />
                  <col style={{width: '15%'}} />
                  <col style={{width: '13%'}} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Nome do preceptor</th>
                    <th>Datas ativas</th>
                    <th>Datas disponíveis</th>
                    <th>Datas distribuídas</th>
                    <th>Datas fechadas</th>
                    <th title={TOOLTIP_DIAS_PROGRAMADOS} style={{cursor: 'help'}}>
                      Dias programados <HelpCircle size={11} style={{verticalAlign: 'middle'}} />
                    </th>
                    <th>Locais de atuação</th>
                    <th>Turnos programados</th>
                  </tr>
                </thead>
                <tbody>
                  {preceptoresFiltrados.map((p) => {
                    const locaisFormatados = formatarLocaisResumo(p.locais);
                    const turnosFormatados = formatarTurnosResumo(p.turnos);
                    const selecionado = preceptorSelecionadoId === p.preceptor_id;

                    return (
                      <tr
                        key={p.preceptor_id}
                        className={`linha-clicavel ${selecionado ? 'linha-preceptor-selecionada' : ''}`}
                        onClick={() => setPreceptorSelecionadoId(p.preceptor_id)}
                        title="Clique para visualizar o detalhamento completo deste preceptor"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPreceptorSelecionadoId(p.preceptor_id);
                          }
                        }}
                      >
                        <td>
                          <div style={{display: 'flex', alignItems: 'center', gap: 6}}>
                            <span style={{fontWeight: 600, color: 'var(--navy)'}}>{p.nome_completo}</span>
                            {!p.ativo && (
                              <span className="badge red" style={{fontSize: 9, padding: '2px 5px'}}>
                                Inativo
                              </span>
                            )}
                          </div>
                          {p.telefone && <small style={{color: 'var(--muted)'}}>{p.telefone}</small>}
                        </td>
                        <td>{p.datas_ativas}</td>
                        <td>
                          <span className={p.datas_disponiveis > 0 ? 'numero-destaque azul' : ''}>
                            {p.datas_disponiveis}
                          </span>
                        </td>
                        <td>
                          <span className={p.datas_distribuidas > 0 ? 'numero-destaque verde' : ''}>
                            {p.datas_distribuidas}
                          </span>
                        </td>
                        <td>
                          <span className={p.datas_fechadas > 0 ? 'numero-destaque vermelho' : ''}>
                            {p.datas_fechadas}
                          </span>
                        </td>
                        <td>
                          <strong title={TOOLTIP_DIAS_PROGRAMADOS} style={{color: 'var(--navy)'}}>
                            {p.dias_programados}
                          </strong>
                        </td>
                        <td>
                          <span className="locais-resumo" title={locaisFormatados.tooltip}>
                            {locaisFormatados.texto}
                          </span>
                        </td>
                        <td>{turnosFormatados}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {preceptoresFiltrados.length === 0 && (
                <div className="empty" style={{padding: '36px 16px'}}>
                  <p>
                    Nenhum preceptor encontrado para os filtros selecionados no mês de{' '}
                    <strong>{formatarMesExtenso(mes)}</strong>.
                  </p>
                  {temFiltroAtivo && (
                    <Botao secundario onClick={limparFiltros}>
                      Restaurar filtros
                    </Botao>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PAINEL LATERAL (DRAWER) DE DETALHES DO PRECEPTOR */}
      {preceptorSelecionado && (
        <div
          className="preceptores-drawer-backdrop"
          onClick={() => setPreceptorSelecionadoId(null)}
          role="dialog"
          aria-modal="true"
        >
          <aside
            className="preceptores-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Detalhes do preceptor"
          >
            {/* CABEÇALHO DO DRAWER */}
            <header className="drawer-header">
              <div style={{minWidth: 0}}>
                <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                  <Stethoscope size={18} style={{color: 'var(--blue)'}} />
                  <h2 style={{margin: 0, fontSize: 17, color: 'var(--navy)'}}>
                    {preceptorSelecionado.nome_completo}
                  </h2>
                </div>
                <div className="drawer-subtitulo">
                  <span>Mês consultado: <b>{formatarMesExtenso(mes)}</b></span>
                  {preceptorSelecionado.ativo ? (
                    <span className="badge green" style={{fontSize: 10, padding: '2px 6px'}}>
                      <UserCheck size={11} style={{marginRight: 3}} /> Ativo
                    </span>
                  ) : (
                    <span className="badge red" style={{fontSize: 10, padding: '2px 6px'}}>
                      <UserX size={11} style={{marginRight: 3}} /> Inativo
                    </span>
                  )}
                </div>
              </div>
              <button
                className="btn secondary"
                style={{padding: '6px 8px'}}
                onClick={() => setPreceptorSelecionadoId(null)}
                title="Fechar detalhes"
                aria-label="Fechar detalhes"
              >
                <X size={16} />
              </button>
            </header>

            {/* CORPO DO DRAWER */}
            <div className="drawer-corpo">
              {/* DADOS CADASTRAIS */}
              <div className="drawer-secao cadastral">
                <div className="cadastral-item">
                  <Phone size={13} style={{color: 'var(--muted)'}} />
                  <span>Contato:</span>
                  <b>{preceptorSelecionado.telefone || 'Não informado'}</b>
                </div>
                {!preceptorSelecionado.ativo && preceptorSelecionado.data_inativacao && (
                  <div className="cadastral-item">
                    <Info size={13} style={{color: 'var(--red)'}} />
                    <span>Inativado em:</span>
                    <b>{formatarDataBr(preceptorSelecionado.data_inativacao)}</b>
                  </div>
                )}
              </div>

              {/* INDICADORES DO PRECEPTOR */}
              <div className="drawer-indicadores">
                <div className="card-metrica">
                  <b>{preceptorSelecionado.datas_ativas}</b>
                  <span>Datas ativas</span>
                </div>
                <div className="card-metrica">
                  <b style={{color: 'var(--blue)'}}>{preceptorSelecionado.datas_disponiveis}</b>
                  <span>Disponíveis</span>
                </div>
                <div className="card-metrica">
                  <b style={{color: '#176d4b'}}>{preceptorSelecionado.datas_distribuidas}</b>
                  <span>Distribuídas</span>
                </div>
                <div className="card-metrica">
                  <b style={{color: 'var(--red)'}}>{preceptorSelecionado.datas_fechadas}</b>
                  <span>Fechadas</span>
                </div>
                <div className="card-metrica" title={TOOLTIP_DIAS_PROGRAMADOS} style={{cursor: 'help'}}>
                  <b style={{color: 'var(--navy)'}}>{preceptorSelecionado.dias_programados}</b>
                  <span style={{display: 'inline-flex', alignItems: 'center', gap: 3}}>
                    Dias programados <HelpCircle size={10} />
                  </span>
                </div>
              </div>

              {/* DISCIPLINAS E LOCAIS */}
              <div className="drawer-secao tags-secao">
                <div className="tags-bloco">
                  <span className="tags-titulo">
                    <BookOpen size={13} /> Disciplinas no mês:
                  </span>
                  <div className="tags-lista">
                    {preceptorSelecionado.disciplinas.length > 0 ? (
                      preceptorSelecionado.disciplinas.map((d) => (
                        <span key={d.id} className="tag-chip">
                          {d.nome}
                        </span>
                      ))
                    ) : (
                      <small style={{color: 'var(--muted)'}}>Nenhuma</small>
                    )}
                  </div>
                </div>

                <div className="tags-bloco">
                  <span className="tags-titulo">
                    <Building2 size={13} /> Locais de atuação:
                  </span>
                  <div className="tags-lista">
                    {preceptorSelecionado.locais.length > 0 ? (
                      preceptorSelecionado.locais.map((l) => (
                        <span key={l.id} className="tag-chip" title={l.nome}>
                          <b>{l.sigla}</b> — {l.nome}
                        </span>
                      ))
                    ) : (
                      <small style={{color: 'var(--muted)'}}>Nenhum</small>
                    )}
                  </div>
                </div>

                <div className="tags-bloco">
                  <span className="tags-titulo">
                    <Clock size={13} /> Turnos:
                  </span>
                  <div className="tags-lista">
                    {preceptorSelecionado.turnos.length > 0 ? (
                      preceptorSelecionado.turnos.map((t) => (
                        <span key={t} className="tag-chip">
                          {t}
                        </span>
                      ))
                    ) : (
                      <small style={{color: 'var(--muted)'}}>Nenhum</small>
                    )}
                  </div>
                </div>
              </div>

              {/* LISTA INDIVIDUAL DE DATAS DA ATIVIDADE */}
              <div className="drawer-secao">
                <div className="drawer-datas-cabecalho">
                  <h3 style={{margin: 0, fontSize: 14, color: 'var(--navy)'}}>
                    Datas da atividade ({preceptorSelecionado.datas.length})
                  </h3>
                  <small style={{color: 'var(--muted)'}}>
                    Agrupamento automático por data, local e turno
                  </small>
                </div>

                {preceptorSelecionado.datas.length === 0 ? (
                  <p className="empty" style={{padding: '24px 8px'}}>
                    Nenhuma atividade planejada para este preceptor no mês de{' '}
                    {formatarMesExtenso(mes)}.
                  </p>
                ) : (
                  <div className="drawer-datas-lista">
                    {preceptorSelecionado.datas.map((dataItem: DataPreceptorAgrupada) => {
                      const temGrupos = dataItem.grupos.length > 0;
                      const gruposAbertos = expandirGrupos[dataItem.chave] ?? false;
                      const horarioAberto = expandirHorarios[dataItem.chave] ?? false;

                      return (
                        <article key={dataItem.chave} className="data-card">
                          <div className="data-card-topo">
                            <div>
                              <strong className="data-card-data">
                                {formatarDataBr(dataItem.data_atividade)}
                              </strong>
                              <span className="data-card-dia">{dataItem.dia_semana}</span>
                              {dataItem.fim_de_semana && (
                                <span className="tag-fim-semana">Fim de semana</span>
                              )}
                            </div>
                            <div>
                              {dataItem.situacao === 'Distribuída' && (
                                <span className="badge green">Distribuída</span>
                              )}
                              {dataItem.situacao === 'Fechada' && (
                                <span className="badge red">Fechada</span>
                              )}
                              {dataItem.situacao === 'Disponível' && (
                                <span className="badge blue">Disponível</span>
                              )}
                            </div>
                          </div>

                          <div className="data-card-detalhes">
                            <div>
                              <b>Disciplina:</b> {dataItem.disciplina_nome}
                            </div>
                            <div>
                              <b>Local:</b> {dataItem.local_sigla} — {dataItem.local_nome}
                            </div>
                            <div>
                              <b>Turno:</b> {dataItem.turno}
                            </div>
                            {dataItem.motivo_fechamento && (
                              <div style={{color: 'var(--red)'}}>
                                <b>Motivo fechamento:</b> {dataItem.motivo_fechamento}
                              </div>
                            )}
                            {dataItem.observacao && (
                              <div>
                                <b>Observação:</b> {dataItem.observacao}
                              </div>
                            )}
                          </div>

                          {/* INFORMAÇÕES DE GRUPOS E ALUNOS VOLANTES */}
                          <div className="data-card-participantes">
                            <div className="participantes-resumo">
                              <span>
                                <b>Grupos:</b>{' '}
                                {temGrupos
                                  ? dataItem.grupos.map((g) => g.nome).join(', ')
                                  : 'Nenhum grupo alocado'}
                              </span>
                              {temGrupos && (
                                <button
                                  type="button"
                                  className="btn-link"
                                  onClick={() => toggleGrupos(dataItem.chave)}
                                >
                                  {gruposAbertos ? (
                                    <>
                                      <ChevronDown size={13} /> Ocultar grupos (
                                      {dataItem.quantidade_grupos})
                                    </>
                                  ) : (
                                    <>
                                      <ChevronRight size={13} /> Detalhes dos grupos (
                                      {dataItem.quantidade_grupos})
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {/* Alunos volantes adicionados */}
                            {dataItem.quantidade_volantes > 0 && (
                              <div className="volante-tag-card">
                                <span>
                                  {dataItem.quantidade_volantes} aluno
                                  {dataItem.quantidade_volantes > 1 ? 's' : ''} volante
                                  {dataItem.quantidade_volantes > 1 ? 's' : ''} adicionado
                                  {dataItem.quantidade_volantes > 1 ? 's' : ''}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* DETALHE EXPANSÍVEL DOS GRUPOS */}
                          {gruposAbertos && temGrupos && (
                            <div className="grupos-expandidos">
                              {dataItem.grupos.map((g) => (
                                <div key={g.id} className="grupo-linha">
                                  <span>
                                    <b>{g.nome}</b> · Turma {g.turma}
                                  </span>
                                  <span className="badge-tipo">{g.tipo_distribuicao}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* CONSULTA DO HORÁRIO ARMAZENADO NA OFERTA */}
                          <div className="data-card-horario">
                            <button
                              type="button"
                              className="btn-link horario-toggle"
                              onClick={() => toggleHorario(dataItem.chave)}
                            >
                              <Clock size={12} />
                              {horarioAberto
                                ? 'Ocultar horário da oferta'
                                : 'Consultar horário da oferta'}
                            </button>
                            {horarioAberto && (
                              <div className="horario-conteudo">
                                {dataItem.horario_inicio && dataItem.horario_fim ? (
                                  <span>
                                    Horário cadastrado na oferta:{' '}
                                    <strong>
                                      {dataItem.horario_inicio} às {dataItem.horario_fim}
                                    </strong>
                                  </span>
                                ) : (
                                  <span>Horário não definido na oferta de prática.</span>
                                )}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
