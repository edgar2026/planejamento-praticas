import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Plus,
  CalendarPlus,
  CalendarDays,
  Shuffle,
  AlertTriangle,
  UserPlus,
  Search,
  X,
  RefreshCw,
  Lock,
  Unlock,
  FileText,
  UserMinus,
  Check,
} from 'lucide-react';
import {useCadastros} from '../hooks/useCadastros';
import {Botao, Modal} from '../components/UI';
import * as OfertasService from '../services/ofertas';
import * as DatasService from '../services/datasOferta';
import * as AlocacoesService from '../services/alocacoesGrupos';
import * as VolantesService from '../services/alunosVolantes';
import type {
  ContextoGeracao,
  DataCentralRow,
  ParametrosGeracao,
  PreviaGeracao,
  Recorrencia,
  ResultadoGeracao,
} from '../services/datasOferta';
import type {
  PreviaDistribuicao,
  ResultadoDistribuicao,
} from '../services/alocacoesGrupos';
import type {
  ContextoVolante,
  ResumoParticipacao,
} from '../services/alunosVolantes';
import type {AlunoVolantePraticaRow, OfertaPraticaRow} from '../types/db';

type ModalVolante = 'detalhes' | 'criar' | 'editar' | 'cancelar';

type FormVolante = {
  nome_completo: string;
  matricula: string;
  telefone: string;
  email: string;
  observacao: string;
};

type GrupoVisivel = {
  id: string;
  nome: string;
  turma: string;
  exigidos: number;
  distribuidos: number;
  restantes: number;
  situacao: string;
  classe: string;
};

type EstadoLinha = {
  status: 'salvando' | 'salvo' | 'erro';
  campo: 'grupo' | 'situacao';
  mensagem?: string;
};

function StatusLinha({estado}: {estado: EstadoLinha}) {
  const texto = estado.status === 'salvando'
    ? 'Salvando'
    : estado.status === 'salvo'
      ? 'Salvo'
      : estado.mensagem ?? 'Erro ao salvar';
  return (
    <span
      className={`linha-status status-${estado.status}`}
      role="status"
      aria-live="polite"
      title={texto}
    >
      {estado.status === 'salvando' ? (
        <span className="mini-spinner" aria-hidden="true" />
      ) : estado.status === 'salvo' ? (
        <Check size={11} aria-hidden="true" />
      ) : (
        <AlertTriangle size={11} aria-hidden="true" />
      )}
      {texto}
    </span>
  );
}

function ContextoVolante({
  contexto,
  resumo,
  alocacaoId,
  onAlterarGrupo,
  mostrarGrupo,
}: {
  contexto: ContextoVolante;
  resumo: ResumoParticipacao | null;
  alocacaoId: string | null;
  onAlterarGrupo?: (id: string) => void;
  mostrarGrupo?: boolean;
}) {
  const alocacaoSelecionada =
    contexto.alocacoes.find((alocacao) => alocacao.id === alocacaoId) ?? contexto.alocacoes[0];
  return (
    <div className="volante-contexto">
      <p className="volante-contexto-linha">
        <b>Atividade:</b> {contexto.data} · {contexto.disciplina} · {contexto.turno}
      </p>
      <p className="volante-contexto-linha">
        <b>Local:</b> {contexto.local} · <b>Preceptor:</b> {contexto.preceptor}
      </p>
      {mostrarGrupo && onAlterarGrupo ? (
        <label className="f volante-grupo">
          <span>Grupo alocado nesta atividade</span>
          <select value={alocacaoSelecionada?.id ?? ''} onChange={(e) => onAlterarGrupo(e.target.value)}>
            {contexto.alocacoes.map((alocacao) => (
              <option key={alocacao.id} value={alocacao.id}>
                {alocacao.grupo} · {alocacao.turma} · {alocacao.tipo_distribuicao}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="volante-contexto-linha">
          <b>Grupo:</b> {alocacaoSelecionada?.grupo ?? '—'} · {alocacaoSelecionada?.turma ?? '—'}
        </p>
      )}
      <div className="volante-contadores">
        <span>Regulares <b>{resumo?.regulares ?? '—'}</b></span>
        <span>Adicionados <b>{resumo?.adicionados ?? '—'}</b></span>
        <span>Total previsto <b>{resumo?.total ?? '—'}</b></span>
      </div>
    </div>
  );
}

const TURNOS = ['Manhã', 'Tarde', 'Noite'];
const SITUACOES = ['Disponível', 'Distribuída', 'Fechada'];
const RECORRENCIAS: Recorrencia[] = ['Semanal', 'Quinzenal'];

const ACOES: {label: string; icone: typeof Plus}[] = [
  {label: 'Gerar datas', icone: CalendarPlus},
  {label: 'Distribuir grupos', icone: Shuffle},
  {label: 'Redistribuir pendências', icone: RefreshCw},
  {label: 'Verificar choques', icone: AlertTriangle},
  {label: 'Inserir aluno volante', icone: UserPlus},
];

const FORM_VOLANTE_VAZIO: FormVolante = {
  nome_completo: '',
  matricula: '',
  telefone: '',
  email: '',
  observacao: '',
};

export default function Planning() {
  const {cadastros, loading, erro, recarregar} = useCadastros();

  const [semestreId, setSemestreId] = useState('');
  const [periodoId, setPeriodoId] = useState('');
  const [disciplinaId, setDisciplinaId] = useState('');
  const [turmaId, setTurmaId] = useState('');
  const [grupoId, setGrupoId] = useState('');
  const [preceptorId, setPreceptorId] = useState('');
  const [localId, setLocalId] = useState('');
  const [turno, setTurno] = useState('');
  const [situacao, setSituacao] = useState('');
  const [busca, setBusca] = useState('');
  const [modalOfertaInfo, setModalOfertaInfo] = useState(false);
  const [ofertas, setOfertas] = useState<OfertaPraticaRow[]>([]);
  const [form, setForm] = useState({
    semestre_id: '',
    periodo_id: '',
    disciplina_id: '',
    preceptor_id: '',
    local_estagio_id: '',
    dia_semana: '',
    turno: '',
    recorrencia: 'Semanal',
    horario_inicio: '',
    horario_fim: '',
    data_inicio: '',
    data_fim: '',
    situacao: 'Ativa',
    observacao: '',
  });
  const [salvando, setSalvando] = useState(false);
  const [erroOferta, setErroOferta] = useState('');
  const [datas, setDatas] = useState<DataCentralRow[]>([]);
  const [carregandoDatas, setCarregandoDatas] = useState(true);
  const [erroDatas, setErroDatas] = useState('');
  const [geracao, setGeracao] = useState<{ofertaId: string; parametros: ParametrosGeracao} | null>(null);
  const [contextoGeracao, setContextoGeracao] = useState<ContextoGeracao | null>(null);
  const [previa, setPrevia] = useState<PreviaGeracao | null>(null);
  const [errosPrevia, setErrosPrevia] = useState<string[]>([]);
  const [carregandoPrevia, setCarregandoPrevia] = useState(false);
  const [erroGeracao, setErroGeracao] = useState('');
  const [processandoGeracao, setProcessandoGeracao] = useState(false);
  const [resultadoGeracao, setResultadoGeracao] = useState<ResultadoGeracao | null>(null);
  const [edicaoData, setEdicaoData] = useState<{
    data: DataCentralRow;
    modo: 'fechar' | 'reabrir' | 'observacao';
  } | null>(null);
  const [motivoFechamento, setMotivoFechamento] = useState('');
  const [observacaoData, setObservacaoData] = useState('');
  const [erroEdicao, setErroEdicao] = useState('');
  const [processandoEdicao, setProcessandoEdicao] = useState(false);
  const [choques, setChoques] = useState(0);
  const [distribuicao, setDistribuicao] = useState<{
    modo: 'automatica' | 'redistribuir';
    etapa: 'config' | 'preview';
  } | null>(null);
  const [previaDist, setPreviaDist] = useState<PreviaDistribuicao | null>(null);
  const [errosDist, setErrosDist] = useState<string[]>([]);
  const [carregandoPreviaDist, setCarregandoPreviaDist] = useState(false);
  const [processandoDist, setProcessandoDist] = useState(false);
  const [resultadoDist, setResultadoDist] = useState<ResultadoDistribuicao | null>(null);
  const [manualPendente, setManualPendente] = useState<{
    dataId: string;
    grupoId: string;
    modo: 'distribuir' | 'trocar';
  } | null>(null);
  const [mensagemExcedente, setMensagemExcedente] = useState('');
  const [erroManual, setErroManual] = useState('');
  const [processandoManual, setProcessandoManual] = useState(false);
  const [estadosLinha, setEstadosLinha] = useState<Record<string, EstadoLinha>>({});
  const timersLinha = useRef<Record<string, number>>({});
  const [cardsAnimados, setCardsAnimados] = useState<Record<string, number>>({});
  const valoresIndicadoresAnteriores = useRef<Record<string, number> | null>(null);
  const [contadoresVolantes, setContadoresVolantes] = useState<Record<string, number>>({});
  const [atividadeVolanteId, setAtividadeVolanteId] = useState<string | null>(null);
  const [alocacaoVolanteId, setAlocacaoVolanteId] = useState<string | null>(null);
  const [modalVolante, setModalVolante] = useState<ModalVolante | null>(null);
  const [contextoVolante, setContextoVolante] = useState<ContextoVolante | null>(null);
  const [volantes, setVolantes] = useState<AlunoVolantePraticaRow[]>([]);
  const [volanteSelecionado, setVolanteSelecionado] = useState<AlunoVolantePraticaRow | null>(null);
  const [incluirCancelados, setIncluirCancelados] = useState(false);
  const [resumoParticipacao, setResumoParticipacao] = useState<ResumoParticipacao | null>(null);
  const [formVolante, setFormVolante] = useState<FormVolante>(FORM_VOLANTE_VAZIO);
  const [buscaMatricula, setBuscaMatricula] = useState('');
  const [alunoVolanteId, setAlunoVolanteId] = useState<string | null>(null);
  const [erroVolante, setErroVolante] = useState('');
  const [avisoVolante, setAvisoVolante] = useState('');
  const [processandoVolante, setProcessandoVolante] = useState(false);

  useEffect(() => {
    void OfertasService.listarOfertas().then(setOfertas).catch(() => setOfertas([]));
  }, []);

  const recarregarDatas = useCallback(async (opcoes?: {silencioso?: boolean}) => {
    const silencioso = opcoes?.silencioso ?? false;
    if (!silencioso) setCarregandoDatas(true);
    try {
      const [linhas, totalChoques, contadores] = await Promise.all([
        DatasService.listarCentral(),
        AlocacoesService.contarChoques(),
        VolantesService.listarContadoresVolantes(),
      ]);
      setDatas(linhas);
      setChoques(totalChoques);
      setContadoresVolantes(contadores);
      setErroDatas('');
    } catch (e) {
      if (silencioso) throw e;
      setDatas([]);
      setChoques(0);
      setContadoresVolantes({});
      setErroDatas(e instanceof Error ? e.message : 'Não foi possível consultar as datas geradas.');
    } finally {
      if (!silencioso) setCarregandoDatas(false);
    }
  }, []);

  useEffect(() => {
    void recarregarDatas();
  }, [recarregarDatas]);

  useEffect(() => {
    if (!atividadeVolanteId) return;
    const linha = datas.find((d) => d.id === atividadeVolanteId);
    const elegivel =
      !!linha &&
      linha.ativo &&
      linha.situacao === 'Distribuída' &&
      !!linha.alocacao &&
      ofertas.some((o) => o.id === linha.oferta_pratica_id && o.ativo && o.situacao === 'Ativa');
    if (!elegivel) {
      setAtividadeVolanteId(null);
      setAlocacaoVolanteId(null);
    }
  }, [atividadeVolanteId, datas, ofertas]);

  useEffect(() => {
    return () => {
      Object.values(timersLinha.current).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    if (!geracao?.ofertaId) {
      setContextoGeracao(null);
      setPrevia(null);
      setErrosPrevia([]);
      return;
    }
    let ativo = true;
    setCarregandoPrevia(true);
    setErroGeracao('');
    void DatasService.gerarPrevia(geracao.ofertaId, geracao.parametros)
      .then(({contexto, previa: novaPrevia, erros}) => {
        if (!ativo) return;
        setContextoGeracao(contexto);
        setPrevia(novaPrevia);
        setErrosPrevia(erros);
      })
      .catch((e: unknown) => {
        if (!ativo) return;
        setContextoGeracao(null);
        setPrevia(null);
        setErrosPrevia([]);
        setErroGeracao(e instanceof Error ? e.message : 'Não foi possível calcular a prévia das datas.');
      })
      .finally(() => {
        if (ativo) setCarregandoPrevia(false);
      });
    return () => {
      ativo = false;
    };
  }, [
    geracao?.ofertaId,
    geracao?.parametros.recorrencia,
    geracao?.parametros.data_inicio,
    geracao?.parametros.data_fim,
  ]);

  const semestres = cadastros?.semestres ?? [];
  const periodos = cadastros?.periodos ?? [];
  const disciplinas = cadastros?.disciplinas ?? [];
  const preceptores = cadastros?.preceptores ?? [];
  const locais = cadastros?.locais ?? [];
  const turmas = cadastros?.turmas ?? [];
  const grupos = cadastros?.grupos ?? [];

  const turmasFiltradas = useMemo(
    () => (periodoId ? turmas.filter((t) => t.periodo_id === periodoId) : []),
    [turmas, periodoId],
  );

  const gruposDaTurma = useMemo(
    () => (turmaId ? grupos.filter((g) => g.turma_id === turmaId) : []),
    [grupos, turmaId],
  );

  const gruposVisiveis = useMemo(() => {
    let base = grupos;
    if (turmaId) base = gruposDaTurma;
    else if (periodoId) {
      const ids = new Set(turmasFiltradas.map((t) => t.id));
      base = grupos.filter((g) => ids.has(g.turma_id));
    }
    return base;
  }, [grupos, gruposDaTurma, turmaId, periodoId, turmasFiltradas]);

  const diasPorGrupo = useMemo(() => {
    return disciplinas.find((d) => d.id === disciplinaId)?.quantidade_dias_atividade ?? 0;
  }, [disciplinas, disciplinaId]);

  const painelGrupos: GrupoVisivel[] = useMemo(() => {
    const nomeTurma = (id: string) => turmas.find((t) => t.id === id)?.nome ?? '—';
    const periodoDoGrupo = (id: string) => {
      const grupo = grupos.find((g) => g.id === id);
      const turma = grupo ? turmas.find((t) => t.id === grupo.turma_id) : undefined;
      return turma?.periodo_id ?? '';
    };
    return gruposVisiveis.map((g) => {
      const exigidos = diasPorGrupo;
      const periodo = periodoDoGrupo(g.id);
      const distribuidos = datas.filter((d) => {
        if (d.alocacao?.grupo_id !== g.id || d.periodo_id !== periodo) return false;
        if (semestreId && d.semestre_id !== semestreId) return false;
        if (disciplinaId && d.disciplina_id !== disciplinaId) return false;
        return true;
      }).length;
      const restantes = Math.max(0, exigidos - distribuidos);
      const situacaoGrupo =
        exigidos > 0 && distribuidos >= exigidos
          ? 'Completo'
          : distribuidos === 0
            ? 'Não iniciado'
            : 'Incompleto';
      const classe =
        situacaoGrupo === 'Completo'
          ? 'completo'
          : situacaoGrupo === 'Incompleto'
            ? 'incompleto'
            : 'nao-iniciado';
      return {
        id: g.id,
        nome: g.nome.trim(),
        turma: nomeTurma(g.turma_id),
        exigidos,
        distribuidos,
        restantes,
        situacao: situacaoGrupo,
        classe,
      };
    });
  }, [gruposVisiveis, diasPorGrupo, turmas, grupos, datas, semestreId, disciplinaId]);

  const datasFiltradas = useMemo(
    () =>
      datas.filter((d) => {
        if (semestreId && d.semestre_id !== semestreId) return false;
        if (periodoId && d.periodo_id !== periodoId) return false;
        if (disciplinaId && d.disciplina_id !== disciplinaId) return false;
        if (grupoId && d.alocacao?.grupo_id !== grupoId) return false;
        if (turmaId) {
          const grupo = grupos.find((g) => g.id === d.alocacao?.grupo_id);
          if (!grupo || grupo.turma_id !== turmaId) return false;
        }
        if (preceptorId && d.preceptor_id !== preceptorId) return false;
        if (localId && d.local_estagio_id !== localId) return false;
        if (turno && d.turno !== turno) return false;
        if (situacao && d.situacao !== situacao) return false;
        if (busca) {
          const texto = [
            d.local,
            d.preceptor,
            d.disciplina,
            d.dia_semana,
            d.turno,
            DatasService.formatarData(d.data_atividade),
            d.situacao,
            d.feriado?.nome ?? '',
          ]
            .join(' ')
            .toLocaleLowerCase('pt-BR');
          if (!texto.includes(busca.toLocaleLowerCase('pt-BR'))) return false;
        }
        return true;
      }),
    [
      datas,
      grupos,
      semestreId,
      periodoId,
      disciplinaId,
      turmaId,
      grupoId,
      preceptorId,
      localId,
      turno,
      situacao,
      busca,
    ],
  );

  const datasDisponiveis = datasFiltradas.filter((d) => d.situacao === 'Disponível').length;
  const datasFechadas = datasFiltradas.filter((d) => d.situacao === 'Fechada').length;
  const atividadeVolanteSelecionada = datasFiltradas.find((d) => d.id === atividadeVolanteId) ?? null;
  const atividadeVolanteElegivel = (d: DataCentralRow) =>
    !!d.ativo &&
    d.situacao === 'Distribuída' &&
    !!d.alocacao &&
    ofertas.some((o) => o.id === d.oferta_pratica_id && o.ativo && o.situacao === 'Ativa');
  const volanteHabilitado =
    !!atividadeVolanteSelecionada &&
    atividadeVolanteElegivel(atividadeVolanteSelecionada) &&
    !!alocacaoVolanteId;
  const tooltipVolante = volanteHabilitado
    ? 'Inserir aluno volante nesta atividade distribuída.'
    : 'Selecione uma atividade distribuída para inserir um aluno volante.';
  const diasDistribuidosIndicador = painelGrupos.reduce((total, g) => total + g.distribuidos, 0);
  const diasRestantesIndicador = painelGrupos.reduce((total, g) => total + g.restantes, 0);

  const indicadores = useMemo(
    () => [
      {rotulo: 'Grupos', valor: gruposVisiveis.length},
      {rotulo: 'Dias exigidos', valor: gruposVisiveis.length * diasPorGrupo},
      {rotulo: 'Dias distribuídos', valor: diasDistribuidosIndicador},
      {rotulo: 'Dias restantes', valor: diasRestantesIndicador},
      {rotulo: 'Datas fechadas', valor: datasFechadas},
      {rotulo: 'Choques', valor: choques},
    ],
    [
      gruposVisiveis.length,
      diasPorGrupo,
      diasDistribuidosIndicador,
      diasRestantesIndicador,
      datasFechadas,
      choques,
    ],
  );

  const valoresIndicadores = useMemo(
    () => Object.fromEntries(indicadores.map((i) => [i.rotulo, i.valor])),
    [indicadores],
  );

  useEffect(() => {
    const anterior = valoresIndicadoresAnteriores.current;
    valoresIndicadoresAnteriores.current = valoresIndicadores;
    if (!anterior) return;
    const alterados = Object.keys(valoresIndicadores).filter(
      (rotulo) => anterior[rotulo] !== valoresIndicadores[rotulo],
    );
    if (alterados.length === 0) return;
    setCardsAnimados((atual) => {
      const proximo = {...atual};
      for (const rotulo of alterados) proximo[rotulo] = (proximo[rotulo] ?? 0) + 1;
      return proximo;
    });
    const timer = window.setTimeout(() => {
      setCardsAnimados((atual) => {
        const proximo = {...atual};
        for (const rotulo of alterados) delete proximo[rotulo];
        return proximo;
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [valoresIndicadores]);

  const temFiltro =
    !!semestreId ||
    !!periodoId ||
    !!disciplinaId ||
    !!turmaId ||
    !!grupoId ||
    !!preceptorId ||
    !!localId ||
    !!turno ||
    !!situacao ||
    !!busca;

  const faltantesOferta = useMemo(() => {
    const faltantes: string[] = [];
    if (!semestres.some((s) => s.ativo)) faltantes.push('semestre');
    if (!periodos.some((p) => p.ativo)) faltantes.push('período');
    if (!disciplinas.some((d) => d.ativo)) faltantes.push('disciplina');
    if (!preceptores.some((p) => p.ativo)) faltantes.push('preceptor');
    if (!locais.some((l) => l.ativo)) faltantes.push('local de estágio');
    return faltantes;
  }, [semestres.length, periodos.length, disciplinas.length, preceptores.length, locais.length]);

  const ofertaLiberada = !loading && !erro && faltantesOferta.length === 0;
  const tooltipOferta = ofertaLiberada
    ? 'Criar nova oferta de atividade prática.'
    : loading
      ? 'Carregando cadastros para verificar os requisitos.'
      : `Para criar uma oferta, cadastre pelo menos um semestre, período, disciplina, preceptor e local de estágio ativos. Faltando: ${faltantesOferta.join(', ')}.`;

  const faltantesDistribuicao: string[] = [];
  if (!semestreId) faltantesDistribuicao.push('semestre');
  if (!periodoId) faltantesDistribuicao.push('período');
  if (!disciplinaId) faltantesDistribuicao.push('disciplina');
  if (gruposVisiveis.length === 0) faltantesDistribuicao.push('grupos ativos no período');
  if (diasPorGrupo <= 0) faltantesDistribuicao.push('dias de atividade da disciplina');
  if (
    !datas.some(
      (d) =>
        d.situacao === 'Disponível' &&
        d.semestre_id === semestreId &&
        d.periodo_id === periodoId &&
        d.disciplina_id === disciplinaId,
    )
  ) {
    faltantesDistribuicao.push('datas disponíveis para a disciplina');
  }
  const distribuicaoLib =
    !loading &&
    !erro &&
    !carregandoDatas &&
    !erroDatas &&
    faltantesDistribuicao.length === 0;
  const redistribuicaoLib = distribuicaoLib && painelGrupos.some((g) => g.restantes > 0);
  const tooltipDistribuicao = distribuicaoLib
    ? 'Distribuir grupos nas datas disponíveis da disciplina.'
    : `Selecione semestre, período e disciplina com grupos ativos e datas disponíveis. Faltando: ${faltantesDistribuicao.join(', ')}.`;
  const tooltipRedistribuicao = redistribuicaoLib
    ? 'Redistribuir grupos pendentes em datas disponíveis do mesmo semestre e disciplina.'
    : 'Não há pendências ou faltam semestre, período, disciplina, grupos ativos ou datas disponíveis.';

  const limparFiltros = () => {
    setSemestreId('');
    setPeriodoId('');
    setDisciplinaId('');
    setTurmaId('');
    setGrupoId('');
    setPreceptorId('');
    setLocalId('');
    setTurno('');
    setSituacao('');
    setBusca('');
    setAtividadeVolanteId(null);
    setAlocacaoVolanteId(null);
  };

  const definirEstadoLinha = useCallback(
    (id: string, estado: EstadoLinha, duracao?: number) => {
      setEstadosLinha((atual) => ({...atual, [id]: estado}));
      const timerAnterior = timersLinha.current[id];
      if (timerAnterior) window.clearTimeout(timerAnterior);
      delete timersLinha.current[id];
      if (duracao && duracao > 0) {
        timersLinha.current[id] = window.setTimeout(() => {
          setEstadosLinha((atual) => {
            const proximo = {...atual};
            delete proximo[id];
            return proximo;
          });
          delete timersLinha.current[id];
        }, duracao);
      }
    },
    [],
  );

  const iniciarSalvamento = useCallback(
    (id: string, campo: EstadoLinha['campo']) => definirEstadoLinha(id, {status: 'salvando', campo}),
    [definirEstadoLinha],
  );

  const concluirSalvamento = useCallback(
    (id: string, campo: EstadoLinha['campo']) =>
      definirEstadoLinha(id, {status: 'salvo', campo}, 1100),
    [definirEstadoLinha],
  );

  const falharSalvamento = useCallback(
    (id: string, campo: EstadoLinha['campo'], mensagem: string) =>
      definirEstadoLinha(id, {status: 'erro', campo, mensagem}, 3200),
    [definirEstadoLinha],
  );

  const abrirGeracao = () => {
    const candidatas = ofertas.filter((oferta) => {
      if (semestreId && oferta.semestre_id !== semestreId) return false;
      if (periodoId && oferta.periodo_id !== periodoId) return false;
      if (disciplinaId && oferta.disciplina_id !== disciplinaId) return false;
      if (preceptorId && oferta.preceptor_id !== preceptorId) return false;
      if (localId && oferta.local_estagio_id !== localId) return false;
      if (turno && oferta.turno !== turno) return false;
      return true;
    });
    const oferta =
      candidatas.find((o) => o.ativo && o.situacao === 'Ativa') ??
      ofertas.find((o) => o.ativo && o.situacao === 'Ativa') ??
      ofertas[0];

    setResultadoGeracao(null);
    setErroGeracao('');
    setContextoGeracao(null);
    setPrevia(null);
    setErrosPrevia([]);

    if (!oferta) {
      setGeracao({ofertaId: '', parametros: {recorrencia: 'Semanal', data_inicio: '', data_fim: ''}});
      return;
    }
    setGeracao({
      ofertaId: oferta.id,
      parametros: {
        recorrencia: oferta.recorrencia === 'Quinzenal' ? 'Quinzenal' : 'Semanal',
        data_inicio: oferta.data_inicio,
        data_fim: oferta.data_fim,
      },
    });
  };

  const atualizarParametros = (patch: Partial<ParametrosGeracao>) => {
    setGeracao((atual) => (atual ? {...atual, parametros: {...atual.parametros, ...patch}} : atual));
  };

  const confirmarGeracao = async () => {
    if (!geracao?.ofertaId) return;
    setProcessandoGeracao(true);
    setErroGeracao('');
    try {
      const resultado = await DatasService.gerarDatas(geracao.ofertaId, geracao.parametros);
      setResultadoGeracao(resultado);
      await recarregarDatas({silencioso: true});
    } catch (e) {
      setErroGeracao(e instanceof Error ? e.message : 'Não foi possível gerar as datas da oferta.');
    } finally {
      setProcessandoGeracao(false);
    }
  };

  const abrirEdicaoData = (data: DataCentralRow, modo: 'fechar' | 'reabrir' | 'observacao') => {
    setEdicaoData({data, modo});
    setMotivoFechamento(data.motivo_fechamento ?? '');
    setObservacaoData(data.observacao ?? '');
    setErroEdicao('');
  };

  const confirmarEdicaoData = async () => {
    if (!edicaoData) return;
    setProcessandoEdicao(true);
    setErroEdicao('');
    const id = edicaoData.data.id;
    iniciarSalvamento(id, 'situacao');
    try {
      if (edicaoData.modo === 'fechar') {
        await DatasService.fecharData(id, motivoFechamento);
      } else if (edicaoData.modo === 'reabrir') {
        await DatasService.reabrirData(id, observacaoData);
      } else {
        await DatasService.atualizarObservacao(id, observacaoData);
      }
      await recarregarDatas({silencioso: true});
      concluirSalvamento(id, 'situacao');
      setEdicaoData(null);
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível atualizar a data.';
      falharSalvamento(id, 'situacao', mensagem);
      setErroEdicao(mensagem);
    } finally {
      setProcessandoEdicao(false);
    }
  };

  const gruposDoPeriodo = (id: string) =>
    grupos.filter((grupo) => {
      if (!grupo.ativo) return false;
      const turma = turmas.find((t) => t.id === grupo.turma_id);
      return !!turma?.ativo && turma.periodo_id === id;
    });

  const abrirDistribuicao = (modo: 'automatica' | 'redistribuir') => {
    setDistribuicao({modo, etapa: 'config'});
    setPreviaDist(null);
    setErrosDist([]);
    setResultadoDist(null);
  };

  const calcularPreviaDistribuicao = async () => {
    if (!distribuicao) return;
    setCarregandoPreviaDist(true);
    setErrosDist([]);
    try {
      const retorno = await AlocacoesService.gerarPreviaDistribuicao(
        semestreId,
        periodoId,
        disciplinaId,
        distribuicao.modo === 'redistribuir',
      );
      setPreviaDist(retorno.previa);
      setErrosDist(retorno.erros);
    } catch (e) {
      setPreviaDist(null);
      setErrosDist([
        e instanceof Error ? e.message : 'Não foi possível calcular a prévia da distribuição.',
      ]);
    } finally {
      setCarregandoPreviaDist(false);
    }
  };

  const confirmarDistribuicao = async () => {
    if (!distribuicao) return;
    setProcessandoDist(true);
    setErrosDist([]);
    try {
      const resultado =
        distribuicao.modo === 'redistribuir'
          ? await AlocacoesService.redistribuirPendencias(semestreId, periodoId, disciplinaId)
          : await AlocacoesService.confirmarDistribuicao(
              semestreId,
              periodoId,
              disciplinaId,
              'Automática',
            );
      setResultadoDist(resultado);
      setPreviaDist(resultado);
      await recarregarDatas({silencioso: true});
    } catch (e) {
      setErrosDist([e instanceof Error ? e.message : 'Não foi possível distribuir os grupos.']);
    } finally {
      setProcessandoDist(false);
    }
  };

  const aplicarManual = async (
    data: DataCentralRow,
    grupoId: string,
    modo: 'distribuir' | 'trocar',
  ) => {
    if (!grupoId) return;
    setProcessandoManual(true);
    setErroManual('');
    iniciarSalvamento(data.id, 'grupo');
    try {
      if (modo === 'distribuir') {
        await AlocacoesService.distribuirManual(data.id, grupoId);
      } else {
        await AlocacoesService.trocarGrupo(data.id, grupoId);
      }
      await recarregarDatas({silencioso: true});
      concluirSalvamento(data.id, 'grupo');
    } catch (e) {
      if (e instanceof AlocacoesService.ConfirmacaoExcedenteError) {
        falharSalvamento(data.id, 'grupo', 'Confirme a distribuição acima do limite.');
        setManualPendente({dataId: data.id, grupoId, modo});
        setMensagemExcedente(e.message);
      } else {
        const mensagem = e instanceof Error ? e.message : 'Não foi possível atualizar o grupo da data.';
        falharSalvamento(data.id, 'grupo', mensagem);
        setErroManual(mensagem);
      }
    } finally {
      setProcessandoManual(false);
    }
  };

  const confirmarManualExcedente = async () => {
    if (!manualPendente) return;
    setProcessandoManual(true);
    setErroManual('');
    const id = manualPendente.dataId;
    iniciarSalvamento(id, 'grupo');
    try {
      if (manualPendente.modo === 'distribuir') {
        await AlocacoesService.distribuirManual(id, manualPendente.grupoId, true);
      } else {
        await AlocacoesService.trocarGrupo(id, manualPendente.grupoId, true);
      }
      await recarregarDatas({silencioso: true});
      concluirSalvamento(id, 'grupo');
      setManualPendente(null);
      setMensagemExcedente('');
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível atualizar o grupo da data.';
      falharSalvamento(id, 'grupo', mensagem);
      setErroManual(mensagem);
    } finally {
      setProcessandoManual(false);
    }
  };

  const retirarGrupo = async (data: DataCentralRow) => {
    setProcessandoManual(true);
    setErroManual('');
    iniciarSalvamento(data.id, 'grupo');
    try {
      await AlocacoesService.retirarGrupo(data.id);
      await recarregarDatas({silencioso: true});
      concluirSalvamento(data.id, 'grupo');
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível retirar o grupo da data.';
      falharSalvamento(data.id, 'grupo', mensagem);
      setErroManual(mensagem);
    } finally {
      setProcessandoManual(false);
    }
  };

  const carregarDadosVolante = async (
    dataId: string,
    alocacaoId: string | null,
    mostrarCancelados = incluirCancelados,
  ) => {
    try {
      const [contexto, lista] = await Promise.all([
        VolantesService.carregarContexto(dataId),
        VolantesService.listarVolantesPorData(dataId, mostrarCancelados),
      ]);
      const grupoId =
        contexto.alocacoes.find((alocacao) => alocacao.id === alocacaoId)?.grupo_id ??
        contexto.alocacoes[0]?.grupo_id ??
        '';
      const resumo = await VolantesService.calcularTotalPrevisto(dataId, grupoId);
      setContextoVolante(contexto);
      setVolantes(lista);
      setResumoParticipacao(resumo);
    } catch (e) {
      setContextoVolante(null);
      setVolantes([]);
      setResumoParticipacao(null);
      throw e;
    }
  };

  const abrirPainelVolante = (
    data: DataCentralRow,
    modo: ModalVolante,
    opcoes?: {formulario?: FormVolante; alunoId?: string | null; aviso?: string},
  ) => {
    if (!atividadeVolanteElegivel(data) || !data.alocacao) return;
    setAtividadeVolanteId(data.id);
    setAlocacaoVolanteId(data.alocacao.id);
    setModalVolante(modo);
    setErroVolante('');
    setAvisoVolante(opcoes?.aviso ?? '');
    setFormVolante(opcoes?.formulario ?? FORM_VOLANTE_VAZIO);
    setAlunoVolanteId(opcoes?.alunoId ?? null);
    setBuscaMatricula('');
    void carregarDadosVolante(data.id, data.alocacao.id).catch((e: unknown) => {
      setErroVolante(e instanceof Error ? e.message : 'Não foi possível carregar a atividade.');
    });
  };

  const selecionarAtividadeVolante = (data: DataCentralRow) => {
    if (!atividadeVolanteElegivel(data) || !data.alocacao) return;
    setAtividadeVolanteId(data.id);
    setAlocacaoVolanteId(data.alocacao.id);
  };

  const abrirFormularioVolante = () => {
    if (!atividadeVolanteSelecionada) return;
    abrirPainelVolante(atividadeVolanteSelecionada, 'criar');
  };

  const abrirEdicaoVolante = (registro: AlunoVolantePraticaRow) => {
    if (!atividadeVolanteSelecionada) return;
    abrirPainelVolante(atividadeVolanteSelecionada, 'editar', {
      formulario: {
        nome_completo: registro.nome_completo,
        matricula: registro.matricula,
        telefone: registro.telefone,
        email: registro.email,
        observacao: registro.observacao ?? '',
      },
      alunoId: registro.aluno_id,
      aviso: 'As alterações realizadas aqui valem somente para esta participação como aluno volante.',
    });
    setVolanteSelecionado(registro);
  };

  const abrirCancelamentoVolante = (registro: AlunoVolantePraticaRow) => {
    if (!atividadeVolanteSelecionada) return;
    setVolanteSelecionado(registro);
    setModalVolante('cancelar');
    setErroVolante('');
    setAvisoVolante('');
  };

  const alterarCampoVolante = (campo: keyof FormVolante, valor: string) => {
    setFormVolante((atual) => ({...atual, [campo]: valor}));
  };

  const buscarMatriculaVolante = async () => {
    const matricula = formVolante.matricula.trim();
    if (!/^\d{8}$/.test(matricula)) {
      setAlunoVolanteId(null);
      setErroVolante('Informe a matrícula com 8 dígitos para consultar o cadastro.');
      return;
    }
    setErroVolante('');
    try {
      const aluno = await VolantesService.buscarAlunoPorMatricula(matricula);
      if (!aluno) {
        setAlunoVolanteId(null);
        setAvisoVolante(
          'Matrícula não encontrada no cadastro principal. Preencha os dados manualmente; nenhum aluno regular será criado.',
        );
        return;
      }
      setAlunoVolanteId(aluno.id);
      setFormVolante((atual) => ({
        ...atual,
        nome_completo: aluno.nome_completo.trim(),
        telefone: VolantesService.formatarTelefone(aluno.telefone ?? ''),
        email: (aluno.email ?? '').trim().toLowerCase(),
      }));
      setAvisoVolante(
        'Estudante regular localizado. Os dados podem ser ajustados somente para esta participação.',
      );
    } catch (e) {
      setErroVolante(e instanceof Error ? e.message : 'Não foi possível consultar a matrícula.');
    }
  };

  const salvarVolante = async () => {
    if (!atividadeVolanteId || !alocacaoVolanteId) return;
    setProcessandoVolante(true);
    setErroVolante('');
    iniciarSalvamento(atividadeVolanteId, 'situacao');
    try {
      if (modalVolante === 'editar' && volanteSelecionado) {
        await VolantesService.editarVolante(volanteSelecionado.id, formVolante);
      } else {
        await VolantesService.criarVolante(
          atividadeVolanteId,
          alocacaoVolanteId,
          alunoVolanteId,
          formVolante,
        );
      }
      await recarregarDatas({silencioso: true});
      await carregarDadosVolante(atividadeVolanteId, alocacaoVolanteId);
      concluirSalvamento(atividadeVolanteId, 'situacao');
      setAvisoVolante(
        modalVolante === 'editar'
          ? 'Participação do aluno volante atualizada nesta atividade.'
          : 'Aluno volante adicionado a esta atividade.',
      );
      setModalVolante('detalhes');
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível salvar o aluno volante.';
      setErroVolante(mensagem);
      falharSalvamento(atividadeVolanteId, 'situacao', mensagem);
    } finally {
      setProcessandoVolante(false);
    }
  };

  const confirmarCancelamentoVolante = async () => {
    if (!volanteSelecionado || !atividadeVolanteId || !alocacaoVolanteId) return;
    setProcessandoVolante(true);
    setErroVolante('');
    iniciarSalvamento(atividadeVolanteId, 'situacao');
    try {
      await VolantesService.cancelarVolante(volanteSelecionado.id);
      setIncluirCancelados(true);
      await recarregarDatas({silencioso: true});
      await carregarDadosVolante(atividadeVolanteId, alocacaoVolanteId, true);
      concluirSalvamento(atividadeVolanteId, 'situacao');
      setModalVolante('detalhes');
      setAvisoVolante('Aluno volante retirado desta atividade. O registro foi preservado.');
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível cancelar a participação.';
      setErroVolante(mensagem);
      falharSalvamento(atividadeVolanteId, 'situacao', mensagem);
    } finally {
      setProcessandoVolante(false);
    }
  };

  const reativarVolante = async (registro: AlunoVolantePraticaRow) => {
    if (!atividadeVolanteId || !alocacaoVolanteId) return;
    setProcessandoVolante(true);
    setErroVolante('');
    setVolanteSelecionado(registro);
    iniciarSalvamento(atividadeVolanteId, 'situacao');
    try {
      await VolantesService.reativarVolante(registro.id);
      await recarregarDatas({silencioso: true});
      await carregarDadosVolante(atividadeVolanteId, alocacaoVolanteId, incluirCancelados);
      concluirSalvamento(atividadeVolanteId, 'situacao');
      setAvisoVolante('Aluno volante reativado nesta atividade.');
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível reativar a participação.';
      setErroVolante(mensagem);
      falharSalvamento(atividadeVolanteId, 'situacao', mensagem);
    } finally {
      setProcessandoVolante(false);
    }
  };

  const alternarCanceladosVolante = (mostrar: boolean) => {
    setIncluirCancelados(mostrar);
    if (!atividadeVolanteId) return;
    void carregarDadosVolante(atividadeVolanteId, alocacaoVolanteId, mostrar).catch((e: unknown) => {
      setErroVolante(e instanceof Error ? e.message : 'Não foi possível carregar os registros.');
    });
  };

  const fecharModalVolante = () => {
    setModalVolante(null);
    setErroVolante('');
    setAvisoVolante('');
  };

  const ofertaGeracao = ofertas.find((oferta) => oferta.id === geracao?.ofertaId) ?? null;
  const limitesInicio = ofertaGeracao
    ? [
        ofertaGeracao.data_inicio,
        semestres.find((s) => s.id === ofertaGeracao.semestre_id)?.data_inicio ?? '',
      ].filter(Boolean)
    : [];
  const limitesFim = ofertaGeracao
    ? [
        ofertaGeracao.data_fim,
        semestres.find((s) => s.id === ofertaGeracao.semestre_id)?.data_fim ?? '',
      ].filter(Boolean)
    : [];
  const limiteInicio = limitesInicio.length ? limitesInicio.sort()[0] : '';
  const limiteFim = limitesFim.length ? limitesFim.sort()[0] : '';

  const rotuloOferta = (oferta: OfertaPraticaRow) => {
    const nomeDisciplina = disciplinas.find((d) => d.id === oferta.disciplina_id)?.nome ?? '—';
    const siglaLocal = locais.find((l) => l.id === oferta.local_estagio_id)?.sigla ?? '—';
    const inativa = oferta.ativo && oferta.situacao === 'Ativa' ? '' : ' — inativa';
    return `${nomeDisciplina} · ${siglaLocal} · ${oferta.dia_semana} · ${oferta.turno} (${DatasService.formatarData(oferta.data_inicio)} a ${DatasService.formatarData(oferta.data_fim)})${inativa}`;
  };

  const opts = <T,>(rows: T[], rotulo: (r: T) => string) =>
    rows.map((r) => ({valor: String((r as {id: string}).id), rotulo: rotulo(r)}));

  return (
    <div className="plan">
      <div className="title">
        <div>
          <h1>Central de Planejamento</h1>
          <p>Atividades práticas por período, turma e disciplina.</p>
        </div>
        <div className="plan-actions">
          <button
            className="btn"
            disabled={!ofertaLiberada}
            title={tooltipOferta}
            onClick={() => setModalOfertaInfo(true)}
          >
            <Plus size={14} /> Nova oferta
          </button>
          {ACOES.map(({label, icone: Icone}) => {
            const gerar = label === 'Gerar datas';
            const distribuir = label === 'Distribuir grupos';
            const redistribuir = label === 'Redistribuir pendências';
            const volante = label === 'Inserir aluno volante';
            const liberado =
              gerar ||
              (distribuir && distribuicaoLib) ||
              (redistribuir && redistribuicaoLib) ||
              (volante && volanteHabilitado);
            const titulo = gerar
              ? 'Gerar datas a partir das ofertas cadastradas.'
              : distribuir
                ? tooltipDistribuicao
                : redistribuir
                  ? tooltipRedistribuicao
                  : volante
                    ? tooltipVolante
                    : 'Função disponível na próxima etapa do desenvolvimento.';
            return (
              <button
                key={label}
                className="btn secondary"
                disabled={!liberado}
                title={titulo}
                onClick={() => {
                  if (gerar) abrirGeracao();
                  else if (distribuir) abrirDistribuicao('automatica');
                  else if (redistribuir) abrirDistribuicao('redistribuir');
                  else if (volante) abrirFormularioVolante();
                }}
              >
                <Icone size={14} /> {label}
              </button>
            );
          })}
          <button
            className="btn secondary"
            title="Recarregar cadastros e datas do Supabase"
            onClick={() => void recarregar()}
          >
            <RefreshCw size={14} /> Recarregar cadastros
          </button>
        </div>
      </div>

      <div className="filters plan-filters">
        <label className="f">
          <span>Semestre</span>
          <select value={semestreId} onChange={(e) => setSemestreId(e.target.value)}>
            <option value="">Todos</option>
            {semestres.length === 0 && <option disabled>Nenhum cadastrado</option>}
            {opts(semestres, (s) => s.nome).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Período</span>
          <select value={periodoId} onChange={(e) => {setPeriodoId(e.target.value); setTurmaId(''); setGrupoId('');}}>
            <option value="">Todos</option>
            {periodos.length === 0 && <option disabled>Nenhum cadastrado</option>}
            {opts(periodos, (p) => p.nome).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Especialidade / Disciplina</span>
          <select value={disciplinaId} onChange={(e) => setDisciplinaId(e.target.value)}>
            <option value="">Todos</option>
            {disciplinas.length === 0 && <option disabled>Nenhuma cadastrada</option>}
            {opts(disciplinas, (d) => d.nome).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Turma</span>
          <select value={turmaId} onChange={(e) => {setTurmaId(e.target.value); setGrupoId('');}} disabled={!periodoId}>
            <option value="">{periodoId ? 'Todas' : 'Selecione o período'}</option>
            {periodoId && turmasFiltradas.length === 0 && <option disabled>Nenhuma turma no período</option>}
            {opts(turmasFiltradas, (t) => t.nome).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Grupo</span>
          <select value={grupoId} onChange={(e) => setGrupoId(e.target.value)} disabled={!turmaId}>
            <option value="">{turmaId ? 'Todos' : 'Selecione a turma'}</option>
            {turmaId && gruposDaTurma.length === 0 && <option disabled>Nenhum grupo na turma</option>}
            {opts(gruposDaTurma, (g) => g.nome).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Preceptor</span>
          <select value={preceptorId} onChange={(e) => setPreceptorId(e.target.value)}>
            <option value="">Todos</option>
            {preceptores.length === 0 && <option disabled>Nenhum cadastrado</option>}
            {opts(preceptores, (p) => p.nome_completo).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Local de estágio</span>
          <select value={localId} onChange={(e) => setLocalId(e.target.value)}>
            <option value="">Todos</option>
            {locais.length === 0 && <option disabled>Nenhum cadastrado</option>}
            {opts(locais, (l) => `${l.sigla} — ${l.nome_completo}`).map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Turno</span>
          <select value={turno} onChange={(e) => setTurno(e.target.value)}>
            <option value="">Todos</option>
            {TURNOS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </label>

        <label className="f">
          <span>Situação</span>
          <select value={situacao} onChange={(e) => setSituacao(e.target.value)}>
            <option value="">Todas</option>
            {SITUACOES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>

        {temFiltro && (
          <button className="btn secondary" onClick={limparFiltros}>
            <X size={14} /> Limpar filtros
          </button>
        )}
      </div>

      <div className="metrics six plan-resumo">
        {indicadores.map((i) => (
          <div
            key={i.rotulo}
            className={cardsAnimados[i.rotulo] ? 'card-atualizado' : undefined}
          >
            <b
              key={`${i.rotulo}-${cardsAnimados[i.rotulo] ?? 0}`}
              className={cardsAnimados[i.rotulo] ? 'atualizado' : undefined}
            >
              {i.valor}
            </b>
            <span>{i.rotulo}</span>
          </div>
        ))}
        <div className="resumo-pesquisa">
          <div className="search">
            <Search size={15} />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Pesquisar na tabela"
              aria-label="Pesquisar na tabela"
            />
          </div>
          <button
            className="btn secondary limpar-pesquisa"
            title="Limpar texto da pesquisa"
            aria-label="Limpar texto da pesquisa"
            disabled={!busca}
            onClick={() => setBusca('')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {erroManual && <p className="erro-lista">{erroManual}</p>}

      {loading || carregandoDatas ? (
        <div className="card plan-msg">
          <div className="carregando">Carregando dados do Supabase…</div>
        </div>
      ) : erro || erroDatas ? (
        <div className="card plan-msg">
          <div className="empty">
            <p>
              {erro
                ? 'Não foi possível consultar o Supabase.'
                : 'Não foi possível consultar as datas geradas.'}
            </p>
            <p>{erro || erroDatas}</p>
            <Botao onClick={() => void (erro ? recarregar() : recarregarDatas())}>
              Tentar novamente
            </Botao>
          </div>
        </div>
      ) : (
        <div className="workspace plan-workspace">
          <div className="card plan-tabela">
            <div className="scroll">
              <table>
                <colgroup>
                  <col style={{width: '12%'}} />
                  <col style={{width: '15%'}} />
                  <col style={{width: '12%'}} />
                  <col style={{width: '9%'}} />
                  <col style={{width: '12%'}} />
                  <col style={{width: '20%'}} />
                  <col style={{width: '20%'}} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Local</th>
                    <th>Preceptor</th>
                    <th>Dia da semana</th>
                    <th>Turno</th>
                    <th>Data</th>
                    <th>Grupo</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {datasFiltradas.map((d) => {
                    const estadoLinha = estadosLinha[d.id];
                    const linhaOcupada = estadoLinha?.status === 'salvando';
                    const elegivelVolante = atividadeVolanteElegivel(d);
                    const selecionadaVolante = atividadeVolanteId === d.id;
                    const quantidadeVolantes = contadoresVolantes[d.id] ?? 0;
                    const classesLinha = [
                      estadoLinha ? `linha-${estadoLinha.status}` : '',
                      elegivelVolante ? 'linha-volante-elegivel' : '',
                      selecionadaVolante ? 'linha-volante-selecionada' : '',
                      quantidadeVolantes > 0 ? 'linha-com-volante' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                    <tr
                      key={d.id}
                      className={classesLinha || undefined}
                      aria-busy={linhaOcupada}
                      tabIndex={elegivelVolante ? 0 : undefined}
                      title={
                        elegivelVolante
                          ? 'Clique para selecionar esta atividade e inserir um aluno volante.'
                          : undefined
                      }
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('button, select, input, label')) return;
                        selecionarAtividadeVolante(d);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        if ((e.target as HTMLElement).closest('button, select, input, label')) return;
                        e.preventDefault();
                        selecionarAtividadeVolante(d);
                      }}
                    >
                      <td>{d.local}</td>
                      <td>{d.preceptor}</td>
                      <td>{d.dia_semana}</td>
                      <td>{d.turno}</td>
                      <td>
                        <span className={`data-atividade${d.fim_de_semana ? ' fim-de-semana' : ''}`}>
                          {DatasService.formatarData(d.data_atividade)}
                        </span>
                        {d.fim_de_semana && <small>Fim de semana</small>}
                      </td>
                      <td>
                        {d.situacao === 'Disponível' ? (
                          <select
                            className="grupo-select"
                            value=""
                            disabled={linhaOcupada}
                            onChange={(e) => void aplicarManual(d, e.target.value, 'distribuir')}
                          >
                            <option value="">Selecionar grupo</option>
                            {gruposDoPeriodo(d.periodo_id).map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.nome.trim()}
                              </option>
                            ))}
                          </select>
                        ) : d.alocacao ? (
                          <>
                            <select
                              className="grupo-select"
                              value={d.alocacao.grupo_id}
                              disabled={linhaOcupada}
                              onChange={(e) => void aplicarManual(d, e.target.value, 'trocar')}
                            >
                              {gruposDoPeriodo(d.periodo_id).map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.nome.trim()}
                                </option>
                              ))}
                            </select>
                            <small className="grupo-tag">
                              {d.alocacao.turma} · {d.alocacao.tipo_distribuicao}
                            </small>
                          </>
                        ) : (
                          '—'
                        )}
                        {estadoLinha?.campo === 'grupo' && <StatusLinha estado={estadoLinha} />}
                      </td>
                      <td>
                        <div
                          className={`situacao-data situacao-${
                            d.situacao === 'Distribuída'
                              ? 'distribuida'
                              : d.situacao === 'Fechada'
                                ? 'fechada'
                                : 'disponivel'
                          }`}
                        >
                          <span
                            className={`badge ${
                              d.situacao === 'Fechada'
                                ? 'red'
                                : d.situacao === 'Distribuída'
                                  ? 'green'
                                  : 'blue'
                            }`}
                          >
                            {d.situacao}
                          </span>
                          {quantidadeVolantes > 0 && (
                            <button
                              className="volante-indicador"
                              title="Ver alunos adicionados nesta atividade"
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirPainelVolante(d, 'detalhes');
                              }}
                            >
                              {quantidadeVolantes} aluno{quantidadeVolantes > 1 ? 's' : ''} adicionado
                              {quantidadeVolantes > 1 ? 's' : ''}
                            </button>
                          )}
                          {d.feriado && (
                            <small className="feriado-tag">
                              Feriado: {d.feriado.nome.trim()} · {d.feriado.tipo}
                            </small>
                          )}
                          {d.motivo_fechamento && <small>Motivo: {d.motivo_fechamento}</small>}
                          <div className="acoes-data">
                            {d.situacao === 'Disponível' ? (
                              <button
                                className="icon"
                                title="Fechar data"
                                onClick={() => abrirEdicaoData(d, 'fechar')}
                              >
                                <Lock size={12} />
                              </button>
                            ) : (
                              <button
                                className="icon"
                                title="Reabrir data"
                                onClick={() => abrirEdicaoData(d, 'reabrir')}
                              >
                                <Unlock size={12} />
                              </button>
                            )}
                            {d.alocacao && (
                              <button
                                className="icon"
                                title="Retirar grupo da data"
                                disabled={linhaOcupada}
                                onClick={() => void retirarGrupo(d)}
                              >
                                <UserMinus size={12} />
                              </button>
                            )}
                            <button
                              className="icon"
                              title="Editar observação"
                              onClick={() => abrirEdicaoData(d, 'observacao')}
                            >
                              <FileText size={12} />
                            </button>
                          </div>
                        </div>
                        {estadoLinha?.campo === 'situacao' && <StatusLinha estado={estadoLinha} />}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
              {datasFiltradas.length === 0 && (
                <div className="empty">
                  Nenhuma atividade prática foi planejada para os filtros selecionados.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {modalOfertaInfo && (
        <Modal titulo="Nova oferta" fechar={() => setModalOfertaInfo(false)}>
          <div className="form" style={{display: 'grid', gap: 10, marginTop: 12}}>
            <label className="f"><span>Semestre</span>
              <select value={form.semestre_id} onChange={(e) => {
                const s = semestres.find((x) => x.id === e.target.value);
                setForm((f) => ({...f, semestre_id: e.target.value, data_inicio: s?.data_inicio ?? f.data_inicio, data_fim: s?.data_fim ?? f.data_fim}));
              }}>
                <option value="">Selecione</option>
                {semestres.filter((s) => s.ativo).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
            <label className="f"><span>Período</span>
              <select value={form.periodo_id} onChange={(e) => setForm((f) => ({...f, periodo_id: e.target.value, disciplina_id: ''}))}>
                <option value="">Selecione</option>
                {periodos.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </label>
            <label className="f"><span>Disciplina</span>
              <select value={form.disciplina_id} onChange={(e) => setForm((f) => ({...f, disciplina_id: e.target.value}))} disabled={!form.periodo_id}>
                <option value="">Selecione</option>
                {disciplinas.filter((d) => d.ativo && d.periodo_id === form.periodo_id).map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
              </select>
            </label>
            <label className="f"><span>Preceptor</span>
              <select value={form.preceptor_id} onChange={(e) => setForm((f) => ({...f, preceptor_id: e.target.value}))}>
                <option value="">Selecione</option>
                {preceptores.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome_completo}</option>)}
              </select>
            </label>
            <label className="f"><span>Local de estágio</span>
              <select value={form.local_estagio_id} onChange={(e) => setForm((f) => ({...f, local_estagio_id: e.target.value}))}>
                <option value="">Selecione</option>
                {locais.filter((l) => l.ativo).map((l) => <option key={l.id} value={l.id}>{l.sigla} — {l.nome_completo}</option>)}
              </select>
            </label>
            <label className="f"><span>Dia da semana</span>
              <select value={form.dia_semana} onChange={(e) => setForm((f) => ({...f, dia_semana: e.target.value}))}>
                <option value="">Selecione</option>
                {['Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado','Domingo'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="f"><span>Turno</span>
              <select value={form.turno} onChange={(e) => setForm((f) => ({...f, turno: e.target.value}))}>
                <option value="">Selecione</option>
                {['Manhã','Tarde','Noite'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="f"><span>Recorrência</span>
              <select value={form.recorrencia} onChange={(e) => setForm((f) => ({...f, recorrencia: e.target.value}))}>
                {RECORRENCIAS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="f"><span>Horário inicial</span><input type="time" value={form.horario_inicio} onChange={(e) => setForm((f) => ({...f, horario_inicio: e.target.value}))} /></label>
            <label className="f"><span>Horário final</span><input type="time" value={form.horario_fim} onChange={(e) => setForm((f) => ({...f, horario_fim: e.target.value}))} /></label>
            <label className="f"><span>Data de início</span><input type="date" value={form.data_inicio} onChange={(e) => setForm((f) => ({...f, data_inicio: e.target.value}))} /></label>
            <label className="f"><span>Data de término</span><input type="date" value={form.data_fim} onChange={(e) => setForm((f) => ({...f, data_fim: e.target.value}))} /></label>
            <label className="f"><span>Situação</span>
              <select value={form.situacao} onChange={(e) => setForm((f) => ({...f, situacao: e.target.value}))}>
                <option value="Ativa">Ativa</option>
                <option value="Inativa">Inativa</option>
              </select>
            </label>
            <label className="f"><span>Observação</span><textarea value={form.observacao} onChange={(e) => setForm((f) => ({...f, observacao: e.target.value}))} /></label>
            {erroOferta && <p style={{color: 'red'}}>{erroOferta}</p>}
          </div>
          <div style={{marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8}}>
            <Botao secundario onClick={() => setModalOfertaInfo(false)}>Cancelar</Botao>
            <Botao onClick={async () => {
              setErroOferta('');
              if (!form.semestre_id || !form.periodo_id || !form.disciplina_id || !form.preceptor_id || !form.local_estagio_id || !form.dia_semana || !form.turno || !form.recorrencia || !form.horario_inicio || !form.horario_fim || !form.data_inicio || !form.data_fim) { setErroOferta('Preencha todos os campos obrigatórios.'); return; }
              if (form.horario_fim <= form.horario_inicio) { setErroOferta('Horário final deve ser posterior ao inicial.'); return; }
              if (form.data_fim < form.data_inicio) { setErroOferta('Data fim não pode ser anterior à data início.'); return; }
              const sem = semestres.find((s) => s.id === form.semestre_id);
              if (sem && (form.data_inicio < sem.data_inicio || form.data_fim > sem.data_fim)) { setErroOferta('Vigência deve estar dentro do semestre.'); return; }
              const dup = await OfertasService.verificarDuplicidade(form);
              if (dup) { setErroOferta('Já existe uma oferta equivalente.'); return; }
              setSalvando(true);
              try {
                await OfertasService.criarOferta({...form, observacao: form.observacao || null, ativo: true});
                const lista = await OfertasService.listarOfertas();
                setOfertas(lista);
                setModalOfertaInfo(false);
              } catch (e) { setErroOferta(e instanceof Error ? e.message : 'Falha'); }
              finally { setSalvando(false); }
            }}>Salvar oferta</Botao>
          </div>
        </Modal>
      )}

      {geracao && (
        <Modal titulo="Gerar datas" fechar={() => setGeracao(null)}>
          <div className="form" style={{display: 'grid', gap: 10, marginTop: 12}}>
            <label className="f"><span>Oferta</span>
              <select
                value={geracao.ofertaId}
                onChange={(e) => {
                  const oferta = ofertas.find((o) => o.id === e.target.value);
                  setContextoGeracao(null);
                  setPrevia(null);
                  setErrosPrevia([]);
                  setResultadoGeracao(null);
                  setGeracao({
                    ofertaId: e.target.value,
                    parametros: {
                      recorrencia: oferta?.recorrencia === 'Quinzenal' ? 'Quinzenal' : 'Semanal',
                      data_inicio: oferta?.data_inicio ?? '',
                      data_fim: oferta?.data_fim ?? '',
                    },
                  });
                }}
              >
                <option value="">Selecione a oferta</option>
                {ofertas.map((oferta) => (
                  <option key={oferta.id} value={oferta.id}>{rotuloOferta(oferta)}</option>
                ))}
              </select>
            </label>
            <label className="f"><span>Recorrência</span>
              <select
                value={geracao.parametros.recorrencia}
                onChange={(e) => atualizarParametros({recorrencia: e.target.value as Recorrencia})}
              >
                {RECORRENCIAS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="f"><span>Data inicial</span>
              <input
                type="date"
                value={geracao.parametros.data_inicio}
                min={limiteInicio || undefined}
                max={limiteFim || undefined}
                onChange={(e) => atualizarParametros({data_inicio: e.target.value})}
              />
            </label>
            <label className="f"><span>Data final</span>
              <input
                type="date"
                value={geracao.parametros.data_fim}
                min={limiteInicio || undefined}
                max={limiteFim || undefined}
                onChange={(e) => atualizarParametros({data_fim: e.target.value})}
              />
            </label>
            {limiteInicio && limiteFim && (
              <p className="preview-observacao">
                Limites permitidos: {DatasService.formatarData(limiteInicio)} a{' '}
                {DatasService.formatarData(limiteFim)} (vigência da oferta e do semestre).
              </p>
            )}
            {!geracao.ofertaId && (
              <p className="erro-lista">
                Nenhuma oferta cadastrada. Crie uma oferta antes de gerar datas.
              </p>
            )}
            {erroGeracao && <p className="erro-lista">{erroGeracao}</p>}
            {errosPrevia.length > 0 && (
              <ul className="erro-lista">
                {errosPrevia.map((erro) => <li key={erro}>{erro}</li>)}
              </ul>
            )}
            {carregandoPrevia && <p className="preview-observacao">Calculando prévia…</p>}
            {previa && (
              <div className="preview">
                <div className="preview-cabecalho">
                  <h3><CalendarDays size={15} /> Prévia das datas</h3>
                  <span>{previa.total} data(s) encontrada(s)</span>
                </div>
                <div className="preview-numeros">
                  <div><b>{previa.total}</b><span>Total encontrado</span></div>
                  <div><b>{previa.disponiveis}</b><span>Disponíveis</span></div>
                  <div><b>{previa.feriados}</b><span>Feriados</span></div>
                  <div><b>{previa.fechadas}</b><span>Fechadas</span></div>
                  <div><b>{previa.ja_existentes}</b><span>Já existentes</span></div>
                  <div><b>{previa.novas}</b><span>Novas</span></div>
                </div>
                {resultadoGeracao && (
                  <p className="preview-resultado">
                    Geração concluída: {resultadoGeracao.criadas} data(s) criada(s);{' '}
                    {resultadoGeracao.ignoradas} ignorada(s) por já existirem.
                  </p>
                )}
                <div className="scroll preview-lista">
                  <table>
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Dia da semana</th>
                        <th>Situação prevista</th>
                        <th>Feriado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previa.itens.map((item) => (
                        <tr key={item.data_atividade}>
                          <td>
                            <span className={`data-atividade${item.fim_de_semana ? ' fim-de-semana' : ''}`}>
                              {DatasService.formatarData(item.data_atividade)}
                            </span>
                            {item.fim_de_semana && <small>Fim de semana</small>}
                          </td>
                          <td>{item.dia_semana}</td>
                          <td>
                            <span className={`badge ${item.situacao_prevista === 'Fechada' ? 'red' : 'green'}`}>
                              {item.situacao_prevista}
                            </span>
                            {item.ja_existente && (
                              <small>
                                Já existente{item.situacao_existente ? ` · ${item.situacao_existente}` : ''}
                              </small>
                            )}
                          </td>
                          <td>
                            {item.nome_feriado ? (
                              <span className="feriado-tag">
                                {item.nome_feriado}
                                {item.tipo_feriado ? ` · ${item.tipo_feriado}` : ''}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          <div style={{marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8}}>
            <Botao secundario onClick={() => setGeracao(null)}>Cancelar</Botao>
            <Botao
              onClick={() => void confirmarGeracao()}
              disabled={
                processandoGeracao ||
                carregandoPrevia ||
                errosPrevia.length > 0 ||
                !geracao.ofertaId ||
                !previa
              }
            >
              {processandoGeracao ? 'Gerando…' : 'Confirmar geração'}
            </Botao>
          </div>
        </Modal>
      )}

      {edicaoData && (
        <Modal
          titulo={
            edicaoData.modo === 'fechar'
              ? 'Fechar data'
              : edicaoData.modo === 'reabrir'
                ? 'Confirmar reabertura'
                : 'Editar observação'
          }
          fechar={() => setEdicaoData(null)}
        >
          <div className="form" style={{display: 'grid', gap: 10, marginTop: 12}}>
            <p className="preview-observacao">
              {DatasService.formatarData(edicaoData.data.data_atividade)} ·{' '}
              {edicaoData.data.dia_semana} · {edicaoData.data.local}
            </p>
            {edicaoData.modo === 'fechar' && (
              <label className="f"><span>Motivo do fechamento</span>
                <textarea
                  value={motivoFechamento}
                  onChange={(e) => setMotivoFechamento(e.target.value)}
                  placeholder="Informe o motivo do fechamento"
                />
              </label>
            )}
            {edicaoData.modo === 'reabrir' && (
              <p className="preview-observacao">
                Confirma a reabertura desta data? A identificação de feriado e o motivo anterior
                serão preservados para consulta futura.
              </p>
            )}
            {(edicaoData.modo === 'reabrir' || edicaoData.modo === 'observacao') && (
              <label className="f"><span>Observação</span>
                <textarea
                  value={observacaoData}
                  onChange={(e) => setObservacaoData(e.target.value)}
                />
              </label>
            )}
            {erroEdicao && <p className="erro-lista">{erroEdicao}</p>}
          </div>
          <div style={{marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8}}>
            <Botao secundario onClick={() => setEdicaoData(null)}>Cancelar</Botao>
            <Botao
              onClick={() => void confirmarEdicaoData()}
              disabled={
                processandoEdicao || (edicaoData.modo === 'fechar' && !motivoFechamento.trim())
              }
            >
              {processandoEdicao
                ? 'Salvando…'
                : edicaoData.modo === 'fechar'
                  ? 'Fechar data'
                  : edicaoData.modo === 'reabrir'
                    ? 'Confirmar reabertura'
                    : 'Salvar observação'}
            </Botao>
          </div>
        </Modal>
      )}

      {distribuicao && (
        <Modal
          titulo={
            distribuicao.modo === 'redistribuir'
              ? 'Redistribuir pendências'
              : 'Distribuir grupos'
          }
          fechar={() => setDistribuicao(null)}
        >
          <div className="form" style={{display: 'grid', gap: 12, marginTop: 12}}>
            <p className="preview-observacao">
              {semestres.find((s) => s.id === semestreId)?.nome ?? '—'} ·{' '}
              {periodos.find((p) => p.id === periodoId)?.nome ?? '—'} ·{' '}
              {disciplinas.find((d) => d.id === disciplinaId)?.nome ?? '—'} ·{' '}
              {diasPorGrupo} dias exigidos por grupo
            </p>

            {distribuicao.etapa === 'config' && !resultadoDist && (
              <>
                <p className="preview-observacao">
                  {distribuicao.modo === 'redistribuir'
                    ? 'Serão considerados apenas grupos pendentes e datas disponíveis do mesmo semestre e disciplina.'
                    : 'Serão consideradas somente datas disponíveis do semestre, período e disciplina selecionados. Nenhuma alteração será gravada antes da confirmação.'}
                </p>
                <div style={{display: 'flex', justifyContent: 'flex-end', gap: 8}}>
                  <Botao secundario onClick={() => setDistribuicao(null)}>Cancelar</Botao>
                  <Botao onClick={() => {
                    setDistribuicao({...distribuicao, etapa: 'preview'});
                    void calcularPreviaDistribuicao();
                  }}>
                    Ver prévia
                  </Botao>
                </div>
              </>
            )}

            {distribuicao.etapa === 'preview' && (
              <>
                {carregandoPreviaDist && <p className="preview-observacao">Calculando prévia…</p>}
                {errosDist.map((erro, i) => (
                  <p className="erro-lista" key={i}>{erro}</p>
                ))}
                {resultadoDist && (
                  <p className="preview-observacao">
                    Distribuição concluída: {resultadoDist.criadas} alocações gravadas e{' '}
                    {resultadoDist.situacoes_atualizadas} datas atualizadas.
                  </p>
                )}
                {previaDist && (
                  <>
                    <div className="preview-metrics">
                      <div><b>{previaDist.exigidos_por_grupo}</b><span>Dias exigidos</span></div>
                      <div><b>{previaDist.vagas_disponiveis}</b><span>Vagas disponíveis</span></div>
                      <div><b>{previaDist.propostas.length}</b><span>Alocações propostas</span></div>
                      <div><b>{previaDist.vagas_excedentes}</b><span>Vagas excedentes</span></div>
                    </div>

                    <div className="preview-bloco">
                      <h4>Grupos participantes</h4>
                      <div className="scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Grupo</th><th>Turma</th><th>Dias exigidos</th>
                              <th>Dias distribuídos</th><th>Dias restantes</th><th>Situação</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previaDist.grupos.map((g) => (
                              <tr key={g.id}>
                                <td>{g.nome.trim()}</td>
                                <td>{g.turma}</td>
                                <td>{g.exigidos}</td>
                                <td>{g.distribuidos}</td>
                                <td>{g.restantes}</td>
                                <td>
                                  <span className={`g-sit ${g.situacao === 'Completo' ? 'completo' : g.situacao === 'Incompleto' ? 'incompleto' : 'nao-iniciado'}`}>
                                    {g.situacao}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="preview-bloco">
                      <h4>Alocações propostas</h4>
                      <div className="scroll">
                        <table>
                          <thead>
                            <tr><th>Data</th><th>Turno</th><th>Grupo</th><th>Turma</th><th>Tipo</th></tr>
                          </thead>
                          <tbody>
                            {previaDist.propostas.map((p) => (
                              <tr key={`${p.data_oferta_pratica_id}-${p.grupo_id}`}>
                                <td>{DatasService.formatarData(p.data_atividade)}</td>
                                <td>{p.turno}</td>
                                <td>{p.grupo.trim()}</td>
                                <td>{p.turma}</td>
                                <td>{p.tipo_distribuicao}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="preview-bloco">
                      <h4>Resumo</h4>
                      <p className="preview-observacao">
                        Completos: {previaDist.completos.map((g) => g.nome.trim()).join(', ') || 'nenhum'}
                      </p>
                      <p className="preview-observacao">
                        Incompletos: {previaDist.incompletos.map((g) => g.nome.trim()).join(', ') || 'nenhum'}
                      </p>
                      <p className="preview-observacao">
                        Dias restantes:{' '}
                        {previaDist.dias_restantes_por_grupo
                          .filter((g) => g.restantes > 0)
                          .map((g) => `${g.grupo.trim()} (${g.restantes})`)
                          .join(', ') || 'nenhum'}
                      </p>
                      <p className="preview-observacao">
                        Combinações evitadas:{' '}
                        {previaDist.evitadas
                          .map((c) => `${DatasService.formatarData(c.data_atividade)} · ${c.grupo.trim()} · ${c.turno}`)
                          .join('; ') || 'nenhuma'}
                      </p>
                    </div>
                  </>
                )}
                <div style={{display: 'flex', justifyContent: 'flex-end', gap: 8}}>
                  {resultadoDist ? (
                    <Botao onClick={() => setDistribuicao(null)}>Fechar</Botao>
                  ) : (
                    <>
                      <Botao secundario onClick={() => {
                        setResultadoDist(null);
                        setDistribuicao({...distribuicao, etapa: 'config'});
                      }}>
                        Revisar proposta
                      </Botao>
                      <Botao secundario onClick={() => setDistribuicao(null)}>Cancelar</Botao>
                      <Botao
                        onClick={() => void confirmarDistribuicao()}
                        disabled={processandoDist || carregandoPreviaDist || errosDist.length > 0 || !previaDist || previaDist.propostas.length === 0}
                      >
                        {processandoDist ? 'Distribuindo…' : 'Confirmar distribuição'}
                      </Botao>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {modalVolante && (
        <Modal
          titulo={
            modalVolante === 'criar'
              ? 'Inserir aluno volante'
              : modalVolante === 'editar'
                ? 'Editar aluno volante'
                : modalVolante === 'cancelar'
                  ? 'Retirar aluno volante'
                  : `Alunos adicionados · ${contextoVolante?.data ?? ''}`
          }
          fechar={fecharModalVolante}
        >
          <div className="form volante-form" style={{display: 'grid', gap: 10, marginTop: 12}}>
            {!contextoVolante ? (
              <div className="carregando">Carregando atividade e participações…</div>
            ) : (
              <>
                <ContextoVolante
                  contexto={contextoVolante}
                  resumo={resumoParticipacao}
                  alocacaoId={alocacaoVolanteId}
                  mostrarGrupo={modalVolante === 'criar'}
                  onAlterarGrupo={setAlocacaoVolanteId}
                />
                {avisoVolante && <p className="preview-observacao">{avisoVolante}</p>}
                {erroVolante && <p className="erro-lista">{erroVolante}</p>}

                {modalVolante === 'detalhes' && (
                  <>
                    <label className="volante-check">
                      <input
                        type="checkbox"
                        checked={incluirCancelados}
                        onChange={(e) => alternarCanceladosVolante(e.target.checked)}
                      />
                      Mostrar cancelados
                    </label>
                    <div className="volante-lista">
                      {volantes.length === 0 && (
                        <p className="empty">Nenhum aluno adicionado nesta atividade.</p>
                      )}
                      {volantes.map((registro) => (
                        <div className="volante-item" key={registro.id}>
                          <div className="volante-item-titulo">
                            <b>{registro.nome_completo}</b>
                            {registro.situacao === 'Ativo' ? (
                              <span className="badge green">Aluno adicionado</span>
                            ) : (
                              <span className="badge red">Cancelado</span>
                            )}
                          </div>
                          <small>
                            Matrícula {registro.matricula} · Telefone {registro.telefone} · E-mail{' '}
                            {registro.email}
                          </small>
                          {registro.observacao && <small>Observação: {registro.observacao}</small>}
                          <div className="volante-item-acoes">
                            {registro.situacao === 'Ativo' ? (
                              <>
                                <Botao secundario onClick={() => abrirEdicaoVolante(registro)}>
                                  Editar
                                </Botao>
                                <Botao secundario onClick={() => abrirCancelamentoVolante(registro)}>
                                  Cancelar
                                </Botao>
                              </>
                            ) : (
                              <Botao
                                secundario
                                disabled={processandoVolante}
                                onClick={() => void reativarVolante(registro)}
                              >
                                Reativar
                              </Botao>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {(modalVolante === 'criar' || modalVolante === 'editar') && (
                  <>
                    <div className="volante-busca">
                      <label className="f">
                        <span>Buscar matrícula no cadastro regular</span>
                        <input
                          value={buscaMatricula}
                          onChange={(e) => {
                            const valor = e.target.value.replace(/\D/g, '').slice(0, 8);
                            setBuscaMatricula(valor);
                            alterarCampoVolante('matricula', valor);
                          }}
                          placeholder="00000000"
                        />
                      </label>
                      <Botao
                        secundario
                        disabled={processandoVolante}
                        onClick={() => void buscarMatriculaVolante()}
                      >
                        Buscar
                      </Botao>
                    </div>
                    <label className="f">
                      <span>Nome completo</span>
                      <input
                        value={formVolante.nome_completo}
                        onChange={(e) => alterarCampoVolante('nome_completo', e.target.value)}
                      />
                    </label>
                    <label className="f">
                      <span>Matrícula</span>
                      <input
                        value={formVolante.matricula}
                        onChange={(e) => {
                          const valor = e.target.value.replace(/\D/g, '').slice(0, 8);
                          setBuscaMatricula(valor);
                          alterarCampoVolante('matricula', valor);
                        }}
                        placeholder="00000000"
                      />
                    </label>
                    <label className="f">
                      <span>Contato com DDD</span>
                      <input
                        value={formVolante.telefone}
                        onChange={(e) =>
                          alterarCampoVolante('telefone', VolantesService.formatarTelefone(e.target.value))
                        }
                        placeholder="(00) 00000-0000"
                      />
                    </label>
                    <label className="f">
                      <span>E-mail</span>
                      <input
                        type="email"
                        value={formVolante.email}
                        onChange={(e) => alterarCampoVolante('email', e.target.value)}
                      />
                    </label>
                    <label className="f">
                      <span>Observação (opcional)</span>
                      <textarea
                        value={formVolante.observacao}
                        onChange={(e) => alterarCampoVolante('observacao', e.target.value)}
                        rows={2}
                      />
                    </label>
                  </>
                )}

                {modalVolante === 'cancelar' && (
                  <p className="preview-observacao">
                    O aluno será retirado desta atividade, mas o registro será preservado. Deseja
                    continuar?
                  </p>
                )}

                <div className="volante-acoes">
                  <Botao secundario onClick={fecharModalVolante}>Fechar</Botao>
                  {modalVolante === 'detalhes' && (
                    <Botao onClick={abrirFormularioVolante}>Adicionar aluno</Botao>
                  )}
                  {(modalVolante === 'criar' || modalVolante === 'editar') && (
                    <>
                      <Botao secundario onClick={() => setModalVolante('detalhes')}>
                        Cancelar
                      </Botao>
                      <Botao disabled={processandoVolante} onClick={() => void salvarVolante()}>
                        {processandoVolante
                          ? 'Salvando…'
                          : modalVolante === 'editar'
                            ? 'Salvar alterações'
                            : 'Salvar'}
                      </Botao>
                    </>
                  )}
                  {modalVolante === 'cancelar' && (
                    <>
                      <Botao secundario onClick={() => setModalVolante('detalhes')}>
                        Cancelar
                      </Botao>
                      <Botao
                        disabled={processandoVolante}
                        onClick={() => void confirmarCancelamentoVolante()}
                      >
                        {processandoVolante ? 'Retirando…' : 'Confirmar retirada'}
                      </Botao>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {manualPendente && (
        <Modal
          titulo="Confirmar distribuição acima do limite"
          fechar={() => {setManualPendente(null); setMensagemExcedente('');}}
        >
          <div className="form" style={{display: 'grid', gap: 10, marginTop: 12}}>
            <p className="preview-observacao">{mensagemExcedente}</p>
            {erroManual && <p className="erro-lista">{erroManual}</p>}
          </div>
          <div style={{marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8}}>
            <Botao secundario onClick={() => {setManualPendente(null); setMensagemExcedente('');}}>
              Cancelar
            </Botao>
            <Botao onClick={() => void confirmarManualExcedente()} disabled={processandoManual}>
              {processandoManual ? 'Salvando…' : 'Confirmar'}
            </Botao>
          </div>
        </Modal>
      )}
    </div>
  );
}
