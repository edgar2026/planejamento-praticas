import {supabase} from '../lib/supabase';
import {erroMensagem} from './cadastros';
import type {
  DataOfertaPraticaRow,
  DisciplinaRow,
  GrupoRow,
  OfertaPraticaRow,
  PeriodoRow,
  SemestreRow,
  TurmaRow,
} from '../types/db';

export type TipoDistribuicao = 'Automática' | 'Manual' | 'Redistribuída';
export type SituacaoGrupo = 'Completo' | 'Incompleto' | 'Não iniciado';

export type AlocacaoRow = {
  id: string;
  data_oferta_pratica_id: string;
  grupo_id: string;
  tipo_distribuicao: TipoDistribuicao;
  observacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type AlocacaoResumida = {
  id: string;
  grupo_id: string;
  grupo: string;
  turma: string;
  tipo_distribuicao: TipoDistribuicao;
};

export type GrupoComTurma = GrupoRow & {turma: string; periodo_id: string};

export type ContextoAlocacao = {
  semestre: SemestreRow;
  periodo: PeriodoRow;
  disciplina: DisciplinaRow;
  grupos: GrupoComTurma[];
  ofertas: OfertaPraticaRow[];
  datas: DataOfertaPraticaRow[];
  alocacoes: AlocacaoRow[];
  ofertasTodas: OfertaPraticaRow[];
  datasTodas: DataOfertaPraticaRow[];
};

export type GrupoDistribuicao = {
  id: string;
  nome: string;
  turma: string;
  exigidos: number;
  distribuidos: number;
  restantes: number;
  situacao: SituacaoGrupo;
};

export type AlocacaoProposta = {
  data_oferta_pratica_id: string;
  data_atividade: string;
  turno: string;
  grupo_id: string;
  grupo: string;
  turma: string;
  tipo_distribuicao: TipoDistribuicao;
};

export type CombinacaoEvitada = {
  data_atividade: string;
  grupo_id: string;
  grupo: string;
  turno: string;
};

export type PreviaDistribuicao = {
  semestre_id: string;
  periodo_id: string;
  disciplina_id: string;
  somente_pendentes: boolean;
  exigidos_por_grupo: number;
  grupos: GrupoDistribuicao[];
  vagas_disponiveis: number;
  propostas: AlocacaoProposta[];
  completos: GrupoDistribuicao[];
  incompletos: GrupoDistribuicao[];
  dias_restantes_por_grupo: {grupo_id: string; grupo: string; restantes: number}[];
  vagas_excedentes: number;
  evitadas: CombinacaoEvitada[];
};

export type RetornoPrevia = {previa: PreviaDistribuicao | null; erros: string[]};

export type ResultadoDistribuicao = PreviaDistribuicao & {
  criadas: number;
  situacoes_atualizadas: number;
};

export type PendenciaGrupo = GrupoDistribuicao & {origem_fechada: string | null};

export class ConfirmacaoExcedenteError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ConfirmacaoExcedenteError';
  }
}

function lancarSeFalhou(error: {message: string} | null): void {
  if (error) throw new Error(erroMensagem(error));
}

function formatarData(data: string): string {
  return new Date(`${data}T00:00:00Z`).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
}

function chaveCombinacao(dataAtividade: string, grupoId: string, turno: string): string {
  return `${dataAtividade}|${grupoId}|${turno}`;
}

function situacaoDoGrupo(distribuidos: number, exigidos: number): SituacaoGrupo {
  if (exigidos > 0 && distribuidos >= exigidos) return 'Completo';
  if (distribuidos === 0) return 'Não iniciado';
  return 'Incompleto';
}

async function buscarDatas(
  idsOfertas: string[],
  situacao?: string,
): Promise<DataOfertaPraticaRow[]> {
  if (idsOfertas.length === 0) return [];
  let consulta = supabase.from('datas_oferta_pratica').select('*').in('oferta_pratica_id', idsOfertas);
  if (situacao) consulta = consulta.eq('situacao', situacao);
  const {data, error} = await consulta.eq('ativo', true).order('data_atividade');
  lancarSeFalhou(error);
  return (data ?? []) as DataOfertaPraticaRow[];
}

export async function carregarContextoAlocacao(
  semestreId: string,
  periodoId: string,
  disciplinaId: string,
): Promise<ContextoAlocacao> {
  const [semestreRes, periodoRes, disciplinaRes] = await Promise.all([
    supabase.from('semestres').select('*').eq('id', semestreId).maybeSingle(),
    supabase.from('periodos').select('*').eq('id', periodoId).maybeSingle(),
    supabase.from('disciplinas').select('*').eq('id', disciplinaId).maybeSingle(),
  ]);
  lancarSeFalhou(semestreRes.error);
  lancarSeFalhou(periodoRes.error);
  lancarSeFalhou(disciplinaRes.error);
  if (!semestreRes.data) throw new Error('Selecione um semestre cadastrado.');
  if (!periodoRes.data) throw new Error('Selecione um período cadastrado.');
  if (!disciplinaRes.data) throw new Error('Selecione uma disciplina cadastrada.');

  const {data: turmasRaw, error: eroTurmas} = await supabase
    .from('turmas')
    .select('*')
    .eq('periodo_id', periodoId)
    .eq('ativo', true)
    .order('nome');
  lancarSeFalhou(eroTurmas);
  const turmas = (turmasRaw ?? []) as TurmaRow[];

  const {data: gruposRaw, error: erroGrupos} = await supabase
    .from('grupos')
    .select('*')
    .in('turma_id', turmas.map((t) => t.id))
    .eq('ativo', true)
    .order('nome');
  lancarSeFalhou(erroGrupos);
  const turmasPorId = new Map(turmas.map((t) => [t.id, t] as const));
  const grupos: GrupoComTurma[] = ((gruposRaw ?? []) as GrupoRow[]).map((grupo) => ({
    ...grupo,
    turma: turmasPorId.get(grupo.turma_id)?.nome.trim() ?? '—',
    periodo_id: turmasPorId.get(grupo.turma_id)?.periodo_id ?? '',
  }));

  const {data: ofertasFiltradasRaw, error: erroOfertasFiltradas} = await supabase
    .from('ofertas_pratica')
    .select('*')
    .eq('semestre_id', semestreId)
    .eq('periodo_id', periodoId)
    .eq('disciplina_id', disciplinaId)
    .eq('ativo', true)
    .eq('situacao', 'Ativa')
    .order('data_inicio');
  lancarSeFalhou(erroOfertasFiltradas);
  const ofertas = (ofertasFiltradasRaw ?? []) as OfertaPraticaRow[];

  const [datas, {data: ofertasTodasRaw, error: erroOfertasTodas}, {data: datasTodasRaw, error: erroDatasTodas}, {data: alocacoesRaw, error: erroAlocacoes}] =
    await Promise.all([
      buscarDatas(ofertas.map((o) => o.id), 'Disponível'),
      supabase.from('ofertas_pratica').select('*').order('data_inicio'),
      supabase.from('datas_oferta_pratica').select('*').order('data_atividade'),
      supabase.from('alocacoes_grupos_pratica').select('*').order('created_at'),
    ]);
  lancarSeFalhou(erroOfertasTodas);
  lancarSeFalhou(erroDatasTodas);
  lancarSeFalhou(erroAlocacoes);

  return {
    semestre: semestreRes.data as SemestreRow,
    periodo: periodoRes.data as PeriodoRow,
    disciplina: disciplinaRes.data as DisciplinaRow,
    grupos,
    ofertas,
    datas,
    alocacoes: (alocacoesRaw ?? []) as AlocacaoRow[],
    ofertasTodas: (ofertasTodasRaw ?? []) as OfertaPraticaRow[],
    datasTodas: (datasTodasRaw ?? []) as DataOfertaPraticaRow[],
  };
}

export function validarContextoAlocacao(contexto: ContextoAlocacao): string[] {
  const erros: string[] = [];
  if (!contexto.semestre.ativo) {
    erros.push(`O semestre ${contexto.semestre.nome.trim()} está inativo. Reative o semestre antes de distribuir.`);
  }
  if (!contexto.periodo.ativo) {
    erros.push(`O período ${contexto.periodo.nome.trim()} está inativo. Reative o período antes de distribuir.`);
  }
  if (!contexto.disciplina.ativo) {
    erros.push(`A disciplina ${contexto.disciplina.nome.trim()} está inativa. Reative a disciplina antes de distribuir.`);
  }
  if (contexto.disciplina.periodo_id !== contexto.periodo.id) {
    erros.push('A disciplina selecionada não pertence ao período informado.');
  }
  if (contexto.disciplina.quantidade_dias_atividade <= 0) {
    erros.push('A disciplina não possui dias de atividade válidos para distribuição.');
  }
  if (contexto.grupos.length === 0) {
    erros.push('Não há grupos ativos no período selecionado.');
  }
  if (contexto.datas.length === 0) {
    erros.push('Não há datas disponíveis para o semestre, período e disciplina selecionados.');
  }
  return erros;
}

export function calcularDistribuidos(contexto: ContextoAlocacao): Map<string, number> {
  const ofertasValidas = new Set(contexto.ofertas.map((o) => o.id));
  const datasPorId = new Map(contexto.datasTodas.map((d) => [d.id, d] as const));
  const contagem = new Map<string, number>();
  for (const grupo of contexto.grupos) contagem.set(grupo.id, 0);
  for (const alocacao of contexto.alocacoes) {
    if (!alocacao.ativo) continue;
    const data = datasPorId.get(alocacao.data_oferta_pratica_id);
    if (!data || !ofertasValidas.has(data.oferta_pratica_id)) continue;
    contagem.set(alocacao.grupo_id, (contagem.get(alocacao.grupo_id) ?? 0) + 1);
  }
  return contagem;
}

function mapaCombinacoes(
  alocacoes: AlocacaoRow[],
  datasPorId: Map<string, DataOfertaPraticaRow>,
  ofertasPorId: Map<string, OfertaPraticaRow>,
  ignorarAlocacaoId?: string,
): Set<string> {
  const chaves = new Set<string>();
  for (const alocacao of alocacoes) {
    if (!alocacao.ativo || alocacao.id === ignorarAlocacaoId) continue;
    const data = datasPorId.get(alocacao.data_oferta_pratica_id);
    if (!data) continue;
    const oferta = ofertasPorId.get(data.oferta_pratica_id);
    if (!oferta) continue;
    chaves.add(chaveCombinacao(data.data_atividade, alocacao.grupo_id, oferta.turno));
  }
  return chaves;
}

function montarPrevia(contexto: ContextoAlocacao, somentePendentes: boolean): PreviaDistribuicao {
  const exigidos = contexto.disciplina.quantidade_dias_atividade;
  const distribuidos = calcularDistribuidos(contexto);
  const gruposBase: GrupoDistribuicao[] = contexto.grupos.map((grupo) => {
    const quantidade = distribuidos.get(grupo.id) ?? 0;
    return {
      id: grupo.id,
      nome: grupo.nome.trim(),
      turma: grupo.turma,
      exigidos,
      distribuidos: quantidade,
      restantes: Math.max(0, exigidos - quantidade),
      situacao: situacaoDoGrupo(quantidade, exigidos),
    };
  });
  const gruposPermitidos = somentePendentes
    ? gruposBase.filter((g) => g.restantes > 0)
    : gruposBase;

  const datasPorId = new Map(contexto.datasTodas.map((d) => [d.id, d] as const));
  const ofertasPorId = new Map(contexto.ofertasTodas.map((o) => [o.id, o] as const));
  const gruposPorId = new Map(contexto.grupos.map((g) => [g.id, g] as const));
  const ocupadas = mapaCombinacoes(contexto.alocacoes, datasPorId, ofertasPorId);
  const datasOcupadas = new Set(
    contexto.alocacoes.filter((a) => a.ativo).map((a) => a.data_oferta_pratica_id),
  );
  const vagas = contexto.datas.filter((data) => !datasOcupadas.has(data.id));

  const estado = new Map(gruposPermitidos.map((g) => [g.id, g.distribuidos] as const));
  const propostas: AlocacaoProposta[] = [];
  const evitadas: CombinacaoEvitada[] = [];
  const chavesEvitadas = new Set<string>();

  for (const data of vagas) {
    const oferta = ofertasPorId.get(data.oferta_pratica_id) ?? contexto.ofertas.find((o) => o.id === data.oferta_pratica_id);
    const turno = oferta?.turno ?? '';
    const candidatos = [...gruposPermitidos].sort((a, b) => {
      const diferenca = (estado.get(a.id) ?? 0) - (estado.get(b.id) ?? 0);
      return diferenca !== 0 ? diferenca : a.nome.localeCompare(b.nome, 'pt-BR');
    });
    let escolhido: GrupoDistribuicao | null = null;
    for (const candidato of candidatos) {
      if ((estado.get(candidato.id) ?? 0) >= exigidos) continue;
      const chave = chaveCombinacao(data.data_atividade, candidato.id, turno);
      if (ocupadas.has(chave)) {
        if (!chavesEvitadas.has(chave)) {
          chavesEvitadas.add(chave);
          evitadas.push({
            data_atividade: data.data_atividade,
            grupo_id: candidato.id,
            grupo: candidato.nome,
            turno,
          });
        }
        continue;
      }
      escolhido = candidato;
      break;
    }
    if (!escolhido) break;
    const grupo = gruposPorId.get(escolhido.id);
    propostas.push({
      data_oferta_pratica_id: data.id,
      data_atividade: data.data_atividade,
      turno,
      grupo_id: escolhido.id,
      grupo: escolhido.nome,
      turma: escolhido.turma ?? grupo?.turma ?? '—',
      tipo_distribuicao: somentePendentes ? 'Redistribuída' : 'Automática',
    });
    estado.set(escolhido.id, (estado.get(escolhido.id) ?? 0) + 1);
    ocupadas.add(chaveCombinacao(data.data_atividade, escolhido.id, turno));
  }

  const grupos: GrupoDistribuicao[] = gruposPermitidos.map((grupo) => {
    const quantidade = estado.get(grupo.id) ?? grupo.distribuidos;
    return {
      ...grupo,
      distribuidos: quantidade,
      restantes: Math.max(0, exigidos - quantidade),
      situacao: situacaoDoGrupo(quantidade, exigidos),
    };
  });

  return {
    semestre_id: contexto.semestre.id,
    periodo_id: contexto.periodo.id,
    disciplina_id: contexto.disciplina.id,
    somente_pendentes: somentePendentes,
    exigidos_por_grupo: exigidos,
    grupos,
    vagas_disponiveis: vagas.length,
    propostas,
    completos: grupos.filter((g) => g.situacao === 'Completo'),
    incompletos: grupos.filter((g) => g.situacao !== 'Completo'),
    dias_restantes_por_grupo: grupos.map((g) => ({grupo_id: g.id, grupo: g.nome, restantes: g.restantes})),
    vagas_excedentes: vagas.length - propostas.length,
    evitadas,
  };
}

export async function gerarPreviaDistribuicao(
  semestreId: string,
  periodoId: string,
  disciplinaId: string,
  somentePendentes = false,
): Promise<RetornoPrevia> {
  const contexto = await carregarContextoAlocacao(semestreId, periodoId, disciplinaId);
  const erros = validarContextoAlocacao(contexto);
  if (erros.length) return {previa: null, erros};
  return {previa: montarPrevia(contexto, somentePendentes), erros: []};
}

export async function confirmarDistribuicao(
  semestreId: string,
  periodoId: string,
  disciplinaId: string,
  tipo: Exclude<TipoDistribuicao, 'Manual'>,
  somentePendentes = false,
): Promise<ResultadoDistribuicao> {
  const {previa, erros} = await gerarPreviaDistribuicao(semestreId, periodoId, disciplinaId, somentePendentes);
  if (!previa) throw new Error(erros.join(' '));
  if (previa.propostas.length === 0) {
    return {...previa, criadas: 0, situacoes_atualizadas: 0};
  }
  const registros = previa.propostas.map((proposta) => ({
    data_oferta_pratica_id: proposta.data_oferta_pratica_id,
    grupo_id: proposta.grupo_id,
    tipo_distribuicao: tipo,
    observacao: null,
    ativo: true,
  }));
  const {data, error} = await supabase
    .from('alocacoes_grupos_pratica')
    .upsert(registros, {onConflict: 'data_oferta_pratica_id,grupo_id', ignoreDuplicates: true})
    .select('id');
  lancarSeFalhou(error);
  const idsDatas = [...new Set(previa.propostas.map((p) => p.data_oferta_pratica_id))];
  const {error: erroDatas} = await supabase
    .from('datas_oferta_pratica')
    .update({situacao: 'Distribuída'})
    .in('id', idsDatas)
    .eq('situacao', 'Disponível');
  lancarSeFalhou(erroDatas);
  return {...previa, criadas: data?.length ?? 0, situacoes_atualizadas: idsDatas.length};
}

export async function listarAlocacoes(): Promise<AlocacaoRow[]> {
  const {data, error} = await supabase
    .from('alocacoes_grupos_pratica')
    .select('*')
    .order('created_at', {ascending: false});
  lancarSeFalhou(error);
  return (data ?? []) as AlocacaoRow[];
}

export async function listarAlocacoesAtivasResumidas(): Promise<Map<string, AlocacaoResumida>> {
  const [alocacoes, grupos, turmas] = await Promise.all([
    supabase.from('alocacoes_grupos_pratica').select('*').eq('ativo', true),
    supabase.from('grupos').select('*'),
    supabase.from('turmas').select('*'),
  ]);
  const falha = [alocacoes, grupos, turmas].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);
  const gruposPorId = new Map(((grupos.data ?? []) as GrupoRow[]).map((g) => [g.id, g] as const));
  const turmasPorId = new Map(((turmas.data ?? []) as TurmaRow[]).map((t) => [t.id, t] as const));
  const resultado = new Map<string, AlocacaoResumida>();
  for (const alocacao of (alocacoes.data ?? []) as AlocacaoRow[]) {
    if (resultado.has(alocacao.data_oferta_pratica_id)) continue;
    const grupo = gruposPorId.get(alocacao.grupo_id);
    resultado.set(alocacao.data_oferta_pratica_id, {
      id: alocacao.id,
      grupo_id: alocacao.grupo_id,
      grupo: grupo?.nome.trim() ?? '—',
      turma: grupo ? turmasPorId.get(grupo.turma_id)?.nome.trim() ?? '—' : '—',
      tipo_distribuicao: alocacao.tipo_distribuicao,
    });
  }
  return resultado;
}

export async function listarGruposAtivosPorPeriodo(periodoId: string): Promise<GrupoComTurma[]> {
  const {data: turmasRaw, error: eroTurmas} = await supabase
    .from('turmas')
    .select('*')
    .eq('periodo_id', periodoId)
    .eq('ativo', true)
    .order('nome');
  lancarSeFalhou(eroTurmas);
  const turmas = (turmasRaw ?? []) as TurmaRow[];
  const {data, error} = await supabase
    .from('grupos')
    .select('*')
    .in('turma_id', turmas.map((t) => t.id))
    .eq('ativo', true)
    .order('nome');
  lancarSeFalhou(error);
  const turmasPorId = new Map(turmas.map((t) => [t.id, t] as const));
  return ((data ?? []) as GrupoRow[]).map((grupo) => ({
    ...grupo,
    turma: turmasPorId.get(grupo.turma_id)?.nome.trim() ?? '—',
    periodo_id: turmasPorId.get(grupo.turma_id)?.periodo_id ?? '',
  }));
}

export async function buscarAlocacaoAtivaDaData(dataId: string): Promise<AlocacaoRow | null> {
  const {data, error} = await supabase
    .from('alocacoes_grupos_pratica')
    .select('*')
    .eq('data_oferta_pratica_id', dataId)
    .eq('ativo', true)
    .limit(1)
    .maybeSingle();
  lancarSeFalhou(error);
  return (data ?? null) as AlocacaoRow | null;
}

type OpcoesValidacao = {
  permitirDistribuida?: boolean;
  confirmarExcedente?: boolean;
  ignorarAlocacaoId?: string;
};

type ValidacaoGrupo = {
  data: DataOfertaPraticaRow;
  oferta: OfertaPraticaRow;
  grupo: GrupoRow;
  disciplina: DisciplinaRow;
  distribuidos: number;
};

async function validarGrupoParaData(
  dataId: string,
  grupoId: string,
  opcoes: OpcoesValidacao = {},
): Promise<ValidacaoGrupo> {
  const [dataRes, grupoRes] = await Promise.all([
    supabase.from('datas_oferta_pratica').select('*').eq('id', dataId).maybeSingle(),
    supabase.from('grupos').select('*').eq('id', grupoId).maybeSingle(),
  ]);
  lancarSeFalhou(dataRes.error);
  lancarSeFalhou(grupoRes.error);
  if (!dataRes.data) throw new Error('A data selecionada não foi encontrada. Recarregue a Central.');
  if (!grupoRes.data) throw new Error('O grupo selecionado não foi encontrado.');
  const data = dataRes.data as DataOfertaPraticaRow;
  const grupo = grupoRes.data as GrupoRow;
  const dataValida =
    data.situacao === 'Disponível' ||
    (opcoes.permitirDistribuida === true && data.situacao === 'Distribuída');
  if (!data.ativo || !dataValida) {
    throw new Error('A data precisa estar disponível para receber o grupo.');
  }
  if (!grupo.ativo) throw new Error(`O grupo ${grupo.nome.trim()} está inativo.`);

  const ofertaRes = await supabase
    .from('ofertas_pratica')
    .select('*')
    .eq('id', data.oferta_pratica_id)
    .maybeSingle();
  lancarSeFalhou(ofertaRes.error);
  if (!ofertaRes.data) throw new Error('A oferta da data selecionada não foi encontrada.');
  const oferta = ofertaRes.data as OfertaPraticaRow;
  if (!oferta.ativo || oferta.situacao !== 'Ativa') {
    throw new Error('A oferta vinculada à data está inativa.');
  }

  const [turmaRes, disciplinaRes] = await Promise.all([
    supabase.from('turmas').select('*').eq('id', grupo.turma_id).maybeSingle(),
    supabase.from('disciplinas').select('*').eq('id', oferta.disciplina_id).maybeSingle(),
  ]);
  lancarSeFalhou(turmaRes.error);
  lancarSeFalhou(disciplinaRes.error);
  if (!turmaRes.data || !turmaRes.data.ativo) {
    throw new Error('A turma do grupo selecionado está inativa ou não foi encontrada.');
  }
  if (turmaRes.data.periodo_id !== oferta.periodo_id) {
    throw new Error('O grupo selecionado pertence a outro período. Selecione um grupo do período da oferta.');
  }
  if (!disciplinaRes.data || !disciplinaRes.data.ativo) {
    throw new Error('A disciplina da oferta está inativa ou não foi encontrada.');
  }
  const disciplina = disciplinaRes.data as DisciplinaRow;
  if (disciplina.periodo_id !== oferta.periodo_id) {
    throw new Error('A disciplina e o período da oferta são incompatíveis.');
  }

  const [alocacoesRes, datasRes, ofertasRes] = await Promise.all([
    supabase.from('alocacoes_grupos_pratica').select('*'),
    supabase.from('datas_oferta_pratica').select('*'),
    supabase.from('ofertas_pratica').select('*'),
  ]);
  const falha = [alocacoesRes, datasRes, ofertasRes].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);
  const datasPorId = new Map(((datasRes.data ?? []) as DataOfertaPraticaRow[]).map((d) => [d.id, d] as const));
  const ofertasPorId = new Map(((ofertasRes.data ?? []) as OfertaPraticaRow[]).map((o) => [o.id, o] as const));
  const alocacoes = (alocacoesRes.data ?? []) as AlocacaoRow[];
  let distribuidos = 0;
  for (const alocacao of alocacoes) {
    if (!alocacao.ativo || alocacao.grupo_id !== grupoId || alocacao.id === opcoes.ignorarAlocacaoId) continue;
    const dataAlocada = datasPorId.get(alocacao.data_oferta_pratica_id);
    if (!dataAlocada) continue;
    const ofertaAlocada = ofertasPorId.get(dataAlocada.oferta_pratica_id);
    if (
      ofertaAlocada &&
      ofertaAlocada.semestre_id === oferta.semestre_id &&
      ofertaAlocada.disciplina_id === oferta.disciplina_id
    ) {
      distribuidos += 1;
    }
  }
  if (distribuidos >= disciplina.quantidade_dias_atividade && !opcoes.confirmarExcedente) {
    throw new ConfirmacaoExcedenteError(
      `O grupo ${grupo.nome.trim()} já atingiu ${distribuidos} de ${disciplina.quantidade_dias_atividade} dias exigidos. Deseja continuar mesmo assim?`,
    );
  }
  const ocupadas = mapaCombinacoes(alocacoes, datasPorId, ofertasPorId, opcoes.ignorarAlocacaoId);
  if (ocupadas.has(chaveCombinacao(data.data_atividade, grupoId, oferta.turno))) {
    throw new Error(
      `O grupo ${grupo.nome.trim()} já está alocado em ${formatarData(data.data_atividade)} no turno ${oferta.turno}. Combinação Data + Grupo + Turno já ocupada.`,
    );
  }
  return {data, oferta, grupo, disciplina, distribuidos};
}

export async function distribuirManual(
  dataId: string,
  grupoId: string,
  confirmarExcedente = false,
): Promise<void> {
  await validarGrupoParaData(dataId, grupoId, {confirmarExcedente});
  if (await buscarAlocacaoAtivaDaData(dataId)) {
    throw new Error('Esta data já possui um grupo alocado. Retire ou troque o grupo antes de continuar.');
  }
  const {error} = await supabase.from('alocacoes_grupos_pratica').insert({
    data_oferta_pratica_id: dataId,
    grupo_id: grupoId,
    tipo_distribuicao: 'Manual',
    observacao: null,
    ativo: true,
  });
  lancarSeFalhou(error);
  const {error: erroData} = await supabase
    .from('datas_oferta_pratica')
    .update({situacao: 'Distribuída'})
    .eq('id', dataId);
  lancarSeFalhou(erroData);
}

export async function trocarGrupo(
  dataId: string,
  novoGrupoId: string,
  confirmarExcedente = false,
): Promise<void> {
  const atual = await buscarAlocacaoAtivaDaData(dataId);
  if (!atual) throw new Error('Não há grupo alocado nesta data para trocar.');
  if (atual.grupo_id === novoGrupoId) throw new Error('Selecione um grupo diferente do atual.');
  await validarGrupoParaData(dataId, novoGrupoId, {
    permitirDistribuida: true,
    confirmarExcedente,
    ignorarAlocacaoId: atual.id,
  });
  const {error: erroInsercao} = await supabase.from('alocacoes_grupos_pratica').insert({
    data_oferta_pratica_id: dataId,
    grupo_id: novoGrupoId,
    tipo_distribuicao: 'Manual',
    observacao: null,
    ativo: true,
  });
  lancarSeFalhou(erroInsercao);
  const {error: erroInativacao} = await supabase
    .from('alocacoes_grupos_pratica')
    .update({ativo: false})
    .eq('id', atual.id);
  lancarSeFalhou(erroInativacao);
  const {error: erroData} = await supabase
    .from('datas_oferta_pratica')
    .update({situacao: 'Distribuída'})
    .eq('id', dataId);
  lancarSeFalhou(erroData);
}

export async function retirarGrupo(dataId: string): Promise<void> {
  const alocacao = await buscarAlocacaoAtivaDaData(dataId);
  if (!alocacao) throw new Error('Não há grupo alocado nesta data para retirar.');
  const {error} = await supabase
    .from('alocacoes_grupos_pratica')
    .update({ativo: false})
    .eq('id', alocacao.id);
  lancarSeFalhou(error);
  const {data, error: erroData} = await supabase
    .from('datas_oferta_pratica')
    .select('situacao')
    .eq('id', dataId)
    .maybeSingle();
  lancarSeFalhou(erroData);
  if (data?.situacao === 'Distribuída') {
    const {error: erroAtualizacao} = await supabase
      .from('datas_oferta_pratica')
      .update({situacao: 'Disponível'})
      .eq('id', dataId);
    lancarSeFalhou(erroAtualizacao);
  }
}

export async function inativarAlocacoesAtivasDaData(dataId: string): Promise<void> {
  const {error} = await supabase
    .from('alocacoes_grupos_pratica')
    .update({ativo: false})
    .eq('data_oferta_pratica_id', dataId)
    .eq('ativo', true);
  lancarSeFalhou(error);
}

export async function verificarCombinacao(
  dataId: string,
  grupoId: string,
): Promise<{ocupada: boolean; mensagem: string}> {
  const [dataRes, grupoRes] = await Promise.all([
    supabase.from('datas_oferta_pratica').select('*').eq('id', dataId).maybeSingle(),
    supabase.from('grupos').select('*').eq('id', grupoId).maybeSingle(),
  ]);
  lancarSeFalhou(dataRes.error);
  lancarSeFalhou(grupoRes.error);
  if (!dataRes.data || !grupoRes.data) {
    return {ocupada: false, mensagem: ''};
  }
  const data = dataRes.data as DataOfertaPraticaRow;
  const grupo = grupoRes.data as GrupoRow;
  const [ofertaRes, alocacoesRes, datasRes, ofertasRes] = await Promise.all([
    supabase.from('ofertas_pratica').select('*').eq('id', data.oferta_pratica_id).maybeSingle(),
    supabase.from('alocacoes_grupos_pratica').select('*'),
    supabase.from('datas_oferta_pratica').select('*'),
    supabase.from('ofertas_pratica').select('*'),
  ]);
  const falha = [ofertaRes, alocacoesRes, datasRes, ofertasRes].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);
  const oferta = ofertaRes.data as OfertaPraticaRow | null;
  if (!oferta) return {ocupada: false, mensagem: ''};
  const datasPorId = new Map(((datasRes.data ?? []) as DataOfertaPraticaRow[]).map((d) => [d.id, d] as const));
  const ofertasPorId = new Map(((ofertasRes.data ?? []) as OfertaPraticaRow[]).map((o) => [o.id, o] as const));
  const ocupadas = mapaCombinacoes(
    (alocacoesRes.data ?? []) as AlocacaoRow[],
    datasPorId,
    ofertasPorId,
  );
  const ocupada = ocupadas.has(chaveCombinacao(data.data_atividade, grupoId, oferta.turno));
  return {
    ocupada,
    mensagem: ocupada
      ? `Combinação Data + Grupo + Turno já ocupada para ${grupo.nome.trim()} em ${formatarData(data.data_atividade)} · ${oferta.turno}.`
      : '',
  };
}

export async function listarPendencias(
  semestreId: string,
  periodoId: string,
  disciplinaId: string,
): Promise<PendenciaGrupo[]> {
  const contexto = await carregarContextoAlocacao(semestreId, periodoId, disciplinaId);
  const exigidos = contexto.disciplina.quantidade_dias_atividade;
  const distribuidos = calcularDistribuidos(contexto);
  const datasPorId = new Map(contexto.datasTodas.map((d) => [d.id, d] as const));
  const ofertasPorId = new Map(contexto.ofertasTodas.map((o) => [o.id, o] as const));
  const fechadaPorGrupo = new Map<string, string>();
  for (const alocacao of contexto.alocacoes) {
    if (alocacao.ativo) continue;
    const data = datasPorId.get(alocacao.data_oferta_pratica_id);
    if (!data || data.situacao !== 'Fechada') continue;
    const oferta = ofertasPorId.get(data.oferta_pratica_id);
    if (!oferta || oferta.semestre_id !== semestreId || oferta.disciplina_id !== disciplinaId) continue;
    if (!fechadaPorGrupo.has(alocacao.grupo_id)) {
      fechadaPorGrupo.set(alocacao.grupo_id, data.data_atividade);
    }
  }
  return contexto.grupos
    .map((grupo) => {
      const quantidade = distribuidos.get(grupo.id) ?? 0;
      return {
        id: grupo.id,
        nome: grupo.nome.trim(),
        turma: grupo.turma,
        exigidos,
        distribuidos: quantidade,
        restantes: Math.max(0, exigidos - quantidade),
        situacao: situacaoDoGrupo(quantidade, exigidos),
        origem_fechada: fechadaPorGrupo.get(grupo.id) ?? null,
      };
    })
    .filter((grupo) => grupo.restantes > 0);
}

export async function redistribuirPendencias(
  semestreId: string,
  periodoId: string,
  disciplinaId: string,
): Promise<ResultadoDistribuicao> {
  return confirmarDistribuicao(semestreId, periodoId, disciplinaId, 'Redistribuída', true);
}

export async function contarChoques(): Promise<number> {
  const [alocacoesRes, datasRes, ofertasRes] = await Promise.all([
    supabase.from('alocacoes_grupos_pratica').select('*').eq('ativo', true),
    supabase.from('datas_oferta_pratica').select('*'),
    supabase.from('ofertas_pratica').select('*'),
  ]);
  const falha = [alocacoesRes, datasRes, ofertasRes].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);
  const datasPorId = new Map(((datasRes.data ?? []) as DataOfertaPraticaRow[]).map((d) => [d.id, d] as const));
  const ofertasPorId = new Map(((ofertasRes.data ?? []) as OfertaPraticaRow[]).map((o) => [o.id, o] as const));
  const contagem = new Map<string, number>();
  for (const alocacao of (alocacoesRes.data ?? []) as AlocacaoRow[]) {
    const data = datasPorId.get(alocacao.data_oferta_pratica_id);
    if (!data) continue;
    const oferta = ofertasPorId.get(data.oferta_pratica_id);
    if (!oferta) continue;
    const chave = chaveCombinacao(data.data_atividade, alocacao.grupo_id, oferta.turno);
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }
  return [...contagem.values()].filter((quantidade) => quantidade > 1).length;
}
