// @ts-nocheck
// Gerador de PDF em arquivo, sem dependências externas.
// Existe porque window.print() não funciona no iPhone quando o app está instalado
// na tela inicial (PWA standalone) e, mesmo no Safari, só abre a folha de impressão.
// Aqui o PDF é montado direto no navegador e entregue pela folha de compartilhamento.

const PAGINA_L = 595.28; // A4 em pontos
const PAGINA_A = 841.89;
const MARGEM = 34;
const AREA_L = PAGINA_L - MARGEM * 2;
const LIMITE_INFERIOR = PAGINA_A - 46;

const PRETO = [0, 0, 0];
const CINZA_TEXTO = [71, 85, 105];
const CINZA_FRACO = [148, 163, 184];
const BORDA = [203, 213, 225];
const FUNDO_CABECALHO = [241, 245, 249];
const FUNDO_GRUPO = [226, 232, 240];
const FUNDO_CAIXA = [248, 250, 252];
const VERDE = [5, 150, 105];
const AMBAR = [180, 83, 9];

// larguras da Helvetica para os caracteres 32..126 (em milésimos do tamanho da fonte)
const LARGURAS_HELVETICA = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];

const n = (valor) => (Math.round(valor * 100) / 100).toString();
const rgb = (cor) => cor.map((c) => n(c / 255)).join(' ');

// deixa só o que a codificação WinAnsi do PDF consegue representar
function limpar(valor) {
  return String(valor ?? '')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hex(texto) {
  let saida = '';
  for (let i = 0; i < texto.length; i++) saida += texto.charCodeAt(i).toString(16).padStart(2, '0');
  return saida;
}

function larguraTexto(texto, tamanho, fonte) {
  if (fonte === 'F3') return texto.length * 0.6 * tamanho;
  let total = 0;
  for (const letra of texto) {
    const codigo = letra.normalize('NFD').charCodeAt(0);
    total += codigo >= 32 && codigo <= 126 ? LARGURAS_HELVETICA[codigo - 32] : 556;
  }
  return (total / 1000) * tamanho * (fonte === 'F2' ? 1.07 : 1);
}

// corta o texto com reticências para caber na coluna
function ajustar(valor, larguraMax, tamanho, fonte) {
  let texto = limpar(valor);
  if (larguraTexto(texto, tamanho, fonte) <= larguraMax) return texto;
  while (texto.length > 1 && larguraTexto(texto + '...', tamanho, fonte) > larguraMax) texto = texto.slice(0, -1);
  return texto.trimEnd() + '...';
}

function quebrarEmLinhas(valor, larguraMax, tamanho, fonte) {
  const linhas = [];
  let atual = '';
  limpar(valor).split(' ').forEach((palavra) => {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (atual && larguraTexto(tentativa, tamanho, fonte) > larguraMax) { linhas.push(atual); atual = palavra; }
    else atual = tentativa;
  });
  if (atual) linhas.push(atual);
  return linhas;
}

function criarDocumento() {
  const paginas = [];
  let ops = null;

  const doc = {
    y: MARGEM,

    novaPagina() { ops = []; paginas.push(ops); doc.y = MARGEM; },

    // y é a linha de base do texto, medida a partir do topo da página
    texto(x, y, valor, opcoes = {}) {
      const tamanho = opcoes.tamanho || 9;
      const fonte = opcoes.fonte || 'F1';
      const texto = limpar(valor);
      if (!texto) return;
      const largura = larguraTexto(texto, tamanho, fonte);
      let px = x;
      if (opcoes.alinhar === 'direita') px = x - largura;
      else if (opcoes.alinhar === 'centro') px = x - largura / 2;
      ops.push(`BT /${fonte} ${n(tamanho)} Tf ${rgb(opcoes.cor || PRETO)} rg ${n(px)} ${n(PAGINA_A - y)} Td <${hex(texto)}> Tj ET`);
    },

    retangulo(x, y, largura, altura, opcoes = {}) {
      const base = `${n(x)} ${n(PAGINA_A - y - altura)} ${n(largura)} ${n(altura)} re`;
      if (opcoes.fundo) ops.push(`${rgb(opcoes.fundo)} rg ${base} f`);
      if (opcoes.borda) ops.push(`${rgb(opcoes.borda)} RG ${n(opcoes.espessura || 0.6)} w ${base} S`);
    },

    linha(x1, y1, x2, y2, cor = BORDA, espessura = 0.6) {
      ops.push(`${rgb(cor)} RG ${n(espessura)} w ${n(x1)} ${n(PAGINA_A - y1)} m ${n(x2)} ${n(PAGINA_A - y2)} l S`);
    },

    finalizar() {
      const geradoEm = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      paginas.forEach((pagina, indice) => {
        ops = pagina;
        doc.texto(MARGEM, PAGINA_A - 22, `Gerado via PontoSeguro em ${geradoEm}`, { tamanho: 7, cor: CINZA_FRACO });
        doc.texto(PAGINA_L - MARGEM, PAGINA_A - 22, `Página ${indice + 1} de ${paginas.length}`, { tamanho: 7, cor: CINZA_FRACO, alinhar: 'direita' });
      });

      const fonte = (nome) => `<< /Type /Font /Subtype /Type1 /BaseFont /${nome} /Encoding /WinAnsiEncoding >>`;
      const objetos = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        `<< /Type /Pages /Kids [${paginas.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] /Count ${paginas.length} >>`,
        fonte('Helvetica'),
        fonte('Helvetica-Bold'),
        fonte('Courier'),
      ];
      paginas.forEach((pagina, i) => {
        const conteudo = pagina.join('\n');
        objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGINA_L} ${PAGINA_A}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
        objetos.push(`<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`);
      });

      // todo o conteúdo é ASCII (os textos vão em hexadecimal), então 1 caractere = 1 byte
      let pdf = '%PDF-1.4\n';
      const posicoes = [];
      objetos.forEach((corpo, i) => {
        posicoes.push(pdf.length);
        pdf += `${i + 1} 0 obj\n${corpo}\nendobj\n`;
      });
      const inicioXref = pdf.length;
      pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
      posicoes.forEach((posicao) => { pdf += `${String(posicao).padStart(10, '0')} 00000 n \n`; });
      pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF`;

      const bytes = new Uint8Array(pdf.length);
      for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i);
      return bytes;
    },
  };

  doc.novaPagina();
  return doc;
}

function desenharTitulo(doc, titulo, subtitulo, valorSubtitulo) {
  doc.texto(MARGEM, doc.y + 14, titulo, { tamanho: 14, fonte: 'F2' });
  doc.linha(MARGEM, doc.y + 21, PAGINA_L - MARGEM, doc.y + 21, BORDA, 1.4);
  doc.texto(MARGEM, doc.y + 35, subtitulo, { tamanho: 9, cor: CINZA_TEXTO });
  doc.texto(MARGEM + larguraTexto(limpar(subtitulo), 9, 'F1') + 4, doc.y + 35, valorSubtitulo, { tamanho: 9, fonte: 'F2' });
  doc.y += 48;
}

function desenharSecao(doc, titulo) {
  doc.texto(MARGEM, doc.y + 9, titulo.toUpperCase(), { tamanho: 9, fonte: 'F2' });
  doc.linha(MARGEM, doc.y + 13, PAGINA_L - MARGEM, doc.y + 13);
  doc.y += 19;
}

const ALTURA_LINHA = 15;

// linhas: { celulas: [{ texto, fonte, cor }] } ou { grupo: 'texto', total: 'texto' }
function desenharTabela(doc, colunas, linhas) {
  const cabecalho = () => {
    doc.retangulo(MARGEM, doc.y, AREA_L, ALTURA_LINHA, { fundo: FUNDO_CABECALHO, borda: BORDA });
    let x = MARGEM;
    colunas.forEach((coluna) => {
      const direita = coluna.alinhar === 'direita';
      doc.texto(direita ? x + coluna.largura - 5 : x + 5, doc.y + 10, coluna.titulo.toUpperCase(), { tamanho: 7, fonte: 'F2', alinhar: coluna.alinhar });
      x += coluna.largura;
    });
    doc.y += ALTURA_LINHA;
  };

  cabecalho();

  linhas.forEach((linha) => {
    // um grupo nunca fica sozinho no pé da página
    const espacoNecessario = linha.grupo ? ALTURA_LINHA * 2 : ALTURA_LINHA;
    if (doc.y + espacoNecessario > LIMITE_INFERIOR) { doc.novaPagina(); cabecalho(); }

    if (linha.grupo) {
      doc.retangulo(MARGEM, doc.y, AREA_L, ALTURA_LINHA, { fundo: FUNDO_GRUPO, borda: BORDA });
      const larguraTotal = larguraTexto(limpar(linha.total), 8, 'F2');
      doc.texto(MARGEM + 5, doc.y + 10.5, ajustar(linha.grupo, AREA_L - larguraTotal - 24, 8, 'F2'), { tamanho: 8, fonte: 'F2' });
      doc.texto(PAGINA_L - MARGEM - 5, doc.y + 10.5, linha.total, { tamanho: 8, fonte: 'F2', cor: VERDE, alinhar: 'direita' });
    } else {
      doc.retangulo(MARGEM, doc.y, AREA_L, ALTURA_LINHA, { borda: BORDA });
      let x = MARGEM;
      colunas.forEach((coluna, i) => {
        const celula = linha.celulas[i] || {};
        const fonte = celula.fonte || 'F1';
        const direita = coluna.alinhar === 'direita';
        if (i > 0) doc.linha(x, doc.y, x, doc.y + ALTURA_LINHA);
        doc.texto(direita ? x + coluna.largura - 5 : x + 5, doc.y + 10.5, ajustar(celula.texto, coluna.largura - 10, 8, fonte), { tamanho: 8, fonte, cor: celula.cor, alinhar: coluna.alinhar });
        x += coluna.largura;
      });
    }
    doc.y += ALTURA_LINHA;
  });
}

const COLUNAS_PONTO = [
  { titulo: 'Data', largura: 62 },
  { titulo: 'Obra / Local', largura: AREA_L - 62 - 55 - 84 - 74 - 68 },
  { titulo: 'Entrada', largura: 55 },
  { titulo: 'Intervalo', largura: 84 },
  { titulo: 'Saída', largura: 74 },
  { titulo: 'Total Dia', largura: 68, alinhar: 'direita' },
];

const formatarJornada = (minutos) => (minutos > 0 ? `${Math.floor(minutos / 60)}h ${(minutos % 60).toString().padStart(2, '0')}m` : '-');

function linhaDoDia(dia, textoSemSaida) {
  const traco = { texto: '-', cor: CINZA_FRACO };
  if (dia.isEspecial) {
    return { celulas: [{ texto: dia.data, fonte: 'F2' }, { texto: dia.isEspecial, fonte: 'F2', cor: AMBAR }, traco, traco, traco, traco] };
  }
  return {
    celulas: [
      { texto: dia.data, fonte: 'F2' },
      { texto: dia.entrada?.obra || dia.saida?.obra || '-', cor: CINZA_TEXTO },
      { texto: dia.entrada ? dia.entrada.hora : '-' },
      { texto: dia.saida ? (dia.intervaloLabel || 'Sem pausa') : '-' },
      { texto: dia.saida ? dia.saida.hora : textoSemSaida },
      { texto: formatarJornada(dia.minutosTrabalhadosDia), fonte: 'F2' },
    ],
  };
}

function desenharCertificado(doc, extrato) {
  const folha = extrato.folha;
  doc.novaPagina();

  const topo = doc.y;
  const x = MARGEM + 28;
  const largura = AREA_L - 56;
  const centro = PAGINA_L / 2;
  let y = topo + 44;

  doc.texto(centro, y, 'CERTIFICADO DE ASSINATURA ELETRÔNICA', { tamanho: 16, fonte: 'F2', alinhar: 'centro' });
  y += 10;
  doc.linha(x, y, x + largura, y, PRETO, 1.2);
  y += 16;
  quebrarEmLinhas('Documento de validade jurídica amparado pela Medida Provisória nº 2.200-2/2001 e Lei 14.063/2020.', largura, 8.5, 'F2').forEach((linha) => {
    doc.texto(centro, y, linha, { tamanho: 8.5, fonte: 'F2', alinhar: 'centro' });
    y += 12;
  });

  y += 16;
  quebrarEmLinhas('O presente documento certifica, para todos os fins de direito e comprovação junto a Justiça do Trabalho, que o colaborador abaixo identificado validou, conferiu e ASSINOU ELETRONICAMENTE o espelho de controle de jornada (Folha de Ponto) referente à competência descrita.', largura, 9.5, 'F1').forEach((linha) => {
    doc.texto(x, y, linha, { tamanho: 9.5 });
    y += 15;
  });

  y += 12;
  const dataAssinatura = folha.data_assinatura ? new Date(folha.data_assinatura).toLocaleString('pt-BR') : 'Não registrado';
  const campos = [
    ['COLABORADOR:', extrato.nome],
    ['CPF DO ASSINANTE:', folha.perfis?.cpf || extrato.cpf || 'Não registrado'],
    ['COMPETÊNCIA DA FOLHA:', folha.mes_ano],
    null,
    ['DATA E HORA DO ACEITE:', dataAssinatura],
    ['RASTREAMENTO DE REDE (IP):', folha.ip_assinatura || 'Não registrado'],
    ['COORDENADA GEOGRÁFICA (GPS):', folha.gps_assinatura || 'Não registrado'],
  ];
  const alturaCaixa = 22 + campos.length * 18;
  doc.retangulo(x, y, largura, alturaCaixa, { fundo: FUNDO_CAIXA, borda: BORDA });
  let yCampo = y + 22;
  campos.forEach((campo) => {
    if (!campo) { doc.linha(x + 14, yCampo - 6, x + largura - 14, yCampo - 6); yCampo += 18; return; }
    doc.texto(x + 14, yCampo, campo[0], { tamanho: 9, fonte: 'F2' });
    const inicioValor = x + 14 + larguraTexto(limpar(campo[0]), 9, 'F2') + 6;
    doc.texto(inicioValor, yCampo, ajustar(campo[1], x + largura - 14 - inicioValor, 9, 'F1'), { tamanho: 9 });
    yCampo += 18;
  });
  y += alturaCaixa + 30;

  doc.texto(x, y, 'CHAVE CRIPTOGRÁFICA DE IMUTABILIDADE (HASH SHA-256):', { tamanho: 8, fonte: 'F2' });
  y += 8;
  const hash = limpar(folha.hash_auditoria || 'Não registrado');
  const porLinha = Math.floor((largura - 20) / (0.6 * 8));
  const linhasHash = [];
  for (let i = 0; i < hash.length; i += porLinha) linhasHash.push(hash.slice(i, i + porLinha));
  doc.retangulo(x, y, largura, 14 + linhasHash.length * 11, { fundo: FUNDO_CABECALHO, borda: BORDA });
  linhasHash.forEach((linha, i) => doc.texto(x + 10, y + 15 + i * 11, linha, { tamanho: 8, fonte: 'F3' }));
  y += 14 + linhasHash.length * 11 + 30;

  // moldura dupla do certificado
  doc.retangulo(MARGEM, topo, AREA_L, y - topo, { borda: [30, 41, 59], espessura: 1.2 });
  doc.retangulo(MARGEM + 4, topo + 4, AREA_L - 8, y - topo - 8, { borda: [30, 41, 59], espessura: 0.5 });
}

// PDF individual: espelho do colaborador + certificado de assinatura (quando assinado)
export function gerarPdfExtrato({ competencia, extrato }) {
  const doc = criarDocumento();
  desenharTitulo(doc, 'DEMONSTRATIVO INDIVIDUAL DE JORNADA', 'Competência Fiscal:', competencia);

  desenharSecao(doc, '1. Dados do Colaborador');
  const metade = AREA_L / 2;
  doc.retangulo(MARGEM, doc.y, AREA_L, 30, { borda: BORDA });
  doc.linha(MARGEM + metade, doc.y, MARGEM + metade, doc.y + 30);
  doc.texto(MARGEM + 6, doc.y + 10, 'COLABORADOR', { tamanho: 6.5, fonte: 'F2', cor: CINZA_TEXTO });
  doc.texto(MARGEM + 6, doc.y + 23, ajustar(extrato.nome, metade - 12, 10, 'F2'), { tamanho: 10, fonte: 'F2' });
  doc.texto(MARGEM + metade + 6, doc.y + 10, 'FUNÇÃO / CARGO', { tamanho: 6.5, fonte: 'F2', cor: CINZA_TEXTO });
  doc.texto(MARGEM + metade + 6, doc.y + 23, ajustar(extrato.cargo, metade - 12, 10, 'F2'), { tamanho: 10, fonte: 'F2' });
  doc.y += 42;

  desenharSecao(doc, '2. Espelho de Ponto Detalhado');
  desenharTabela(doc, COLUNAS_PONTO, (extrato.logs || []).map((dia) => linhaDoDia(dia, '-')));

  if (doc.y + 44 > LIMITE_INFERIOR) doc.novaPagina();
  doc.y += 10;
  doc.retangulo(MARGEM, doc.y, AREA_L, 26, { fundo: FUNDO_CAIXA, borda: BORDA });
  doc.texto(MARGEM + 10, doc.y + 16.5, 'SALDO ACUMULADO:', { tamanho: 9, fonte: 'F2' });
  doc.texto(PAGINA_L - MARGEM - 10, doc.y + 17.5, extrato.horasFormatadas, { tamanho: 12, fonte: 'F2', alinhar: 'direita' });
  doc.y += 26;

  if (extrato.folha?.status === 'assinado') desenharCertificado(doc, extrato);

  return doc.finalizar();
}

// PDF geral: todos os colaboradores do filtro atual, um bloco por colaborador
export function gerarPdfGeral({ inicio, fim, funcionarios }) {
  const doc = criarDocumento();
  desenharTitulo(doc, 'RELATÓRIO GERENCIAL DE FECHAMENTO', 'Apuração do Sistema:', `${inicio} até ${fim}`);

  const linhas = [];
  (funcionarios || []).forEach((func) => {
    linhas.push({ grupo: `${String(func.nome || '').toUpperCase()}  |  ${String(func.cargo || '').toUpperCase()}`, total: `TOTAL ACUMULADO: ${func.horasFormatadas}` });
    (func.logs || []).forEach((dia) => linhas.push(linhaDoDia(dia, dia.minutosTrabalhadosDia === 0 ? 'Em andamento' : '-')));
  });
  desenharTabela(doc, COLUNAS_PONTO, linhas);

  return doc.finalizar();
}

export function nomeArquivoPdf(prefixo, ...partes) {
  const limpo = partes
    .map((parte) => String(parte ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
    .filter(Boolean);
  return `${[prefixo, ...limpo].join('-')}.pdf`;
}

// iPhone/iPad (o iPadOS se apresenta como Mac com tela de toque)
export function ehAparelhoApple() {
  const agente = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(agente) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Entrega o arquivo: folha de compartilhamento (WhatsApp, e-mail, Arquivos) ou download.
export async function entregarPdf(bytes, nomeArquivo) {
  const blob = new Blob([bytes], { type: 'application/pdf' });

  if (typeof File !== 'undefined' && navigator.canShare) {
    const arquivo = new File([blob], nomeArquivo, { type: 'application/pdf' });
    if (navigator.canShare({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: nomeArquivo });
        return 'compartilhado';
      } catch (erro) {
        if (erro?.name === 'AbortError') return 'cancelado';
        // qualquer outra falha cai no download abaixo
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'baixado';
}
