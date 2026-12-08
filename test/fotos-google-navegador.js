/**
 * Teste no navegador das fotos do Google ao vivo nos sites que já existem (a regra do Google Maps Platform). npm run
 * test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * As prévias antigas dos 3 nichos (odontologia, barbearia e pizzaria; o desenho de antes e o motor novo), guardadas
 * como eram antes da regra e migradas ao iniciar (src/migracao-fotos-google.js), com o Google falso (a lista de fotos e
 * o endereço de cada foto) e as fotos servidas pelo próprio teste no endereço do Google (lh3.googleusercontent.com):
 * nada sai para a internet. O sistema sobe neste processo.
 * Em 360 e 1440 px, como uma pessoa abre o site:
 * - nenhuma imagem quebrada, nenhum erro no console, nenhuma requisição que falhe, sem rolagem lateral; cada foto do
 *   Google chega pelo endereço do Google (302), dentro da política de segurança da página; a página não leva a chave
 *   nem o nome das fotos no Google;
 * - cada foto do Google à vista tem o crédito: o selo por cima da foto ("Google Maps", quem publicou e o link para
 *   denunciar a foto; na foto que abre ampliada, os links ficam na foto ampliada) ou a legenda com o link de quem
 *   publicou (e o link para denunciar num selo por cima da foto); o selo dentro da foto, sem cobrir texto, botão ou
 *   ícone da página; o crédito inteiro à vista (cortado só na miniatura que abre ampliada);
 * - o crédito não muda o desenho: a página com o crédito e a mesma página sem o script e o estilo do crédito têm cada
 *   peça no mesmo lugar e do mesmo tamanho;
 * - a foto ampliada: quem publicou (com o link do perfil), "Google Maps" e o link para denunciar a foto;
 * - com movimento (sem a preferência de movimento reduzido), depois de rolar a página: o crédito em cada foto à vista;
 * - a conferência do sistema: blocos neutros no lugar das fotos, nenhum pedido de foto ao Google, sem o crédito e sem o
 *   nome de quem publicou;
 * - o Google fora do ar: o site sai sem as fotos do Google, sem imagem quebrada e sem erro.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

// O sistema sobe aqui mesmo, com uma pasta de dados própria (antes de carregar qualquer módulo que lê a pasta). Cada
// página aberta é um visitante diferente (TRUST_PROXY: o endereço vem do cabeçalho, como atrás do proxy da Railway)
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-google-navegador-'));
const PORTA = 7750 + Math.floor(Math.random() * 200);
const CHAVE = 'chave-google-falsa-do-teste-789';
Object.assign(process.env, {
  DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '',
  GOOGLE_PLACES_API_KEY: CHAVE, TRUST_PROXY: '1', PREVIA_URL: `http://127.0.0.1:${PORTA}`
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
const { Jimp } = require('jimp');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');
const CC = require('./fixtures/criativo-casos');
const BB = require('./fixtures/criativo-casos-barbearia');
const PZ = require('./fixtures/criativo-casos-pizzaria');
const ANTIGA = require('./fixtures/odontologia-antiga.json');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${String(extra).slice(0, 900)}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const BASE = `http://127.0.0.1:${PORTA}`;
const AGORA = Date.now();
const DIA = 86400000;
const iso = (ms) => new Date(ms).toISOString();

// ─── Google falso (Places API nova) ──────────────────────────────────────────
const G = { fotos: {}, falhar: new Set(), listas: 0, midias: 0, chaves: new Set() };
const URIS = new Map(); // o endereço de cada foto no Google → { w, h, j } (o tamanho que o Google mandaria)
const PERFIL = (j) => `https://maps.google.com/maps/contrib/fgn-${j}`;
const DENUNCIAR = (placeId, j) => `https://www.google.com/local/imagery/report/?cb_client=maps_api_places&image_key=fgn-${placeId}-${j}`;
const google = http.createServer((req, res) => {
  G.chaves.add(String(req.headers['x-goog-api-key'] || ''));
  const json = (st, o) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const l = req.url.match(/^\/places\/([\w-]+)$/);
  if (l && req.headers['x-goog-fieldmask'] === 'id,photos') {
    G.listas++;
    if (G.falhar.has(l[1])) return json(500, { error: { message: 'Erro interno (teste)' } });
    return json(200, {
      id: l[1],
      photos: (G.fotos[l[1]] || []).map((f, j) => ({
        name: `places/${l[1]}/photos/n${j}`, widthPx: f.w, heightPx: f.h,
        authorAttributions: [{ displayName: f.autor, uri: PERFIL(j), photoUri: '//lh3.googleusercontent.com/a/fgn' }],
        flagContentUri: DENUNCIAR(l[1], j), googleMapsUri: `https://www.google.com/maps/place//data=fgn-${l[1]}-${j}`
      }))
    });
  }
  if (l) return json(200, { id: l[1], businessStatus: 'OPERATIONAL' });
  const m = req.url.match(/^\/places\/([\w-]+)\/photos\/n(\d+)\/media\?maxWidthPx=(\d+)&skipHttpRedirect=true$/);
  const f = m && (G.fotos[m[1]] || [])[Number(m[2])];
  if (!f) return json(404, { error: { message: 'não encontrado (teste)' } });
  G.midias++;
  const w = Math.min(Number(m[3]), f.w);
  const uri = `https://lh3.googleusercontent.com/place-photos/fgn-${m[1]}-n${m[2]}=w${m[3]}`;
  URIS.set(uri, { w, h: Math.round((w * f.h) / f.w), j: Number(m[2]) });
  json(200, { name: `places/${m[1]}/photos/n${m[2]}/media`, photoUri: uri });
});

// As fotos no endereço do Google, servidas pelo teste (cores diferentes; o tamanho que o Google mandaria)
const CORES = [0x6b8fa3ff, 0xa38b6bff, 0x7da36bff, 0x8b6ba3ff, 0xa36b7dff];
const JPEGS = new Map();
function jpeg(w, h, j) {
  const chave = `${w}x${h}-${j % CORES.length}`;
  if (!JPEGS.has(chave)) JPEGS.set(chave, new Jimp({ width: w, height: h, color: CORES[j % CORES.length] }).getBuffer('image/jpeg'));
  return JPEGS.get(chave);
}

// ─── Os sites, guardados como eram antes da regra ────────────────────────────
// Na lista do Google, as fotos na mesma ordem (e orientação) de antes: as da própria empresa com o nome dela, as dos
// clientes com nomes fictícios (um nome comprido, para o crédito numa foto estreita)
const LONGO = 'Maria Aparecida dos Santos Fictícia';
const CLIENTES = (j) => (j === 3 ? LONGO : `Cliente Fictício ${String.fromCharCode(65 + j)}`);
function preparar(lead, { id, placeId }) {
  Object.assign(lead, { id, placeId, status: 'novo' });
  Object.assign(lead.previa, { criadaEm: iso(AGORA - DIA), expiraEm: iso(AGORA + 20 * DIA), desativadaEm: null });
  const daEmpresa = (j) => { const f = (lead.previa.fotos || []).find(x => x.i === j); return f ? Boolean(f.daEmpresa) : j % 2 === 0; };
  G.fotos[placeId] = (lead.photos || []).map((p, j) => ({ w: p.width, h: p.height, autor: daEmpresa(j) ? lead.name : CLIENTES(j) }));
  return lead;
}
const antiga = (rotulo) => copia(ANTIGA.casos.find(c => c.rotulo === rotulo).lead);
/** Um site do desenho de antes (barbearia e pizzaria), com 6 fotos do Google (deitadas e em pé). */
function desenhoDeAntes(base, projeto, { slug, abertura, v }) {
  const fotos = Array.from({ length: 6 }, (_, k) => ({ i: k, name: `places/x/photos/F${k + 1}`, autor: `Autor ${k % 3}`, daEmpresa: k % 2 === 0, w: k % 2 ? 1200 : 1600, h: k % 2 ? 1600 : 1067, luz: [0.2, 0.55, 0.85][k % 3] }));
  const p = copia(projeto);
  p.direcao.abertura = abertura;
  p.direcao.capa = 1;
  p.direcao.fotos = fotos.map((f, k) => ({ n: k + 1, uso: ['galeria', 'sobre', 'galeria', 'galeria', 'galeria', 'galeria'][k], alt: `Foto ${k + 1}` }));
  p.secoes = p.secoes.map((s, i) => (pj.SECOES[s.tipo] ? { ...s, variante: pj.SECOES[s.tipo][(i + v) % pj.SECOES[s.tipo].length] } : s));
  const lead = copia(base);
  lead.photos = fotos.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  lead.previa = { versao: 2, slug, projeto: pj.conferir(p, lead, { totalFotos: fotos.length }).projeto, fotos };
  return lead;
}
const SITES = [
  { nome: 'odontologia (antes, foto atrás do título)', lead: preparar(antiga('moderna/imersiva-5'), { id: 'fgn-od-imersiva', placeId: 'PlaceFgnOdImersiva' }) },
  { nome: 'odontologia (antes, mosaico)', lead: preparar(antiga('multidisciplinar/mosaico-5'), { id: 'fgn-od-mosaico', placeId: 'PlaceFgnOdMosaico' }) },
  { nome: 'pizzaria (antes)', lead: preparar(desenhoDeAntes(fx.PIZZARIA, fx.PROJETO_PIZZARIA, { slug: 'pizzaria-fgnav', abertura: 'imersiva', v: 1 }), { id: 'fgn-pz2', placeId: 'PlaceFgnPz2' }) },
  { nome: 'barbearia (antes)', lead: preparar(desenhoDeAntes(fx.BARBEARIA, fx.PROJETO_BARBEARIA, { slug: 'barbearia-fgnav', abertura: 'dividida', v: 2 }), { id: 'fgn-bb2', placeId: 'PlaceFgnBb2' }) },
  { nome: 'odontologia (motor novo)', lead: preparar(CC.leadDe(CC.CASOS.find(c => c.id === 'luxo-ponta')).lead, { id: 'fgn-od3', placeId: 'PlaceFgnOd3' }) },
  { nome: 'barbearia (motor novo)', lead: preparar(BB.leadDe(BB.CASOS.find(c => c.id === 'urbana-colagem')).lead, { id: 'fgn-bb3', placeId: 'PlaceFgnBb3' }) },
  { nome: 'pizzaria (motor novo)', lead: preparar(PZ.leadDe(PZ.CASOS.find(c => c.id === 'imersiva-ponta')).lead, { id: 'fgn-pz3', placeId: 'PlaceFgnPz3' }) }
];
// O Google fora do ar para esta empresa (a lista responde com erro)
const FORA = { nome: 'barbearia com o Google fora do ar', lead: preparar(BB.leadDe(BB.CASOS.find(c => c.id === 'artesanal-moldura')).lead, { id: 'fgn-fora', placeId: 'PlaceFgnFora' }) };
G.falhar.add('PlaceFgnFora');
const url = (s) => `${BASE}/p/${s.lead.previa.slug}`;
// Os nomes dos clientes (a conferência não pode mostrar nenhum)
const NOMES_DE_CLIENTES = [...new Set(Object.values(G.fotos).flat().map(f => f.autor).filter(a => a === LONGO || a.startsWith('Cliente Fictício')))];

async function subirServidor() {
  await new Promise(r => google.listen(0, '127.0.0.1', r));
  process.env.PLACES_BASE_URL = `http://127.0.0.1:${google.address().port}`;
  fs.writeFileSync(path.join(DATA, 'leads.json'), JSON.stringify([...SITES, FORA].map(s => s.lead)));
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url(SITES[0]), { headers: qa.cabecalhos() })).status === 200) return; } catch (e) { /* ainda subindo */ }
    await pausa(100);
  }
  throw new Error('o servidor não subiu');
}

// ─── O navegador ─────────────────────────────────────────────────────────────
const UA = {
  celular: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  computador: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
};
const TELAS = { 360: { width: 360, height: 740, isMobile: true, hasTouch: true }, 1440: { width: 1440, height: 900, isMobile: false, hasTouch: false } };
let visitante = 0;

/** Erros do console, bloqueios da política de segurança e requisições que falharam. */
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

/**
 * Abre o site como uma pessoa (ou como a conferência do sistema). As fotos no endereço do Google vêm do teste; nada sai
 * para a internet. semCredito: o script e o estilo do crédito chegam vazios (a mesma página, sem o crédito).
 */
async function abrir(browser, site, largura, { conferencia = false, semCredito = false, reduzido = true } = {}) {
  const tela = TELAS[largura];
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ ...tela, deviceScaleFactor: 1 });
  visitante++;
  if (conferencia) await page.setExtraHTTPHeaders(qa.cabecalhos());
  else {
    await page.setUserAgent(tela.isMobile ? UA.celular : UA.computador);
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `198.51.100.${(visitante % 250) + 1}` });
  }
  if (reduzido) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const rede = { google: [], desconhecidas: [], fotos: [], fora: [] };
  await page.setRequestInterception(true);
  const tratar = async (r) => {
    const u = r.url();
    if (u.startsWith('https://lh3.googleusercontent.com/')) {
      rede.google.push(u);
      const f = URIS.get(u);
      if (!f) { rede.desconhecidas.push(u); return r.respond({ status: 404, contentType: 'text/plain', body: '' }); }
      return r.respond({ status: 200, contentType: 'image/jpeg', body: await jpeg(f.w, f.h, f.j) });
    }
    if (semCredito && /\/p\/arquivos\/google-credito\.(js|css)$/.test(u)) {
      return r.respond({ status: 200, contentType: u.endsWith('.js') ? 'application/javascript' : 'text/css', body: '' });
    }
    if (!u.startsWith(BASE) && !/^(data|blob|about):/.test(u)) { rede.fora.push(u); return r.abort(); }
    return r.continue();
  };
  // Depois que a página fecha, os pedidos que ainda estavam no caminho não importam
  page.on('request', (r) => { tratar(r).catch(() => {}); });
  page.on('response', (r) => {
    const m = r.url().match(/\/p\/[^/]+\/foto\/(\d+)\/(\d+)$/);
    if (m) rede.fotos.push({ k: Number(m[1]), status: r.status(), tipo: r.headers()['content-type'] || '', destino: r.headers().location || '' });
  });
  const v = await vigiar(page, `${site.lead.previa.slug} ${largura}px`);
  await page.goto(url(site), { waitUntil: 'load' });
  await page.evaluate(() => (document.fonts ? document.fonts.ready.then(() => true) : true));
  await pausa(250);
  return { ctx, page, v, rede };
}

/** Rola a página até o fim, devagar (as fotos carregam e as seções aparecem), e volta para o topo. */
async function rolarTudo(page) {
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  const passo = await page.evaluate(() => Math.round(innerHeight * 0.6));
  for (let y = 0; y <= altura; y += passo) { await page.evaluate(yy => window.scrollTo(0, yy), y); await pausa(70); }
  await pausa(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await pausa(400);
}

// ─── Na página ───────────────────────────────────────────────────────────────
/** As fotos do Google da página, o crédito de cada uma e o que o selo cobre. */
function analisarNaPagina(slug) {
  const re = new RegExp(`^/p/${slug}/foto/(\\d+)/(\\d+)$`);
  const vw = document.documentElement.clientWidth;
  const oculto = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return true;
    }
    return false;
  };
  const caixa = (r) => ({ l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) });
  const links = (el) => [...el.querySelectorAll('a')].map(a => ({ t: a.textContent, href: a.getAttribute('href'), alvo: a.target, rel: a.rel }));
  const selos = [...document.querySelectorAll('.gbl-gm')].map(c => ({ el: c, r: c.getBoundingClientRect() }));
  let dados = {};
  try { dados = JSON.parse(document.getElementById('gbl-google-fotos').textContent).f || {}; } catch (e) { /* sem o bloco */ }
  const fotos = [];
  document.querySelectorAll('img').forEach((img) => {
    if (img.id === 'lb-img') return;
    let caminho = '';
    try { caminho = new URL(img.getAttribute('src') || '', location.href).pathname; } catch (e) { /* sem endereço */ }
    const m = re.exec(caminho);
    if (!m) return;
    // A parte da foto que aparece: as molduras cortam a foto; um carrossel não (a pessoa rola até a foto)
    const r = img.getBoundingClientRect();
    let L = r.left; let T = r.top; let R = r.right; let B = r.bottom;
    let rolaX = false; let rolaY = false;
    for (let e = img.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      // Acima de um carrossel, o que corta não vale para a foto: ela anda dentro do carrossel
      const cortaX = !rolaX && /hidden|clip/.test(cs.overflowX); const cortaY = !rolaY && /hidden|clip/.test(cs.overflowY);
      if (/auto|scroll/.test(cs.overflowX)) rolaX = true;
      if (/auto|scroll/.test(cs.overflowY)) rolaY = true;
      if (!cortaX && !cortaY) continue;
      const q = e.getBoundingClientRect();
      if (cortaX) { L = Math.max(L, q.left); R = Math.min(R, q.right); }
      if (cortaY) { T = Math.max(T, q.top); B = Math.min(B, q.bottom); }
    }
    if (!rolaX) { L = Math.max(L, 0); R = Math.min(R, vw); }
    // Na tela agora (o carrossel corta o que está fora dele): a foto de um carrossel fora da tela só carrega quando chega
    let l2 = Math.max(r.left, 0); let r2 = Math.min(r.right, vw);
    for (let e = img.parentElement; e && e !== document.body; e = e.parentElement) {
      if (getComputedStyle(e).overflowX !== 'visible') { const q = e.getBoundingClientRect(); l2 = Math.max(l2, q.left); r2 = Math.min(r2, q.right); }
    }
    const fig = img.closest('figure');
    const leg = fig ? fig.querySelector('figcaption.gbl-leg') : null;
    const meus = selos.filter(s => s.el.classList.contains('gbl-pronto') && s.r.left >= L - 1 && s.r.right <= R + 1 && s.r.top >= T - 1 && s.r.bottom <= B + 1);
    fotos.push({
      k: Number(m[1]),
      aVista: !oculto(img) && R - L >= 40 && B - T >= 30,
      carregada: img.complete && img.naturalWidth > 0,
      naTela: r2 - l2 >= 1,
      ampliada: Boolean(img.closest('.foto')),
      emBotao: Boolean(img.closest('button, a')),
      dados: dados[m[1]] || null,
      legenda: leg ? { texto: leg.textContent, links: links(leg) } : null,
      selos: meus.map(s => {
        // O texto do selo: no selo compacto, o texto corta dentro dele; nos outros, na borda de dentro do selo
        const txt = s.el.querySelector('.gbl-txt') || s.el;
        const compacto = s.el.classList.contains('gbl-compacto');
        const caixaDoTexto = compacto ? txt : s.el;
        const limite = compacto ? txt.getBoundingClientRect().right : s.r.right - parseFloat(getComputedStyle(s.el).paddingRight);
        const rg = document.createRange();
        rg.selectNodeContents(txt.firstChild);
        return {
          texto: s.el.textContent, links: links(s.el),
          cortado: caixaDoTexto.scrollWidth > caixaDoTexto.clientWidth + 1 || s.el.scrollHeight > s.el.clientHeight + 1,
          gmInteiro: /^Google Maps/.test(txt.firstChild.textContent) && rg.getBoundingClientRect().right <= limite + 0.5,
          abrir: compacto && Boolean(s.el.querySelector('button.gbl-abrir')), aberto: s.el.classList.contains('gbl-aberto'), caixa: caixa(s.r)
        };
      }),
      caixa: caixa({ left: L, top: T, right: R, bottom: B })
    });
  });
  // O selo não cobre texto, botão nem ícone da página, nem outro selo
  const cobertos = [];
  const todos = [...document.body.querySelectorAll('*')].filter(el => !el.closest('.gbl-gm'));
  const prontos = selos.filter(s => s.el.classList.contains('gbl-pronto'));
  prontos.forEach((s, i) => prontos.slice(i + 1).forEach((o) => {
    const x = Math.min(o.r.right, s.r.right) - Math.max(o.r.left, s.r.left);
    const y = Math.min(o.r.bottom, s.r.bottom) - Math.max(o.r.top, s.r.top);
    if (x > 2 && y > 2) cobertos.push(`"${s.el.textContent.slice(0, 40)}" cobre o selo "${o.el.textContent.slice(0, 40)}"`);
  }));
  for (const s of prontos) {
    for (const el of todos) {
      if (el.contains(s.el)) continue;
      const temTexto = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (!temTexto && !/^(button|a|input|select|textarea|svg)$/i.test(el.tagName)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const x = Math.min(r.right, s.r.right) - Math.max(r.left, s.r.left);
      const y = Math.min(r.bottom, s.r.bottom) - Math.max(r.top, s.r.top);
      if (x > 2 && y > 2 && !oculto(el)) cobertos.push(`"${s.el.textContent.slice(0, 40)}" cobre ${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/)[0]}` : ''} "${(el.textContent || '').trim().slice(0, 40)}"`);
    }
  }
  return {
    fotos, cobertos,
    selos: selos.length,
    soltos: selos.filter(s => s.el.classList.contains('gbl-pronto') && !fotos.some(f => f.aVista && s.r.left >= f.caixa.l - 1 && s.r.right <= f.caixa.r + 1 && s.r.top >= f.caixa.t - 1 && s.r.bottom <= f.caixa.b + 1)).map(s => `"${s.el.textContent.slice(0, 40)}" em ${JSON.stringify(caixa(s.r))}`),
    bloco: Boolean(document.getElementById('gbl-google-fotos')),
    quebradas: [...document.querySelectorAll('img')].filter(i => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')),
    rolagemLateral: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    texto: document.body.innerText
  };
}

/** Cada peça da página: o lugar e o tamanho (sem o selo do crédito e sem os links que ele põe na legenda). */
function geometriaNaPagina() {
  const pecas = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('.gbl-gm') || /^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(el.tagName)) continue;
    const leg = el.closest('.gbl-leg');
    if (leg && leg !== el) continue;
    const r = el.getBoundingClientRect();
    // A classe da página (sem as do crédito: gbl-host e gbl-leg só marcam onde o crédito entrou)
    const propria = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(c => c && !c.startsWith('gbl-'))[0] : '';
    const classe = propria ? `.${propria}` : '';
    pecas.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${classe} ${Math.round(r.left)},${Math.round(r.top + scrollY)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return { altura: document.documentElement.scrollHeight, largura: document.documentElement.scrollWidth, pecas };
}

/** As diferenças entre duas medições da mesma página (as primeiras). */
function diferencas(a, b) {
  const d = [];
  if (a.altura !== b.altura) d.push(`altura ${a.altura} e ${b.altura}`);
  if (a.largura !== b.largura) d.push(`largura ${a.largura} e ${b.largura}`);
  if (a.pecas.length !== b.pecas.length) d.push(`${a.pecas.length} e ${b.pecas.length} peças`);
  for (let i = 0; i < Math.min(a.pecas.length, b.pecas.length) && d.length < 6; i++) if (a.pecas[i] !== b.pecas[i]) d.push(`${a.pecas[i]} | ${b.pecas[i]}`);
  return d;
}

/** Abre a primeira foto do Google que amplia (à vista, inteira na tela) e lê a legenda da foto ampliada. */
async function abrirAmpliada(page, slug) {
  const alvo = (await page.evaluateHandle((slug) => [...document.querySelectorAll('.foto')].find((b) => {
    const i = b.querySelector('img');
    if (!i) return false;
    let s = '';
    try { s = new URL(i.getAttribute('src') || '', location.href).pathname; } catch (e) { return false; }
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return s.startsWith(`/p/${slug}/foto/`) && r.width > 40 && r.left >= 0 && r.right <= innerWidth && getComputedStyle(b).visibility !== 'hidden';
  }) || null, slug)).asElement();
  if (!alvo) return null;
  await alvo.evaluate(b => b.scrollIntoView({ block: 'center' }));
  await pausa(250);
  await alvo.click();
  await page.waitForFunction(() => {
    const lb = document.getElementById('lightbox');
    const im = document.getElementById('lb-img');
    return lb && lb.open && im && im.complete && im.naturalWidth > 0;
  }, { timeout: 8000 });
  await pausa(150);
  const r = await page.evaluate(() => {
    const leg = document.getElementById('lb-leg');
    return { texto: leg.textContent, links: [...leg.querySelectorAll('a')].map(a => ({ t: a.textContent, href: a.getAttribute('href'), alvo: a.target, rel: a.rel })), k: (document.getElementById('lb-img').getAttribute('src').match(/\/foto\/(\d+)\//) || [])[1] };
  });
  await page.evaluate(() => document.getElementById('lb-fechar').click());
  return r;
}

/** O selo de uma foto pequena: o botão "+" abre o crédito inteiro (com os links) dentro da foto; Esc fecha. */
async function abrirCompacto(page, slug) {
  const alvo = (await page.evaluateHandle(() => document.querySelector('.gbl-gm.gbl-pronto button.gbl-abrir'))).asElement();
  if (!alvo) return null;
  await alvo.evaluate(b => b.scrollIntoView({ block: 'center' }));
  await pausa(250);
  await alvo.click();
  await pausa(200);
  const a = await page.evaluate(analisarNaPagina, slug);
  const expandido = await alvo.evaluate(b => b.getAttribute('aria-expanded'));
  await page.keyboard.press('Escape');
  await pausa(150);
  const fechado = await alvo.evaluate(b => ({ aberto: b.closest('.gbl-gm').classList.contains('gbl-aberto'), expandido: b.getAttribute('aria-expanded'), foco: document.activeElement === b }));
  return { foto: a.fotos.find(f => f.selos.some(x => x.aberto)) || null, expandido, fechado };
}
let compactos = 0;

// ─── As conferências de cada página ──────────────────────────────────────────
const seguro = (l) => l.alvo === '_blank' && /\bnoopener\b/.test(l.rel) && /\bnoreferrer\b/.test(l.rel);

/** O crédito de cada foto do Google à vista: devolve a lista de problemas. */
function problemasDoCredito(a, site, destinos) {
  const g = G.fotos[site.lead.placeId] || [];
  const p = [];
  for (const f of a.fotos.filter(x => x.aVista)) {
    const j = destinos[f.k];
    const autor = j >= 0 && g[j] ? g[j].autor : '';
    const onde = `foto ${f.k}${autor ? ` (${autor})` : ''}`;
    if (!f.carregada && f.naTela) p.push(`${onde}: não carregou`);
    if (!f.dados || !(f.dados.a || []).length) { p.push(`${onde}: sem os dados do crédito na página`); continue; }
    if (autor && f.dados.a[0][0] !== autor) p.push(`${onde}: o crédito da página é de ${f.dados.a[0][0]}`);
    if (j >= 0 && (f.dados.a[0][1] !== PERFIL(j) || f.dados.d !== DENUNCIAR(site.lead.placeId, j))) p.push(`${onde}: os links do crédito não são os do Google`);
    const selo = f.selos[0];
    if (f.legenda) {
      if (!/Google Maps/.test(f.legenda.texto) || !f.legenda.texto.includes(autor)) p.push(`${onde}: a legenda sem "Google Maps" ou sem quem publicou: ${f.legenda.texto}`);
      const perfil = f.legenda.links.find(l => l.t === autor);
      if (!perfil || perfil.href !== PERFIL(j) || !seguro(perfil)) p.push(`${onde}: a legenda sem o link do perfil de quem publicou: ${JSON.stringify(f.legenda.links)}`);
      if (!f.ampliada) {
        const den = selo && selo.links.find(l => l.t === 'Denunciar');
        if (!den || den.href !== DENUNCIAR(site.lead.placeId, j) || !seguro(den)) p.push(`${onde}: sem o link para denunciar a foto (selo: ${JSON.stringify(selo || null)})`);
        else if (selo.texto.includes(autor)) p.push(`${onde}: o nome de quem publicou repetido no selo`);
      }
      continue;
    }
    if (!selo) { p.push(`${onde}: sem o crédito (nem selo nem legenda)`); continue; }
    if (!selo.texto.startsWith('Google Maps') || !selo.texto.includes(autor)) p.push(`${onde}: o selo sem "Google Maps" ou sem quem publicou: ${selo.texto}`);
    if (!selo.gmInteiro) p.push(`${onde}: "Google Maps" cortado no selo`);
    // Numa foto pequena que não amplia, o crédito cortado só com o botão que abre o crédito inteiro
    if (selo.cortado && !f.ampliada && !selo.abrir) p.push(`${onde}: o crédito cortado numa foto que não amplia (e sem o botão que abre o crédito): ${selo.texto}`);
    if (f.emBotao) {
      if (selo.links.length) p.push(`${onde}: link dentro do botão da foto`);
      if (!f.ampliada) p.push(`${onde}: a foto num botão ou link que não amplia (sem caminho para o link de denunciar)`);
    } else {
      const perfil = selo.links.find(l => l.t === autor);
      if (!perfil || perfil.href !== PERFIL(j) || !seguro(perfil)) p.push(`${onde}: o selo sem o link do perfil de quem publicou: ${JSON.stringify(selo.links)}`);
      const den = selo.links.find(l => l.t === 'Denunciar');
      if (!f.ampliada && (!den || den.href !== DENUNCIAR(site.lead.placeId, j) || !seguro(den))) p.push(`${onde}: o selo sem o link para denunciar a foto: ${JSON.stringify(selo.links)}`);
    }
  }
  return p;
}

/** Para cada foto da página, a posição na lista do Google (pelo endereço do Google para onde a rota da foto levou). */
function destinosDe(rede) {
  const d = {};
  for (const f of rede.fotos) {
    const m = f.destino.match(/-n(\d+)=w\d+$/);
    if (m) d[f.k] = Number(m[1]);
  }
  return d;
}

async function conferirSite(browser, site) {
  const slug = site.lead.previa.slug;
  for (const largura of [360, 1440]) {
    const rotulo = `${site.nome}, ${largura} px`;
    // A página como uma pessoa abre (movimento reduzido: o desenho fica parado para comparar)
    const A = await abrir(browser, site, largura);
    await rolarTudo(A.page);
    const a = await A.page.evaluate(analisarNaPagina, slug);
    const geoA = await A.page.evaluate(geometriaNaPagina);
    const destinos = destinosDe(A.rede);
    const aVista = a.fotos.filter(f => f.aVista);
    check(`${rotulo}: fotos do Google à vista (${aVista.length} de ${a.fotos.length}), todas pelo endereço do Google`,
      aVista.length >= 2 && A.rede.fotos.length > 0 && A.rede.fotos.every(f => f.status === 302 && URIS.has(f.destino)) && !A.rede.desconhecidas.length && A.rede.google.length >= A.rede.fotos.length,
      JSON.stringify({ aVista: aVista.length, fotos: A.rede.fotos.slice(0, 4), desconhecidas: A.rede.desconhecidas }));
    check(`${rotulo}: nenhuma imagem quebrada, sem erro no console, sem rolagem lateral`,
      !a.quebradas.length && !A.v.erros.length && !A.rede.fora.length && !a.rolagemLateral, JSON.stringify({ quebradas: a.quebradas, erros: A.v.erros.slice(0, 5), fora: A.rede.fora, lateral: a.rolagemLateral }));
    const credito = problemasDoCredito(a, site, destinos);
    check(`${rotulo}: o crédito em cada foto do Google à vista ("Google Maps", quem publicou e os links, em outra aba e sem referência)`, !credito.length, credito.slice(0, 6).join(' | '));
    check(`${rotulo}: o selo dentro da foto, sem cobrir texto, botão ou ícone da página (${a.selos} selos)`,
      a.selos > 0 && !a.soltos.length && !a.cobertos.length, JSON.stringify({ soltos: a.soltos.slice(0, 4), cobertos: a.cobertos.slice(0, 4) }));
    if (largura === 1440) {
      const html = await A.page.content();
      check(`${site.nome}: a página não leva a chave do Google nem o nome das fotos no Google`, !html.includes(CHAVE) && !/places\/[\w-]+\/photos\//.test(html) && !html.includes('lh3.googleusercontent.com/place-photos'));
    }
    let lb = null;
    try { lb = await abrirAmpliada(A.page, slug); } catch (e) { check(`${rotulo}: a foto ampliada abre`, false, e.message); }
    if (lb) {
      const j = destinos[Number(lb.k)];
      const autor = ((G.fotos[site.lead.placeId] || [])[j] || {}).autor || '?';
      const perfil = lb.links.find(l => l.t === autor);
      const den = lb.links.find(l => l.t === 'Denunciar a foto');
      check(`${rotulo}: a foto ampliada com quem publicou (link do perfil), "Google Maps" e o link para denunciar a foto`,
        lb.texto === `Foto: ${autor} · Google Maps · Denunciar a foto` && perfil && perfil.href === PERFIL(j) && seguro(perfil) && den && den.href === DENUNCIAR(site.lead.placeId, j) && seguro(den), JSON.stringify(lb));
    }
    let cp = null;
    try { cp = await abrirCompacto(A.page, slug); } catch (e) { check(`${rotulo}: o crédito da foto pequena abre`, false, e.message); }
    if (cp) {
      compactos++;
      const f = cp.foto;
      const s = f ? f.selos.find(x => x.aberto) : null;
      const j = f ? destinos[f.k] : -1;
      const autor = ((G.fotos[site.lead.placeId] || [])[j] || {}).autor || '?';
      const perfil = s && s.links.find(l => l.t === autor);
      const den = s && s.links.find(l => l.t === 'Denunciar');
      check(`${rotulo}: numa foto pequena, o botão "+" abre o crédito inteiro dentro da foto (quem publicou, "Google Maps" e os links) e o Esc fecha`,
        Boolean(s) && !s.cortado && s.texto.startsWith('Google Maps') && s.texto.includes(autor) && Boolean(perfil) && perfil.href === PERFIL(j) && seguro(perfil) &&
        Boolean(den) && den.href === DENUNCIAR(site.lead.placeId, j) && seguro(den) && cp.expandido === 'true' && !cp.fechado.aberto && cp.fechado.expandido === 'false' && cp.fechado.foco,
        JSON.stringify({ selo: s, k: f && f.k, expandido: cp.expandido, fechado: cp.fechado }));
    }
    await A.ctx.close();

    // A mesma página sem o script e o estilo do crédito: cada peça no mesmo lugar e do mesmo tamanho
    const B = await abrir(browser, site, largura, { semCredito: true });
    await rolarTudo(B.page);
    const geoB = await B.page.evaluate(geometriaNaPagina);
    const b = await B.page.evaluate(analisarNaPagina, slug);
    await B.ctx.close();
    const dif = diferencas(geoA, geoB);
    check(`${rotulo}: o crédito não muda o desenho (${geoA.pecas.length} peças no mesmo lugar e do mesmo tamanho)`, b.selos === 0 && !dif.length, dif.join(' | '));
  }

  // Com movimento (as seções aparecem ao rolar): depois de rolar, o crédito em cada foto à vista e dentro dela
  const N = await abrir(browser, site, 360, { reduzido: false });
  await rolarTudo(N.page);
  const n = await N.page.evaluate(analisarNaPagina, slug);
  const credN = problemasDoCredito(n, site, destinosDe(N.rede));
  check(`${site.nome}, com movimento: o crédito em cada foto à vista, dentro da foto, sem erro no console`,
    !credN.length && !n.soltos.length && !n.cobertos.length && !n.quebradas.length && !N.v.erros.length, JSON.stringify({ credito: credN.slice(0, 4), soltos: n.soltos.slice(0, 3), cobertos: n.cobertos.slice(0, 3), quebradas: n.quebradas, erros: N.v.erros.slice(0, 3) }));
  await N.ctx.close();

  // A conferência do sistema: blocos neutros, nenhum pedido de foto ao Google, sem crédito e sem os nomes
  const midias = G.midias;
  const Q = await abrir(browser, site, 1440, { conferencia: true });
  await rolarTudo(Q.page);
  const q = await Q.page.evaluate(analisarNaPagina, slug);
  const nomes = NOMES_DE_CLIENTES.filter(x => q.texto.includes(x));
  check(`${site.nome}, conferência do sistema: blocos neutros (${q.fotos.length}), nada pedido ao Google, sem o crédito e sem os nomes de quem publicou`,
    q.fotos.length > 0 && q.fotos.every(f => f.carregada) && Q.rede.fotos.every(f => f.status === 200 && /^image\/svg\+xml/.test(f.tipo)) && !Q.rede.google.length && G.midias === midias &&
    q.selos === 0 && !q.bloco && !nomes.length && !q.quebradas.length && !Q.v.erros.length,
    JSON.stringify({ fotos: Q.rede.fotos.slice(0, 3), google: Q.rede.google.length, midias: G.midias - midias, selos: q.selos, bloco: q.bloco, nomes, quebradas: q.quebradas, erros: Q.v.erros.slice(0, 3) }));
  await Q.ctx.close();
}

(async () => {
  let browser;
  try {
    await subirServidor();
    const guardados = JSON.parse(fs.readFileSync(path.join(DATA, 'leads.json'), 'utf8'));
    const settings = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8'));
    check('a migração rodou ao iniciar: as prévias guardam só a posição e a orientação das fotos do Google',
      Boolean(settings.migracoes && settings.migracoes.fotosGoogleV1) && guardados.every(l => !l.photos && l.fotosGoogle && l.previa.fotos.every(f => Object.keys(f).sort().join() === 'i,o')),
      JSON.stringify(guardados.map(l => [l.id, Boolean(l.photos), (l.previa.fotos || [])[0]])));

    browser = await puppeteer.launch({
      executablePath: CHROMIUM, headless: true, protocolTimeout: 60000,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
    });
    for (const site of SITES) {
      console.log(`\n${site.nome} (${site.lead.previa.slug})`);
      try { await conferirSite(browser, site); } catch (e) { check(`${site.nome}: o teste do site chega ao fim`, false, e && e.stack ? e.stack : e); }
    }

    console.log(`\n${FORA.nome}`);
    const F = await abrir(browser, FORA, 360);
    await rolarTudo(F.page);
    const fo = await F.page.evaluate(analisarNaPagina, FORA.lead.previa.slug);
    check('o Google fora do ar: o site sai sem as fotos do Google, sem imagem quebrada, sem crédito e sem erro',
      fo.fotos.length === 0 && !F.rede.google.length && !fo.quebradas.length && fo.selos === 0 && !fo.bloco && !F.v.erros.length && !F.rede.fora.length,
      JSON.stringify({ fotos: fo.fotos.length, google: F.rede.google.length, quebradas: fo.quebradas, selos: fo.selos, erros: F.v.erros.slice(0, 3) }));
    await F.ctx.close();

    check(`o crédito das fotos pequenas (o botão "+") passou pelo teste em ${compactos} página(s)`, compactos > 0);
    check('a chave do Google só no cabeçalho dos pedidos ao Google', G.chaves.size === 1 && G.chaves.has(CHAVE), [...G.chaves].join(', '));
  } catch (e) {
    falhas++;
    console.log(`FALHA erro no teste: ${e && e.stack ? e.stack : e}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    google.close();
    fs.rmSync(DATA, { recursive: true, force: true });
  }
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})();
