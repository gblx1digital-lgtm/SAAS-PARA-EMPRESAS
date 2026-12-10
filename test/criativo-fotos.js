/**
 * Testes das fotos reais nos sites novos (a marca fotos: 2 no DNA: src/site/criativo/fotos.js, src/site/fotos-vivo.js e
 * as páginas dos 3 nichos do motor novo), sem navegador, sem internet e sem IA de verdade:
 * 1. A escolha (escolher): as autorizadas primeiro (até 12), as do Google depois (até 8), no máximo 14; as quase iguais
 *    fora; com fotos do Perfil da Empresa, as do Google publicadas pela empresa fora; a capa (pontuarCapa: deitada ou
 *    quase quadrada, 1000 px, nota 6, nunca logotipo, fachada ou foto sem função); o lugar e o texto alternativo de cada
 *    foto; o lado calmo, o ponto de foco e as cores do logotipo;
 * 2. Depois da IA (naRegra) e o texto para a IA (textoParaIA): o que se vê nas autorizadas, nada sobre as do Google;
 * 3. A página ao vivo (fotos-vivo): as autorizadas não vão ao Google; a desaprovada sai sem imagem quebrada; a capa nova;
 * 4. A marca no DNA, o contexto sem banco de imagens, a cor do logotipo na paleta (com o contraste) e o corretor que
 *    nunca mexe na marca;
 * 5. As páginas dos 3 nichos em 6 casos (nenhuma foto, só do Google, só autorizadas, misturadas, muitas com logotipo e
 *    equipe, poucas ou ruins): nenhuma imagem de banco, nenhum texto sobre foto do Google, nenhuma foto repetida, a
 *    abertura certa, o WebP com srcset, a prévia do link só da capa autorizada, a fachada no lugar do mapa, o CSS das
 *    fotos e o ponto de foco;
 * 6. Sem a marca, as páginas de sempre (as travas: test/regressao*.js);
 * 7. As instruções da IA sem o banco de imagens (as de sempre iguais, o mesmo cache), o avaliador com o que se vê em
 *    cada autorizada e o corretor (a capa só entre as autorizadas que servem de abertura; o foco da capa autorizada);
 * 8. O .zip do site oficial (só as autorizadas que a página usa, nada do Google, o registro da autorização no LEIA-ME,
 *    a pergunta "publicar sem fotos" sem nenhuma autorizada; sem a marca, como antes) e a miniatura do WhatsApp (a
 *    mesma foto da prévia do link, só autorizada; sem ela, nenhuma);
 * 9. A regra das fotos reais (nada desenhado no lugar de foto: a marca reais) nos sites feitos antes dela: a marca em
 *    todos com as fotos reais, a conferência de novo só no que o robô ainda pode mandar, uma vez só, e a trava do envio
 *    automático. Nas páginas da parte 5, nenhum desenho no lugar de foto e o CSS da regra.
 * As fotos "autorizadas" aqui são dados e imagens geradas (nenhuma empresa real).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
delete process.env.ANTHROPIC_BASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-fotos-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9';
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pj = require('../src/site/projeto');
const temas = require('../src/site/temas');
const pagina = require('../src/site/pagina');
const fotosVivo = require('../src/site/fotos-vivo');
const D = require('../src/site/criativo/dna');
const cores = require('../src/site/criativo/cores');
const motor = require('../src/site/criativo/motor');
const CF = require('../src/site/criativo/fotos');
const CM = require('../src/site/criativo/comum');
const C = require('../src/site/criativo/componentes');
const KP = require('../src/site/criativo/pagina');
const TK = require('../src/site/criativo/tokens');
const correcao = require('../src/site/criativo/correcao');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const lista = (xs, n = 6) => `${xs.slice(0, n).join(' | ')}${xs.length > n ? ` (+${xs.length - n})` : ''}`;
const AGORA = new Date('2026-12-09T15:00:00Z');

// ─── Fotos autorizadas fictícias (só os dados que fotosReais.aprovadas devolve) ─────────────────────────────
let seq = 0;
const idNovo = () => (++seq).toString(16).padStart(12, 'a').slice(-12);
/** Uma foto autorizada. o: { w, h, funcao, categoria, nota, lc, foco, dh, origem, cores } */
function real(o = {}) {
  const w = o.w || 1600;
  const h = o.h || 1067;
  return {
    id: o.id || idNovo(), w, h, funcao: o.funcao || 'galeria', categoria: o.categoria || 'interno', alt: o.alt || `Foto autorizada ${seq}`,
    origem: o.origem || 'painel', problemas: o.problemas || [],
    analise: {
      qualidade: { nota: o.nota == null ? 8 : o.nota }, ladoCalmo: o.lc || 'nenhum', foco: o.foco || { x: 0.5, y: 0.5 },
      ve: o.ve || [{ item: 'cadeiras', confianca: 'alta' }], resumo: o.resumo || 'Ambiente interno', pessoas: { rostos: o.rostos || 0 },
      ...(o.cores ? { coresMarca: o.cores } : {})
    },
    medidas: { luz: o.luz == null ? 0.5 : o.luz, ...(o.dh ? { dh: o.dh } : {}) }
  };
}
const google = (j, o = {}) => ({ j, w: o.w || 1600, h: o.h || 1067, o: o.o || fotosVivo.orientacao(o.w || 1600, o.h || 1067), daEmpresa: o.daEmpresa !== false });

// ─── 1. A escolha ─────────────────────────────────────────────────────────────
console.log('\n1. A escolha das fotos (escolher e pontuarCapa)');
{
  const lead = { ...copia(fx.BARBEARIA), id: 'bb-fotos-escolha', name: 'Barbearia Navalha Fictícia' };
  const reais = [
    real({ funcao: 'galeria', nota: 7 }),
    real({ funcao: 'abertura', categoria: 'interno', nota: 9, lc: 'direita', foco: { x: 0.7, y: 0.3 }, luz: 0.4 }),
    real({ funcao: 'sobre', categoria: 'equipe', w: 1200, h: 800, rostos: 2 }),
    real({ funcao: 'localizacao', categoria: 'fachada', nota: 10, w: 2000, h: 1333 }),
    real({ funcao: 'marca', categoria: 'logotipo', w: 900, h: 900, cores: ['#123456', '#B0122C', '#FFFFFF', '#00FF00'] }),
    real({ funcao: 'nenhuma' })
  ];
  const e = CF.escolher(lead, { reais, google: [google(0), google(1, { daEmpresa: false })] });
  check('as autorizadas vêm primeiro, a capa antes de todas; as do Google depois', e.reais === 5 && e.google === 2 && e.fotos[0].real === reais[1].id && e.fotos.slice(0, 5).every(f => f.real) && e.fotos.slice(5).every(f => !f.real && Number.isInteger(f.i)), JSON.stringify(e.fotos.map(f => f.real || `g${f.i}`)));
  check('a foto "Não usar no site" fica de fora', !e.fotos.some(f => f.real === reais[5].id));
  check('a capa é a autorizada de melhor pontuação (função Abertura, deitada e com nota 9), nunca a fachada nem o logotipo', e.capa === 1 && CF.pontuarCapa(reais[3], 'barbearia') === -1 && CF.pontuarCapa(reais[4], 'barbearia') === -1, `capa ${e.capa}`);
  const capa = e.fotos[0];
  check('a capa guarda o lado calmo (lc), o ponto de foco em % e que serve de capa', capa.lc === 'direita' && capa.fx === 70 && capa.fy === 30 && capa.serveCapa === true && capa.luz === 0.4, JSON.stringify(capa));
  check('o lado calmo "nenhum" fica vazio (nenhum texto por cima)', e.fotos.find(f => f.real === reais[2].id).lc === '');
  const itens = new Map(e.itens.map(i => [i.n, i]));
  const nDe = (id) => e.fotos.findIndex(f => f.real === id) + 1;
  check('cada função no lugar dela: a equipe no Sobre, a fachada e o logotipo fora da galeria (nao_usar)', itens.get(nDe(reais[2].id)).uso === 'sobre' && itens.get(nDe(reais[3].id)).uso === 'nao_usar' && itens.get(nDe(reais[4].id)).uso === 'nao_usar', JSON.stringify(e.itens));
  check('o texto alternativo: o da foto autorizada; o das do Google, neutro ("Foto N de ...")', itens.get(1).alt === reais[1].alt && /^Foto 6 de /.test(itens.get(6).alt) && /^Foto 7 de /.test(itens.get(7).alt), JSON.stringify(e.itens.map(i => i.alt)));
  check('as cores do logotipo: até 3, só no formato #rrggbb', JSON.stringify(e.coresMarca) === JSON.stringify(['#123456', '#B0122C', '#FFFFFF']), JSON.stringify(e.coresMarca));
  check('os dados para a IA e o motor: o que se vê só nas autorizadas; as do Google só com o tamanho e quem publicou', e.dados.slice(0, 5).every(d => d.real && Array.isArray(d.ve)) && e.dados.slice(5).every(d => !d.real && !('ve' in d) && !('resumo' in d)) && e.dados[6].daEmpresa === false);

  // Limites: 12 autorizadas, 8 do Google, 14 no total
  const muitas = Array.from({ length: 16 }, (_, k) => real({ nota: 6 + (k % 4) }));
  const g10 = Array.from({ length: 10 }, (_, j) => google(j));
  const e2 = CF.escolher(lead, { reais: muitas, google: g10 });
  check('no máximo 12 autorizadas e 14 fotos no total (as do Google completam)', e2.reais === 12 && e2.google === 2 && e2.fotos.length === 14, `${e2.reais}+${e2.google}`);
  const e3 = CF.escolher(lead, { reais: muitas.slice(0, 2), google: g10 });
  check('no máximo 8 do Google', e3.google === 8 && e3.fotos.length === 10, `${e3.google}`);

  // Quase iguais: fica a de melhor nota
  const dh = 'ffffffff00000000' + '808080';
  const quase = 'fffffffe00000000' + '818181';
  const e4 = CF.escolher(lead, { reais: [real({ nota: 6, dh }), real({ nota: 9, dh: quase }), real({ nota: 7, dh: '0000ffff0000ffff808080' })] });
  check('das quase iguais fica a de melhor nota', e4.reais === 2 && e4.dados.some(d => d.dh === quase) && !e4.dados.some(d => d.dh === dh), JSON.stringify(e4.dados.map(d => d.dh)));

  // Perfil da Empresa: as do Google publicadas pela empresa saem (seriam as mesmas)
  const e5 = CF.escolher(lead, { reais: [real({ origem: 'gbp' })], google: [google(0), google(1, { daEmpresa: false }), google(2)] });
  check('com foto importada do Perfil da Empresa, as do Google publicadas pela empresa ficam de fora', e5.google === 1 && e5.fotos[1].i === 1, JSON.stringify(e5.fotos));

  // A capa: nada que não sirva
  const ruins = [
    real({ w: 1067, h: 1600, nota: 10 }),            // em pé
    real({ w: 900, h: 600, nota: 10 }),               // estreita
    real({ w: 1600, h: 1067, nota: 5 }),              // nota baixa
    real({ w: 1600, h: 1067, nota: 9, funcao: 'localizacao', categoria: 'fachada' })
  ];
  check('a capa nunca é foto em pé, com menos de 1000 px, nota abaixo de 6 ou a fachada', ruins.every(f => CF.pontuarCapa(f, 'barbearia') === -1), ruins.map(f => CF.pontuarCapa(f, 'barbearia')).join());
  check('quase quadrada grande serve de capa (pontua menos que a deitada)', CF.pontuarCapa(real({ w: 1400, h: 1300 }), 'pizzaria') > 0 && CF.pontuarCapa(real({ w: 1400, h: 1300 }), 'pizzaria') < CF.pontuarCapa(real({ w: 1400, h: 933 }), 'pizzaria'));
  const e6 = CF.escolher(lead, { reais: ruins, google: [google(0, { daEmpresa: false }), google(1, { w: 1400, h: 933 })] });
  check('sem autorizada que sirva, a capa é a do Google pela regra fixa (publicada pela empresa, deitada e grande)', e6.capa === ruins.length + 2 && e6.fotos[e6.capa - 1].i === 1, `capa ${e6.capa}`);
  const e7 = CF.escolher(lead, { reais: ruins.slice(0, 2), google: [google(0, { daEmpresa: false })] });
  check('sem nenhuma que sirva, sem capa (a abertura fica tipográfica)', e7.capa === 0);
  check('nenhuma foto: lista vazia e sem capa', CF.escolher(lead, {}).fotos.length === 0 && CF.escolher(lead, {}).capa === 0);
  check('o lugar de cada função por nicho: serviços viram cortes na barbearia, galeria na pizzaria; estrutura vira ambiente na odontologia', CF.usoDe('servicos', 'barbearia') === 'corte' && CF.usoDe('servicos', 'pizzaria') === 'galeria' && CF.usoDe('estrutura', 'odontologia') === 'ambiente' && CF.usoDe('marca', 'odontologia') === 'nao_usar');
}

// ─── 2. Depois da IA e o texto para a IA ──────────────────────────────────────
console.log('\n2. Depois da IA (naRegra) e o texto para a IA (textoParaIA)');
{
  const lead = { ...copia(fx.PIZZARIA), id: 'pz-fotos-ia', name: 'Pizzaria Forno Fictício' };
  const reais = [real({ funcao: 'abertura', categoria: 'produtos', resumo: 'Pizza saindo do forno a lenha', ve: [{ item: 'forno a lenha', confianca: 'alta' }, { item: 'pizza', confianca: 'alta' }, { item: 'manjericão', confianca: 'baixa' }] }), real({ funcao: 'marca', categoria: 'logotipo', w: 800, h: 800, cores: ['#C2410C'] })];
  const e = CF.escolher(lead, { reais, google: [google(0)] });
  const base = pj.projetoPadrao(lead, { totalFotos: e.fotos.length });
  const p = CF.naRegra({ ...base, direcao: { ...base.direcao, capa: 3, fotos: [{ n: 1, uso: 'galeria', alt: 'outro' }] } }, e);
  check('naRegra: a capa e os lugares pela escolha (a IA não muda)', p.direcao.capa === e.capa && JSON.stringify(p.direcao.fotos) === JSON.stringify(e.itens));
  const p0 = CF.naRegra({ ...base, direcao: { ...base.direcao, capa: 0, abertura: 'dividida' } }, e);
  check('naRegra: a IA pode preferir a abertura sem foto (capa 0 → tipográfica)', p0.direcao.capa === 0 && p0.direcao.abertura === 'tipografica');
  const txt = CF.textoParaIA(e, lead);
  check('o texto para a IA: o que se vê em cada autorizada (com o "talvez") e a regra de não inventar', /Foto 1 \(Abertura[^)]*\): Pizza saindo do forno a lenha\. O que se vê: forno a lenha, pizza, manjericão \(talvez\)/.test(txt) && /Não invente serviços, características, equipamentos, prêmios ou benefícios a partir de uma foto/.test(txt), txt.slice(0, 400));
  check('o texto para a IA: as do Google só com os dados, sem descrever e nunca com texto por cima', /Você não vê estas fotos/.test(txt) && /nunca com texto por cima/.test(txt) && /Foto 3 \(publicada pela empresa, deitada, 1600x1067 px\)/.test(txt), txt);
  check('o texto para a IA: as cores do logotipo e nada de banco de imagens', /Cores do logotipo da empresa: #C2410C/.test(txt) && /não usa imagens ilustrativas nem fotos de banco/.test(txt));
  const vazio = CF.textoParaIA(CF.escolher(lead, {}), lead);
  check('sem nenhuma foto: abertura tipográfica, sem banco de imagens', /Nenhuma foto da empresa/.test(vazio) && /não usa imagens ilustrativas nem fotos de banco/.test(vazio) && /tipografica/.test(vazio));
}

// ─── 3. A página ao vivo ──────────────────────────────────────────────────────
console.log('\n3. A página ao vivo (fotos-vivo com as autorizadas)');
{
  const pjFotos2 = (fotos, capa = 1) => ({
    criativo: { versao: D.VERSAO, direcao: 'moderna', fotos: 2 },
    direcao: { capa, abertura: 'dividida', fotos: fotos.map((_, k) => ({ n: k + 1, uso: 'galeria', alt: `Foto ${k + 1} de Teste` })) }
  });
  const R1 = { real: 'aaaaaaaaaaa1', o: 'h', w: 1600, h: 1067, luz: 0.4, lc: 'direita', fx: 60, fy: 40, serveCapa: true };
  const R2 = { real: 'aaaaaaaaaaa2', o: 'h', w: 1200, h: 800, luz: 0.5, lc: '', fx: 50, fy: 50, serveCapa: true };
  const G1 = { i: 0, o: 'h' };
  const G2 = { i: 1, o: 'v' };
  const lead = { id: 'vivo-1', name: 'Teste', placeId: 'x', previa: { fotos: [R1, R2, G1, G2], projeto: pjFotos2([R1, R2, G1, G2]) } };
  const vivas = { fotos: [{ w: 1600, h: 1067, o: 'h', autores: [{ nome: 'Cliente A' }] }, { w: 1000, h: 1500, o: 'v', autores: [{ nome: 'Cliente B' }] }] };
  const r = fotosVivo.hidratar(lead, vivas, { aprovadas: new Set([R1.real, R2.real]) });
  check('as autorizadas não vão ao Google (mapa REAL) e ficam como estão; as do Google ganham o tamanho e o autor', r.mapa.join() === [fotosVivo.REAL, fotosVivo.REAL, 0, 1].join() && r.lead.previa.fotos[0] === R1 && r.lead.previa.fotos[2].autor === 'Cliente A', r.mapa.join());
  const r2 = fotosVivo.hidratar(lead, vivas, { aprovadas: new Set([R2.real]) });
  check('a autorizada desaprovada (ou removida) sai da página: renumera e a capa passa para a próxima autorizada que serve', r2.lead.previa.fotos.length === 3 && !r2.lead.previa.fotos.some(f => f.real === R1.real) && r2.lead.previa.projeto.direcao.capa === 1 && r2.lead.previa.fotos[0].real === R2.real, JSON.stringify(r2.lead.previa.projeto.direcao));
  const r3 = fotosVivo.hidratar(lead, vivas, { aprovadas: new Set() });
  check('sem nenhuma autorizada aprovada, a capa vai para a do Google pela regra fixa (só a publicada pela empresa)', r3.lead.previa.fotos.length === 2 && r3.lead.previa.projeto.direcao.capa === 0 && r3.lead.previa.projeto.direcao.abertura === 'tipografica', JSON.stringify(r3.lead.previa.projeto.direcao));
  const comDaEmpresa = { ...lead, name: 'Barbearia Teste', previa: { ...lead.previa } };
  const vivas2 = { fotos: [{ w: 1600, h: 1067, o: 'h', autores: [{ nome: 'Barbearia Teste' }] }, vivas.fotos[1]] };
  const r4 = fotosVivo.semFotos({ ...comDaEmpresa, previa: { ...comDaEmpresa.previa, fotos: [R1, { ...G1, w: 1600, h: 1067, daEmpresa: true }, G2] , projeto: pjFotos2([R1, G1, G2]) } }, [0]);
  check('semFotos com a marca: sem a capa autorizada, a próxima pela regra (a do Google publicada pela empresa)', r4.previa.projeto.direcao.capa === 1 && r4.previa.fotos[0].i === 0, JSON.stringify(r4.previa.projeto.direcao.capa));
  void vivas2;
  const sem = fotosVivo.hidratar(lead, null, { aprovadas: new Set([R1.real, R2.real]) });
  check('sem a lista do Google (fora do ar ou limite do dia), as autorizadas continuam e as do Google saem', sem.lead.previa.fotos.length === 2 && sem.lead.previa.fotos.every(f => f.real));
  const conf = fotosVivo.hidratar(lead, null, { conferencia: true, aprovadas: new Set([R1.real, R2.real]) });
  check('na conferência, as autorizadas aparecem de verdade e só as do Google viram o bloco neutro', conf.lead.previa.fotos.length === 4 && conf.lead.previa.fotos[0] === R1 && conf.lead.previa.fotos[2].autor === fotosVivo.AUTOR_NA_CONFERENCIA);
  check('temGoogle: só com foto do Google no site (sem ela, a página nem consulta o Google)', fotosVivo.temGoogle(lead) && !fotosVivo.temGoogle({ previa: { fotos: [R1, R2] } }));
  const soG = fotosVivo.semFotos(lead, 'google');
  check('semFotos("google"): as do Google saem, as autorizadas ficam', soG.previa.fotos.length === 2 && soG.previa.fotos.every(f => f.real));
}

// ─── 4. A marca, o contexto, a paleta e o corretor ────────────────────────────
console.log('\n4. A marca no DNA, o contexto sem banco, a cor do logotipo e o corretor');
{
  const lead = { ...copia(fx.CLINICA), id: 'od-fotos-ctx', name: 'Clínica Sorriso Fictício' };
  lead.previa = { versao: 2, slug: 'odctx', fotos: [], projeto: pj.projetoPadrao(lead, { totalFotos: 0 }), criadaEm: AGORA.toISOString() };
  const antes = motor.contexto(lead, { fotos: [] });
  const depois = motor.contexto(lead, { fotos: [], fotos2: true, coresMarca: ['#0E7490'] });
  check('o contexto com as fotos reais não usa o banco de imagens (a imersiva pede foto da própria empresa)', antes.curta.permitidas.includes('imersiva') && !depois.curta.permitidas.includes('imersiva') && depois.banco.length === 0 && depois.fotos2 === true, `${antes.curta.permitidas.join(',')} → ${depois.curta.permitidas.join(',')}`);
  check('as cores do logotipo vão junto no contexto (curta.fotos.marca)', JSON.stringify(depois.curta.fotos.marca) === JSON.stringify(['#0E7490']) && !('marca' in antes.curta.fotos));
  const r = motor.criar(copia(lead), lead.previa.projeto, { bruto: {}, ctx: depois, origem: 'padrao' });
  const dna = r.projeto.criativo;
  check('o site criado com as fotos reais ganha a marca fotos: 2 (e sem a lista do banco)', dna.fotos === 2 && !('banco_recentes' in dna), JSON.stringify({ fotos: dna.fotos, banco: dna.banco_recentes }));
  const r0 = motor.criar(copia(lead), lead.previa.projeto, { bruto: {}, ctx: antes, origem: 'padrao' });
  check('sem as fotos reais (como antes), sem a marca', !('fotos' in r0.projeto.criativo));
  const p = dna.paleta;
  check('a cor da marca vem do logotipo (a paleta de reserva parte dela)', String(p.marca).toLowerCase() === '#0e7490', p.marca);
  const ruins = cores.paresDosTons(cores.tonsDe(p)).filter(([, fg, bg, min]) => !(temas.contraste(fg, bg) >= min - 1e-9)).map(([n]) => n);
  check('a paleta com a cor do logotipo passa no contraste prometido em todos os tons', !ruins.length, lista(ruins));
  const fraca = motor.contexto(lead, { fotos: [], fotos2: true, coresMarca: ['#F5F5F5', '#111111'] });
  const pf = motor.criar(copia(lead), lead.previa.projeto, { bruto: {}, ctx: fraca, origem: 'padrao' }).projeto.criativo.paleta;
  check('logotipo só preto e branco: a cor da marca fica a da direção (a cor sem força não vira marca)', !['#f5f5f5', '#111111'].includes(String(pf.marca).toLowerCase()), pf.marca);
  const semMarca = copia(r.projeto);
  delete semMarca.criativo.fotos;
  check('o corretor nunca põe nem tira a marca (mudancasFora)', correcao.mudancasFora(r.projeto, semMarca, new Set(['fotos'])).includes('fotos reais') && !correcao.mudancasFora(r.projeto, copia(r.projeto), new Set()).length);
  check('o CSS das fotos reais só entra com a marca, antes do estilo exclusivo da IA', (() => {
    const com = TK.css({ ...dna, css: '.x{color:red}' }, { r: pagina.rotasPrevia('t'), nicho: 'odontologia', fotos: [{ real: 'abcabcabcabc', fx: 30, fy: 70 }, { real: 'abcabcabcab2', fx: 50, fy: 50 }] });
    const sem = TK.css({ ...r0.projeto.criativo }, { r: pagina.rotasPrevia('t'), nicho: 'odontologia', fotos: [{ real: 'abcabcabcabc', fx: 30, fy: 70 }] });
    return com.includes(TK.FOTOS) && com.indexOf(TK.FOTOS) < com.indexOf('@supports (--gbl-ia: 1)') && /html\.v3 img\[src\*="abcabcabcabc-"\]\{object-position:30% 70%\}/.test(com) && !/abcabcabcab2/.test(com) && !sem.includes(TK.FOTOS) && !/object-position:30% 70%/.test(sem);
  })());
}

// ─── 5. As páginas dos 3 nichos ───────────────────────────────────────────────
console.log('\n5. As páginas dos 3 nichos em 6 casos');
const BASE = { barbearia: fx.BARBEARIA, pizzaria: fx.PIZZARIA, odontologia: fx.CLINICA };
const CASOS = {
  nenhuma: () => ({ reais: [], google: [] }),
  so_google: () => ({ reais: [], google: [google(0), google(1, { daEmpresa: false, w: 1200, h: 1600 }), google(2, { daEmpresa: false }), google(3)] }),
  so_autorizadas: () => ({
    reais: [real({ funcao: 'abertura', nota: 9, lc: 'esquerda', foco: { x: 0.3, y: 0.45 } }), real({ funcao: 'sobre', categoria: 'equipe', w: 1200, h: 800, lc: 'base' }), real({ funcao: 'galeria' }), real({ funcao: 'galeria', w: 1000, h: 1250 }), real({ funcao: 'galeria', categoria: 'servicos' }), real({ funcao: 'localizacao', categoria: 'fachada' })],
    google: []
  }),
  misturadas: () => ({
    reais: [real({ funcao: 'abertura', nota: 9, lc: 'direita', foco: { x: 0.7, y: 0.4 } }), real({ funcao: 'galeria', nota: 7 }), real({ funcao: 'sobre', categoria: 'equipe', lc: '' })],
    google: [google(0), google(1, { daEmpresa: false }), google(2, { daEmpresa: false, w: 1200, h: 1600 }), google(3)]
  }),
  muitas: () => ({
    reais: [
      real({ funcao: 'abertura', nota: 9, lc: 'topo' }), real({ funcao: 'sobre', categoria: 'equipe', lc: 'base' }), real({ funcao: 'marca', categoria: 'logotipo', w: 800, h: 800, cores: ['#7C2D12', '#FFFFFF'] }),
      real({ funcao: 'localizacao', categoria: 'fachada' }), ...Array.from({ length: 10 }, (_, k) => real({ funcao: k % 3 ? 'galeria' : 'servicos', categoria: 'servicos', nota: 6 + (k % 3), w: k % 4 ? 1600 : 1067, h: k % 4 ? 1067 : 1600 }))
    ],
    google: Array.from({ length: 6 }, (_, j) => google(j, { daEmpresa: j % 2 === 0 }))
  }),
  poucas_ruins: () => ({
    reais: [real({ funcao: 'galeria', nota: 5, w: 900, h: 700 }), real({ funcao: 'galeria', w: 1067, h: 1600, nota: 8 })],
    google: [google(0, { daEmpresa: false })]
  })
};
// Os desenhos com texto por cima da foto, pelas classes da seção
const TEXTO_SOBRE = /c-dobra--(ponta|revista|cartao|assimetrica)\b|c-sobre--faixa\b|c-final--(foto|cartao)\b/;

/** Monta o site como previa.montar com as fotos reais (sem IA): escolher → projeto padrão → naRegra → motor.criar. */
function montar(nicho, caso, n) {
  const lead = copia(BASE[nicho]);
  lead.id = `cf-${nicho}-${caso}-${n}`;
  lead.name = `${{ barbearia: 'Barbearia', pizzaria: 'Pizzaria', odontologia: 'Clínica' }[nicho]} Caso ${n} Fictícia`;
  const entrada = CASOS[caso]();
  const escolha = CF.escolher(lead, entrada);
  const projeto = CF.naRegra(pj.projetoPadrao(lead, { totalFotos: escolha.fotos.length }), escolha);
  lead.previa = { versao: 2, slug: `cf${nicho.slice(0, 2)}${n}`, fotos: escolha.fotos, projeto, criadaEm: AGORA.toISOString(), expiraEm: new Date(AGORA.getTime() + 20 * 86400000).toISOString() };
  const ctx = motor.contexto(lead, { fotos: escolha.dados, fotos2: true, coresMarca: escolha.coresMarca });
  const r = motor.criar(lead, projeto, { bruto: {}, ctx, origem: 'padrao' });
  lead.previa.projeto = r.projeto;
  return { lead, escolha, entrada };
}
/** As seções da página (o HTML de cada <section> até o fim dela) e as fotos de cada uma (chave: real:<id> ou g:<k>). */
function secoes(html) {
  const out = [];
  const re = /<section\b[^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    let prof = 1;
    let i = re.lastIndex;
    const tags = /<(\/?)section\b[^>]*>/g;
    tags.lastIndex = i;
    let t;
    while (prof && (t = tags.exec(html))) { prof += t[1] ? -1 : 1; i = tags.lastIndex; }
    const corpo = html.slice(m.index, i);
    const id = (m[0].match(/id="([^"]+)"/) || [])[1] || '';
    const cls = (m[0].match(/class="([^"]+)"/) || [])[1] || '';
    const fotos = new Set();
    for (const x of corpo.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) {
      const a = x[1].match(/\/a\/([a-f0-9]{12})-/) || x[1].match(/^fotos\/([a-f0-9]{12})-/);
      const g = x[1].match(/\/foto\/(\d+)\//);
      if (a) fotos.add(`real:${a[1]}`); else if (g) fotos.add(`g:${g[1]}`);
    }
    out.push({ id, cls, corpo, fotos: [...fotos] });
    re.lastIndex = m.index + m[0].length;
  }
  // Só as seções de primeiro nível (as aninhadas já estão no corpo da de fora)
  return out.filter((s, k) => !out.slice(0, k).some(o => o.corpo.includes(s.corpo) && o !== s));
}

let n = 0;
const resumo = [];
const vistoTexto = { secoes: 0, fotos: 0, fotosNasSecoes: 0 };
for (const nicho of Object.keys(BASE)) {
  for (const caso of Object.keys(CASOS)) {
    n++;
    const rot = `${nicho}/${caso}`;
    let site;
    try { site = montar(nicho, caso, n); } catch (e) { check(`${rot}: o site monta`, false, e.stack); continue; }
    const { lead, escolha } = site;
    const dna = lead.previa.projeto.criativo;
    const html = pagina.pagina(lead, { base: 'https://exemplo.com.br' });
    const css = KP.css(lead, { r: pagina.rotasPrevia(lead.previa.slug) });
    const secs = secoes(html);
    const dobra = (html.match(/c-dobra--([a-z_]+)/) || [])[1];
    const capa = escolha.capa ? escolha.fotos[escolha.capa - 1] : null;
    const problemas = [];
    if (dna.fotos !== 2) problemas.push('sem a marca fotos: 2');
    // A regra das fotos reais: a marca reais, nada desenhado no lugar de foto (a ilustração da abertura, o quadro com as
    // iniciais, o ícone no lugar da foto de um item, o ícone grande da janela do tratamento e as iniciais do dentista) e
    // o CSS que redesenha as seções sem foto
    if (Number(dna.reais) !== 1) problemas.push('sem a marca reais');
    const desenho = html.match(/class="[^"]*\b(c-dobra-arte|c-com-arte|c-membro-tipo|c-ofl-ico|c-ofc-ico|c-ofc-mini|c-ofd-ico|c-ofd-mini|c-aba-sem|c-aba-ico|c-car-sem|c-ofm-ico|c-oft-ico|c-ico-tile|od-janela-ico|od-prof-fundo)\b/);
    if (desenho) problemas.push(`desenho no lugar de foto (${desenho[1]})`);
    if (!css.includes('Só fotos reais (a marca dna.reais')) problemas.push('sem o CSS da regra das fotos reais');
    if (/data-ilustrativa=|\/p\/arquivos\/od\/|assets\/ilustrativas\//.test(html)) problemas.push('imagem de banco');
    if (/Imagens? ilustrativas?/.test(html)) problemas.push('selo de imagem ilustrativa');
    // Nenhum texto sobre foto do Google: as seções com texto por cima só com foto autorizada com o lado calmo
    for (const s of secs) {
      vistoTexto.fotosNasSecoes += s.fotos.length;
      if (!TEXTO_SOBRE.test(s.cls)) continue;
      vistoTexto.secoes++;
      vistoTexto.fotos += s.fotos.length;
      const doGoogle = s.fotos.filter(f => f.startsWith('g:'));
      if (doGoogle.length) problemas.push(`texto sobre foto do Google em ${s.id} (${s.cls.match(TEXTO_SOBRE)[0]})`);
      for (const f of s.fotos.filter(x => x.startsWith('real:'))) {
        const e = escolha.fotos.find(x => x.real === f.slice(5));
        if (!e || !e.lc) problemas.push(`texto sobre foto autorizada sem lado calmo em ${s.id}`);
      }
    }
    // Nenhuma foto repetida entre as seções
    const vistas = new Map();
    for (const s of secs) for (const f of s.fotos) { if (vistas.has(f)) problemas.push(`${f} em ${vistas.get(f)} e ${s.id}`); else vistas.set(f, s.id); }
    // O logotipo nunca aparece como foto
    const logo = escolha.fotos.find(f => f.papel === 'marca');
    if (logo && html.includes(`${logo.real}-`)) problemas.push('o logotipo aparece como foto');
    // A abertura certa: com capa, a dela (com a do Google, nunca um desenho com texto por cima); sem capa, a tipográfica
    if (!capa && dobra !== 'tipografica') problemas.push(`sem capa e a abertura é ${dobra}`);
    if (capa && !capa.real && CM.TEXTO_NA_FOTO.dobra.includes(dobra)) problemas.push(`capa do Google com a abertura ${dobra}`);
    if (capa && capa.real && CM.TEXTO_NA_FOTO.dobra.includes(dobra) && !capa.lc) problemas.push(`capa sem lado calmo com a abertura ${dobra}`);
    // WebP com srcset nas autorizadas
    const imgsReais = [...html.matchAll(/<img\b[^>]*\bsrc="[^"]*\/a\/[a-f0-9]{12}-[^"]*"[^>]*>/g)].map(x => x[0]);
    for (const im of imgsReais) {
      if (!/src="\/p\/[^"]+\/a\/[a-f0-9]{12}-800\.webp"/.test(im) || !/srcset="[^"]*-480\.webp 480w, [^"]*-800\.webp 800w, [^"]*-1200\.webp 1200w"/.test(im) || !/\bwidth="\d+" height="\d+"/.test(im)) { problemas.push(`img autorizada sem WebP/srcset/tamanho: ${im.slice(0, 120)}`); break; }
    }
    // A prévia do link: só a capa autorizada
    const og = (html.match(/property="og:image" content="([^"]+)"/) || [])[1] || '';
    if (capa && capa.real && og !== `https://exemplo.com.br/p/${lead.previa.slug}/a/${capa.real}-link.jpg`) problemas.push(`og:image ${og || '(nenhuma)'} com a capa autorizada`);
    if ((!capa || !capa.real) && og) problemas.push(`og:image ${og} sem capa autorizada`);
    // A localização: a fachada autorizada, ou o endereço sem mapa desenhado
    const fachada = escolha.fotos.find(f => f.papel === 'localizacao');
    if (/od-mapa-svg|Mapa ilustrativo/.test(html)) problemas.push('mapa desenhado');
    if (fachada && !(/c-mapa-fachada/.test(html) && html.includes(`/a/${fachada.real}-800.webp`))) problemas.push('a fachada não está no lugar do mapa');
    if (!fachada && !/c-mapa-sem/.test(html)) problemas.push('sem fachada e sem o endereço no lugar do mapa');
    // Sem a fachada, o endereço num cartão ao lado das informações (c-local-sem); o pagamento sem os dois-pontos
    if (!fachada && !/c-local-sem/.test(html)) problemas.push('sem fachada e sem o cartão do endereço ao lado das informações');
    if (/:\s+e\s+Pix/i.test(html)) problemas.push('"Aceita cartão: e Pix" (com os dois-pontos)');
    // O CSS: o das fotos reais e o ponto de foco de cada autorizada (fora do centro)
    if (!css.includes(TK.FOTOS)) problemas.push('sem o CSS das fotos reais');
    for (const f of escolha.fotos.filter(x => x.real && !(x.fx === 50 && x.fy === 50))) if (!css.includes(`img[src*="${f.real}-"]{object-position:${f.fx}% ${f.fy}%}`)) problemas.push(`sem o foco de ${f.real}`);
    // O lado calmo: o texto da abertura vai para ele (direita ou topo), só nas aberturas com texto por cima
    const cls = (html.match(/<html[^>]*class="([^"]*)"/) || [])[1] || '';
    const lcEsperado = capa && capa.real && CM.TEXTO_NA_FOTO.dobra.includes(dobra) && ['direita', 'topo'].includes(capa.lc) ? `capa-lc-${capa.lc}` : '';
    if ((cls.match(/capa-lc-[a-z]+/) || [''])[0] !== lcEsperado) problemas.push(`classe do lado calmo: "${(cls.match(/capa-lc-[a-z]+/) || [''])[0]}" (esperada "${lcEsperado}")`);
    check(`${rot}: ${escolha.reais} autorizada(s), ${escolha.google} do Google, abertura ${dobra}${capa ? ` (capa ${capa.real ? 'autorizada' : 'do Google'})` : ''}`, !problemas.length, lista(problemas));
    resumo.push(`${rot}: ${dobra}`);
  }
}
check('a conferência viu seções com texto por cima e com fotos (não passa no vazio)', vistoTexto.secoes >= 6 && vistoTexto.fotos >= 6 && vistoTexto.fotosNasSecoes >= 60, JSON.stringify(vistoTexto));
// Variedade: a mesma regra não força a mesma abertura (os casos com capa autorizada têm desenhos diferentes entre os nichos)
check('as aberturas variam entre os casos (a regra não força um desenho só)', new Set(resumo.map(x => x.split(': ')[1])).size >= 3, resumo.join('; '));

// O quadro dos próximos horários (barbearia e odontologia) nas aberturas com foto ao lado do texto: por cima da foto
// autorizada, como sempre; com uma foto do Google onde ele ficaria (a capa; na colagem, também as fotos menores), no
// bloco do texto, como na moldura (nada por cima da foto do Google)
const CC = require('./fixtures/criativo-casos');
const BB = require('./fixtures/criativo-casos-barbearia');
const MINI_NA_FOTO = ['dividida', 'editorial', 'colagem', 'arco', 'panoramica'];
const vistoMini = { foto: 0, texto: 0 };
for (const [nicho, casos] of [['odontologia', CC.CASOS], ['barbearia', BB.CASOS]]) {
  for (const dobraPedida of MINI_NA_FOTO) {
    const base = casos.find(c => c.bruto.primeira_dobra === dobraPedida) || casos.find(c => c.bruto.primeira_dobra === 'dividida');
    for (const capaDe of ['google', 'autorizada', 'misturada']) {
      n++;
      const rot = `${nicho}/${dobraPedida}, capa ${capaDe}`;
      const lead = copia(BASE[nicho]);
      lead.id = `cf-mini-${n}`;
      lead.name = `${nicho === 'barbearia' ? 'Barbearia' : 'Clínica'} Quadro ${n} Fictícia`;
      // misturada: a capa autorizada e as fotos menores do Google (só muda a colagem)
      const entrada = capaDe === 'google' ? { reais: [], google: [google(0), google(1), google(2), google(3)] }
        : capaDe === 'autorizada' ? { reais: [real({ funcao: 'abertura', nota: 9, lc: 'direita' }), real({ funcao: 'galeria' }), real({ funcao: 'galeria', categoria: 'servicos' }), real({ funcao: 'galeria', w: 1400, h: 1050 })], google: [] }
          : { reais: [real({ funcao: 'abertura', nota: 9, lc: 'direita' })], google: [google(0), google(1), google(2)] };
      const escolha = CF.escolher(lead, entrada);
      const projeto = CF.naRegra(pj.projetoPadrao(lead, { totalFotos: escolha.fotos.length }), escolha);
      lead.previa = { versao: 2, slug: `cfmini${n}`, fotos: escolha.fotos, projeto, criadaEm: AGORA.toISOString(), expiraEm: new Date(AGORA.getTime() + 20 * 86400000).toISOString() };
      const ctx = motor.contexto(lead, { fotos: escolha.dados, fotos2: true, coresMarca: escolha.coresMarca });
      const bruto = { ...copia(base.bruto), primeira_dobra: dobraPedida };
      if (!ctx.curta.permitidas.includes(bruto.direcao)) ctx.curta.permitidas.push(bruto.direcao);
      let html;
      try {
        const r = motor.criar(lead, projeto, { bruto, ctx, origem: 'ia' });
        lead.previa.projeto = r.projeto;
        html = pagina.pagina(lead, { base: 'https://exemplo.com.br' });
      } catch (e) { check(`${rot}: o site monta`, false, e.stack); continue; }
      const dobra = lead.previa.projeto.criativo.primeira_dobra;
      const sec = secoes(html).find(x => /c-dobra--/.test(x.cls));
      const problemas = [];
      if (dobra !== dobraPedida) problemas.push(`a abertura pedida (${dobraPedida}) virou ${dobra}`);
      if (!sec) problemas.push('sem a abertura');
      else {
        const doGoogle = sec.fotos.filter(f => f.startsWith('g:'));
        const naFoto = sec.corpo.includes(`od-mini-${dobraPedida}`);
        const noTexto = sec.corpo.includes('od-mini-moldura');
        if (!naFoto && !noTexto) problemas.push('sem o quadro dos horários');
        else if (doGoogle.length) {
          vistoMini.texto++;
          if (naFoto || !noTexto) problemas.push(`o quadro por cima da foto do Google (${doGoogle.join(', ')})`);
        } else {
          vistoMini.foto++;
          if (!naFoto || noTexto) problemas.push('o quadro saiu de cima da foto autorizada');
        }
      }
      // O arco: o tamanho da foto pela medida dela no celular, o mesmo na foto e no preload (componentes.tamanhoDaDobra)
      if (sec && dobraPedida === 'arco') {
        const tam = C.tamanhoDaDobra('arco', true);
        const img = (sec.corpo.match(/<img\b[^>]*\bfetchpriority="high"[^>]*>/) || [''])[0];
        const pre = (html.match(/<link rel="preload" as="image"[^>]*>/) || [''])[0];
        if (tam === C.TAM_DOBRA.arco) problemas.push('o arco sem o tamanho próprio das fotos reais');
        if (!img.includes(`sizes="${tam}"`)) problemas.push(`a foto do arco com outro sizes: ${(img.match(/sizes="[^"]*"/) || ['nenhum'])[0]}`);
        if (!pre.includes(`imagesizes="${tam}"`)) problemas.push(`o preload do arco com outro sizes: ${(pre.match(/imagesizes="[^"]*"/) || ['nenhum'])[0]}`);
      }
      check(`${rot}: o quadro dos horários ${sec && sec.fotos.some(f => f.startsWith('g:')) ? 'no bloco do texto (há foto do Google na abertura)' : 'por cima da foto autorizada'}${dobraPedida === 'arco' ? '; a foto e o preload com o tamanho do arco no celular' : ''}`, !problemas.length, lista(problemas));
    }
  }
}
check('o quadro dos horários conferido nos dois lugares (não passa no vazio)', vistoMini.foto >= 6 && vistoMini.texto >= 10, JSON.stringify(vistoMini));

// ─── 6. Sem a marca, as páginas de sempre ─────────────────────────────────────
console.log('\n6. Sem a marca, as páginas de sempre');
{
  const { lead } = montar('barbearia', 'misturadas', 99);
  const sem = copia(lead);
  delete sem.previa.projeto.criativo.fotos;
  // Sem a marca, previa.fotos só com as do Google (como os sites feitos antes)
  sem.previa.fotos = sem.previa.fotos.filter(f => !f.real);
  const html = pagina.pagina(sem, { base: 'https://exemplo.com.br' });
  const css = KP.css(sem, { r: pagina.rotasPrevia(sem.previa.slug) });
  check('sem a marca: o mapa desenhado de sempre, nada da rota das autorizadas e sem o CSS das fotos reais', /od-mapa-svg/.test(html) && !/\/a\/[a-f0-9]{12}-/.test(html) && !css.includes(TK.FOTOS) && !/capa-lc-/.test(html));
  const c = pagina.contexto(sem, {});
  check('sem a marca: o contexto de sempre (as rotas com o banco de imagens, nenhum campo novo nas fotos)', !c.fotos2 && typeof c.r.odBanco === 'function' && c.fotos.every(f => !('real' in f)));
  const c2 = pagina.contexto(lead, {});
  check('com a marca: sem o banco de imagens nas rotas e as autorizadas pela rota delas', c2.fotos2 && !c2.r.odBanco && c2.r.foto(0, 800) === `/p/${lead.previa.slug}/a/${lead.previa.fotos[0].real}-800.webp` && /\/foto\/\d+\/800$/.test(c2.r.foto(lead.previa.fotos.findIndex(f => !f.real), 800)));
}

// ─── 7. As instruções da IA, o avaliador e o corretor com as fotos reais ──────
console.log('\n7. As instruções da IA, o avaliador e o corretor com as fotos reais');
{
  const pv3 = require('../src/site/criativo/prompt');
  const avaliacao = require('../src/site/avaliacao');
  const storage = require('../src/storage');
  // O banco de imagens nas instruções de sempre (cada trecho que a variante das fotos reais troca)
  const DO_BANCO = ['uma imagem ilustrativa onde o nicho tem', 'Nunca mexa nos selos "Imagem ilustrativa"', 'o sistema usa uma imagem ilustrativa ou a dobra tipográfica',
    'as imagens ilustrativas e o mapa', 'banco licenciado', 'o selo "Imagem ilustrativa" em toda imagem do banco', 'o sistema abre com uma imagem ilustrativa'];
  const [s0, g0] = pv3.sistemaV3('odontologia');
  const [s2, g2] = pv3.sistemaV3('odontologia', { fotos2: true });
  check('instruções de sempre: as mesmas de antes (o mesmo cache dos sites sem a marca), com o banco de imagens',
    s0 === pv3.SISTEMA_V3 && g0 === pv3.GUIAS_V3.odontologia && pv3.guiaV3('odontologia') === pv3.GUIAS_V3.odontologia && DO_BANCO.every(t => (s0 + g0).includes(t)), lista(DO_BANCO.filter(t => !(s0 + g0).includes(t))));
  const sobra = DO_BANCO.filter(t => (s2 + g2).includes(t));
  check('com as fotos reais: o bloco comum e o guia da odontologia sem o banco de imagens (nem o selo), e as regras das fotos reais no fim',
    !sobra.length && !/Imagem ilustrativa"|banco licenciado/.test(s2 + g2) && s2.endsWith(pv3.REGRAS_FOTOS2) && g2 !== g0, lista(sobra));
  check('as regras das fotos reais: texto por cima só em foto autorizada com lado calmo, nunca sobre a do Google, a fachada no lugar do mapa e nada inventado a partir de uma foto',
    /Texto por cima de foto só numa foto autorizada com um lado calmo/.test(pv3.REGRAS_FOTOS2) && /Nunca sobre uma foto do Google/.test(pv3.REGRAS_FOTOS2) && /foto da fachada autorizada/.test(pv3.REGRAS_FOTOS2) && /Não invente serviços/.test(pv3.REGRAS_FOTOS2));
  check('barbearia e pizzaria: o mesmo guia com e sem a marca (só o bloco comum muda)',
    pv3.guiaV3('barbearia', { fotos2: true }) === pv3.GUIAS_V3.barbearia && pv3.guiaV3('pizzaria', { fotos2: true }) === pv3.GUIAS_V3.pizzaria && pv3.sistemaV3('pizzaria', { fotos2: true })[0] === s2);
  const ped = (o) => JSON.stringify(pv3.pedidoV3(copia(fx.CLINICA), o));
  check('o pedido usa o texto das fotos reais no lugar do texto de sempre (e, sem foto, nunca o "usa imagens ilustrativas")',
    ped({ fotos: [{ o: 'h', w: 1600, h: 1067, daEmpresa: true }], semImagens: true, textoFotos: 'TEXTO-DAS-FOTOS-REAIS' }).includes('TEXTO-DAS-FOTOS-REAIS') &&
    !ped({ fotos: [{ o: 'h', w: 1600, h: 1067, daEmpresa: true }], semImagens: true, textoFotos: 'TEXTO-DAS-FOTOS-REAIS' }).includes('publicada pela empresa, deitada') &&
    !/imagens ilustrativas onde couber/.test(ped({ fotos: [], textoFotos: CF.textoParaIA(CF.escolher(copia(fx.CLINICA), { reais: [], google: [] }), fx.CLINICA) })) &&
    /imagens ilustrativas onde couber/.test(ped({ fotos: [] })));

  // O avaliador: o critério do nicho sem o selo do banco e o que se vê em cada autorizada (da análise guardada)
  const { lead } = montar('odontologia', 'misturadas', 71);
  const dadosFR = storage.read('fotos-reais', { empresas: {}, chave: '' });
  const reaisDoSite = lead.previa.fotos.filter(f => f.real);
  dadosFR.empresas[lead.id] = {
    fotos: reaisDoSite.map((f, i) => ({ id: f.real, status: 'aprovada', w: 1600, h: 1067, origem: 'painel', em: AGORA.toISOString(), analise: { categoria: 'interno', resumo: `Sala de espera clara ${i + 1}`, ve: [{ item: 'poltronas', confianca: 'alta' }, { item: 'planta', confianca: 'baixa' }], qualidade: { nota: 8 } }, medidas: {} })),
    link: null, dono: { dia: '', n: 0 }
  };
  storage.save('fotos-reais');
  const txt = (l) => JSON.stringify(avaliacao.pedido(l, {}, fs.mkdtempSync(path.join(os.tmpdir(), 'cf-aval-'))));
  const com = txt(lead);
  const semMarca = copia(lead);
  delete semMarca.previa.projeto.criativo.fotos;
  const sem = txt(semMarca);
  check('avaliador com as fotos reais: o critério da odontologia sem o selo do banco e o parágrafo "Fotos reais" com o que se vê em cada autorizada (o "talvez" junto)',
    com.includes(avaliacao.NICHOS_FOTOS2.odontologia.slice(0, 60)) && !com.includes('Imagem ilustrativa') && com.includes('Fotos reais: este site usa só fotos da própria empresa') &&
    reaisDoSite.every((f, i) => com.includes(`Sala de espera clara ${i + 1}. O que se vê: poltronas, planta (talvez).`)) && /\\"inventado\\"/.test(com));
  check('avaliador sem a marca: o texto de sempre (o selo "Imagem ilustrativa" da odontologia, sem o parágrafo das fotos reais)', sem.includes('Imagem ilustrativa') && !sem.includes('Fotos reais: este site'));
  check('avaliador: o aviso dos blocos cinza das fotos do Google só quando o site tem foto do Google', com.includes('Fotos do Google: os blocos cinza') &&
    !txt({ ...lead, previa: { ...lead.previa, fotos: lead.previa.fotos.filter(f => f.real) } }).includes('Fotos do Google: os blocos cinza'));

  // O corretor: a capa só entre as autorizadas que servem de abertura; o foco da capa autorizada vem da análise
  const op = (campo, valor) => ({ tipo: 'abertura', alvo: '', campo, valor, criterio: 'impacto', motivo: 'teste' });
  const nG = lead.previa.fotos.findIndex(f => !f.real) + 1;
  const nNaoServe = lead.previa.fotos.findIndex(f => f.real && !f.serveCapa) + 1;
  const r1 = correcao.aplicar(lead, lead.previa.projeto, [op('capa', nG), ...(nNaoServe ? [op('capa', nNaoServe)] : [])]);
  check('corretor: a capa nunca vira uma foto do Google nem uma autorizada que não serve de abertura',
    r1.aceitas.length === 0 && r1.recusadas.some(x => /regra fixa/.test(x.motivo)) && (!nNaoServe || r1.recusadas.some(x => /não serve de capa/.test(x.motivo))), JSON.stringify(r1.recusadas.map(x => x.motivo)));
  const caso2 = montar('odontologia', 'so_autorizadas', 72).lead;
  const capa2 = caso2.previa.projeto.direcao.capa;
  const outra = caso2.previa.fotos.findIndex((f, k) => f.real && f.serveCapa && k + 1 !== capa2) + 1;
  const r2 = correcao.aplicar(caso2, caso2.previa.projeto, [op('foco', 'topo')]);
  check('corretor: o foco da capa autorizada (ponto de foco fora do centro) não muda pelo corretor (o recorte do celular, sim)',
    capa2 && caso2.previa.fotos[capa2 - 1].real && r2.aceitas.length === 0 && r2.recusadas.some(x => /use o recorte/.test(x.motivo)), JSON.stringify(r2.recusadas.map(x => x.motivo)));
  if (outra) {
    const r3 = correcao.aplicar(caso2, caso2.previa.projeto, [op('capa', outra)]);
    check('corretor: a troca da capa por outra autorizada que serve de abertura é aceita', r3.aceitas.length === 1 && r3.projeto.direcao.capa === outra, JSON.stringify({ a: r3.aceitas.map(x => x.texto), r: r3.recusadas.map(x => x.motivo) }));
  }
  const pc = JSON.stringify(correcao.pedido(lead, { projeto: lead.previa.projeto, avaliacao: { notas: {}, resumo: '' } }));
  check('corretor: o pedido diz a origem de cada foto (autorizada, serve de capa, do Google sem texto por cima) e o que se vê nas autorizadas',
    pc.includes('autorizada pela empresa') && pc.includes('do Google (você não vê; nunca com texto por cima)') && pc.includes('O que se vê nas autorizadas') && pc.includes('Sala de espera clara 1'));
}

// ─── 8. O .zip (site oficial) e a miniatura do WhatsApp ───────────────────────
/** Lê os arquivos de um .zip sem compressão (como o kit.makeZip grava); com bin, os bytes de cada arquivo. */
function lerZip(buf, { bin = false } = {}) {
  const arquivos = {};
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const tam = buf.readUInt32LE(i + 18);
    const nl = buf.readUInt16LE(i + 26);
    const x = buf.readUInt16LE(i + 28);
    const nome = buf.slice(i + 30, i + 30 + nl).toString('utf8');
    const ini = i + 30 + nl + x;
    arquivos[nome] = bin ? buf.slice(ini, ini + tam) : buf.slice(ini, ini + tam).toString('utf8');
    i = ini + tam;
  }
  return arquivos;
}

async function secao8() {
  console.log('\n8. O .zip (site oficial) e a miniatura do WhatsApp');
  const sharp = require('sharp');
  const storage = require('../src/storage');
  const fotosReais = require('../src/fotos-reais');
  const exportador = require('../src/site/exportar');
  const previa = require('../src/previa');
  const { consultorios } = require('../src/agenda/contas');
  const dadosFR = storage.read('fotos-reais', { empresas: {}, chave: '' });
  const imagem = (w, h, cor, tipo) => sharp({ create: { width: w, height: h, channels: 3, background: cor } })[tipo]().toBuffer();
  // Por onde veio cada foto, só para o registro no LEIA-ME (a 1ª: o dono, com as pessoas autorizadas)
  const ORIGENS = ['dono', 'gbp', 'painel'];
  const corDe = (i) => 30 + i * 20;
  /** Guarda as autorizadas do caso como fotos da empresa (aprovadas, salvo status), com os arquivos de cada uma (cada foto numa cor). */
  async function guardar(lead, entrada, { status = {} } = {}) {
    const pasta = fotosReais.pastaDe(lead.id);
    fs.mkdirSync(pasta, { recursive: true });
    const fotos = [];
    for (const [i, r] of entrada.reais.entries()) {
      const cor = { r: corDe(i), g: 90, b: 140 };
      for (const w of [480, 800, 1200]) fs.writeFileSync(path.join(pasta, `${r.id}-${w}.webp`), await imagem(w, Math.round(w * r.h / r.w), cor, 'webp'));
      fs.writeFileSync(path.join(pasta, `${r.id}-link.jpg`), await imagem(1200, 800, cor, 'jpeg'));
      const origem = ORIGENS[i % 3];
      const por = origem === 'painel' ? 'gbl' : origem;
      fotos.push({
        id: r.id, em: AGORA.toISOString(), origem, status: status[r.id] || 'aprovada', w: r.w, h: r.h, larguras: [480, 800, 1200],
        autorizacao: {
          versao: 1, por, em: AGORA.toISOString(), texto: fotosReais.AUTORIZACAO[por], pessoas: i === 0,
          ...(i === 0 ? { pessoasEm: AGORA.toISOString() } : {}), ...(origem === 'dono' ? { nome: 'Responsável Fictício' } : {})
        },
        funcao: r.funcao, categoria: r.categoria, alt: r.alt, analise: r.analise, medidas: r.medidas
      });
    }
    dadosFR.empresas[lead.id] = { fotos, link: null, dono: { dia: '', n: 0 } };
    storage.save('fotos-reais');
  }
  async function oficial(lead) {
    if (lead.segment !== 'odontologia') return;
    const { conta } = await consultorios.ativar(lead, { consultorio: { responsavel: 'Helena Prado Costa', cro: 'MG 23456' } });
    lead.oficial = { codigo: conta.codigo };
  }
  const texto = (lead) => `Oi! Fiz uma demonstração do site: ${previa.base()}/p/${lead.previa.slug}`;
  const nichos = Object.keys(BASE);
  let k = 80;
  for (const nicho of nichos) {
    // Fotos misturadas: o .zip leva só as autorizadas que a página usa, com o registro da autorização de cada uma
    const { lead, entrada, escolha } = montar(nicho, 'misturadas', ++k);
    await guardar(lead, entrada);
    await oficial(lead);
    const r = await exportador.exportar(lead, { agora: AGORA });
    const z = lerZip(r.zip);
    const html = z['index.html'];
    const leia = z['LEIA-ME.txt'];
    const pedidas = [...new Set((html + z['assets/tema.css']).match(/fotos\/[a-f0-9]{12}-\d{3,4}\.webp/g) || [])];
    const usadas = [...new Set(pedidas.map(a => a.slice(6, 18)))];
    const problemas = [];
    if (!usadas.length) problemas.push('nenhuma foto autorizada na página');
    for (const a of pedidas) if (!(a in z)) problemas.push(`${a} pedida e fora do .zip`);
    if (Object.keys(z).some(a => /^fotos\/foto-/.test(a)) || /\/foto\/\d+\/|googleusercontent|gbl-google-fotos|og:image/.test(html)) problemas.push('algo do Google ou a prévia do link no site oficial');
    if (usadas.some(id => !escolha.fotos.some(f => f.real === id))) problemas.push('uma foto que não é do site');
    if (!leia.includes('FOTOS AUTORIZADAS PELA EMPRESA') || /vieram do Google Maps/.test(leia)) problemas.push('LEIA-ME sem a seção das autorizadas ou com "vieram do Google Maps"');
    const reg = fotosReais.registros(lead, usadas);
    for (const f of reg) if (!leia.includes(`"${f.alt}"`) || !leia.includes(f.texto)) problemas.push(`LEIA-ME sem o registro de ${f.id}`);
    if (!reg.some(f => f.origem === 'dono') || !leia.includes('enviada pelo dono na página de fotos da empresa (autorizada por Responsável Fictício)')) problemas.push('LEIA-ME sem quem autorizou');
    if (!reg.some(f => f.pessoas) || !leia.includes('as pessoas que aparecem autorizaram o uso da imagem (registrado em 09/12/2026)')) problemas.push('LEIA-ME sem a autorização das pessoas');
    if (!leia.includes(fotosReais.AUTORIZACAO.dono)) problemas.push('LEIA-ME sem o texto da autorização do dono');
    if (!/do Google que a demonstração mostra (fica|ficam) de fora/.test(leia)) problemas.push('LEIA-ME sem o aviso das fotos do Google de fora');
    check(`${nicho}: o .zip leva só as ${usadas.length} autorizadas usadas (nos tamanhos pedidos), nada do Google, e o LEIA-ME com o registro de cada uma`, !problemas.length, lista(problemas));

    // A miniatura do WhatsApp: a mesma foto da prévia do link da página (a capa autorizada), pequena
    const capa = escolha.capa ? escolha.fotos[escolha.capa - 1] : null;
    const og = (pagina.pagina(lead, { base: previa.base() }).match(/property="og:image" content="[^"]*\/a\/([a-f0-9]{12})-link\.jpg"/) || [])[1] || '';
    const lp = await previa.previaDoLinkComMiniatura(lead, texto(lead));
    const meta = lp && lp.jpegThumbnail ? await sharp(lp.jpegThumbnail).metadata() : null;
    const cor = lp && lp.jpegThumbnail ? (await sharp(lp.jpegThumbnail).stats()).channels[0].mean : -99;
    const iCapa = entrada.reais.findIndex(x => capa && x.id === capa.real);
    check(`${nicho}: a miniatura do WhatsApp é a foto da prévia do link (a capa autorizada), em JPEG de 192 px, e o resto da prévia igual`,
      capa && capa.real && og === capa.real && meta && meta.format === 'jpeg' && meta.width === 192 && Math.abs(cor - corDe(iCapa)) <= 4 &&
      JSON.stringify({ ...lp, jpegThumbnail: undefined }) === JSON.stringify(previa.previaDoLink(lead, texto(lead))), JSON.stringify({ og, capa: capa && capa.real, meta: meta && [meta.format, meta.width], cor }));

    // A capa desaprovada: sai do .zip, da página e da miniatura (nada quebrado)
    dadosFR.empresas[lead.id].fotos.find(f => f.id === capa.real).status = 'revisar';
    const r2 = await exportador.exportar(lead, { agora: AGORA });
    const z2 = lerZip(r2.zip);
    const soReais = fotosVivo.hidratar(lead, null, { aprovadas: fotosReais.idsAprovados(lead) }).lead;
    const og2 = (pagina.pagina(soReais, { base: previa.base() }).match(/property="og:image" content="[^"]*\/a\/([a-f0-9]{12})-link\.jpg"/) || [])[1] || '';
    const lp2 = await previa.previaDoLinkComMiniatura(lead, texto(lead));
    const cor2 = lp2.jpegThumbnail ? (await sharp(lp2.jpegThumbnail).stats()).channels[0].mean : -99;
    check(`${nicho}: a capa desaprovada sai do .zip e da página, e a miniatura passa a ser a da prévia do link nova (ou nenhuma), nunca a dela`,
      !Object.keys(z2).some(a => a.includes(capa.real)) && !z2['index.html'].includes(capa.real) && !soReais.previa.fotos.some(f => f.real === capa.real) &&
      og2 !== capa.real && Boolean(lp2.jpegThumbnail) === Boolean(og2) && (!og2 || Math.abs(cor2 - corDe(entrada.reais.findIndex(x => x.id === og2))) <= 4),
      JSON.stringify({ og2, cor2, zip: Object.keys(z2).filter(a => a.startsWith('fotos/')) }));
    dadosFR.empresas[lead.id].fotos.find(f => f.id === capa.real).status = 'aprovada';

    // Sem nenhuma foto autorizada: o .zip só sai com a sua confirmação ("publicar sem fotos")
    const semReais = montar(nicho, 'so_google', ++k).lead;
    await oficial(semReais);
    let erro = null;
    try { await exportador.exportar(semReais, { agora: AGORA }); } catch (e) { erro = e; }
    const r3 = await exportador.exportar(semReais, { agora: AGORA, semFotos: true });
    const z3 = lerZip(r3.zip);
    check(`${nicho}: sem foto autorizada, o .zip pede a confirmação (409 sem_fotos) e, com ela, sai sem fotos, com o aviso das do Google`,
      erro && erro.status === 409 && erro.codigo === 'sem_fotos' && /Publicar sem fotos\?/.test(erro.message) &&
      !Object.keys(z3).some(a => a.startsWith('fotos/')) && !z3['LEIA-ME.txt'].includes('FOTOS AUTORIZADAS PELA EMPRESA') && /fotos do Google que a demonstração mostra/.test(z3['LEIA-ME.txt']),
      erro ? `${erro.status} ${erro.codigo}` : 'sem erro');
    const lp3 = await previa.previaDoLinkComMiniatura(semReais, texto(semReais));
    check(`${nicho}: sem foto autorizada, a mensagem sai sem miniatura (como antes)`, lp3 && !('jpegThumbnail' in lp3) && (await previa.miniaturaDoLink(semReais)) === null);
  }

  // Sem a marca: o .zip de sempre (sem a pergunta) e a prévia do link de sempre
  const { lead } = montar('barbearia', 'misturadas', ++k);
  const sem = copia(lead);
  delete sem.previa.projeto.criativo.fotos;
  sem.previa.fotos = sem.previa.fotos.filter(f => !f.real);
  const r = await exportador.exportar(sem, { agora: AGORA });
  const z = lerZip(r.zip);
  const lp = await previa.previaDoLinkComMiniatura(sem, texto(sem));
  check('sem a marca: o .zip sai sem a pergunta (as fotos do Google de fora, como antes) e a prévia do link sem miniatura',
    !Object.keys(z).some(a => a.startsWith('fotos/')) && /fotos do Google que a demonstração mostra/.test(z['LEIA-ME.txt']) && !z['LEIA-ME.txt'].includes('FOTOS AUTORIZADAS') &&
    JSON.stringify(lp) === JSON.stringify(previa.previaDoLink(sem, texto(sem))));
  check('fotosDoZip: um site antigo sai com "todas" de fora (o mesmo caminho de antes)', exportador.fotosDoZip(sem).fora === 'todas' && exportador.fotosDoZip({ previa: { fotos: [] } }).fora.length === 0);
}

function secao9() {
  console.log('\n9. A regra das fotos reais nos sites feitos antes dela');
  const storage = require('../src/storage');
  const previa = require('../src/previa');
  const motorN = require('../src/site/criativo/motor');
  const comM = motorN.LIGADOS;
  const feito = (id, extra = {}) => {
    const { lead } = montar('pizzaria', 'misturadas', id);
    lead.id = `cf-regra-${id}`;
    lead.status = 'novo';
    delete lead.previa.projeto.criativo.reais; // como os sites feitos antes da regra
    return Object.assign(lead, extra);
  };
  const naoEnviado = feito(901);
  const enviado = feito(902, { contactedAt: AGORA.toISOString(), status: 'contatado' });
  const aprovado = feito(903, { aprovacao: { em: AGORA.toISOString() } });
  const comPedidos = feito(904);
  comPedidos.previa.reconferir = { em: AGORA.toISOString(), motivo: 'pedidos' };
  const semFotos2 = feito(905);
  delete semFotos2.previa.projeto.criativo.fotos; // a odontologia com o banco de imagens, por exemplo
  const todas = [naoEnviado, enviado, aprovado, comPedidos, semFotos2];
  check('o site novo (montado com as fotos reais) já sai com a regra; os feitos antes, não',
    previa.soFotosReais(montar('pizzaria', 'misturadas', 906).lead) && !todas.some(l => previa.soFotosReais(l)));
  const n = previa.marcarSoFotosReais(todas);
  const m = (l) => Number(l.previa.projeto.criativo.reais) === 1;
  check('a mudança dos sites feitos antes: a marca em todos com as fotos reais (os enviados e os aprovados também: os desenhos saem da página)',
    n === 4 && [naoEnviado, enviado, aprovado, comPedidos].every(m) && !m(semFotos2) && !previa.soFotosReais(semFotos2) && previa.soFotosReais(enviado), String(n));
  check('a mudança: o robô confere de novo só o que ele ainda pode mandar (a marca reconferir), sem trocar a dos pedidos online',
    naoEnviado.previa.reconferir && naoEnviado.previa.reconferir.motivo === 'fotos' && !enviado.previa.reconferir && !aprovado.previa.reconferir &&
    comPedidos.previa.reconferir.motivo === 'pedidos' && (naoEnviado.previa.historico || []).some(h => /regra das fotos reais/.test(JSON.stringify(h))));
  check('a mudança roda uma vez só', previa.marcarSoFotosReais([feito(907)]) === 0 && (storage.read('settings', {}).migracoes || {})[previa.SO_FOTOS_REAIS].empresas === 4);
  check('a trava do envio automático: o site com a marca reconferir das fotos não sai sozinho', !previa.saiSozinho(naoEnviado) && comM.has('pizzaria'));
}

try { secao9(); } catch (e) { check('9. a regra das fotos reais nos sites feitos antes roda', false, e.stack); }
secao8().catch(e => { check('8. o .zip e a miniatura rodam', false, e.stack); }).then(() => {
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
});
