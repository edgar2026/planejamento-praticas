import {supabase} from '../lib/supabase';
import type {
  DisciplinaRow,
  GrupoRow,
  LocalEstagioRow,
  PeriodoRow,
  PreceptorRow,
  SemestreRow,
  TurmaRow,
} from '../types/db';

export type Cadastros = {
  semestres: SemestreRow[];
  periodos: PeriodoRow[];
  turmas: TurmaRow[];
  grupos: GrupoRow[];
  disciplinas: DisciplinaRow[];
  preceptores: PreceptorRow[];
  locais: LocalEstagioRow[];
};

export async function fetchCadastros(): Promise<Cadastros> {
  const [semestres, periodos, turmas, grupos, disciplinas, preceptores, locais] = await Promise.all([
    supabase.from('semestres').select('*').order('nome'),
    supabase.from('periodos').select('*').order('nome'),
    supabase.from('turmas').select('*').order('nome'),
    supabase.from('grupos').select('*').order('nome'),
    supabase.from('disciplinas').select('*').order('nome'),
    supabase.from('preceptores').select('*').order('nome_completo'),
    supabase.from('locais_estagio').select('*').order('sigla'),
  ]);

  const falha = [semestres, periodos, turmas, grupos, disciplinas, preceptores, locais].find(
    (r) => r.error,
  );
  if (falha?.error) throw new Error(falha.error.message);

  const ativos = <T extends {ativo: boolean}>(rows: T[] | null): T[] =>
    (rows ?? []).filter((r) => r.ativo);

  return {
    semestres: ativos(semestres.data),
    periodos: ativos(periodos.data),
    turmas: ativos(turmas.data),
    grupos: ativos(grupos.data),
    disciplinas: ativos(disciplinas.data),
    preceptores: ativos(preceptores.data),
    locais: ativos(locais.data),
  };
}

export type TabelaCadastro =
  | 'semestres'
  | 'periodos'
  | 'turmas'
  | 'grupos'
  | 'alunos'
  | 'disciplinas'
  | 'preceptores'
  | 'locais_estagio'
  | 'feriados';

export function erroMensagem(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = String((e as {message: string}).message);
    if (m.includes('row-level security')) {
      return 'O Supabase negou a gravação por segurança (RLS). Verifique as políticas de acesso.';
    }
    if (m.includes('violates check constraint')) {
      return 'Valor inválido para este campo.';
    }
    if (m.includes('duplicate key') || m.includes('unique constraint')) {
      return 'Já existe um registro com esses dados.';
    }
    if (m.includes('foreign key')) {
      return 'Registro em uso por outro cadastro e não pode ser removido ou alterado.';
    }
    return m;
  }
  return 'Falha na operação';
}

export async function listarTabela(
  tabela: TabelaCadastro,
): Promise<Record<string, unknown>[]> {
  let query = supabase.from(tabela).select('*');
  query =
    tabela === 'periodos'
      ? query.order('nome')
      : query.order('created_at', {ascending: false});
  const {data, error} = await query;
  if (error) throw new Error(erroMensagem(error));
  return (data ?? []) as Record<string, unknown>[];
}

export async function criarRegistro(
  tabela: TabelaCadastro,
  payload: Record<string, unknown>,
): Promise<void> {
  const {error} = await supabase.from(tabela).insert(payload);
  if (error) throw new Error(erroMensagem(error));
}

export async function atualizarRegistro(
  tabela: TabelaCadastro,
  id: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const {error} = await supabase.from(tabela).update(payload).eq('id', id);
  if (error) throw new Error(erroMensagem(error));
}

export async function alternarAtivo(
  tabela: TabelaCadastro,
  id: string,
  ativo: boolean,
  extras: Record<string, unknown> = {},
): Promise<void> {
  const {error} = await supabase.from(tabela).update({ativo, ...extras}).eq('id', id);
  if (error) throw new Error(erroMensagem(error));
}

export async function buscarReferencias(): Promise<{
  periodos: PeriodoRow[];
  turmas: TurmaRow[];
  grupos: GrupoRow[];
}> {
  const [p, t, g] = await Promise.all([
    supabase.from('periodos').select('*').order('nome'),
    supabase.from('turmas').select('*').order('nome'),
    supabase.from('grupos').select('*').order('nome'),
  ]);
  const falha = [p, t, g].find((r) => r.error);
  if (falha?.error) throw new Error(erroMensagem(falha.error));
  return {
    periodos: (p.data ?? []) as PeriodoRow[],
    turmas: (t.data ?? []) as TurmaRow[],
    grupos: (g.data ?? []) as GrupoRow[],
  };
}
