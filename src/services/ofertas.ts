import {supabase} from '../lib/supabase';
import type {OfertaPraticaRow} from '../types/db';

export async function listarOfertas(): Promise<OfertaPraticaRow[]> {
  const {data, error} = await supabase.from('ofertas_pratica').select('*').order('created_at', {ascending: false});
  if (error) throw new Error(error.message);
  return (data ?? []) as OfertaPraticaRow[];
}

export async function buscarOferta(id: string): Promise<OfertaPraticaRow | null> {
  const {data, error} = await supabase.from('ofertas_pratica').select('*').eq('id', id).single();
  if (error) return null;
  return data as OfertaPraticaRow;
}

export async function criarOferta(payload: Omit<OfertaPraticaRow, 'id' | 'created_at' | 'updated_at'>): Promise<void> {
  const {error} = await supabase.from('ofertas_pratica').insert(payload);
  if (error) throw new Error(error.message);
}

export async function atualizarOferta(id: string, payload: Partial<OfertaPraticaRow>): Promise<void> {
  const {error} = await supabase.from('ofertas_pratica').update(payload).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function inativarOferta(id: string): Promise<void> {
  const {error} = await supabase.from('ofertas_pratica').update({ativo: false, situacao: 'Inativa'}).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function reativarOferta(id: string): Promise<void> {
  const {error} = await supabase.from('ofertas_pratica').update({ativo: true, situacao: 'Ativa'}).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function verificarDuplicidade(payload: {
  semestre_id: string;
  periodo_id: string;
  disciplina_id: string;
  preceptor_id: string;
  local_estagio_id: string;
  dia_semana: string;
  turno: string;
  data_inicio: string;
  data_fim: string;
}): Promise<boolean> {
  const {data, error} = await supabase
    .from('ofertas_pratica')
    .select('id')
    .eq('semestre_id', payload.semestre_id)
    .eq('periodo_id', payload.periodo_id)
    .eq('disciplina_id', payload.disciplina_id)
    .eq('preceptor_id', payload.preceptor_id)
    .eq('local_estagio_id', payload.local_estagio_id)
    .eq('dia_semana', payload.dia_semana)
    .eq('turno', payload.turno)
    .eq('data_inicio', payload.data_inicio)
    .eq('data_fim', payload.data_fim);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}