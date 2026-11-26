export type Turno='Manhã'|'Tarde'|'Noite';export type Situacao='Disponível'|'Distribuída'|'Fechada';
export interface Semestre{id:string;nome:string;inicio:string;fim:string}
export interface Periodo{id:string;nome:string}
export interface Turma{id:string;nome:string;periodoId:string}
export interface Grupo{id:string;nome:string;turmaId:string}
export interface Aluno{id:string;matricula:string;nome:string;email:string;telefone:string;grupoId:string}
export interface Disciplina{id:string;nome:string;periodoId:string;praticasPorGrupo:number;cargaHoraria:number}
export interface Preceptor{id:string;nome:string;ativo:boolean}
export interface Campo{id:string;nome:string;setor:string;ativo:boolean}
export interface Oferta{id:string;semestreId:string;periodoId:string;disciplinaId:string;preceptorId:string;campoId:string;diaSemana:number;turno:Turno;inicio:string;fim:string;recorrencia:'Semanal'|'Quinzenal'}
export interface Vaga{id:string;ofertaId:string;data:string;grupoId?:string;situacao:Situacao;observacao?:string}
export interface Historico{id:string;dataHora:string;acao:string;detalhe:string}
export interface Choque{chave:string;data:string;grupoId:string;turno:Turno;vagaIds:string[]}
