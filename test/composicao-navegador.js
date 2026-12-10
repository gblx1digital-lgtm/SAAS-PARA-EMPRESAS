/**
 * Teste no navegador da composição da primeira dobra (src/site/criativo/composicao.js e
 * src/site/criativo-composicao.css): clínicas com fotos do Google montadas pelo motor, com cada lado da foto e cada
 * arranjo do celular, abertas como a conferência do sistema (os blocos neutros no lugar das fotos do Google).
 * npm run test:navegador. Sem o Chromium, o teste é pulado.
 * - Celular (360, 390 e 430 px): a foto e o botão principal na primeira tela; a ordem de cada arranjo (faixa: a foto
 *   antes do título; meio, com as peças 3: o título, o texto e os botões, e depois a foto; lado: a foto ao lado do título, do lado da foto do
 *   computador, e o texto embaixo); o título sem palavra partida e dentro da coluna; o crédito do Google inteiro na
 *   foto da abertura dos arranjos (sem o modo compacto); o quadro dos próximos horários depois dos botões, também quando
 *   ele fica junto da foto (a capa autorizada); sem rolagem lateral.
 * - Colagem (peças 3): no celular, o título no alto, os botões e depois a colagem quadrada, com os créditos das três
 *   fotos inteiros; no tablet, ao lado do texto; no computador, as três fotos e o quadro dos horários na primeira tela.
 * - Tablet (768 px): como era (a foto antes do título), em todos os arranjos; o arco, em duas colunas (o arco em pé ao
 *   lado do texto, como no computador).
 * - Computador (1440 px): a foto do lado escolhido, o texto do outro e o botão na primeira tela; sem rolagem lateral.
 * PRINTS=<pasta>: guarda as primeiras telas para conferir a olho.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'composicao-nav-'));
const PORTA = 7250 + Math.floor(Math.random() * 250);
Object.assign(process.env, {
  DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1',
  ANTHROPIC_API_KEY: '', PREVIA_URL: `http://127.0.0.1:${PORTA}`, GOOGLE_PLACES_API_KEY: ''
});
delete process.env.QA_FALSO;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const qa = require('../src/site/qa');
const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(0);
}
const puppeteer = require('puppeteer-core');
const PRINTS = process.env.PRINTS ? path.resolve(process.env.PRINTS) : '';
if (PRINTS) fs.mkdirSync(PRINTS, { recursive: true });

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${String(extra).slice(0, 700)}` : ''}`); }
}

// As clínicas: cada composição com arranjo, nos três arranjos (o lado alternando), e a colagem nos dois lados
const casos = require('./fixtures/criativo-casos');
const c0 = casos.CASOS.find(x => x.id === 'moderna-dividida');
const SITES = [];
const COM_LADO = ['dividida', 'moldura', 'arco', 'letreiro'];
let k = 0;
for (const dobra of ['dividida', 'moldura', 'arco', 'editorial', 'panoramica', 'letreiro']) {
  for (const celular of ['faixa', 'meio', 'lado']) {
    const lado = COM_LADO.includes(dobra) ? (k++ % 2 ? 'esquerda' : 'direita') : '';
    SITES.push({ dobra, lado, celular });
  }
}
SITES.push({ dobra: 'colagem', lado: 'esquerda', celular: '' }, { dobra: 'colagem', lado: 'direita', celular: '' });
// O quadro dos próximos horários junto da foto (a capa autorizada pela empresa, sem ele no bloco do texto): a página
// montada sem a regra das fotos do Google tem o mesmo desenho
for (const [dobra, lado] of [['dividida', 'direita'], ['arco', 'esquerda'], ['editorial', ''], ['panoramica', '']]) {
  for (const celular of ['meio', 'lado']) SITES.push({ dobra, lado, celular, miniNaFoto: true });
}
// O tom da abertura (dna.dobra_tom), com um estilo da IA que pinta o rótulo e o destaque na cor da marca (escrito para o
// fundo claro): as peças do texto seguem o tom e continuam legíveis
SITES.push({ dobra: 'dividida', lado: 'direita', celular: 'meio', tom: 'cor' }, { dobra: 'editorial', lado: '', celular: 'meio', tom: 'escuro' },
  { dobra: 'moldura', lado: 'esquerda', celular: 'faixa', tom: 'cor' });
const CSS_IA_CLARO = 'html.v3 .c-dobra-rot{color:var(--c-marca)}\nhtml.v3 .c-dobra-tit em{color:var(--c-marca)}\nhtml.v3 .c-dobra-sub{color:var(--c-tinta2)}';
const fixtures = SITES.map((s, i) => {
  const { lead } = casos.leadDe({ ...c0, id: `comp-${i}`, base: 'moderna-google', nome: `Clínica Composição ${i + 1}`, bruto: { ...c0.bruto, primeira_dobra: s.dobra } });
  lead.previa.expiraEm = new Date(Date.now() + 20 * 86400000).toISOString();
  s.slug = lead.previa.slug;
  s.id = lead.id;
  return lead;
});
fs.writeFileSync(path.join(DATA, 'leads.json'), JSON.stringify(fixtures));

/** Mede a primeira dobra na página aberta (o rótulo, o título, a foto, o texto e o botão). */
function medir() {
  /* eslint-disable no-undef */
  const q = (s) => document.querySelector(s);
  const r = (el) => { if (!el) return null; const x = el.getBoundingClientRect(); return { t: Math.round(x.top), b: Math.round(x.bottom), l: Math.round(x.left), r: Math.round(x.right), w: Math.round(x.width), h: Math.round(x.height) }; };
  const foto = [...document.querySelectorAll('.c-dobra .c-dobra-foto, .c-dobra .c-colagem > figure')].find(e => e.getBoundingClientRect().width > 0);
  const tit = q('.c-dobra .hero-tit');
  const tr = tit.getBoundingClientRect();
  const partidas = [];
  const andar = document.createTreeWalker(tit, NodeFilter.SHOW_TEXT);
  let no;
  while ((no = andar.nextNode())) {
    const re = /\S+/g;
    let m;
    while ((m = re.exec(no.data))) {
      const rg = document.createRange();
      rg.setStart(no, m.index);
      rg.setEnd(no, m.index + m[0].length);
      const rs = [...rg.getClientRects()].filter(x => x.width > 0);
      if (new Set(rs.map(x => Math.round(x.top))).size > 1) partidas.push(m[0]);
      if (rs.some(x => x.right > tr.right + 1.5 || x.left < tr.left - 1.5)) partidas.push(`${m[0]} (fora da coluna)`);
    }
  }
  // O contraste de cada peça com o fundo dela (o primeiro fundo opaco subindo pela página)
  const cor = (v) => (String(v).match(/[\d.]+/g) || []).slice(0, 4).map(Number);
  const lum = (c) => c.slice(0, 3).map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const fundo = (el) => { for (let e = el; e; e = e.parentElement) { const c = cor(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return c; } return [255, 255, 255]; };
  const contraste = (el) => { if (!el) return null; const a = lum(cor(getComputedStyle(el).color)); const b = lum(fundo(el)); return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100; };
  return {
    tom: (q('.c-dobra').className.match(/\bt-(base|alt|cor|escuro)\b/) || [])[1] || '',
    contr: { rot: contraste(q('.c-dobra .hero-rotulo')), tit: contraste(q('.c-dobra .hero-tit')), em: contraste(q('.c-dobra .hero-tit em')), sub: contraste(q('.c-dobra .hero-sub')), mini: contraste(q('.c-dobra .od-mini-tit')), todos: contraste(q('.c-dobra .od-mini-todos')) },
    cls: document.documentElement.className.split(' ').filter(c => /^(dl|dc|tl)-/.test(c)),
    foto: r(foto), tit: r(tit), sub: r(q('.c-dobra .hero-sub')), btn: r(q('.c-dobra .c-btn-principal')), rot: r(q('.c-dobra .hero-rotulo')),
    acoes: r(q('.c-dobra .c-dobra-acoes')), mini: r(q('.c-dobra .c-mini')), miniNaFoto: Boolean(q('.c-dobra :is(.c-dobra-grade, .c-arco, .c-dobra-ed-foto, .c-dobra-pan) > .c-mini')),
    vw: document.documentElement.clientWidth, vh: innerHeight, rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    partidas, compacto: document.querySelectorAll('.c-dobra .gbl-compacto').length, credito: document.querySelectorAll('.c-dobra .gbl-gm.gbl-pronto').length,
    colagem: r(q('.c-dobra .c-colagem')), colagemB: Math.max(0, ...[...document.querySelectorAll('.c-dobra .c-colagem > figure')].map(e => Math.round(e.getBoundingClientRect().bottom)))
  };
  /* eslint-enable no-undef */
}

(async () => {
  require('../server.js');
  await new Promise(r => setTimeout(r, 1500));
  const leads = require('../src/leads');
  const storage = require('../src/storage');
  const motor = require('../src/site/criativo/motor');
  const FV = require('../src/site/fotos-vivo');
  const D = require('../src/site/criativo/dna');
  // Cada clínica montada pelo motor com as fotos reais (o lado e o arranjo postos à mão, para cobrir todos)
  for (const s of SITES) {
    const lead = leads.all().find(x => x.id === s.id);
    const dados = (lead.previa.fotos || []).map(x => ({ o: FV.orientacao(x.w, x.h), w: x.w, h: x.h, daEmpresa: Boolean(x.daEmpresa), real: false }));
    const ctx = { ...motor.contexto(lead, { fotos: dados, fotos2: !s.miniNaFoto, coresMarca: [] }), recentes: [] };
    const p0 = { ...lead.previa.projeto };
    delete p0.criativo;
    delete p0.arte;
    const criado = motor.criar(lead, p0, { bruto: { ...c0.bruto, primeira_dobra: s.dobra }, ctx, origem: 'ia' });
    // O quadro junto da foto: a página sem a regra das fotos do Google, com as peças 3 como no robô (a composição vem com elas)
    Object.assign(criado.projeto.criativo, { dobra_lado: s.lado, dobra_celular: s.celular, ...(s.miniNaFoto ? { pecas: 3 } : {}) });
    if (s.tom) Object.assign(criado.projeto.criativo, { dobra_tom: s.tom, pecas: 3, css: CSS_IA_CLARO });
    lead.previa.projeto = criado.projeto;
    s.montou = D.criativoDe(criado.projeto).primeira_dobra;
  }
  storage.save('leads');
  check('as clínicas de teste montaram cada composição pedida', SITES.every(s => s.montou === s.dobra), JSON.stringify(SITES.map(s => [s.dobra, s.montou])));

  const browser = await puppeteer.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--font-render-hinting=none'] });
  const cab = qa.cabecalhos();
  const abrir = async (s, w, h, movel) => {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: movel, hasTouch: movel });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setExtraHTTPHeaders(cab);
    const erros = [];
    page.on('pageerror', e => erros.push(String(e.message || e)));
    const res = await page.goto(`http://127.0.0.1:${PORTA}/p/${s.slug}`, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await new Promise(r => setTimeout(r, 350));
    const m = await page.evaluate(medir);
    if (PRINTS) await page.screenshot({ path: path.join(PRINTS, `${s.dobra}-${s.lado || 'x'}-${s.celular || 'x'}-${w}.png`) });
    await page.close();
    return { ...m, status: res ? res.status() : 0, erros };
  };

  for (const s of SITES) {
    const nome = `${s.dobra}${s.lado ? `, foto à ${s.lado}` : ''}${s.celular ? `, ${s.celular} no celular` : ''}${s.miniNaFoto ? ', o quadro dos horários junto da foto' : ''}${s.tom ? `, o texto no tom ${s.tom}` : ''}`;
    // ── Celular ──
    const cel = [];
    for (const [w, h] of [[360, 780], [390, 844], [430, 932]]) cel.push([w, await abrir(s, w, h, true)]);
    const ruins = (fn) => cel.filter(([, m]) => !fn(m)).map(([w, m]) => `${w}: ${JSON.stringify(m)}`).join(' | ');
    check(`${nome} (celular): a foto e o botão principal na primeira tela, sem rolagem lateral, sem erro na página`,
      !ruins(m => m.status === 200 && m.foto && m.foto.t < m.vh && m.foto.b > 0 && m.foto.h >= 100 && m.btn.b <= m.vh && m.rolagem <= 0 && !m.erros.length), ruins(m => m.status === 200 && m.foto && m.foto.t < m.vh && m.foto.b > 0 && m.foto.h >= 100 && m.btn.b <= m.vh && m.rolagem <= 0 && !m.erros.length));
    check(`${nome} (celular): o título sem palavra partida, dentro da coluna`, !ruins(m => !m.partidas.length), ruins(m => !m.partidas.length));
    if (s.dobra === 'colagem') {
      // A quarta clínica da terceira rodada: a colagem no alto empurrava o título para o meio da tela e os créditos das
      // fotos menores apareciam cortados. Agora: o rótulo, o título, o texto e os botões, e depois a colagem quadrada
      const certa = (m) => m.tit.t < m.vh * 0.4 && m.btn.b <= m.colagem.t && Math.abs(m.colagem.w - m.colagem.h) <= 2 && m.credito >= 3 && m.compacto === 0;
      check(`${nome} (celular): o título no alto, os botões e depois a colagem quadrada, com os créditos das três fotos inteiros (sem o modo compacto)`, !ruins(certa), ruins(certa));
    } else if (s.celular === 'faixa' || !s.celular) {
      check(`${nome} (celular): a foto antes do título, como era`, !ruins(m => m.foto.t < m.tit.t), ruins(m => m.foto.t < m.tit.t));
    } else if (s.celular === 'meio') {
      // Peças 3 (a avaliação de verdade: a foto entre o título e o botão cortava a leitura): o texto e os botões antes da foto
      const emOrdem = (m) => m.cls.includes('dc-meio') && m.tit.b <= m.sub.t + 1 && m.sub.b <= m.btn.t + 1 && m.btn.b <= m.foto.t + 1 && m.foto.w >= m.vw * 0.6;
      check(`${nome} (celular): o título, o texto e os botões, e depois a foto (na largura do texto ou de ponta a ponta)`, !ruins(emOrdem), ruins(emOrdem));
    } else {
      const ladoFoto = s.lado || 'esquerda';
      const doLado = (m) => (ladoFoto === 'esquerda' ? m.foto.r <= m.tit.l + 1 : m.foto.l >= m.tit.r - 1);
      check(`${nome} (celular): a foto em pé ao lado do rótulo e do título (do lado ${ladoFoto}), e o texto embaixo dela`,
        !ruins(m => m.cls.includes('dc-lado') && m.cls.some(c => /^tl-\d+$/.test(c)) && doLado(m) && m.foto.h > m.foto.w && m.tit.t < m.foto.b && m.sub.t >= m.foto.b - 1),
        ruins(m => m.cls.includes('dc-lado') && m.cls.some(c => /^tl-\d+$/.test(c)) && doLado(m) && m.foto.h > m.foto.w && m.tit.t < m.foto.b && m.sub.t >= m.foto.b - 1));
    }
    if (s.celular && s.celular !== 'faixa') {
      const quadro = (m) => m.mini && m.mini.t >= m.acoes.b - 1 && m.mini.l >= -1 && m.mini.r <= m.vw + 1 && m.mini.t >= m.foto.b - 1 && (!s.miniNaFoto || m.miniNaFoto);
      check(`${nome} (celular): o quadro dos próximos horários depois dos botões e da foto, inteiro na largura da tela`, !ruins(quadro), ruins(quadro));
    }
    // (a colagem não ganhou arranjo: os créditos dela estão na conferência acima)
    if (s.celular && !s.miniNaFoto) check(`${nome} (celular): o crédito do Google inteiro na foto da abertura (sem o modo compacto)`, !ruins(m => m.credito >= 1 && m.compacto === 0), ruins(m => m.credito >= 1 && m.compacto === 0));
    // ── Tablet: como era ──
    const tab = await abrir(s, 768, 1024, true);
    if (s.dobra === 'colagem') {
      // A colagem no tablet ao lado do texto, como no computador (a quarta clínica da terceira rodada: no alto, ela
      // ocupava mais da metade da altura e o título ficava embaixo)
      const ladoTab = s.lado || 'direita';
      const certo = (ladoTab === 'direita' ? tab.colagem.l >= tab.tit.r - 1 : tab.colagem.r <= tab.tit.l + 1) && tab.tit.t < tab.vh * 0.3 && tab.compacto === 0;
      check(`${nome} (tablet): a colagem ao lado do texto (do lado ${ladoTab}), o título no alto, os créditos inteiros e o botão na primeira tela`, certo && tab.btn.b <= tab.vh && tab.rolagem <= 0, JSON.stringify(tab));
    } else if (s.dobra === 'arco') {
      // O arco no tablet em duas colunas, como no computador (a terceira rodada: um arco pequeno acima do texto)
      const ladoTab = s.lado || 'direita';
      const certo = (ladoTab === 'direita' ? tab.foto.l >= tab.tit.r - 1 : tab.foto.r <= tab.tit.l + 1) && tab.foto.h > tab.foto.w && tab.foto.w >= 260;
      check(`${nome} (tablet): o arco em pé ao lado do texto (do lado ${ladoTab}), o botão na primeira tela`, certo && tab.btn.b <= tab.vh && tab.rolagem <= 0, JSON.stringify(tab));
    } else if (s.dobra === 'editorial' && (tab.cls || []).includes('dc-meio')) {
      // A editorial "meio" no tablet: a ordem do celular e do computador, o texto e os botões antes da foto, e a foto
      // inteira na primeira tela (a quinta rodada: "no tablet a foto fica no topo, acima do título, com ordem diferente
      // do celular e do computador")
      check(`${nome} (tablet): o texto e os botões antes da foto, como no celular e no computador, e a foto inteira na primeira tela`,
        tab.tit.t < tab.foto.t && tab.btn.b <= tab.foto.t && tab.foto.b <= tab.vh && tab.rolagem <= 0, JSON.stringify(tab));
    } else {
      check(`${nome} (tablet): como era, a foto antes do título e o botão na primeira tela`, tab.foto.t < tab.tit.t && tab.btn.b <= tab.vh && tab.rolagem <= 0, JSON.stringify(tab));
    }
    // ── Computador ──
    const pc = await abrir(s, 1440, 900, false);
    if (s.lado) {
      const centro = (pc.foto.l + pc.foto.r) / 2;
      check(`${nome} (computador): a foto à ${s.lado} e o texto do outro lado`, s.lado === 'esquerda' ? centro < 720 && pc.tit.l > centro : centro > 720 && pc.tit.r < centro, JSON.stringify(pc));
    }
    if (s.tom) {
      const legivel = (m) => m.tom === s.tom && m.contr.rot >= 4.5 && m.contr.tit >= 3 && (m.contr.em === null || m.contr.em >= 3) && m.contr.sub >= 4.5 && (m.contr.mini === null || m.contr.mini >= 4.5) && (m.contr.todos === null || m.contr.todos >= 4.5);
      check(`${nome}: com o estilo da IA que pinta o rótulo na cor da marca, o rótulo, o título, o destaque, o texto e o quadro legíveis no celular e no computador`,
        legivel(cel[1][1]) && legivel(pc), JSON.stringify({ cel: [cel[1][1].tom, cel[1][1].contr], pc: [pc.tom, pc.contr] }));
    }
    if (s.dobra === 'colagem') check(`${nome} (computador): as três fotos da colagem e o quadro dos horários inteiros na primeira tela`, pc.colagemB <= pc.vh && (!pc.mini || pc.mini.b <= pc.vh), JSON.stringify(pc));
    check(`${nome} (computador): o botão na primeira tela, sem rolagem lateral, as classes certas`,
      pc.btn.b <= pc.vh && pc.rolagem <= 0 && (!s.lado || pc.cls.includes(`dl-${s.lado}`)) && (!s.celular || pc.cls.includes(`dc-${s.celular}`)), JSON.stringify(pc));
  }
  await browser.close();
  console.log(`\n${ok} ok, ${falhas} falhas`);
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
