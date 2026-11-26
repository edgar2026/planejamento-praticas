import {supabase} from '../lib/supabase';
import {erroMensagem} from './cadastros';
import type {
  SemestreRow,
  PeriodoRow,
  TurmaRow,
  GrupoRow,
  AlunoRow,
  DisciplinaRow,
  PreceptorRow,
  LocalEstagioRow,
  OfertaPraticaRow,
  DataOfertaPraticaRow,
  AlocacaoGrupoPraticaRow,
  AlunoVolantePraticaRow,
} from '../types/db';

export type FiltrosLotacao = {
  semestre_id: string;
  periodo_id: string;
  turma_id: string;
  grupo_id: string;
  disciplina_id: string;
  local_id: string;
  preceptor_id: string;
  mes: string;
  situacao: string; // '' | 'Distribuída' | 'Disponível' | 'Fechada' | 'Todas'
  incluir_inativos: boolean;
};

export type EstudanteLotacao = {
  id: string;
  matricula: string;
  nome_completo: string;
  telefone: string | null;
  email: string | null;
  grupo_id: string;
  grupo_nome: string;
  ativo: boolean;
  situacao: 'Ativo' | 'Inativo';
};

export type AlunoVolanteAtividade = {
  id: string;
  nome_completo: string;
  matricula: string;
  telefone: string;
  email: string;
  aluno_id: string | null;
  grupo_oficial_nome: string | null;
  grupo_atividade_nome: string;
  situacao: string;
  observacao: string | null;
};

export type AtividadeLotacao = {
  id: string;
  alocacao_id: string | null;
  data_id: string;
  oferta_id: string;
  semestre_id: string;
  periodo_id: string;
  turma_id: string;
  grupo_id: string;
  grupo_nome: string;
  disciplina_id: string;
  disciplina_nome: string;
  local_id: string;
  local_sigla: string;
  local_nome: string;
  local_endereco: string;
  preceptor_id: string;
  preceptor_nome: string;
  preceptor_telefone: string | null;
  dia_semana: string;
  turno: string;
  horario_inicio: string;
  horario_fim: string;
  data_atividade: string; // YYYY-MM-DD
  situacao: 'Distribuída' | 'Disponível' | 'Fechada';
  motivo_fechamento: string | null;
  observacao: string | null;
  fim_de_semana: boolean;
  tipo_distribuicao: string;
  tem_choque: boolean;
  choque_detalhe?: string;
  volantes: AlunoVolanteAtividade[];
};

export type ResumoGrupoLotacao = {
  quantidade_estudantes: number;
  disciplinas_previstas: number;
  dias_exigidos: number;
  dias_distribuidos: number;
  dias_restantes: number;
  datas_fechadas_relacionadas: number;
  choques_existentes: number;
  alunos_adicionados: number;
};

export type EstruturaRelatorioLotacao = {
  semestre_nome: string;
  periodo_nome: string;
  turma_nome: string;
  grupo_nome: string;
  estudantes: EstudanteLotacao[];
  atividades: AtividadeLotacao[];
  resumo: ResumoGrupoLotacao;
  data_geracao: string;
};

export type ResultadoLotacao = {
  estudantes: EstudanteLotacao[];
  atividades: AtividadeLotacao[];
  resumo: ResumoGrupoLotacao;
  relatorio_preparado: EstruturaRelatorioLotacao;
};

function lancarSeFalhou(error: {message: string} | null): void {
  if (error) throw new Error(erroMensagem(error));
}

export function formatarDataBr(dataIso: string): string {
  const [ano, mes, dia] = dataIso.split('-');
  if (!ano || !mes || !dia) return dataIso;
  return `${dia}/${mes}/${ano}`;
}

export function formatarHorario(horario: string | null | undefined): string {
  if (!horario) return '—';
  return horario.slice(0, 5);
}

export function formatarTelefone(valor: string | null | undefined): string {
  if (!valor) return '—';
  const limpo = valor.replace(/\D/g, '');
  if (limpo.length === 11) {
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 7)}-${limpo.slice(7)}`;
  }
  if (limpo.length === 10) {
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, 6)}-${limpo.slice(6)}`;
  }
  return valor;
}

export async function consultarLotacao(filtros: FiltrosLotacao): Promise<ResultadoLotacao> {
  const [
    semestresRes,
    periodosRes,
    turmasRes,
    gruposRes,
    alunosRes,
    disciplinasRes,
    preceptoresRes,
    locaisRes,
    ofertasRes,
    datasRes,
    alocacoesRes,
    volantesRes,
  ] = await Promise.all([
    supabase.from('semestres').select('*'),
    supabase.from('periodos').select('*').order('nome'),
    supabase.from('turmas').select('*'),
    supabase.from('grupos').select('*'),
    supabase.from('alunos').select('*').order('nome_completo'),
    supabase.from('disciplinas').select('*'),
    supabase.from('preceptores').select('*'),
    supabase.from('locais_estagio').select('*'),
    supabase.from('ofertas_pratica').select('*'),
    supabase.from('datas_oferta_pratica').select('*').eq('ativo', true),
    supabase.from('alocacoes_grupos_pratica').select('*').eq('ativo', true),
    supabase.from('alunos_volantes_pratica').select('*'),
  ]);

  const falha = [
    semestresRes,
    periodosRes,
    turmasRes,
    gruposRes,
    alunosRes,
    disciplinasRes,
    preceptoresRes,
    locaisRes,
    ofertasRes,
    datasRes,
    alocacoesRes,
    volantesRes,
  ].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);

  const semestres = (semestresRes.data ?? []) as SemestreRow[];
  const periodos = (periodosRes.data ?? []) as PeriodoRow[];
  const turmas = (turmasRes.data ?? []) as TurmaRow[];
  const grupos = (gruposRes.data ?? []) as GrupoRow[];
  const alunos = (alunosRes.data ?? []) as AlunoRow[];
  const disciplinas = (disciplinasRes.data ?? []) as DisciplinaRow[];
  const preceptores = (preceptoresRes.data ?? []) as PreceptorRow[];
  const locais = (locaisRes.data ?? []) as LocalEstagioRow[];
  const ofertas = (ofertasRes.data ?? []) as OfertaPraticaRow[];
  const datas = (datasRes.data ?? []) as DataOfertaPraticaRow[];
  const alocacoes = (alocacoesRes.data ?? []) as AlocacaoGrupoPraticaRow[];
  const volantes = (volantesRes.data ?? []) as AlunoVolantePraticaRow[];

  const semestresPorId = new Map(semestres.map((s) => [s.id, s] as const));
  const periodosPorId = new Map(periodos.map((p) => [p.id, p] as const));
  const turmasPorId = new Map(turmas.map((t) => [t.id, t] as const));
  const gruposPorId = new Map(grupos.map((g) => [g.id, g] as const));
  const alunosPorId = new Map(alunos.map((a) => [a.id, a] as const));
  const disciplinasPorId = new Map(disciplinas.map((d) => [d.id, d] as const));
  const preceptoresPorId = new Map(preceptores.map((p) => [p.id, p] as const));
  const locaisPorId = new Map(locais.map((l) => [l.id, l] as const));
  const ofertasPorId = new Map(ofertas.map((o) => [o.id, o] as const));
  const datasPorId = new Map(datas.map((d) => [d.id, d] as const));

  // Volantes ativos agrupados por data_oferta_pratica_id
  const volantesPorData = new Map<string, AlunoVolanteAtividade[]>();
  for (const v of volantes) {
    if (!v.ativo || v.situacao !== 'Ativo') continue;
    const lista = volantesPorData.get(v.data_oferta_pratica_id) ?? [];
    let grupoOficialNome: string | null = null;
    if (v.aluno_id) {
      const alunoReg = alunosPorId.get(v.aluno_id);
      if (alunoReg?.grupo_id) {
        grupoOficialNome = gruposPorId.get(alunoReg.grupo_id)?.nome.trim() ?? null;
      }
    }
    const aloc = alocacoes.find((a) => a.id === v.alocacao_grupo_pratica_id);
    const grupoAtividade = aloc ? gruposPorId.get(aloc.grupo_id)?.nome.trim() ?? '—' : '—';

    lista.push({
      id: v.id,
      nome_completo: v.nome_completo.trim(),
      matricula: v.matricula.trim(),
      telefone: formatarTelefone(v.telefone),
      email: v.email.trim().toLowerCase(),
      aluno_id: v.aluno_id,
      grupo_oficial_nome: grupoOficialNome,
      grupo_atividade_nome: grupoAtividade,
      situacao: v.situacao,
      observacao: v.observacao,
    });
    volantesPorData.set(v.data_oferta_pratica_id, lista);
  }

  // Grupo selecionado
  const grupoSelecionado = gruposPorId.get(filtros.grupo_id);
  const turmaSelecionada = grupoSelecionado ? turmasPorId.get(grupoSelecionado.turma_id) : undefined;
  const periodoSelecionado = turmaSelecionada ? periodosPorId.get(turmaSelecionada.periodo_id) : undefined;
  const semestreSelecionado = semestresPorId.get(filtros.semestre_id);

  // 1. ESTUDANTES DO GRUPO
  const estudantesDoGrupo: EstudanteLotacao[] = [];
  if (filtros.grupo_id) {
    const alunosDoGrupo = alunos.filter((a) => a.grupo_id === filtros.grupo_id);
    for (const a of alunosDoGrupo) {
      if (!filtros.incluir_inativos && !a.ativo) continue;
      estudantesDoGrupo.push({
        id: a.id,
        matricula: a.matricula.trim(),
        nome_completo: a.nome_completo.trim(),
        telefone: formatarTelefone(a.telefone),
        email: a.email ? a.email.trim().toLowerCase() : null,
        grupo_id: a.grupo_id,
        grupo_nome: grupoSelecionado?.nome.trim() ?? '—',
        ativo: a.ativo,
        situacao: a.ativo ? 'Ativo' : 'Inativo',
      });
    }
  }

  // 2. ATIVIDADES DO GRUPO
  // Busca alocações ativas do grupo selecionado
  const alocacoesDoGrupo = filtros.grupo_id
    ? alocacoes.filter((aloc) => aloc.grupo_id === filtros.grupo_id)
    : [];

  const atividadesMapeadas: AtividadeLotacao[] = [];

  for (const aloc of alocacoesDoGrupo) {
    const d = datasPorId.get(aloc.data_oferta_pratica_id);
    if (!d || !d.ativo) continue;

    const o = ofertasPorId.get(d.oferta_pratica_id);
    if (!o) continue;

    // Filtros combinados
    if (filtros.semestre_id && o.semestre_id !== filtros.semestre_id) continue;
    if (filtros.periodo_id && o.periodo_id !== filtros.periodo_id) continue;
    if (filtros.disciplina_id && o.disciplina_id !== filtros.disciplina_id) continue;
    if (filtros.local_id && o.local_estagio_id !== filtros.local_id) continue;
    if (filtros.preceptor_id && o.preceptor_id !== filtros.preceptor_id) continue;
    if (filtros.mes && !d.data_atividade.startsWith(filtros.mes)) continue;

    // Filtro de situação
    if (filtros.situacao && filtros.situacao !== 'Todas') {
      if (d.situacao !== filtros.situacao) continue;
    } else if (!filtros.situacao) {
      // Padrão: na Lotação do grupo, exibe atividades com situação Distribuída
      if (d.situacao !== 'Distribuída') continue;
    }

    const disc = disciplinasPorId.get(o.disciplina_id);
    const loc = locaisPorId.get(o.local_estagio_id);
    const prec = preceptoresPorId.get(o.preceptor_id);
    const volantesAtividade = volantesPorData.get(d.id) ?? [];

    const dataObj = new Date(`${d.data_atividade}T00:00:00Z`);
    const diaSemanaIndex = dataObj.getUTCDay();
    const fimDeSemana = diaSemanaIndex === 0 || diaSemanaIndex === 6;

    atividadesMapeadas.push({
      id: aloc.id,
      alocacao_id: aloc.id,
      data_id: d.id,
      oferta_id: o.id,
      semestre_id: o.semestre_id,
      periodo_id: o.periodo_id,
      turma_id: grupoSelecionado?.turma_id ?? '',
      grupo_id: aloc.grupo_id,
      grupo_nome: grupoSelecionado?.nome.trim() ?? '—',
      disciplina_id: o.disciplina_id,
      disciplina_nome: disc?.nome.trim() ?? '—',
      local_id: o.local_estagio_id,
      local_sigla: loc?.sigla.trim() ?? '—',
      local_nome: loc?.nome_completo.trim() ?? '—',
      local_endereco: loc?.endereco_completo.trim() ?? '—',
      preceptor_id: o.preceptor_id,
      preceptor_nome: prec?.nome_completo.trim() ?? '—',
      preceptor_telefone: prec?.telefone ? formatarTelefone(prec.telefone) : null,
      dia_semana: o.dia_semana,
      turno: o.turno,
      horario_inicio: formatarHorario(o.horario_inicio),
      horario_fim: formatarHorario(o.horario_fim),
      data_atividade: d.data_atividade,
      situacao: d.situacao as 'Distribuída' | 'Disponível' | 'Fechada',
      motivo_fechamento: d.motivo_fechamento,
      observacao: d.observacao,
      fim_de_semana: fimDeSemana,
      tipo_distribuicao: aloc.tipo_distribuicao,
      tem_choque: false,
      volantes: volantesAtividade,
    });
  }

  // Identificação oficial de choques: Data + Grupo + Turno
  // Agrupa todas as alocações ativas do grupo para ver se há choque
  const combinacoesDataTurno = new Map<string, string[]>();
  for (const ativ of atividadesMapeadas) {
    const chave = `${ativ.data_atividade}__${ativ.turno}`;
    const lista = combinacoesDataTurno.get(chave) ?? [];
    lista.push(ativ.id);
    combinacoesDataTurno.set(chave, lista);
  }

  let totalChoques = 0;
  for (const ativ of atividadesMapeadas) {
    const chave = `${ativ.data_atividade}__${ativ.turno}`;
    const lista = combinacoesDataTurno.get(chave) ?? [];
    if (lista.length > 1) {
      ativ.tem_choque = true;
      ativ.choque_detalhe = `Choque: o grupo ${ativ.grupo_nome} possui ${lista.length} atividades no mesmo dia e turno (${ativ.dia_semana}, ${ativ.turno}).`;
    }
  }
  for (const [, lista] of combinacoesDataTurno.entries()) {
    if (lista.length > 1) totalChoques += 1;
  }

  // Ordenação inicial das atividades: 1. data, 2. turno, 3. disciplina
  atividadesMapeadas.sort((a, b) => {
    const compData = a.data_atividade.localeCompare(b.data_atividade);
    if (compData !== 0) return compData;
    const compTurno = a.turno.localeCompare(b.turno);
    if (compTurno !== 0) return compTurno;
    return a.disciplina_nome.localeCompare(b.disciplina_nome);
  });

  // 3. RESUMO DO GRUPO
  // Disciplinas do período
  const periodoIdConsulta = filtros.periodo_id || turmaSelecionada?.periodo_id || '';
  const disciplinasDoPeriodo = disciplinas.filter(
    (d) => d.ativo && (!periodoIdConsulta || d.periodo_id === periodoIdConsulta),
  );

  // Dias exigidos da disciplina (se filtrada) ou soma das disciplinas do período
  let diasExigidosTotal = 0;
  if (filtros.disciplina_id) {
    diasExigidosTotal = disciplinasPorId.get(filtros.disciplina_id)?.quantidade_dias_atividade ?? 0;
  } else {
    diasExigidosTotal = disciplinasDoPeriodo.reduce(
      (acc, d) => acc + (d.quantidade_dias_atividade ?? 0),
      0,
    );
  }

  const diasDistribuidos = atividadesMapeadas.filter((a) => a.situacao === 'Distribuída').length;
  const diasRestantes = Math.max(0, diasExigidosTotal - diasDistribuidos);

  // Datas fechadas relacionadas ao grupo
  const datasFechadas = datas.filter((d) => {
    if (d.situacao !== 'Fechada') return false;
    const o = ofertasPorId.get(d.oferta_pratica_id);
    if (!o) return false;
    if (filtros.semestre_id && o.semestre_id !== filtros.semestre_id) return false;
    if (periodoIdConsulta && o.periodo_id !== periodoIdConsulta) return false;
    if (filtros.disciplina_id && o.disciplina_id !== filtros.disciplina_id) return false;
    return true;
  }).length;

  // Alunos volantes adicionados nas atividades distribuídas do grupo
  const totalAlunosAdicionados = atividadesMapeadas.reduce(
    (acc, a) => acc + (a.volantes?.length ?? 0),
    0,
  );

  const resumo: ResumoGrupoLotacao = {
    quantidade_estudantes: estudantesDoGrupo.length,
    disciplinas_previstas: filtros.disciplina_id ? 1 : disciplinasDoPeriodo.length,
    dias_exigidos: diasExigidosTotal,
    dias_distribuidos: diasDistribuidos,
    dias_restantes: diasRestantes,
    datas_fechadas_relacionadas: datasFechadas,
    choques_existentes: totalChoques,
    alunos_adicionados: totalAlunosAdicionados,
  };

  const relatorio_preparado: EstruturaRelatorioLotacao = {
    semestre_nome: semestreSelecionado?.nome ?? '—',
    periodo_nome: periodoSelecionado?.nome.trim() ?? '—',
    turma_nome: turmaSelecionada?.nome.trim() ?? '—',
    grupo_nome: grupoSelecionado?.nome.trim() ?? '—',
    estudantes: estudantesDoGrupo,
    atividades: atividadesMapeadas,
    resumo,
    data_geracao: new Date().toLocaleDateString('pt-BR'),
  };

  return {
    estudantes: estudantesDoGrupo,
    atividades: atividadesMapeadas,
    resumo,
    relatorio_preparado,
  };
}
