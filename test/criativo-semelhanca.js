/**
 * Testes da comparação com os sites anteriores (src/site/criativo/semelhanca.js), da assinatura visual
 * (src/site/qa-assinatura.js) e da correção sem IA no fluxo da prévia (src/previa.js), sem internet, sem IA e sem
 * navegador (as assinaturas de verdade vêm de test/fixtures/assinaturas.json, medidas no navegador; a IA e a
 * conferência são simuladas aqui):
 * - as partes da comparação (desenho, sequência, direção, imagem e títulos) e o total;
 * - as assinaturas reais: duas clínicas do motor novo com a mesma ordem e os mesmos botões reprovam; nichos diferentes
 *   passam; a assinatura é pequena;
 * - com quem compara (os últimos 20 de todos os nichos e os 10 do nicho, com assinatura), o mais parecido, o texto da
 *   ficha e o aviso para a IA (sem o nome da outra empresa);
 * - a correção sem IA (motor.variar): troca o que mais pesa, dentro da direção, e a página fica diferente;
 * - as fotos do banco: o site novo evita as dos sites recentes;
 * - na montagem: parecido demais → corrige sozinho na mesma reconferência (fica a versão melhor); se não der, a melhoria
 *   da IA recebe o motivo; se ainda assim ficar parecido, o site guarda o aviso (Aprovar e o envio automático usam);
 *   os sites anteriores sem assinatura ganham a deles (poucos por vez); os sites de hoje só guardam a assinatura;
 * - a revisão da IA: o resumo da direção criativa e a primeira dobra dos sites anteriores mais parecidos, depois do
 *   bloco em cache do padrão (os sites de hoje: o pedido de sempre);
 * - a ficha (a direção criativa e o mais parecido) e o envio automático (o site parecido demais não sai sozinho).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-semelhanca-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9'; // ninguém atende: a publicação falha (aqui só importa a montagem)
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const S = require('../src/site/criativo/semelhanca');
const D = require('../src/site/criativo/dna');
const F = require('../src/site/criativo/familias');
const motor = require('../src/site/criativo/motor');
const QA_A = require('../src/site/qa-assinatura');
const il = require('../src/site/ilustrativas');
const pagina = require('../src/site/pagina');
const pj = require('../src/site/projeto');
const pv3 = require('../src/site/criativo/prompt');
const QO = require('../src/site/qa-odontologia');
const revisao = require('../src/site/revisao');
const fx = require('./fixtures/sites');
const { CASOS, leadDe } = require('./fixtures/criativo-casos');
const ASS = require('./fixtures/assinaturas.json');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const sig = (slug) => copia(ASS.sites.find(s => s.slug === slug).assinatura);
const caso = (id) => leadDe(CASOS.find(c => c.id === id)).lead;

// ─── 1. As partes da comparação ──────────────────────────────────────────────
{
  const vazio = '.'.repeat(16);
  const a = `F${vazio.slice(1)}`; // uma foto no canto (4 colunas x 4 linhas)
  const vizinha = `.F${vazio.slice(2)}`;
  const longe = `${vazio.slice(1)}T`;
  check('desenho: grades iguais dão 1; tamanhos diferentes não comparam', S.grade(a, a, 4) === 1 && S.grade(a, `${a}....`, 4) === null);
  check('desenho: a mesma marca na casa vizinha conta mais que uma marca longe (e menos que no mesmo lugar)',
    S.grade(a, vizinha, 4) < 1 && S.grade(a, vizinha, 4) > S.grade(a, longe, 4), `${S.grade(a, vizinha, 4)} ${S.grade(a, longe, 4)}`);
  check('desenho: só as primeiras linhas (a primeira dobra)', S.grade(`FFFF${'.'.repeat(12)}`, `FFFF${'T'.repeat(12)}`, 4, 1) === 1 && S.grade(`FFFF${'.'.repeat(12)}`, `FFFF${'T'.repeat(12)}`, 4) < 1);

  const sec = (tipo, letra, fundo = 'c', alinha = 'e') => `${tipo}|${letra.repeat(36)}|${fundo}|${alinha}`;
  const sa = [sec('a', 'F'), sec('b', 'T'), sec('c', 'B')];
  const sb = [sec('a', 'F'), sec('x', 'C', 'e', 'c'), sec('b', 'T'), sec('c', 'B')];
  check('sequência: a mesma ordem dá 1; uma seção a mais no meio não desloca as outras (alinhadas como numa comparação de textos)',
    S.sequencia(sa, sa) === 1 && S.sequencia(sa, sb) >= 0.75 && S.sequencia(sa, [...sa].reverse()) < 0.6, `${S.sequencia(sa, sb)} ${S.sequencia(sa, [...sa].reverse())}`);
  check('sequência: o tipo, o desenho, o fundo e o alinhamento de cada seção contam', S.secao({ tipo: 'a', g: 'F'.repeat(36), fundo: 'c', alinha: 'e' }, { tipo: 'a', g: 'F'.repeat(36), fundo: 'e', alinha: 'c' }) === 0.8);
  check('títulos: as palavras repetidas sobre todas', S.titulos(['sorriso', 'cuidado'], ['sorriso', 'agenda', 'equipe']) === 0.25 && S.titulos([], []) === null);
  check('imagem: dHash e cores iguais dão 1; a distância de Hamming conta os bits', S.imagem({ h: '0f0f0f0f0f0f0f0f', c: 'ffffff'.repeat(9) }, { h: '0f0f0f0f0f0f0f0f', c: 'ffffff'.repeat(9) }) === 1 &&
    S.hamming('0000000000000000', '000000000000000f') === 4 && S.hamming('x', '0000000000000000') === null);
  const d = { ft: 'Fraunces', fx: 'Manrope', bc: 'pilula', bp: 'solido', bx: 'normal', cp: 'barra', ct: 'claro', cc: 'e', cm: 'links', ch: 'baixo', hx: 'rotulo', ha: 'e', ht: 'normal', marca: '#1f6f78', fundo: '#ffffff' };
  const r = S.direcaoMedida(d, d);
  check('direção medida: tudo igual dá 1 e diz o que é igual (fontes, botões, cabeçalho, títulos das seções e cores)',
    r.v === 1 && ['fontes', 'botões', 'cabeçalho', 'títulos das seções', 'cores'].every(x => r.iguais.includes(x)), JSON.stringify(r));
  check('direção medida: outro botão e outras fontes não aparecem como iguais', !S.direcaoMedida(d, { ...d, ft: 'Anton', fx: 'Barlow', bc: 'reto', bp: 'contorno' }).iguais.some(x => ['fontes', 'botões'].includes(x)));
}

// ─── 2. As assinaturas reais (medidas no navegador) ──────────────────────────
{
  const todos = ASS.sites;
  const tam = todos.map(s => JSON.stringify(s.assinatura).length);
  check('assinatura pequena (menos de 2,5 KB, só ela fica guardada; as imagens vencem com o site)', tam.every(t => t < 2500), tam.join(' '));
  check('assinatura: a versão, a grade das duas primeiras telas (12 x 16 no computador e 6 x 16 no celular), as seções e as palavras dos títulos só no computador',
    todos.every(s => s.assinatura.v === QA_A.VERSAO && s.assinatura['1440'].g.length === 192 && s.assinatura['360'].g.length === 96 &&
      s.assinatura['1440'].s.length >= 4 && Array.isArray(s.assinatura['1440'].w) && !s.assinatura['360'].w && /^[0-9a-f]{16}$/.test(s.assinatura['1440'].i.h)));
  const par = (x, y) => S.comparar(sig(x), sig(y));
  const hum = par('humanizada-arco-v3teste', 'organica-colagem-v3teste');
  check('duas clínicas do motor novo com a mesma ordem e os mesmos botões: parecido demais (pela ordem e o desenho das seções)',
    S.parecidoDemais(hum) && hum.iguais.includes('ordem e desenho das seções') && hum.iguais.includes('botões'), JSON.stringify(hum));
  const simetrico = todos.every(x => todos.every(y => par(x.slug, y.slug).total === par(y.slug, x.slug).total));
  check('a comparação é simétrica', simetrico);
  const cruzados = [];
  for (const x of todos) for (const y of todos) if (x.nicho < y.nicho) cruzados.push([x.slug, y.slug, par(x.slug, y.slug)]);
  check('nichos diferentes: nenhum par parecido demais (nem na primeira dobra)', cruzados.length >= 20 && cruzados.every(([, , r]) => !S.parecidoDemais(r)),
    cruzados.filter(([, , r]) => S.parecidoDemais(r)).map(([a, b, r]) => `${a}×${b} ${r.total}/${r.dobra}`).join(' | '));
  check('o mesmo site com ele mesmo: 100% (total e primeira dobra)', par('luxo-ponta-v3teste', 'luxo-ponta-v3teste').total === 1 && par('luxo-ponta-v3teste', 'luxo-ponta-v3teste').dobra === 1);
  const semCel = sig('luxo-ponta-v3teste');
  delete semCel['360'];
  const r1 = S.comparar(semCel, sig('urbana-letreiro-v3teste'));
  check('sem uma das larguras: compara com o que os dois têm (sem erro)', r1.total > 0 && r1.total < 1 && r1.partes.desenho !== null, JSON.stringify(r1.partes));
  const j = QA_A.juntar({ 1440: { g: 'x' }, 360: null }, { erro: '' });
  check('juntar: a versão, a data e só as larguras medidas', j.v === QA_A.VERSAO && j['1440'].g === 'x' && !('360' in j) && typeof j.em === 'string');
}

// ─── 3. Com quem compara, o mais parecido e os textos ────────────────────────
const hum = caso('humanizada-arco');
const org = caso('organica-colagem');
const urb = caso('urbana-letreiro');
{
  const agora = Date.now();
  const lead = { id: 'eu', segment: 'odontologia', previa: { versao: 2, assinatura: sig('humanizada-arco-v3teste'), criadaEm: new Date(agora).toISOString() } };
  const lista = [lead];
  for (let i = 0; i < 25; i++) lista.push({ id: `pz${i}`, segment: i % 2 ? 'pizzaria' : 'barbearia', previa: { versao: 2, assinatura: sig('pz-dividida'), criadaEm: new Date(agora - (i + 1) * 60000).toISOString() } });
  for (let i = 0; i < 14; i++) lista.push({ id: `od${i}`, segment: 'odontologia', previa: { versao: 2, assinatura: sig('od-antiga-moderna-dividida-5'), criadaEm: new Date(agora - (100 + i) * 60000).toISOString() } });
  lista.push({ id: 'sem', segment: 'odontologia', previa: { versao: 2, criadaEm: new Date(agora - 30000).toISOString() } });
  lista.push({ id: 'velha', segment: 'odontologia', previa: { versao: 1, assinatura: sig('pz-dividida'), criadaEm: new Date(agora - 20000).toISOString() } });
  lista.push({ id: 'outra-versao', segment: 'odontologia', previa: { versao: 2, assinatura: { ...sig('pz-dividida'), v: 99 }, criadaEm: new Date(agora - 10000).toISOString() } });
  const v = S.vizinhos(lead, lista);
  const ids = v.map(l => l.id);
  check('vizinhos: os últimos 20 de todos os nichos e os últimos 10 do mesmo nicho, sem a própria empresa e só com assinatura',
    v.length === 30 && ids.slice(0, 20).join() === Array.from({ length: 20 }, (_, i) => `pz${i}`).join() && ids.slice(20).join() === Array.from({ length: 10 }, (_, i) => `od${i}`).join() &&
    !ids.includes('eu') && !ids.includes('sem') && !ids.includes('velha') && !ids.includes('outra-versao'), ids.join(','));
}
{
  const vizinhoOrg = { id: org.id, name: org.name, segment: 'odontologia', previa: { ...org.previa, assinatura: sig('organica-colagem-v3teste') } };
  const vizinhoUrb = { id: urb.id, name: urb.name, segment: 'odontologia', previa: { ...urb.previa, assinatura: sig('urbana-letreiro-v3teste') } };
  const dna = D.criativoDe(hum.previa.projeto);
  const m = S.maisParecido(sig('humanizada-arco-v3teste'), dna, [vizinhoUrb, vizinhoOrg]);
  check('o mais parecido: a clínica orgânica (a mesma ordem e os mesmos botões), parecido demais, com o DNA dela para a correção',
    m && m.id === org.id && m.nome === org.name && m.parecido && m.dnaDele && m.dnaDele.direcao === 'organica' && Array.isArray(m.campos), JSON.stringify({ ...m, dnaDele: Boolean(m && m.dnaDele) }));
  check('sem vizinhos: nada a comparar', S.maisParecido(sig('humanizada-arco-v3teste'), dna, []) === null);
  const g = S.paraGuardar(m);
  check('o que fica guardado no site: o nome, o slug, as porcentagens, em quê e os limites (sem o DNA do outro)',
    g.nome === org.name && g.slug === org.previa.slug && g.parecido === true && g.limites.total === S.LIMITES.total && !('dnaDele' in g) && JSON.stringify(g).length < 1000, JSON.stringify(g));
  const t = S.texto(m);
  check('o texto: "parecido demais com o site de X (N%) em: ..."', new RegExp(`^parecido demais com o site de ${org.name} \\(\\d+%\\) em: .+`).test(t), t);
  check('o texto sem o nome (o que vai para a IA): "um site anterior da GBL"', !S.texto(m, { semNome: true }).includes(org.name) && S.texto(m, { semNome: true }).includes('um site anterior da GBL'));
  const ia = S.paraIA(m);
  check('o aviso para a IA: o bloco <semelhanca> com em quê, a direção do site anterior e o pedido de mudança, sem o nome da outra empresa',
    /^<semelhanca>\n[\s\S]+<\/semelhanca>$/.test(ia) && ia.includes('A direção desse site anterior:') && ia.includes('primeira dobra') && !ia.includes(org.name) && !ia.includes(org.previa.slug), ia);
  const naoParecido = { ...m, parecido: false };
  check('não parecido: "mais parecido com o site de X (N%)" e nada para a IA', /^mais parecido com o site de .+ \(\d+%\)$/.test(S.texto(naoParecido)) && S.paraIA(naoParecido) === '');
  const campos = S.camposParaTrocar(m);
  check('o que a correção troca: o que mais pesa primeiro (a composição na tela, a primeira dobra e o cabeçalho, o plano e o ritmo), até 6 campos além da composição',
    campos[0] === 'composicao' && campos[1] === 'primeira_dobra' && campos.includes('plano') && campos.filter(c => c !== 'composicao').length <= 6, campos.join(', '));
  check('nada parecido em nenhuma parte: nada a trocar', S.camposParaTrocar({ ...m, dobra: 0, partes: { desenho: 0, sequencia: 0, imagem: 0 }, iguais: [], campos: [] }).length === 0);
}

// ─── 4. A correção sem IA (motor.variar) ─────────────────────────────────────
{
  const vizinhoOrg = { id: org.id, name: org.name, segment: 'odontologia', previa: { ...org.previa, assinatura: sig('organica-colagem-v3teste') } };
  const dna0 = D.criativoDe(hum.previa.projeto);
  const m = S.maisParecido(sig('humanizada-arco-v3teste'), dna0, [vizinhoOrg]);
  const v = motor.variar(hum, hum.previa.projeto, m);
  const dna = v && D.criativoDe(v.projeto);
  const mudou = D.CAMPOS.filter(c => dna && D.valorDe(dna, c) !== D.valorDe(dna0, c));
  check('variar: troca o que mais pesa (a primeira dobra e a ordem), sem chamar a IA, e a estrutura é montada de novo',
    v && dna && v.trocas.length >= 2 && dna.primeira_dobra !== dna0.primeira_dobra && JSON.stringify(dna.plano) !== JSON.stringify(dna0.plano) && v.projeto.arte && v.projeto.arte !== hum.previa.projeto.arte,
    v ? v.trocas.join(' | ') : 'null');
  check('variar: dentro da direção escolhida (a mesma direção, o mesmo conceito e só opções que ela aceita)',
    dna && dna.direcao === dna0.direcao && JSON.stringify(dna.conceito) === JSON.stringify(dna0.conceito) && mudou.every(c => F.permitido(dna.direcao, c, D.valorDe(dna, c))),
    mudou.map(c => `${c}: ${D.valorDe(dna0, c)} → ${D.valorDe(dna, c)}`).join(' | '));
  check('variar: o que mudou fica diferente do site parecido', dna && mudou.filter(c => c !== 'intensidade').every(c => D.valorDe(dna, c) !== D.valorDe(m.dnaDele, c)),
    mudou.map(c => `${c}: ${D.valorDe(dna, c)} / ${D.valorDe(m.dnaDele, c)}`).join(' | '));
  check('variar: a mesma empresa e o mesmo site parecido dão sempre a mesma correção', JSON.stringify(motor.variar(hum, hum.previa.projeto, m)) === JSON.stringify(v));
  const html0 = pagina.pagina(hum, { base: '' });
  const html1 = pagina.pagina({ ...hum, previa: { ...hum.previa, projeto: v.projeto } }, { base: '' });
  check('variar: a página muda (outra primeira dobra) e continua com o mesmo conteúdo da clínica', html0 !== html1 && html1.includes(hum.name) && /class="[^"]*\bv3\b/.test(html1));
  // Um site de antes do motor novo (sem DNA): troca pelas partes parecidas
  const mVelho = { ...S.maisParecido(sig('humanizada-arco-v3teste'), dna0, [{ ...vizinhoOrg, previa: { ...vizinhoOrg.previa, projeto: { ...org.previa.projeto, criativo: undefined } } }]) };
  const vv = motor.variar(hum, hum.previa.projeto, mVelho);
  check('variar: parecido com um site de antes do motor novo (sem o DNA dele) também troca, pelas partes parecidas', mVelho.dnaDele === null && vv && vv.trocas.length > 0, vv ? vv.trocas.join(' | ') : 'null');
  check('variar: nada parecido em nenhuma parte ou projeto sem direção criativa: nada a fazer',
    motor.variar(hum, hum.previa.projeto, { ...m, dobra: 0, partes: { desenho: 0, sequencia: 0, imagem: 0 }, iguais: [], campos: [] }) === null &&
    motor.variar(hum, { ...hum.previa.projeto, criativo: undefined }, m) === null);
}

// ─── 5. As fotos do banco: o site novo evita as dos sites recentes ───────────
{
  const q = { chave: 'lead-banco', idt: 'moderna', topo: ['dividida', 'imersiva'], sobre: true, experiencia: true, final: true, tratamentos: [{ id: 'avaliacao', tema: 'consulta' }, { id: 'limpeza', tema: 'limpeza' }, { id: 'clareamento', tema: 'estetica' }, { id: 'implantes', tema: 'implante' }] };
  const fotosDe = (r) => [r.topo, ...r.extras, r.sobre, r.experiencia, r.final, ...r.tratamentos].filter(Boolean).map(f => f.id);
  const base = il.escolher(q);
  const ids = fotosDe(base);
  const outra = il.escolher({ ...q, recentes: ids });
  const ids2 = fotosDe(outra);
  const repetidas = ids2.filter(id => ids.includes(id));
  check('banco: com as fotos dos sites recentes, a escolha prefere outras (os mesmos lugares preenchidos)',
    ids.length >= 4 && ids2.length === ids.length && repetidas.length <= Math.floor(ids.length / 2), `${ids.join(',')} → ${ids2.join(',')}`);
  check('banco: sem sites recentes, a escolha de sempre (e a mesma lista dá sempre a mesma escolha)',
    JSON.stringify(il.escolher({ ...q, recentes: [] })) === JSON.stringify(base) && JSON.stringify(il.escolher({ ...q, recentes: ids })) === JSON.stringify(outra));

  // Na página do motor novo: o DNA guarda as fotos dos últimos sites (a página continua a mesma a cada abertura)
  const lead = caso('moderna-dividida');
  const html = pagina.pagina(lead, { base: '' });
  const usadas = il.fotosDosArquivos(il.usadas(html)).map(f => f.id);
  const comRecentes = copia(lead);
  comRecentes.previa.projeto.criativo.banco_recentes = usadas;
  const html2 = pagina.pagina(comRecentes, { base: '' });
  const usadas2 = il.fotosDosArquivos(il.usadas(html2)).map(f => f.id);
  check('página do motor novo: com as fotos dos sites recentes no DNA, outras fotos do banco (a mesma quantidade, com o selo)',
    usadas.length >= 2 && usadas2.length === usadas.length && usadas2.some(id => !usadas.includes(id)) && (html2.match(/od-aviso-ilus/g) || []).length === (html.match(/od-aviso-ilus/g) || []).length,
    `${usadas.join(',')} → ${usadas2.join(',')}`);
  check('página do motor novo: a mesma prévia dá sempre a mesma página', pagina.pagina(comRecentes, { base: '' }) === html2);
}

// ─── 6. O pedido da revisão: a direção criativa e os sites anteriores mais parecidos ──
{
  const revisao = require('../src/site/revisao');
  const falsa = (legenda) => ({ legenda, base64: Buffer.from(`jpg:${legenda}`).toString('base64') });
  const qa = { disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, medidas: {} };
  const padrao = { capturas: [falsa('Padrão: computador, primeira dobra')] };
  const caps = [falsa('Celular (360 px), primeira dobra')];
  const viz = [falsa('Site anterior 1 (de outra empresa), computador, primeira dobra'), falsa('Site anterior 2 (de outra empresa), computador, primeira dobra')];
  const blocos = revisao.pedido(hum, hum.previa.projeto, qa, caps, { padrao, vizinhos: viz });
  const textoDe = (b) => (b.type === 'text' ? b.text : `[imagem ${Buffer.from(b.source.data, 'base64').toString()}]`);
  const linhas = blocos.map(textoDe);
  const iCache = blocos.findIndex(b => b.cache_control);
  const iSite = linhas.indexOf('[imagem jpg:Celular (360 px), primeira dobra]');
  const iViz = linhas.findIndex(t => /^A seguir, só para comparar a personalização/.test(t));
  const iViz2 = linhas.indexOf(`[imagem jpg:${viz[1].legenda}]`);
  const fim = linhas[linhas.length - 1];
  check('revisão (motor novo): o padrão em cache primeiro, depois as capturas do site e, por último, a primeira dobra dos sites anteriores mais parecidos (um bloco em cache só)',
    blocos.filter(b => b.cache_control).length === 1 && iCache >= 0 && iCache < iSite && iSite < iViz && iViz < iViz2 && iViz2 < linhas.length - 1, linhas.map(t => t.slice(0, 60)).join(' | '));
  check('revisão (motor novo): o texto leva o resumo da direção criativa (sem o estilo exclusivo) e o pedido para descontar em personalização o site com a mesma composição',
    /<direcao_criativa>\nDireção: .+\n[\s\S]*<\/direcao_criativa>/.test(fim) && fim.includes('Personalização: compare a composição deste site com a dos sites anteriores mostrados') && !fim.includes(hum.previa.projeto.criativo.css || '@@nada@@'), fim.slice(0, 600));
  check('revisão (motor novo): as peças que todo site da GBL tem não descontam (cabeçalho, botões, rodapé, localização, faixa de demonstração e barra de agendar)',
    /Não desconte pelas peças que todo site da GBL tem: o cabeçalho, os botões, o rodapé, o cartão de localização, a faixa de demonstração e a barra de agendar ou de pedir\./.test(fim) && fim.includes('cores, fotos e textos diferentes não bastam'));
  const legado = { ...hum, previa: { ...hum.previa, projeto: { ...hum.previa.projeto, criativo: undefined } } };
  check('revisão (sites de hoje): o pedido de sempre (sem a direção criativa e sem os vizinhos, mesmo se vierem)',
    JSON.stringify(revisao.pedido(legado, legado.previa.projeto, qa, caps, { padrao, vizinhos: viz })) === JSON.stringify(revisao.pedido(legado, legado.previa.projeto, qa, caps, { padrao })) &&
    !JSON.stringify(revisao.pedido(legado, legado.previa.projeto, qa, caps, { padrao })).includes('direcao_criativa'));
}

// ─── 7. Na montagem (IA e conferência simuladas) ─────────────────────────────
(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  motor.ligar('odontologia');

  // IA simulada: a direção criativa de uma clínica moderna e a revisão com nota 9 em tudo
  const IA = { v3: 0, melhorias: 0, velho: 0, opts: [], revisoes: [] };
  ia.configurada = () => true;
  ia.preparar = async () => {};
  ia.projetarSite = async (lead) => { IA.velho++; return { projeto: pj.conferir(copia(fx.PROJETO_PIZZARIA), lead, { totalFotos: 0 }).projeto, custo: 0 }; };
  ia.projetarSiteV3 = async (lead, opts = {}) => {
    IA.opts.push(opts);
    if (opts.anterior) IA.melhorias++; else IA.v3++;
    const base = JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name));
    const j = {
      analise: base.analise,
      criativo: {
        direcao: 'moderna', conceito: 'Precisão acolhedora', resumo: 'Uma clínica de bairro com agenda aberta.', porque: 'Atende de segunda a sábado no centro.',
        personalidade: 'direta e gentil', sensacao: 'confiança', modo: 'claro', cor_fundo: '#f7f5f2', cor_texto: '#1b1d1f', cor_marca: '#1f6f78', cor_destaque: '#e0a03a', cor_escura: '#13262a',
        tipografia: '', detalhe: '', elementos: ['geometricas', 'selos'], primeira_dobra: 'dividida', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'numerado',
        botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal', separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos',
        movimento: 'subir', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado', secundario: 'whatsapp',
        plano: [['tratamentos', 'cartoes'], ['clinica', 'lado'], ['momentos', 'linha_tempo'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'dividido'], ['rodape', 'colunas']].map(([secao, desenho]) => ({ secao, desenho, tom: '' })),
        css: IA.css || ''
      },
      // Com fotos, a IA pede a abertura com foto e classifica cada uma (a capa e o lugar de cada foto ficam pela regra
      // das fotos reais)
      fotos: { capa: (opts.fotos || []).length ? 1 : 0, foco: 'centro', itens: (opts.fotos || []).map((f, k) => ({ n: k + 1, uso: 'galeria', alt: `Foto ${k + 1} da clínica` })) },
      textos: base.textos,
      titulos_secoes: []
    };
    const c = pv3.conferirV3(j, lead, { totalFotos: (opts.fotos || []).length });
    if (c.problemas.length) throw new Error(`conferência: ${c.problemas.join(' ')}`);
    return { projeto: c.projeto, bruto: c.bruto, trocas: c.trocas, custo: 0 };
  };
  // Notas 10 e, na conferência abaixo, as evidências da conferência nova: os sites passam no padrão 9,5 (o que segura
  // o site parecido é só a semelhança)
  const notas10 = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 10, motivo: 'Atende ao padrão.', correcao: '' }])), resumo: 'Bom.' };
  ia.revisarSite = async (lead, opts = {}) => { IA.revisoes.push(opts); return { json: copia(notas10), custo: 0 }; };

  // Conferência simulada: devolve a assinatura que o teste escolhe (a lista vai sendo consumida; a última se repete),
  // e, na odontologia, as medições pedidas para a clínica (nenhum problema, a não ser que o teste peça)
  const QA = { chamadas: [], assinaturas: [], vazio: () => false, lotes: [], respostasLote: null, estiloQuebra: null };
  qa.conferir = async (url, { pasta, odonto, assinatura }) => {
    const lead = previa.porSlug(url.split('/p/')[1]);
    const arte = lead.previa.projeto.arte;
    const clin = arte ? `clinica:${(arte.secoes.find(s => s.tipo === 'clinica') || {}).modulo || ''}` : '';
    const estilo = (D.criativoDe(lead.previa.projeto) || {}).css || '';
    QA.chamadas.push({ slug: lead.previa.slug, assinatura: Boolean(assinatura), odonto: Boolean(odonto), clin, dobra: (D.criativoDe(lead.previa.projeto) || {}).primeira_dobra, estilo: Boolean(estilo) });
    fs.mkdirSync(pasta, { recursive: true });
    const medidas = odonto && QA.vazio(clin, QA.chamadas.length) ? { 1440: { vazios: [{ altura: 520, secoes: [clin] }] } } : {};
    const av = QO.avaliar(medidas);
    const tetos = { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 };
    const motivosTeto = {};
    for (const t of av.tetos) { tetos[t.criterio] = Math.min(tetos[t.criterio] ?? 10, t.nota); (motivosTeto[t.criterio] = motivosTeto[t.criterio] || []).push(t.motivo); }
    const a = QA.assinaturas.length > 1 ? QA.assinaturas.shift() : QA.assinaturas[0];
    return {
      disponivel: true, ok: true, erros: [], avisos: av.problemas.map(p => p.texto), tetos, motivosTeto, medidas: {}, interacoes: {}, capturas: [], duracaoMs: 1,
      telas: [360, 390, 430, 768, 1440], testes: [{ nome: 'menu', largura: 390, essencial: true, ok: true }], demonstracao: { ok: true, falta: [] }, textos: { suspeitos: [], secoes: [] },
      ...(odonto ? { odonto: { medidas, problemas: av.problemas, avisos: av.avisos, erro: '' } } : {}),
      ...(assinatura && a ? { assinatura: copia(a) } : {}),
      // O estilo exclusivo medido com e sem ele (src/site/qa-estilo.js): o que o teste disser que ele quebrou
      ...(estilo && QA.estiloQuebra ? { estiloIA: { medido: [360, 768, 1440], quebrou: [...QA.estiloQuebra] } } : {})
    };
  };
  qa.assinaturas = async (lista) => {
    QA.lotes.push(lista.map(x => x.url.split('/p/')[1]));
    return lista.map((x, i) => (QA.respostasLote ? { url: x.url, ...QA.respostasLote(i) } : { url: x.url, assinatura: sig('bb-editorial') }));
  };
  const reiniciar = (assinaturas, vazio = () => false) => {
    Object.assign(IA, { v3: 0, melhorias: 0, velho: 0, opts: [], revisoes: [] });
    Object.assign(QA, { chamadas: [], assinaturas: assinaturas.map(copia), vazio, lotes: [], respostasLote: null });
  };
  const novo = (id, nome) => { const l = { ...copia(fx.CLINICA), id, name: nome, photos: [] }; leads.all().push(l); return l; };
  const historico = (lead, tipo) => (lead.previa.historico || []).filter(h => !tipo || h.tipo === tipo).map(h => h.detalhe);
  // Cada caso sai da lista depois dos testes dele: o seguinte compara só com o site anterior posto de propósito
  const tirar = (lead) => { const i = leads.all().indexOf(lead); if (i >= 0) leads.all().splice(i, 1); };

  // O site anterior: a clínica orgânica do motor novo, com a assinatura medida
  const anterior = caso('organica-colagem');
  anterior.previa.assinatura = sig('organica-colagem-v3teste');
  anterior.previa.situacao = 'publicada';
  leads.all().push(anterior);
  // As capturas dele: a revisão de cada site novo vê a primeira dobra em miniatura
  const { Jimp } = require('jimp');
  const fotos = require('../src/site/fotos');
  const capAnterior = path.join(fotos.pastaDaPrevia(anterior.previa.slug), 'capturas');
  fs.mkdirSync(capAnterior, { recursive: true });
  fs.writeFileSync(path.join(capAnterior, 'computador-topo.jpg'), await new Jimp({ width: 1440, height: 900, color: 0x336699ff }).getBuffer('image/jpeg'));

  // Com as fotos reais (a marca fotos: 2), a clínica sem nenhuma foto fica com a primeira dobra tipográfica. Nos casos
  // a) e b), a lista ao vivo do Google (simulada) traz fotos deitadas publicadas pela própria clínica: a capa é do Google
  // e a correção sem IA pode trocar a primeira dobra entre os desenhos com a foto ao lado
  const fotosGoogle = require('../src/fotos-google');
  const vivoAntes = fotosGoogle.vivo;
  fotosGoogle.vivo = async (placeId) => {
    const l = leads.all().find(x => x.placeId && x.placeId === placeId);
    if (!l) return null;
    return { placeId, fotos: [1, 2, 3, 4].map(n => ({ name: `places/${placeId}/photos/f${n}`, w: 1600, h: 1067, o: 'h', autores: [{ nome: l.name, uri: '' }], denunciar: '', maps: '' })) };
  };
  const comFotosDoGoogle = (l) => { l.placeId = `teste-${l.id}`; return l; };

  // a) Parecido demais na primeira conferência; a correção sem IA deixa diferente: fica a correção, sem a IA
  reiniciar([sig('organica-colagem-v3teste'), sig('urbana-letreiro-v3teste')]);
  const a = comFotosDoGoogle(novo('sem-a', 'Clínica Teste A'));
  await previa.preparar(a, { motivo: 'manual' });
  const ha = historico(a, 'semelhanca');
  const dobras = QA.chamadas.map(c => c.dobra);
  check('montagem: parecido demais → a correção sem IA troca o que pesa e o site é conferido de novo, na mesma reconferência da estrutura (2 conferências, nenhuma melhoria da IA)',
    QA.chamadas.length === 2 && QA.chamadas.every(c => c.assinatura) && dobras[0] !== dobras[1] && IA.v3 === 1 && IA.melhorias === 0, `${JSON.stringify(QA.chamadas)}; v3 ${IA.v3}, melhorias ${IA.melhorias}`);
  check('montagem: o histórico conta em quê ficou parecido, o que trocou e o resultado ("Ajuste sem IA: ... Depois: mais parecido com ...")',
    ha.some(h => new RegExp(`^Parecido demais com o site de ${anterior.name} \\(\\d+%\\) em: .+\\. Ajuste sem IA: primeira dobra: .+\\. Depois: mais parecido com o site de .+ \\(\\d+%\\)\\.$`).test(h)) &&
    ha.some(h => /^Rodada 1: mais parecido com o site de .+ \(\d+%\)\.$/.test(h)), ha.join('\n'));
  check('montagem: fica a versão corrigida, dentro da direção da IA, com a assinatura dela e a comparação guardadas (não parecido)',
    a.previa.projeto.criativo.direcao === 'moderna' && a.previa.projeto.criativo.primeira_dobra === dobras[1] && a.previa.semelhanca && a.previa.semelhanca.parecido === false &&
    a.previa.assinatura && JSON.stringify(a.previa.assinatura['1440'].g) === JSON.stringify(sig('urbana-letreiro-v3teste')['1440'].g) && !('dnaDele' in a.previa.semelhanca),
    JSON.stringify(a.previa.semelhanca));
  check('montagem: o aviso de Aprovar não aparece', !historico(a, 'semelhanca').some(h => /aparece em Aprovar/.test(h)));
  const rev = IA.revisoes[0] || {};
  const mini = (rev.vizinhos || [])[0];
  const dim = mini ? (await Jimp.read(Buffer.from(mini.base64, 'base64'))).bitmap : {};
  check('revisão: recebe a primeira dobra do site anterior mais parecido em miniatura (720 px), sem o nome da outra empresa',
    (rev.vizinhos || []).length === 1 && dim.width === 720 && dim.height === 450 && !mini.legenda.includes(anterior.name) && /^Site anterior 1 \(de outra empresa\)/.test(mini.legenda),
    JSON.stringify((rev.vizinhos || []).map(v => v.legenda)));
  tirar(a);

  // b) Continua parecido depois da correção sem IA: volta a versão anterior; a melhoria da IA recebe o motivo (sem o
  // nome da outra empresa); continua parecido: o site guarda o aviso
  reiniciar([sig('organica-colagem-v3teste')]);
  const b = comFotosDoGoogle(novo('sem-b', 'Clínica Teste B'));
  await previa.preparar(b, { motivo: 'manual' });
  const hb = historico(b, 'semelhanca');
  const pedido = IA.opts.find(o => o.anterior) || {};
  check('montagem: a correção sem IA que não ficou melhor volta atrás ("não ficou melhor; ficou a versão anterior")',
    hb.some(h => /^Parecido demais com o site de .+\. O ajuste sem IA \(primeira dobra: .+\) não ficou melhor; ficou a versão anterior\.$/.test(h)) && QA.chamadas[1].dobra !== QA.chamadas[0].dobra,
    hb.join('\n'));
  check('montagem: depois, a melhoria da IA recebe "parecido demais" com em quê e a direção do site anterior, sem o nome dele',
    IA.melhorias === 1 && /^<semelhanca>\n[\s\S]+<\/semelhanca>$/.test(pedido.parecido || '') && !String(pedido.parecido).includes(anterior.name) &&
    (pedido.problemas || []).some(p => /^O site ficou parecido demais com um site anterior da GBL \(\d+%\)/.test(p)) && !(pedido.problemas || []).some(p => p.includes(anterior.name)),
    JSON.stringify({ parecido: pedido.parecido, problemas: pedido.problemas }));
  check('montagem: continua parecido: o site guarda o aviso (Aprovar e o envio automático usam) e o histórico diz que não sai sozinho',
    QA.chamadas.length === 3 && b.previa.semelhanca && b.previa.semelhanca.parecido === true && b.previa.semelhanca.nome === anterior.name &&
    hb.some(h => /^Ficou parecido demais com o site de .+\. O site aparece em Aprovar com o aviso e não sai sozinho pelo envio automático\.$/.test(h)),
    `${QA.chamadas.length}; ${JSON.stringify(b.previa.semelhanca)}`);
  const inf = previa.info(b);
  check('ficha: a direção criativa (o conceito, a paleta, as fontes, a primeira dobra e a ordem) e o site mais parecido, com o link dele',
    inf.criativo && inf.criativo.direcao === F.DIRECOES[b.previa.projeto.criativo.direcao].nome && inf.criativo.conceito && inf.criativo.paleta.cores.length >= 2 &&
    inf.criativo.paleta.cores.every(c => /^#[0-9a-f]{6}$/.test(c)) && inf.criativo.fontes && inf.criativo.primeiraDobra && !/_/.test(inf.criativo.ordem.join()) && inf.criativo.ordem.length >= 5 &&
    inf.semelhanca && inf.semelhanca.parecido === true && inf.semelhanca.nome === anterior.name && inf.semelhanca.url === previa.urlDe(anterior) && inf.semelhanca.pct >= 63,
    JSON.stringify({ c: inf.criativo, s: inf.semelhanca }));
  check('ficha: os desenhos da ordem com os nomes em português (sem o id do DNA) e as fontes com os nomes das famílias',
    inf.criativo.ordem.every(o => /^.+ \((?:[a-zà-ú ]+)\)$/.test(o)) && !/\((?:cartao|cartoes|acordeao|indice|tipografico|linha tempo|faixa cor)\)/.test(inf.criativo.ordem.join()) &&
    / \(.+ e .+\)$/.test(inf.criativo.fontes), JSON.stringify({ o: inf.criativo.ordem, f: inf.criativo.fontes }));
  const D2 = require('../src/site/criativo/dna');
  check('o estilo de hoje não repete o conceito quando ele é o próprio nome da direção (sem IA)',
    D2.estiloLegado('humanizada', 'odontologia', {}, 'Estética humanizada') === 'Acolhedora · Estética humanizada' &&
    D2.estiloLegado('humanizada', 'odontologia', {}, 'Casa de bairro') === 'Acolhedora · Estética humanizada: Casa de bairro');
  check('ficha: os sites de hoje não têm a direção criativa', !('criativo' in previa.info(anterior.previa ? { ...anterior, previa: { ...anterior.previa, projeto: { ...anterior.previa.projeto, criativo: undefined } } } : anterior)));
  // O envio automático sem "aprovar antes": o site parecido demais não sai sozinho; o mesmo site sem o aviso sai
  const autosend = require('../src/autosend');
  const storage = require('../src/storage');
  const st = storage.read('settings', {});
  st.aprovarAntes = false;
  storage.save('settings');
  const prontaAntes = ia.pronta;
  ia.pronta = (l) => (l && l.ia && l.ia.mensagem) || null;
  Object.assign(b, { status: 'novo', ia: { mensagem: 'Mensagem de teste.' } });
  Object.assign(b.previa, { situacao: 'publicada', validadaEm: new Date().toISOString() });
  const sai = autosend.podeEnviar(b);
  b.previa.semelhanca.parecido = false;
  const saiSemAviso = autosend.podeEnviar(b);
  b.previa.semelhanca.parecido = true;
  check('envio automático: o site parecido demais não sai sozinho (o mesmo site sem o aviso sai)', previa.parecidaDemais(b) && !sai && saiSemAviso, `${sai} ${saiSemAviso}`);
  delete st.aprovarAntes;
  storage.save('settings');
  ia.pronta = prontaAntes;
  tirar(b);
  fotosGoogle.vivo = vivoAntes;

  // c) Não parecido, mas com espaço vazio: a correção da estrutura que deixaria o site parecido com um anterior volta atrás
  reiniciar([sig('urbana-letreiro-v3teste'), sig('organica-colagem-v3teste'), sig('urbana-letreiro-v3teste')], (clin, n) => n === 1);
  const c = novo('sem-c', 'Clínica Teste C');
  await previa.preparar(c, { motivo: 'manual' });
  check('montagem: a correção da estrutura que deixaria o site parecido com um anterior não fica (um site que não era parecido não pode ficar parecido)',
    QA.chamadas.length >= 2 && QA.chamadas[1].clin !== QA.chamadas[0].clin && (c.previa.projeto.arte.secoes.find(s => s.tipo === 'clinica') || {}).modulo === QA.chamadas[0].clin.split(':')[1] &&
    historico(c, 'estrutura').some(h => /não mediu melhor; ficou a anterior/.test(h)) && c.previa.semelhanca && c.previa.semelhanca.parecido === false,
    `${JSON.stringify(QA.chamadas)}\n${historico(c).join('\n')}`);
  const dnaC = D.criativoDe(c.previa.projeto) || {};
  check('montagem: a clínica sem nenhuma foto (nem autorizada, nem do Google) tem a marca das fotos reais e a primeira dobra tipográfica, sem foto de banco',
    dnaC.fotos === 2 && dnaC.primeira_dobra === 'tipografica' && (c.previa.fotos || []).length === 0 && QA.chamadas.every(x => x.dobra === 'tipografica'),
    JSON.stringify({ fotos: dnaC.fotos, dobra: dnaC.primeira_dobra, n: (c.previa.fotos || []).length }));
  tirar(c);

  // d) Os sites anteriores sem assinatura ganham a deles, os mais novos primeiro, até 4 por site novo
  const agora = Date.now();
  const velhos = [];
  for (let i = 0; i < 6; i++) {
    const l = { ...copia(fx.CLINICA), id: `velho-${i}`, name: `Clínica Antiga ${i}`, photos: [] };
    l.previa = { versao: 2, slug: `velho-${i}-abc123`, projeto: copia(anterior.previa.projeto), criadaEm: new Date(agora - (i + 1) * 60000).toISOString(), expiraEm: new Date(agora + 86400000).toISOString(), situacao: 'publicada', fotos: [] };
    velhos.push(l);
    leads.all().push(l);
  }
  velhos[5].previa.expiraEm = new Date(agora - 1000).toISOString(); // vencida: não abre mais
  reiniciar([sig('urbana-letreiro-v3teste')]);
  QA.respostasLote = (i) => (i === 2 ? { erro: 'a página respondeu 410' } : i === 3 ? { erro: 'sem navegador' } : { assinatura: sig('bb-editorial') });
  const d = novo('sem-d', 'Clínica Teste D');
  await previa.preparar(d, { motivo: 'manual' });
  check('assinaturas que faltam: um lote com as 4 mais novas sem assinatura (antes da comparação)',
    QA.lotes.length === 1 && QA.lotes[0].join() === velhos.slice(0, 4).map(l => l.previa.slug).join(), JSON.stringify(QA.lotes));
  check('assinaturas que faltam: as medidas ficam guardadas; a página que não abriu é marcada (não tenta de novo); sem navegador, tenta depois',
    velhos[0].previa.assinatura && velhos[1].previa.assinatura && !velhos[2].previa.assinatura && velhos[2].previa.assinaturaFalhou && !velhos[3].previa.assinatura && !velhos[3].previa.assinaturaFalhou,
    velhos.map(l => `${l.id}: ${Boolean(l.previa.assinatura)}/${Boolean(l.previa.assinaturaFalhou)}`).join(' '));
  reiniciar([sig('urbana-letreiro-v3teste')]);
  const e = novo('sem-e', 'Clínica Teste E');
  await previa.preparar(e, { motivo: 'manual' });
  check('assinaturas que faltam: no site seguinte, a que ficou sem navegador e a próxima (a vencida e a marcada ficam de fora)',
    QA.lotes.length === 1 && QA.lotes[0].join() === [velhos[3], velhos[4]].map(l => l.previa.slug).join(), JSON.stringify(QA.lotes));

  // e) Os sites de hoje (motor novo desligado no nicho, aqui a pizzaria): só guardam a assinatura, sem comparação e
  // sem lote
  reiniciar([sig('pz-dividida')]);
  const pz = { ...copia(fx.PIZZARIA), id: 'sem-pizza', name: 'Pizzaria Teste', photos: [] };
  leads.all().push(pz);
  const pizzariaLigada = motor.LIGADOS.has('pizzaria');
  motor.ligar('pizzaria', false);
  try { await previa.preparar(pz, { motivo: 'manual' }); } finally { motor.ligar('pizzaria', pizzariaLigada); }
  check('sites de hoje: a assinatura fica guardada (para a comparação dos sites novos), sem comparação, sem correção e sem lote',
    IA.velho === 1 && IA.v3 === 0 && QA.chamadas.length === 1 && pz.previa.assinatura && !pz.previa.semelhanca && !pz.previa.projeto.criativo && QA.lotes.length === 0 &&
    !historico(pz, 'semelhanca').length, `${JSON.stringify(QA.chamadas)}; ${JSON.stringify(pz.previa.semelhanca)}`);

  // f) O estilo exclusivo da IA que quebrou a página na conferência (selo escondido, contraste, rolagem...): sai do
  // projeto, o histórico registra o motivo e a página é conferida de novo sem ele
  motor.ligar('odontologia');
  for (const l of [d, e, pz, ...velhos]) tirar(l); // só o site anterior posto de propósito fica na comparação
  reiniciar([sig('urbana-letreiro-v3teste')]);
  IA.css = '.c-h2{letter-spacing:.02em}';
  QA.estiloQuebra = ['o selo "Imagem ilustrativa" ficou escondido no celular', 'contraste baixo (h2 "Cuidado" 2,1:1) no computador'];
  const f = novo('sem-f', 'Clínica Teste F');
  await previa.preparar(f, { motivo: 'manual' });
  const dnaF = D.criativoDe(f.previa.projeto) || {};
  check('estilo exclusivo que quebra a página: sai do projeto (com o motivo guardado), o histórico conta e a página é conferida de novo sem ele',
    QA.chamadas.length === 2 && QA.chamadas[0].estilo && !QA.chamadas[1].estilo && QA.chamadas.every(c => c.slug === f.previa.slug && c.assinatura) && dnaF.css === '' &&
    (dnaF.estiloTirado || []).join('|') === QA.estiloQuebra.join('|') && dnaF.direcao === 'moderna' && !previa.css(f).includes('--gbl-ia') &&
    historico(f, 'estilo_ia').length === 1 && historico(f, 'estilo_ia')[0] === `O estilo exclusivo da IA saiu do site: ${QA.estiloQuebra.join('; ')}. A página foi conferida de novo sem ele.`,
    `${JSON.stringify(QA.chamadas)}; ${JSON.stringify(dnaF.estiloTirado)}; ${historico(f, 'estilo_ia').join(' / ')}`);
  tirar(f);
  reiniciar([sig('urbana-letreiro-v3teste')]);
  QA.estiloQuebra = [];
  const g = novo('sem-g', 'Clínica Teste G');
  await previa.preparar(g, { motivo: 'manual' });
  const dnaG = D.criativoDe(g.previa.projeto) || {};
  check('estilo exclusivo que não quebra nada: fica no site, sem conferência a mais e sem registro',
    QA.chamadas.length === 1 && QA.chamadas[0].estilo && /letter-spacing:\.02em/.test(dnaG.css || '') && !dnaG.estiloTirado && previa.css(g).includes('@supports (--gbl-ia: 1)') && !historico(g, 'estilo_ia').length,
    `${JSON.stringify(QA.chamadas)}; ${dnaG.css}`);
  tirar(g);
  // Quebrou e o site ficou parecido demais (vai para a melhoria da IA): a melhoria sabe que o estilo saiu e por quê,
  // e o estilo novo dela também é conferido (e sai de novo, se quebrar)
  reiniciar([sig('organica-colagem-v3teste')]);
  QA.estiloQuebra = ['o botão principal ficou transparente no celular'];
  const h = novo('sem-h', 'Clínica Teste H');
  await previa.preparar(h, { motivo: 'manual' });
  const pedidoH = IA.opts.find(o => o.anterior) || {};
  const comEstilo = QA.chamadas.filter(c => c.estilo).length;
  check('estilo exclusivo que quebra + melhoria da IA: o pedido de melhoria leva o motivo, e o estilo novo da melhoria também é conferido e sai',
    IA.melhorias === 1 && (pedidoH.problemas || []).some(p => p === 'O estilo exclusivo (css) desta versão saiu porque quebrou a página: o botão principal ficou transparente no celular. Se escrever outro, não mexa na visibilidade, no tamanho, na posição nem no contraste dos textos, dos avisos e dos botões.') &&
    comEstilo === 2 && QA.chamadas[0].estilo && !QA.chamadas[QA.chamadas.length - 1].estilo && (D.criativoDe(h.previa.projeto) || {}).css === '' && historico(h, 'estilo_ia').length === 2,
    `${IA.melhorias}; ${JSON.stringify(pedidoH.problemas)}; ${JSON.stringify(QA.chamadas.map(c => c.estilo))}`);
  tirar(h);
  IA.css = '';
  QA.estiloQuebra = null;

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
