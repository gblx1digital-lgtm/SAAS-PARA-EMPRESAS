/**
 * Testes do avaliador e do corretor da metodologia nova de qualidade, sem navegador e sem IA de verdade (a IA é um
 * servidor falso aqui mesmo):
 * 1. O avaliador (src/site/avaliacao.js): o pedido com as capturas rotuladas (C), as medições (M) e os textos da
 *    página (T), sem a justificativa do criador; nota 9 ou 10 sem evidência não conta; desempenho e funcionalidades vêm
 *    das medições; os tetos do navegador limitam a nota da IA; o quanto falta, a regressão e a confirmação;
 * 2. O corretor (src/site/criativo/correcao.js): operações aceitas e recusadas (com o motivo) pelas regras de hoje,
 *    o resto do site idêntico (cada operação é montada e conferida; a que mudaria outra parte é desfeita), o projeto
 *    original intacto, as alavancas do celular no CSS, o foco das correções e o pedido da IA;
 * 3. A IA simulada: ia.avaliarSite e ia.corrigirSite com esforço alto, em streaming, com as imagens e o custo
 *    registrado.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
delete process.env.ANTHROPIC_BASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-agentes-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const AV = require('../src/site/avaliacao');
const revisao = require('../src/site/revisao');
const C = require('../src/site/criativo/correcao');
const D = require('../src/site/criativo/dna');
const tokens = require('../src/site/criativo/tokens');
const KP = require('../src/site/criativo/pagina');
const { CASOS, leadDe } = require('./fixtures/criativo-casos');
const BB = require('./fixtures/criativo-casos-barbearia');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const textoDe = (blocos) => blocos.filter(b => b.type === 'text').map(b => b.text).join('\n');

// ─── Uma conferência de mentira (com as capturas na pasta) ────────────────────
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-agentes-capturas-'));
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
const ARQUIVOS = ['celular-topo.jpg', 'celular-390-topo.jpg', 'celular-430-topo.jpg', 'tablet-topo.jpg', 'computador-topo.jpg', 'celular-390-pagina.jpg', 'computador-pagina.jpg',
  'secao-390-01.jpg', 'secao-1440-01.jpg', 'secao-390-02.jpg', 'secao-1440-02.jpg', 'agendar-390-servico.jpg', 'painel-390-inicio.jpg', 'estado-menu.jpg', 'estado-form-erro.jpg'];
for (const a of ARQUIVOS) fs.writeFileSync(path.join(PASTA, a), JPG);
function conferencia(extra = {}) {
  return {
    disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, motivosTeto: {}, medidas: {}, interacoes: {},
    telas: [360, 390, 430, 768, 1440],
    testes: [
      { nome: 'menu', largura: 390, essencial: true, ok: true },
      { nome: 'agendamento', largura: 390, essencial: true, ok: true },
      { nome: 'carrossel', largura: 1440, essencial: false, ok: true }
    ],
    uso: { desempenho: { nota: 10, motivos: [], nivel: 'excelente' }, carregamento: { lcpMs: 1800, cls: 0.01, tbtMs: 90, pesoKb: 900 } },
    secoes: [
      { id: 'tratamentos', c: 'tratamentos:indice', arte: 'tratamentos:indice', titulo: 'Tratamentos', celular: 'secao-390-01.jpg', computador: 'secao-1440-01.jpg' },
      { id: 'clinica', c: 'clinica:manifesto', titulo: 'A clínica', celular: 'secao-390-02.jpg', computador: 'secao-1440-02.jpg' }
    ],
    textos: { suspeitos: [], secoes: [{ id: 'tratamentos', c: 'tratamentos:indice', titulo: 'Tratamentos', texto: 'Limpeza, clareamento e implantes com hora marcada.' }, { id: 'clinica', titulo: 'A clínica', texto: 'Atendimento no centro de Campinas desde a reforma da sala.' }] },
    demonstracao: { ok: true, falta: [] },
    ...extra
  };
}
/** Uma resposta do avaliador: nota 10 com evidência em todos os critérios da IA, com as trocas pedidas. */
function respostaAvaliador(trocas = {}) {
  const notas = {};
  for (const id of AV.DA_IA) notas[id] = { nota: 10, justificativa: `Bom em ${id}.`, evidencias: [`C1 mostra ${id}`], problema: '', onde: '', comparacao: '' };
  for (const [id, v] of Object.entries(trocas)) notas[id] = { ...notas[id], ...v };
  return { notas, pontosFortes: ['A primeira tela com a foto da sala (C2)'], reescrever: [], inventado: [], resumo: 'Site bom.' };
}

(async () => {
  // ─── 1. O avaliador ──────────────────────────────────────────────────────────
  console.log('\n1. O avaliador (src/site/avaliacao.js)');
  const { lead: leadOd } = leadDe(CASOS[0]);
  const conf = conferencia();
  const ped = AV.pedido(leadOd, conf, PASTA, {});
  const txt = textoDe(ped.blocos);
  const imagens = ped.blocos.filter(b => b.type === 'image');
  check('1. o pedido leva cada captura da pasta com o rótulo (C1, C2...) e a legenda, na ordem: primeiras telas, página inteira, seções, agendamento, painel e estados',
    imagens.length === ARQUIVOS.length && ped.rotulos.C1 === 'celular-topo.jpg' && ped.rotulos.C5 === 'computador-topo.jpg' && ped.rotulos.C6 === 'celular-390-pagina.jpg'
    && Object.values(ped.rotulos).includes('estado-menu.jpg') && /C1: Primeira tela no celular de 360 px/.test(txt) && /Seção 1 \(Tratamentos\) no celular/.test(txt),
    JSON.stringify(ped.rotulos));
  check('1. as medições (M) e os textos da página (T) entram com rótulo; a ficha da empresa vai junto (para conferir os fatos)',
    /<medicoes>\nM1: /.test(txt) && /<textos_da_pagina>\nT1 \(Tratamentos\):/.test(txt) && /<ficha>/.test(txt) && ped.validos.has('M1') && ped.validos.has('T2') && ped.validos.has('C3'));
  const dnaOd = D.criativoDe(leadOd.previa.projeto);
  check('1. a justificativa do criador ("por que combina") e o conceito não chegam ao avaliador',
    !txt.includes(dnaOd.conceito.porque || '§§') && !/Por que combina/.test(txt) && !/conceito/i.test(txt.replace(/sem conceito/gi, '')));
  check('1. o critério do nicho (odontologia: CRO, sem promessa, o selo "Imagem ilustrativa") entra no pedido', /Imagem ilustrativa/.test(txt) && /CRO/.test(txt));
  const pedViz = AV.pedido(leadOd, conf, PASTA, { vizinhos: [{ legenda: 'Clínica Antiga, primeira tela no celular', base64: JPG.toString('base64') }] });
  check('1. os sites parecidos (V) vão só para comparar a personalização e não contam como evidência',
    /V1: Clínica Antiga/.test(textoDe(pedViz.blocos)) && /não contam como evidência/.test(textoDe(pedViz.blocos)) && !pedViz.validos.has('V1'));
  const pedHist = AV.pedido(leadOd, conf, PASTA, {
    historico: { rodada: 2, anterior: AV.combinar(respostaAvaliador({ impacto: { nota: 7, problema: 'Abertura fraca.', evidencias: ['C2'] } }), conf, { validos: ped.validos }), mudancas: ['primeira dobra: ponta → moldura'], antes: [{ legenda: 'primeira tela 390', arquivo: 'celular-390-topo.jpg', pasta: PASTA }] }
  });
  const txtHist = textoDe(pedHist.blocos);
  check('1. da 2ª rodada em diante: a avaliação anterior, o que mudou e o antes (A1), pedindo melhorou/piorou/igual em cada critério',
    /rodada 2/.test(txtHist) && /<avaliacao_anterior>[\s\S]*impacto: 7/.test(txtHist) && /primeira dobra: ponta → moldura/.test(txtHist) && /A1: antes da correção/.test(txtHist) && /melhorou, piorou ou igual/.test(txtHist));

  const q10 = AV.combinar(respostaAvaliador(), conf, { validos: ped.validos });
  check('1. tudo 10 com evidência e as medições excelentes: média 10, passa', q10.media === 10 && q10.minima === 10 && q10.completa && AV.notasPassam(q10) && AV.falta(q10) === 0, JSON.stringify({ m: q10.media, min: q10.minima }));
  check('1. desempenho e funcionalidades são medidos (marca "medido"), não opinião da IA',
    q10.notas.desempenho.medido && q10.notas.funcionalidades.medido && q10.notas.desempenho.ia === null && /LCP 1800 ms/.test(q10.notas.desempenho.justificativa) && /Todos os 3 testes/.test(q10.notas.funcionalidades.justificativa));
  const qSem = AV.combinar(respostaAvaliador({ identidade: { evidencias: ['a paleta é bonita'] }, textos: { evidencias: ['C99 mostra'] } }), conf, { validos: ped.validos });
  check('1. nota 10 sem evidência (sem rótulo, ou com um rótulo que não existe) não conta: fica 8, com o motivo',
    qSem.notas.identidade.nota === 8 && qSem.notas.identidade.semEvidencia && qSem.notas.textos.nota === 8 && /sem evidência/.test(qSem.notas.identidade.problema) && !AV.notasPassam(qSem),
    JSON.stringify([qSem.notas.identidade.nota, qSem.notas.textos.nota]));
  const confLimites = conferencia({
    tetos: { mobile: 8, funcionalidades: 9, desempenho: 8 }, motivosTeto: { mobile: ['O botão principal some no celular (aparece no computador).'], funcionalidades: ['Falhou um teste secundário.'] },
    testes: [{ nome: 'menu', largura: 390, essencial: true, ok: true }, { nome: 'carrossel', largura: 390, essencial: false, ok: false, detalhe: 'o slide não mudou' }],
    uso: { desempenho: { nota: 7, motivos: ['LCP 3,4 s'], nivel: 'aceitavel' }, carregamento: { lcpMs: 3400, cls: 0.04, tbtMs: 200, pesoKb: 1500 } }
  });
  const qLim = AV.combinar(respostaAvaliador(), confLimites, { validos: ped.validos });
  check('1. o teto medido limita a nota da IA (celular 10 → 8), com o motivo do navegador e a nota que a IA tinha dado',
    qLim.notas.mobile.nota === 8 && qLim.notas.mobile.ia === 10 && /some no celular/.test(qLim.notas.mobile.problema) && /deu 10; limitada a 8/.test(qLim.notas.mobile.problema));
  check('1. desempenho pelas medições (7: o menor entre a nota medida e o teto) e funcionalidades 9 com um teste secundário falhando',
    qLim.notas.desempenho.nota === 7 && qLim.notas.funcionalidades.nota === 9 && /carrossel \(390 px, secundário\): o slide não mudou/.test(qLim.notas.funcionalidades.problema || qLim.notas.funcionalidades.justificativa),
    JSON.stringify([qLim.notas.desempenho.nota, qLim.notas.funcionalidades.nota]));
  const qEss = AV.combinar(respostaAvaliador(), conferencia({ tetos: { funcionalidades: 5 }, testes: [{ nome: 'agendamento', largura: 390, essencial: true, ok: false, detalhe: 'não confirmou' }] }), { validos: ped.validos });
  check('1. teste essencial falhando: funcionalidades 5 (bloqueia)', qEss.notas.funcionalidades.nota === 5 && !AV.notasPassam(qEss));
  check('1. o quanto falta: 2 pontos no critério com 7, mais a média; 0 quando passa',
    AV.falta(AV.combinar(respostaAvaliador({ impacto: { nota: 7, evidencias: ['C2'] } }), conf, { validos: ped.validos })) === 2 && AV.falta(q10) === 0);
  const q9 = AV.combinar(respostaAvaliador(Object.fromEntries(AV.DA_IA.map(id => [id, { nota: 9 }]))), conf, { validos: ped.validos });
  check('1. 9 em tudo da IA (média 9,2 com as medições 10) não passa: faltam pontos para a média 9,5', !AV.notasPassam(q9) && AV.falta(q9) > 0 && q9.minima === 9, JSON.stringify({ m: q9.media, f: AV.falta(q9) }));
  const regr = AV.regressoes(q10, qLim, conf, confLimites);
  check('1. regressão: os critérios que estavam em 10 e caíram abaixo de 9 (o celular e o desempenho), com o motivo; o que continua em 9 ou mais não conta',
    regr.length === 2 && regr.some(r => new RegExp(`^${revisao.NOMES.mobile} caiu de 10 para 8 \\(.*some no celular`).test(r)) && regr.some(r => new RegExp(`^${revisao.NOMES.desempenho} caiu de 10 para 7`).test(r)), JSON.stringify(regr));
  const confTeste = conferencia({ testes: [{ nome: 'menu', largura: 390, essencial: true, ok: false, detalhe: 'o menu não abriu' }] });
  check('1. regressão: o teste de uso que passava e falhou aparece com o detalhe', AV.regressoes(q10, q10, conf, confTeste).some(r => /"menu" \(390 px\) passava e falhou: o menu não abriu/.test(r)));
  const conf2 = AV.confirmar(q10, AV.combinar(respostaAvaliador({ textos: { nota: 9 } }), conf, { validos: ped.validos }));
  check('1. confirmação: as duas avaliações passam → confirmada, e fica a de média menor', conf2.confirmada && conf2.qualidade.notas.textos.nota === 9);
  const conf3 = AV.confirmar(q10, qSem);
  check('1. confirmação: a segunda não passa → não confirmada (fica a que não passou)', !conf3.confirmada && conf3.qualidade === qSem);

  // ─── 2. O corretor ───────────────────────────────────────────────────────────
  console.log('\n2. O corretor (src/site/criativo/correcao.js)');
  const p0 = leadOd.previa.projeto;
  const original = JSON.stringify(p0);
  const dna0 = D.criativoDe(p0);
  const ops = [
    { tipo: 'celular', alvo: '', campo: 'titulo', valor: 'menor', criterio: 'mobile', motivo: 'O título quebra em 5 linhas em 360 px (C1).' },
    { tipo: 'estilo', alvo: '', campo: 'botao_forma', valor: 'chanfrado', criterio: 'identidade', motivo: 'x' },
    { tipo: 'estilo', alvo: '', campo: 'separador', valor: 'xyz', criterio: 'fluidez', motivo: 'x' },
    { tipo: 'textos', alvo: '', campo: 'sobre.texto', valor: 'Nota 4,9 no Google com 300 avaliações de pacientes.', criterio: 'textos', motivo: 'x' },
    { tipo: 'textos', alvo: '', campo: 'final.texto', valor: 'Consulta de avaliação por R$ 150 nesta semana.', criterio: 'comercial', motivo: 'x' },
    { tipo: 'textos', alvo: '', campo: 'final.titulo', valor: 'Sua próxima consulta começa com uma conversa', criterio: 'textos', motivo: 'Título genérico (T9).' },
    { tipo: 'secao', alvo: 'final', campo: 'posicao', valor: 'antes:tratamentos', criterio: 'fluidez', motivo: 'x' },
    { tipo: 'nada', alvo: '', campo: '', valor: '', criterio: '', motivo: '' },
    { tipo: 'css', alvo: '', campo: '', valor: '.c-topo{position:fixed}', criterio: 'animacoes', motivo: 'x' },
    { tipo: 'textos', alvo: '', campo: 'titulos.equipe', valor: 'Quem cuida de você aqui', criterio: 'personalizacao', motivo: 'x' },
    { tipo: 'textos', alvo: '', campo: 'sobre.texto', valor: 'O melhor dentista da cidade, com garantia de resultado.', criterio: 'textos', motivo: 'x' },
    { tipo: 'textos', alvo: '', campo: 'catalogo.itens.0.icone', valor: 'dente', criterio: 'textos', motivo: 'x' }
  ];
  const r = C.aplicar(leadOd, p0, ops, {});
  const aceitas = r.aceitas.map(a => a.texto);
  const motivo = (campo, valor) => ((r.recusadas.find(x => x.op.campo === campo && (valor === undefined || x.op.valor === valor)) || {}).motivo || '');
  check('2. o projeto original não muda (a correção trabalha numa cópia)', JSON.stringify(p0) === original);
  check('2. aceitas: o título do celular, o título final e o título próprio da equipe',
    r.aceitas.length === 3 && aceitas.some(t => /celular: tamanho do título padrão → menor/.test(t)) && aceitas.some(t => /final\.titulo/.test(t)) && aceitas.some(t => /título de equipe/.test(t)), JSON.stringify(aceitas));
  check('2. recusada a opção que a direção não aceita (luxo sem botão chanfrado), com o motivo', /não combina com a direção luxo/.test(motivo('botao_forma')));
  check('2. recusado o valor que não existe, com as opções', /não é uma opção de separadores \(nenhum, linha/.test(motivo('separador')));
  check('2. recusado o texto que fala de avaliações e o que fala de preço (a conferência de sempre)', /avaliações/.test(motivo('sobre.texto', ops[3].valor)) && /preço/.test(motivo('final.texto')));
  check('2. recusado o texto com promessa e superlativo na odontologia (regras do CFO)', /CFO/.test(motivo('sobre.texto', ops[10].valor)));
  check('2. recusados: o final antes das outras seções, o tipo que não existe, o CSS que prende na tela e um campo que não é texto (o ícone)',
    /final fica por último/.test(motivo('posicao')) && r.recusadas.some(x => /tipo "nada" não existe/.test(x.motivo)) && /position/.test((r.recusadas.find(x => x.op.tipo === 'css') || {}).motivo || '') && /não existe no projeto/.test(motivo('catalogo.itens.0.icone')));
  const dnaR = D.criativoDe(r.projeto);
  check('2. o resto do site fica idêntico: a direção, o plano, as cores, o estilo exclusivo e os outros textos (nada em "fora")',
    r.fora.length === 0 && dnaR.primeira_dobra === dna0.primeira_dobra && JSON.stringify(dnaR.plano) === JSON.stringify(dna0.plano) && JSON.stringify(dnaR.paleta) === JSON.stringify(dna0.paleta)
    && (dnaR.css || '') === (dna0.css || '') && r.projeto.textos.sobre.texto === p0.textos.sobre.texto && r.projeto.textos.abertura.titulo === p0.textos.abertura.titulo, JSON.stringify(r.fora));
  check('2. as mudanças aceitas estão no projeto novo', dnaR.celular && dnaR.celular.titulo === 'menor' && r.projeto.textos.final.titulo === 'Sua próxima consulta começa com uma conversa' && r.projeto.textos.titulos.equipe === 'Quem cuida de você aqui');
  const leadR = { ...leadOd, previa: { ...leadOd.previa, projeto: r.projeto } };
  const cssR = KP.css(leadR, { r: { fonteCss: (a) => `/fontes/${a}` } });
  const cssO = KP.css(leadOd, { r: { fonteCss: (a) => `/fontes/${a}` } });
  check('2. a alavanca do celular vira CSS só até 599 px (o título da abertura menor); o site sem alavanca não muda',
    /@media \(max-width: 599px\) \{\n  html\.v3 \.c-dobra \.hero-tit \{ --c-tit-escala: [\d.]+; \}/.test(cssR) && !/max-width: 599px/.test(cssO) && cssR.replace(/@media \(max-width: 599px\) \{[\s\S]*?\n\}\n/, '') === cssO);
  const html = KP.pagina(leadR, { ehDemo: true });
  check('2. a página monta com as mudanças', typeof html === 'string' && html.includes('Sua próxima consulta começa com uma conversa') && html.includes('Quem cuida de você aqui'));

  // A operação que mudaria outra parte do site é desfeita (estrito) e passa sem estrito (nível 3), com o efeito em "fora"
  const opDobra = [{ tipo: 'abertura', alvo: '', campo: 'primeira_dobra', valor: 'colagem', criterio: 'impacto', motivo: 'x' }];
  const rE = C.aplicar(leadOd, p0, opDobra, {});
  const rL = C.aplicar(leadOd, p0, opDobra, { estrito: false });
  check('2. estrito: a primeira dobra que tiraria as fotos de outra seção é desfeita, com o que mudaria',
    rE.projeto === null && /mudaria também o que não foi pedido \(.*seção estrutura saiu/.test((rE.recusadas[0] || {}).motivo || ''), JSON.stringify(rE.recusadas));
  check('2. sem estrito (nível 3, recompor): fica, e o efeito da montagem aparece em "fora"',
    rL.projeto && D.criativoDe(rL.projeto).primeira_dobra === 'colagem' && rL.fora.includes('seção estrutura saiu'), JSON.stringify(rL.fora));
  const rMont = C.aplicar(leadOd, p0, [{ tipo: 'secao', alvo: 'momentos', campo: 'desenho', valor: 'numerado', criterio: 'fluidez', motivo: 'x' }], {});
  check('2. o desenho que a montagem não mantém (a estrutura da clínica trocou) volta como recusado, com o que ficou',
    rMont.projeto === null && /a montagem não manteve a mudança \(plano\.momentos\.desenho ficou/.test((rMont.recusadas[0] || {}).motivo || ''), JSON.stringify(rMont.recusadas));
  const rSec = C.aplicar(leadOd, p0, [{ tipo: 'secao', alvo: 'tratamentos', campo: 'desenho', valor: 'cartoes', criterio: 'personalizacao', motivo: 'x' }, { tipo: 'secao', alvo: 'duvidas', campo: 'tom', valor: 'escuro', criterio: 'fluidez', motivo: 'x' }], {});
  const planoSec = D.criativoDe(rSec.projeto).plano;
  check('2. seção: o desenho e o fundo mudam só na seção pedida',
    planoSec.find(s => s.secao === 'tratamentos').desenho === 'cartoes' && planoSec.find(s => s.secao === 'duvidas').tom === 'escuro' && rSec.fora.length === 0
    && planoSec.filter(s => !['tratamentos', 'duvidas'].includes(s.secao)).every(s => { const o = dna0.plano.find(x => x.secao === s.secao); return o && o.desenho === s.desenho && (o.tom || '') === (s.tom || ''); }));
  const rFoco = C.aplicar(leadOd, p0, [{ tipo: 'estilo', alvo: '', campo: 'cantos', valor: 'retos', criterio: 'textos', motivo: 'x' }, { tipo: 'textos', alvo: '', campo: 'final.titulo', valor: 'Marque a primeira conversa no centro', criterio: 'textos', motivo: 'x' }], { foco: C.FOCOS.textos });
  check('2. foco "Aprimorar textos": a operação de estilo fica de fora (recusada pelo foco); o texto passa',
    rFoco.aceitas.length === 1 && /fora do foco desta correção \(Aprimorar textos\)/.test(rFoco.recusadas[0].motivo));
  const semMovel = copia(p0);
  delete semMovel.criativo.movel;
  const rComp = C.aplicar(leadOd, semMovel, [ops[0]], { componentes: true });
  check('2. o site corrigido ganha as peças de hoje (a foto no topo da primeira tela do celular), registradas à parte',
    D.criativoDe(rComp.projeto).movel === 'foto' && rComp.atualizacoes.length === 1 && rComp.fora.length === 0);
  const rNada = C.aplicar(leadOd, p0, [ops[1], ops[2]], {});
  check('2. sem nenhuma operação aceita: nenhum projeto novo', rNada.projeto === null && rNada.recusadas.length === 2);
  const resumoOps = C.resumoDasOperacoes(r);
  check('2. o resumo das operações (para o painel e a próxima rodada): o que foi feito, com o critério, e o recusado com o motivo',
    resumoOps.aceitas.some(t => /\[mobile\]/.test(t)) && resumoOps.recusadas.some(t => /estilo botao_forma = chanfrado: chanfrado não combina/.test(t)));

  // Barbearia: o celular (a foto da abertura mais alta) e um fundo de seção
  const { lead: leadBb } = BB.leadDe(BB.CASOS[0]);
  const pB = leadBb.previa.projeto;
  const secB = D.criativoDe(pB).plano.find(s => s.secao !== 'rodape' && s.secao !== 'final');
  const tomNovo = D.TONS.find(t => t !== (secB.tom || '') && t !== 'cor') || 'alt';
  const rB = C.aplicar(leadBb, pB, [
    { tipo: 'celular', alvo: '', campo: 'foto', valor: 'alta', criterio: 'impacto', motivo: 'x' },
    { tipo: 'secao', alvo: secB.secao, campo: 'tom', valor: tomNovo, criterio: 'fluidez', motivo: 'x' },
    { tipo: 'abertura', alvo: '', campo: 'cta', valor: 'Agendar meu corte', criterio: 'comercial', motivo: 'x' }
  ], {});
  const cssB = KP.css({ ...leadBb, previa: { ...leadBb.previa, projeto: rB.projeto } }, { r: { fonteCss: (a) => `/fontes/${a}` } });
  check('2. barbearia: a foto da abertura mais alta no celular (4:3), o fundo de uma seção e o botão da abertura',
    rB.aceitas.length === 3 && rB.fora.length === 0 && /aspect-ratio: 4 \/ 3; max-height: 52svh/.test(cssB) && rB.projeto.textos.abertura.cta === 'Agendar meu corte', JSON.stringify({ a: rB.aceitas.map(a => a.texto), rec: rB.recusadas, fora: rB.fora }));
  check('2. as alavancas do celular: os valores de cada uma (o espaçamento em proporção ao respiro do site: amplo sempre aumenta, compacto sempre diminui) e nada quando não há',
    tokens.cssDoCelular({ recorte: 'topo', espaco: 'amplo' }, 1).includes('object-position: center top') && tokens.cssDoCelular({ espaco: 'amplo' }, 1).includes('--c-respiro: 80px;') && tokens.cssDoCelular({ espaco: 'amplo' }, 1, 'amplo').includes('--c-respiro: 96px;') && tokens.cssDoCelular({ espaco: 'compacto' }, 1, 'compacto').includes('--c-respiro: 40px;') && tokens.cssDoCelular({ espaco: 'compacto' }, 1, 'amplo').includes('--c-respiro: 58px;') && Object.entries(tokens.RESPIRO).every(([k, v]) => v.startsWith('clamp(' + tokens.RESPIRO_CELULAR[k] + 'px,')) && tokens.cssDoCelular({}, 1) === '' && tokens.cssDoCelular(null, 1) === '');

  // O pedido do corretor
  const qProb = AV.combinar(respostaAvaliador({ impacto: { nota: 7, problema: 'A abertura é só texto.', onde: 'primeira tela', evidencias: ['C2 mostra só o título'] }, mobile: { nota: 8, problema: 'O título quebra em 5 linhas.', evidencias: ['C1'] } }), conf, { validos: ped.validos });
  const dados = {
    projeto: p0, avaliacao: qProb, problemas: qProb.abaixo, nivel: 2,
    tentativas: [{ rodada: 1, nivel: 1, efeito: 'impacto ficou igual (7)', aceitas: ['celular: titulo padrao → menor'], recusadas: ['estilo botao_forma = chanfrado: não combina'] }]
  };
  const bl = C.blocos(leadOd, dados, { pasta: PASTA, rotulos: ped.rotulos, vizinhos: [{ legenda: 'Clínica Antiga', base64: JPG.toString('base64') }] });
  const tb = textoDe(bl);
  check('2. o pedido do corretor: o projeto completo (direção em campos simples, plano, textos com o caminho, fotos e css)',
    /<direcao>/.test(tb) && /"primeira_dobra":"ponta"/.test(tb) && /<plano_das_secoes>\n1\. clinica: desenho manifesto/.test(tb) && /\nsobre\.texto: /.test(tb) && /<fotos>/.test(tb) && /<css>/.test(tb));
  check('2. o pedido do corretor: os problemas com as evidências, os pontos fortes, o que já foi tentado e o nível',
    /- impacto \(nota 7\): A abertura é só texto\. Onde: primeira tela\. Evidências: C2 mostra só o título\./.test(tb) && /<pontos_fortes>/.test(tb) && /Rodada 1 \(nível 1\): impacto ficou igual/.test(tb) && /Nível 2 \(reformular/.test(tb));
  check('2. o pedido do corretor: as capturas citadas como imagem (com a primeira tela do celular e do computador) e os títulos próprios aceitos',
    bl.filter(b => b.type === 'image').length === 3 && /As capturas antes deste texto \(C2, C5, C1\)|As capturas antes deste texto \(C\d+, C\d+, C\d+\)/.test(tb) && /titulos\.<seção>\): momentos, equipe, agende, faixa_agenda/.test(tb), String(bl.filter(b => b.type === 'image').length));
  check('2. o pedido do corretor: sem a justificativa do criador', !tb.includes(dnaOd.conceito.porque || '§§'));
  // Tudo em 9 ou mais, com a média abaixo de 9,5: o que falta para 10 nos critérios com 9 (o avaliador) vai para o corretor
  const qNove = AV.combinar(respostaAvaliador({ impacto: { nota: 9, para10: 'A abertura pede um gesto da marca (C5).' }, textos: { nota: 9, para10: '' }, mobile: { nota: 10, para10: 'nada' } }), conferencia(), { validos: ped.validos });
  const tb9 = textoDe(C.blocos(leadOd, { projeto: leadOd.previa.projeto, avaliacao: qNove, problemas: [] }, { pasta: PASTA, rotulos: ped.rotulos }));
  check('2. o avaliador: com 9, o que falta para 10 fica (com 10, não); o formato pede o campo e as instruções dizem quando',
    qNove.notas.impacto.para10 === 'A abertura pede um gesto da marca (C5).' && qNove.notas.mobile.para10 === '' && AV.SCHEMA.properties.notas.properties.impacto.required.includes('para10') &&
    /Com 9: "para10"/.test(AV.SISTEMA), JSON.stringify(qNove.notas.impacto));
  check('2. o pedido do corretor, sem critério abaixo de 9: o que falta para 10 nos critérios com 9 (só os que o avaliador disse) e a regra de seguir por ele',
    /O que falta para 10 nos critérios com 9 \(o avaliador\):\n- impacto: A abertura pede um gesto da marca \(C5\)\./.test(tb9) && !/- textos: /.test(tb9.split('O que falta para 10')[1] || '') &&
    /a média sobe pelos critérios com 9: siga o que o avaliador disse que falta para 10/.test(C.SISTEMA), tb9.slice(tb9.indexOf('<avaliacao>'), tb9.indexOf('</avaliacao>')));
  check('2. as instruções do corretor trazem as regras e as opções do criador (direção, tipografias, estilo exclusivo e textos)',
    /## Direção criativa/.test(C.SISTEMA) && /## Tipografias/.test(C.SISTEMA) && /## Estilo exclusivo/.test(C.SISTEMA) && /## Textos/.test(C.SISTEMA) && /você corrige só o que o avaliador apontou/.test(C.SISTEMA));

  // ─── 3. A IA simulada ────────────────────────────────────────────────────────
  console.log('\n3. A IA simulada (ia.avaliarSite e ia.corrigirSite)');
  const IA = { pedidos: [], respostas: [] };
  const USO = { input_tokens: 9000, output_tokens: 3000, cache_creation_input_tokens: 0, cache_read_input_tokens: 4000 };
  const servidor = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', (d) => { corpo += d; });
    req.on('end', () => {
      let body = {};
      try { body = JSON.parse(corpo || '{}'); } catch (e) { /* sem JSON */ }
      IA.pedidos.push(body);
      const proxima = IA.respostas.shift();
      const texto = JSON.stringify(proxima || {});
      const msg = { id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: texto }], usage: USO };
      if (!body.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(msg)); }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      ev('message_start', { message: { ...msg, content: [], stop_reason: null, usage: { ...USO, output_tokens: 1 } } });
      ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
      ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: texto } });
      ev('content_block_stop', { index: 0 });
      ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: USO.output_tokens } });
      ev('message_stop', {});
      res.end();
    });
  });
  await new Promise(ok_ => servidor.listen(0, '127.0.0.1', ok_));
  process.env.ANTHROPIC_API_KEY = 'sk-ant-teste-falsa-0000000000000000';
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${servidor.address().port}`;
  const ia = require('../src/ia');
  const storage = require('../src/storage');
  try {
    IA.respostas.push(respostaAvaliador());
    const av = await ia.avaliarSite(leadOd, { conf, pasta: PASTA });
    const pa = IA.pedidos[0];
    const imgs = pa.messages[0].content.filter(b => b.type === 'image').length;
    check('3. avaliarSite: esforço alto, em streaming, com espaço para a resposta (32 mil) e o formato da avaliação',
      pa.output_config && pa.output_config.effort === 'high' && pa.stream === true && pa.max_tokens === 32000 && pa.output_config.format && JSON.stringify(pa.output_config.format.schema) === JSON.stringify(AV.SCHEMA),
      JSON.stringify({ e: pa.output_config && pa.output_config.effort, s: pa.stream, m: pa.max_tokens }));
    check('3. avaliarSite: as instruções do avaliador em cache, as capturas como imagem, e a resposta com os rótulos',
      pa.system[0].text === AV.SISTEMA && pa.system[0].cache_control && imgs === ARQUIVOS.length && av.rotulos.C1 === 'celular-topo.jpg' && av.validos.has('M1') && av.json.notas.impacto.nota === 10);
    IA.respostas.push({ plano: [{ criterio: 'impacto', causa: 'Abertura só com texto.', acao: 'Foto maior no celular.' }], operacoes: [ops[0]], resumo: 'Foto maior.' });
    const co = await ia.corrigirSite(leadOd, { ...dados, pasta: PASTA, rotulos: ped.rotulos });
    const pc = IA.pedidos[1];
    check('3. corrigirSite: esforço alto, em streaming, as instruções do corretor e o guia do nicho (cada um com o seu cache)',
      pc.output_config.effort === 'high' && pc.stream === true && pc.max_tokens === 24000 && pc.system.length === 2 && pc.system[0].text === C.SISTEMA && /Guia deste nicho \(odontologia/.test(pc.system[1].text) && pc.system.every(s => s.cache_control),
      JSON.stringify({ e: pc.output_config.effort, n: pc.system.length }));
    check('3. corrigirSite: a resposta traz o plano e as operações (o sistema aplica depois)', Array.isArray(co.json.operacoes) && co.json.operacoes.length === 1 && co.custo > 0);
    const log = storage.read('ia-log', []);
    check('3. o custo das duas chamadas fica registrado (avaliação e correção)', log.some(x => x.motivo === 'avaliacao') && log.some(x => x.motivo === 'correcao'));
    IA.respostas.push({ semNotas: true });
    let erro = null;
    try { await ia.avaliarSite(leadOd, { conf, pasta: PASTA }); } catch (e) { erro = e; }
    check('3. avaliação fora do formato: erro claro (não vira nota)', erro && /fora do formato/.test(erro.message));
  } finally {
    servidor.close();
    delete process.env.ANTHROPIC_BASE_URL;
    process.env.ANTHROPIC_API_KEY = '';
  }

  fs.rmSync(PASTA, { recursive: true, force: true });
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
