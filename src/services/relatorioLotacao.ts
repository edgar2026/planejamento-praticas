import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {AtividadeLotacao, EstudanteLotacao} from './lotacao';

export type FiltrosRelatorio = {
  semestre_nome: string;
  periodo_nome: string;
  turma_nome: string;
  grupo_nome: string;
  disciplina_filtro?: string; // se vazia ou 'Todas', gera todas
  local_filtro?: string;
  preceptor_filtro?: string;
  mes_filtro?: string;
  situacao_filtro?: string;
};

export type CombinacaoAtividade = {
  local_sigla: string;
  local_nome: string;
  local_endereco: string;
  turno: string;
  horario: string;
  preceptor_nome: string;
  preceptor_contato: string;
  datas: string[]; // datas formatadas DD/MM/AAAA ordenadas
  estudantes_regulares: Array<{matricula: string; nome: string}>;
  alunos_volantes: Array<{matricula: string; nome: string; data_atividade: string}>;
};

export type BlocoDisciplina = {
  disciplina_id: string;
  disciplina_nome: string;
  combinacoes: CombinacaoAtividade[];
};

export type DadosRelatorioPDF = {
  unidade: string;
  semestre_nome: string;
  periodo_nome: string;
  turma_nome: string;
  grupo_nome: string;
  quantidade_estudantes_regulares: number;
  quantidade_alunos_adicionados: number;
  data_hora_emissao: string;
  blocos_disciplinas: BlocoDisciplina[];
};

export type ResultadoGeracaoPDF = {
  blob: Blob;
  url: string;
  nomeArquivo: string;
  totalPaginas: number;
  totalDisciplinas: number;
};

export function obterNomeUnidade(): string {
  // Isolado para integração futura quando a estrutura de unidades for definida
  return 'Unidade não informada';
}

export function formatarDataIsoParaBr(dataIso: string): string {
  if (!dataIso) return '';
  const partes = dataIso.split('-');
  if (partes.length !== 3) return dataIso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function normalizarTextoArquivo(txt: string): string {
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function gerarNomeArquivoLotacao(params: {
  semestreNome: string;
  periodoNome: string;
  turmaNome: string;
  grupoNome: string;
  disciplinaNome?: string;
}): string {
  const sem = normalizarTextoArquivo(params.semestreNome) || 'semestre';
  const per = normalizarTextoArquivo(params.periodoNome) || 'periodo';
  const tur = normalizarTextoArquivo(params.turmaNome) || 'turma';
  const gru = normalizarTextoArquivo(params.grupoNome) || 'grupo';
  const disc = params.disciplinaNome ? `_${normalizarTextoArquivo(params.disciplinaNome)}` : '';

  return `lotacao_${sem}_${per}_${tur}_${gru}${disc}.pdf`;
}

export function montarEstruturaRelatorio(params: {
  filtros: FiltrosRelatorio;
  estudantes: EstudanteLotacao[];
  atividades: AtividadeLotacao[];
}): DadosRelatorioPDF {
  const {filtros, estudantes, atividades} = params;

  // Estudantes regulares ativos ordenados por nome completo
  const estudantesRegulares = estudantes
    .filter((e) => e.ativo)
    .sort((a, b) => a.nome_completo.localeCompare(b.nome_completo, 'pt-BR'))
    .map((e) => ({matricula: e.matricula, nome: e.nome_completo}));

  // Agrupamento por disciplina
  const atividadesPorDisciplina = new Map<string, {nome: string; lista: AtividadeLotacao[]}>();
  for (const ativ of atividades) {
    const atual = atividadesPorDisciplina.get(ativ.disciplina_id) ?? {
      nome: ativ.disciplina_nome,
      lista: [],
    };
    atual.lista.push(ativ);
    atividadesPorDisciplina.set(ativ.disciplina_id, atual);
  }

  // Ordenação das disciplinas: alfabética (já que não há campo de ordem customizada na tabela)
  const disciplinasOrdenadas = [...atividadesPorDisciplina.entries()].sort((a, b) =>
    a[1].nome.localeCompare(b[1].nome, 'pt-BR'),
  );

  const blocos: BlocoDisciplina[] = [];
  const volantesUnicosSet = new Set<string>();

  for (const [discId, {nome: discNome, lista: ativsDaDisc}] of disciplinasOrdenadas) {
    // Agrupa por combinação: local_id + turno + horario_inicio + horario_fim + preceptor_id
    const combinacoesMap = new Map<string, CombinacaoAtividade>();

    for (const ativ of ativsDaDisc) {
      const horarioFormatado = `${ativ.horario_inicio} às ${ativ.horario_fim}`;
      const chave = `${ativ.local_id}__${ativ.turno}__${horarioFormatado}__${ativ.preceptor_id}`;
      let comb = combinacoesMap.get(chave);

      if (!comb) {
        comb = {
          local_sigla: ativ.local_sigla,
          local_nome: ativ.local_nome,
          local_endereco: ativ.local_endereco,
          turno: ativ.turno,
          horario: horarioFormatado,
          preceptor_nome: ativ.preceptor_nome,
          preceptor_contato: ativ.preceptor_telefone || 'Não informado',
          datas: [],
          estudantes_regulares: [...estudantesRegulares],
          alunos_volantes: [],
        };
        combinacoesMap.set(chave, comb);
      }

      // Adiciona a data formatada
      const dataFormatada = formatarDataIsoParaBr(ativ.data_atividade);
      if (!comb.datas.includes(dataFormatada)) {
        comb.datas.push(dataFormatada);
      }

      // Adiciona alunos volantes vinculados exclusivamente a esta atividade
      for (const vol of ativ.volantes) {
        volantesUnicosSet.add(vol.id);
        if (!comb.alunos_volantes.some((v) => v.matricula === vol.matricula)) {
          comb.alunos_volantes.push({
            matricula: vol.matricula,
            nome: vol.nome_completo,
            data_atividade: dataFormatada,
          });
        }
      }
    }

    // Ordena as datas cronologicamente dentro de cada combinação
    for (const comb of combinacoesMap.values()) {
      comb.datas.sort((a, b) => {
        const [diaA, mesA, anoA] = a.split('/');
        const [diaB, mesB, anoB] = b.split('/');
        return `${anoA}-${mesA}-${diaA}`.localeCompare(`${anoB}-${mesB}-${diaB}`);
      });
    }

    blocos.push({
      disciplina_id: discId,
      disciplina_nome: discNome,
      combinacoes: [...combinacoesMap.values()],
    });
  }

  const agora = new Date();
  const dataHoraEmissao = `${agora.toLocaleDateString('pt-BR')} às ${agora.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}`;

  return {
    unidade: obterNomeUnidade(),
    semestre_nome: filtros.semestre_nome || '—',
    periodo_nome: filtros.periodo_nome || '—',
    turma_nome: filtros.turma_nome || '—',
    grupo_nome: filtros.grupo_nome || '—',
    quantidade_estudantes_regulares: estudantesRegulares.length,
    quantidade_alunos_adicionados: volantesUnicosSet.size,
    data_hora_emissao: dataHoraEmissao,
    blocos_disciplinas: blocos,
  };
}

async function carregarLogoBase64(): Promise<string | null> {
  try {
    const res = await fetch('/logo.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function gerarRelatorioLotacaoPDF(dados: DadosRelatorioPDF): Promise<ResultadoGeracaoPDF> {
  if (dados.blocos_disciplinas.length === 0) {
    throw new Error('Não existem dados de Lotação para gerar o relatório com os filtros selecionados.');
  }

  // Cria documento PDF no formato paisagem (A4: 297mm x 210mm)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 297;
  const pageHeight = 210;
  const marginLeft = 14;
  const marginRight = 14;
  const contentWidth = pageWidth - marginLeft - marginRight; // 269mm
  const marginBottom = 12;

  // Carrega a logo em base64
  const logoBase64 = await carregarLogoBase64();

  // Função para desenhar o cabeçalho institucional (na primeira página ou início)
  const desenharCabecalhoGeral = (startY: number): number => {
    let y = startY;

    // Logo
    if (logoBase64) {
      try {
        doc.addImage(logoBase64, 'PNG', marginLeft, y, 16, 16);
      } catch {
        // Se falhar ao renderizar a imagem, continua sem interromper
      }
    }

    const textX = logoBase64 ? marginLeft + 19 : marginLeft;

    // Título institucional
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(23, 63, 95); // Azul-marinho institucional #173f5f
    doc.text('RELATÓRIO DE LOTAÇÃO DAS ATIVIDADES PRÁTICAS', textX, y + 5);

    // Metadados organizados em linhas
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(50, 65, 80);

    const linha1 = `Unidade: ${dados.unidade}   |   Semestre: ${dados.semestre_nome}   |   Período: ${dados.periodo_nome}   |   Turma: ${dados.turma_nome}   |   Grupo: ${dados.grupo_nome}`;
    doc.text(linha1, textX, y + 10.5);

    const linha2 = `Estudantes regulares: ${dados.quantidade_estudantes_regulares}   |   Alunos adicionados: ${dados.quantidade_alunos_adicionados}   |   Emitido em: ${dados.data_hora_emissao}`;
    doc.text(linha2, textX, y + 15);

    // Linha divisória
    y += 18;
    doc.setDrawColor(212, 223, 231);
    doc.setLineWidth(0.4);
    doc.line(marginLeft, y, pageWidth - marginRight, y);

    return y + 4;
  };

  let cursorY = desenharCabecalhoGeral(10);

  // Renderiza cada bloco de disciplina
  for (let idxBloco = 0; idxBloco < dados.blocos_disciplinas.length; idxBloco++) {
    const bloco = dados.blocos_disciplinas[idxBloco];

    // Se o espaço restante na página for insuficiente para iniciar o bloco, abre nova página
    if (cursorY > pageHeight - 45) {
      doc.addPage();
      cursorY = 14;
    }

    // Faixa azul-marinho com título da disciplina
    const alturaFaixa = 6.5;
    doc.setFillColor(23, 63, 95); // #173f5f
    doc.rect(marginLeft, cursorY, contentWidth, alturaFaixa, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    const tituloDisciplina = bloco.disciplina_nome.toUpperCase();
    doc.text(tituloDisciplina, pageWidth / 2, cursorY + 4.5, {align: 'center'});

    cursorY += alturaFaixa;

    // Colunas oficiais do relatório (larguras somando 269mm exatos)
    // 16 + 24 + 44 + 22 + 40 + 24 + 18 + 25 + 32 + 24 = 269
    const colunas = [
      {header: 'GRUPO', dataKey: 'grupo'},
      {header: 'MATRÍCULA', dataKey: 'matricula'},
      {header: 'ALUNO', dataKey: 'aluno'},
      {header: 'LOCAL', dataKey: 'local'},
      {header: 'ENDEREÇO', dataKey: 'endereco'},
      {header: 'DATA', dataKey: 'data'},
      {header: 'TURNO', dataKey: 'turno'},
      {header: 'HORÁRIO', dataKey: 'horario'},
      {header: 'PRECEPTOR', dataKey: 'preceptor'},
      {header: 'CONTATO DO PRECEPTOR', dataKey: 'contato'},
    ];

    // Monta as linhas de cada combinação dentro da disciplina
    const linhasTabela: Record<string, string>[] = [];
    const temMultiplasCombinacoes = bloco.combinacoes.length > 1;

    bloco.combinacoes.forEach((comb, combIdx) => {
      const datasTexto = comb.datas.join('\n');

      if (combIdx === 0 || !temMultiplasCombinacoes) {
        // Na primeira combinação (ou quando única), lista nominalmente os estudantes regulares
        for (const est of comb.estudantes_regulares) {
          linhasTabela.push({
            grupo: dados.grupo_nome,
            matricula: est.matricula,
            aluno: est.nome,
            local: comb.local_sigla,
            endereco: comb.local_endereco,
            data: datasTexto,
            turno: comb.turno,
            horario: comb.horario,
            preceptor: comb.preceptor_nome,
            contato: comb.preceptor_contato,
          });
        }
      } else {
        // Nas variações/combinações seguintes da mesma disciplina, não duplica a lista nominal completa
        linhasTabela.push({
          grupo: dados.grupo_nome,
          matricula: '—',
          aluno: `Estudantes regulares do Grupo ${dados.grupo_nome} (relação acima)`,
          local: comb.local_sigla,
          endereco: comb.local_endereco,
          data: datasTexto,
          turno: comb.turno,
          horario: comb.horario,
          preceptor: comb.preceptor_nome,
          contato: comb.preceptor_contato,
        });
      }

      // Linhas dos alunos volantes adicionados exclusivamente a esta combinação
      for (const vol of comb.alunos_volantes) {
        linhasTabela.push({
          grupo: dados.grupo_nome,
          matricula: vol.matricula,
          aluno: `${vol.nome}\n[ALUNO ADICIONADO]`,
          local: comb.local_sigla,
          endereco: comb.local_endereco,
          data: vol.data_atividade,
          turno: comb.turno,
          horario: comb.horario,
          preceptor: comb.preceptor_nome,
          contato: comb.preceptor_contato,
        });
      }
    });

    const paginaInicioTabela = doc.getNumberOfPages();

    // Renderiza a tabela da disciplina com autoTable
    autoTable(doc, {
      startY: cursorY,
      margin: {left: marginLeft, right: marginRight, top: 16, bottom: marginBottom + 4},
      columns: colunas,
      body: linhasTabela,
      theme: 'grid',
      showHead: 'everyPage',
      headStyles: {
        fillColor: [23, 63, 95], // Azul-marinho #173f5f
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
        cellPadding: 1.8,
      },
      bodyStyles: {
        fontSize: 7,
        textColor: [32, 48, 61],
        cellPadding: 1.6,
        valign: 'top',
        lineColor: [200, 212, 222],
        lineWidth: 0.1,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        grupo: {cellWidth: 16, halign: 'center'},
        matricula: {cellWidth: 24, halign: 'center'},
        aluno: {cellWidth: 44, halign: 'left'},
        local: {cellWidth: 22, halign: 'center'},
        endereco: {cellWidth: 40, halign: 'left'},
        data: {cellWidth: 24, halign: 'center'},
        turno: {cellWidth: 18, halign: 'center'},
        horario: {cellWidth: 25, halign: 'center'},
        preceptor: {cellWidth: 32, halign: 'left'},
        contato: {cellWidth: 24, halign: 'center'},
      },
      didDrawCell: (data) => {
        // Destaque visual discreto para o aluno volante
        if (
          data.column.dataKey === 'aluno' &&
          typeof data.cell.raw === 'string' &&
          data.cell.raw.includes('[ALUNO ADICIONADO]')
        ) {
          doc.setTextColor(18, 101, 95); // Tom verde-escuro institucional
        }
      },
      didDrawPage: (data) => {
        // Quando a disciplina ocupar mais de uma página:
        // repete o nome da disciplina acrescentando "(continuação)" de forma discreta
        if (data.pageNumber > paginaInicioTabela) {
          doc.setFillColor(23, 63, 95);
          doc.rect(marginLeft, 8, contentWidth, 5.5, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(255, 255, 255);
          doc.text(`${tituloDisciplina} (continuação)`, pageWidth / 2, 11.8, {align: 'center'});
        }
      },
    });

    // Atualiza a posição do cursor após a tabela
    // @ts-expect-error autoTable injects lastAutoTable on doc
    const lastTable = doc.lastAutoTable;
    cursorY = (lastTable ? lastTable.finalY : cursorY + 20) + 6;
  }

  // Rodapé em todas as páginas: "Desenvolvido por V3loz / Edgar Tavares", numeração e data
  const totalPaginas = doc.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 135, 148);

    // Linha superior do rodapé
    doc.setDrawColor(220, 230, 238);
    doc.setLineWidth(0.2);
    doc.line(marginLeft, pageHeight - marginBottom + 2, pageWidth - marginRight, pageHeight - marginBottom + 2);

    const rodapeY = pageHeight - marginBottom + 6;
    doc.text('Desenvolvido por V3loz / Edgar Tavares', marginLeft, rodapeY);
    doc.text('Relatório de Lotação das Atividades Práticas', pageWidth / 2, rodapeY, {align: 'center'});
    doc.text(`Página ${i} de ${totalPaginas}`, pageWidth - marginRight, rodapeY, {align: 'right'});
  }

  const disciplinaFiltro = dados.blocos_disciplinas.length === 1 ? dados.blocos_disciplinas[0].disciplina_nome : undefined;
  const nomeArquivo = gerarNomeArquivoLotacao({
    semestreNome: dados.semestre_nome,
    periodoNome: dados.periodo_nome,
    turmaNome: dados.turma_nome,
    grupoNome: dados.grupo_nome,
    disciplinaNome: disciplinaFiltro,
  });

  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    nomeArquivo,
    totalPaginas,
    totalDisciplinas: dados.blocos_disciplinas.length,
  };
}

export function baixarArquivoPDF(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
