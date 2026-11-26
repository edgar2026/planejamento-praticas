import {supabase} from '../lib/supabase';
import {erroMensagem} from './cadastros';
import * as DatasService from './datasOferta';
import type {
  AlunoRow,
  AlunoVolantePraticaRow,
  OfertaPraticaRow,
} from '../types/db';

export type DadosVolante = {
  nome_completo: string;
  matricula: string;
  telefone: string;
  email: string;
  observacao: string | null;
};

export type OpcaoAlocacaoVolante = {
  id: string;
  grupo_id: string;
  grupo: string;
  turma: string;
  tipo_distribuicao: 'Automática' | 'Manual' | 'Redistribuída';
};

export type ContextoVolante = {
  dataId: string;
  data: string;
  disciplina: string;
  grupo: string;
  turma: string;
  preceptor: string;
  local: string;
  turno: string;
  alocacoes: OpcaoAlocacaoVolante[];
};

export type ResumoParticipacao = {
  regulares: number;
  adicionados: number;
  total: number;
};

export class AlunoVolanteDuplicadoError extends Error {
  constructor() {
    super('Este estudante já foi adicionado a esta atividade.');
    this.name = 'AlunoVolanteDuplicadoError';
  }
}

const MATRICULA_RE = /^\d{8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function lancarSeFalhou(error: {message: string} | null): void {
  if (error) throw new Error(erroMensagem(error));
}

function formatarData(data: string): string {
  return new Date(`${data}T00:00:00Z`).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
}

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function formatarTelefone(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

function normalizar(dados: DadosVolante): DadosVolante {
  return {
    nome_completo: dados.nome_completo.trim(),
    matricula: dados.matricula.trim(),
    telefone: dados.telefone.trim(),
    email: dados.email.trim().toLowerCase(),
    observacao: dados.observacao?.trim() || null,
  };
}

function validar(dados: DadosVolante): string[] {
  const erros: string[] = [];
  if (!dados.nome_completo) erros.push('Informe: nome completo.');
  if (!MATRICULA_RE.test(dados.matricula)) erros.push('Informe a matrícula com 8 dígitos, conforme o cadastro atual.');
  const ddd = somenteDigitos(dados.telefone).slice(0, 2);
  const digitos = somenteDigitos(dados.telefone);
  if (digitos.length !== 10 && digitos.length !== 11) {
    erros.push('Informe o contato com DDD, com 10 ou 11 dígitos.');
  } else if (Number(ddd) < 11 || Number(ddd) > 99) {
    erros.push('Informe um DDD válido.');
  }
  if (!dados.email) erros.push('Informe: e-mail.');
  else if (!EMAIL_RE.test(dados.email)) erros.push('E-mail em formato inválido.');
  return erros;
}

export async function buscarAlunoPorMatricula(matricula: string): Promise<AlunoRow | null> {
  const limpa = matricula.trim();
  if (!MATRICULA_RE.test(limpa)) return null;
  const {data, error} = await supabase
    .from('alunos')
    .select('*')
    .eq('matricula', limpa)
    .maybeSingle();
  lancarSeFalhou(error);
  return (data ?? null) as AlunoRow | null;
}

export async function listarOpcoesAlocacao(dataId: string): Promise<OpcaoAlocacaoVolante[]> {
  const [alocacoesRes, gruposRes, turmasRes] = await Promise.all([
    supabase
      .from('alocacoes_grupos_pratica')
      .select('*')
      .eq('data_oferta_pratica_id', dataId)
      .eq('ativo', true)
      .order('created_at'),
    supabase.from('grupos').select('*'),
    supabase.from('turmas').select('*'),
  ]);
  const falha = [alocacoesRes, gruposRes, turmasRes].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);
  const gruposPorId = new Map(
    (((gruposRes.data ?? []) as {id: string; nome: string; turma_id: string}[])).map((g) => [g.id, g] as const),
  );
  const turmasPorId = new Map(
    (((turmasRes.data ?? []) as {id: string; nome: string}[])).map((t) => [t.id, t] as const),
  );
  return ((alocacoesRes.data ?? []) as {
    id: string;
    grupo_id: string;
    tipo_distribuicao: 'Automática' | 'Manual' | 'Redistribuída';
  }[]).map((alocacao) => {
    const grupo = gruposPorId.get(alocacao.grupo_id);
    return {
      id: alocacao.id,
      grupo_id: alocacao.grupo_id,
      grupo: grupo?.nome.trim() ?? '—',
      turma: grupo ? turmasPorId.get(grupo.turma_id)?.nome.trim() ?? '—' : '—',
      tipo_distribuicao: alocacao.tipo_distribuicao,
    };
  });
}

export async function carregarContexto(dataId: string): Promise<ContextoVolante> {
  const [linhas, ofertaRes, alocacoes] = await Promise.all([
    DatasService.listarCentral(),
    supabase.from('ofertas_pratica').select('*'),
    listarOpcoesAlocacao(dataId),
  ]);
  lancarSeFalhou(ofertaRes.error);
  const linha = linhas.find((item) => item.id === dataId);
  if (!linha) throw new Error('Atividade não encontrada.');
  const oferta = ((ofertaRes.data ?? []) as OfertaPraticaRow[]).find((item) => item.id === linha.oferta_pratica_id);
  if (!oferta || !oferta.ativo || oferta.situacao !== 'Ativa' || !linha.ativo || linha.situacao !== 'Distribuída' || alocacoes.length === 0) {
    throw new Error('Selecione uma atividade distribuída, ativa e com grupo alocado.');
  }
  const alocacao = alocacoes.find((item) => item.id === linha.alocacao?.id) ?? alocacoes[0];
  return {
    dataId,
    data: formatarData(linha.data_atividade),
    disciplina: linha.disciplina.trim(),
    grupo: alocacao.grupo,
    turma: alocacao.turma,
    preceptor: linha.preceptor.trim(),
    local: linha.local.trim(),
    turno: linha.turno,
    alocacoes,
  };
}

export async function verificarDuplicidade(
  dataId: string,
  matricula: string,
  ignorarId?: string,
): Promise<boolean> {
  const {data, error} = await supabase
    .from('alunos_volantes_pratica')
    .select('id')
    .eq('data_oferta_pratica_id', dataId)
    .eq('matricula', matricula.trim())
    .eq('ativo', true)
    .eq('situacao', 'Ativo')
    .maybeSingle();
  lancarSeFalhou(error);
  return !!data && data.id !== ignorarId;
}

export async function listarVolantesPorData(
  dataId: string,
  incluirCancelados = false,
): Promise<AlunoVolantePraticaRow[]> {
  let consulta = supabase
    .from('alunos_volantes_pratica')
    .select('*')
    .eq('data_oferta_pratica_id', dataId);
  if (!incluirCancelados) {
    consulta = consulta.eq('ativo', true).eq('situacao', 'Ativo');
  }
  const {data, error} = await consulta.order('created_at', {ascending: true});
  lancarSeFalhou(error);
  return (data ?? []) as AlunoVolantePraticaRow[];
}

export async function contarVolantesPorData(dataId: string): Promise<number> {
  return (await listarVolantesPorData(dataId)).length;
}

export async function listarContadoresVolantes(): Promise<Record<string, number>> {
  const {data, error} = await supabase
    .from('alunos_volantes_pratica')
    .select('data_oferta_pratica_id')
    .eq('ativo', true)
    .eq('situacao', 'Ativo');
  lancarSeFalhou(error);
  const contadores: Record<string, number> = {};
  for (const item of (data ?? []) as {data_oferta_pratica_id: string}[]) {
    contadores[item.data_oferta_pratica_id] = (contadores[item.data_oferta_pratica_id] ?? 0) + 1;
  }
  return contadores;
}

export async function contarAlunosRegulares(grupoId: string): Promise<number> {
  const {count, error} = await supabase
    .from('alunos')
    .select('id', {count: 'exact', head: true})
    .eq('grupo_id', grupoId)
    .eq('ativo', true);
  lancarSeFalhou(error);
  return count ?? 0;
}

export async function calcularTotalPrevisto(
  dataId: string,
  grupoId: string,
): Promise<ResumoParticipacao> {
  const [regulares, adicionados] = await Promise.all([
    contarAlunosRegulares(grupoId),
    contarVolantesPorData(dataId),
  ]);
  return {regulares, adicionados, total: regulares + adicionados};
}

export async function criarVolante(
  dataId: string,
  alocacaoId: string,
  alunoId: string | null,
  dadosBrutos: DadosVolante,
): Promise<AlunoVolantePraticaRow> {
  const contexto = await carregarContexto(dataId);
  if (!contexto.alocacoes.some((item) => item.id === alocacaoId)) {
    throw new Error('Selecione um grupo alocado nesta atividade.');
  }
  const dados = normalizar(dadosBrutos);
  const erros = validar(dados);
  if (erros.length) throw new Error(erros.join(' '));
  if (await verificarDuplicidade(dataId, dados.matricula)) {
    throw new AlunoVolanteDuplicadoError();
  }
  const {data, error} = await supabase
    .from('alunos_volantes_pratica')
    .insert({
      data_oferta_pratica_id: dataId,
      alocacao_grupo_pratica_id: alocacaoId,
      aluno_id: alunoId,
      ...dados,
    })
    .select('*')
    .single();
  if (error) {
    if (error.message.includes('duplicate key') || error.message.includes('unique constraint')) {
      throw new AlunoVolanteDuplicadoError();
    }
    throw new Error(erroMensagem(error));
  }
  return data as AlunoVolantePraticaRow;
}

export async function editarVolante(
  id: string,
  dadosBrutos: DadosVolante,
): Promise<AlunoVolantePraticaRow> {
  const {data: atual, error: erroAtual} = await supabase
    .from('alunos_volantes_pratica')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  lancarSeFalhou(erroAtual);
  if (!atual) throw new Error('Participação não encontrada.');
  const registro = atual as AlunoVolantePraticaRow;
  const dados = normalizar(dadosBrutos);
  const erros = validar(dados);
  if (erros.length) throw new Error(erros.join(' '));
  if (await verificarDuplicidade(registro.data_oferta_pratica_id, dados.matricula, id)) {
    throw new AlunoVolanteDuplicadoError();
  }
  const {data, error} = await supabase
    .from('alunos_volantes_pratica')
    .update(dados)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    if (error.message.includes('duplicate key') || error.message.includes('unique constraint')) {
      throw new AlunoVolanteDuplicadoError();
    }
    throw new Error(erroMensagem(error));
  }
  return data as AlunoVolantePraticaRow;
}

export async function cancelarVolante(id: string): Promise<void> {
  const {error} = await supabase
    .from('alunos_volantes_pratica')
    .update({situacao: 'Cancelado', ativo: false})
    .eq('id', id);
  lancarSeFalhou(error);
}

export async function reativarVolante(id: string): Promise<void> {
  const {data, error: erroAtual} = await supabase
    .from('alunos_volantes_pratica')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  lancarSeFalhou(erroAtual);
  if (!data) throw new Error('Participação não encontrada.');
  const registro = data as AlunoVolantePraticaRow;
  await carregarContexto(registro.data_oferta_pratica_id);
  if (await verificarDuplicidade(registro.data_oferta_pratica_id, registro.matricula, id)) {
    throw new AlunoVolanteDuplicadoError();
  }
  const {error} = await supabase
    .from('alunos_volantes_pratica')
    .update({situacao: 'Ativo', ativo: true})
    .eq('id', id);
  lancarSeFalhou(error);
}

export async function buscarVolantePorId(id: string): Promise<AlunoVolantePraticaRow | null> {
  const {data, error} = await supabase
    .from('alunos_volantes_pratica')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  lancarSeFalhou(error);
  return (data ?? null) as AlunoVolantePraticaRow | null;
}
