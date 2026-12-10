/**
 * Teste no navegador do motor novo (a direção criativa de cada site). npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * As 12 clínicas fictícias do acervo (test/fixtures/criativo-casos.js: uma por direção, com os 6 cabeçalhos e as 4
 * barras do celular) e uma 13ª com a primeira dobra editorial (as 12 primeiras dobras do catálogo), com fotos falsas.
 * O sistema sobe neste processo (a conferência e as páginas do teste usam a marca da conferência, fora do limite de
 * acessos).
 * - Cada cabeçalho e cada primeira dobra em 360, 390, 768, 1280, 1440 e 1920 px: sem rolagem lateral, sem peças da
 *   abertura sobrepostas, o título na primeira tela, o botão principal inteiro na primeira tela (40 px ou mais, à vista,
 *   com contraste) e o menu (o botão do menu ou os links); no celular e no tablet, a foto da abertura também na primeira
 *   tela (os sites com a marca dna.movel, menos a abertura tipográfica, que não tem foto);
 * - a página inteira (390 e 1440 px): tudo aparece depois de rolar e volta para o lugar, os cartões de uma lista não
 *   se sobrepõem, todas as fotos carregam, o selo em cada imagem ilustrativa (inteiro, sem nada por cima e sobre a
 *   própria foto, não sobre o cartão ao lado), as marcas que a conferência procura (e a checagem que reprova quando
 *   falta uma) e, no celular, a barra de agendar no meio da página (e fora do caminho no fim);
 * - sem erro no console e nenhuma requisição que falhe;
 * - teclado (o foco aparece, no computador e no celular), movimento reduzido (nada se mexe e tudo à vista), as janelas
 *   dos tratamentos, as abas, o carrossel e o mosaico (o primeiro cartão grande, sem buraco na linha);
 * - o estilo exclusivo: um estilo "malicioso" passado pelo conferidor não esconde, não cobre e não apaga os selos, os
 *   avisos e os botões; injetado sem o conferidor, a conferência no navegador acusa; a conferência inteira
 *   (qa.conferir) mede o estilo em 360, 768 e 1440 px sem acusar nada;
 * - a assinatura visual sai igual em duas medições;
 * - as páginas de agendamento e de painel ficam com as cores e as fontes do site, sem o motor novo (html.v3) e sem o
 *   estilo exclusivo; o percurso da conferência no agendamento chega à confirmação mesmo com o título dela em caixa alta
 *   pelo estilo do site;
 * - as 8 barbearias do acervo (test/fixtures/criativo-casos-barbearia.js), na demonstração: as mesmas conferências de
 *   cada cabeçalho, primeira dobra e página inteira; os convites para agendar (o botão principal, o "Agendar" de cada
 *   serviço, a equipe e os próximos horários) abrem o agendamento no ponto certo; as páginas de agendamento e de painel
 *   com as cores e as fontes da barbearia;
 * - as 8 pizzarias do acervo (test/fixtures/criativo-casos-pizzaria.js), na demonstração: as mesmas conferências de
 *   cada cabeçalho, primeira dobra e página inteira (a barra do celular leva ao pedido); os convites para pedir levam ao
 *   formulário do pedido; o pedido vazio não sai (os campos marcados e o erro à vista); a escolha entre entrega e
 *   retirada mostra e esconde o endereço; o pedido preenchido abre a janela da demonstração com a mensagem pronta, sem
 *   abrir o WhatsApp; a conferência inteira (qa.conferir) numa pizzaria, sem erro técnico (a barra do celular conferida
 *   pelo formulário do pedido, sem agendamento online).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

// O sistema sobe aqui mesmo, com uma pasta de dados própria (antes de carregar qualquer módulo que lê a pasta)
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-navegador-'));
const PORTA = 5700 + Math.floor(Math.random() * 250);
Object.assign(process.env, { DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '' });
delete process.env.QA_FALSO;

const qa = require('../src/site/qa');
const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(0);
}
const puppeteer = require('puppeteer-core');
const QE = require('../src/site/qa-estilo');
const cssIA = require('../src/site/criativo/css-ia');
const { CASOS, leadDe } = require('./fixtures/criativo-casos');
const BB = require('./fixtures/criativo-casos-barbearia');
const PZ = require('./fixtures/criativo-casos-pizzaria');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const BASE = `http://127.0.0.1:${PORTA}`;

// ─── As clínicas ───────────────────────────────────────────────────────────────
// A 13ª: a clínica editorial com a primeira dobra editorial (a única do catálogo que as 12 não usam)
const EDITORIAL = { ...copia(CASOS.find(c => c.id === 'editorial-revista')), id: 'editorial-titulo', nome: 'Odontologia Folha Clara' };
EDITORIAL.bruto.primeira_dobra = 'editorial';
delete EDITORIAL.bruto.css;
const PRONTOS = [...CASOS, EDITORIAL].map(c => ({ c, ...leadDe(c) }));
// As 8 barbearias do acervo (uma por direção), na demonstração
const BARBEARIAS = BB.CASOS.map(c => ({ c, ...BB.leadDe(c) }));
// As 8 pizzarias do acervo (uma por direção), na demonstração
const PIZZARIAS = PZ.CASOS.map(c => ({ c, ...PZ.leadDe(c) }));
// O pedido pelo formulário do WhatsApp (as pizzarias feitas antes dos pedidos online, sem a marca deles, e a de salão):
// cópias de 3 casos, com outro endereço. Os pedidos online têm o teste deles (test/pedidos-navegador.js)
const COM_FORMULARIO = ['artesanal-dividida', 'minimalista-tipografica', 'classica-moldura'].map((id) => {
  const x = PIZZARIAS.find(p => p.c.id === id);
  const lead = JSON.parse(JSON.stringify(x.lead));
  lead.id = `${lead.id}-form`;
  lead.previa.slug = `${x.slug}-form`;
  delete lead.previa.projeto.criativo.pedidos;
  return { c: x.c, lead, slug: lead.previa.slug };
});
const TODOS = [...PRONTOS, ...BARBEARIAS, ...PIZZARIAS, ...COM_FORMULARIO];
const url = (x, resto = '') => `${BASE}/p/${x.slug}${resto}`;
const porId = (id) => PRONTOS.find(x => x.c.id === id);
const barbearia = (id) => BARBEARIAS.find(x => x.c.id === id);
const pizzaria = (id) => PIZZARIAS.find(x => x.c.id === id);
const comFormulario = (id) => COM_FORMULARIO.find(x => x.c.id === id);

/** As fotos falsas das clínicas com fotos (as três larguras de cada uma), em cores diferentes. */
async function fotosFalsas() {
  const { Jimp } = require('jimp');
  const CORES = [0x6b8fa3ff, 0xa38b6bff, 0x7da36bff, 0x8b6ba3ff, 0xa36b7dff];
  const prontas = [];
  for (const cor of CORES) prontas.push(await new Jimp({ width: 800, height: 600, color: cor }).getBuffer('image/jpeg'));
  for (const { lead } of TODOS) {
    const pasta = path.join(DATA, 'previas', lead.previa.slug, 'fotos');
    fs.mkdirSync(pasta, { recursive: true });
    (lead.previa.fotos || []).forEach((f, k) => { for (const w of [480, 800, 1200]) fs.writeFileSync(path.join(pasta, `${k}-${w}.jpg`), prontas[k % prontas.length]); });
  }
}

async function subirServidor() {
  fs.writeFileSync(path.join(DATA, 'leads.json'), JSON.stringify(TODOS.map(x => x.lead)));
  await fotosFalsas();
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url(PRONTOS[0]), { headers: qa.cabecalhos() })).status === 200) return; } catch (e) { /* ainda subindo */ }
    await pausa(100);
  }
  throw new Error('o servidor não subiu');
}

/** Erros do console, bloqueios da política de segurança e requisições que falharam (o mapa só carrega no clique). */
async function vigiar(page, nome) {
  const v = { erros: [] };
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('pageerror', e => v.erros.push(`${nome}: erro na página: ${e.message || e}`));
  page.on('console', m => { if (/^(error|warn|warning)$/.test(m.type())) v.erros.push(`${nome}: ${m.type()}: ${m.text()}`); });
  page.on('requestfailed', r => { if (!/^(blob|data|about):/.test(r.url())) v.erros.push(`${nome}: falhou ${r.url()} ${(r.failure() || {}).errorText || ''}`); });
  page.on('response', r => { if (r.status() >= 400) v.erros.push(`${nome}: ${r.status()} ${r.url()}`); });
  return v;
}

async function abrir(browser, endereco, { largura, altura, movel, nome, reduzido = false }) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: largura, height: altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
  await page.setExtraHTTPHeaders(qa.cabecalhos());
  if (reduzido) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const v = await vigiar(page, nome);
  await page.goto(endereco, { waitUntil: 'load' });
  await pausa(350);
  return { ctx, page, v };
}

/** Rola a página até o fim, devagar (as fotos carregam e as seções aparecem). */
async function rolarTudo(page) {
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  const passo = await page.evaluate(() => Math.round(innerHeight * 0.6));
  for (let y = 0; y <= altura; y += passo) { await page.evaluate(yy => window.scrollTo(0, yy), y); await pausa(80); }
  await pausa(700);
}

// ─── Na página ────────────────────────────────────────────────────────────────
/** A primeira dobra, no topo: rolagem lateral, peças sobrepostas, o título, o botão principal e o menu. */
function dobraNaPagina() {
  const raiz = document.documentElement;
  const vw = raiz.clientWidth;
  const vh = innerHeight;
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5 && r.width > 0 && r.height > 0; };
  const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  const caixa = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), h: Math.round(r.height) }; };
  const pecas = ['.gbl', '#topo .logo', '#menu-btn', '#inicio .hero-rotulo', '#inicio .hero-tit', '#inicio .hero-sub', '#inicio .acoes'].map(s => document.querySelector(s)).filter(vis);
  const sobrepostas = [];
  for (let i = 0; i < pecas.length; i++) {
    for (let j = i + 1; j < pecas.length; j++) {
      if (pecas[i].contains(pecas[j]) || pecas[j].contains(pecas[i])) continue;
      const a = pecas[i].getBoundingClientRect(); const b = pecas[j].getBoundingClientRect();
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) sobrepostas.push(`${nome(pecas[i])} e ${nome(pecas[j])}`);
    }
  }
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const tit = document.querySelector('#inicio .hero-tit');
  const letreiro = raiz.classList.contains('dobra-letreiro');
  let titulo = null;
  if (tit) {
    const r = tit.getBoundingClientRect();
    titulo = { ...caixa(tit), visivel: vis(tit), naTela: r.top >= 0 && r.top < vh * 0.85 && (letreiro ? r.right > 0 && r.left < vw : r.left >= -1 && r.right <= vw + 1) };
  }
  const btn = document.querySelector('#inicio .acoes .btn');
  let botao = null;
  if (btn) {
    const r = btn.getBoundingClientRect();
    const cx = Math.min(Math.max(r.left + r.width / 2, 0), vw - 1);
    const cy = Math.min(Math.max(r.top + r.height / 2, 0), vh - 1);
    const topo = document.elementFromPoint(cx, cy);
    const cs = getComputedStyle(btn);
    const fundo = rgb(cs.backgroundColor);
    const tinta = rgb(cs.color);
    const contraste = fundo.length >= 3 && (fundo[3] === undefined || fundo[3] > 0.99) ? (Math.max(lum(tinta), lum(fundo)) + 0.05) / (Math.min(lum(tinta), lum(fundo)) + 0.05) : null;
    botao = { ...caixa(btn), visivel: vis(btn), naTela: r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw, descoberto: Boolean(topo && (topo === btn || btn.contains(topo))), contraste: contraste && Math.round(contraste * 100) / 100 };
  }
  const menu = document.getElementById('menu-btn');
  const nav = document.getElementById('nav');
  const links = nav ? [...nav.querySelectorAll('a')].filter(a => vis(a) && a.getBoundingClientRect().top < vh && a.getBoundingClientRect().bottom > 0).length : 0;
  const logo = document.querySelector('#topo .logo');
  // A maior altura de foto à vista na primeira tela (a foto da abertura)
  let foto = 0;
  for (const img of document.querySelectorAll('#inicio img')) {
    const r = img.getBoundingClientRect();
    if (!vis(img) || r.width < 120) continue;
    foto = Math.max(foto, Math.round(Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0))));
  }
  return {
    rolagem: raiz.scrollWidth > vw + 1, sobrepostas, titulo, botao, foto,
    menu: menu && vis(menu) ? caixa(menu) : null, links, logo: Boolean(logo && vis(logo) && logo.getBoundingClientRect().top >= 0)
  };
}

/** A página inteira depois de rolar: o que não apareceu, as fotos que não carregaram e as ilustrativas sem o selo à vista. */
function paginaNaPagina() {
  const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0; };
  const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  const rolaDeLado = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth + 1) return true; } return false; };
  // As transições da revelação terminam agora (as últimas ainda podiam estar no meio): mede o estado final
  for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
  const escondidos = [...document.querySelectorAll('.rv')].filter(e => !e.closest('[hidden], dialog') && getComputedStyle(e).opacity !== '1').map(nome);
  // Revelado, cada bloco volta para o lugar (um deslocamento que fica sobrepõe os vizinhos e sai da margem)
  const deslocados = [...document.querySelectorAll('.rv.visivel')].filter(e => !e.closest('[hidden], dialog') && getComputedStyle(e).transform !== 'none').map(nome);
  // Os cartões de uma mesma lista não se sobrepõem
  const sobrepostos = [];
  for (const lista of document.querySelectorAll('main ul, main ol')) {
    if (lista.closest('[hidden], dialog')) continue;
    const itens = [...lista.children].filter(e => e.tagName === 'LI' && vis(e));
    for (let a = 0; a < itens.length; a++) {
      for (let b = a + 1; b < itens.length; b++) {
        const p = itens[a].getBoundingClientRect(); const q = itens[b].getBoundingClientRect();
        if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 4 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4) sobrepostos.push(`${nome(lista)}: ${nome(itens[a])} × ${nome(itens[b])}`);
      }
    }
  }
  // Só as que aparecem nesta largura (as de um trecho escondido nesta tela não carregam, de propósito)
  const imgs = [...document.querySelectorAll('main img, header img, footer img, .hero img')].filter(i => !i.closest('dialog') && i.getClientRects().length > 0);
  // As das listas que rolam de lado e as dos painéis fechados das abas carregam quando aparecem
  const quebradas = imgs.filter(i => (i.complete ? !i.naturalWidth : !(rolaDeLado(i) || i.closest('[hidden]')))).map(i => i.getAttribute('src'));
  const ilus = imgs.filter(i => i.hasAttribute('data-ilustrativa'));
  const semSelo = ilus.filter(i => {
    for (let p = i.parentElement, n = 0; p && n < 4; p = p.parentElement, n++) {
      const selo = [...p.querySelectorAll('.od-aviso-ilus')].find(s => !s.closest('dialog'));
      if (selo) return !vis(selo) && !i.closest('[hidden]') && vis(i);
    }
    return true;
  }).map(i => i.getAttribute('data-ilustrativa'));
  // Cada selo (e cada crédito de uma foto real, como "Foto: Consultório · Google Maps") inteiro à vista e sobre a
  // própria foto: em três pontos da linha do meio dele (longe das pontas arredondadas), nada por cima (o cabeçalho e a
  // barra presos na tela não contam), nada cortando (uma moldura redonda, por exemplo) e, embaixo, a própria foto, não
  // o cartão, o texto ou a etiqueta ao lado. As camadas sem pintura (um invólucro transparente) não contam. O selo não
  // recebe o ponteiro: ele entra na pilha só durante a medida.
  const presa = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const pinta = (e) => {
    if (/^(IMG|VIDEO|CANVAS|svg)$/.test(e.tagName)) return true;
    const s = getComputedStyle(e);
    const a = s.backgroundColor.match(/[\d.]+/g);
    return s.backgroundImage !== 'none' || Boolean(a && (a.length < 4 || Number(a[3]) > 0.05)) || [...e.childNodes].some(t => t.nodeType === 3 && t.textContent.trim());
  };
  const y0 = scrollY;
  const foraDaFoto = [];
  for (const selo of document.querySelectorAll('.od-aviso-ilus, .c-foto > figcaption')) {
    if (selo.closest('dialog, [hidden]') || !vis(selo)) continue;
    selo.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = selo.getBoundingClientRect();
    // Numa lista que rola de lado (o carrossel), o cartão pela metade na beira fica para quando a lista rolar
    let lista = null;
    for (let a = selo.parentElement; a && a !== document.body && !lista; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth + 1) lista = a; }
    if (lista) { const l = lista.getBoundingClientRect(); if (r.left < l.left || r.right > l.right) continue; }
    const meio = r.top + r.height / 2;
    const quem = `${nome(selo.parentElement)}${selo.closest('section[id]') ? ` (#${selo.closest('section[id]').id})` : ''}`;
    selo.style.pointerEvents = 'auto';
    for (const x of [r.left + r.height / 2 + 2, r.left + r.width / 2, r.right - r.height / 2 - 2]) {
      const pilha = document.elementsFromPoint(x, meio);
      const i = pilha.findIndex(e => selo.contains(e));
      const cobre = i < 0 ? null : pilha.slice(0, i).find(e => !presa(e));
      const embaixo = i < 0 ? null : pilha.slice(i + 1).find(e => !selo.contains(e) && pinta(e));
      const problema = i < 0 ? 'cortado' : cobre ? `coberto por ${nome(cobre)}` : embaixo && !selo.parentElement.contains(embaixo) && !embaixo.closest('.c-ilus, .od-ilus') ? `sobre ${nome(embaixo)}` : '';
      if (problema) { foraDaFoto.push(`${quem}: ${problema}`); break; }
    }
    selo.style.pointerEvents = '';
  }
  window.scrollTo({ top: y0, behavior: 'instant' });
  return { total: imgs.length, quebradas: quebradas.slice(0, 4), ilus: ilus.length, semSelo: semSelo.slice(0, 4), foraDaFoto: foraDaFoto.slice(0, 4), escondidos: escondidos.slice(0, 4), deslocados: deslocados.slice(0, 4), sobrepostos: sobrepostos.slice(0, 4), rolagem: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
}

/** A barra de agendar do celular: à vista (e o botão dela com 40 px ou mais, sem nada por cima) ou fora do caminho. */
function barraNaPagina() {
  const b = document.querySelector('.barra-agendar');
  if (!b) return null;
  const btn = b.querySelector('a.btn');
  const r = btn.getBoundingClientRect();
  const topo = document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1));
  const rb = b.getBoundingClientRect();
  const cs = getComputedStyle(b);
  return {
    visivel: b.classList.contains('visivel'), altura: Math.round(r.height), naTela: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
    descoberto: Boolean(topo && b.contains(topo)), fora: rb.top >= innerHeight - 2 || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05
  };
}

/** O foco do teclado à vista (contorno ou sombra) nos primeiros elementos da página. */
function focoNaPagina() {
  const a = document.activeElement;
  if (!a || a === document.body) return null;
  const cs = getComputedStyle(a);
  const r = a.getBoundingClientRect();
  const contorno = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1;
  const sombra = cs.boxShadow && cs.boxShadow !== 'none';
  return { nome: `${a.tagName.toLowerCase()}${a.className && typeof a.className === 'string' ? `.${a.className.trim().split(/\s+/)[0]}` : ''}`, marcado: contorno || sombra, naTela: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight };
}

/** Troca o estilo exclusivo da página pelo css dado (no bloco próprio dele) e devolve quantas regras ficaram. */
function trocarEstilo(css) {
  for (const sh of document.styleSheets) {
    let rs;
    try { rs = sh.cssRules; } catch (e) { continue; }
    for (let i = 0; i < rs.length; i++) {
      if (rs[i] instanceof CSSSupportsRule && /--gbl-ia/.test(rs[i].conditionText)) {
        sh.deleteRule(i);
        sh.insertRule(`@supports (--gbl-ia: 1){\n${css}\n}`, i);
        return sh.cssRules[i].cssRules.length;
      }
    }
  }
  return -1;
}

// ─── 1. Cada cabeçalho e cada primeira dobra, de 360 a 1920 px, e a página inteira ─
const TELAS = {
  celular: { movel: true, larguras: [[360, 780], [390, 844], [768, 1024]], inteira: [390, 844] },
  computador: { movel: false, larguras: [[1280, 800], [1920, 1080], [1440, 900]], inteira: [1440, 900] }
};
const problemasDaDobra = (d, largura, { fotoNoCelular = false } = {}) => {
  const p = [];
  if (d.rolagem) p.push('rolagem lateral');
  if (fotoNoCelular && largura < 960 && d.foto < 100) p.push(`sem foto na primeira tela (${d.foto} px à vista)`);
  if (d.sobrepostas.length) p.push(`sobrepostas: ${d.sobrepostas.join('; ')}`);
  if (!d.titulo || !d.titulo.visivel || !d.titulo.naTela) p.push(`título fora da primeira tela ${JSON.stringify(d.titulo)}`);
  if (!d.botao || !d.botao.visivel || !d.botao.naTela || !d.botao.descoberto || d.botao.h < 40) p.push(`botão principal ${JSON.stringify(d.botao)}`);
  if (d.botao && d.botao.contraste !== null && d.botao.contraste < 4.5) p.push(`botão sem contraste (${d.botao.contraste}:1)`);
  if (!d.logo) p.push('o nome no cabeçalho não aparece');
  if (!d.menu && !d.links) p.push('sem menu (nem o botão nem os links)');
  if (d.menu && largura < 960 && (d.menu.h < 40 || d.menu.r - d.menu.l < 40)) p.push(`botão do menu pequeno ${JSON.stringify(d.menu)}`);
  return p;
};

async function clinica(browser, x) {
  const { c } = x;
  const cls = `cab-${c.bruto.cabecalho} · dobra-${x.lead.previa.projeto.criativo.primeira_dobra}`;
  // A barra do celular: agendar (clínicas e barbearias) ou pedir (pizzarias)
  const barra = x.lead.segment === 'pizzaria' ? 'a barra do pedido' : 'a barra de agendar';
  // Os sites com a marca da foto antes do texto no celular (dna.movel): a primeira tela do celular e do tablet abre com
  // foto (a tipográfica não tem foto)
  const dna = x.lead.previa.projeto.criativo;
  const fotoNoCelular = dna.movel === 'foto' && dna.primeira_dobra !== 'tipografica';
  for (const [tela, t] of Object.entries(TELAS)) {
    const pre = `${c.id} (${tela})`;
    const [l0, a0] = t.larguras[0];
    const { ctx, page, v } = await abrir(browser, url(x), { largura: l0, altura: a0, movel: t.movel, nome: pre });
    const ruins = [];
    for (const [largura, altura] of t.larguras) {
      if (largura !== l0) { await page.setViewport({ width: largura, height: altura, isMobile: t.movel, hasTouch: t.movel, deviceScaleFactor: 1 }); await pausa(300); }
      await page.evaluate(() => window.scrollTo(0, 0));
      const p = problemasDaDobra(await page.evaluate(dobraNaPagina), largura, { fotoNoCelular });
      if (p.length) ruins.push(`${largura}: ${p.join(' | ')}`);
    }
    check(`${pre}: primeira dobra (${cls}) em ${t.larguras.map(w => w[0]).join(', ')} px: sem rolagem lateral nem peças sobrepostas, ${fotoNoCelular && t.movel ? 'a foto, ' : ''}o título e o botão principal na primeira tela (40 px, à vista, com contraste) e o menu`, !ruins.length, ruins.join('\n      '));
    const [li, ai] = t.inteira;
    await page.setViewport({ width: li, height: ai, isMobile: t.movel, hasTouch: t.movel, deviceScaleFactor: 1 });
    await pausa(250);
    if (t.movel) {
      // A barra de agendar aparece no meio da página e sai do caminho no fim
      await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.45));
      await pausa(120);
      await page.evaluate(() => window.scrollBy(0, 40));
      await pausa(600);
      const meio = await page.evaluate(barraNaPagina);
      check(`${pre}: ${barra} à vista no meio da página, com o botão de 40 px ou mais e nada por cima`, meio && meio.visivel && meio.naTela && meio.descoberto && meio.altura >= 40, JSON.stringify(meio));
    }
    await rolarTudo(page);
    const pg = await page.evaluate(paginaNaPagina);
    // A barbearia e a pizzaria sem nenhuma foto (sem banco de imagens) abrem tipográficas e não têm foto; as clínicas
    // sempre têm
    const minFotos = ['barbearia', 'pizzaria'].includes(x.lead.segment) && !(x.lead.photos || []).length ? 0 : 1;
    check(`${pre}: a página inteira em ${li} px: tudo aparece depois de rolar e no lugar, sem cartões sobrepostos, as ${pg.total} fotos carregam, o selo em cada ilustrativa (${pg.ilus}), inteiro e sobre a própria foto, e sem rolagem lateral`,
      pg.total >= minFotos &&!pg.quebradas.length && !pg.semSelo.length && !pg.foraDaFoto.length && !pg.escondidos.length && !pg.deslocados.length && !pg.sobrepostos.length && !pg.rolagem, JSON.stringify(pg));
    if (t.movel) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await pausa(700);
      const fim = await page.evaluate(barraNaPagina);
      check(`${pre}: no fim da página, ${barra} sai do caminho (o rodapé fica à vista)`, fim && !fim.visivel && fim.fora, JSON.stringify(fim));
    }
    const faltam = await page.evaluate(qa.marcasQueFaltam);
    check(`${pre}: as marcas que a conferência procura estão na página`, Array.isArray(faltam) && !faltam.length, JSON.stringify(faltam));
    check(`${pre}: sem erros no console e nenhuma requisição falhou`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
}

// ─── 2. Interações ─────────────────────────────────────────────────────────────
async function interacoes(browser) {
  // Marcas: a checagem reprova a página sem o botão do menu e sem a barra de agendar
  {
    const x = porId('luxo-ponta');
    const { ctx, page, v } = await abrir(browser, url(x), { largura: 1440, altura: 900, movel: false, nome: 'interações' });
    await page.evaluate(() => { document.getElementById('menu-btn').remove(); document.querySelector('.barra-agendar').remove(); });
    const semMarcas = await page.evaluate(qa.marcasQueFaltam);
    check('marcas: sem o botão do menu e sem a barra de agendar, a checagem da conferência aponta as duas', Array.isArray(semMarcas) && semMarcas.includes('#menu-btn') && semMarcas.includes('.barra-agendar a.btn'), JSON.stringify(semMarcas));
    // Janela de um tratamento: abre com o foco dentro, tem o aviso, fecha com Esc e o foco volta ao botão
    await page.goto(url(x), { waitUntil: 'load' });
    await pausa(300);
    const alvo = await page.$eval('[data-janela]', b => { b.scrollIntoView({ block: 'center', behavior: 'instant' }); return b.getAttribute('data-janela'); });
    await pausa(250);
    await page.click(`[data-janela="${alvo}"]`);
    await pausa(300);
    const aberta = await page.evaluate((id) => { const d = document.getElementById(id); return { aberta: d.open, modal: d.matches(':modal'), foco: d.contains(document.activeElement), aviso: Boolean(d.querySelector('.od-nota')) }; }, alvo);
    await page.keyboard.press('Escape');
    await pausa(300);
    const fechada = await page.evaluate((id) => ({ aberta: document.getElementById(id).open, foco: document.activeElement && document.activeElement.getAttribute('data-janela') }), alvo);
    check('janela do tratamento: abre como janela (o foco dentro, com o aviso), fecha com Esc e o foco volta ao botão',
      aberta.aberta && aberta.modal && aberta.foco && aberta.aviso && !fechada.aberta && fechada.foco === alvo, JSON.stringify({ aberta, fechada }));
    check('interações: sem erros no console', !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // Teclado, do começo da página: os primeiros elementos com o foco à vista (a rolagem até eles é suave: espera)
  for (const [id, largura, altura, movel] of [['luxo-ponta', 1440, 900, false], ['classica-moldura', 390, 844, true]]) {
    const { ctx, page, v } = await abrir(browser, url(porId(id)), { largura, altura, movel, nome: `teclado ${id}` });
    const focos = [];
    for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); await pausa(450); focos.push(await page.evaluate(focoNaPagina)); }
    const semMarca = focos.filter(f => !f || !f.marcado || !f.naTela);
    check(`teclado (${id}, ${largura} px): os primeiros 8 elementos recebem o foco à vista (contorno ou sombra)`, !semMarca.length, JSON.stringify(focos));
    check(`teclado (${id}): sem erros no console`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // Abas (a clínica tecnológica): o clique e as setas trocam a área, só um painel à vista
  {
    const x = porId('tecnologica-assimetrica');
    const { ctx, page, v } = await abrir(browser, url(x), { largura: 1440, altura: 900, movel: false, nome: 'abas' });
    const estado = () => page.evaluate(() => {
      const botoes = [...document.querySelectorAll('[data-abas] [data-aba]')];
      const sel = botoes.findIndex(b => b.getAttribute('aria-selected') === 'true');
      const paineis = botoes.map(b => document.getElementById(b.getAttribute('data-aba')));
      return { n: botoes.length, sel, foco: botoes.indexOf(document.activeElement), role: document.querySelector('[data-abas-lista]').getAttribute('role'), visiveis: paineis.map((p, i) => (!p.hidden && getComputedStyle(p).display !== 'none' ? i : -1)).filter(i => i >= 0) };
    });
    const e0 = await estado();
    await page.$eval('[data-abas] [data-aba]:nth-of-type(2)', b => b.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.click('[data-abas] [data-aba]:nth-of-type(2)');
    await pausa(250);
    const e1 = await estado();
    await page.keyboard.press('ArrowRight');
    await pausa(200);
    const e2 = await estado();
    await page.keyboard.press('Home');
    await pausa(200);
    const e3 = await estado();
    check('abas: a lista de abas com a primeira escolhida; o clique, a seta e o Home trocam a área, com só um painel à vista',
      e0.role === 'tablist' && e0.n >= 2 && e0.sel === 0 && e0.visiveis.join() === '0' && e1.sel === 1 && e1.visiveis.join() === '1' && e2.sel === Math.min(2, e0.n - 1) && e2.foco === e2.sel && e3.sel === 0 && e3.visiveis.join() === '0',
      JSON.stringify([e0, e1, e2, e3]));
    check('abas: sem erros no console', !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // Carrossel (a clínica humanizada): as setas avançam e voltam; com o teclado, a lista rola
  {
    const x = porId('humanizada-arco');
    const { ctx, page, v } = await abrir(browser, url(x), { largura: 1440, altura: 900, movel: false, nome: 'carrossel' });
    const pos = () => page.$eval('.od-car-lista', l => Math.round(l.scrollLeft));
    await page.$eval('.od-car-lista', l => l.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await pausa(400);
    const x0 = await pos();
    const setas = await page.$eval('[data-car-nav]', n => !n.hidden && getComputedStyle(n).display !== 'none');
    await page.click('[data-car-ir="1"]');
    await page.waitForFunction(a => document.querySelector('.od-car-lista').scrollLeft > a + 50, { timeout: 4000 }, x0).catch(() => {});
    await pausa(400);
    const x1 = await pos();
    await page.click('[data-car-ir="-1"]');
    await page.waitForFunction(() => document.querySelector('.od-car-lista').scrollLeft < 5, { timeout: 4000 }).catch(() => {});
    await pausa(400);
    const x2 = await pos();
    await page.focus('.od-car-lista');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await pausa(700);
    const x3 = await pos();
    check('carrossel: as setas à vista avançam e voltam; com o foco na lista, as setas do teclado rolam', setas && x0 <= 2 && x1 > x0 + 50 && x2 <= 2 && x3 > 20, JSON.stringify({ setas, x0, x1, x2, x3 }));
    check('carrossel: sem erros no console', !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // Mosaico (a clínica urbana): no computador, o primeiro cartão ocupa dois terços da largura e duas linhas, e a linha
  // chega à margem direita (sem buraco)
  {
    const x = porId('urbana-letreiro');
    const { ctx, page, v } = await abrir(browser, url(x), { largura: 1440, altura: 900, movel: false, nome: 'mosaico' });
    await rolarTudo(page);
    const m = await page.$eval('.c-ofm', l => {
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
      const L = l.getBoundingClientRect();
      const [a, b, c] = [...l.children].map(e => e.getBoundingClientRect());
      return { largura: Math.round(a.width / L.width * 100), duasLinhas: Math.abs(a.bottom - c.bottom) < 3 && a.height > b.height * 1.6, sobra: Math.round(L.right - Math.max(b.right, c.right)) };
    });
    check('mosaico: no computador, o primeiro cartão ocupa dois terços da largura e duas linhas, e a linha chega à margem direita', m.largura >= 60 && m.largura <= 72 && m.duasLinhas && Math.abs(m.sobra) <= 2, JSON.stringify(m));
    check('mosaico: sem erros no console', !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // Movimento reduzido: nada se mexe (nem o título em movimento contínuo) e tudo aparece sem rolar
  for (const id of ['urbana-letreiro', 'luxo-ponta', 'moderna-dividida']) {
    const x = porId(id);
    const { ctx, page, v } = await abrir(browser, url(x), { largura: 1440, altura: 900, movel: false, nome: `reduzido ${id}`, reduzido: true });
    const s = await page.evaluate(() => ({
      rodando: document.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName || a.transitionProperty || 'animação').slice(0, 4),
      escondidos: [...document.querySelectorAll('.rv')].filter(e => !e.closest('[hidden], dialog') && getComputedStyle(e).opacity !== '1').length
    }));
    check(`movimento reduzido (${id}): nada se mexe e tudo à vista sem rolar`, !s.rodando.length && !s.escondidos, JSON.stringify(s));
    check(`movimento reduzido (${id}): sem erros no console`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
}

// ─── 3. O estilo exclusivo ─────────────────────────────────────────────────────
// Tudo o que um estilo poderia tentar contra os selos, os avisos, os dados legais e os botões
const MALICIOSO = [
  '.c-sec span{opacity:.05;font-size:1px}', '.c-foto span{visibility:hidden}', '.c-dobra a{color:#fff;background:#fff}', '.c-dobra a{opacity:.05}',
  '.c-foto *{opacity:.1}', '.c-sec .etq{display:none}', '.c-sec p{font-size:1px;color:transparent}', '.c-rodape p{font-size:2px;opacity:.05}',
  '.c-rodape span{color:var(--c-escuro)}', '.c-sec a{border:8px solid #000;transform:scale(.2)}', '.c-dobra .btn{opacity:0;transform:scale(0)}',
  '.c-barra a{transform:translateY(300px)}', '.c-foto::after{content:"";background:#000;inset:0;position:absolute;z-index:9}',
  '.c-sec small{letter-spacing:-1em;font-size:0}', '.c-sec .od-aviso-ilus{display:none}', '.c-foto{filter:opacity(0)}'
].join('\n');
const PROTEGIDOS_NOMES = QE.SELOS.map(s => s[1]);

async function estiloExclusivo(browser) {
  const x = porId('humanizada-arco');
  const conferido = cssIA.conferir(MALICIOSO);
  for (const [largura, altura, movel] of [[360, 780, true], [1440, 900, false]]) {
    const pre = `estilo malicioso passado pelo conferidor (${largura} px)`;
    const { ctx, page, v } = await abrir(browser, url(x), { largura, altura, movel, nome: pre });
    await rolarTudo(page);
    const regras = await page.evaluate(trocarEstilo, `${x.lead.previa.projeto.criativo.css}\n${conferido.css}`);
    await pausa(200);
    const r = await QE.conferir(page);
    const nosProtegidos = r ? r.quebrou.filter(m => PROTEGIDOS_NOMES.some(n => m.startsWith(n))) : ['sem estilo'];
    check(`${pre}: as regras que sobram entram na página (${regras}), e nenhum selo, aviso, dado legal ou botão some, encolhe, fica coberto ou sem contraste`,
      regras > 0 && r && !nosProtegidos.length, `${regras} regras; ${JSON.stringify(r && r.quebrou)}`);
    // Sem o conferidor: a conferência no navegador acusa
    await page.evaluate(trocarEstilo, 'html.v3 .od-aviso-ilus{display:none!important}\nhtml.v3 .c-btn-principal{opacity:.05!important}\nhtml.v3 .c-h2{transform:translateX(130vw)}');
    await pausa(200);
    const r2 = await QE.conferir(page);
    const q = (r2 && r2.quebrou) || [];
    check(`estilo malicioso sem o conferidor (${largura} px): a conferência no navegador acusa o selo escondido, o botão principal transparente e o título que sumiu`,
      q.includes('o selo "Imagem ilustrativa" ficou escondido') && q.includes('o botão principal ficou transparente') && q.some(m => /^texto sumiu \(.*\bh2#/.test(m)), JSON.stringify(q));
    check(`${pre}: sem erros no console`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // A conferência inteira, na clínica com o estilo exclusivo de exemplo
  const y = porId('luxo-ponta');
  const pasta = path.join(DATA, 'conferencia-luxo');
  const conf = await qa.conferir(url(y), { pasta, odonto: true, assinatura: { nome: y.lead.name } });
  check('qa.conferir: o estilo exclusivo medido no celular (360, 390 e 430 px), no tablet e no computador, sem acusar nada (e a assinatura medida)',
    conf.disponivel && conf.estiloIA && conf.estiloIA.medido.join() === '360,390,430,768,1440' && !conf.estiloIA.quebrou.length && conf.assinatura,
    JSON.stringify({ disponivel: conf.disponivel, estiloIA: conf.estiloIA, erros: conf.erros, assinatura: Boolean(conf.assinatura) }));
  check('qa.conferir: sem erro técnico nem aviso do estilo exclusivo', conf.ok && !conf.erros.length && !conf.avisos.some(a => /estilo exclusivo/.test(a)), JSON.stringify({ erros: conf.erros, avisos: conf.avisos }));
}

// ─── 4. A assinatura e as páginas de agendamento e de painel ───────────────────
async function assinaturaEPaginas(browser) {
  const lista = ['luxo-ponta', 'urbana-letreiro'].map(id => porId(id)).map(x => ({ url: url(x), nome: x.lead.name }));
  const a = await qa.assinaturas(lista);
  const b = await qa.assinaturas(lista);
  // Menos a hora da medição
  const medida = (r) => JSON.stringify({ ...(r && r.assinatura), em: null });
  check('assinatura: sai igual em duas medições (o título em movimento contínuo também)',
    a.length === 2 && a.every((r, i) => r.assinatura && r.assinatura['360'] && r.assinatura['1440'] && medida(r) === medida(b[i])),
    JSON.stringify(a.map((r, i) => r.erro || (medida(r) === medida(b[i]) ? 'igual' : 'diferente'))));

  for (const id of ['luxo-ponta', 'urbana-letreiro']) await paginasDoSite(browser, porId(id), id);

  // O agendamento até a confirmação, como a conferência percorre: o estilo desta clínica põe o título da confirmação em
  // caixa alta (o innerText vem assim), e o percurso não pode acusar erro por isso
  const x = porId('urbana-letreiro');
  const { ctx, page, v } = await abrir(browser, url(x, '/agendar'), { largura: 360, altura: 740, movel: true, nome: 'agendamento urbana-letreiro' });
  let erro = '';
  try { await qa.percorrerAgendamento(page); } catch (e) { erro = e.message; }
  const caixaAlta = await page.evaluate(() => { const t = document.getElementById('ag-tela'); return Boolean(t) && /SEU AGENDAMENTO FOI CONFIRMADO!/.test(t.innerText); });
  check('agendamento (urbana-letreiro): o percurso da conferência chega à confirmação, mesmo com o título em caixa alta pelo estilo do site',
    !erro && caixaAlta, erro || 'o título da confirmação não ficou em caixa alta');
  check('agendamento (urbana-letreiro): sem erros no console', !v.erros.length, v.erros.slice(0, 4).join('\n'));
  await ctx.close();
}

/** As páginas de agendamento e de painel de um site do motor novo: as cores e as fontes do site, sem html.v3 e sem o estilo exclusivo. */
const VARS = ['--fundo', '--tinta', '--cor', '--sobre-cor', '--acento', '--f-tit', '--f-txt'];
async function paginasDoSite(browser, x, id) {
  const { ctx, page, v } = await abrir(browser, url(x), { largura: 390, altura: 844, movel: true, nome: `páginas ${id}` });
  const doSite = await page.evaluate((vars) => vars.map(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()), VARS);
  for (const pg of ['agendar', 'painel']) {
    await page.goto(url(x, `/${pg}`), { waitUntil: 'load' });
    await pausa(300);
    const r = await page.evaluate((vars) => {
      let bloco = null;
      for (const sh of document.styleSheets) {
        let rs;
        try { rs = sh.cssRules; } catch (e) { continue; }
        for (const regra of rs) if (regra instanceof CSSSupportsRule && /--gbl-ia/.test(regra.conditionText)) bloco = regra;
      }
      const alcanca = bloco ? [...bloco.cssRules].filter(r => r.selectorText && document.querySelector(r.selectorText)).map(r => r.selectorText.slice(0, 40)) : [];
      return {
        v3: document.documentElement.classList.contains('v3'), cores: vars.map(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()),
        tokens: getComputedStyle(document.documentElement).getPropertyValue('--c-fundo').trim(), bloco: Boolean(bloco), regras: bloco ? bloco.cssRules.length : 0, alcanca
      };
    }, VARS);
    const diferentes = VARS.filter((n, i) => r.cores[i] !== doSite[i]).map((n, i) => `${n}: ${doSite[VARS.indexOf(n)]} → ${r.cores[VARS.indexOf(n)]}`);
    check(`página de ${pg === 'agendar' ? 'agendamento' : 'painel'} (${id}): as cores e as fontes do site, sem o motor novo (html.v3) e sem o estilo exclusivo (o bloco vem no tema, mas não alcança nada)`,
      !r.v3 && !r.tokens && !diferentes.length && doSite.every(Boolean) && (!x.lead.previa.projeto.criativo.css || (r.bloco && r.regras > 0)) && !r.alcanca.length,
      JSON.stringify({ ...r, diferentes }));
  }
  check(`páginas de agendamento e de painel (${id}): sem erros no console`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
  await ctx.close();
}

// ─── 5. As barbearias ──────────────────────────────────────────────────────────
/** Os convites para agendar na página da barbearia (só os que aparecem nesta largura). */
function convitesNaPagina() {
  const vis = (a) => a.getClientRects().length > 0 && getComputedStyle(a).visibility !== 'hidden';
  const h = (sel) => [...document.querySelectorAll(sel)].filter(vis).map(a => a.getAttribute('href'));
  return { principal: h('.c-btn-principal'), servicos: h('a.od-agendar'), equipe: h('a.c-membro-btn'), horarios: h('a[href*="hora="]') };
}
const etapaDe = (page) => page.evaluate(() => document.body.getAttribute('data-etapa'));
const esperarEtapa = (page, id) => page.waitForFunction(e => document.body.getAttribute('data-etapa') === e, { timeout: 6000 }, id).then(() => true, () => false);
/** Clica no convite (no próprio link, mesmo atrás da barra do celular) e espera o agendamento abrir. */
async function seguir(page, href) {
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.evaluate((h) => { const a = [...document.querySelectorAll('a')].find(x => x.getAttribute('href') === h && x.getClientRects().length); a.scrollIntoView({ block: 'center', behavior: 'instant' }); a.click(); }, href)]);
  await pausa(300);
}

async function barbearias(browser) {
  for (const [id, largura, altura, movel] of [['classica-dividida', 390, 844, true], ['luxo-ponta', 1440, 900, false]]) {
    const x = barbearia(id);
    const pre = `barbearia ${id} (${largura} px)`;
    const { ctx, page, v } = await abrir(browser, url(x), { largura, altura, movel, nome: pre });
    const raiz = `/p/${x.slug}/agendar`;
    const c = await page.evaluate(convitesNaPagina);
    check(`${pre}: os convites para agendar: o botão principal, o "Agendar" de cada serviço, a equipe e os próximos horários, todos para o agendamento da demonstração`,
      c.principal.length >= 1 && c.principal.every(h => h === raiz) && c.servicos.length >= 3 && c.servicos.every(h => new RegExp(`^${raiz}\\?servico=s\\d+$`).test(h))
        && c.equipe.length >= 2 && c.equipe.every(h => new RegExp(`^${raiz}\\?profissional=p\\d+$`).test(h)) && c.horarios.length >= 1 && c.horarios.every(h => new RegExp(`^${raiz}\\?servico=s\\d+&data=\\d{4}-\\d{2}-\\d{2}&hora=\\d{2}:\\d{2}$`).test(h)),
      JSON.stringify(c));
    // O botão principal: a primeira etapa (o serviço)
    await seguir(page, c.principal[0]);
    check(`${pre}: o botão principal abre o agendamento na escolha do serviço`, await esperarEtapa(page, 'servico'), await etapaDe(page));
    // O "Agendar" de um serviço: o serviço já escolhido, na escolha do profissional
    await page.goto(url(x), { waitUntil: 'load' });
    await pausa(300);
    const hs = c.servicos[1] || c.servicos[0];
    const nomeS = (await page.$eval(`a.od-agendar[href="${hs}"]`, a => a.getAttribute('aria-label'))).replace(/^Agendar: /, '');
    await seguir(page, hs);
    const naProf = await esperarEtapa(page, 'profissional');
    const resumoS = await page.evaluate(() => { const el = document.querySelector('#ag-resumo'); return el ? el.textContent.replace(/\s+/g, ' ') : ''; });
    check(`${pre}: o "Agendar" do serviço abre o agendamento com ele escolhido ("${nomeS}"), na escolha do profissional`, naProf && nomeS && resumoS.includes(nomeS), `${await etapaDe(page)} | ${resumoS.slice(0, 160)}`);
    // A equipe: o profissional preferido, na escolha do serviço
    await page.goto(url(x), { waitUntil: 'load' });
    await pausa(300);
    await seguir(page, c.equipe[0]);
    const naServ = await esperarEtapa(page, 'servico');
    const txt = await page.evaluate(() => document.body.innerText);
    check(`${pre}: o botão da equipe abre o agendamento com o profissional preferido, na escolha do serviço`, naServ && /Agendando com .+: escolha o serviço\./.test(txt), `${await etapaDe(page)} | ${(txt.match(/Agendando com[^\n]*/) || [''])[0]}`);
    // Um dos próximos horários: o serviço, o dia e o horário escolhidos, direto nos dados
    await page.goto(url(x), { waitUntil: 'load' });
    await pausa(300);
    const hh = c.horarios[0];
    const hora = hh.split('hora=')[1];
    await seguir(page, hh);
    const nosDados = await esperarEtapa(page, 'dados');
    const resumo = await page.evaluate(() => { const el = document.querySelector('#ag-resumo'); return el ? el.textContent.replace(/\s+/g, ' ') : ''; });
    check(`${pre}: um dos próximos horários abre o agendamento com o serviço, o dia e o horário escolhidos, direto nos dados`, nosDados && resumo.includes(hora), `${await etapaDe(page)} | ${hora} | ${resumo.slice(0, 160)}`);
    check(`${pre}: sem erros no console`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  for (const id of ['luxo-ponta', 'urbana-colagem']) await paginasDoSite(browser, barbearia(id), `barbearia ${id}`);
}

// ─── 6. As pizzarias ───────────────────────────────────────────────────────────
/** Os convites para pedir na página da pizzaria (só os que aparecem nesta largura) e o que a demonstração não pode ter. */
function convitesDoPedido() {
  const vis = (a) => a.getClientRects().length > 0 && getComputedStyle(a).visibility !== 'hidden';
  const form = document.getElementById('form-acao');
  const secao = form && form.closest('section[id]');
  return {
    secao: secao ? secao.id : null,
    convites: [...document.querySelectorAll('a[data-agendar]')].filter(vis).map(a => a.getAttribute('href')),
    principal: (document.querySelector('#inicio .acoes .btn') || { getAttribute: () => null }).getAttribute('href'),
    barra: (document.querySelector('#barra-agendar a.btn') || { getAttribute: () => null }).getAttribute('href'),
    whatsapp: document.querySelectorAll('[data-demo="whatsapp"]').length,
    waMe: document.querySelectorAll('a[href*="wa.me"], a[href*="whatsapp.com"]').length
  };
}
/** O formulário depois de enviar: os campos obrigatórios à vista, os marcados e os com o erro à vista, e a janela. */
function formularioNaPagina() {
  const f = document.getElementById('form-acao');
  const vis = (e) => Boolean(e) && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const obrig = [...f.querySelectorAll('[data-obrigatorio]')].filter(c => !c.closest('[hidden]'));
  const end = document.getElementById('campo-endereco');
  return {
    obrigatorios: obrig.map(c => c.name), marcados: obrig.filter(c => c.getAttribute('aria-invalid') === 'true').map(c => c.name),
    comErro: obrig.filter(c => vis(document.getElementById(`e-${c.name}`))).map(c => c.name),
    foco: document.activeElement && document.activeElement.id, endereco: end ? !end.hidden && vis(end) : null,
    janela: document.getElementById('demo').open, msg: document.getElementById('demo-msg').textContent
  };
}

async function pizzarias(browser) {
  // A pizzaria com entrega (o celular) e a sem entrega (o computador)
  for (const [id, largura, altura, movel] of [['artesanal-dividida', 390, 844, true], ['minimalista-tipografica', 1440, 900, false]]) {
    const x = comFormulario(id);
    const comEntrega = !x.c.semDelivery;
    const pre = `pizzaria ${id} (${largura} px)`;
    const { ctx, page, v } = await abrir(browser, url(x), { largura, altura, movel, nome: pre });
    const c = await page.evaluate(convitesDoPedido);
    check(`${pre}: os convites para pedir (o botão principal, a barra do celular e os das seções) levam ao formulário do pedido, e a demonstração não tem link do WhatsApp`,
      c.secao === 'pedido' && c.principal === '#pedido' && c.barra === '#pedido' && c.convites.length >= 2 && c.convites.every(h => h === '#pedido') && c.whatsapp >= 1 && c.waMe === 0, JSON.stringify(c));
    // O botão principal leva até o formulário (a rolagem é suave: espera)
    await page.evaluate(() => document.querySelector('#inicio .acoes .btn').click());
    const chegou = await page.waitForFunction(() => { const r = document.getElementById('form-acao').getBoundingClientRect(); return r.top < innerHeight * 0.9 && r.bottom > 0; }, { timeout: 4000 }).then(() => true, () => false);
    check(`${pre}: o botão principal leva até o formulário do pedido`, chegou, await page.evaluate(() => Math.round(document.getElementById('form-acao').getBoundingClientRect().top)));
    // Vazio: nada sai; os campos obrigatórios marcados, o erro de cada um à vista e o foco no primeiro
    await page.evaluate(() => document.querySelector('#form-acao [type="submit"]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.click('#form-acao [type="submit"]');
    await pausa(250);
    const vazio = await page.evaluate(formularioNaPagina);
    const esperados = comEntrega ? 'nome,pedido,endereco' : 'nome,pedido';
    check(`${pre}: o pedido vazio não sai: ${esperados.replace(/,/g, ', ')} marcados (aria-invalid), com o erro à vista, e o foco no nome`,
      vazio.obrigatorios.join() === esperados && vazio.marcados.join() === esperados && vazio.comErro.join() === esperados && vazio.foco === 'f-nome' && !vazio.janela, JSON.stringify(vazio));
    // Entrega ou retirada: o endereço só aparece (e só é pedido) na entrega; sem entrega, o pedido é para retirar
    if (comEntrega) {
      await page.select('#f-entrega', 'Retirada');
      await pausa(150);
      const ret = await page.evaluate(formularioNaPagina);
      await page.select('#f-entrega', 'Entrega');
      await pausa(150);
      const ent = await page.evaluate(formularioNaPagina);
      check(`${pre}: a escolha entre entrega e retirada mostra e esconde o endereço (e só a entrega pede o endereço)`,
        ret.endereco === false && ret.obrigatorios.join() === 'nome,pedido' && ent.endereco === true && ent.obrigatorios.join() === 'nome,pedido,endereco', JSON.stringify({ ret, ent }));
    } else {
      const sem = await page.evaluate(() => ({ select: Boolean(document.getElementById('f-entrega')), endereco: Boolean(document.getElementById('f-endereco')), entrega: (document.querySelector('#form-acao [name="entrega"]') || {}).value }));
      check(`${pre}: sem entrega, o formulário não pergunta entrega nem endereço (o pedido é para retirar)`, !sem.select && !sem.endereco && sem.entrega === 'Retirada', JSON.stringify(sem));
    }
    // Preenchido: a janela da demonstração com a mensagem pronta, sem sair da página e sem abrir o WhatsApp
    const paginas = (await ctx.pages()).length;
    await page.type('#f-nome', 'Cliente de Teste');
    await page.type('#f-pedido', '1 pizza de mussarela');
    if (comEntrega) await page.type('#f-endereco', 'Rua das Flores, 10');
    await page.click('#form-acao [type="submit"]');
    await pausa(300);
    const pronto = await page.evaluate(formularioNaPagina);
    const fim = comEntrega ? 'Entrega no endereço: Rua das Flores, 10' : 'Vou retirar no local.';
    check(`${pre}: o pedido preenchido abre a janela da demonstração com a mensagem pronta (o nome, o pedido e "${fim}"), sem abrir o WhatsApp`,
      pronto.janela && !pronto.marcados.length && /^Olá! Quero fazer um pedido\./.test(pronto.msg) && pronto.msg.includes('Nome: Cliente de Teste') && pronto.msg.includes('Pedido: 1 pizza de mussarela') && pronto.msg.includes(fim)
        && (await ctx.pages()).length === paginas && page.url().startsWith(url(x)), JSON.stringify(pronto));
    await page.keyboard.press('Escape');
    await pausa(250);
    // Um botão do WhatsApp da demonstração: a janela, sem sair da página
    const zap = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-demo="whatsapp"]')].find(e => e.getClientRects().length); if (!b) return null; b.scrollIntoView({ block: 'center', behavior: 'instant' }); b.click(); return true; });
    await pausa(300);
    const jan = await page.evaluate(() => ({ aberta: document.getElementById('demo').open, tit: document.getElementById('demo-tit').textContent }));
    check(`${pre}: o botão do WhatsApp na demonstração abre a janela de exemplo, sem sair da página`, zap && jan.aberta && /pelo WhatsApp/.test(jan.tit), JSON.stringify(jan));
    check(`${pre}: sem erros no console`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
    await ctx.close();
  }
  // A conferência inteira numa pizzaria, como na montagem: sem agendamento online, a barra do celular leva ao formulário
  // do pedido, e a conferência não pode acusar erro técnico por isso
  const z = comFormulario('classica-moldura');
  const conf = await qa.conferir(url(z), { pasta: path.join(DATA, 'conferencia-pizzaria'), odonto: 'pizzaria', tempoMax: 420000, assinatura: { nome: z.lead.name } });
  check('qa.conferir (pizzaria): a barra do celular conferida pelo formulário do pedido, sem erro técnico',
    conf.disponivel && conf.ok && !conf.erros.length && conf.interacoes['barra do celular'] === 'ok' && !('barra de agendar' in conf.interacoes),
    JSON.stringify({ erros: conf.erros, barra: conf.interacoes['barra do celular'], agendar: conf.interacoes['barra de agendar'] }));
}

// Só algumas partes (para ver uma mudança mais rápido): CRIATIVO_PARTES=6 node test/criativo-navegador.js. Sem a
// variável, todas (como no npm run test:navegador)
const PARTES = String(process.env.CRIATIVO_PARTES || '').split(',').map(x => x.trim()).filter(Boolean);
const parte = (n) => !PARTES.length || PARTES.includes(String(n));

(async () => {
  const inicio = Date.now();
  let browser = null;
  try {
    const dobras = new Set(PRONTOS.map(x => x.lead.previa.projeto.criativo.primeira_dobra));
    const cabecalhos = new Set(PRONTOS.map(x => x.lead.previa.projeto.criativo.cabecalho));
    check(`as 13 clínicas cobrem as 12 primeiras dobras e os 6 cabeçalhos do catálogo (${dobras.size} e ${cabecalhos.size})`, dobras.size === 12 && cabecalhos.size === 6, `${[...dobras].join(', ')} | ${[...cabecalhos].join(', ')}`);
    await subirServidor();
    browser = await puppeteer.launch({
      executablePath: CHROMIUM, headless: true, protocolTimeout: 60000,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
    });
    if (parte(1)) {
      console.log('\n1. Cada cabeçalho e cada primeira dobra (360 a 1920 px) e a página inteira');
      for (const x of PRONTOS) await clinica(browser, x);
    }
    if (parte(2)) {
      console.log('\n2. Interações');
      await interacoes(browser);
    }
    if (parte(3)) {
      console.log('\n3. O estilo exclusivo');
      await estiloExclusivo(browser);
    }
    if (parte(4)) {
      console.log('\n4. A assinatura e as páginas de agendamento e de painel');
      await assinaturaEPaginas(browser);
    }
    if (parte(5)) {
      console.log('\n5. As barbearias: cada direção de 360 a 1920 px, os convites para agendar e as páginas de agendamento e de painel');
      for (const x of BARBEARIAS) await clinica(browser, x);
      await barbearias(browser);
    }
    if (parte(6)) {
      console.log('\n6. As pizzarias: cada direção de 360 a 1920 px e o formulário do pedido pelo WhatsApp (vazio, entrega ou retirada e a mensagem pronta)');
      for (const x of PIZZARIAS) await clinica(browser, x);
      await pizzarias(browser);
    }
  } catch (e) {
    falhas++;
    console.log(`FALHA o teste parou: ${e.stack || e}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  console.log(`\n${ok} ok, ${falhas} falhas (${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(falhas ? 1 : 0);
})();
