export type SemestreRow = {
  id: string;
  nome: string;
  data_inicio: string;
  data_fim: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type PeriodoRow = {
  id: string;
  nome: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type TurmaRow = {
  id: string;
  periodo_id: string;
  nome: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type GrupoRow = {
  id: string;
  turma_id: string;
  nome: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type AlunoRow = {
  id: string;
  grupo_id: string;
  matricula: string;
  nome_completo: string;
  telefone: string | null;
  email: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type DisciplinaRow = {
  id: string;
  periodo_id: string;
  nome: string;
  carga_horaria_pratica: number;
  quantidade_dias_atividade: number;
  carga_horaria_diaria: number;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type PreceptorRow = {
  id: string;
  nome_completo: string;
  telefone: string | null;
  situacao: string;
  data_inativacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type LocalEstagioRow = {
  id: string;
  nome_completo: string;
  sigla: string;
  endereco_completo: string;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type OfertaPraticaRow = {
  id: string;
  semestre_id: string;
  periodo_id: string;
  disciplina_id: string;
  preceptor_id: string;
  local_estagio_id: string;
  dia_semana: string;
  turno: string;
  recorrencia: string;
  horario_inicio: string;
  horario_fim: string;
  data_inicio: string;
  data_fim: string;
  situacao: string;
  observacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type FeriadoRow = {
  id: string;
  nome: string;
  data_feriado: string;
  tipo: 'Nacional' | 'Estadual' | 'Municipal';
  observacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type DataOfertaPraticaRow = {
  id: string;
  oferta_pratica_id: string;
  data_atividade: string;
  situacao: string;
  feriado_id: string | null;
  motivo_fechamento: string | null;
  observacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type AlocacaoGrupoPraticaRow = {
  id: string;
  data_oferta_pratica_id: string;
  grupo_id: string;
  tipo_distribuicao: 'Automática' | 'Manual' | 'Redistribuída';
  observacao: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};

export type AlunoVolantePraticaRow = {
  id: string;
  data_oferta_pratica_id: string;
  alocacao_grupo_pratica_id: string;
  aluno_id: string | null;
  nome_completo: string;
  matricula: string;
  telefone: string;
  email: string;
  observacao: string | null;
  situacao: 'Ativo' | 'Cancelado';
  ativo: boolean;
  created_at: string;
  updated_at: string;
};
