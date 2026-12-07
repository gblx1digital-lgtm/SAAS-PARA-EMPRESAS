/**
 * Testes do criador e das peças revistas da metodologia nova de qualidade (sem navegador e sem IA de verdade):
 * 1. As instruções do criador (src/site/criativo/prompt.js): o padrão de qualidade (os 10 critérios, 9,5 e nenhum
 *    abaixo de 9, as larguras do celular), celular primeiro, abertura com impacto, nome e cidade sem repetição, o que a
 *    conferência olha em cada nicho (sem falar de avaliações no guia da pizzaria) e a abertura tipográfica com a
 *    ilustração;
 * 2. A marca das peças revistas (dna.pecas): os sites novos nascem com ela; o CSS das peças (src/site/criativo-pecas.css)
 *    só entra com ela; os sites feitos antes (sem a marca) ficam iguais;
 * 3. A ilustração da abertura tipográfica (src/site/criativo/arte.js): um desenho por nicho, decorativo (aria-hidden,
 *    sem texto, sem estilo em linha), o grafismo da direção ao fundo, o mesmo desenho para a mesma empresa; só na dobra
 *    tipográfica, só com a marca e só nos nichos com desenho; a página monta o painel antes do texto;
 * 4. O corretor: o site corrigido ganha a marca (como a foto do celular), registrada à parte; sem o pedido, a marca não
 *    muda, e uma mudança dela sem aviso aparece como mudança fora do pedido;
 * 5. Os componentes revistos pela calibração dos 28 sites de teste (só com a marca): as fotos da galeria da odontologia
 *    no tamanho da moldura de cada uma, o "sobre" com valores com a foto numa faixa embaixo das duas colunas e as regras
 *    do CSS das peças (galerias sem buraco, equipe em lista na largura toda, linha do tempo com os passos lado a lado
 *    e o cartão da panorâmica dentro da tela no celular), a foto do "sobre" em colagem no tamanho da moldura em pé e o
 *    mosaico dos tratamentos (o arquivo pela posição de cada foto e a linha sem a altura da foto em pé), o convite dividido com o
 *    texto acompanhando o formulário, a tabela sem botões em duas colunas, o cabeçalho "lateral" com o rótulo em cima
 *    do título dentro de uma coluna e a fonte do texto pré-carregada (a abertura não pula ao carregar); sem a marca, o
 *    HTML de antes.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-criador-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const PR = require('../src/site/criativo/prompt');
const RV = require('../src/site/revisao');
const AV = require('../src/site/avaliacao');
const D = require('../src/site/criativo/dna');
const tokens = require('../src/site/criativo/tokens');
const AR = require('../src/site/criativo/arte');
const KP = require('../src/site/criativo/pagina');
const C = require('../src/site/criativo/correcao');
const OD = require('./fixtures/criativo-casos');
const BB = require('./fixtures/criativo-casos-barbearia');
const PZ = require('./fixtures/criativo-casos-pizzaria');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const R = { fonteCss: (a) => `/fontes/${a}` };
/** O lead de teste de um nicho (fixtures), com o DNA mexido por extra (sem a marca: { pecas: undefined }). */
function leadCom(fx, id, extra = {}) {
  const { lead } = fx.leadDe(fx.CASOS.find(c => c.id === id));
  const l = copia(lead);
  Object.assign(l.previa.projeto.criativo, extra);
  for (const [k, v] of Object.entries(extra)) if (v === undefined) delete l.previa.projeto.criativo[k];
  return l;
}
const PECAS_CSS = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'criativo-pecas.css'), 'utf8');

// ─── 1. As instruções do criador ─────────────────────────────────────────────
console.log('\n1. As instruções do criador (src/site/criativo/prompt.js)');
const S = PR.SISTEMA_V3;
check('1. o padrão de qualidade: média 9,5 ou mais e nenhum critério abaixo de 9, avaliado no navegador em 360, 390 e 430 px, no tablet e no computador',
  /## Padrão de qualidade/.test(S) && /média 9,5 ou mais e nenhum critério abaixo de 9/.test(S) && /360, 390 e 430 px/.test(S) && /tablet/.test(S) && /computador/.test(S));
check('1. os 10 critérios da conferência, com os nomes de hoje (src/site/revisao.js)',
  RV.CRITERIOS.length === 10 && RV.CRITERIOS.every(c => S.toLowerCase().includes(c.nome.toLowerCase())), RV.CRITERIOS.map(c => c.nome).join(', '));
check('1. celular primeiro: o título da abertura em até 4 linhas, o botão principal inteiro na primeira tela e nada importante só no computador',
  /Celular primeiro/.test(S) && /até 4 linhas/.test(S) && /botão principal inteiro na primeira tela/.test(S) && /nada importante só no computador/.test(S));
check('1. abertura com impacto (nunca só texto e cartõezinhos) e nome e cidade sem repetição',
  /Abertura com impacto/.test(S) && /Nunca uma abertura só com texto e cartõezinhos/.test(S) && /Nome e cidade sem repetição/.test(S) && /no máximo 2 vezes/.test(S));
check('1. a dobra "tipografica" fala da ilustração do ramo desenhada pelo sistema (nunca uma foto)',
  /"tipografica": sem foto da empresa: o título grande ao lado de um painel com uma ilustração do ramo/.test(S) && /nunca uma foto/.test(S));
for (const nicho of ['odontologia', 'barbearia', 'pizzaria']) {
  const G = PR.GUIAS_V3[nicho];
  const olha = AV.NICHOS[nicho].replace(/^[^:]+:\s*/, '');
  check(`1. o guia de ${nicho} diz o que a conferência de qualidade olha neste nicho (o mesmo texto do avaliador)`,
    G.includes('O que a conferência de qualidade olha neste nicho') && G.includes(olha), olha);
}
check('1. o guia da pizzaria continua sem falar de avaliações, agendamento ou tratamentos', !/avalia|agend|tratamento/i.test(PR.GUIAS_V3.pizzaria));
check('1. o pedido de cada nicho leva as instruções e o guia', ['odontologia', 'barbearia', 'pizzaria'].every(n => PR.sistemaV3(n)[0] === S && PR.sistemaV3(n)[1] === PR.GUIAS_V3[n]));

// ─── 2. A marca das peças revistas ───────────────────────────────────────────
console.log('\n2. A marca das peças revistas (dna.pecas)');
const casoTipo = OD.CASOS.find(c => c.id === 'minimalista-tipografica');
const { dna: novo } = D.normalizar(copia(casoTipo.bruto), {});
check('2. os sites novos nascem com a marca (a versão de hoje das peças)', novo.pecas === tokens.VERSAO_PECAS && tokens.VERSAO_PECAS === 2, String(novo.pecas));
const comMarca = leadCom(PZ, 'minimalista-tipografica');
const semMarca = leadCom(PZ, 'minimalista-tipografica', { pecas: undefined });
const cssCom = KP.css(comMarca, { r: R });
const cssSem = KP.css(semMarca, { r: R });
check('2. o CSS das peças entra só com a marca', cssCom.includes(PECAS_CSS) && !cssSem.includes('c-dobra-arte') && !cssSem.includes(PECAS_CSS.slice(0, 200)));
check('2. sem a marca, o CSS é o de antes (o resto é idêntico: só o arquivo das peças a mais)', cssCom.replace(PECAS_CSS, '') === cssSem);
check('2. uma marca de versão mais antiga não leva as peças', !KP.css(leadCom(PZ, 'minimalista-tipografica', { pecas: 1 }), { r: R }).includes('c-dobra-arte'));
/** Os seletores de um CSS (separados pelas vírgulas de fora dos parênteses), sem os @media. */
function seletores(css) {
  const lista = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].map(m => m[1].trim()).filter(s => !s.startsWith('@'));
  return lista.flatMap((s) => {
    const partes = [];
    let nivel = 0;
    let atual = '';
    for (const ch of s) {
      if (ch === '(') nivel++;
      if (ch === ')') nivel--;
      if (ch === ',' && nivel === 0) { partes.push(atual.trim()); atual = ''; } else atual += ch;
    }
    return [...partes, atual.trim()];
  });
}
const selPecas = seletores(PECAS_CSS);
check('2. o CSS das peças só vale nas páginas novas (todo seletor começa em html.v3 ou .js.v3)',
  selPecas.length > 15 && selPecas.every(s => /^(html\.v3|\.js\.v3)[\s.:]/.test(s)), selPecas.filter(s => !/^(html\.v3|\.js\.v3)[\s.:]/.test(s)).join(' | '));
check('2. a animação da ilustração respeita o movimento reduzido (usa a entrada de sempre, desligada pela regra global) e não roda com "sem movimento"',
  /\.js\.v3:not\(\.mov-nenhum\) \.c-arte-obj \{ animation: c-aparecer/.test(PECAS_CSS) && !/@keyframes/.test(PECAS_CSS));

// ─── 3. A ilustração da abertura tipográfica ─────────────────────────────────
console.log('\n3. A ilustração da abertura tipográfica (src/site/criativo/arte.js)');
for (const [fx, nicho] of [[OD, 'odontologia'], [BB, 'barbearia'], [PZ, 'pizzaria']]) {
  const l = leadCom(fx, 'minimalista-tipografica');
  const dna = l.previa.projeto.criativo;
  const html = KP.pagina(l, { ehDemo: true });
  const arte = (html.match(/<div class="c-dobra-arte[\s\S]*?<\/svg>\s*<\/div>/) || [''])[0];
  check(`3. ${nicho}: a página com a marca monta o painel da ilustração antes do texto da dobra tipográfica`,
    arte && html.includes(`class="c-wrap c-dobra-tipo c-com-arte"`) && html.indexOf('c-dobra-arte') < html.indexOf('id="hero-tit"') && arte.includes(`c-arte-${nicho}`), html.slice(html.indexOf('c-dobra-tipo'), html.indexOf('c-dobra-tipo') + 120));
  check(`3. ${nicho}: decorativa e dentro da política de segurança (aria-hidden, sem texto, sem estilo em linha, sem script nem imagem de fora)`,
    /^<div class="c-dobra-arte[^"]*" aria-hidden="true">/.test(arte) && /<svg viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" focusable="false">/.test(arte)
    && !/style=|<script|<image|href=|<text/i.test(arte) && !arte.replace(/<[^>]+>/g, '').trim());
  const html2 = KP.pagina(leadCom(fx, 'minimalista-tipografica'), { ehDemo: true });
  check(`3. ${nicho}: a mesma empresa dá sempre o mesmo desenho`, html2 === html);
  const htmlSem = KP.pagina(leadCom(fx, 'minimalista-tipografica', { pecas: undefined }), { ehDemo: true });
  check(`3. ${nicho}: sem a marca, nada da ilustração (a dobra como antes)`, !htmlSem.includes('c-dobra-arte') && !htmlSem.includes('c-com-arte') && htmlSem.includes('class="c-wrap c-dobra-tipo"'));
  check(`3. ${nicho}: o desenho tem o objeto principal e os complementos das laterais (estes só aparecem no painel deitado)`,
    /<g class="c-arte-lados">[\s\S]+<\/g>/.test(arte) && /<g class="c-arte-obj"><g class="c-arte-pos"><g transform="rotate\((-10|-5|0|5|10) 320 200\)">/.test(arte) && AR.temArte(dna, 'tipografica'));
}
const dnaPz = leadCom(PZ, 'minimalista-tipografica').previa.projeto.criativo;
check('3. só na dobra tipográfica: com outra primeira dobra, nada', AR.daDobra(dnaPz, 'x', 'ponta') === '' && AR.daDobra({ ...dnaPz, primeira_dobra: 'ponta' }, 'x') === '');
check('3. só com a marca e só nos nichos com desenho', AR.daDobra({ ...dnaPz, pecas: undefined }, 'x', 'tipografica') === '' && AR.daDobra({ ...dnaPz, nicho: 'outro' }, 'x', 'tipografica') === '' && AR.daDobra(null, 'x', 'tipografica') === '');
const naoTipo = leadCom(PZ, 'imersiva-ponta');
check('3. um site novo com outra primeira dobra não ganha a ilustração', naoTipo.previa.projeto.criativo.pecas === 2 && !KP.pagina(naoTipo, { ehDemo: true }).includes('c-dobra-arte'));
check('3. o grafismo do fundo segue o primeiro elemento da direção que tem desenho (sem nenhum: o círculo suave)',
  AR.fundoDe({ elementos: ['molduras', 'selos'] }) === 'molduras' && AR.fundoDe({ elementos: ['textura', 'diagonais'] }) === 'diagonais' && AR.fundoDe({ elementos: ['textura', 'sublinhado'] }) === 'nenhum' && AR.fundoDe({}) === 'nenhum'
  && AR.daDobra({ ...dnaPz, elementos: ['grade'] }, 'x', 'tipografica').includes('c-arte-f-grade') && AR.daDobra({ ...dnaPz, elementos: ['grade'] }, 'x', 'tipografica').includes('fill="url(#c-arte-padrao)"'));
const angulos = new Set(Array.from({ length: 40 }, (_, i) => (AR.daDobra(dnaPz, `empresa-${i}`, 'tipografica').match(/rotate\((-?\d+) 320 200\)/) || [])[1]));
check('3. empresas diferentes ganham ângulos diferentes do desenho', angulos.size >= 3 && !angulos.has(undefined), [...angulos].join(' '));
check('3. as cores vêm do site pelas classes (o par botão e texto do botão, com contraste garantido; o acento e o destaque)',
  /\.c-dobra-arte \{[^}]*background: var\(--t-btn\)/.test(PECAS_CSS) && /\.c-arte-tf \{[^}]*stroke: var\(--t-sobre-btn\)/.test(PECAS_CSS) && /\.c-arte-ac \{ fill: var\(--t-acento\)/.test(PECAS_CSS) && /\.c-arte-de \{ fill: var\(--t-destaque\)/.test(PECAS_CSS)
  && !/(fill|stroke)="#/.test(Object.keys(AR.DESENHOS).map(n => AR.daDobra({ ...dnaPz, nicho: n }, 'x', 'tipografica')).join('')));

// ─── 4. O corretor ───────────────────────────────────────────────────────────
console.log('\n4. O corretor (src/site/criativo/correcao.js)');
const lC = leadCom(PZ, 'minimalista-tipografica');
const pSem = copia(lC.previa.projeto);
delete pSem.criativo.pecas;
const op = { tipo: 'celular', alvo: '', campo: 'titulo', valor: 'menor', criterio: 'mobile', motivo: 'O título quebra em 5 linhas em 360 px (C1).' };
const rComp = C.aplicar(lC, pSem, [op], { componentes: true });
check('4. o site corrigido ganha as peças revistas (a marca), registradas à parte e não como mudança fora do pedido',
  rComp.projeto && D.criativoDe(rComp.projeto).pecas === 2 && rComp.atualizacoes.some(a => /peças revistas/.test(a)) && rComp.fora.length === 0 && !pSem.criativo.pecas,
  JSON.stringify({ at: rComp.atualizacoes, fora: rComp.fora }));
const rSem = C.aplicar(lC, pSem, [op], {});
check('4. sem o pedido das peças de hoje, a marca não muda', rSem.projeto && !D.criativoDe(rSem.projeto).pecas && !rSem.atualizacoes.length);
const pCom = { ...pSem, criativo: { ...pSem.criativo, pecas: 2 } };
check('4. a marca mudada sem aviso aparece como mudança fora do pedido; declarada, não',
  C.mudancasFora(pSem, pCom, new Set()).includes('peças revistas') && !C.mudancasFora(pSem, pCom, new Set(['pecas'])).includes('peças revistas') && !C.mudancasFora(pSem, copia(pSem), new Set()).length,
  JSON.stringify(C.mudancasFora(pSem, pCom, new Set())));
const rJa = C.aplicar(lC, lC.previa.projeto, [op], { componentes: true });
check('4. um site que já tem a marca não ganha atualização repetida', rJa.projeto && !rJa.atualizacoes.some(x => /peças revistas/.test(x)));

// ─── 5. Os componentes revistos ──────────────────────────────────────────────
console.log('\n5. Os componentes revistos (src/site/criativo-pecas.css e o HTML que muda junto)');
const BBA = require('../src/site/criativo/barbearia');
/** As fotos da galeria de uma página: o sizes e a proporção de cada uma (pelo width e height da imagem). */
function fotosDaGaleria(html) {
  const ul = (html.match(/<ul class="c-gal-(tira|mosaico|grade)[\s\S]*?<\/ul>/) || [''])[0];
  return [...ul.matchAll(/<img[^>]*?>/g)].map(m => ({ sizes: (m[0].match(/sizes="([^"]+)"/) || [])[1], w: Number((m[0].match(/width="(\d+)"/) || [])[1]), h: Number((m[0].match(/height="(\d+)"/) || [])[1]) }));
}
for (const [id, desenho, comum] of [['luxo-ponta', 'tira', () => '(min-width: 960px) 24vw, 70vw'], ['editorial-revista', 'mosaico', (i) => (i % 6 === 0 ? '(min-width: 960px) 50vw, 100vw' : '(min-width: 960px) 25vw, 50vw')]]) {
  const com = fotosDaGaleria(KP.pagina(leadCom(OD, id), { ehDemo: true }));
  const sem = fotosDaGaleria(KP.pagina(leadCom(OD, id, { pecas: undefined }), { ehDemo: true }));
  check(`5. odontologia (galeria ${desenho}): com a marca, cada foto no tamanho da moldura dela (como na barbearia e na pizzaria)`,
    com.length >= 3 && com.every((f, i) => f.w > 0 && f.sizes === BBA.sizesDaGaleria(desenho, i, com.length, f)), JSON.stringify(com.slice(0, 2)));
  check(`5. odontologia (galeria ${desenho}): sem a marca, o tamanho comum de antes`, sem.length === com.length && sem.every((f, i) => f.sizes === comum(i)), JSON.stringify(sem.slice(0, 2)));
}
for (const [fx, nicho, id] of [[OD, 'odontologia', 'tecnologica-assimetrica'], [OD, 'odontologia', 'institucional-assimetrica']]) {
  const html = KP.pagina(leadCom(fx, id), { ehDemo: true });
  const bloco = (html.match(/<div class="c-sobre-val[\s\S]*?<\/section>/) || [''])[0];
  const txt = (bloco.match(/<div class="c-sobre-txt">[\s\S]*?<\/div>\s*<figure/) || [''])[0];
  check(`5. ${nicho} (${id}): o "sobre" com valores põe a foto fora da coluna do texto, entre o texto e os valores (a faixa larga no computador)`,
    bloco.startsWith('<div class="c-sobre-val c-sobre-val--faixa">') && txt && !txt.includes('c-sobre-foto') && /<figure class="c-foto[^"]* c-sobre-foto c-sobre-val-foto rv">/.test(bloco)
    && bloco.indexOf('c-sobre-val-foto') < bloco.indexOf('c-valores') && /sizes="\(min-width: 960px\) 90vw, 100vw"/.test(bloco), bloco.slice(0, 300));
  const htmlSem = KP.pagina(leadCom(fx, id, { pecas: undefined }), { ehDemo: true });
  check(`5. ${nicho} (${id}): sem a marca, o "sobre" com valores de antes (a foto embaixo do texto)`,
    htmlSem.includes('<div class="c-sobre-val">') && htmlSem.includes('c-sobre-foto c-sobre-foto-baixa rv') && !htmlSem.includes('c-sobre-val-foto'));
}
const CSS_PECAS = PECAS_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
check('5. as galerias no computador: a faixa de 3 fotos ocupa a linha e a primeira foto do mosaico volta a ser a grande (sem buracos)',
  /html\.v3 \.c-gal-tira\.n3 \.c-gal-item \{ flex: 1 1 0; \}/.test(CSS_PECAS) && /html\.v3 \.c-gal-mosaico \.c-gal-item\.c-gal-1:first-child \{ grid-column: span 2; grid-row: span 2; \}/.test(CSS_PECAS));
check('5. a equipe em lista no computador: nome e cargo, descrição e botão lado a lado; a coluna da foto só quando tem foto',
  /html\.v3 \.c-eq-lista \.c-membro-corpo \{ display: grid;/.test(CSS_PECAS) && /html\.v3 \.c-eq-lista \.c-membro:has\(> \.c-membro-foto\) \{ grid-template-columns: 72px minmax\(0, 1fr\) 132px; \}/.test(CSS_PECAS));
check('5. o "sobre" com valores: a faixa da foto embaixo das duas colunas no computador',
  /html\.v3 \.c-sobre-val--faixa \{ grid-template-areas: "txt val" "foto foto";/.test(CSS_PECAS) && /html\.v3 \.c-sobre-val--faixa > \.c-sobre-val-foto \{ grid-area: foto;/.test(CSS_PECAS));
check('5. a linha do tempo no computador com os passos lado a lado, ligados por uma linha, e o botão no centro',
  /html\.v3 \.c-tempo \{ --c-tempo-vao: [^;]+; display: grid; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/.test(CSS_PECAS) &&
  CSS_PECAS.includes('html.v3 .c-tempo::before { display: none; }') && /html\.v3 \.c-tempo li:not\(:last-child\)::after \{ content: "";/.test(CSS_PECAS) &&
  !/\.c-tempo > li:nth-child\(\d+\) \{ grid-row/.test(CSS_PECAS) && CSS_PECAS.includes('html.v3 .c-processo--linha_tempo .c-sec-acoes { justify-content: center; }'));
check('5. o cabeçalho "lateral" dentro de uma coluna (as dúvidas, o processo numerado): o rótulo em cima do título no computador',
  /html\.v3\.st-lateral :is\(\.c-duv-lado, \.c-proc-lado\) \.c-cab:not\(\.c-cab-centro\) \.c-cab-in \{ display: block; \}/.test(CSS_PECAS) &&
  /html\.v3 :is\(\.c-duv-lado, \.c-proc-lado\) \.c-cab:not\(\.c-cab-centro\) \.c-cab-in \{ margin-left: 0; \}/.test(CSS_PECAS) &&
  /html\.v3\.st-lateral :is\(\.c-duv-lado, \.c-proc-lado\) \.c-cab:not\(\.c-cab-centro\) \.c-rot \{ max-width: 200px; margin: 0 0 18px; \}/.test(CSS_PECAS));
check('5. a panorâmica no celular: o cartão dos próximos horários na largura que sobra (sem passar da tela em 360 px)', /@media \(max-width: 959px\) \{\s*html\.v3 \.c-dobra-pan > \.c-mini \{ width: auto; \}/.test(CSS_PECAS));
// A fonte do texto pré-carregada com a marca: os selos e os botões da primeira dobra na fonte certa desde o começo (sem
// ela, a linha dos selos quebrava na fonte reserva, mais larga, e a abertura pulava ao carregar); sem a marca, as de antes
const FT = require('../src/site/criativo/fontes');
const fontesPre = (html) => [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)].map(m => m[1].split('/').pop());
for (const [fx, nicho, id] of [[OD, 'odontologia', 'fotografica-panoramica'], [BB, 'barbearia', 'industrial-panoramica'], [PZ, 'pizzaria', 'urbana-letreiro']]) {
  const l = leadCom(fx, id);
  const dna = l.previa.projeto.criativo;
  const texto = FT.fontesDe(dna.tipografia, dna.detalhe, '').texto.split('/').pop();
  const com = fontesPre(KP.pagina(l, { ehDemo: true }));
  const sem = fontesPre(KP.pagina(leadCom(fx, id, { pecas: undefined }), { ehDemo: true }));
  check(`5. ${nicho} (${id}): com a marca, a fonte do texto também é pré-carregada (até 3 arquivos); sem a marca, as de antes`,
    com.includes(texto) && com.length <= 3 && sem.length && sem.length <= 2 && sem.every(a => com.includes(a)) && com.length === sem.length + (sem.includes(texto) ? 0 : 1) &&
    (nicho !== 'odontologia' || !sem.includes(texto)), JSON.stringify({ texto, com, sem }));
}
// O "sobre" em colagem: a moldura em pé (4:5) recorta a foto deitada pela altura; o arquivo vem pela moldura e pela foto
const sizesColagem = (fx, id, extra) => ((KP.pagina(leadCom(fx, id, extra), { ehDemo: true }).match(/<div class="c-sobre-col-midia">[\s\S]*?sizes="([^"]+)"/) || [])[1]);
check('5. o "sobre" em colagem com a foto deitada (4:3): o arquivo pela moldura em pé, mais largo que ela (sem esticar)',
  sizesColagem(OD, 'editorial-revista') === '(min-width: 960px) 70vw, 154vw', sizesColagem(OD, 'editorial-revista'));
check('5. o "sobre" em colagem com a foto em pé: o arquivo na largura da moldura (sem arquivo maior à toa)',
  sizesColagem(BB, 'urbana-colagem') === '(min-width: 960px) 42vw, 92vw', sizesColagem(BB, 'urbana-colagem'));
// O mosaico dos tratamentos (7 itens): o arquivo pela largura da posição no computador; a foto não decide a altura da linha
const sizesMosaico = (extra) => [...((KP.pagina(leadCom(OD, 'urbana-letreiro', extra), { ehDemo: true }).match(/<ul class="c-ofm[\s\S]*?<\/ul>/) || [''])[0]).matchAll(/sizes="\(min-width: 960px\) (\d+)vw, 100vw"/g)].map(x => Number(x[1]));
check('5. o mosaico dos tratamentos: cada foto pela largura da posição no computador (4, 2 ou 3 colunas de 6)',
  sizesMosaico().join(',') === '62,30,30,46,46,62,30', sizesMosaico().join(','));
check('5. o mosaico dos tratamentos sem a marca: o tamanho de antes', sizesMosaico({ pecas: undefined }).join(',') === '52,30,30,30,30,30,30', sizesMosaico({ pecas: undefined }).join(','));
check('5. o mosaico dos tratamentos no computador: a foto preenche o espaço da linha, sem decidir a altura dela; no celular, até 440 px',
  /@media \(min-width: 960px\) \{\s*html\.v3 \.c-ofm-foto \{ flex: 1 1 0; min-height: 240px; \}/.test(CSS_PECAS) && /@media \(max-width: 959px\) \{\s*html\.v3 \.c-ofm-foto \{ max-height: 440px; \}/.test(CSS_PECAS));
check('5. o convite dividido no computador: o texto e o botão acompanham a coluna do formulário (sem a coluna da esquerda vazia)',
  /@media \(min-width: 960px\) \{\s*html\.v3 \.c-conv-div-a \{ position: sticky; top: calc\(var\(--topo-h\) \+ 24px\); align-self: start; \}/.test(CSS_PECAS));
check('5. a tabela de itens sem botões (o cardápio) em duas colunas no computador; com botões, como antes',
  /html\.v3 \.c-oft:not\(:has\(\.od-trat-acoes\)\) \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/.test(CSS_PECAS) && !/html\.v3 \.c-oft \{/.test(CSS_PECAS));
check('5. o "sobre" em colagem sem a marca: o tamanho de antes',
  sizesColagem(OD, 'editorial-revista', { pecas: undefined }) === '(min-width: 960px) 50vw, 100vw' && sizesColagem(BB, 'urbana-colagem', { pecas: undefined }) === '(min-width: 960px) 50vw, 100vw');

console.log(`\n${ok} ok, ${falhas} falhas`);
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
