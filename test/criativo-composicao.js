/**
 * A composição da primeira dobra na tela (src/site/criativo/composicao.js e src/site/criativo-composicao.css), sem
 * navegador e sem IA:
 * 1. As classes da primeira tela (como a régua de semelhança vê a grade no computador e no celular) e a repetição;
 * 2. A escolha do lado da foto e do arranjo do celular: sem sorteio, a menos repetida nos sites recentes (o mesmo nicho
 *    pesa mais), nunca a mesma do site parecido quando há outra, o 'lado' só com o título que cabe, e nada nas
 *    composições sem lado ou sem arranjo;
 * 3. O DNA novo: com as fotos reais, os campos; sem elas, o DNA de sempre (os sites de antes não mudam); seis clínicas
 *    seguidas com a mesma primeira dobra saem com seis primeiras telas diferentes;
 * 4. A página: as classes no <html> e o CSS só com os campos; o 'lado' com o tamanho do título pela maior palavra e o
 *    'meio' no lugar dele quando ela não cabe; a ficha da empresa;
 * 5. A correção de um site parecido demais (D.mutar e motor.variar): só a composição troca quando basta; senão, a primeira
 *    dobra troca pela menos repetida (a abertura com foto não vira a tipográfica); os DNAs sem os campos, como sempre;
 * 6. O CSS: cada lado só no computador, cada arranjo só no celular, com as fotos de todas as composições com arranjo;
 * 7. Os sites feitos antes (previa.marcarComposicao): só os que o robô ainda pode mandar ganham a composição, com a marca
 *    reconferir e a trava do envio automático, uma vez só;
 * 8. As peças revistas pela avaliação de verdade (dna.pecas 3), nos três nichos: a numeração das seções em sequência, a
 *    abertura sem o horário de funcionamento, os próximos horários uma vez só, os títulos longos e o CSS só com a marca.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
delete process.env.ANTHROPIC_BASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-composicao-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9';
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const C = require('../src/site/criativo/composicao');
const D = require('../src/site/criativo/dna');
const S = require('../src/site/criativo/semelhanca');
const T = require('../src/site/criativo/tokens');
const motor = require('../src/site/criativo/motor');
const A = require('../src/site/criativo/odontologia');
const pagina = require('../src/site/pagina');
const leads = require('../src/leads');
const previa = require('../src/previa');
const FV = require('../src/site/fotos-vivo');
const { CASOS, leadDe } = require('./fixtures/criativo-casos');
// As rotas das fontes (as da página da demonstração)
const R = { fonteHtml: (a) => `/p/arquivos/${a}`, fonteCss: (a) => `/p/arquivos/${a}` };
const cssDe = (dna) => T.css(dna, { r: R, nicho: 'odontologia', fotos: [] });

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const dnaDe = (primeira_dobra, dobra_lado, dobra_celular, nicho = 'odontologia') => ({ primeira_dobra, dobra_lado, dobra_celular, nicho });

// ─── 1. As classes e a repetição ─────────────────────────────────────────────
console.log('\n1. As classes da primeira tela');
{
  const k = (d) => JSON.stringify(C.classes(d));
  check('os DNAs sem os campos: o lado de sempre de cada composição dividida e a foto no alto no celular',
    k({ primeira_dobra: 'dividida' }) === k({ primeira_dobra: 'arco' }) && C.classes({ primeira_dobra: 'dividida' }).pc === 'foto-direita' &&
    C.classes({ primeira_dobra: 'moldura' }).pc === 'foto-esquerda' && C.classes({ primeira_dobra: 'moldura' }).cel === 'faixa' && C.classes({ primeira_dobra: 'colagem' }).cel === 'faixa',
    [k({ primeira_dobra: 'dividida' }), k({ primeira_dobra: 'moldura' }), k({ primeira_dobra: 'colagem' })].join(' '));
  check('o lado troca a classe do computador; o meio e o lado trocam a do celular (o lado com a foto à esquerda ou à direita)',
    C.classes(dnaDe('dividida', 'esquerda', 'faixa')).pc === 'foto-esquerda' && C.classes(dnaDe('dividida', 'direita', 'meio')).cel === 'meio' &&
    C.classes(dnaDe('arco', 'direita', 'lado')).cel === 'lado-direita' && C.classes(dnaDe('arco', 'esquerda', 'lado')).cel === 'lado-esquerda' &&
    C.classes(dnaDe('editorial', '', 'lado')).cel === 'lado-esquerda');
  check('a editorial e a panorâmica são classes diferentes no computador; a tipográfica e as de ponta a ponta, as delas',
    C.classes(dnaDe('editorial', '', 'faixa')).pc === 'editorial' && C.classes(dnaDe('panoramica', '', 'faixa')).pc === 'panoramica' &&
    k(dnaDe('tipografica', '', '')) === JSON.stringify({ pc: 'tipografica', cel: 'tipografica' }) && k({ primeira_dobra: 'ponta' }) === JSON.stringify({ pc: 'cheia', cel: 'cheia' }));
  check('a repetição: 1 nas duas larguras, meia numa só, 0 em nenhuma',
    C.colisao({ pc: 'a', cel: 'b' }, { pc: 'a', cel: 'b' }) === 1 && C.colisao({ pc: 'a', cel: 'b' }, { pc: 'a', cel: 'c' }) === C.MEIA && C.colisao({ pc: 'a', cel: 'b' }, { pc: 'x', cel: 'y' }) === 0);
  check('os valores: fora da composição, nada; um valor estranho no DNA vira o de sempre',
    JSON.stringify(C.valores('tipografica', { dobra_lado: 'esquerda', dobra_celular: 'meio' })) === JSON.stringify({ lado: '', celular: '' }) &&
    JSON.stringify(C.valores('editorial', { dobra_lado: 'esquerda', dobra_celular: 'meio' })) === JSON.stringify({ lado: '', celular: 'meio' }) &&
    JSON.stringify(C.valores('dividida', { dobra_lado: 'cima', dobra_celular: 'diagonal' })) === JSON.stringify({ lado: 'direita', celular: 'faixa' }));
}

// ─── 2. A escolha ────────────────────────────────────────────────────────────
console.log('\n2. A escolha do lado e do arranjo');
{
  const base = { primeira_dobra: 'dividida', nicho: 'odontologia' };
  const e1 = C.escolher(base, { chave: 'clinica-a' });
  check('sem sorteio: a mesma empresa e os mesmos recentes dão a mesma escolha', JSON.stringify(e1) === JSON.stringify(C.escolher(base, { chave: 'clinica-a' })));
  check('a escolha é válida para a composição', C.LADOS.includes(e1.lado) && C.ARRANJOS.includes(e1.celular), JSON.stringify(e1));
  const escolhas = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(ch => JSON.stringify(C.escolher(base, { chave: ch }))));
  // Sem sites recentes, o celular fica com o arranjo preferido (o meio: o texto antes da foto) e o lado da foto no computador
  // gira pela empresa; com sites recentes, a repetição decide (as seis clínicas seguidas, na parte 3)
  check('sem sites recentes, empresas diferentes não saem todas iguais (o lado da foto gira pela empresa)', escolhas.size >= 2, [...escolhas].join(' '));
  const rec = [dnaDe('dividida', 'direita', 'faixa'), dnaDe('arco', 'esquerda', 'meio'), dnaDe('moldura', 'esquerda', 'lado'), dnaDe('letreiro', 'direita', 'meio'), dnaDe('arco', 'direita', 'lado')];
  const e2 = C.melhor(base, { chave: 'clinica-a', recentes: rec });
  check('com cinco sites recentes, a escolha não repete a primeira tela de nenhum (sobra uma livre)', e2.repetidas === 0 &&
    rec.every(r => C.colisao(C.classes({ ...base, dobra_lado: e2.lado, dobra_celular: e2.celular }), C.classes(r)) < 1), JSON.stringify(e2));
  // Só sobram duas livres: uma repete um site de outro nicho, a outra um do mesmo nicho
  const todas = [];
  for (const l of C.LADOS) for (const a of C.ARRANJOS) todas.push([l, a]);
  const ocupadas = todas.slice(2).map(([l, a]) => dnaDe('dividida', l, a));
  const outroNicho = dnaDe('dividida', todas[0][0], todas[0][1], 'barbearia');
  const mesmoNicho = dnaDe('dividida', todas[1][0], todas[1][1]);
  const e3 = C.escolher(base, { chave: 'x', recentes: [mesmoNicho, outroNicho, ...ocupadas] });
  check('todas repetem alguém: fica a que repete um site de outro nicho (o mesmo nicho pesa mais)', e3.lado === todas[0][0] && e3.celular === todas[0][1], JSON.stringify(e3));
  const parecido = dnaDe('dividida', 'direita', 'faixa');
  const e4 = C.escolher({ ...base, dobra_lado: 'direita', dobra_celular: 'faixa' }, { chave: 'x', recentes: [], evitar: parecido });
  check('na correção, nunca a mesma primeira tela do site parecido (quando há outra)', C.colisao(C.classes({ ...base, dobra_lado: e4.lado, dobra_celular: e4.celular }), C.classes(parecido)) < 1, JSON.stringify(e4));
  const longas = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(ch => C.escolher(base, { chave: ch, titulo: 'Implantodontia com *hora marcada*' }));
  check('o título com uma palavra maior que a coluna do lado: o lado nunca é escolhido', longas.every(x => x.celular !== 'lado'), JSON.stringify(longas));
  check('a maior palavra: sem a marca do destaque e sem pontuação', C.maiorPalavra('Tratamento *explicado*, com calma!') === 10 && C.maiorPalavra('') === 0 && C.cabeAoLado('Cuidado *de verdade*') && !C.cabeAoLado('Odontopediatria para todos'));
  check('composições sem lado ou sem arranjo: nada a escolher nelas',
    JSON.stringify(C.escolher({ primeira_dobra: 'tipografica' }, {})) === JSON.stringify({ lado: '', celular: '' }) &&
    C.escolher({ primeira_dobra: 'editorial' }, { chave: 'q' }).lado === '' && C.escolher({ primeira_dobra: 'colagem' }, { chave: 'q' }).celular === '' &&
    C.escolher({ primeira_dobra: 'ponta' }, {}).lado === '');
}

// ─── 3. O DNA novo ───────────────────────────────────────────────────────────
console.log('\n3. O DNA');
const c0 = CASOS.find(x => x.id === 'moderna-dividida');
/** Uma clínica com fotos do Google montada pelo motor, como no robô (fotos2: as fotos reais). */
function montar(id, dobra, { fotos2 = true, titulo = '' } = {}) {
  const { lead } = leadDe({ ...c0, id, base: 'moderna-google', nome: `Clínica ${id}`, bruto: { ...c0.bruto, primeira_dobra: dobra } });
  lead.previa.versao = 2;
  lead.previa.criadaEm = new Date(Date.now() - 3600000 + leads.all().length * 1000).toISOString();
  if (titulo) lead.previa.projeto.textos.abertura.titulo = titulo;
  const dados = (lead.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
  const ctx = motor.contexto(lead, { fotos: dados, fotos2, coresMarca: [] });
  const p0 = { ...lead.previa.projeto };
  delete p0.criativo;
  delete p0.arte;
  lead.previa.projeto = motor.criar(lead, p0, { bruto: { ...c0.bruto, primeira_dobra: dobra }, ctx, origem: 'ia' }).projeto;
  return lead;
}
{
  const l1 = montar('dna-a', 'dividida');
  const d1 = D.criativoDe(l1.previa.projeto);
  check('com as fotos reais: o DNA ganha o lado da foto e o arranjo do celular, válidos para a composição',
    C.tem(d1) && C.LADOS.includes(d1.dobra_lado) && C.ARRANJOS.includes(d1.dobra_celular) && d1.fotos === 2, JSON.stringify({ l: d1.dobra_lado, c: d1.dobra_celular }));
  const l0 = montar('dna-b', 'dividida', { fotos2: false });
  const d0 = D.criativoDe(l0.previa.projeto);
  check('sem as fotos reais: o DNA de sempre, sem os campos', !('dobra_lado' in d0) && !('dobra_celular' in d0) && !C.tem(d0));
  const ctxN = { nicho: 'odontologia', adaptador: A, fatos: A.fatos(l0), chave: 'n', origem: 'teste' };
  check('a conferência do DNA sem as fotos reais é a de sempre (os sites de antes e os casos de teste não mudam)',
    JSON.stringify(D.normalizar(copia(c0.bruto), ctxN).dna) === JSON.stringify(D.normalizar(copia(c0.bruto), { ...ctxN, recentes: [dnaDe('dividida', 'direita', 'meio')] }).dna) &&
    !('dobra_lado' in D.normalizar(copia(c0.bruto), ctxN).dna));
  // Seis clínicas seguidas pedindo a mesma primeira dobra: cada uma vê as anteriores
  const seis = [];
  for (let i = 0; i < 6; i++) {
    const l = montar(`seguida-${i}`, 'dividida');
    leads.all().push(l);
    seis.push(D.criativoDe(l.previa.projeto));
  }
  const telas = seis.map(d => JSON.stringify(C.classes(d)));
  check('seis clínicas seguidas com a mesma primeira dobra: as quatro primeiras telas possíveis (dois lados e dois arranjos, sem o lado no celular) antes de repetir, e nunca a do site anterior',
    new Set(telas.slice(0, 4)).size === 4 && telas.every((t, i) => i === 0 || t !== telas[i - 1]) && seis.every(d => d.primeira_dobra === 'dividida' && d.dobra_celular !== 'lado'), telas.join(' '));
  for (const l of [...leads.all()]) if (/^v3-seguida-/.test(l.id)) leads.all().splice(leads.all().indexOf(l), 1);
}

// ─── 4. A página ─────────────────────────────────────────────────────────────
console.log('\n4. A página');
{
  const html = (lead) => pagina.pagina(lead, { base: '' });
  const classesHtml = (h) => ((h.match(/<html[^>]*class="([^"]*)"/) || [])[1] || '').split(' ');
  const comLado = (lead, lado, cel) => { const p = copia(lead.previa.projeto); Object.assign(p.criativo, { dobra_lado: lado, dobra_celular: cel }); return { ...lead, previa: { ...lead.previa, projeto: p } }; };
  const l = montar('pag-a', 'dividida', { titulo: 'Tratamento explicado com calma, *do primeiro dia*' });
  const h1 = classesHtml(html(comLado(l, 'esquerda', 'lado')));
  check('o <html>: o lado da foto, o arranjo e o tamanho do título pela maior palavra (10 letras)', h1.includes('dl-esquerda') && h1.includes('dc-lado') && h1.includes('tl-10'), h1.join(' '));
  const h2 = classesHtml(html(comLado(l, 'direita', 'meio')));
  check('o meio: sem a classe do tamanho do título', h2.includes('dl-direita') && h2.includes('dc-meio') && !h2.some(c => /^tl-/.test(c)), h2.join(' '));
  const longo = { ...l, previa: { ...l.previa, projeto: { ...copia(l.previa.projeto), textos: { ...l.previa.projeto.textos, abertura: { ...l.previa.projeto.textos.abertura, titulo: 'Odontopediatria e *ortodontia*' } } } } };
  const h3 = classesHtml(html(comLado(longo, 'esquerda', 'lado')));
  check('o título que não cabe ao lado da foto (o título mudou depois): a página mostra o meio', h3.includes('dc-meio') && !h3.includes('dc-lado') && !h3.some(c => /^tl-/.test(c)), h3.join(' '));
  const curto = { ...l, previa: { ...l.previa, projeto: { ...copia(l.previa.projeto), textos: { ...l.previa.projeto.textos, abertura: { ...l.previa.projeto.textos.abertura, titulo: 'Sorria *já*' } } } } };
  check('palavras curtas: o tamanho do título da coluna é o de 7 letras (o máximo da coluna)', classesHtml(html(comLado(curto, 'esquerda', 'lado'))).includes('tl-7'));
  const css = cssDe(D.criativoDe(comLado(l, 'esquerda', 'lado').previa.projeto));
  const cssSem = cssDe(D.criativoDe(montar('pag-b', 'dividida', { fotos2: false }).previa.projeto));
  check('o CSS da composição entra só com os campos', css.includes(C.CSS) && !cssSem.includes('dc-lado') && !cssSem.includes('dl-esquerda'));
  const semCampos = montar('pag-c', 'dividida', { fotos2: false });
  const hs = classesHtml(html(semCampos));
  check('a página sem os campos: nenhuma classe da composição', !hs.some(c => /^(dl|dc|tl)-/.test(c)), hs.join(' '));
  const tipo = comLado(montar('pag-d', 'tipografica'), '', '');
  check('a tipográfica: nenhuma classe de lado nem de arranjo', !classesHtml(html(tipo)).some(c => /^(dl|dc|tl)-/.test(c)));
  // A página que montou outra composição (as fotos mudaram): as classes seguem a que a página montou
  check('as classes seguem a composição que a página montou (a moldura com o lado de sempre: a foto à esquerda)',
    JSON.stringify(C.classesDoHtml({ dobra_lado: '', dobra_celular: 'faixa' }, 'moldura')) === JSON.stringify(['dl-esquerda', 'dc-faixa']) &&
    C.classesDoHtml({ dobra_lado: 'direita', dobra_celular: 'meio' }, 'tipografica').length === 0);
  const inf = previa.info({ ...l, previa: { ...l.previa, projeto: comLado(l, 'esquerda', 'lado').previa.projeto } });
  check('a ficha: a primeira dobra com o lado da foto, o arranjo do celular, o tom do texto, a peça e o destaque do título, em palavras',
    inf.criativo && inf.criativo.primeiraDobra.startsWith(`${require('../src/site/criativo/familias').NOMES_DOBRA.dividida}: foto à esquerda no computador; no celular, foto ao lado do título; `) &&
    Object.values(C.NOMES_TOM).some(n => inf.criativo.primeiraDobra.includes(`; ${n}`)) && Object.values(C.NOMES_PECA).some(n => inf.criativo.primeiraDobra.includes(`; ${n}`))
    && Object.values(C.NOMES_DESTAQUE).some(n => inf.criativo.primeiraDobra.endsWith(n)), inf.criativo && inf.criativo.primeiraDobra);
}

// ─── 5. A correção de um site parecido demais ───────────────────────────────
console.log('\n5. A correção');
{
  const ctx = (lead) => ({ chave: lead.previa.slug, fatos: A.fatos(lead), titulo: lead.previa.projeto.textos.abertura.titulo });
  const l = montar('mut-a', 'moldura', { titulo: 'Cuidado *de verdade*' });
  const d0 = { ...D.criativoDe(l.previa.projeto), dobra_lado: 'direita', dobra_celular: 'faixa' };
  // a) o site parecido tem a mesma primeira tela e sobra uma livre: só a composição troca
  const parecido = { ...copia(d0), direcao: 'classica' };
  const r1 = D.mutar(d0, S.camposParaTrocar({ dobra: 0.8, total: 0.6, partes: { desenho: 0.6 }, iguais: [], campos: [] }), { parecido, recentes: [parecido], adaptador: A, ctx: ctx(l) });
  check('a mesma primeira tela do site parecido, com outra livre: só o lado e o arranjo trocam, a primeira dobra fica',
    r1.dna.primeira_dobra === 'moldura' && C.colisao(C.classes(r1.dna), C.classes(parecido)) === 0 && /^composição da primeira dobra: /.test(r1.trocas[0]) &&
    !r1.trocas.some(t => /^primeira dobra:/.test(t)), r1.trocas.join(' | '));
  // b) já eram diferentes: a semelhança vem de outra coisa e a primeira dobra troca
  const outro = { ...copia(d0), dobra_lado: 'esquerda', dobra_celular: 'meio' };
  const r2 = D.mutar(d0, ['composicao', 'primeira_dobra', 'cabecalho'], { parecido: outro, recentes: [outro], adaptador: A, ctx: ctx(l) });
  check('as primeiras telas já eram diferentes: a primeira dobra troca (e a composição é escolhida de novo para ela)',
    r2.dna.primeira_dobra !== 'moldura' && r2.trocas.some(t => /^primeira dobra: moldura → /.test(t)) && C.tem(r2.dna), r2.trocas.join(' | '));
  // c) todas as combinações da moldura repetem algum site recente: a primeira dobra troca pela menos repetida, com foto
  const ocupadas = [];
  for (const lado of C.LADOS) for (const cel of C.ARRANJOS) ocupadas.push({ ...copia(d0), dobra_lado: lado, dobra_celular: cel });
  const iguais = ocupadas.find(x => x.dobra_lado === 'direita' && x.dobra_celular === 'faixa');
  const r3 = D.mutar(d0, ['composicao', 'primeira_dobra', 'cabecalho'], { parecido: iguais, recentes: ocupadas, adaptador: A, ctx: ctx(l) });
  check('todas as telas da moldura já usadas: a primeira dobra troca por uma com foto, sem repetir nenhuma tela recente',
    r3.dna.primeira_dobra !== 'moldura' && r3.dna.primeira_dobra !== 'tipografica' && ocupadas.every(o => C.colisao(C.classes(r3.dna), C.classes(o)) < 1), `${r3.dna.primeira_dobra} ${JSON.stringify(C.classes(r3.dna))} | ${r3.trocas.join(' | ')}`);
  // d) os DNAs sem os campos: a correção de sempre
  const velho = { ...copia(d0) };
  delete velho.dobra_lado;
  delete velho.dobra_celular;
  const rv = D.mutar(velho, ['composicao', 'primeira_dobra'], { parecido: copia(velho), recentes: [], adaptador: A, ctx: { chave: 'v', fatos: A.fatos(l) } });
  const rv2 = D.mutar(velho, ['primeira_dobra'], { parecido: copia(velho), recentes: [], adaptador: A, ctx: { chave: 'v', fatos: A.fatos(l) } });
  check('os DNAs sem os campos: "composicao" não muda nada, a correção é a de sempre', JSON.stringify(rv) === JSON.stringify(rv2) && !('dobra_lado' in rv.dna), JSON.stringify(rv.trocas));
  // e) motor.variar: o site parecido sai com outra primeira tela, sem chamar a IA
  const lead = montar('var-a', 'dividida');
  lead.previa.slug = 'var-a-v3teste';
  const dnaL = { ...D.criativoDe(lead.previa.projeto), dobra_lado: 'direita', dobra_celular: 'faixa' };
  lead.previa.projeto = { ...lead.previa.projeto, criativo: dnaL };
  const m = { id: 'x', nome: 'Outra', slug: 'outra', total: 0.6, pagina: 0.6, dobra: 0.82, partes: { desenho: 0.6, sequencia: 0.4 }, iguais: ['primeira dobra'], campos: [], parecido: true, dnaDele: { ...copia(dnaL), direcao: 'classica' } };
  const v = motor.variar(lead, lead.previa.projeto, m);
  const dv = v && D.criativoDe(v.projeto);
  check('motor.variar: a primeira tela fica diferente da do site parecido, com a estrutura montada de novo',
    dv && C.colisao(C.classes(dv), C.classes(m.dnaDele)) === 0 && v.trocas.length > 0 && Boolean(v.projeto.arte), v ? v.trocas.join(' | ') : 'nada');
}

// ─── 6. O CSS ────────────────────────────────────────────────────────────────
console.log('\n6. O CSS');
{
  const css = C.CSS;
  const pc = css.slice(css.indexOf('@media (min-width: 960px)'), css.indexOf('@media (max-width: 599px)'));
  const cel = css.slice(css.indexOf('@media (max-width: 599px)'));
  check('os lados só no computador (960 px ou mais) e os arranjos só no celular (até 599 px)',
    /dl-esquerda/.test(pc) && /dl-direita/.test(pc) && !/dc-/.test(pc) && /dc-meio/.test(cel) && /dc-lado/.test(cel) &&
    css.indexOf('@media (min-width: 960px)') >= 0 && css.split('@media').length === 3);
  const fotos = ['.c-dobra-grade > .c-dobra-foto', '.c-dobra-mold > .c-moldura', '.c-arco > .c-foto', '.c-dobra-ed-foto > .c-foto', '.c-dobra-pan > .c-foto', '.c-dobra-let > .c-dobra-foto'];
  check('o meio e o lado arrumam a foto de todas as composições com arranjo (dividida, moldura, arco, editorial, panorâmica e letreiro)',
    fotos.every(f => cel.split(f).length >= 3) && C.COM_ARRANJO.length === 6);
  check('o título do lado: um tamanho para cada maior palavra, de 7 até a maior que cabe (sem partir palavra)',
    [7, 8, 9, 10].every(n => cel.includes(`.tl-${n} `)) && /hyphens: manual/.test(cel) && C.LADO_MAX === 11);
  check('o recorte da foto do celular com a mesma força das regras de sempre (a correção do celular continua valendo depois)',
    /html\.v3\.dc-meio \.c-dobra-foto, html\.dc-meio \.c-moldura \.c-foto \{ aspect-ratio/.test(cel) && /html\.v3\.dc-lado \.c-dobra-foto, html\.dc-lado \.c-moldura \.c-foto \{ aspect-ratio/.test(cel));
  const ordem = cssDe({ ...D.criativoDe(montar('css-b', 'dividida').previa.projeto), celular: { foto: 'baixa' } });
  check('a correção do celular vem depois do CSS da composição', ordem.indexOf(C.CSS) >= 0 && ordem.indexOf('aspect-ratio: 21 / 9') > ordem.indexOf(C.CSS));
  const dnaLado = { ...D.criativoDe(montar('css-c', 'dividida').previa.projeto), dobra_lado: 'esquerda', dobra_celular: 'lado' };
  const baixa = cssDe({ ...dnaLado, celular: { foto: 'baixa' } });
  const alta = cssDe({ ...dnaLado, celular: { foto: 'alta' } });
  check('a foto mais baixa ou mais alta da correção do celular continua em pé no arranjo lado (quadrada ou 2:3), depois da regra de sempre',
    /html\.v3\.dc-lado \.c-dobra-foto, html\.dc-lado \.c-moldura \.c-foto \{ aspect-ratio: 1 \/ 1; max-height: 34svh; \}/.test(baixa) && baixa.lastIndexOf('aspect-ratio: 1 / 1') > baixa.lastIndexOf('aspect-ratio: 21 / 9') &&
    alta.includes('aspect-ratio: 2 / 3; max-height: 46svh;') && !cssDe({ ...dnaLado, dobra_celular: 'meio', celular: { foto: 'baixa' } }).includes('aspect-ratio: 1 / 1; max-height: 34svh'));
  check('sem a composição, a correção do celular é a de sempre', T.cssDoCelular({ foto: 'baixa' }, 1, 'medio') === T.cssDoCelular({ foto: 'baixa' }, 1, 'medio', false) && !T.cssDoCelular({ foto: 'baixa' }, 1, 'medio').includes('dc-lado'));
}

// ─── 7. Os sites feitos antes da composição ─────────────────────────────────
console.log('\n7. Os sites feitos antes da composição');
{
  const storage = require('../src/storage');
  const agora = new Date().toISOString();
  const feito = (id, extra = {}) => {
    const l = montar(`mig-${id}`, 'dividida');
    l.status = 'novo';
    delete l.previa.projeto.criativo.dobra_lado; // como os sites feitos antes da composição
    delete l.previa.projeto.criativo.dobra_celular;
    delete l.previa.projeto.criativo.dobra_tom;
    l.previa.situacao = 'abaixo_do_padrao';
    return Object.assign(l, extra);
  };
  const a = feito('a');
  const b = feito('b');
  const c = feito('c');
  const enviado = feito('enviado', { contactedAt: agora, status: 'contatado' });
  const aprovado = feito('aprovado', { aprovacao: { em: agora } });
  const editado = feito('editado', { ia: { editada: true } });
  const semFotos2 = feito('sem-fotos2');
  delete semFotos2.previa.projeto.criativo.fotos; // o motor de antes das fotos reais (o banco de imagens)
  const comPedidos = feito('pedidos');
  comPedidos.previa.reconferir = { em: agora, motivo: 'pedidos' };
  const todas = [a, b, c, enviado, aprovado, editado, semFotos2, comPedidos];
  for (const l of todas) leads.all().push(l);
  const n = previa.marcarComposicao(todas);
  const comComp = (l) => C.tem(D.criativoDe(l.previa.projeto));
  check('a mudança dos sites feitos antes: só os que o robô ainda pode mandar ganham a composição (os enviados, os aprovados, os editados e os sem as fotos reais ficam como estavam)',
    n === 4 && [a, b, c, comPedidos].every(comComp) && ![enviado, aprovado, editado, semFotos2].some(comComp), String(n));
  check('a mudança: a marca reconferir (o robô confere de novo antes de qualquer envio), sem trocar a dos pedidos online, e o histórico conta',
    [a, b, c].every(l => l.previa.reconferir && l.previa.reconferir.motivo === 'composicao') && comPedidos.previa.reconferir.motivo === 'pedidos' && !enviado.previa.reconferir &&
    (a.previa.historico || []).some(h => h.tipo === 'semelhanca' && /composição na tela/.test(h.detalhe)), JSON.stringify((a.previa.historico || []).slice(-1)));
  const telas = [a, b, c, comPedidos].map(l => JSON.stringify(C.classes(D.criativoDe(l.previa.projeto))));
  check('as quatro clínicas com a mesma primeira dobra: pelo menos três primeiras telas diferentes, nunca a do site anterior (os de antes sem a composição ocupam a de sempre)',
    new Set(telas).size >= 3 && telas.every((t, i) => i === 0 || t !== telas[i - 1]), telas.join(' '));
  const tonsMig = [a, b, c, comPedidos].map(l => D.criativoDe(l.previa.projeto).dobra_tom);
  check('a mudança: o tom do texto da abertura também (como nos sites novos), sem o mesmo tom em todas', tonsMig.every(t => C.TONS_DOBRA.includes(t)) && new Set(tonsMig).size >= 2 &&
    !('dobra_tom' in D.criativoDe(enviado.previa.projeto)), tonsMig.join(' '));
  check('a mudança roda uma vez só', previa.marcarComposicao([feito('depois')]) === 0 && (storage.read('settings', {}).migracoes || {})[previa.COMPOSICAO].empresas === 4);
  check('a trava do envio automático: o site com a marca reconferir da composição não sai sozinho', !previa.saiSozinho(a));
}

// ─── 8. As peças revistas pela avaliação de verdade (dna.pecas 3) ───────────
console.log('\n8. As peças revistas pela avaliação de verdade');
{
  const CM = require('../src/site/criativo/comum');
  const numeros = (html) => [...html.matchAll(/<span class="c-num(?: c-num-solto)?" aria-hidden="true">(\d+)<\/span>/g)].map(m => Number(m[1]));
  const abertura = (html) => { const i = html.indexOf('<section class="hero'); return i < 0 ? '' : html.slice(i, html.indexOf('</section>', i)); };
  const novo = montar('p3-a', 'dividida');
  const velho = montar('p3-b', 'dividida', { fotos2: false });
  const dn = D.criativoDe(novo.previa.projeto);
  check('a marca: as peças revistas pela avaliação (pecas 3) nos sites com as fotos reais; nos outros, a de sempre (2)', dn.pecas === 3 && D.criativoDe(velho.previa.projeto).pecas === 2 && T.comPecas3(dn) && !T.comPecas3(D.criativoDe(velho.previa.projeto)));
  const h = pagina.pagina(novo, { base: '' });
  const ns = numeros(h);
  check('a numeração dos títulos das seções em sequência (01, 02, 03...), sem pular', ns.length >= 4 && ns.every((n, i) => n === i + 1), ns.join(','));
  check('a abertura sem o "Aberto agora / Fechado agora" (o horário fica só no cartão de localização)', !/od-aberto/.test(abertura(h)) && /Horário de atendimento/i.test(h));
  const listas = (h.match(/class="od-mini-horas/g) || []).length;
  check('os próximos horários uma vez só, na abertura (a faixa de convite e o final sem a lista)', listas === 1 && /class="od-mini-horas/.test(abertura(h)), String(listas));
  const titulos = [...h.matchAll(/<h2 id="[^"]*" class="(c-h2[^"]*)">([\s\S]*?)<\/h2>/g)].map(m => ({ cls: m[1], n: m[2].replace(/<[^>]*>/g, '').trim().length }));
  check('os títulos de seção longos com a classe do tamanho menor no celular; os curtos, sem ela',
    titulos.every(t => (t.n >= CM.TITULO_LONGO) === /c-h2-longo/.test(t.cls)), JSON.stringify(titulos));
  const cssNovo = cssDe(dn);
  check('o CSS das peças revistas pela avaliação só com a marca', cssNovo.includes(T.PECAS3) && !cssDe(D.criativoDe(velho.previa.projeto)).includes(T.PECAS3));
  const hv = pagina.pagina(velho, { base: '' });
  check('o site de antes (sem a marca): a numeração, a abertura e os horários de sempre', /od-aberto/.test(abertura(hv)) && (hv.match(/class="od-mini-horas/g) || []).length >= 2 && !/c-h2-longo/.test(hv));
  check('a numeração e os títulos: funções puras (sem número, nada muda; título curto, nada muda)',
    CM.renumerar('<p>x</p>') === '<p>x</p>' && CM.marcarTitulosLongos('<h2 id="a" class="c-h2">Curto</h2>') === '<h2 id="a" class="c-h2">Curto</h2>' && CM.semAberto('') === '');
  // Barbearia e pizzaria: as mesmas peças
  const agora = new Date();
  for (const [nicho, arq, caso] of [['barbearia', 'criativo-casos-barbearia', 'classica-dividida'], ['pizzaria', 'criativo-casos-pizzaria', 'artesanal-dividida']]) {
    const m = require(`./fixtures/${arq}`);
    const c = m.CASOS.find(x => x.id === caso);
    const r = m.leadDe({ ...c, id: `p3-${caso}` }, { agora });
    const l = r.lead || r;
    const dados = (l.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = { ...motor.contexto(l, { fotos: dados, fotos2: true, coresMarca: [] }), recentes: [] };
    const p0 = { ...l.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    l.previa.projeto = motor.criar(l, p0, { bruto: JSON.parse(JSON.stringify(c.bruto)), ctx, origem: 'ia' }).projeto;
    const hn = pagina.pagina(l, { base: '' });
    const nn = numeros(hn);
    check(`${nicho}: as peças revistas (pecas 3), a numeração em sequência e a abertura sem o horário de funcionamento`,
      D.criativoDe(l.previa.projeto).pecas === 3 && nn.length >= 3 && nn.every((n, i) => n === i + 1) && !/od-aberto/.test(abertura(hn)), `${nn.join(',')} ${/od-aberto/.test(abertura(hn))}`);
    // (os horários na abertura quando a peça dela é a dos horários; com os serviços da casa, nenhuma vez)
    const pecaB = D.criativoDe(l.previa.projeto).dobra_peca;
    if (nicho === 'barbearia') check('barbearia: os próximos horários uma vez só, na abertura (ou nenhuma, com os serviços da casa no lugar)', (hn.match(/class="od-mini-horas/g) || []).length === (pecaB === 'servicos' && /od-mini-servicos/.test(hn) ? 0 : 1), pecaB);
  }
}

// ─── 9. A oferta sem foto (peças 3) ──────────────────────────────────────────
console.log('\n9. A oferta sem foto nos itens');
{
  const CM = require('../src/site/criativo/comum');
  const PR = require('../src/site/criativo/prompt');
  const ofertaDe = (html) => ((html.match(/<section[^>]*class="c-sec[^"]*c-oferta--([a-z_]+)/) || [])[1] || '');
  const planoDe = (lead, secao) => ((D.criativoDe(lead.previa.projeto).plano || []).find(s => s.secao === secao) || {}).desenho;
  /**
   * O site com o desenho da oferta trocado no DNA (e, na odontologia, o módulo da estrutura montada com ele), como um
   * site montado antes desta mudança (pecas: a marca das peças).
   */
  const comOferta = (lead, secao, desenho, pecas) => {
    const p = copia(lead.previa.projeto);
    p.criativo.plano = p.criativo.plano.map(s => (s.secao === secao ? { ...s, desenho } : s));
    if (p.arte && A.LEGADO[secao]) p.arte.secoes = p.arte.secoes.map(s => (s.tipo === secao ? { ...s, modulo: A.LEGADO[secao][desenho] } : s));
    if (pecas) p.criativo.pecas = pecas;
    return { ...lead, previa: { ...lead.previa, projeto: p } };
  };
  check('a regra: só com a marca e sem foto nos itens (com uma foto ou sem a marca, o desenho pedido; os de texto sempre cabem)',
    CM.ofertaPedeFoto('cartoes', { pecas3: true, fotosNaOferta: 0 }) !== '' && CM.ofertaPedeFoto('cartoes', { pecas3: true, fotosNaOferta: 2 }) === '' &&
    CM.ofertaPedeFoto('mosaico', { pecas3: false }) === '' && CM.ofertaPedeFoto('lista', { pecas3: true, fotosNaOferta: 0 }) === '' &&
    CM.desenhoDaOferta('carrossel', { pecas3: true }) === 'tabela' && CM.desenhoDaOferta('mosaico', { pecas3: true }, d => d !== 'indice') === 'destaque' &&
    CM.desenhoDaOferta('cartoes', { pecas3: false }) === 'cartoes' && CM.desenhoDaOferta('cartoes', { pecas3: true }, () => false) === 'lista');
  // Odontologia: o caso pede cartões nos tratamentos (nenhum tratamento tem foto com as fotos reais)
  const novo = montar('of-a', 'dividida');
  const velho = montar('of-b', 'dividida', { fotos2: false });
  const dNovo = planoDe(novo, 'tratamentos');
  check('na criação, com as fotos reais: o plano dos tratamentos fica com um desenho feito para texto, e a página mostra o do plano',
    c0.bruto.plano.some(s => s.secao === 'tratamentos' && s.desenho === 'cartoes') && dNovo && !CM.OFERTA_COM_FOTO.includes(dNovo) &&
    ofertaDe(pagina.pagina(novo, { base: '' })) === dNovo, `${dNovo} ${ofertaDe(pagina.pagina(novo, { base: '' }))}`);
  check('sem as fotos reais (sem a marca): os cartões de sempre', planoDe(velho, 'tratamentos') === 'cartoes' && ofertaDe(pagina.pagina(velho, { base: '' })) === 'cartoes');
  for (const pedido of CM.OFERTA_COM_FOTO) {
    const depois = ofertaDe(pagina.pagina(comOferta(novo, 'tratamentos', pedido), { base: '' }));
    check(`um site que ganhou a marca depois com ${pedido} nos tratamentos: a página mostra o desenho para texto mais próximo`,
      CM.OFERTA_SEM_FOTO[pedido].includes(depois), depois);
  }
  check('um site com as fotos reais feito antes da marca (peças 2): a oferta de sempre',
    ofertaDe(pagina.pagina(comOferta(novo, 'tratamentos', 'carrossel', 2), { base: '' })) === 'carrossel');
  // Barbearia e pizzaria: os serviços e o cardápio não têm foto
  const agora = new Date();
  for (const [nicho, arq, caso, secao] of [['barbearia', 'criativo-casos-barbearia', 'classica-dividida', 'servicos'], ['pizzaria', 'criativo-casos-pizzaria', 'artesanal-dividida', 'cardapio']]) {
    const m = require(`./fixtures/${arq}`);
    const c = m.CASOS.find(x => x.id === caso);
    const criar = (id, pedido, fotos2) => {
      const bruto = JSON.parse(JSON.stringify(c.bruto));
      bruto.plano = bruto.plano.map(s => (s.secao === secao ? { ...s, desenho: pedido } : s));
      const r = m.leadDe({ ...c, id, bruto }, { agora });
      const l = r.lead || r;
      const dados = (l.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
      const ctx = { ...motor.contexto(l, { fotos: dados, fotos2, coresMarca: [] }), recentes: [] };
      const p0 = { ...l.previa.projeto };
      delete p0.criativo;
      delete p0.arte;
      l.previa.projeto = motor.criar(l, p0, { bruto, ctx, origem: 'ia' }).projeto;
      return l;
    };
    const ln = criar(`of-${nicho}-a`, 'mosaico', true);
    const dn = planoDe(ln, secao);
    check(`${nicho}: na criação, o mosaico pedido sem foto nos itens vira um desenho para texto, e a página mostra o do plano`,
      dn && !CM.OFERTA_COM_FOTO.includes(dn) && ofertaDe(pagina.pagina(ln, { base: '' })) === dn, `${dn} ${ofertaDe(pagina.pagina(ln, { base: '' }))}`);
    const depois = ofertaDe(pagina.pagina(comOferta(ln, secao, 'carrossel'), { base: '' }));
    check(`${nicho}: um site que ganhou a marca depois com carrossel: a página troca por um desenho para texto`, depois && !CM.OFERTA_COM_FOTO.includes(depois), depois);
    check(`${nicho}: um site feito antes da marca (peças 2) com carrossel: o carrossel de sempre`,
      ofertaDe(pagina.pagina(comOferta(ln, secao, 'carrossel', 2), { base: '' })) === 'carrossel');
    const lv = criar(`of-${nicho}-b`, 'mosaico', false);
    check(`${nicho}: sem as fotos reais, o mosaico pedido fica`, planoDe(lv, secao) === 'mosaico' && ofertaDe(pagina.pagina(lv, { base: '' })) === 'mosaico');
  }
  check('o pedido à IA com as fotos reais diz que a oferta não tem foto e quais desenhos usar; o de antes, não',
    /não têm foto: na seção deles, escolha um desenho feito para texto/.test(PR.SISTEMA_V3_FOTOS2) && !/escolha um desenho feito para texto/.test(PR.SISTEMA_V3));
  check('o CSS das peças 3: o tratamento em destaque sem foto numa faixa larga no computador (só na odontologia)',
    /html\.v3\.nicho-odontologia \.c-ofd:has\(> \.c-ofd-principal:not\(\.com-foto\)\) \{ grid-template-columns: minmax\(0, 1fr\); \}/.test(T.PECAS3));
  // (a quinta rodada: 0,14 s, os atrasos até 0,08 s e a margem de 30% do CSS, que o site.js lê; sem ela, os 8% de antes)
  const siteJs = require('fs').readFileSync(require('path').join(__dirname, '../src/site/site.js'), 'utf8');
  check('o CSS das peças 3: a revelação ao rolar com a opacidade em 0,14 s e os atrasos menores (o movimento no ritmo da direção), e o observador começando 30% da tela antes de o bloco entrar nela (os sites sem a margem no CSS continuam com 8%)',
    /html\.js\.v3 \.rv \{ transition: opacity \.14s [^;]*, transform var\(--c-dur\) var\(--c-mov\); \}/.test(T.PECAS3) && /html\.js\.v3 \.rv-d5 \{ transition-delay: \.08s; \}/.test(T.PECAS3) &&
    /html\.v3 \{ --c-rv-margem: 30%; \}/.test(T.PECAS3) && /getPropertyValue\('--c-rv-margem'\)/.test(siteJs) &&
    /rootMargin: '0px 0px ' \+ \(\/\^\\d\{1,2\}%\$\/\.test\(margem\) \? margem : '8%'\) \+ ' 0px', threshold: 0/.test(siteJs));
}

// ─── 10. O que a segunda rodada da avaliação de verdade apontou (peças 3) ────
console.log('\n10. A segunda rodada da avaliação de verdade');
{
  const CM = require('../src/site/criativo/comum');
  const TX = require('../src/site/odontologia-textos');
  const PR = require('../src/site/criativo/prompt');
  const COMP = require('../src/site/criativo/composicao');
  // As funções puras
  const tons = (pecas, pedidos) => CM.tonsDaPagina(pedidos.map((tom, i) => ({ secao: `s${i}` })), { pecas, secoes: { ritmo: 'continuo' } }, new Map(pedidos.map((tom, i) => [`s${i}`, { tom }])), 'base').map(x => x.tom).join(',');
  check('os fundos: com as peças 3, duas seções seguidas nunca no mesmo fundo claro (também no ritmo contínuo); sem a marca, como antes',
    tons(3, ['base', 'base', '', '']) === 'alt,base,alt,base' && tons(2, ['base', 'base', '', '']) === 'base,base,base,base', `${tons(3, ['base', 'base', '', ''])} / ${tons(2, ['base', 'base', '', ''])}`);
  check('a numeração conta também os números soltos (a clínica e o agendamento)',
    CM.renumerar('<span class="c-num" aria-hidden="true">01</span><span class="c-num c-num-solto" aria-hidden="true">05</span><span class="c-num" aria-hidden="true">09</span>') ===
    '<span class="c-num" aria-hidden="true">01</span><span class="c-num c-num-solto" aria-hidden="true">02</span><span class="c-num" aria-hidden="true">03</span>');
  const longo = 'x'.repeat(CM.PARAGRAFO_LONGO);
  check('o parágrafo longo em letra grande ganha a classe; o curto e o de texto, não',
    CM.marcarParagrafosLongos(`<p class="c-sobre-p c-sobre-grande rv">${longo}</p>`) === `<p class="c-sobre-p c-sobre-grande c-sobre-longo rv">${longo}</p>` &&
    CM.marcarParagrafosLongos('<p class="c-sobre-p c-sobre-grande rv">curto</p>') === '<p class="c-sobre-p c-sobre-grande rv">curto</p>' &&
    CM.marcarParagrafosLongos(`<p class="c-sobre-p rv">${longo}</p>`) === `<p class="c-sobre-p rv">${longo}</p>`);
  check('as frases revistas: troca todas as vezes, na ordem (a longa antes da curta que está dentro dela)',
    CM.revisarTextos('A b. A b. C', [['A b. C', 'X'], ['A b.', 'Y']]) === 'Y X' && CM.revisarTextos('nada', []) === 'nada');
  // Cada frase revista existe no código de hoje (a troca acha a frase), e as novas passam pelas regras do nicho (test/odontologia.js)
  const fontes = [fs.readFileSync(path.join(__dirname, '../src/site/criativo/odontologia.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../src/site/odontologia-tratamentos.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../src/site/projeto.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../src/agenda/exemplo.js'), 'utf8'),
    (t => t.slice(0, t.indexOf('// ─── Peças 3: as frases fixas revistas')))(fs.readFileSync(path.join(__dirname, '../src/site/odontologia-textos.js'), 'utf8'))].join('\n');
  const semOrigem = TX.REVISTAS.filter(([de]) => !fontes.includes(de));
  check('cada frase revista existe no código (a página a encontra) e nenhuma nova fala "o dentista" como quem atende',
    !semOrigem.length && TX.REVISTAS.every(([, para]) => !/\b[oa] dentista (indica|explica|examina|pede|mostra|avalia|confere|confirma)/.test(para)), semOrigem.map(x => x[0]).join(' | '));
  // A página da odontologia com as peças 3, com a faixa de agendamento no plano
  const comFaixa = (id, fotos2) => {
    const bruto = copia(c0.bruto);
    bruto.plano = [...bruto.plano.slice(0, 2), { secao: 'faixa_agenda', desenho: 'convite', tom: '' }, ...bruto.plano.slice(2)].map(s => (s.secao === 'clinica' ? { ...s, desenho: 'manifesto', tom: 'base' } : s));
    const { lead } = leadDe({ ...c0, id, base: 'moderna-google', nome: `Clínica ${id}`, bruto });
    lead.previa.versao = 2;
    const dados = (lead.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = motor.contexto(lead, { fotos: dados, fotos2, coresMarca: [] });
    const p0 = { ...lead.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    lead.previa.projeto = motor.criar(lead, p0, { bruto, ctx, origem: 'ia' }).projeto;
    return lead;
  };
  const novo = comFaixa('r2-a', true);
  const velho = comFaixa('r2-b', false);
  const h = pagina.pagina(novo, { base: '' });
  const hv = pagina.pagina(velho, { base: '' });
  const secoes = [...h.matchAll(/<section class="c-sec [^"]*?\bt-([a-z]+)\b[^"]*" id="([^"]+)"/g)].map(m => ({ tom: m[1], id: m[2] }));
  const iguais = secoes.filter((s, i) => i && ['base', 'alt'].includes(s.tom) && s.tom === secoes[i - 1].tom);
  check('a página: nenhuma seção seguida no mesmo fundo claro', secoes.length >= 6 && !iguais.length, secoes.map(s => `${s.id}:${s.tom}`).join(' '));
  const nums = [...h.matchAll(/<span class="c-num(?: c-num-solto)?" aria-hidden="true">(\d+)<\/span>/g)].map(m => Number(m[1]));
  const trecho = (id) => { const i = h.indexOf(`id="${id}"`); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  check('a página: a clínica e o agendamento também numerados, e a numeração em sequência',
    /c-num c-num-solto/.test(trecho('sobre')) && /c-num c-num-solto/.test(trecho('agendar')) && nums.every((n, i) => n === i + 1), nums.join(','));
  check('a faixa de agendamento com outro rótulo e outra frase que os do agendamento; o site de antes, como era',
    trecho('agenda-faixa').includes(TX.FAIXA_REVISTA.rotulo) && trecho('agenda-faixa').includes(TX.FAIXA_REVISTA.texto) && !trecho('agenda-faixa').includes(TX.FAIXA.rotulo) &&
    hv.includes(TX.FAIXA.rotulo) && !hv.includes(TX.FAIXA_REVISTA.rotulo));
  const restam = TX.REVISTAS.filter(([de]) => h.includes(de));
  check('a página com as peças 3 sem as frases de antes ("Escolha o atendimento, o dia e um horário livre", "o dentista indica"...)',
    !restam.length && !/Escolha o atendimento, o dia e um horário livre/.test(h), restam.map(x => x[0].slice(0, 50)).join(' | '));
  check('o site sem a marca: as frases de sempre', /Escolha o atendimento, o dia e um horário livre/.test(hv) && !/c-num-solto/.test(hv));
  check('o pedido à IA: quem atende sem gênero, a frase relida, o convite com palavras próprias e o parágrafo curto (nas duas versões)',
    [PR.SISTEMA_V3, PR.SISTEMA_V3_FOTOS2].every(t => /Quem atende: a ficha não diz quem atende/.test(t) && /Releia cada frase/.test(t) && /não repita "escolha o atendimento, o dia e o horário"/.test(t) && /até 3 frases e 320 letras/.test(t)));
  const dn = D.criativoDe(novo.previa.projeto);
  const cssN = cssDe(dn);
  check('o CSS das peças 3: o número solto, os respiros, a equipe de 2, o parágrafo longo, o arranjo "meio" com o texto antes da foto e a foto do tablet mais baixa',
    ['.c-num-solto', '.c-h2 + .c-sobre-p { margin-top: 18px; }', '.c-eq-retratos.n2', '.c-sobre-grande.c-sobre-longo', 'html.v3.dc-meio .c-dobra .c-dobra-sub { order: 3; }', 'max-height: 30svh'].every(x => T.PECAS3.includes(x)));
  check('o CSS das peças 3 entra depois do das fotos reais e da composição (e antes do CSS da IA)',
    !COMP.tem(dn) || (cssN.indexOf(T.PECAS3) > cssN.indexOf(COMP.CSS) && cssN.indexOf(COMP.CSS) >= 0), `${cssN.indexOf(T.PECAS3)} ${cssN.indexOf(COMP.CSS)}`);
}

// ─── 11. A segunda clínica da segunda rodada (peças 3) ────────────────────────
console.log('\n11. A segunda clínica da segunda rodada');
{
  const CM = require('../src/site/criativo/comum');
  const COMP = require('../src/site/criativo/composicao');
  const ar = (n) => CM.artigoDoNome(n).de;
  check('o artigo pelo nome: do Consultório, da Clínica, da Odonto, do Studio, da Dra., do Dr.; sem saber, de',
    ar('Consultório Aroeira') === 'do' && ar('Clínica Ipê') === 'da' && ar('Odonto Jacarandá') === 'da' && ar('Studio Navalha') === 'do' &&
    ar('Dra. Ana Lima') === 'da' && ar('Dr. Paulo Reis') === 'do' && ar('Sorriso Leve') === 'de' && ar('') === 'de');
  const pag = '<h2>Assim o pedido chega no WhatsApp da Consultório Aroeira</h2><button data-demo="whatsapp" data-msg="Olá! Vim pelo site da Consultório Aroeira."></button><a href="https://wa.me/1?text=Vim%20pelo%20site%20da%20Consult%C3%B3rio%20Aroeira.">x</a><button data-demo="ligar" data-tel="1"></button>';
  const rev = CM.nomeRevisto(pag, 'Consultório Aroeira', { quem: 'o paciente' });
  check('o nome revisto: "do" no texto e no link do WhatsApp, e o título da janela com o artigo e com quem fala',
    !/da Consult/.test(rev) && /chega no WhatsApp do Consultório Aroeira/.test(rev) && /site%20do%20Consult/.test(rev) &&
    /data-demo-tit="Assim o paciente fala com o Consultório Aroeira pelo WhatsApp"/.test(rev) && /data-demo-tit="No site oficial, este botão liga para o Consultório Aroeira"/.test(rev), rev);
  check('com um nome que já pede "da", só o título da janela; sem artigo conhecido, sem artigo',
    CM.nomeRevisto('site da Clínica Ipê', 'Clínica Ipê') === 'site da Clínica Ipê' && /fala com Sorriso Leve pelo/.test(CM.nomeRevisto('<b data-demo="whatsapp" x>', 'Sorriso Leve')));
  check('o script comum usa o título que a página manda (e, sem ele, o de sempre)',
    /b\.getAttribute\('data-demo-tit'\) \|\| \('Assim o cliente fala com a '/.test(fs.readFileSync(path.join(__dirname, '../src/site/site.js'), 'utf8')));
  const L = (...a) => a.map(secao => ({ secao }));
  const f = (l) => l.map(x => x.secao).join(',');
  check('"Para cada momento" e as dúvidas nunca seguidas: a de baixo desce (antes do final) ou a de cima sobe',
    f(CM.separarVizinhas(L('a', 'momentos', 'duvidas', 'localizacao', 'final'), 'momentos', 'duvidas')) === 'a,momentos,localizacao,duvidas,final' &&
    f(CM.separarVizinhas(L('a', 'b', 'momentos', 'duvidas', 'final'), 'momentos', 'duvidas')) === 'a,momentos,b,duvidas,final' &&
    f(CM.separarVizinhas(L('duvidas', 'x', 'momentos', 'final'), 'momentos', 'duvidas')) === 'duvidas,x,momentos,final');
  // Odontologia com as peças 3: os momentos e as dúvidas seguidos no plano, e a localização dividida
  const montarCom = (id, fotos2, plano) => {
    const bruto = copia(c0.bruto);
    bruto.plano = plano;
    const { lead } = leadDe({ ...c0, id, base: 'moderna-google', nome: `Consultório ${id}`, bruto });
    lead.previa.versao = 2;
    const dados = (lead.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = motor.contexto(lead, { fotos: dados, fotos2, coresMarca: [] });
    const p0 = { ...lead.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    lead.previa.projeto = motor.criar(lead, p0, { bruto, ctx, origem: 'ia' }).projeto;
    return lead;
  };
  const plano = [['tratamentos', 'tabela'], ['clinica', 'lado'], ['agende', 'dividido'], ['momentos', 'cartoes'], ['duvidas', 'colunas'], ['localizacao', 'dividido'], ['final', 'faixa_cor'], ['rodape', 'colunas']].map(([secao, desenho]) => ({ secao, desenho, tom: '' }));
  // A estrutura montada com os momentos logo antes das dúvidas (como na clínica da avaliação)
  const colados = (l) => {
    const sec = l.previa.projeto.arte.secoes;
    const d = sec.splice(sec.findIndex(x => x.tipo === 'duvidas'), 1)[0];
    sec.splice(sec.findIndex(x => x.tipo === 'momentos') + 1, 0, d);
    return l;
  };
  const ln = colados(montarCom('r22-a', true, plano));
  const lv = colados(montarCom('r22-b', false, plano));
  const hn = pagina.pagina(ln, { base: '' });
  const hv = pagina.pagina(lv, { base: '' });
  const ordem = (h) => [...h.matchAll(/<section class="c-sec [^"]*" id="([^"]+)"/g)].map(m => m[1]);
  const on = ordem(hn);
  check('a página com as peças 3: "Para cada momento" e as dúvidas separadas; sem a marca, como no plano',
    Math.abs(on.indexOf('experiencia') - on.indexOf('duvidas')) > 1 && Math.abs(ordem(hv).indexOf('experiencia') - ordem(hv).indexOf('duvidas')) === 1, `${on.join(',')} / ${ordem(hv).join(',')}`);
  const loc = (h) => { const i = h.indexOf('id="contato"'); return h.slice(i, h.indexOf('</section>', i)); };
  check('a localização dividida sem a foto da fachada: os horários embaixo do cartão do endereço (só com a marca)',
    /<div class="c-local-col"><div class="mapa c-mapa[^"]*c-mapa-sem"[\s\S]*<table class="horarios/.test(loc(hn)) && !/c-local-col/.test(loc(hv)), loc(hn).slice(0, 300));
  check('a janela do WhatsApp com o nome revisto ("do Consultório") e "o paciente" (só com a marca)',
    /data-demo-tit="Assim o paciente fala com o Consultório r22-a pelo WhatsApp"/.test(hn) && /Vim pelo site do Consultório r22-a/.test(hn) && !/data-demo-tit/.test(hv) && /site da Consultório r22-b/.test(hv));
  // O arranjo do celular: a foto no alto só quando os outros repetiriam mais os sites recentes
  const escolhas = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(ch => COMP.escolher({ primeira_dobra: 'dividida', nicho: 'odontologia' }, { chave: ch }));
  check('sem sites recentes, o celular fica com o meio (a foto no alto empurrava o título para o meio da tela; ao lado, ficava estreita)',
    COMP.LADO_PESO > 0 && COMP.LADO_PESO < COMP.FAIXA_PESO && COMP.FAIXA_PESO < 1 && escolhas.every(e => e.celular === 'meio') && new Set(escolhas.map(e => e.lado)).size === 2, JSON.stringify(escolhas));
  const lado = COMP.escolher({ primeira_dobra: 'dividida', nicho: 'odontologia' }, { chave: 'x', recentes: [{ primeira_dobra: 'dividida', dobra_lado: 'direita', dobra_celular: 'meio', nicho: 'odontologia' }, { primeira_dobra: 'dividida', dobra_lado: 'esquerda', dobra_celular: 'meio', nicho: 'odontologia' }] });
  check('com os dois lados do meio já usados nos sites recentes, a foto no alto entra (o lado saiu da escolha: a avaliação o criticou três vezes)', lado.celular === 'faixa' && !COMP.ARRANJOS_ESCOLHA.includes('lado'), JSON.stringify(lado));
  // A terceira clínica: a seção do agendamento sem os horários (eles ficam na abertura) e a faixa sem prometer horários
  const ag = (h) => { const i = h.indexOf('id="agendar"'); return h.slice(i, h.indexOf('</section>', i)); };
  check('o agendamento com as peças 3 sem a lista de horários (só na abertura); sem a marca, com a lista',
    !/agende-horas/.test(ag(hn)) && /c-conv-passos|Escolha o atendimento e o horário/.test(ag(hn)) && /agende-horas/.test(ag(hv)));
  const TXo = require('../src/site/odontologia-textos');
  check('o título da faixa com as peças 3: o da IA, se não fala em horários; senão, um que não promete horários',
    TXo.tituloDaFaixaRevista('k', 'Próximos horários livres na clínica') !== 'Próximos horários livres na clínica' && !/hor[aá]rios? livres/i.test(TXo.tituloDaFaixaRevista('k', 'Próximos horários livres')) &&
    TXo.tituloDaFaixaRevista('k', 'Sua avaliação sem sair do Batel') === 'Sua avaliação sem sair do Batel');
  const PR2 = require('../src/site/criativo/prompt');
  check('o pedido à IA (odontologia): o rótulo sem a fórmula de sempre, os títulos sem descrever o desenho, o título da abertura que marca e a faixa sem horários (fotos reais)',
    /não segue sempre a fórmula "Odontologia no <bairro>"/.test(PR2.GUIAS_V3.odontologia) && /não descrevem o desenho delas/.test(PR2.GUIAS_V3.odontologia) &&
    /O título da abertura marca, não só informa/.test(PR2.GUIAS_V3.odontologia) && /ela não mostra horários/.test(PR2.GUIAS_V3_FOTOS2.odontologia));
  check('o CSS das peças 3: a lista em duas colunas e o índice na largura toda sem foto, e a panorâmica com o título no alto',
    ['.c-ofl:not(:has(.c-ofl-foto, .c-ofl-ico)) { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));', '.c-ofi:not(.com-visor) .c-ofi-corpo { display: contents; }',
      '.c-dobra-txt-pan > .hero-tit { grid-row: 2 / span 4; align-self: start; }'].every(x => T.PECAS3.includes(x)));
  check('o CSS das peças 3: a equipe de 2 nas placas, a localização com os horários ao lado e a abertura editorial com o quadro perto do título',
    ['.c-eq-placas.n2', '.c-local-lado-horas > .c-local-col', 'html.v3 .c-dobra--editorial { padding-top: clamp(32px, 3.5vw, 56px); }', 'grid-row: 3 / span 3; align-self: start;'].every(x => T.PECAS3.includes(x)));
}

// ─── 12. A quarta clínica da segunda rodada (peças 3) ─────────────────────────
console.log('\n12. A quarta clínica da segunda rodada');
{
  const paginas = require('../src/agenda/paginas');
  const novo = montar('r24-a', 'dividida');
  const velho = montar('r24-b', 'dividida', { fotos2: false });
  const pn = paginas.paginaPainel(novo, { agora: new Date() });
  const pv = paginas.paginaPainel(velho, { agora: new Date() });
  const topo = (h) => { const i = h.indexOf('<header class="pn-topo"'); return h.slice(i, h.indexOf('</header>', i)); };
  check('o painel com as peças 3 com o monograma do site no logo; sem a marca, o ícone de sempre',
    /logo-marca od-mono/.test(topo(pn)) && !/logo-marca od-mono/.test(topo(pv)));
  const cssN = cssDe(D.criativoDe(novo.previa.projeto));
  check('o tema com as peças 3: o monograma cheio na cor da marca no agendamento e no painel, e os profissionais nas cores da paleta; sem a marca, nada disso',
    /:is\(\.pg-agendar,\.pg-painel,\.pg-pedidos\) :is\(\.logo,\.od-agq-nome\) \.logo-marca\.od-mono\{[^}]*background:var\(--cor\)/.test(cssN) && /\.ag-av\.cor-1\{background:var\(--cor\)/.test(cssN) &&
    !/\.ag-av\.cor-1\{/.test(cssDe(D.criativoDe(velho.previa.projeto))));
  check('o CSS das peças 3: as aberturas das seções num ritmo só (o número pequeno com o fio em todas, sem os dois ritmos), a galeria larga na largura das outras e a galeria em faixa com a foto seguinte pela metade no celular',
    ['html.v3.el-numerais:not(.st-numerado) .c-sec :is(.c-cab > .c-num, .c-num-solto) { font-size: clamp(1rem, .9rem + .4vw, 1.25rem);', 'html.v3 .c-wrap-larga { max-width: var(--c-largura); }',
      'html.v3 .c-gal-tira .c-gal-item { flex-basis: calc((100% - 12px) * .62); }'].every(x => T.PECAS3.includes(x)) && !/\.c-sec\.t-alt/.test(T.PECAS3));
  // A barbearia: o monograma do site no agendamento e no painel (a página monta, sem erro, com e sem a marca)
  const mb = require('./fixtures/criativo-casos-barbearia');
  const cb = mb.CASOS.find(x => x.id === 'classica-dividida');
  const barbearia = (id, fotos2) => {
    const r = mb.leadDe({ ...cb, id }, { agora: new Date() });
    const l = r.lead || r;
    const dados = (l.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = { ...motor.contexto(l, { fotos: dados, fotos2, coresMarca: [] }), recentes: [] };
    const p0 = { ...l.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    l.previa.projeto = motor.criar(l, p0, { bruto: JSON.parse(JSON.stringify(cb.bruto)), ctx, origem: 'ia' }).projeto;
    return l;
  };
  const bn = barbearia('r24-bb-a', true);
  const bv = barbearia('r24-bb-b', false);
  const tenta = (f) => { try { return f(); } catch (e) { return `ERRO ${e.message}`; } };
  const logoDe = (h) => { const i = h.indexOf('<header class="topo'); return i < 0 ? '' : h.slice(i, h.indexOf('</header>', i)); };
  const an = tenta(() => paginas.paginaAgendar(bn, { agora: new Date() }));
  const av = tenta(() => paginas.paginaAgendar(bv, { agora: new Date() }));
  const pbn = tenta(() => paginas.paginaPainel(bn, { agora: new Date() }));
  const mono = require('../src/site/barbearia').monograma(bn.razao_social || bn.name || '');
  check('barbearia com as peças 3: o agendamento e o painel montam com o monograma do site no logo; sem a marca, o ícone de sempre',
    D.criativoDe(bn.previa.projeto).pecas === 3 && !/^ERRO/.test(an) && !/^ERRO/.test(av) && !/^ERRO/.test(pbn) &&
    /logo-marca od-mono/.test(logoDe(an)) && /logo-marca od-mono/.test(topo(pbn)) && !/logo-marca od-mono/.test(logoDe(av)),
    [an, av, pbn].filter(x => /^ERRO/.test(x)).join(' | ') || mono);
  const avisoDe = (h) => ((h.match(/nenhum horário é reservado ([^<]*?) e nada é enviado/) || [])[1] || '');
  const studio = tenta(() => paginas.paginaAgendar({ ...bn, name: 'Studio Navalha' }, { agora: new Date() }));
  const dom = tenta(() => paginas.paginaAgendar({ ...bn, name: 'Dom Navalha' }, { agora: new Date() }));
  const antigo = tenta(() => paginas.paginaAgendar({ ...bv, name: 'Studio Navalha' }, { agora: new Date() }));
  check('barbearia com as peças 3: o aviso do agendamento com o artigo do nome ("no Studio", "em Dom"); sem a marca, como sempre',
    avisoDe(studio) === 'no Studio Navalha' && avisoDe(dom) === 'em Dom Navalha' && /^na /.test(avisoDe(an)) && avisoDe(antigo) === 'na Studio Navalha',
    [avisoDe(studio), avisoDe(dom), avisoDe(an), avisoDe(antigo)].join(' | '));
  // A pizzaria: a mensagem de exemplo do painel de pedidos ("Aqui é da <nome>") com a preposição do nome
  const mp = require('./fixtures/criativo-casos-pizzaria');
  const cp = mp.CASOS.find(x => x.id === 'artesanal-dividida');
  const rp = mp.leadDe({ ...cp, id: 'r24-pz' }, { agora: new Date() });
  const lp = rp.lead || rp;
  const PP = require('../src/pedidos/paginas');
  const corpoDe = (nome) => { const h = tenta(() => PP.paginaPainel({ ...lp, name: nome }, { agora: new Date() })); return (h.match(/<body [^>]*>/) || [h.slice(0, 80)])[0]; };
  const painelJs = require('fs').readFileSync(require('path').join(__dirname, '../src/pedidos/painel.js'), 'utf8');
  // As páginas dos pedidos da pizzaria com as peças 3: o monograma do site no topo, no rodapé e no painel
  const pizzaria = (id, fotos2) => {
    const r = mp.leadDe({ ...cp, id }, { agora: new Date() });
    const l = r.lead || r;
    const dados = (l.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = { ...motor.contexto(l, { fotos: dados, fotos2, coresMarca: [] }), recentes: [] };
    const p0 = { ...l.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    l.previa.projeto = motor.criar(l, p0, { bruto: JSON.parse(JSON.stringify(cp.bruto)), ctx, origem: 'ia' }).projeto;
    return l;
  };
  const pzn = pizzaria('r24-pz-a', true);
  const pzv = pizzaria('r24-pz-b', false);
  const monoPz = require('../src/site/criativo/pizzaria').monograma(require('../src/ia-regras').nomeCurto(pzn.name));
  const paginasPz = (l) => ['paginaCardapio', 'paginaFinalizar', 'paginaAcompanhar', 'paginaPainel'].map(f => tenta(() => PP[f](l, { agora: new Date() })));
  const hn = paginasPz(pzn);
  const hv = paginasPz(pzv);
  const marcaNoTopo = (h) => { const i = h.search(/<header class="(?:topo|pn-topo)/); return i >= 0 && /logo-marca od-mono/.test(h.slice(i, h.indexOf('</header>', i))); };
  check('pizzaria com as peças 3: o cardápio, o finalizar, o acompanhar e o painel com o monograma do site (o mesmo do site); sem a marca, o ícone de sempre',
    D.criativoDe(pzn.previa.projeto).pecas === 3 && [...hn, ...hv].every(h => !/^ERRO/.test(h)) && hn.every(marcaNoTopo) && hv.every(h => !marcaNoTopo(h)) &&
    hn[0].includes(`>${monoPz}</span>`) && /<footer[\s\S]*logo-marca od-mono/.test(hn[0]),
    [...hn, ...hv].filter(h => /^ERRO/.test(h)).join(' | ') || monoPz);
  // As etiquetas da abertura sem repetir o que ela já diz (a avaliação: "sobretítulo com bairro" e "etiquetas de local")
  const CMe = require('../src/site/criativo/comum');
  const ce = (o) => ({ l: { bairro: 'Savassi', city: 'Belo Horizonte' }, agenda: true, ...o });
  const txt = (h) => [...String(h).matchAll(/<span>([^<]*)<\/span>/g)].map(x => x[1]).join(' | ');
  check('as etiquetas da abertura: sem o lugar quando o rótulo já fala do bairro ou da cidade (sem acento), sem "Agendamento online" com o quadro dos horários, o CRO fica',
    CMe.selosDaAbertura(ce({}), { rotulo: 'Odontologia na Savassi, BH', comQuadro: true }) === '' &&
    txt(CMe.selosDaAbertura(ce({ rt: { cro: 'CRO-MG 12345' } }), { rotulo: 'Clínica em BELO HORIZONTE', comQuadro: true })) === 'CRO-MG 12345' &&
    txt(CMe.selosDaAbertura(ce({}), { rotulo: 'Cuidado de família', comQuadro: true })) === 'Savassi, Belo Horizonte' &&
    txt(CMe.selosDaAbertura(ce({ l: { bairro: 'Jardim Paulistano', city: 'São Paulo' } }), { rotulo: 'Odontologia no jardim paulistano', comQuadro: false })) === 'Agendamento online' &&
    txt(CMe.selosDaAbertura(ce({ agenda: false }), { rotulo: '', comQuadro: false })) === 'Savassi, Belo Horizonte',
    CMe.selosDaAbertura(ce({}), { rotulo: 'Cuidado de família', comQuadro: true }));
  check('o CSS das peças 3: o gesto da abertura (o fio do alto e o traço do rótulo nas linhas, o traço inclinado nas diagonais)',
    ['html.v3.el-linhas .c-dobra:not(.hero-imersiva):not(.c-dobra--tipografica) .c-dobra-txt { padding-top: 22px; border-top: 1px solid var(--t-linha); }',
      'html.v3.el-linhas .c-dobra .c-dobra-rot::before', 'html.v3.el-diagonais:not(.el-linhas) .c-dobra .c-dobra-rot::before'].every(x => T.PECAS3.includes(x)));
  check('o tema com as peças 3: o monograma cheio também nas páginas dos pedidos', /:is\(\.pg-agendar,\.pg-painel,\.pg-pedidos\) :is\(\.logo,\.od-agq-nome\) \.logo-marca\.od-mono\{/.test(cssN));
  check('pizzaria: o painel de pedidos leva a preposição do nome ("do Forno", "de Dom"); com "da" (Pizzaria), a página de sempre; o script usa ela',
    / data-de="do"/.test(corpoDe('Forno da Vila')) && / data-de="de"/.test(corpoDe('Dom Forno')) && !/data-de=/.test(corpoDe('Pizzaria Bella Massa')) &&
    /Aqui é ' \+ de \+ ' ' \+ nome/.test(painelJs) && !/'a pizzaria'/.test(painelJs), [corpoDe('Forno da Vila'), corpoDe('Pizzaria Bella Massa')].join(' | '));
}

// ─── 13. O tom da abertura com foto (peças 3) ────────────────────────────────
console.log('\n13. O tom da abertura com foto');
{
  const d0 = { primeira_dobra: 'dividida', paleta: { modo: 'claro' }, direcao: 'contemporanea', nicho: 'odontologia' };
  const rec = [];
  const seq = [];
  for (let i = 0; i < 6; i++) { const t = C.escolherTom(d0, { recentes: rec, chave: `t${i}` }); seq.push(t); rec.unshift({ ...d0, dobra_tom: t }); }
  check('o tom: os três em sequência, nunca o do site anterior; sem sites recentes, um tom de cor (o claro pesa um pouco mais)',
    seq.every((t, i) => C.TONS_DOBRA.includes(t) && (i === 0 || t !== seq[i - 1])) && new Set(seq.slice(0, 3)).size === 3 && seq[0] !== 'base', seq.join(' '));
  check('o tom: a direção sóbria sem a cor chapada, a paleta escura sem o escuro, e nada nas composições de ponta a ponta e na tipográfica',
    C.DIRECOES_SOBRIAS.every(dir => ['base', 'escuro'].includes(C.escolherTom({ ...d0, direcao: dir }, { chave: dir }))) &&
    ['a', 'b', 'c', 'd'].every(k => ['base', 'cor'].includes(C.escolherTom({ ...d0, paleta: { modo: 'escuro' } }, { chave: k }))) &&
    ['ponta', 'revista', 'cartao', 'tipografica'].every(dobra => C.escolherTom({ ...d0, primeira_dobra: dobra }, {}) === ''));
  check('o tom na correção: nunca o do site parecido', ['a', 'b', 'c', 'd', 'e'].every(k => C.escolherTom(d0, { chave: k, evitar: { ...d0, dobra_tom: 'cor' } }) !== 'cor'));
  const ln = montar('tom-a', 'dividida');
  const lv = montar('tom-b', 'dividida', { fotos2: false });
  const dn = D.criativoDe(ln.previa.projeto);
  check('o DNA com as fotos reais ganha o tom (um dos três); sem as fotos reais, o DNA de sempre', C.TONS_DOBRA.includes(dn.dobra_tom) && !('dobra_tom' in D.criativoDe(lv.previa.projeto)), dn.dobra_tom);
  const comTom = (l, tom) => { const x = copia(l); x.previa.projeto.criativo.dobra_tom = tom; return x; };
  const tomDaPagina = (h) => (h.match(/<section class="hero[^"]*c-dobra c-dobra--[a-z]+ t-([a-z]+)/) || [])[1] || '';
  const primeiraSecao = (h) => (h.match(/<section[^>]*class="c-sec de-([a-z]+) [^"]*\bt-([a-z]+)/) || []).slice(1).join('>');
  const hs = ['base', 'cor', 'escuro'].map(t => pagina.pagina(comTom(ln, t), { base: '' }));
  check('a página: a abertura no tom do DNA, e a primeira seção vem dele sem repetir um fundo pesado',
    hs.map(tomDaPagina).join(',') === 'base,cor,escuro' && hs.every((h, i) => primeiraSecao(h).startsWith(`${['base', 'cor', 'escuro'][i]}>`)) &&
    hs.slice(1).every(h => !/>(cor|escuro)$/.test(primeiraSecao(h))), hs.map(h => `${tomDaPagina(h)}|${primeiraSecao(h)}`).join(' '));
  const hv = pagina.pagina(comTom(lv, 'cor'), { base: '' });
  check('os sites de antes (sem as peças 3): a abertura no claro de sempre, mesmo com o campo', tomDaPagina(hv) === 'base', tomDaPagina(hv));
  check('o CSS das peças 3: no tom de cor e no escuro, o rótulo, o título, o destaque, o texto, as etiquetas e o quadro dos horários nas cores do tom (acima do estilo da IA)',
    ['html.v3 .c-dobra:is(.t-cor, .t-escuro) .c-dobra-rot { color: var(--t-destaque) !important; }', 'html.v3 .c-dobra:is(.t-cor, .t-escuro) .c-dobra-tit em { color: var(--t-destaque) !important; }',
      'html.v3 .c-dobra:is(.t-cor, .t-escuro) :is(.od-selos li, .od-selos .ico)', ':is(.od-mini-tit, .od-mini-horas a:not(:hover))', 'html.v3 .c-dobra:is(.t-cor, .t-escuro) .od-mini-todos { color: var(--t-destaque) !important; }',
      'html.v3 .c-dobra.t-cor .c-mini { --t-fundo: var(--c-fundo);'].every(x => T.PECAS3.includes(x)));
  // A correção de um site parecido: o tom também troca, diferente do dele
  const ctxM = { chave: ln.previa.slug, fatos: A.fatos(ln), titulo: ln.previa.projeto.textos.abertura.titulo };
  const dm = { ...copia(dn), dobra_lado: 'direita', dobra_celular: 'faixa', dobra_tom: 'cor' };
  const rm = D.mutar(dm, ['composicao'], { parecido: { ...copia(dm), direcao: 'classica' }, recentes: [], adaptador: A, ctx: ctxM });
  check('a correção do site parecido: o tom troca junto com a composição (diferente do dele), e a troca fica registrada',
    C.TONS_DOBRA.includes(rm.dna.dobra_tom) && rm.dna.dobra_tom !== 'cor' && rm.trocas.some(t => /texto na cor da marca → /.test(t)), `${rm.dna.dobra_tom} | ${rm.trocas.join(' | ')}`);
  // As etiquetas: o título também conta, palavra inteira
  const CMt = require('../src/site/criativo/comum');
  const sel = (o) => CMt.selosDaAbertura({ l: { bairro: 'Sé', city: 'São Paulo' }, agenda: true }, o).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  check('as etiquetas: o lugar sai quando o título fala do bairro; "Sessão" não é "Sé"', sel({ titulo: 'Cuidado *na Sé*', comQuadro: true }) === '' && sel({ rotulo: 'Sessão de avaliação', comQuadro: true }) === 'Sé, São Paulo');
  check('o CSS das peças 3: a moldura no computador com menos respiro no alto e, no celular, o fio da numeração mais curto',
    T.PECAS3.includes('html.v3 .c-dobra--moldura { padding-top: clamp(32px, 3.5vw, 56px); }') &&
    /@media \(max-width: 599px\) \{\s*html\.v3\.el-numerais:not\(\.st-numerado\) \.c-sec :is\(\.c-cab > \.c-num, \.c-num-solto\) \{ margin-bottom: 14px; \}/.test(T.PECAS3));
  const PRt = require('../src/site/criativo/prompt');
  const SIS = `${PRt.SISTEMA_V3}\n${PRt.SISTEMA_V3_FOTOS2}`;
  check('o pedido à IA: o bairro nunca duas vezes na mesma seção e cada título de seção único', /O bairro também: no máximo 2 vezes no site e nunca duas vezes na mesma seção/.test(SIS) && /Cada título é único/.test(SIS), SIS.slice(0, 80));
  check('o pedido à IA (fotos reais): os títulos e os textos sem falar do Google ("O consultório no Google Maps")', /não falam do Google nem do Google Maps/.test(PRt.SISTEMA_V3_FOTOS2));
  check('o pedido à IA: sem processo ou ordem de atendimento que a ficha não diz, e o mesmo diferencial no máximo uma vez', /Sem processo inventado/.test(SIS) && /Um diferencial, uma vez/.test(SIS) && /não se repete em frases vizinhas/.test(SIS));
  // A faixa de convite longe do fim e os cabeçalhos num alinhamento só (a segunda clínica da terceira rodada)
  const ordem = (a) => CMt.faixaLongeDoFinal(a.map(x => ({ secao: x }))).map(x => x.secao).join(' ');
  check('a faixa de convite: sem a seção do convite, perto do final vai para o meio; com o convite na segunda metade, a faixa vai para o começo (na outra metade, longe dele); bem colocada, fica; sem lugar certo, com o convite na página, sai',
    ordem(['tratamentos', 'clinica', 'equipe', 'momentos', 'duvidas', 'faixa_agenda', 'local', 'final']) === 'tratamentos clinica equipe faixa_agenda momentos duvidas local final' &&
    ordem(['tratamentos', 'faixa_agenda', 'clinica', 'equipe', 'agende', 'duvidas', 'local', 'final']) === 'tratamentos faixa_agenda clinica equipe agende duvidas local final' &&
    ordem(['tratamentos', 'clinica', 'equipe', 'agende', 'momentos', 'duvidas', 'faixa_agenda', 'final']) === 'tratamentos faixa_agenda clinica equipe agende momentos duvidas final' &&
    ordem(['tratamentos', 'clinica', 'agende', 'faixa_agenda', 'local', 'final']) === 'tratamentos faixa_agenda clinica agende local final' &&
    ordem(['tratamentos', 'clinica', 'galeria', 'faixa_agenda', 'equipe', 'momentos', 'agende', 'duvidas', 'local', 'final']) === 'tratamentos clinica galeria faixa_agenda equipe momentos agende duvidas local final' &&
    ordem(['cardapio', 'como', 'pedido', 'sobre', 'galeria', 'faixa_pedido', 'local', 'final']) === 'cardapio como pedido sobre galeria local final');
  check('o CSS das peças 3: a editorial no computador com o quadro dos horários no alto da segunda coluna, ao lado do título (sem o vazio acima dele)',
    T.PECAS3.includes('html.v3 .c-dobra-txt-ed:has(> .c-mini) > .hero-tit { grid-column: 1; grid-row: 2; max-width: none; }') &&
    T.PECAS3.includes('html.v3 .c-dobra .c-dobra-txt-ed:has(> .c-mini) > .c-mini { grid-row: 2 / span 3; margin-top: 10px; }'));
  check('o texto da página na forma composta: o acento separado da letra (da IA ou da ficha) vira a letra acentuada, também no título com destaque',
    pagina.esc('conve\u0302nio') === 'convênio' && pagina.esc('conve\u0302nio').length === 8 && pagina.comDestaque('Cuidado *na Se\u0301*') === 'Cuidado <em>na Sé</em>');
  check('os cabeçalhos: o centralizado da linha do tempo e das dúvidas em colunas vira o de todas (peças 3)',
    CMt.cabecalhosAlinhados('<div class="c-cab c-cab-centro rv">x</div><div class="c-cab rv">y</div>') === '<div class="c-cab rv">x</div><div class="c-cab rv">y</div>' &&
    !/c-cab-centro/.test(CMt.secoesRevistas('<section class="c-sec"><div class="c-cab c-cab-centro rv"><span class="c-num">01</span></div></section>')));
  // O texto da abertura também conta, e a pizzaria segue a mesma regra (as etiquetas dela são outras)
  check('as etiquetas: o texto da abertura também conta ("na Vila Mariana")',
    CMt.aberturaFalaDoLugar({ l: { bairro: 'Vila Mariana', city: 'São Paulo' } }, { rotulo: 'Forno a lenha', titulo: 'Massa *fininha*', subtitulo: 'Delivery ou salão na Vila Mariana.' }) &&
    !CMt.aberturaFalaDoLugar({ l: { bairro: 'Vila Mariana', city: 'São Paulo' } }, { rotulo: 'Forno a lenha', titulo: 'Massa fininha', subtitulo: 'Delivery ou salão.' }));
  const mpz = require('./fixtures/criativo-casos-pizzaria');
  const cpz = mpz.CASOS.find(x => x.id === 'artesanal-dividida');
  const pizzaria = (id, fotos2) => {
    const r = mpz.leadDe({ ...cpz, id }, { agora: new Date() });
    const l = r.lead || r;
    const dados = (l.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = { ...motor.contexto(l, { fotos: dados, fotos2, coresMarca: [] }), recentes: [] };
    const p0 = { ...l.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    l.previa.projeto = motor.criar(l, p0, { bruto: JSON.parse(JSON.stringify(cpz.bruto)), ctx, origem: 'ia' }).projeto;
    return l;
  };
  const pzt = pizzaria('r24-pz-c', true);
  pzt.previa.projeto.textos.abertura.rotulo = `Forno a lenha · ${pzt.bairro}`;
  const pzv2 = pizzaria('r24-pz-d', false);
  pzv2.previa.projeto.textos.abertura.rotulo = `Forno a lenha · ${pzv2.bairro}`;
  const selosPz = (h) => { const i = h.indexOf('class="hero'); const j = h.indexOf('</section>', i); const m = h.slice(i, j).match(/<ul class="od-selos">([\s\S]*?)<\/ul>/); return m ? m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ''; };
  const spn = selosPz(pagina.pagina(pzt, { base: '' }));
  const spv = selosPz(pagina.pagina(pzv2, { base: '' }));
  check('a pizzaria com as peças 3: sem a etiqueta do lugar quando a abertura já fala do bairro (o atendimento fica); a de antes, como sempre',
    !spn.includes(pzt.bairro) && /Delivery|Retirada|salão/i.test(spn) && spv.includes(pzv2.bairro), `${spn} | ${spv}`);
}

// ─── 14. A terceira clínica da terceira rodada (peças 3) ─────────────────────
console.log('\n14. A terceira clínica da terceira rodada');
{
  const CM14 = require('../src/site/criativo/comum');
  const QA = require('../src/site/qa');
  const fonteQa = require('fs').readFileSync(require('path').join(__dirname, '../src/site/qa.js'), 'utf8');
  check('a conferência abre o navegador em português também pelo ambiente (no Linux, o formato das datas vem do LANG: só o --lang deixava 12/10/2026)',
    QA.AMBIENTE_PT.LANG === 'pt_BR.UTF-8' && /env: \{ \.\.\.process\.env, \.\.\.AMBIENTE_PT \}/.test(fonteQa) && /'--lang=pt-BR'/.test(fonteQa));
  const ordem = (a) => CM14.afastar(a.map(x => ({ secao: x })), 'momentos', ['duvidas', 'tratamentos']).map(x => x.secao).join(' ');
  check('momentos longe das dúvidas e dos tratamentos (o lugar livre mais perto, antes do final); na página curta, fica',
    ordem(['tratamentos', 'momentos', 'duvidas', 'equipe', 'local', 'final']) === 'tratamentos duvidas equipe momentos local final' &&
    ordem(['clinica', 'tratamentos', 'momentos', 'galeria', 'duvidas', 'final']) === 'momentos clinica tratamentos galeria duvidas final' &&
    ordem(['momentos', 'duvidas', 'tratamentos', 'final']) === 'momentos duvidas tratamentos final' &&
    ordem(['tratamentos', 'clinica', 'momentos', 'equipe', 'final']) === 'tratamentos clinica momentos equipe final');
  // A página: o cartão da criança só com a ficha confirmando; os cartões dos momentos sem número (peças 3)
  const l14 = montar('r33-a', 'dividida');
  const cards = (h) => { const i = h.indexOf('id="experiencia"'); if (i < 0) return null; const j = h.indexOf('</section>', i); return h.slice(i, j); };
  const comCrianca = (l, sim) => { const x = copia(l); x.services = sim ? [{ label: 'Bom para crianças', value: true }] : []; return x; };
  const h14a = pagina.pagina(comCrianca(l14, false), { base: '' });
  const h14b = pagina.pagina(comCrianca(l14, true), { base: '' });
  const exp = cards(h14a);
  check('peças 3: "Primeira consulta da criança" só quando a ficha confirma o atendimento infantil ("Bom para crianças"), e os cartões dos momentos sem número',
    exp !== null && !/Primeira consulta da criança/.test(exp) && /Primeira consulta da criança/.test(cards(h14b) || '') && !/c-proc-num|c-marca-n/.test(exp), (exp || '').slice(0, 300));
  check('o CSS das peças 3: o arco no tablet em duas colunas e sem o círculo decorativo até 959 px; o menu do celular com respiro abaixo do cabeçalho na demonstração',
    T.PECAS3.includes('html.v3 .c-dobra-arco { grid-template-columns: minmax(0, 1fr) minmax(0, .82fr); column-gap: 32px; align-items: center; }') &&
    T.PECAS3.includes('html.v3 .c-deco-arco { display: none; }') && T.PECAS3.includes('html.v3.demo .c-nav { padding-top: calc(var(--topo-h) + 34px + 32px); }'));
}

// ─── 15. A primeira empresa da quarta rodada: o que faltava para 10 (peças 3) ──
console.log('\n15. O que faltava para 10 na primeira empresa da quarta rodada');
{
  const fonteQa15 = require('fs').readFileSync(require('path').join(__dirname, '../src/site/qa.js'), 'utf8');
  check('a conferência agenda o mesmo atendimento dos próximos horários da abertura (o de 30 minutos), como quem clica no quadro',
    /getElementById\('agenda-dados'\)/.test(fonteQa15) && /ativos\.find\(s => s\.duracao === 30\)/.test(fonteQa15) && /x\.getAttribute\('data-id'\) === doQuadro/.test(fonteQa15));
  check('o CSS das peças 3: os botões secundários na cor da marca (não o cinza frio), o rótulo da abertura numa linha no celular estreito, o quadro dos horários deitado no tablet e os itens de verdade em destaque diante dos de exemplo',
    ['html.v3.bp-solido .btn-linha { border-color: transparent; background-color: color-mix(in srgb, var(--t-btn, var(--c-marca)) 12%, transparent); }',
      'html.v3:not(.det-manual) .c-dobra .c-dobra-rot { font-size: .72rem; letter-spacing: .07em; }',
      'html.v3 .c-dobra:not(.c-dobra--arco, .c-dobra--colagem) .c-dobra-txt > .c-mini:not(.od-mini-servicos) { display: grid; grid-template-columns: auto minmax(0, 1fr);',
      'html.v3 .c-oferta:has(.etq-ex) .c-item-tit:not(:has(.etq-ex)) { color: var(--t-destaque); }'].every(x => T.PECAS3.includes(x)));
  // Os tratamentos de verdade antes dos de exemplo (peças 3); nos sites de antes, a ordem de sempre
  // (no desenho em lista: as abas agrupam os tratamentos por área)
  const emLista = (l) => {
    const p = l.previa.projeto;
    p.criativo.plano = p.criativo.plano.map(sec => (sec.secao === 'tratamentos' ? { ...sec, desenho: 'lista' } : sec));
    if (p.arte && A.LEGADO.tratamentos) p.arte.secoes = p.arte.secoes.map(sec => (sec.tipo === 'tratamentos' ? { ...sec, modulo: A.LEGADO.tratamentos.lista } : sec));
    return l;
  };
  const l15 = emLista(montar('r41-a', 'dividida'));
  const lv15 = emLista(montar('r41-b', 'dividida', { fotos2: false }));
  const nomesDoCatalogo = (h) => { const i = h.indexOf('id="catalogo"'); const j = h.indexOf('</section>', i); return [...h.slice(i, j).matchAll(/<h[34] class="c-item-tit">([^<]*)(<span class="etq etq-ex">)?/g)].map(m => (m[2] ? 'x' : 'r')).join(''); };
  const ordemNova = nomesDoCatalogo(pagina.pagina(l15, { base: '' }));
  const ordemVelha = nomesDoCatalogo(pagina.pagina(lv15, { base: '' }));
  check('os tratamentos de verdade (da ficha) antes dos de exemplo nas peças 3; nos sites de antes, a ordem de sempre',
    /^r+x*$/.test(ordemNova) && ordemNova.includes('r') && ordemNova.includes('x') && ordemVelha.length === ordemNova.length, `${ordemNova} | ${ordemVelha}`);
  const PR15 = require('../src/site/criativo/prompt');
  check('o pedido à IA: a lista de uma seção não repete o parágrafo dela, e a mesma expressão ("dia a dia") uma vez só', /a lista \(as facilidades, os itens, os destaques\) não repete o que o parágrafo dela já disse/.test(PR15.SISTEMA_V3) && /"dia a dia"/.test(PR15.SISTEMA_V3));
}

// ─── 16. A quarta clínica da terceira rodada (peças 3) ───────────────────────
console.log('\n16. A quarta clínica da terceira rodada');
{
  const PR16 = require('../src/site/criativo/prompt');
  const montar16 = (id, plano) => {
    const bruto = copia(c0.bruto);
    bruto.plano = plano;
    const { lead } = leadDe({ ...c0, id, base: 'moderna-google', nome: `Clínica ${id}`, bruto });
    lead.previa.versao = 2;
    const dados = (lead.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = motor.contexto(lead, { fotos: dados, fotos2: true, coresMarca: [] });
    const p0 = { ...lead.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    lead.previa.projeto = motor.criar(lead, p0, { bruto, ctx, origem: 'ia' }).projeto;
    return lead;
  };
  const comDesenho = (secao, desenho) => c0.bruto.plano.map(x => (x.secao === secao ? { ...x, desenho } : x));
  const secaoDe = (h, id) => { const i = h.indexOf(`id="${id}"`); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  // Os sites de antes (com as fotos do Google, sem as peças 3) para comparar
  const antes = (l) => { const x = copia(l); x.previa.projeto.criativo.pecas = 2; return x; };

  check('o CSS das peças 3 da colagem: no celular, o texto e os botões antes e a colagem quadrada depois; no tablet, lado a lado; no computador, no alto da coluna (com o quadro na colagem, como era)',
    ['html.v3 .c-dobra-col:not(:has(> .c-colagem > .c-mini)) > .c-dobra-txt { display: contents; }',
      'html.v3 .c-dobra-col:not(:has(> .c-colagem > .c-mini)) > .c-colagem { order: 5; margin: 28px 0 0; aspect-ratio: 1 / 1; max-height: none; }',
      'html.v3 .c-dobra-col:not(:has(> .c-colagem > .c-mini)) { grid-template-columns: minmax(0, 1fr) minmax(0, .9fr); column-gap: 32px; align-items: center; }',
      'html.v3 .c-dobra-col { align-items: start; min-height: 0; }',
      'html.v3 .c-dobra:not(.c-dobra--arco, .c-dobra--colagem) .c-dobra-txt > .c-mini:not(.od-mini-servicos) { display: grid;'].every(x => T.PECAS3.includes(x)));

  // O agendamento em destaque: os passos ao lado do texto e o título do sistema sobre marcar
  const la = montar16('r34-a', comDesenho('agende', 'destaque'));
  const ag = secaoDe(pagina.pagina(la, { base: '' }), 'agendar');
  const ag0 = secaoDe(pagina.pagina(antes(la), { base: '' }), 'agendar');
  check('o agendamento em destaque sem os horários (peças 3): os passos num quadro ao lado do texto no computador, e o título do sistema fala de marcar ("Marque em três passos"); nos sites de antes, "Sua primeira consulta"',
    /c-conv-grade so-texto/.test(ag) && /Marque em três passos/.test(ag) && /Sua primeira consulta/.test(ag0) &&
    T.PECAS3.includes('html.v3 .c-conv-grade.so-texto > .c-conv-corpo > .c-conv-passos { grid-column: 2; grid-row: 1 / -1; align-self: center; margin: 0; }'), ag.slice(0, 300));

  // A localização em cartão sem a foto da fachada: os horários na coluna do mapa e o mapa numa faixa com o bairro
  const lc = montar16('r34-b', comDesenho('localizacao', 'cartao'));
  const lugar = [lc.bairro, lc.city].filter(Boolean).join(', ');
  const loc = secaoDe(pagina.pagina(lc, { base: '' }), 'contato');
  const loc0 = secaoDe(pagina.pagina(antes(lc), { base: '' }), 'contato');
  check('a localização em cartão sem a foto da fachada (peças 3): os horários embaixo do mapa, na coluna dele, e o cartão do mapa com o bairro e a cidade (o endereço inteiro está ao lado); nos sites de antes, como era',
    /c-local-cartao c-local-sem c-local-lado-horas/.test(loc) && /<div class="c-local-col">[\s\S]*c-mapa-sem[\s\S]*<table class="horarios/.test(loc) &&
    loc.includes(`<p>${lugar}</p>`) && /c-local-cartao c-local-sem">/.test(loc0) && !loc0.includes(`<p>${lugar}</p>`) && !/c-local-lado-horas/.test(loc0), loc.slice(0, 400));
  check('o CSS das peças 3 da localização: o cartão do mapa numa faixa baixa (o lugar de um lado e o botão do outro) em cartão, dividida, de ponta a ponta e compacta',
    T.PECAS3.includes('html.v3 :is(.c-local-ponta.c-local-sem, .c-local-comp.c-local-sem, .c-local-lado-horas) .c-mapa-ph { flex-direction: row; justify-content: space-between;'));

  // "Para cada momento": os links só para um lugar novo
  const links = (h) => [...secaoDe(h, 'experiencia').matchAll(/<a class="c-link" href="([^"]*)">/g)].map(m => m[1]);
  const lm = montar16('r34-c', comDesenho('momentos', 'faixa'));
  const hm = pagina.pagina(lm, { base: '' });
  const ordem = [...hm.matchAll(/<section class="c-sec [^"]*" id="([^"]+)"/g)].map(m => m[1]);
  const lnk = links(hm);
  const lnk0 = links(pagina.pagina(antes(lm), { base: '' }));
  const lmc = montar16('r34-d', comDesenho('momentos', 'cartoes'));
  const lnkC = links(pagina.pagina(lmc, { base: '' }));
  const agenda = (h) => /\/agendar|#agendar/.test(h);
  // (a quinta rodada pediu o link em todos os cartões; o botão da seção sai, para não serem cinco convites)
  const botaoM = (h) => /c-btn|btn btn-cor/.test(secaoDe(h, 'experiencia').replace(/<a class="c-link"[^>]*>/g, ''));
  check('"Para cada momento" (peças 3): cada cartão com o link dele (o agendamento, as dúvidas, os tratamentos e o agendar) e a seção sem o botão a mais; nos sites de antes, os 4 links e o botão',
    lnk.length === 4 && lnk.includes('#catalogo') && lnk.includes('#duvidas') && lnk.filter(agenda).length === 2 && !botaoM(hm) &&
    lnk0.length === 4 && botaoM(pagina.pagina(antes(lm), { base: '' })) && ordem.length > 3, JSON.stringify({ ordem, lnk, lnkC, lnk0 }));

  // Os títulos das seções do sistema: frase completa e curta; o do agendamento fala de marcar
  const tit = PR16.titulosDasSecoes([{ secao: 'momentos', titulo: 'Dente incomodando, receio ou agenda apertada: começar na Buriti' }, { secao: 'agende', titulo: 'Sua primeira consulta, do exame ao plano' }, { secao: 'equipe', titulo: 'Quem cuida do seu sorriso' }], { name: 'Clínica Buriti', segment: 'odontologia' }, 'odontologia');
  check('os títulos das seções do sistema: com dois-pontos (ou longos demais) e o do agendamento que fala do exame e do plano saem (fica o do sistema); os bons ficam',
    !tit.titulos.momentos && !tit.titulos.agende && tit.titulos.equipe === 'Quem cuida do seu sorriso' && tit.trocas.length === 2, JSON.stringify(tit));
  check('o pedido à IA: o agendamento descrito como os passos para marcar, a primeira consulta por dentro sem descrição nem promessa (a ficha não diz), e os títulos das seções do sistema sobre o que elas mostram',
    /agende \(como marcar pelo site, em 3 passos/.test(PR16.GUIAS_V3.odontologia + PR16.GUIAS_V3_FOTOS2.odontologia) &&
    /Como a primeira consulta acontece por dentro \(o exame, as opções, as etapas, as dúvidas respondidas\) a ficha não diz: não descreva nem prometa/.test(PR16.GUIAS_V3_FOTOS2.odontologia) &&
    /sem dois-pontos e sem listar os assuntos/.test(PR16.GUIAS_V3_FOTOS2.odontologia));
}

// ─── 17. A barbearia da quarta rodada (peças 3) ──────────────────────────────
console.log('\n17. A barbearia da quarta rodada');
{
  const QA17 = require('../src/site/qa');
  const AV17 = require('../src/site/avaliacao');
  const fonteQa17 = require('fs').readFileSync(require('path').join(__dirname, '../src/site/qa.js'), 'utf8');
  check('o CSS das peças 3 nas seções na cor da marca: o botão secundário só com o contorno, sem o fundo claro por baixo do texto, e os cartões sem o fundo mais claro (o contraste do texto da seção, que a paleta garante)',
    T.PECAS3.includes('html.v3 .t-cor .btn-linha, html.v3.bp-solido .t-cor .btn-linha { background-color: transparent;') && T.PECAS3.includes('html.v3 :is(.c-sec, .c-dobra).t-cor { --t-cartao: transparent; }'));
  check('a equipe em cartões deitados com 3 pessoas em três colunas no computador (com foto ou com 5, o último na largura toda)',
    T.PECAS3.includes('html.v3 .c-eq-horiz:has(> .c-membro:nth-child(3):last-child):not(:has(.c-membro-foto)) { grid-template-columns: repeat(3, minmax(0, 1fr)); }'));
  check('o painel no celular (peças 3): a faixa das abas se apaga num degradê na borda direita (a aba cortada parece continuar)',
    /\.pg-painel \.pn-abas ul\{-webkit-mask-image:linear-gradient/.test(T.agendaDaMarca({ secoes: { cantos: 'suaves' } })));
  check('a conferência: o painel do dono numa janela limpa (sem os agendamentos dos testes) e um nome comum nos testes (não "Teste da Conferência")',
    /abrir\(tela, \{ caminho: '\/painel', limpo: true \}\)/.test(fonteQa17) && /browser\.createBrowserContext\(\)/.test(fonteQa17) &&
    QA17.NOME_DO_TESTE && !/teste|confer/i.test(QA17.NOME_DO_TESTE) && !/'Teste da Conferência'/.test(fonteQa17));
  check('a abertura editorial no computador com o quadro ao lado: o título um pouco menor (também o longo) e menos espaço antes da foto (mais foto na primeira tela)',
    T.PECAS3.includes('html.v3 .c-dobra-txt-ed:has(> .c-mini) > .hero-tit:is(.h-longo, .h-extra) { font-size: calc(clamp(2.1rem, 1.2rem + 3vw, 4rem) * var(--c-tit-escala)); }') &&
    T.PECAS3.includes('html.v3 .c-dobra-txt-ed:has(> .c-mini) + .c-dobra-ed-foto { margin-top: 24px; }'));
  check('o avaliador: o acento pequeno que some na captura comprimida não é descontado (o nome e o endereço vêm da ficha; só o que falta nos textos T)',
    /- Acentos: as capturas são reduzidas e comprimidas/.test(AV17.SISTEMA) && /só desconte acento faltando quando ele falta também nos textos \(T\)/.test(AV17.SISTEMA));
}

// ─── 18. A peça ao lado do texto da abertura: os horários ou os serviços da casa (peças 3) ──
console.log('\n18. A peça ao lado do texto da abertura');
{
  // A escolha: a menos usada nos sites recentes do nicho (alterna); fora dos nichos com agendamento, nenhuma
  const seq = [];
  const rec = [];
  for (let i = 0; i < 6; i++) { const p = C.escolherPeca({ nicho: 'barbearia' }, { recentes: rec, nicho: 'barbearia', chave: `p${i}` }); seq.push(p); rec.unshift({ nicho: 'barbearia', dobra_peca: p }); }
  check('a peça da abertura: a menos usada nos sites recentes (os horários e os serviços da casa se alternam); na pizzaria, nenhuma; sem o campo, os horários de sempre',
    seq.every((p, i) => i === 0 || p !== seq[i - 1]) && seq.includes('servicos') && seq.includes('horarios') && C.escolherPeca({}, { nicho: 'pizzaria' }) === '' &&
    C.pecaDe({}) === 'horarios' && /os serviços da casa ao lado do texto/.test(C.descricao({ primeira_dobra: 'dividida', dobra_lado: 'direita', dobra_celular: 'meio', dobra_peca: 'servicos' })), seq.join(' '));
  // O DNA: os sites novos com as fotos reais ganham o campo; os de antes não
  const l18 = montar('peca-a', 'dividida');
  const d18 = D.criativoDe(l18.previa.projeto);
  const l18v = montar('peca-b', 'dividida', { fotos2: false });
  check('o DNA: os sites novos (fotos reais) ganham a peça; os de antes (sem as fotos reais) ficam sem o campo',
    C.PECAS_DOBRA.includes(d18.dobra_peca) && !('dobra_peca' in D.criativoDe(l18v.previa.projeto)), JSON.stringify(d18.dobra_peca));
  // A página da clínica: com 'servicos', os tratamentos de verdade que se agendam, cada um com o agendar dele
  const comPeca = (l, peca) => { const x = copia(l); x.previa.projeto.criativo.dobra_peca = peca; return x; };
  const dobraDe = (h) => { const i = h.indexOf('id="inicio"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  const hs = dobraDe(pagina.pagina(comPeca(l18, 'servicos'), { base: '' }));
  const hh = dobraDe(pagina.pagina(comPeca(l18, 'horarios'), { base: '' }));
  const itens18 = [...hs.matchAll(/<a class="od-ms-item" href="([^"]+)" aria-label="Agendar: ([^"]+)">/g)].map(m => ({ href: m[1], nome: m[2] }));
  check('a clínica com os serviços da casa (peças 3): "Agende direto" com 2 ou 3 tratamentos, cada um com o link do agendamento com ele escolhido, no lugar dos próximos horários; com os horários, o quadro de sempre',
    /od-mini-servicos/.test(hs) && /Agende direto/.test(hs) && itens18.length >= 2 && itens18.length <= 3 && itens18.every(x => /\/agendar\?servico=/.test(x.href)) &&
    !/od-mini-horas/.test(hs) && /od-mini-horas/.test(hh) && !/od-mini-servicos/.test(hh), JSON.stringify(itens18));
  // Sem 2 tratamentos de verdade que se agendam: os horários
  const poucos = comPeca(l18, 'servicos');
  poucos.services = [];
  poucos.previa.projeto.textos.catalogo.itens = (poucos.previa.projeto.textos.catalogo.itens || []).map(i => ({ ...i, origem: 'exemplo' }));
  const hp = dobraDe(pagina.pagina(poucos, { base: '' }));
  check('sem 2 tratamentos de verdade que se agendam (só os de exemplo), a abertura fica com os próximos horários',
    !/od-mini-servicos/.test(hp) && /od-mini-horas/.test(hp));
  // A barbearia: os serviços de verdade da ficha (nunca os de exemplo)
  const mpB = require('./fixtures/criativo-casos-barbearia');
  const cpB = mpB.CASOS.find(x => x.id === 'classica-dividida');
  const rB = mpB.leadDe({ ...cpB, id: 'peca-bb' }, { agora: new Date() });
  const lB = rB.lead || rB;
  const dadosB = (lB.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
  const ctxB = { ...motor.contexto(lB, { fotos: dadosB, fotos2: true, coresMarca: [] }), recentes: [] };
  const p0B = { ...lB.previa.projeto };
  delete p0B.criativo;
  delete p0B.arte;
  lB.previa.projeto = motor.criar(lB, p0B, { bruto: copia(cpB.bruto), ctx: ctxB, origem: 'ia' }).projeto;
  lB.previa.projeto.criativo.dobra_peca = 'servicos';
  const hB = dobraDe(pagina.pagina(lB, { base: '' }));
  const itensB = [...hB.matchAll(/aria-label="Agendar: ([^"]+)"/g)].map(m => m[1]);
  const exemplosB = (lB.previa.projeto.textos.catalogo.itens || []).filter(i => i.origem === 'exemplo').map(i => i.nome);
  check('a barbearia com os serviços da casa: os serviços de verdade da ficha, cada um com o agendar (nunca os de exemplo)',
    /od-mini-servicos/.test(hB) && itensB.length >= 2 && itensB.every(n => !exemplosB.includes(n)) && /\?servico=s\d+/.test(hB), JSON.stringify({ itensB, exemplosB }));
  check('o CSS das peças 3 da peça dos serviços: cada serviço numa linha com o agendar; o quadro deitado do tablet fica com os horários',
    T.PECAS3.includes('html.v3 .od-ms-item { display: flex;') && T.PECAS3.includes('html.v3 .c-dobra:not(.c-dobra--arco, .c-dobra--colagem) .c-dobra-txt > .c-mini:not(.od-mini-servicos) { display: grid;'));
}

// ─── 19. A pizzaria da quarta rodada (peças 3) ───────────────────────────────
console.log('\n19. A pizzaria da quarta rodada');
{
  const CM19 = require('../src/site/criativo/comum');
  const I19 = require('../src/site/odontologia').interno;
  const PR19 = require('../src/site/criativo/prompt');
  const fonteQa19 = require('fs').readFileSync(require('path').join(__dirname, '../src/site/qa.js'), 'utf8');
  const c3 = { fotos2: true, projeto: { criativo: { pecas: 3 } } };
  const c2 = { fotos2: true, projeto: { criativo: { pecas: 2 } } };
  check('peças 3: depois dos dois-pontos, a frase continua em minúscula ("Retirada no local: peça antes e retire"); o bairro e a cidade ficam como são; os sites de antes, como eram',
    CM19.fatoLinha(c3, { icone: 'sacola', texto: 'Retirada no local', detalhe: 'Peça antes e retire' }, I19.fatoLinha) === 'Retirada no local: peça antes e retire' &&
    CM19.fatoLinha(c3, { icone: 'garfo', texto: 'Salão', detalhe: 'Para comer no local' }, I19.fatoLinha) === 'Salão: para comer no local' &&
    CM19.fatoLinha(c3, { icone: 'local', texto: 'Funcionários', detalhe: 'Belo Horizonte' }, I19.fatoLinha) === 'Funcionários: Belo Horizonte' &&
    CM19.fatoLinha(c2, { icone: 'sacola', texto: 'Retirada no local', detalhe: 'Peça antes e retire' }, I19.fatoLinha) === 'Retirada no local: Peça antes e retire');
  // A página: com o pedido online, sem o "como pedir" (o passo a passo uma vez só) e a faixa sem o "aberto agora"
  const mpP = require('./fixtures/criativo-casos-pizzaria');
  const cpP = mpP.CASOS.find(x => x.id === 'moderna-colagem');
  const rP = mpP.leadDe({ ...cpP, id: 'pz-19' }, { agora: new Date() });
  const lP = rP.lead || rP;
  const dadosP = (lP.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
  const ctxP = { ...motor.contexto(lP, { fotos: dadosP, fotos2: true, coresMarca: [] }), recentes: [] };
  const p0P = { ...lP.previa.projeto };
  delete p0P.criativo;
  delete p0P.arte;
  lP.previa.projeto = motor.criar(lP, p0P, { bruto: copia(cpP.bruto), ctx: ctxP, origem: 'ia' }).projeto;
  const planoP = (D.criativoDe(lP.previa.projeto).plano || []).map(x => x.secao);
  const hP = pagina.pagina(lP, { base: '' });
  const lPv = copia(lP);
  lPv.previa.projeto.criativo.pecas = 2;
  const hPv = pagina.pagina(lPv, { base: '' });
  const temComo = (h) => /data-arte="como:/.test(h);
  check('a pizzaria com o pedido online (peças 3): sem o "como pedir" (a seção do pedido já mostra os passos), com os passos no pedido; nos sites de antes, como era',
    planoP.includes('como') && !temComo(hP) && /c-conv-passos/.test(hP.slice(hP.indexOf('id="pedido"'))) && temComo(hPv), JSON.stringify(planoP));
  const faixaP = (h) => { const i = h.indexOf('id="pedido-faixa"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  check('a faixa do pedido (peças 3) sem o "aberto agora" (o horário só no cartão de localização)', !/Aberto agora|Fechado agora|abre às/i.test(faixaP(hP)));
  check('as abas (peças 3): a troca curta, só na opacidade, e os itens do painel sem a revelação da rolagem; a conferência põe a faixa das abas abaixo do cabeçalho fixo e captura depois da troca',
    T.PECAS3.includes('html.v3 .od-aba-in { animation: c-aba-troca .16s ease-out; }') && T.PECAS3.includes('html.js.v3 [role="tabpanel"] .rv { opacity: 1 !important;') &&
    /lista\.getBoundingClientRect\(\)\.top - topo - 16/.test(fonteQa19) && /setTimeout\(res, 500\)/.test(fonteQa19));
  check('a conferência: as capturas do painel de pedidos depois que o aviso da etapa sai da tela', /document\.getElementById\('pn-toast'\); return !t \|\| t\.hidden;/.test(fonteQa19));
  check('o pedido à IA (pizzaria): os sabores em no máximo 2 seções; o pagamento e as formas de receber não se repetem nos textos; o "como pedir" só na reserva',
    /Os sabores que a ficha cita aparecem em no máximo 2 seções/.test(PR19.GUIAS_V3_FOTOS2.pizzaria + PR19.GUIAS_V3.pizzaria) &&
    /Só na pizzaria da reserva: com o pedido online, a seção pedido já mostra os passos/.test(PR19.GUIAS_V3_FOTOS2.pizzaria + PR19.GUIAS_V3.pizzaria));
}

// ─── 20. A última clínica da quarta rodada (peças 3) ─────────────────────────
console.log('\n20. A última clínica da quarta rodada');
{
  const CM20 = require('../src/site/criativo/comum');
  const PR20 = require('../src/site/criativo/prompt');
  check('o nome sem o tipo com o artigo do tipo quando a página mistura os gêneros ("Na Aroeira" e "no Aroeira" viram "No Aroeira"); com um gênero só, fica como está; "à Rua Aroeira" não muda',
    CM20.artigoDoTipo('<h2>Primeira vez no Aroeira?</h2><p>Na Aroeira, a consulta. Equipe da Aroeira. Vá à Rua Aroeira.</p>', 'Consultório Aroeira Fictício') === '<h2>Primeira vez no Aroeira?</h2><p>No Aroeira, a consulta. Equipe do Aroeira. Vá à Rua Aroeira.</p>' &&
    CM20.artigoDoTipo('<p>No Ipê, a limpeza. Equipe do Ipê.</p>', 'Clínica Ipê Fictícia') === '<p>No Ipê, a limpeza. Equipe do Ipê.</p>' &&
    CM20.artigoDoTipo('<p>Na Cedro e no Cedro.</p>', 'Barbearia Cedro Fictícia') === '<p>Na Cedro e na Cedro.</p>');
  // O cartão do receio sem descrever a consulta por dentro (peças 3); nos sites de antes, o de sempre
  const l20 = montar('r44-a', 'dividida');
  const exp20 = (h) => { const i = h.indexOf('id="experiencia"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  const h20 = exp20(pagina.pagina(l20, { base: '' }));
  const l20v = copia(l20);
  l20v.previa.projeto.criativo.pecas = 2;
  const h20v = exp20(pagina.pagina(l20v, { base: '' }));
  check('o cartão do receio (peças 3): contar o que preocupa ao agendar, sem prometer como a consulta acontece; nos sites de antes, o de sempre',
    /Muita gente sente o mesmo\. Ao agendar, conte o que preocupa você\./.test(h20) && !/entende cada etapa antes de qualquer procedimento/.test(h20) && /entende cada etapa antes de qualquer procedimento/.test(h20v), h20.slice(0, 200));
  // As dúvidas com o agendar ao lado do WhatsApp (peças 3)
  const duv20 = (h) => { const i = h.indexOf('id="duvidas"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  const hd = duv20(pagina.pagina(l20, { base: '' }));
  check('as dúvidas (peças 3): "Ficou com outra dúvida?" com o agendar ao lado do WhatsApp', /faq-mais[\s\S]*class="acoes"[\s\S]*btn btn-cor[\s\S]*WhatsApp/.test(hd), hd.slice(hd.indexOf('faq-mais'), hd.indexOf('faq-mais') + 300));
  check('o CSS das peças 3: números grandes só onde há ordem (os diferenciais e a equipe em placas sem o número); no celular, "Como chegar" numa linha e as rotas lado a lado; o arco do meio na largura do texto e quadrado',
    T.PECAS3.includes('html.v3 .c-eq-placas .c-membro-n, html.v3 .c-valores-n .c-valor-marca { display: none; }') && T.PECAS3.includes('html.v3 .c-rotas .od-rotas-tit { flex-basis: 100%; }') &&
    T.PECAS3.includes('html.v3.dc-meio .c-arco > .c-foto { width: 100%; max-width: none; aspect-ratio: 1 / 1; max-height: none; justify-self: stretch; }'));
  const ag20 = T.agendaDaMarca({ secoes: { cantos: 'suaves' }, botoes: { forma: 'reto' } });
  check('o agendamento e o painel (peças 3): os botões com a forma dos do site (reto: 0) e o resumo da barra do agendamento em até duas linhas',
    /html:is\(\.pg-agendar,\.pg-painel,\.pg-pedidos\)\{--r-btn:0px\}/.test(ag20) && /\.pg-agendar \.ag-barra-txt span\{white-space:normal;display:-webkit-box;-webkit-line-clamp:2/.test(ag20));
  check('o pedido à IA: a descrição de cada item não começa repetindo o nome dele', /A descrição de cada item \(tratamento, serviço, sabor\) não começa repetindo o nome dele/.test(PR20.SISTEMA_V3));
  check('os créditos das fotos do Google na fonte do texto do site (peças 3; o selo, o tamanho e o fundo de sempre)',
    T.PECAS3.includes('html.v3 .gbl-gm { font-family: var(--c-f-txt), system-ui,'));
}

// ─── 21. A primeira empresa da quinta rodada: o que faltava para 10 (peças 3) ──
console.log('\n21. O que faltava para 10 na primeira empresa da quinta rodada');
{
  const CM21 = require('../src/site/criativo/comum');
  const PR21 = require('../src/site/criativo/prompt');
  const AP21 = require('../src/agenda/paginas');
  check('o CSS das peças 3: a peça dos serviços discreta (uma linha de links no tom da abertura), a faixa final sem o círculo solto e as fileiras que rolam de lado no celular com o degradê na borda',
    ['html.v3 .c-mini.od-mini-servicos { width: 100%; max-width: none; padding: 0; border: 0;', 'html.v3 .c-dobra.t-cor .c-mini.od-mini-servicos { --t-fundo: inherit;',
      'html.v3 .c-deco-final { display: none; }', 'html.v3 :is(.filtro, .c-abas-lista) { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 44px), transparent);'].every(x => T.PECAS3.includes(x)));
  // A faixa do meio com outro fundo que o da faixa final de cor
  const it21 = [{ secao: 'tratamentos', tom: 'base' }, { secao: 'faixa_agenda', tom: 'cor' }, { secao: 'duvidas', tom: 'alt' }, { secao: 'final', desenho: 'faixa_cor', tom: 'cor' }];
  CM21.faixaDiferenteDoFinal(it21, 'faixa_agenda', 'base');
  const it21b = [{ secao: 'faixa_agenda', tom: 'cor' }, { secao: 'final', desenho: 'foto', tom: 'cor' }];
  CM21.faixaDiferenteDoFinal(it21b, 'faixa_agenda', 'base');
  check('a faixa de convite do meio com outro fundo que o da faixa final de cor (um claro que não repete as vizinhas); com outro final, como era',
    it21[1].tom === 'escuro' && it21b[0].tom === 'cor', JSON.stringify(it21.map(x => x.tom)));
  // O agendamento: sem o texto que repetia o passo da confirmação; o rodapé da página de agendamento sem o horário
  const l21 = montar('r51-a', 'dividida');
  const l21v = copia(l21);
  l21v.previa.projeto.criativo.pecas = 2;
  const ag21 = (h) => { const i = h.indexOf('id="agendar"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  check('o agendamento do site (peças 3) sem o texto que repetia o passo da confirmação; nos sites de antes, com ele',
    !/confirmad[oa]s? na hora|A confirmação aparece na hora|O consultório confirma/.test(ag21(pagina.pagina(l21, { base: '' }))) && /c-conv-txt/.test(ag21(pagina.pagina(l21v, { base: '' }))));
  const pAg = AP21.paginaAgendar(l21);
  const pAgV = AP21.paginaAgendar(l21v);
  check('a página de agendamento (peças 3) sem o horário de funcionamento no rodapé (ele fica no cartão de localização do site); nos sites de antes, com ele',
    !/<h2 class="rodape-tit">Horário<\/h2>/.test(pAg) && /<h2 class="rodape-tit">Horário<\/h2>/.test(pAgV));
  check('o pedido à IA: o final com o ângulo desta empresa (nada de frase que serviria para qualquer uma) e cada resposta das dúvidas só sobre o assunto dela',
    /O final \(titulo e texto\) traz o ângulo desta empresa/.test(PR21.SISTEMA_V3) && /Cada resposta das dúvidas fala só do assunto da pergunta/.test(PR21.SISTEMA_V3));
}

// ─── 22. A barbearia da quinta rodada (peças 3) ──────────────────────────────
console.log('\n22. A barbearia da quinta rodada');
{
  const CM22 = require('../src/site/criativo/comum');
  const PR22 = require('../src/site/criativo/prompt');
  const K22 = require('../src/site/criativo/componentes');
  // A abertura editorial: a foto mais alta no computador, inteira no celular e na mesma ordem no tablet
  check('o CSS das peças 3: a editorial com o quadro e o título curto, o título na largura toda e o quadro ao lado do texto e dos botões (o título longo continua ao lado do quadro)',
    T.PECAS3.includes('html.v3 .c-dobra-txt-ed:has(> .c-mini):has(> .hero-tit:is(.h-curto, .h-medio)) > .hero-tit { grid-column: 1 / -1; }')
    && T.PECAS3.includes('html.v3 .c-dobra .c-dobra-txt-ed:has(> .c-mini):has(> .hero-tit:is(.h-curto, .h-medio)) > .c-mini { grid-row: 3 / span 3; margin-top: 4px; }'));
  check('o CSS das peças 3: no celular, a foto deitada depois dos botões do arranjo "meio" mais baixa (2:1, até 24% da tela), sem mexer na moldura nem no arco; no tablet, a editorial "meio" com o texto e os botões antes da foto',
    T.PECAS3.includes('html.v3.dc-meio :is(.c-dobra-grade, .c-dobra-ed-foto, .c-dobra-pan, .c-dobra-let) > .c-dobra-foto { aspect-ratio: 2 / 1; max-height: 24svh; }')
    && T.PECAS3.includes('html.v3.dc-meio .c-dobra--editorial .c-dobra-txt { display: contents; }')
    && T.PECAS3.includes('html.v3.dc-meio .c-dobra--editorial .c-dobra-ed-foto > .c-foto { order: 5; margin: 32px 0 0; }'));
  check('a descrição da composição com as peças 3 diz o que o celular mostra no "meio" (a foto depois do texto e dos botões); nos sites de antes, como era',
    C.descricao({ primeira_dobra: 'editorial', dobra_lado: '', dobra_celular: 'meio', pecas: 3 }).includes('no celular, foto depois do texto e dos botões')
    && C.descricao({ primeira_dobra: 'editorial', dobra_lado: '', dobra_celular: 'meio' }).includes('no celular, foto entre o título e o texto'),
    C.descricao({ primeira_dobra: 'editorial', dobra_lado: '', dobra_celular: 'meio', pecas: 3 }));
  // As etiquetas da abertura: sem o lugar quando a faixa de cima do cabeçalho já o mostra
  const c22 = { l: { bairro: 'Funcionários', city: 'Belo Horizonte' }, agenda: true, rt: null };
  const ab22 = { rotulo: 'Barbearia', titulo: 'Corte e barba', subtitulo: 'Na avenida.', comQuadro: true };
  const s22a = CM22.selosDaAbertura(c22, ab22);
  const s22b = CM22.selosDaAbertura(c22, { ...ab22, noTopo: true });
  check('as etiquetas da abertura (peças 3) sem o bairro e a cidade quando o cabeçalho com a faixa de informações já os mostra; sem essa faixa, com eles',
    /Funcionários, Belo Horizonte/.test(s22a) && s22b === '', `${s22a} | ${s22b}`);
  // As dúvidas: o "Ficou com outra dúvida?" depois das perguntas
  const m22 = { ic: () => '' };
  const duv = (desenho, maisDepois) => K22.duvidas(m22, {
    id: 'duvidas', titId: 'faq-tit', tom: 'base', n: 1, cab: { rotulo: 'Dúvidas', titulo: 'Antes de agendar', texto: '' },
    itens: [{ pergunta: 'Preciso agendar?', resposta: 'Sim.' }, { pergunta: 'Aceita Pix?', resposta: 'Sim.' }],
    mais: '<div class="faq-mais c-faq-mais rv"><p>Ficou com outra dúvida?</p></div>', maisDepois
  }, desenho);
  const depois = (h) => h.indexOf('Ficou com outra dúvida?') > h.lastIndexOf('<details');
  check('as dúvidas (peças 3): o "Ficou com outra dúvida?" depois das perguntas também no acordeão e no índice (vinha antes delas no celular); nos sites de antes, como era',
    depois(duv('acordeao', true)) && depois(duv('indice', true)) && !depois(duv('acordeao', false)) && !depois(duv('indice', false))
    && T.PECAS3.includes('html.v3 :is(.c-duv-grade, .c-duv-indice) > .c-faq-mais { grid-column: 2; }'));
  // O Sobre: o convite depois da lista dos valores
  const sob = (ctaNoFim) => K22.sobre(m22, {
    id: 'sobre', titId: 'sobre-tit', tom: 'base', n: 2, cab: { rotulo: 'A casa', titulo: 'Uma casa de bairro' }, texto: 'Texto.', destaque: '', extras: '',
    foto: null, lado: '', valores: { titulo: '', itens: [{ ico: '', titulo: 'Pix', texto: 'Aceita Pix.' }] },
    cta: '<a class="btn btn-cor" href="/agendar">Agendar horário</a>', paralaxe: 0, pecas: true, ctaNoFim
  }, 'lado');
  const ctaNoFim = (h) => h.lastIndexOf('Agendar horário') > h.lastIndexOf('c-valores-lista');
  check('o Sobre (peças 3): com a lista dos valores, o convite depois dela, fechando a seção; nos sites de antes, na coluna do texto',
    ctaNoFim(sob(true)) && /class="acoes c-sobre-fim rv"/.test(sob(true)) && !ctaNoFim(sob(false)));
  // A galeria: o convite embaixo das fotos
  const gal = K22.galeria(m22, {
    id: 'fotos', titId: 'fotos-tit', tom: 'base', n: 3, cab: { rotulo: 'Galeria', titulo: 'Por dentro' },
    fotos: [1, 2, 3].map(() => ({ botao: () => '<button type="button"></button>' })), creditos: '', setas: '', acao: '<a class="btn btn-linha" href="/agendar">Agendar horário</a>'
  }, 'grade');
  check('a galeria (peças 3) com o convite logo embaixo das fotos, na linha dos créditos (eram 2,4 telas sem convite)', /<div class="c-gal-pe"><div class="acoes c-gal-acao rv"><a class="btn btn-linha" href="\/agendar">/.test(gal) && T.PECAS3.includes('html.v3 .c-gal-pe > .c-gal-acao { margin: 0 0 0 auto; }'));
  const marca22 = T.agendaDaMarca({ secoes: {}, botoes: {} });
  check('o painel no celular: a seta na borda direita da faixa das abas, que some quando a faixa chega ao fim',
    /\.pg-painel \.pn-abas::after\{content:"›"/.test(marca22) && /animation-timeline:--pn-abas/.test(marca22) && /@keyframes pn-seta/.test(marca22));
  // As repetições entre linhas vizinhas: avisos que pedem uma reescrita, sem barrar o site (src/ia.js)
  const av = PR22.repeticoesNosTextos({
    abertura: { titulo: 'Tesoura afiada e *toalha quente*', subtitulo: 'Corte na tesoura e barba com toalha quente, no Funcionários.' },
    sobre: { texto: 'Uma casa pequena, com música boa e café passado na hora para quem chega.', destaque: 'Café passado na hora e toalha quente na barba.' },
    beneficios: { itens: [{ titulo: 'Crédito, débito e Pix', texto: 'Aceitamos cartão de crédito, cartão de débito e Pix.' }, { titulo: 'Estacionamento fácil', texto: 'Vagas na rua e um estacionamento conveniado a 50 metros.' }] }
  });
  const limpo = PR22.repeticoesNosTextos({
    abertura: { titulo: 'Corte e barba *na hora marcada*', subtitulo: 'Na Avenida Higienópolis, no Centro. Escolha o serviço e agende pelo site.' },
    sobre: { texto: 'Atendemos o bairro há 12 anos.', destaque: 'Cadeiras de 1960 restauradas.' },
    beneficios: { itens: [{ titulo: 'Barba na navalha', texto: 'Feita com navalha descartável e toalha quente, sem pressa.' }] }
  });
  check('as repetições entre linhas vizinhas viram avisos: o subtítulo com as palavras do título, o destaque com um trecho do parágrafo e o benefício que só repete o título; o texto sem repetição passa',
    av.length === 3 && /subtítulo da abertura repete/.test(av[0]) && /destaque da seção sobre repete o parágrafo dela \("cafe passado na hora"\)/.test(av[1]) && /benefício "Crédito, débito e Pix"/.test(av[2]) && limpo.length === 0,
    JSON.stringify([av, limpo]));
  check('o pedido à IA: linhas vizinhas não dizem a mesma coisa (o subtítulo e o título, o benefício e o título dele, a abertura e os benefícios)',
    /Linhas vizinhas não dizem a mesma coisa/.test(PR22.SISTEMA_V3));
}

// ─── 23. A pizzaria da quinta rodada (peças 3) ───────────────────────────────
console.log('\n23. A pizzaria da quinta rodada');
{
  const CM23 = require('../src/site/criativo/comum');
  const PR23 = require('../src/site/criativo/prompt');
  const K23 = require('../src/site/criativo/componentes');
  const CO23 = require('../src/site/criativo/cores');
  const mp23 = require('./fixtures/criativo-casos-pizzaria');
  // A pizzaria pelas fotos reais (peças 3), com o letreiro e a pizzaria que entrega
  const pizzaria = (id, { fotos2 = true } = {}) => {
    const cp = mp23.CASOS[0];
    const r = mp23.leadDe({ ...cp, id }, { agora: new Date() });
    const l = r.lead || r;
    l.previa.versao = 2;
    l.previa.criadaEm = new Date(Date.now() - 3600000 + leads.all().length * 1000).toISOString();
    const dados = (l.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = { ...motor.contexto(l, { fotos: dados, fotos2, coresMarca: [] }), recentes: [] };
    const p0 = { ...l.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    l.previa.projeto = motor.criar(l, p0, { bruto: { ...copia(cp.bruto), primeira_dobra: 'letreiro' }, ctx, origem: 'ia' }).projeto;
    return l;
  };
  const lp = pizzaria('r53-a');
  const lpv = copia(lp);
  lpv.previa.projeto.criativo.pecas = 2;
  const hp = pagina.pagina(lp, { base: '' });
  const hpv = pagina.pagina(lpv, { base: '' });
  const fim = (h) => { const i = h.indexOf('id="final"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
  const barra = (h) => { const i = h.indexOf('id="barra-agendar"'); return i < 0 ? '' : h.slice(i, h.indexOf('</div>', i)); };
  const ctaP = D.criativoDe(lp.previa.projeto) && lp.previa.projeto.textos.abertura.cta;
  check('o final da pizzaria que entrega (peças 3): o segundo botão chama no WhatsApp, no lugar do "Como chegar" (o caminho fica na localização); nos sites de antes, como era',
    /Chamar no WhatsApp/.test(fim(hp)) && !/Como chegar/.test(fim(hp)) && /Como chegar/.test(fim(hpv)) && !/Chamar no WhatsApp/.test(fim(hpv)), `${fim(hp).length} ${fim(hpv).length}`);
  check('a barra do celular da pizzaria (peças 3): o rótulo curto numa linha só quando o convite passa de 13 letras; nos sites de antes, o convite',
    String(ctaP).length > 13 ? (/<span>Ver cardápio<\/span>/.test(barra(hp)) && !/<span>Ver cardápio<\/span>/.test(barra(hpv))) : barra(hp).includes(String(ctaP)), `${ctaP} | ${barra(hp).slice(0, 200)}`);
  check('a barra: o rótulo da peça (b.texto) no lugar do convite, e o convite quando ela não tem',
    /<span>Curto<\/span>/.test(K23.barra({ ic: () => '', barra: { texto: 'Curto' }, cta: { href: '/x', texto: 'Um convite bem comprido' } }, 'botao'))
    && /<span>Um convite bem comprido<\/span>/.test(K23.barra({ ic: () => '', barra: {}, cta: { href: '/x', texto: 'Um convite bem comprido' } }, 'botao')));
  // O tom da primeira seção nos temas escuros
  const escura = CO23.normalizar({ modo: 'escuro', fundo: '#1B1512', tinta: '#F3EADF', marca: '#B5532E', acento: '#C9A227', escuro: '#0E0B09' });
  const clara = CO23.normalizar({ modo: 'claro', fundo: '#F7EFE2', tinta: '#221A14', marca: '#B5532E', acento: '#6B7A3C', escuro: '#2A1E16' });
  const tons = (paleta, pecas, dobra) => CM23.tonsDaPagina([{ secao: 'cardapio' }, { secao: 'como' }, { secao: 'sobre' }], { paleta, secoes: { ritmo: 'alternado' }, pecas }, new Map(), dobra).map(x => x.tom);
  check('a primeira seção depois da abertura escura num tema escuro (peças 3): o tom que se vê diferente (o claro), não o quase-preto alternado; no tema claro e nos sites de antes, como era',
    tons(escura, 3, 'base')[0] === 'escuro' && tons(escura, 2, 'base')[0] === 'alt' && JSON.stringify(tons(clara, 3, 'escuro')) === JSON.stringify(['base', 'alt', 'base']),
    JSON.stringify([tons(escura, 3, 'base'), tons(escura, 2, 'base'), tons(clara, 3, 'escuro')]));
  check('o CSS das peças 3: a legenda do mapa na tinta do tom da seção, a faixa rolante que passa duas vezes e para, e o letreiro com a foto da altura toda da dobra no computador',
    T.PECAS3.includes('html.v3 .c-mapa-sem .c-mapa-acao p { color: var(--t-tinta2); }') && T.PECAS3.includes('html.v3 .c-let-trilho { animation-iteration-count: 2; }')
    && T.PECAS3.includes('html.v3 .c-dobra-let > .c-dobra-foto { align-self: stretch; aspect-ratio: auto; min-height: clamp(420px, 38vw, 600px); border-radius: 0; }')
    && T.PECAS3.includes('html.v3 .c-dobra--letreiro > .c-letreiro.hero-deco { margin-top: 0; }'));
  // Os textos: os itens de exemplo como fato da casa e o final que repete a abertura
  const tx = {
    abertura: { titulo: 'Massa fininha, bem assada', subtitulo: 'A calabresa que o bairro elogia. Monte a sua pizza no cardápio.' },
    sobre: { titulo: 'A casa', texto: 'A calabresa é a da casa.', destaque: '' },
    beneficios: { itens: [{ titulo: 'Tem pizza doce também', texto: 'Para fechar o pedido com sobremesa.' }] },
    final: { titulo: 'Fome de pizza?', texto: 'Monte a sua pizza e receba em casa.' },
    catalogo: { itens: [{ nome: 'Calabresa', categoria: 'Salgadas', origem: 'citado' }, { nome: 'Chocolate', categoria: 'Doces', origem: 'exemplo' }, { nome: 'Corte e barba', categoria: 'Combos', origem: 'exemplo' }] }
  };
  const av23 = PR23.repeticoesNosTextos(tx);
  const fx23 = require('./fixtures/sites');
  check('os avisos da pizzaria: o final que repete um trecho da abertura e o benefício com a categoria que só tem exemplos (a pizza doce); o que todo negócio do ramo faz (corte e barba, combo) e os projetos de exemplo passam',
    av23.some(a => /O final repete um trecho da abertura \("monte a sua pizza"\)/.test(a)) && av23.some(a => /benefício "Tem pizza doce também" fala de "Doces"/.test(a)) && av23.length === 2
    && Object.keys(fx23).filter(k => /^PROJETO_/.test(k)).every(k => PR23.exemplosComoFato(fx23[k].textos).length === 0), JSON.stringify(av23));
  check('o pedido à IA: os itens de exemplo não viram benefício, destaque nem frase da abertura, do Sobre ou do final',
    /Os itens de exemplo do cardápio ou da lista \(origem "exemplo"/.test(PR23.SISTEMA_V3));
}

// ─── 24. A última clínica da quinta rodada (peças 3) ─────────────────────────
console.log('\n24. A última clínica da quinta rodada');
{
  const PR24 = require('../src/site/criativo/prompt');
  const K24 = require('../src/site/criativo/componentes');
  // O destaque da palavra dos títulos: o menos usado nos sites recentes, de qualquer nicho
  const r24 = (d, nicho = 'odontologia') => ({ dobra_destaque: d, nicho });
  const e24 = C.escolherDestaque({}, { recentes: [r24('padrao', 'pizzaria'), r24('reto', 'barbearia'), r24('traco')], chave: 'x' });
  const l24 = montar('r54-a', 'dividida');
  const d24 = D.criativoDe(l24.previa.projeto);
  const l24v = copia(l24);
  delete l24v.previa.projeto.criativo.dobra_destaque;
  check('o destaque da palavra dos títulos (peças 3): o menos usado nos sites recentes, de qualquer nicho; o DNA novo ganha o campo, e o site sem ele fica com o da direção',
    e24 === 'liso' && C.DESTAQUES.includes(d24.dobra_destaque) && C.destaqueDe({}) === 'padrao'
    && C.classesDoHtml({ primeira_dobra: 'dividida', dobra_lado: 'direita', dobra_celular: 'meio', dobra_destaque: 'traco' }, 'dividida').includes('dd-traco')
    && !C.classesDoHtml({ primeira_dobra: 'dividida', dobra_lado: 'direita', dobra_celular: 'meio', dobra_destaque: 'padrao' }, 'dividida').some(x => x.startsWith('dd-'))
    && !/class="[^"]*\bdd-/.test(pagina.pagina(l24v, { base: '' }).slice(0, 600)), `${e24} ${d24.dobra_destaque}`);
  check('o CSS das peças 3: o destaque reto (só a cor), com traço embaixo ou liso, acima da cor da abertura em cor e escura',
    T.PECAS3.includes('html.v3.dd-reto.dd-reto :is(h1, .c-h2, .c-final-tit) em { font-style: normal; background: none; }')
    && T.PECAS3.includes('html.v3.dd-liso.dd-liso :is(h1, .c-h2, .c-final-tit) em { font-style: normal; color: inherit !important; background: none; }')
    && /html\.v3\.dd-traco\.dd-traco :is\(h1, \.c-h2, \.c-final-tit\) em \{ font-style: normal; color: inherit !important; background: none; text-decoration: underline;/.test(T.PECAS3));
  // O bairro duas vezes na mesma seção
  const b24 = PR24.bairroRepetido({ abertura: { rotulo: 'Saúde bucal em Pinheiros', titulo: 'Cada etapa *explicada*', subtitulo: 'Limpeza e outros cuidados em Pinheiros.' },
    sobre: { titulo: 'A clínica', texto: 'Consultório em Pinheiros. Venha ao Aroeira, em Pinheiros.' }, final: { titulo: 'Agende', texto: 'Perto do metrô.' } }, 'Pinheiros');
  const b24ok = PR24.bairroRepetido({ abertura: { rotulo: 'Saúde bucal em Pinheiros', titulo: 'Cada etapa *explicada*', subtitulo: 'Limpeza e clareamento com hora marcada.' } }, 'Pinheiros');
  check('o bairro duas vezes na mesma seção vira aviso (a abertura e o Sobre da clínica da quinta rodada); uma vez em cada seção passa',
    b24.length === 2 && /duas vezes na abertura/.test(b24[0]) && /duas vezes no Sobre/.test(b24[1]) && b24ok.length === 0, JSON.stringify(b24));
  // As dúvidas em colunas: duas a duas, fechadas no começo (peças 3)
  const s24 = (maisDepois) => ({ id: 'duvidas', titId: 'faq-tit', tom: 'base', n: 1, cab: { rotulo: 'Dúvidas', titulo: 'Antes de agendar', texto: '' },
    itens: [1, 2, 3, 4].map(i => ({ pergunta: `Pergunta ${i}?`, resposta: 'Sim.' })), mais: '', maisDepois });
  check('as dúvidas em colunas (peças 3): duas a duas na grade, todas fechadas no começo; nos sites de antes, a primeira aberta',
    !/<details[^>]* open/.test(K24.duvidas({ ic: () => '' }, s24(true), 'colunas')) && /<details[^>]* open/.test(K24.duvidas({ ic: () => '' }, s24(false), 'colunas'))
    && T.PECAS3.includes('html.v3 .c-faq-colunas { column-count: auto; display: grid; grid-auto-flow: column; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, auto);'));
  check('o CSS das peças 3: a colagem no tablet da altura toda do texto e os passos do agendamento no celular sem o quadro',
    T.PECAS3.includes('html.v3 .c-dobra-col:not(:has(> .c-colagem > .c-mini)) > .c-colagem { aspect-ratio: auto; min-height: 340px; align-self: stretch; }')
    && T.PECAS3.includes('html.v3 .c-conv-grade.so-texto .c-conv-passos { padding: 0; border: 0; border-radius: 0; background: none; }'));
  const mClaro = T.agendaDaMarca({ secoes: {}, botoes: {}, plano: [{ secao: 'rodape', desenho: 'colunas' }] });
  const mEscuro = T.agendaDaMarca({ secoes: {}, botoes: {}, plano: [{ secao: 'rodape', desenho: 'escuro' }] });
  // Os nomes de categoria de sempre (os tratamentos, os serviços, o cardápio) não contam como item de exemplo
  const ex24 = PR24.exemplosComoFato({
    abertura: { titulo: 'Tratamento explicado com *calma*', subtitulo: 'Clínica geral com hora marcada.' }, beneficios: { itens: [{ titulo: 'Tudo explicado', texto: 'Cada tratamento é explicado antes de começar.' }] },
    catalogo: { itens: [{ nome: 'Avaliação', categoria: 'Tratamentos', origem: 'exemplo' }, { nome: 'Tratamento de canal', categoria: 'Tratamentos', origem: 'exemplo' }] }
  });
  const ex24b = PR24.exemplosComoFato({ beneficios: { itens: [{ titulo: 'Canal sem dor', texto: 'O tratamento de canal com anestesia.' }] }, catalogo: { itens: [{ nome: 'Tratamento de canal', categoria: 'Tratamentos', origem: 'exemplo' }] } });
  check('os itens de exemplo: "tratamento" num texto não conta (o nome de categoria de sempre); o item de exemplo pelo nome ("tratamento de canal") conta',
    ex24.length === 0 && ex24b.length === 1, JSON.stringify([ex24, ex24b]));
  check('o rodapé do agendamento e do pedido no tom do rodapé do site (o de colunas e o claro); com o rodapé escuro do site, o de sempre',
    /:is\(\.pg-agendar,\.pg-pedidos\) \.ag-rodape\{background:var\(--alt\)/.test(mClaro) && !/\.ag-rodape\{background/.test(mEscuro));
}

console.log(`\n${ok} ok, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
