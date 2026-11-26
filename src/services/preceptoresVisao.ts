import {supabase} from '../lib/supabase';
import {erroMensagem} from './cadastros';
import type {
  PreceptorRow,
  OfertaPraticaRow,
  DataOfertaPraticaRow,
  AlocacaoGrupoPraticaRow,
  DisciplinaRow,
  LocalEstagioRow,
  GrupoRow,
  TurmaRow,
} from '../types/db';

export type FiltrosPreceptores = {
  semestre_id: string;
  mes: string; // formato YYYY-MM
  periodo_id: string;
  disciplina_id: string;
  preceptor_id: string;
  local_id: string;
  turno: string;
  situacao: string; // '' | 'Disponível' | 'Distribuída' | 'Fechada'
  incluir_inativos: boolean;
};

export type PreceptorGrupoAlocado = {
  id: string;
  grupo_id: string;
  nome: string;
  turma: string;
  tipo_distribuicao: string;
};

export type DataPreceptorAgrupada = {
  chave: string;
  data_atividade: string; // YYYY-MM-DD
  dia_semana: string;
  turno: string;
  local_id: string;
  local_sigla: string;
  local_nome: string;
  disciplina_id: string;
  disciplina_nome: string;
  periodo_id: string;
  semestre_id: string;
  situacao: 'Disponível' | 'Distribuída' | 'Fechada';
  horario_inicio: string | null;
  horario_fim: string | null;
  motivo_fechamento: string | null;
  observacao: string | null;
  fim_de_semana: boolean;
  grupos: PreceptorGrupoAlocado[];
  quantidade_grupos: number;
  quantidade_volantes: number;
  datas_oferta_ids: string[];
};

export type LinhaPreceptorVisao = {
  preceptor_id: string;
  nome_completo: string;
  telefone: string | null;
  situacao: string; // 'Ativo' | 'Inativo'
  data_inativacao: string | null;
  ativo: boolean;
  datas_ativas: number;
  datas_disponiveis: number;
  datas_distribuidas: number;
  datas_fechadas: number;
  dias_programados: number;
  locais: Array<{id: string; sigla: string; nome: string}>;
  turnos: string[];
  disciplinas: Array<{id: string; nome: string}>;
  datas: DataPreceptorAgrupada[];
};

export type TotaisPreceptoresVisao = {
  preceptores_encontrados: number;
  datas_ativas: number;
  datas_disponiveis: number;
  datas_distribuidas: number;
  datas_fechadas: number;
  dias_programados: number;
};

export type ResultadoPreceptoresVisao = {
  preceptores: LinhaPreceptorVisao[];
  totais: TotaisPreceptoresVisao;
  mes_consultado: string;
};

function lancarSeFalhou(error: {message: string} | null): void {
  if (error) throw new Error(erroMensagem(error));
}

const DIAS_SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export function formatarDataBr(dataIso: string): string {
  const [ano, mes, dia] = dataIso.split('-');
  if (!ano || !mes || !dia) return dataIso;
  return `${dia}/${mes}/${ano}`;
}

export function formatarMesExtenso(anoMes: string): string {
  if (!anoMes || !anoMes.includes('-')) return anoMes;
  const [ano, mesStr] = anoMes.split('-');
  const meses = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  const idx = Number(mesStr) - 1;
  const nomeMes = meses[idx] ?? mesStr;
  return `${nomeMes} / ${ano}`;
}

export function formatarLocaisResumo(locais: Array<{sigla: string; nome: string}>): {
  texto: string;
  tooltip: string;
} {
  if (!locais || locais.length === 0) {
    return {texto: '—', tooltip: 'Nenhum local programado'};
  }
  const tooltip = locais.map((l) => `${l.sigla} — ${l.nome}`).join('\n');
  if (locais.length <= 2) {
    return {
      texto: locais.map((l) => l.sigla).join(', '),
      tooltip,
    };
  }
  const primeiras = locais.slice(0, 2).map((l) => l.sigla).join(', ');
  const restantes = locais.length - 2;
  return {
    texto: `${primeiras} e +${restantes}`,
    tooltip,
  };
}

export function formatarTurnosResumo(turnos: string[]): string {
  if (!turnos || turnos.length === 0) return '—';
  return turnos.join(', ');
}

export async function consultarVisaoPreceptores(
  filtros: FiltrosPreceptores,
): Promise<ResultadoPreceptoresVisao> {
  const [
    preceptoresRes,
    ofertasRes,
    datasRes,
    alocacoesRes,
    disciplinasRes,
    locaisRes,
    gruposRes,
    turmasRes,
    volantesRes,
  ] = await Promise.all([
    supabase.from('preceptores').select('*').order('nome_completo'),
    supabase.from('ofertas_pratica').select('*'),
    supabase.from('datas_oferta_pratica').select('*').eq('ativo', true),
    supabase.from('alocacoes_grupos_pratica').select('*').eq('ativo', true),
    supabase.from('disciplinas').select('*'),
    supabase.from('locais_estagio').select('*'),
    supabase.from('grupos').select('*'),
    supabase.from('turmas').select('*'),
    supabase.from('alunos_volantes_pratica').select('data_oferta_pratica_id').eq('ativo', true).eq('situacao', 'Ativo'),
  ]);

  const falha = [
    preceptoresRes,
    ofertasRes,
    datasRes,
    alocacoesRes,
    disciplinasRes,
    locaisRes,
    gruposRes,
    turmasRes,
    volantesRes,
  ].find((r) => r.error);
  lancarSeFalhou(falha?.error ?? null);

  const todosPreceptores = (preceptoresRes.data ?? []) as PreceptorRow[];
  const todasOfertas = (ofertasRes.data ?? []) as OfertaPraticaRow[];
  const todasDatas = (datasRes.data ?? []) as DataOfertaPraticaRow[];
  const todasAlocacoes = (alocacoesRes.data ?? []) as AlocacaoGrupoPraticaRow[];
  const todasDisciplinas = (disciplinasRes.data ?? []) as DisciplinaRow[];
  const todosLocais = (locaisRes.data ?? []) as LocalEstagioRow[];
  const todosGrupos = (gruposRes.data ?? []) as GrupoRow[];
  const todasTurmas = (turmasRes.data ?? []) as TurmaRow[];
  const todosVolantes = (volantesRes.data ?? []) as {data_oferta_pratica_id: string}[];

  const ofertasPorId = new Map(todasOfertas.map((o) => [o.id, o] as const));
  const disciplinasPorId = new Map(todasDisciplinas.map((d) => [d.id, d] as const));
  const locaisPorId = new Map(todosLocais.map((l) => [l.id, l] as const));
  const gruposPorId = new Map(todosGrupos.map((g) => [g.id, g] as const));
  const turmasPorId = new Map(todasTurmas.map((t) => [t.id, t] as const));

  // Mapa de alocações ativas agrupadas por data_oferta_pratica_id
  const alocacoesPorDataId = new Map<string, AlocacaoGrupoPraticaRow[]>();
  for (const alocacao of todasAlocacoes) {
    const lista = alocacoesPorDataId.get(alocacao.data_oferta_pratica_id) ?? [];
    lista.push(alocacao);
    alocacoesPorDataId.set(alocacao.data_oferta_pratica_id, lista);
  }

  // Mapa de contadores de alunos volantes ativos por data_oferta_pratica_id
  const volantesPorDataId = new Map<string, number>();
  for (const v of todosVolantes) {
    volantesPorDataId.set(v.data_oferta_pratica_id, (volantesPorDataId.get(v.data_oferta_pratica_id) ?? 0) + 1);
  }

  // Filtragem de datas no mês consultado e pelos critérios da oferta/data
  const datasFiltradas: Array<{
    data: DataOfertaPraticaRow;
    oferta: OfertaPraticaRow;
    alocacoes: AlocacaoGrupoPraticaRow[];
    volantes: number;
  }> = [];

  for (const dataRow of todasDatas) {
    // Filtro obrigatório de mês (YYYY-MM)
    if (filtros.mes && !dataRow.data_atividade.startsWith(filtros.mes)) {
      continue;
    }

    const oferta = ofertasPorId.get(dataRow.oferta_pratica_id);
    if (!oferta) continue;

    // Filtro de semestre
    if (filtros.semestre_id && oferta.semestre_id !== filtros.semestre_id) {
      continue;
    }

    // Filtro de período
    if (filtros.periodo_id && oferta.periodo_id !== filtros.periodo_id) {
      continue;
    }

    // Filtro de disciplina
    if (filtros.disciplina_id && oferta.disciplina_id !== filtros.disciplina_id) {
      continue;
    }

    // Filtro de preceptor
    if (filtros.preceptor_id && oferta.preceptor_id !== filtros.preceptor_id) {
      continue;
    }

    // Filtro de local
    if (filtros.local_id && oferta.local_estagio_id !== filtros.local_id) {
      continue;
    }

    // Filtro de turno
    if (filtros.turno && oferta.turno !== filtros.turno) {
      continue;
    }

    // Filtro de situação
    if (filtros.situacao && dataRow.situacao !== filtros.situacao) {
      continue;
    }

    const alocacoes = alocacoesPorDataId.get(dataRow.id) ?? [];
    const volantes = volantesPorDataId.get(dataRow.id) ?? 0;

    datasFiltradas.push({
      data: dataRow,
      oferta,
      alocacoes,
      volantes,
    });
  }

  // Preceptores elegíveis
  const preceptoresElegiveis = todosPreceptores.filter((p) => {
    if (filtros.preceptor_id) {
      return p.id === filtros.preceptor_id;
    }
    if (!filtros.incluir_inativos && !p.ativo) {
      return false;
    }
    return true;
  });

  const linhasPreceptores: LinhaPreceptorVisao[] = [];

  for (const preceptor of preceptoresElegiveis) {
    const datasDoPreceptor = datasFiltradas.filter((item) => item.oferta.preceptor_id === preceptor.id);

    // Se houver filtros específicos aplicados (ex.: disciplina, local, etc.) e o preceptor não tiver nenhuma data,
    // devemos verificar se incluímos o preceptor com contadores zerados ou não.
    // Se o usuário filtrou por um preceptor_id específico, sempre inclui.
    // Se não filtrou por preceptor específico mas filtrou por disciplina/local/turno/situação e o preceptor tem 0 datas,
    // não mostrar para não poluir a listagem filtrada; caso não haja esses filtros específicos, listar o preceptor com 0 datas ativas.
    const temFiltroRestritivoAtividade =
      !!filtros.disciplina_id ||
      !!filtros.local_id ||
      !!filtros.turno ||
      !!filtros.situacao ||
      !!filtros.periodo_id;

    if (temFiltroRestritivoAtividade && datasDoPreceptor.length === 0 && !filtros.preceptor_id) {
      continue;
    }

    let datasAtivas = 0;
    let datasFechadas = 0;
    let datasDistribuidas = 0;
    let datasDisponiveis = 0;
    const datasDistintasComGrupo = new Set<string>();

    const locaisMap = new Map<string, {id: string; sigla: string; nome: string}>();
    const turnosSet = new Set<string>();
    const disciplinasMap = new Map<string, {id: string; nome: string}>();

    // Agrupamento por: data_atividade + turno + local_id + disciplina_id
    const gruposPorChave = new Map<string, DataPreceptorAgrupada>();

    for (const item of datasDoPreceptor) {
      const d = item.data;
      const o = item.oferta;
      const alocs = item.alocacoes;

      datasAtivas += 1;

      const temGrupo = alocs.length > 0 || d.situacao === 'Distribuída';

      if (d.situacao === 'Fechada') {
        datasFechadas += 1;
      } else if (temGrupo) {
        datasDistribuidas += 1;
        datasDistintasComGrupo.add(d.data_atividade);
      } else {
        datasDisponiveis += 1;
      }

      // Registro de locais
      const local = locaisPorId.get(o.local_estagio_id);
      if (local) {
        locaisMap.set(local.id, {
          id: local.id,
          sigla: local.sigla.trim(),
          nome: local.nome_completo.trim(),
        });
      }

      // Registro de turnos
      if (o.turno) {
        turnosSet.add(o.turno.trim());
      }

      // Registro de disciplinas
      const disciplina = disciplinasPorId.get(o.disciplina_id);
      if (disciplina) {
        disciplinasMap.set(disciplina.id, {
          id: disciplina.id,
          nome: disciplina.nome.trim(),
        });
      }

      // Agrupamento para a visualização detalhada
      const chaveAgrupamento = `${d.data_atividade}__${o.turno}__${o.local_estagio_id}__${o.disciplina_id}`;
      let agrupado = gruposPorChave.get(chaveAgrupamento);

      const gruposMapeados: PreceptorGrupoAlocado[] = alocs.map((aloc) => {
        const grupo = gruposPorId.get(aloc.grupo_id);
        const turma = grupo ? turmasPorId.get(grupo.turma_id) : undefined;
        return {
          id: aloc.id,
          grupo_id: aloc.grupo_id,
          nome: grupo?.nome.trim() ?? '—',
          turma: turma?.nome.trim() ?? '—',
          tipo_distribuicao: aloc.tipo_distribuicao,
        };
      });

      const dataObj = new Date(`${d.data_atividade}T00:00:00Z`);
      const diaSemanaIndex = dataObj.getUTCDay();
      const diaSemana = DIAS_SEMANA[diaSemanaIndex] ?? o.dia_semana;
      const fimDeSemana = diaSemanaIndex === 0 || diaSemanaIndex === 6;

      if (!agrupado) {
        agrupado = {
          chave: chaveAgrupamento,
          data_atividade: d.data_atividade,
          dia_semana: diaSemana,
          turno: o.turno,
          local_id: o.local_estagio_id,
          local_sigla: local?.sigla.trim() ?? '—',
          local_nome: local?.nome_completo.trim() ?? '—',
          disciplina_id: o.disciplina_id,
          disciplina_nome: disciplina?.nome.trim() ?? '—',
          periodo_id: o.periodo_id,
          semestre_id: o.semestre_id,
          situacao: d.situacao as 'Disponível' | 'Distribuída' | 'Fechada',
          horario_inicio: o.horario_inicio ? o.horario_inicio.slice(0, 5) : null,
          horario_fim: o.horario_fim ? o.horario_fim.slice(0, 5) : null,
          motivo_fechamento: d.motivo_fechamento,
          observacao: d.observacao,
          fim_de_semana: fimDeSemana,
          grupos: [...gruposMapeados],
          quantidade_grupos: gruposMapeados.length,
          quantidade_volantes: item.volantes,
          datas_oferta_ids: [d.id],
        };
        gruposPorChave.set(chaveAgrupamento, agrupado);
      } else {
        // Se já existe, mescla grupos evitando duplicidade pelo grupo_id
        for (const novoGrupo of gruposMapeados) {
          if (!agrupado.grupos.some((g) => g.grupo_id === novoGrupo.grupo_id)) {
            agrupado.grupos.push(novoGrupo);
          }
        }
        agrupado.quantidade_grupos = agrupado.grupos.length;
        agrupado.quantidade_volantes += item.volantes;
        agrupado.datas_oferta_ids.push(d.id);
        // Se qualquer uma estiver Distribuída, prioriza Distribuída
        if (d.situacao === 'Distribuída') {
          agrupado.situacao = 'Distribuída';
        } else if (d.situacao === 'Fechada' && agrupado.situacao !== 'Distribuída') {
          agrupado.situacao = 'Fechada';
        }
      }
    }

    const datasOrdenadas = [...gruposPorChave.values()].sort((a, b) =>
      a.data_atividade.localeCompare(b.data_atividade),
    );

    linhasPreceptores.push({
      preceptor_id: preceptor.id,
      nome_completo: preceptor.nome_completo.trim(),
      telefone: preceptor.telefone ? preceptor.telefone.trim() : null,
      situacao: preceptor.ativo ? 'Ativo' : 'Inativo',
      data_inativacao: preceptor.data_inativacao,
      ativo: preceptor.ativo,
      datas_ativas: datasAtivas,
      datas_disponiveis: datasDisponiveis,
      datas_distribuidas: datasDistribuidas,
      datas_fechadas: datasFechadas,
      dias_programados: datasDistintasComGrupo.size,
      locais: [...locaisMap.values()].sort((a, b) => a.sigla.localeCompare(b.sigla)),
      turnos: [...turnosSet.values()].sort(),
      disciplinas: [...disciplinasMap.values()].sort((a, b) => a.nome.localeCompare(b.nome)),
      datas: datasOrdenadas,
    });
  }

  // Ordena preceptores alfabeticamente
  linhasPreceptores.sort((a, b) => a.nome_completo.localeCompare(b.nome_completo, 'pt-BR'));

  // Totais agregados
  const totais: TotaisPreceptoresVisao = {
    preceptores_encontrados: linhasPreceptores.length,
    datas_ativas: linhasPreceptores.reduce((acc, p) => acc + p.datas_ativas, 0),
    datas_disponiveis: linhasPreceptores.reduce((acc, p) => acc + p.datas_disponiveis, 0),
    datas_distribuidas: linhasPreceptores.reduce((acc, p) => acc + p.datas_distribuidas, 0),
    datas_fechadas: linhasPreceptores.reduce((acc, p) => acc + p.datas_fechadas, 0),
    dias_programados: linhasPreceptores.reduce((acc, p) => acc + p.dias_programados, 0),
  };

  return {
    preceptores: linhasPreceptores,
    totais,
    mes_consultado: filtros.mes,
  };
}
