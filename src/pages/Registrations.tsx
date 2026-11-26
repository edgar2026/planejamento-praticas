import {useCallback, useEffect, useMemo, useState} from 'react';
import {Pencil, Plus, Search, Power, Eye, RefreshCw} from 'lucide-react';
import {
  alternarAtivo,
  atualizarRegistro,
  buscarReferencias,
  criarRegistro,
  erroMensagem,
  listarTabela,
  type TabelaCadastro,
} from '../services/cadastros';
import {Modal, Botao, Badge} from '../components/UI';
import type {PeriodoRow, TurmaRow, GrupoRow} from '../types/db';

type Tab =
  | 'semestres'
  | 'periodos'
  | 'turmas'
  | 'grupos'
  | 'alunos'
  | 'disciplinas'
  | 'preceptores'
  | 'locais'
  | 'feriados';

type FormState = Record<string, string>;
type ModalMode = 'create' | 'edit' | 'view' | null;

const TABS: {id: Tab; label: string}[] = [
  {id: 'semestres', label: 'Semestres'},
  {id: 'periodos', label: 'Períodos'},
  {id: 'turmas', label: 'Turmas'},
  {id: 'grupos', label: 'Grupos'},
  {id: 'alunos', label: 'Alunos'},
  {id: 'disciplinas', label: 'Disciplinas'},
  {id: 'preceptores', label: 'Preceptores'},
  {id: 'locais', label: 'Locais de Estágio'},
  {id: 'feriados', label: 'Feriados'},
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function formatarDataBr(dataIso: unknown): string {
  if (!dataIso || typeof dataIso !== 'string') return '—';
  const limpo = dataIso.trim();
  const partes = limpo.split('-');
  if (partes.length === 3 && partes[0].length === 4) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return limpo;
}

function tabelaDe(tab: Tab): TabelaCadastro {
  return tab === 'locais' ? 'locais_estagio' : tab;
}

function validar(tab: Tab, f: FormState): string[] {
  const erros: string[] = [];
  const req = (k: string, nome: string) => {
    if (!(f[k] ?? '').trim()) erros.push(`Informe: ${nome}.`);
  };

  if (tab !== 'periodos' || f.ativo !== undefined) {
    if (f.ativo !== 'true' && f.ativo !== 'false') erros.push('Informe: situação.');
  }

  switch (tab) {
    case 'semestres':
      req('nome', 'nome');
      req('data_inicio', 'data de início');
      req('data_fim', 'data de fim');
      if (f.data_inicio && f.data_fim && f.data_fim < f.data_inicio) {
        erros.push('A data final não pode ser anterior à data inicial.');
      }
      break;
    case 'periodos':
      req('nome', 'nome');
      break;
    case 'turmas':
      req('periodo_id', 'período');
      req('nome', 'nome');
      break;
    case 'grupos':
      req('turma_id', 'turma');
      req('nome', 'nome do grupo');
      break;
    case 'alunos':
      req('matricula', 'matrícula');
      req('nome_completo', 'nome completo');
      req('grupo_id', 'grupo');
      if (f.email && f.email.trim() !== '' && !EMAIL_RE.test(f.email.trim())) {
        erros.push('E-mail em formato inválido.');
      }
      break;
    case 'disciplinas': {
      req('nome', 'nome da disciplina');
      req('periodo_id', 'período');
      const numericos: [string, string][] = [
        ['carga_horaria_pratica', 'carga horária prática'],
        ['quantidade_dias_atividade', 'quantidade de dias de atividade'],
        ['carga_horaria_diaria', 'carga horária diária'],
      ];
      for (const [k, nome] of numericos) {
        if (!f[k] || Number(f[k]) <= 0) erros.push(`Informe: ${nome} (maior que zero).`);
      }
      break;
    }
    case 'preceptores':
      req('nome_completo', 'nome completo');
      req('situacao', 'situação cadastral');
      break;
    case 'locais':
      req('nome_completo', 'nome completo');
      req('sigla', 'sigla');
      req('endereco_completo', 'endereço completo');
      break;
    case 'feriados':
      req('nome', 'nome');
      req('data_feriado', 'data');
      if (!['Nacional', 'Estadual', 'Municipal'].includes(f.tipo ?? '')) {
        erros.push('Selecione um tipo: Nacional, Estadual ou Municipal.');
      }
      break;
  }
  return erros;
}

export default function Registrations() {
  const [tab, setTab] = useState<Tab>('semestres');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [mode, setMode] = useState<ModalMode>(null);
  const [form, setForm] = useState<FormState>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [validacao, setValidacao] = useState<string[]>([]);
  const [formErro, setFormErro] = useState<string | null>(null);

  const [periodos, setPeriodos] = useState<PeriodoRow[]>([]);
  const [turmas, setTurmas] = useState<TurmaRow[]>([]);
  const [grupos, setGrupos] = useState<GrupoRow[]>([]);

  const carregarRef = useCallback(async () => {
    try {
      const r = await buscarReferencias();
      setPeriodos(r.periodos);
      setTurmas(r.turmas);
      setGrupos(r.grupos);
    } catch (e) {
      setErro(erroMensagem(e));
    }
  }, []);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      setRows(await listarTabela(tabelaDe(tab)));
    } catch (e) {
      setErro(erroMensagem(e));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    setQ('');
    void carregar();
  }, [carregar]);

  useEffect(() => {
    void carregarRef();
  }, [carregarRef]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 2500);
    return () => clearTimeout(t);
  }, [aviso]);

  const filtradas = useMemo(() => {
    const termo = q.trim().toLowerCase();
    if (!termo) return rows;
    return rows.filter((r) =>
      Object.entries(r)
        .filter(([, v]) => v !== null && v !== undefined)
        .some(([k, v]) => {
          const str = String(v).toLowerCase();
          if (str.includes(termo)) return true;
          if (k.includes('data') && typeof v === 'string') {
            const formatado = formatarDataBr(v).toLowerCase();
            if (formatado.includes(termo)) return true;
          }
          return false;
        }),
    );
  }, [rows, q]);

  function abrirNovo() {
    const base: FormState = {ativo: 'true'};
    if (tab === 'disciplinas') base.carga_horaria_diaria = '5';
    if (tab === 'preceptores') base.situacao = 'Ativo';
    if (tab === 'feriados') base.tipo = 'Nacional';
    setForm(base);
    setEditingId(null);
    setValidacao([]);
    setFormErro(null);
    setMode('create');
  }

  function abrirEdicao(r: Record<string, unknown>) {
    const f: FormState = {};
    for (const [k, v] of Object.entries(r)) {
      if (k === 'id' || k === 'created_at' || k === 'updated_at') continue;
      if (v === null || v === undefined) f[k] = '';
      else if (typeof v === 'boolean') f[k] = v ? 'true' : 'false';
      else f[k] = String(v);
    }
    setForm(f);
    setEditingId(String(r.id));
    setValidacao([]);
    setFormErro(null);
    setMode('edit');
  }

  function abrirConsulta(r: Record<string, unknown>) {
    abrirEdicao(r);
    setMode('view');
  }

  function setCampo(k: string, v: string) {
    setForm((f) => ({...f, [k]: v}));
  }

  async function salvar() {
    const erros = validar(tab, form);
    setValidacao(erros);
    if (erros.length > 0) return;
    setFormErro(null);
    try {
      const tabela = tabelaDe(tab);
      const payload: Record<string, unknown> = {...form};

      const numericos = [
        'carga_horaria_pratica',
        'quantidade_dias_atividade',
        'carga_horaria_diaria',
      ];
      for (const n of numericos) {
        if (n in payload) payload[n] = Number(payload[n]);
      }
      const opcionais = ['telefone', 'email', 'observacao', 'data_inativacao'];
      for (const o of opcionais) {
        if (o in payload && payload[o] === '') payload[o] = null;
      }
      if ('ativo' in payload) payload.ativo = payload.ativo === 'true';

      if (mode === 'create') {
        await criarRegistro(tabela, payload);
        setAviso('Registro criado com sucesso');
      } else if (mode === 'edit' && editingId) {
        await atualizarRegistro(tabela, editingId, payload);
        setAviso('Registro atualizado com sucesso');
      }
      setMode(null);
      await carregar();
      await carregarRef();
    } catch (e) {
      setFormErro(erroMensagem(e));
    }
  }

  async function inativar(r: Record<string, unknown>) {
    setErro(null);
    try {
      const tabela = tabelaDe(tab);
      const novoAtivo = !Boolean(r.ativo);
      const extras: Record<string, unknown> = {};
      if (tab === 'preceptores') {
        extras.data_inativacao = novoAtivo ? new Date().toISOString().slice(0, 10) : null;
        if (!novoAtivo) extras.situacao = 'Ativo';
      }
      await alternarAtivo(tabela, String(r.id), novoAtivo, extras);
      setAviso(novoAtivo ? 'Registro inativado' : 'Registro reativado');
      await carregar();
    } catch (e) {
      setErro(erroMensagem(e));
    }
  }

  const titulo = TABS.find((t) => t.id === tab)?.label ?? '';

  return (
    <>
      <div className="title">
        <div>
          <h1>Cadastros</h1>
          <p>Estruturas operacionais do planejamento, integradas ao Supabase.</p>
        </div>
        <button className="btn secondary" onClick={() => void carregar()} disabled={loading}>
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      <section className="card registrations">
        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="toolbar">
          <button className="btn" onClick={abrirNovo}>
            <Plus size={15} /> Novo
          </button>
          <div className="search">
            <Search size={15} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Pesquisar em ${titulo}`} />
          </div>
        </div>

        {erro && (
          <div style={{padding: '8px 12px', background: '#fdecec', color: '#a72b2b', fontSize: 13}}>
            {erro}
          </div>
        )}
        {aviso && (
          <div style={{padding: '8px 12px', background: '#dff2e8', color: '#176d4b', fontSize: 13}}>
            {aviso}
          </div>
        )}

        <div className="scroll">
          {loading ? (
            <div className="empty">Carregando…</div>
          ) : filtradas.length === 0 ? (
            <div className="empty">Nenhum registro encontrado.</div>
          ) : (
            <Tabela
              tab={tab}
              rows={filtradas}
              periodos={periodos}
              turmas={turmas}
              grupos={grupos}
              onEdit={abrirEdicao}
              onView={abrirConsulta}
              onToggle={inativar}
            />
          )}
        </div>
      </section>

      {mode && (
        <Modal
          titulo={
            mode === 'create'
              ? `Novo — ${titulo}`
              : mode === 'edit'
                ? `Editar — ${titulo}`
                : `Consultar — ${titulo}`
          }
          fechar={() => setMode(null)}
        >
          {validacao.length > 0 && (
            <div style={{marginTop: 12, padding: '8px 12px', background: '#fdecec', color: '#a72b2b', fontSize: 13, borderRadius: 7}}>
              {validacao.map((v) => (
                <div key={v}>• {v}</div>
              ))}
            </div>
          )}
          {formErro && (
            <div style={{marginTop: 12, padding: '8px 12px', background: '#fdecec', color: '#a72b2b', fontSize: 13, borderRadius: 7}}>
              {formErro}
            </div>
          )}
          <Form
            tab={tab}
            mode={mode}
            form={form}
            setCampo={setCampo}
            periodos={periodos}
            turmas={turmas}
            grupos={grupos}
          />
          <div className="actions" style={{marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8}}>
            <Botao secundario onClick={() => setMode(null)}>
              {mode === 'view' ? 'Fechar' : 'Cancelar'}
            </Botao>
            {mode !== 'view' && <Botao onClick={() => void salvar()}>Salvar</Botao>}
          </div>
        </Modal>
      )}
    </>
  );
}

function Tabela({
  tab,
  rows,
  periodos,
  turmas,
  grupos,
  onEdit,
  onView,
  onToggle,
}: {
  tab: Tab;
  rows: Record<string, unknown>[];
  periodos: PeriodoRow[];
  turmas: TurmaRow[];
  grupos: GrupoRow[];
  onEdit: (r: Record<string, unknown>) => void;
  onView: (r: Record<string, unknown>) => void;
  onToggle: (r: Record<string, unknown>) => void;
}) {
  const nomePeriodo = (id: unknown) => periodos.find((p) => p.id === id)?.nome ?? '—';
  const nomeTurma = (id: unknown) => turmas.find((t) => t.id === id)?.nome ?? '—';
  const nomeGrupo = (id: unknown) => grupos.find((g) => g.id === id)?.nome ?? '—';
  const sit = (v: unknown) =>
    Boolean(v) ? <Badge tom="green">Ativo</Badge> : <Badge tom="red">Inativo</Badge>;

  let head: string[] = [];
  let body: (r: Record<string, unknown>) => React.ReactNode;

  switch (tab) {
    case 'semestres':
      head = ['Nome', 'Início', 'Fim', 'Situação'];
      body = (r) => (
        <>
          <td><b>{String(r.nome)}</b></td>
          <td>{formatarDataBr(r.data_inicio)}</td>
          <td>{formatarDataBr(r.data_fim)}</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'periodos':
      head = ['Nome', 'Situação'];
      body = (r) => (
        <>
          <td><b>{String(r.nome)}</b></td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'turmas':
      head = ['Turma', 'Período', 'Situação'];
      body = (r) => (
        <>
          <td><b>{String(r.nome)}</b></td>
          <td>{nomePeriodo(r.periodo_id)}</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'grupos':
      head = ['Grupo', 'Turma', 'Situação'];
      body = (r) => (
        <>
          <td><b>{String(r.nome)}</b></td>
          <td>Turma {nomeTurma(r.turma_id)}</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'alunos':
      head = ['Matrícula', 'Nome', 'Contato', 'Grupo', 'Situação'];
      body = (r) => (
        <>
          <td>{String(r.matricula)}</td>
          <td><b>{String(r.nome_completo)}</b></td>
          <td>
            {String(r.telefone ?? '—')}
            <small>{String(r.email ?? '')}</small>
          </td>
          <td>{nomeGrupo(r.grupo_id)}</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'disciplinas':
      head = ['Disciplina', 'Período', 'Prática', 'Dias', 'Diária', 'Situação'];
      body = (r) => (
        <>
          <td><b>{String(r.nome)}</b></td>
          <td>{nomePeriodo(r.periodo_id)}</td>
          <td>{String(r.carga_horaria_pratica)}h</td>
          <td>{String(r.quantidade_dias_atividade)}</td>
          <td>{String(r.carga_horaria_diaria)}h</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'preceptores':
      head = ['Nome', 'Telefone', 'Situação', 'Inativado em'];
      body = (r) => (
        <>
          <td><b>{String(r.nome_completo)}</b></td>
          <td>{String(r.telefone ?? '—')}</td>
          <td>{String(r.situacao)}</td>
          <td>{formatarDataBr(r.data_inativacao)}</td>
        </>
      );
      break;
    case 'locais':
      head = ['Sigla', 'Nome completo', 'Endereço', 'Situação'];
      body = (r) => (
        <>
          <td>
            <b title={String(r.nome_completo)} style={{borderBottom: '1px dotted #657585', cursor: 'help'}}>
              {String(r.sigla)}
            </b>
          </td>
          <td>{String(r.nome_completo)}</td>
          <td>{String(r.endereco_completo)}</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
    case 'feriados':
      head = ['Data', 'Nome', 'Tipo', 'Situação'];
      body = (r) => (
        <>
          <td>{formatarDataBr(r.data_feriado)}</td>
          <td><b>{String(r.nome)}</b></td>
          <td>{String(r.tipo)}</td>
          <td>{sit(r.ativo)}</td>
        </>
      );
      break;
  }

  return (
    <table>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
          <th style={{textAlign: 'right'}}>Ações</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={String(r.id)}>
            {body(r)}
            <td style={{textAlign: 'right', whiteSpace: 'nowrap'}}>
              <button className="icon" title="Consultar" onClick={() => onView(r)}>
                <Eye size={14} />
              </button>{' '}
              <button className="icon" title="Editar" onClick={() => onEdit(r)}>
                <Pencil size={14} />
              </button>{' '}
              <button
                className="icon"
                title={r.ativo ? 'Inativar' : 'Reativar'}
                onClick={() => onToggle(r)}
              >
                <Power size={14} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Form({
  tab,
  mode,
  form,
  setCampo,
  periodos,
  turmas,
  grupos,
}: {
  tab: Tab;
  mode: ModalMode;
  form: FormState;
  setCampo: (k: string, v: string) => void;
  periodos: PeriodoRow[];
  turmas: TurmaRow[];
  grupos: GrupoRow[];
}) {
  const somenteLeitura = mode === 'view';

  const L = (label: string, k: string, type = 'text') => (
    <label key={k}>
      {label}
      {somenteLeitura && type === 'date' ? (
        <input
          type="text"
          value={formatarDataBr(form[k])}
          readOnly
        />
      ) : (
        <input
          type={type}
          value={form[k] ?? ''}
          readOnly={somenteLeitura}
          onChange={(e) => setCampo(k, e.target.value)}
        />
      )}
    </label>
  );

  const S = (label: string, k: string, opcoes: {value: string; label: string}[], disabled = false) => (
    <label key={k}>
      {label}
      <select
        value={form[k] ?? ''}
        disabled={somenteLeitura || disabled}
        onChange={(e) => setCampo(k, e.target.value)}
      >
        <option value="">Selecione…</option>
        {opcoes.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  const Situacao = () => (
    <label>
      Situação
      <select
        value={form.ativo ?? 'true'}
        disabled={somenteLeitura}
        onChange={(e) => setCampo('ativo', e.target.value)}
      >
        <option value="true">Ativo</option>
        <option value="false">Inativo</option>
      </select>
    </label>
  );

  const opPeriodos = periodos.map((p) => ({value: p.id, label: p.nome}));
  const opTurmas = turmas.map((t) => ({value: t.id, label: `Turma ${t.nome}`}));
  const opGrupos = grupos.map((g) => ({
    value: g.id,
    label: `${g.nome} (Turma ${turmas.find((t) => t.id === g.turma_id)?.nome ?? '?'})`,
  }));

  switch (tab) {
    case 'semestres':
      return (
        <div className="form">
          {L('Nome', 'nome')}
          {L('Data de início', 'data_inicio', 'date')}
          {L('Data de fim', 'data_fim', 'date')}
          {Situacao()}
        </div>
      );
    case 'periodos':
      return (
        <div className="form">
          <div style={{gridColumn: '1 / -1'}}>{L('Nome (ex.: 1º período)', 'nome')}</div>
          {Situacao()}
        </div>
      );
    case 'turmas':
      return (
        <div className="form">
          {S('Período', 'periodo_id', opPeriodos)}
          {L('Nome (ex.: MA)', 'nome')}
          {Situacao()}
        </div>
      );
    case 'grupos':
      return (
        <div className="form">
          {S('Turma', 'turma_id', opTurmas)}
          {L('Grupo (ex.: A1)', 'nome')}
          {Situacao()}
        </div>
      );
    case 'alunos':
      return (
        <div className="form">
          {L('Matrícula', 'matricula')}
          {L('Nome completo', 'nome_completo')}
          {L('Telefone', 'telefone')}
          {L('E-mail (opcional)', 'email', 'email')}
          {S('Grupo', 'grupo_id', opGrupos)}
          {Situacao()}
        </div>
      );
    case 'disciplinas':
      return (
        <div className="form">
          {L('Nome da disciplina', 'nome')}
          {S('Período', 'periodo_id', opPeriodos)}
          {L('Carga horária prática (h)', 'carga_horaria_pratica', 'number')}
          {L('Quantidade de dias de atividade', 'quantidade_dias_atividade', 'number')}
          {L('Carga horária diária (h)', 'carga_horaria_diaria', 'number')}
          {Situacao()}
        </div>
      );
    case 'preceptores':
      return (
        <div className="form">
          {L('Nome completo', 'nome_completo')}
          {L('Telefone', 'telefone')}
          <label>
            Situação cadastral (editável)
            <input
              value={form.situacao ?? ''}
              readOnly={somenteLeitura}
              onChange={(e) => setCampo('situacao', e.target.value)}
              placeholder="Ex.: Ativo, Licença…"
            />
          </label>
          {L('Data de inativação (opcional)', 'data_inativacao', 'date')}
          {Situacao()}
        </div>
      );
    case 'locais':
      return (
        <div className="form">
          {L('Nome completo', 'nome_completo')}
          {L('Sigla', 'sigla')}
          <div style={{gridColumn: '1 / -1'}}>{L('Endereço completo', 'endereco_completo')}</div>
          {Situacao()}
        </div>
      );
    case 'feriados':
      return (
        <div className="form">
          {L('Nome', 'nome')}
          {L('Data', 'data_feriado', 'date')}
          <label>
            Tipo
            <select
              value={form.tipo ?? 'Nacional'}
              disabled={somenteLeitura}
              onChange={(e) => setCampo('tipo', e.target.value)}
            >
              <option value="Nacional">Nacional</option>
              <option value="Estadual">Estadual</option>
              <option value="Municipal">Municipal</option>
            </select>
          </label>
          <label>
            Observação
            <input
              value={form.observacao ?? ''}
              readOnly={somenteLeitura}
              onChange={(e) => setCampo('observacao', e.target.value)}
            />
          </label>
          {Situacao()}
        </div>
      );
    default:
      return null;
  }
}
