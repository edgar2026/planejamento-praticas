import {supabase} from '../lib/supabase';
import {erroMensagem} from './cadastros';
import {inativarAlocacoesAtivasDaData, listarAlocacoesAtivasResumidas} from './alocacoesGrupos';
import type {AlocacaoResumida} from './alocacoesGrupos';
import type {
  DataOfertaPraticaRow,
  DisciplinaRow,
  FeriadoRow,
  LocalEstagioRow,
  OfertaPraticaRow,
  PreceptorRow,
  SemestreRow,
} from '../types/db';

export type Recorrencia = 'Semanal' | 'Quinzenal';
export type SituacaoData = 'Disponível' | 'Fechada' | 'Distribuída';

export type ParametrosGeracao = {
  recorrencia: Recorrencia | '';
  data_inicio: string;
  data_fim: string;
};

export type ContextoGeracao = {
  oferta: OfertaPraticaRow;
  semestre: SemestreRow | null;
  disciplina: DisciplinaRow | null;
  preceptor: PreceptorRow | null;
  local: LocalEstagioRow | null;
  feriados: FeriadoRow[];
  datasExistentes: DataOfertaPraticaRow[];
};

export type ItemPrevia = {
  data_atividade: string;
  dia_semana: string;
  situacao_prevista: 'Disponível' | 'Fechada';
  feriado_id: string | null;
  nome_feriado: string | null;
  tipo_feriado: string | null;
  ja_existente: boolean;
  situacao_existente: SituacaoData | null;
  fim_de_semana: boolean;
};

export type PreviaGeracao = {
  itens: ItemPrevia[];
  total: number;
  disponiveis: number;
  feriados: number;
  fechadas: number;
  ja_existentes: number;
  novas: number;
};

export type ResultadoGeracao = PreviaGeracao & {
  criadas: number;
  ignoradas: number;
};

export type DataCentralRow = {
  id: string;
  oferta_pratica_id: string;
  semestre_id: string;
  periodo_id: string;
  disciplina_id: string;
  preceptor_id: string;
  local_estagio_id: string;
  local: string;
  preceptor: string;
  disciplina: string;
  data_atividade: string;
  dia_semana: string;
  turno: string;
  situacao: string;
  feriado: FeriadoRow | null;
  motivo_fechamento: string | null;
  observacao: string | null;
  fim_de_semana: boolean;
  ativo: boolean;
  alocacao: AlocacaoResumida | null;
};

export type QuantitativoPreceptor = {
  preceptor_id: string;
  preceptor: string;
  total: number;
  disponiveis: number;
  fechadas: number;
};

const DIAS_SEMANA = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'] as const;
type DiaSemana = (typeof DIAS_SEMANA)[number];

function lancarSeFalhou(error: {message: string} | null): void {
  if (error) throw new Error(erroMensagem(error));
}

function paraData(data: string): Date {
  return new Date(`${data}T00:00:00Z`);
}

function paraIso(data: Date): string {
  return data.toISOString().slice(0, 10);
}

function somarDias(data: string, dias: number): string {
  const d = paraData(data);
  d.setUTCDate(d.getUTCDate() + dias);
  return paraIso(d);
}

function indiceSemana(data: string): number {
  return (paraData(data).getUTCDay() + 6) % 7;
}

function indiceDiaSemana(nome: string): number {
  return DIAS_SEMANA.indexOf(nome as DiaSemana);
}

export function gerarDatasRecorrencia(
  inicio: string,
  fim: string,
  diaSemana: string,
  recorrencia: Recorrencia | '',
): string[] {
  const alvo = indiceDiaSemana(diaSemana);
  if (alvo < 0 || !inicio || !fim || inicio > fim) return [];
  const passo = recorrencia === 'Quinzenal' ? 14 : recorrencia === 'Semanal' ? 7 : 0;
  if (!passo) return [];
  let atual = somarDias(inicio, (alvo - indiceSemana(inicio) + 7) % 7);
  const datas: string[] = [];
  while (atual <= fim) {
    datas.push(atual);
    atual = somarDias(atual, passo);
  }
  return datas;
}

export function nomeDiaSemana(data: string): string {
  return DIAS_SEMANA[indiceSemana(data)];
}

export function ehFimDeSemana(data: string): boolean {
  const indice = indiceSemana(data);
  return indice === 5 || indice === 6;
}

export function formatarData(data: string): string {
  return paraData(data).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
}

export async function listarFeriadosAtivos(): Promise<FeriadoRow[]> {
  const {data, error} = await supabase
    .from('feriados')
    .select('*')
    .eq('ativo', true)
    .order('data_feriado');
  lancarSeFalhou(error);
  return (data ?? []) as FeriadoRow[];
}

export async function identificarFeriados(datas: string[]): Promise<FeriadoRow[]> {
  if (datas.length === 0) return [];
  const {data, error} = await supabase
    .from('feriados')
    .select('*')
    .eq('ativo', true)
    .in('data_feriado', datas)
    .order('data_feriado');
  lancarSeFalhou(error);
  return (data ?? []) as FeriadoRow[];
}

export async function carregarContexto(ofertaId: string): Promise<ContextoGeracao> {
  const resposta = await supabase
    .from('ofertas_pratica')
    .select('*')
    .eq('id', ofertaId)
    .maybeSingle();
  lancarSeFalhou(resposta.error);
  if (!resposta.data) {
    throw new Error('Oferta não encontrada. Selecione uma oferta cadastrada na Central.');
  }
  const oferta = resposta.data as OfertaPraticaRow;

  const [semestre, disciplina, preceptor, local, feriados, datas] = await Promise.all([
    supabase.from('semestres').select('*').eq('id', oferta.semestre_id).maybeSingle(),
    supabase.from('disciplinas').select('*').eq('id', oferta.disciplina_id).maybeSingle(),
    supabase.from('preceptores').select('*').eq('id', oferta.preceptor_id).maybeSingle(),
    supabase.from('locais_estagio').select('*').eq('id', oferta.local_estagio_id).maybeSingle(),
    listarFeriadosAtivos(),
    supabase
      .from('datas_oferta_pratica')
      .select('*')
      .eq('oferta_pratica_id', ofertaId)
      .order('data_atividade'),
  ]);

  const falha = [semestre, disciplina, preceptor, local, datas].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);

  return {
    oferta,
    semestre: (semestre.data ?? null) as SemestreRow | null,
    disciplina: (disciplina.data ?? null) as DisciplinaRow | null,
    preceptor: (preceptor.data ?? null) as PreceptorRow | null,
    local: (local.data ?? null) as LocalEstagioRow | null,
    feriados,
    datasExistentes: (datas.data ?? []) as DataOfertaPraticaRow[],
  };
}

export function validarParametros(contexto: ContextoGeracao, parametros: ParametrosGeracao): string[] {
  const {oferta, semestre, disciplina, preceptor, local} = contexto;
  const erros: string[] = [];

  if (!oferta.ativo || oferta.situacao !== 'Ativa') {
    erros.push('A oferta está inativa. Reative a oferta antes de gerar datas.');
  }
  if (!semestre) {
    erros.push('O semestre vinculado à oferta não foi encontrado. Corrija o cadastro do semestre.');
  } else if (!semestre.ativo) {
    erros.push(`O semestre ${semestre.nome.trim()} está inativo. Reative o semestre antes de gerar datas.`);
  }
  if (!disciplina) {
    erros.push('A disciplina vinculada à oferta não foi encontrada. Corrija o cadastro da disciplina.');
  } else if (!disciplina.ativo) {
    erros.push(`A disciplina ${disciplina.nome.trim()} está inativa. Reative a disciplina antes de gerar datas.`);
  }
  if (!preceptor) {
    erros.push('O preceptor vinculado à oferta não foi encontrado. Corrija o cadastro do preceptor.');
  } else if (!preceptor.ativo) {
    erros.push(
      `O preceptor ${preceptor.nome_completo.trim()} está inativo. Reative o preceptor antes de gerar datas.`,
    );
  }
  if (!local) {
    erros.push('O local de estágio vinculado à oferta não foi encontrado. Corrija o cadastro do local.');
  } else if (!local.ativo) {
    erros.push(
      `O local de estágio ${local.nome_completo.trim()} está inativo. Reative o local antes de gerar datas.`,
    );
  }
  if (!oferta.dia_semana || indiceDiaSemana(oferta.dia_semana) < 0) {
    erros.push('O dia da semana não está definido corretamente na oferta. Atualize o dia da semana.');
  }
  if (parametros.recorrencia !== 'Semanal' && parametros.recorrencia !== 'Quinzenal') {
    erros.push('A recorrência não está definida. Selecione Semanal ou Quinzenal.');
  }
  if (!parametros.data_inicio || !parametros.data_fim) {
    erros.push('Informe a data inicial e a data final para gerar as atividades.');
  } else {
    if (parametros.data_inicio > parametros.data_fim) {
      erros.push('A data inicial não pode ser posterior à data final.');
    }
    if (
      semestre &&
      (parametros.data_inicio < semestre.data_inicio ||
        parametros.data_inicio > semestre.data_fim ||
        parametros.data_fim < semestre.data_inicio ||
        parametros.data_fim > semestre.data_fim)
    ) {
      erros.push(
        `O intervalo está fora do semestre ${semestre.nome.trim()} (${formatarData(semestre.data_inicio)} a ${formatarData(semestre.data_fim)}).`,
      );
    }
    if (
      parametros.data_inicio < oferta.data_inicio ||
      parametros.data_inicio > oferta.data_fim ||
      parametros.data_fim < oferta.data_inicio ||
      parametros.data_fim > oferta.data_fim
    ) {
      erros.push(
        `O intervalo está fora da vigência da oferta (${formatarData(oferta.data_inicio)} a ${formatarData(oferta.data_fim)}).`,
      );
    }
  }
  return erros;
}

export function montarPrevia(contexto: ContextoGeracao, parametros: ParametrosGeracao): PreviaGeracao {
  const datas = gerarDatasRecorrencia(
    parametros.data_inicio,
    parametros.data_fim,
    contexto.oferta.dia_semana,
    parametros.recorrencia,
  );
  const feriadosPorData = new Map<string, FeriadoRow[]>();
  for (const feriado of contexto.feriados.filter((f) => f.ativo)) {
    const lista = feriadosPorData.get(feriado.data_feriado) ?? [];
    lista.push(feriado);
    feriadosPorData.set(feriado.data_feriado, lista);
  }
  const existentes = new Map(
    contexto.datasExistentes.map((data) => [data.data_atividade, data] as const),
  );

  const itens: ItemPrevia[] = datas.map((data) => {
    const existente = existentes.get(data) ?? null;
    const feriados = feriadosPorData.get(data) ?? [];
    const feriado = feriados[0] ?? null;
    const nomeFeriado = feriados.length
      ? feriados.map((f) => f.nome.trim()).join(' / ')
      : null;
    return {
      data_atividade: data,
      dia_semana: nomeDiaSemana(data),
      situacao_prevista: existente
        ? existente.situacao === 'Fechada'
          ? 'Fechada'
          : 'Disponível'
        : feriado
          ? 'Fechada'
          : 'Disponível',
      feriado_id: feriado?.id ?? null,
      nome_feriado: nomeFeriado,
      tipo_feriado: feriado?.tipo ?? null,
      ja_existente: !!existente,
      situacao_existente: existente ? (existente.situacao as SituacaoData) : null,
      fim_de_semana: ehFimDeSemana(data),
    };
  });

  return {
    itens,
    total: itens.length,
    disponiveis: itens.filter((i) => i.situacao_prevista === 'Disponível').length,
    feriados: itens.filter((i) => !!i.nome_feriado).length,
    fechadas: itens.filter((i) => i.situacao_prevista === 'Fechada').length,
    ja_existentes: itens.filter((i) => i.ja_existente).length,
    novas: itens.filter((i) => !i.ja_existente).length,
  };
}

export async function gerarPrevia(
  ofertaId: string,
  parametros: ParametrosGeracao,
): Promise<{contexto: ContextoGeracao; previa: PreviaGeracao; erros: string[]}> {
  const contexto = await carregarContexto(ofertaId);
  return {
    contexto,
    previa: montarPrevia(contexto, parametros),
    erros: validarParametros(contexto, parametros),
  };
}

export async function listarPorOferta(ofertaId: string): Promise<DataOfertaPraticaRow[]> {
  const {data, error} = await supabase
    .from('datas_oferta_pratica')
    .select('*')
    .eq('oferta_pratica_id', ofertaId)
    .order('data_atividade');
  lancarSeFalhou(error);
  return (data ?? []) as DataOfertaPraticaRow[];
}

async function idsOfertasPor(
  coluna: 'periodo_id' | 'preceptor_id' | 'local_estagio_id',
  valor: string,
): Promise<string[]> {
  const {data, error} = await supabase.from('ofertas_pratica').select('id').eq(coluna, valor);
  lancarSeFalhou(error);
  return (data ?? []).map((row) => (row as {id: string}).id);
}

async function listarPorIdsOfertas(ids: string[]): Promise<DataOfertaPraticaRow[]> {
  if (ids.length === 0) return [];
  const {data, error} = await supabase
    .from('datas_oferta_pratica')
    .select('*')
    .in('oferta_pratica_id', ids)
    .order('data_atividade');
  lancarSeFalhou(error);
  return (data ?? []) as DataOfertaPraticaRow[];
}

export async function listarPorPeriodo(periodoId: string): Promise<DataOfertaPraticaRow[]> {
  return listarPorIdsOfertas(await idsOfertasPor('periodo_id', periodoId));
}

export async function listarPorPreceptor(preceptorId: string): Promise<DataOfertaPraticaRow[]> {
  return listarPorIdsOfertas(await idsOfertasPor('preceptor_id', preceptorId));
}

export async function listarPorLocal(localId: string): Promise<DataOfertaPraticaRow[]> {
  return listarPorIdsOfertas(await idsOfertasPor('local_estagio_id', localId));
}

export async function listarPorSituacao(situacao: string): Promise<DataOfertaPraticaRow[]> {
  const {data, error} = await supabase
    .from('datas_oferta_pratica')
    .select('*')
    .eq('situacao', situacao)
    .order('data_atividade');
  lancarSeFalhou(error);
  return (data ?? []) as DataOfertaPraticaRow[];
}

export async function listarCentral(): Promise<DataCentralRow[]> {
  const [datas, ofertas, disciplinas, preceptores, locais, feriados] = await Promise.all([
    supabase.from('datas_oferta_pratica').select('*').order('data_atividade'),
    supabase.from('ofertas_pratica').select('*'),
    supabase.from('disciplinas').select('*'),
    supabase.from('preceptores').select('*'),
    supabase.from('locais_estagio').select('*'),
    supabase.from('feriados').select('*'),
  ]);
  const falha = [datas, ofertas, disciplinas, preceptores, locais, feriados].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);
  const alocacoes = await listarAlocacoesAtivasResumidas();

  const ofertasPorId = new Map(
    ((ofertas.data ?? []) as OfertaPraticaRow[]).map((oferta) => [oferta.id, oferta] as const),
  );
  const disciplinasPorId = new Map(
    ((disciplinas.data ?? []) as DisciplinaRow[]).map((d) => [d.id, d] as const),
  );
  const preceptoresPorId = new Map(
    ((preceptores.data ?? []) as PreceptorRow[]).map((p) => [p.id, p] as const),
  );
  const locaisPorId = new Map(
    ((locais.data ?? []) as LocalEstagioRow[]).map((l) => [l.id, l] as const),
  );
  const feriadosPorId = new Map(
    ((feriados.data ?? []) as FeriadoRow[]).map((f) => [f.id, f] as const),
  );

  return ((datas.data ?? []) as DataOfertaPraticaRow[])
    .map((data): DataCentralRow | null => {
      const oferta = ofertasPorId.get(data.oferta_pratica_id);
      if (!oferta) return null;
      return {
        id: data.id,
        oferta_pratica_id: data.oferta_pratica_id,
        semestre_id: oferta.semestre_id,
        periodo_id: oferta.periodo_id,
        disciplina_id: oferta.disciplina_id,
        preceptor_id: oferta.preceptor_id,
        local_estagio_id: oferta.local_estagio_id,
        local: locaisPorId.get(oferta.local_estagio_id)?.sigla ?? '—',
        preceptor: preceptoresPorId.get(oferta.preceptor_id)?.nome_completo ?? '—',
        disciplina: disciplinasPorId.get(oferta.disciplina_id)?.nome ?? '—',
        data_atividade: data.data_atividade,
        dia_semana: nomeDiaSemana(data.data_atividade),
        turno: oferta.turno,
        situacao: data.situacao,
        feriado: data.feriado_id ? feriadosPorId.get(data.feriado_id) ?? null : null,
        motivo_fechamento: data.motivo_fechamento,
        observacao: data.observacao,
        fim_de_semana: ehFimDeSemana(data.data_atividade),
        ativo: data.ativo,
        alocacao: alocacoes.get(data.id) ?? null,
      };
    })
    .filter((row): row is DataCentralRow => row !== null);
}

export async function listarQuantitativosPorPreceptor(): Promise<QuantitativoPreceptor[]> {
  const [linhas, preceptores] = await Promise.all([
    listarCentral(),
    supabase.from('preceptores').select('*').order('nome_completo'),
  ]);
  lancarSeFalhou(preceptores.error);

  const quantitativos = new Map<string, QuantitativoPreceptor>();
  for (const preceptor of (preceptores.data ?? []) as PreceptorRow[]) {
    quantitativos.set(preceptor.id, {
      preceptor_id: preceptor.id,
      preceptor: preceptor.nome_completo.trim(),
      total: 0,
      disponiveis: 0,
      fechadas: 0,
    });
  }
  for (const linha of linhas) {
    const atual = quantitativos.get(linha.preceptor_id);
    if (!atual) continue;
    atual.total += 1;
    if (linha.situacao === 'Disponível') atual.disponiveis += 1;
    if (linha.situacao === 'Fechada') atual.fechadas += 1;
  }
  return [...quantitativos.values()].sort((a, b) => a.preceptor.localeCompare(b.preceptor, 'pt-BR'));
}

export async function buscarData(id: string): Promise<DataOfertaPraticaRow | null> {
  const {data, error} = await supabase
    .from('datas_oferta_pratica')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  lancarSeFalhou(error);
  return (data ?? null) as DataOfertaPraticaRow | null;
}

export async function gerarDatas(
  ofertaId: string,
  parametros: ParametrosGeracao,
): Promise<ResultadoGeracao> {
  const contexto = await carregarContexto(ofertaId);
  const erros = validarParametros(contexto, parametros);
  if (erros.length) throw new Error(erros.join(' '));
  const previa = montarPrevia(contexto, parametros);
  const novos = previa.itens
    .filter((item) => !item.ja_existente)
    .map((item) => ({
      oferta_pratica_id: ofertaId,
      data_atividade: item.data_atividade,
      situacao: item.situacao_prevista,
      feriado_id: item.feriado_id,
      motivo_fechamento: item.situacao_prevista === 'Fechada' ? item.nome_feriado : null,
      observacao: null,
      ativo: true,
    }));

  if (novos.length) {
    const {error} = await supabase.from('datas_oferta_pratica').upsert(novos, {
      onConflict: 'oferta_pratica_id,data_atividade',
      ignoreDuplicates: true,
    });
    lancarSeFalhou(error);
  }

  const depois = await listarPorOferta(ofertaId);
  const criadas = Math.max(0, depois.length - contexto.datasExistentes.length);
  return {...previa, criadas, ignoradas: previa.total - criadas};
}

export async function fecharData(id: string, motivo: string): Promise<void> {
  const texto = motivo.trim();
  if (!texto) throw new Error('Informe o motivo do fechamento antes de fechar a data.');
  const data = await buscarData(id);
  if (!data) throw new Error('A data selecionada não foi encontrada. Recarregue a Central e tente novamente.');
  await inativarAlocacoesAtivasDaData(id);
  const {error} = await supabase
    .from('datas_oferta_pratica')
    .update({situacao: 'Fechada', motivo_fechamento: texto})
    .eq('id', id);
  lancarSeFalhou(error);
}

export async function reabrirData(id: string, observacao = ''): Promise<void> {
  const data = await buscarData(id);
  if (!data) throw new Error('A data selecionada não foi encontrada. Recarregue a Central e tente novamente.');
  const nota = observacao.trim();
  const partes = [data.observacao, nota].filter((parte): parte is string => !!parte?.trim());
  const {error} = await supabase
    .from('datas_oferta_pratica')
    .update({situacao: 'Disponível', observacao: partes.length ? partes.join(' | ') : null})
    .eq('id', id);
  lancarSeFalhou(error);
}

export async function atualizarObservacao(id: string, observacao: string): Promise<void> {
  const texto = observacao.trim();
  const {error} = await supabase
    .from('datas_oferta_pratica')
    .update({observacao: texto || null})
    .eq('id', id);
  lancarSeFalhou(error);
}
