/**
 * Teste no navegador dos sites novos com as fotos reais da empresa (a marca fotos: 2 no DNA: src/site/criativo/fotos.js),
 * nos 3 nichos do motor novo. npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Nada sai para a internet: o Google é falso (a lista de fotos e o endereço de cada foto) e as fotos do Google vêm do
 * próprio teste, no endereço do Google. As fotos "autorizadas" são imagens geradas aqui, de empresas fictícias, que
 * passam pelo mesmo preparo do sistema (src/fotos-reais-sharp.js: os tamanhos em WebP, a prévia do link e as medidas).
 * Os sites são montados como a montagem faz (src/previa.js montar): a lista ao vivo do Google, as autorizadas
 * aprovadas, a escolha das fotos, a regra da capa e o motor novo com uma direção criativa de exemplo. O sistema sobe
 * neste processo.
 * Dois sites por nicho, os dois com fotos autorizadas e do Google juntas: a capa autorizada (a abertura com o texto por
 * cima da foto, no lado calmo dela) e a capa do Google, publicada pela empresa (a foto ao lado do texto).
 * Em 360 e 1440 px, como uma pessoa abre o site (com movimento reduzido):
 * - nenhuma imagem quebrada, nenhum erro no console, nenhuma requisição que falhe, sem rolagem lateral;
 * - as autorizadas pela rota delas (/p/<site>/a/<id>-<largura>.webp: WebP com srcset, largura e altura), todas
 *   carregadas; as do Google pelo endereço do Google (302); nenhuma imagem de banco nem o selo "Imagem ilustrativa";
 * - as medições da conferência (src/site/qa-fotos.js): o crédito em cada foto do Google à vista (com quem publicou),
 *   nenhum texto da página por cima delas e nenhuma foto repetida; o logotipo nunca como foto;
 * - a abertura: com a capa autorizada, o título por cima da foto (no computador); com a do Google, nada por cima dela;
 * - a prévia do link (og:image) só com a capa autorizada, e a imagem dela abre;
 * - com movimento reduzido, nada se mexe e tudo fica à vista sem rolar; com movimento, depois de rolar, tudo à vista e
 *   o crédito no lugar.
 * A conferência do sistema: as autorizadas de verdade e blocos neutros no lugar das do Google (nada pedido ao Google,
 * nenhum nome de quem publicou); e a passada sem as fotos do Google (?semGoogle=1), no celular e no computador: o
 * layout se sustenta (o título à vista, sem rolagem lateral, nenhuma moldura vazia, nenhuma imagem quebrada).
 * A conferência completa do sistema (qa.conferir) num site de cada nicho: as medições das fotos sem nenhum problema,
 * também sem as fotos do Google.
 * LIGHTHOUSE=<cli.js do Lighthouse>: também o Lighthouse no celular em cada site (a meta: 90 ou mais em desempenho,
 * acessibilidade e boas práticas; o SEO só aparece no relatório, porque as prévias não entram nos buscadores). As fotos
 * do Google chegam de um servidor local no endereço do Google (com um certificado feito na hora pelo openssl).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

// O sistema sobe aqui mesmo, com uma pasta de dados própria (antes de carregar qualquer módulo que lê a pasta). Cada
// página aberta é um visitante diferente (TRUST_PROXY: o endereço vem do cabeçalho, como atrás do proxy da Railway)
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-sites-navegador-'));
const PORTA = 8450 + Math.floor(Math.random() * 200);
const CHAVE = 'chave-google-falsa-do-teste-456';
Object.assign(process.env, {
  DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '',
  GOOGLE_PLACES_API_KEY: CHAVE, TRUST_PROXY: '1', PREVIA_URL: `http://127.0.0.1:${PORTA}`
});
delete process.env.QA_FALSO;
for (const k of ['GBP_CLIENT_ID', 'GBP_CLIENT_SECRET', 'FOTOS_REAIS_LIMITES']) delete process.env[k];
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const qa = require('../src/site/qa');
const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(0);
}
const puppeteer = require('puppeteer-core');
const sharp = require('sharp');
const QF = require('../src/site/qa-fotos');
const { rodarLighthouse } = require('../scripts/rodar-lighthouse');
const fx = require('./fixtures/sites');
const CC = require('./fixtures/criativo-casos');
const BB = require('./fixtures/criativo-casos-barbearia');
const PZ = require('./fixtures/criativo-casos-pizzaria');

const LIGHTHOUSE = process.env.LIGHTHOUSE ? path.resolve(process.env.LIGHTHOUSE) : '';
// SO_LIGHTHOUSE=1 (com LIGHTHOUSE): monta os sites e mede só o Lighthouse, sem as conferências no navegador
const SO_LIGHTHOUSE = Boolean(LIGHTHOUSE) && process.env.SO_LIGHTHOUSE === '1';
// CAPTURAS=<pasta>: guarda a primeira tela de cada site (390 e 1440 px), para conferir de olho
const CAPTURAS = process.env.CAPTURAS ? path.resolve(process.env.CAPTURAS) : '';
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

// ─── Fotos geradas (blocos de cor e granulado: pesam como uma foto de verdade; nenhuma pessoa) ─────────────────
function aleatorio(semente) {
  let s = semente >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
/** Uma foto gerada em JPEG. calmo: o lado liso da foto (direita, esquerda, topo ou base), onde o texto pode ficar. */
async function gerarFoto(w, h, semente, { calmo = '' } = {}) {
  const r = aleatorio(semente * 7919 + 17);
  const fundo = [50 + r() * 140, 50 + r() * 140, 50 + r() * 140];
  const blocos = Array.from({ length: 16 }, () => [r() * w, r() * h, w * (0.05 + r() * 0.16), [r() * 255, r() * 255, r() * 255]]);
  const liso = (x, y) => (calmo === 'direita' && x > w * 0.52) || (calmo === 'esquerda' && x < w * 0.48) ||
    (calmo === 'topo' && y < h * 0.48) || (calmo === 'base' && y > h * 0.52);
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 3;
      const calma = liso(x, y);
      let c = fundo;
      if (!calma) for (const [bx, by, br, cor] of blocos) if ((x - bx) * (x - bx) + (y - by) * (y - by) < br * br) { c = cor; break; }
      const grao = calma ? 0 : (r() - 0.5) * 46;
      const luz = (y / h) * 26 - 13;
      data[p] = byte(c[0] + grao + luz); data[p + 1] = byte(c[1] + grao + luz); data[p + 2] = byte(c[2] + grao + luz);
    }
  }
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 86 }).toBuffer();
}

// ─── Google falso (Places API nova) ──────────────────────────────────────────
const G = { fotos: {}, listas: 0, midias: 0, chaves: new Set() };
const URIS = new Map(); // o endereço de cada foto no Google → { w, h, s } (o tamanho que o Google mandaria)
const PERFIL = (placeId, j) => `https://maps.google.com/maps/contrib/fsn-${placeId}-${j}`;
const DENUNCIAR = (placeId, j) => `https://www.google.com/local/imagery/report/?cb_client=maps_api_places&image_key=fsn-${placeId}-${j}`;
const google = http.createServer((req, res) => {
  G.chaves.add(String(req.headers['x-goog-api-key'] || ''));
  const json = (st, o) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const l = req.url.match(/^\/places\/([\w-]+)$/);
  if (l && req.headers['x-goog-fieldmask'] === 'id,photos') {
    G.listas++;
    return json(200, {
      id: l[1],
      photos: (G.fotos[l[1]] || []).map((f, j) => ({
        name: `places/${l[1]}/photos/n${j}`, widthPx: f.w, heightPx: f.h,
        authorAttributions: [{ displayName: f.autor, uri: PERFIL(l[1], j), photoUri: '//lh3.googleusercontent.com/a/fsn' }],
        flagContentUri: DENUNCIAR(l[1], j), googleMapsUri: `https://www.google.com/maps/place//data=fsn-${l[1]}-${j}`
      }))
    });
  }
  if (l) return json(200, { id: l[1], businessStatus: 'OPERATIONAL' });
  const m = req.url.match(/^\/places\/([\w-]+)\/photos\/n(\d+)\/media\?maxWidthPx=(\d+)&skipHttpRedirect=true$/);
  const f = m && (G.fotos[m[1]] || [])[Number(m[2])];
  if (!f) return json(404, { error: { message: 'não encontrado (teste)' } });
  G.midias++;
  const w = Math.min(Number(m[3]), f.w);
  const uri = `https://lh3.googleusercontent.com/place-photos/fsn-${m[1]}-n${m[2]}=w${m[3]}`;
  URIS.set(uri, { w, h: Math.round((w * f.h) / f.w), s: f.semente });
  json(200, { name: `places/${m[1]}/photos/n${m[2]}/media`, photoUri: uri });
});
// As fotos no endereço do Google, servidas pelo teste (o tamanho que o Google mandaria)
const JPEGS = new Map();
function jpegDoGoogle(f) {
  const chave = `${f.w}x${f.h}-${f.s}`;
  if (!JPEGS.has(chave)) JPEGS.set(chave, gerarFoto(f.w, f.h, f.s));
  return JPEGS.get(chave);
}

// ─── Os sites ─────────────────────────────────────────────────────────────────
// Nomes fictícios; quem publicou no Google: a própria empresa (o nome dela) ou clientes fictícios (um nome comprido,
// para o crédito numa foto estreita)
const LONGO = 'Maria Aparecida dos Santos Fictícia';
const CLIENTE = (j) => (j === 4 ? LONGO : `Cliente Fictício ${String.fromCharCode(65 + j)}`);
const caso = (lista, id) => lista.CASOS.find(c => c.id === id);
/**
 * Cada site: o nicho, a direção criativa de exemplo (o que a IA mandaria) e as fotos. capa: 'autorizada' (uma foto
 * autorizada que serve de abertura, com o lado calmo) ou 'google' (as autorizadas não servem de capa: em pé ou
 * pequenas; a capa é a do Google publicada pela empresa, deitada e grande).
 */
const DEFS = [
  { id: 'fsn-od-a', nicho: 'odontologia', nome: 'Clínica Aurora Fictícia', caso: caso(CC, 'luxo-ponta'), capa: 'autorizada', lc: 'direita' },
  { id: 'fsn-od-b', nicho: 'odontologia', nome: 'Consultório Ipê Fictício', caso: caso(CC, 'humanizada-arco'), capa: 'google' },
  { id: 'fsn-bb-a', nicho: 'barbearia', nome: 'Barbearia Navalha Fictícia', caso: caso(BB, 'imersiva-cartao'), capa: 'autorizada', lc: 'topo' },
  { id: 'fsn-bb-b', nicho: 'barbearia', nome: 'Barbearia Bigode Fictício', caso: caso(BB, 'urbana-colagem'), capa: 'google' },
  { id: 'fsn-pz-a', nicho: 'pizzaria', nome: 'Pizzaria Forno Fictício', caso: caso(PZ, 'editorial-revista'), capa: 'autorizada', lc: 'esquerda' },
  { id: 'fsn-pz-b', nicho: 'pizzaria', nome: 'Pizzaria Brasa Fictícia', caso: caso(PZ, 'artesanal-dividida'), capa: 'google' }
];
const BASES = { odontologia: fx.CLINICA, barbearia: fx.BARBEARIA, pizzaria: fx.PIZZARIA };
const CATEGORIA = { odontologia: 'estrutura', barbearia: 'servicos', pizzaria: 'produtos' };
const ITEM = { odontologia: 'cadeira odontológica', barbearia: 'cadeira de barbeiro', pizzaria: 'forno a lenha' };
/** As fotos autorizadas de cada site (a análise como a IA faria; as medidas vêm do preparo). */
function autorizadasDe(d) {
  const outras = [
    { funcao: 'equipe', categoria: 'equipe', w: 1200, h: 800, lc: 'base', alt: `Equipe da ${d.nome}`, resumo: 'Equipe no balcão de atendimento' },
    { funcao: 'galeria', categoria: CATEGORIA[d.nicho], w: 1067, h: 1600, alt: `Detalhe do atendimento na ${d.nome}`, resumo: `Detalhe com ${ITEM[d.nicho]}` },
    { funcao: CATEGORIA[d.nicho] === 'produtos' ? 'cardapio' : CATEGORIA[d.nicho], categoria: CATEGORIA[d.nicho], w: 1600, h: 1067, alt: `Ambiente da ${d.nome}`, resumo: `Ambiente com ${ITEM[d.nicho]}` }
  ];
  if (d.capa === 'autorizada') {
    return [
      { funcao: 'abertura', categoria: 'interno', w: 1600, h: 1067, nota: 9, lc: d.lc, foco: { x: d.lc === 'direita' ? 0.3 : 0.6, y: 0.45 }, alt: `Recepção da ${d.nome}`, resumo: 'Recepção iluminada' },
      ...outras,
      { funcao: 'localizacao', categoria: 'fachada', w: 1600, h: 1067, alt: `Fachada da ${d.nome}`, resumo: 'Fachada com o letreiro' },
      { funcao: 'marca', categoria: 'logotipo', w: 800, h: 800, alt: `Logotipo da ${d.nome}`, resumo: 'Logotipo', cores: ['#1F4E5A', '#C9A227'] }
    ];
  }
  // Nenhuma serve de capa: em pé, ou deitada com menos de 1000 px
  return [{ ...outras[1] }, { ...outras[0], w: 900, h: 640 }, { ...outras[2], w: 1067, h: 1600 }];
}
/** As fotos do Google de cada site: a primeira, da empresa, deitada e grande (a capa pela regra nos sites "google"). */
const googleDe = (d) => [
  { w: 1600, h: 1067, autor: d.nome }, { w: 1200, h: 1600, autor: CLIENTE(1) }, { w: 1600, h: 1067, autor: CLIENTE(2) },
  { w: 1400, h: 1050, autor: d.nome }, { w: 1600, h: 1067, autor: CLIENTE(4) }
];

/**
 * Só com as fotos do Google (nenhuma autorizada; 2 da empresa, uma em pé, e 4 de clientes): só a conferência completa do
 * sistema. As miniaturas da galeria no celular têm o crédito por cima, e o endereço fica sem a foto da fachada.
 */
const SO_GOOGLE = [{
  id: 'fsn-pz-g', nicho: 'pizzaria', nome: 'Pizzaria Vale Fictícia', caso: caso(PZ, 'artesanal-dividida'), capa: 'google', semAutorizadas: true,
  google: [{ w: 1600, h: 1067, autor: 'Pizzaria Vale Fictícia' }, { w: 1200, h: 1600, autor: 'Pizzaria Vale Fictícia' }, ...[0, 1, 2, 4].map(j => ({ w: 1600, h: 1067, autor: CLIENTE(j) }))]
}];

const storage = require('../src/storage');
let semente = 1;
let fotosReais = null;
let prepFotos = null;
/** Uma foto autorizada pela empresa: os arquivos pelo preparo do sistema e o registro com a autorização e a análise. */
async function darFoto(lead, o) {
  const pasta = fotosReais.pastaDe(lead.id);
  fs.mkdirSync(pasta, { recursive: true });
  const id = crypto.randomBytes(6).toString('hex');
  const p = await prepFotos.preparar(await gerarFoto(o.w, o.h, semente++, { calmo: o.lc || '' }), 'image/jpeg', pasta, id);
  const em = iso(AGORA - 3 * 3600000);
  const d = storage.read('fotos-reais', { empresas: {}, chave: '' });
  if (!d.empresas[lead.id]) d.empresas[lead.id] = { fotos: [], link: null, dono: { dia: '', n: 0 } };
  d.empresas[lead.id].fotos.push({
    id, em, origem: 'painel', status: 'aprovada', motivo: '', w: p.w, h: p.h, larguras: p.larguras, medidas: p.medidas, problemas: p.problemas,
    autorizacao: { versao: 1, por: 'gbl', em, texto: fotosReais.AUTORIZACAO.gbl, pessoas: false },
    funcao: o.funcao, categoria: o.categoria, alt: o.alt, analisadaEm: em,
    analise: {
      categoria: o.categoria, qualidade: { nota: o.nota || 8 }, ladoCalmo: o.lc || 'nenhum', foco: o.foco || { x: 0.5, y: 0.5 },
      ve: [{ item: ITEM[lead.segment], confianca: 'alta' }], resumo: o.resumo, pessoas: { rostos: 0 }, ...(o.cores ? { coresMarca: o.cores } : {})
    }
  });
  storage.save('fotos-reais');
  return { id, ...o };
}

/** Monta o site como a montagem faz (src/previa.js montar), com a direção criativa de exemplo no lugar da IA. */
async function montarSite(d) {
  const previa = require('../src/previa');
  const fotosGoogle = require('../src/fotos-google');
  const pj = require('../src/site/projeto');
  const CF = require('../src/site/criativo/fotos');
  const motor = require('../src/site/criativo/motor');
  const lead = copia(BASES[d.nicho]);
  delete lead.photos;
  const placeId = `PlaceFsn${d.id.replace(/\W/g, '')}`;
  Object.assign(lead, { id: d.id, name: d.nome, placeId, status: 'novo', createdAt: iso(AGORA - 2 * DIA) });
  G.fotos[placeId] = (d.google || googleDe(d)).map(f => ({ ...f, semente: semente++ }));
  const fotos = [];
  for (const o of (d.semAutorizadas ? [] : autorizadasDe(d))) fotos.push(await darFoto(lead, o));
  const slug = `${d.id}-teste`;
  lead.previa = { versao: 2, slug };
  const lista = await fotosGoogle.vivo(placeId);
  const escolhidas = previa.escolherFotos(lead, lista);
  const aprovadas = fotosReais.aprovadas(lead);
  const escolha = CF.escolher(lead, { reais: aprovadas, google: escolhidas });
  const projeto = CF.naRegra(pj.projetoPadrao(lead, { totalFotos: escolha.fotos.length }), escolha);
  Object.assign(lead.previa, {
    criadaEm: iso(AGORA - DIA), expiraEm: iso(AGORA + 20 * DIA), versaoSite: 1, fotos: escolha.fotos, projeto, origem: 'ia', aviso: '', custo: 0,
    situacao: 'pronta', qualidade: null, conferencia: null, capturas: [], validadaEm: null, linkErro: '', desativadaEm: null, historico: [], aberturas: 0,
    reaisVistas: aprovadas.map(f => f.id)
  });
  // A direção do exemplo entra na lista curta (a lista de cada empresa muda com os sites recentes)
  const ctx = motor.contexto(lead, { fotos: escolha.dados, fotos2: true, coresMarca: escolha.coresMarca });
  if (!ctx.curta.permitidas.includes(d.caso.bruto.direcao)) ctx.curta.permitidas.push(d.caso.bruto.direcao);
  const est = motor.criar(lead, projeto, { bruto: copia(d.caso.bruto), ctx, origem: 'ia' });
  lead.previa.projeto = est.projeto;
  require('../src/leads').all().push(lead);
  storage.save('leads');
  const capa = escolha.capa ? escolha.fotos[escolha.capa - 1] : null;
  return { ...d, lead, slug, placeId, escolha, capa, fotos, trocas: est.trocas || [], dobra: est.projeto.criativo.primeira_dobra };
}

async function subirServidor() {
  await new Promise(r => google.listen(0, '127.0.0.1', r));
  process.env.PLACES_BASE_URL = `http://127.0.0.1:${google.address().port}`;
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/robots.txt`)).status === 200) break; } catch (e) { /* ainda subindo */ }
    await pausa(100);
  }
  fotosReais = require('../src/fotos-reais');
  prepFotos = require('../src/fotos-reais-sharp');
}

// ─── O navegador ─────────────────────────────────────────────────────────────
const UA = {
  celular: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  computador: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
};
const TELAS = {
  360: { width: 360, height: 740, isMobile: true, hasTouch: true }, 390: { width: 390, height: 844, isMobile: true, hasTouch: true },
  1440: { width: 1440, height: 900, isMobile: false, hasTouch: false }
};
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
 * para a internet. caminho: o resto do endereço (?semGoogle=1).
 */
async function abrir(browser, site, largura, { conferencia = false, reduzido = true, caminho = '', escala = 1 } = {}) {
  const tela = TELAS[largura];
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ ...tela, deviceScaleFactor: escala });
  visitante++;
  if (conferencia) await page.setExtraHTTPHeaders(qa.cabecalhos());
  else {
    await page.setUserAgent(tela.isMobile ? UA.celular : UA.computador);
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `203.0.113.${(visitante % 250) + 1}` });
  }
  if (reduzido) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const rede = { google: [], desconhecidas: [], fotos: [], reais: [], fora: [] };
  await page.setRequestInterception(true);
  const tratar = async (r) => {
    const u = r.url();
    if (u.startsWith('https://lh3.googleusercontent.com/')) {
      rede.google.push(u);
      const f = URIS.get(u);
      if (!f) { rede.desconhecidas.push(u); return r.respond({ status: 404, contentType: 'text/plain', body: '' }); }
      return r.respond({ status: 200, contentType: 'image/jpeg', body: await jpegDoGoogle(f) });
    }
    if (!u.startsWith(BASE) && !/^(data|blob|about):/.test(u)) { rede.fora.push(u); return r.abort(); }
    return r.continue();
  };
  // Depois que a página fecha, os pedidos que ainda estavam no caminho não importam
  page.on('request', (r) => { tratar(r).catch(() => {}); });
  page.on('response', (r) => {
    const u = r.url();
    const m = u.match(/\/p\/[^/]+\/foto\/(\d+)\/(\d+)$/);
    if (m) rede.fotos.push({ k: Number(m[1]), status: r.status(), tipo: r.headers()['content-type'] || '', destino: r.headers().location || '' });
    const a = u.match(/\/p\/[^/]+\/a\/([a-f0-9]{12})-[^/?]+$/);
    if (a) rede.reais.push({ id: a[1], status: r.status(), tipo: r.headers()['content-type'] || '' });
  });
  const v = await vigiar(page, `${site.slug} ${largura}px${conferencia ? ' (conferência)' : ''}`);
  await page.goto(`${BASE}/p/${site.slug}${caminho}`, { waitUntil: 'load' });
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

/** Na página: as fotos (autorizadas e do Google), a abertura, os créditos, a prévia do link e o que quebrou. */
function analisarNaPagina(slug) {
  const RE_A = new RegExp(`^/p/${slug}/a/([a-f0-9]{12})-(\\d+)\\.webp$`);
  const RE_G = new RegExp(`^/p/${slug}/foto/(\\d+)/\\d+$`);
  const caminho = (s) => { try { return new URL(s, location.href).pathname; } catch (e) { return s; } };
  const visivel = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  // Na largura da tela (um carrossel corta o que está fora dele): a foto fora dele só carrega quando a pessoa chega nela
  const naLargura = (el) => {
    const r = el.getBoundingClientRect();
    let l = Math.max(r.left, 0);
    let d = Math.min(r.right, innerWidth);
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      if (getComputedStyle(e).overflowX !== 'visible') { const q = e.getBoundingClientRect(); l = Math.max(l, q.left); d = Math.min(d, q.right); }
    }
    return d - l >= 1;
  };
  const imgs = [...document.images].filter(i => i.id !== 'lb-img');
  const reais = [];
  const doGoogle = [];
  for (const i of imgs) {
    const c = caminho(i.getAttribute('src') || '');
    let m = RE_A.exec(c);
    if (m) {
      reais.push({ id: m[1], w: Number(m[2]), srcset: i.getAttribute('srcset') || '', tamanho: Boolean(i.getAttribute('width') && i.getAttribute('height')), carregada: i.complete && i.naturalWidth > 0, visivel: visivel(i) && naLargura(i), lazy: i.loading === 'lazy', prioridade: i.getAttribute('fetchpriority') || '' });
      continue;
    }
    m = RE_G.exec(c);
    if (m) doGoogle.push({ k: Number(m[1]), carregada: i.complete && i.naturalWidth > 0, visivel: visivel(i) && naLargura(i) });
  }
  // A abertura: a primeira seção com a classe c-dobra--<desenho>, a foto dela e o título
  const dobra = document.querySelector('[class*="c-dobra--"]');
  const h1 = document.querySelector('h1');
  const fotoDaDobra = dobra ? [...dobra.querySelectorAll('img')].find(i => visivel(i) && (RE_A.test(caminho(i.getAttribute('src') || '')) || RE_G.test(caminho(i.getAttribute('src') || '')))) : null;
  let tituloSobreAFoto = 0;
  if (h1 && fotoDaDobra) {
    const a = h1.getBoundingClientRect();
    const b = fotoDaDobra.getBoundingClientRect();
    const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    tituloSobreAFoto = a.width * a.height ? Math.round((100 * x * y) / (a.width * a.height)) : 0;
  }
  const h1r = h1 ? h1.getBoundingClientRect() : null;
  // Molduras vazias: uma figura (ou a moldura da foto) à vista, sem imagem nenhuma dentro
  const vazias = [...document.querySelectorAll('figure, .c-foto')].filter(f => visivel(f) && f.getBoundingClientRect().height > 40 && !f.querySelector('img, svg, picture, video, iframe')).map(f => f.className || f.tagName).slice(0, 4);
  return {
    reais, google: doGoogle,
    dobra: dobra ? ((dobra.className.match(/c-dobra--([a-z_]+)/) || [])[1] || '') : '',
    fotoDaDobra: fotoDaDobra ? caminho(fotoDaDobra.getAttribute('src')) : '',
    tituloSobreAFoto,
    titulo: h1r ? { visivel: visivel(h1), dentro: h1r.left >= -1 && h1r.right <= document.documentElement.clientWidth + 1, texto: h1.textContent.trim().slice(0, 60) } : null,
    classes: document.documentElement.className,
    creditos: [...document.querySelectorAll('.gbl-gm, figcaption.gbl-leg')].map(e => e.textContent),
    og: ((document.querySelector('meta[property="og:image"]') || {}).content) || '',
    quebradas: [...document.images].filter(i => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')),
    rolagemLateral: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    vazias,
    texto: document.body.innerText
  };
}

/** Movimento: o que está se mexendo agora e os blocos que ainda não apareceram. */
const movimentoNaPagina = () => ({
  rodando: document.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName || a.transitionProperty || 'animação').slice(0, 4),
  escondidos: [...document.querySelectorAll('.rv')].filter(e => !e.closest('[hidden], dialog') && getComputedStyle(e).opacity !== '1').length
});

/** Para cada foto do Google da página, a posição na lista do Google (pelo endereço para onde a rota da foto levou). */
function destinosDe(rede) {
  const d = {};
  for (const f of rede.fotos) {
    const m = f.destino.match(/-n(\d+)=w\d+$/);
    if (m) d[f.k] = Number(m[1]);
  }
  return d;
}

/** Os problemas das fotos medidos pela conferência (src/site/qa-fotos.js), como lista de textos. */
const problemasDasFotos = (f) => [
  ...f.banco.map(x => `banco: ${x}`), ...f.semCredito.map(x => `sem crédito: ${x}`), ...f.textoSobre.map(x => `texto sobre: ${x}`),
  ...f.repetidas.map(x => `repetida: ${x}`), ...f.quebradas.map(x => `quebrada: ${x}`)
];

// ─── As conferências de cada site ─────────────────────────────────────────────
async function conferirSite(browser, s) {
  const idsAutorizadas = new Set(s.fotos.map(f => f.id));
  const logo = s.fotos.find(f => f.funcao === 'marca');
  const nomesDeClientes = G.fotos[s.placeId].map(f => f.autor).filter(a => a !== s.nome);
  for (const largura of [360, 1440]) {
    const rotulo = `${s.nome}, ${largura} px`;
    const A = await abrir(browser, s, largura);
    // Movimento reduzido: nada se mexe e tudo à vista sem rolar
    const mov = await A.page.evaluate(movimentoNaPagina);
    check(`${rotulo}: com movimento reduzido, nada se mexe e tudo à vista sem rolar`, !mov.rodando.length && !mov.escondidos, JSON.stringify(mov));
    await rolarTudo(A.page);
    const a = await A.page.evaluate(analisarNaPagina, s.slug);
    const f = await A.page.evaluate(QF.fotosNaPagina);
    // Depois da medição, que leva cada foto do Google até a tela: as dos carrosséis (fora da largura da tela) também
    // carregaram, como quando a pessoa chega nelas
    const g = (await A.page.evaluate(analisarNaPagina, s.slug)).google;
    const creditos = await A.page.evaluate(() => [...document.querySelectorAll('.gbl-gm, figcaption.gbl-leg')].map(e => e.textContent));
    const destinos = destinosDe(A.rede);
    check(`${rotulo}: nenhuma imagem quebrada, sem erro no console, nenhuma requisição que falhe, sem rolagem lateral`,
      !a.quebradas.length && !A.v.erros.length && !A.rede.fora.length && !a.rolagemLateral, JSON.stringify({ quebradas: a.quebradas, erros: A.v.erros.slice(0, 5), fora: A.rede.fora, lateral: a.rolagemLateral }));
    const naoAutorizadas = a.reais.filter(x => !idsAutorizadas.has(x.id));
    const semFormato = a.reais.filter(x => !/-480\.webp 480w, [^,]*-800\.webp 800w, [^,]*-1200\.webp 1200w$/.test(x.srcset) || !x.tamanho);
    check(`${rotulo}: as autorizadas (${a.reais.length}) pela rota delas, em WebP com srcset, largura e altura, todas carregadas`,
      a.reais.length >= 2 && !naoAutorizadas.length && !semFormato.length && a.reais.every(x => x.carregada || !x.visivel) &&
      A.rede.reais.length > 0 && A.rede.reais.every(x => x.status === 200 && /^image\/webp/.test(x.tipo) && idsAutorizadas.has(x.id)),
      JSON.stringify({ reais: a.reais.slice(0, 4), naoAutorizadas, semFormato: semFormato.slice(0, 2), rede: A.rede.reais.filter(x => x.status !== 200).slice(0, 3) }));
    check(`${rotulo}: o logotipo nunca aparece como foto`, !logo || !a.reais.some(x => x.id === logo.id));
    const vistas = a.google.filter(x => x.visivel);
    const carregadas = g.filter(x => x.carregada);
    check(`${rotulo}: as fotos do Google (${g.length}, ${vistas.length} na largura da tela) pelo endereço do Google (302), as à vista carregadas`,
      g.length >= 1 && carregadas.length >= 1 && A.rede.fotos.length > 0 && A.rede.fotos.every(x => x.status === 302 && URIS.has(x.destino)) && !A.rede.desconhecidas.length &&
      vistas.every(x => x.carregada) && g.filter(x => x.visivel).every(x => x.carregada),
      JSON.stringify({ antes: a.google, depois: g, fotos: A.rede.fotos.slice(0, 4), desconhecidas: A.rede.desconhecidas }));
    const pf = problemasDasFotos(f);
    check(`${rotulo}: as medições da conferência sem problema (crédito em cada foto do Google, nenhum texto por cima delas, nenhuma foto repetida, nenhuma imagem de banco)`,
      !pf.length && f.google >= 1 && f.autorizadas >= 2, JSON.stringify({ problemas: pf, google: f.google, autorizadas: f.autorizadas }));
    const semAutor = carregadas.filter((x) => {
      const j = destinos[x.k];
      const autor = j >= 0 ? G.fotos[s.placeId][j].autor : '';
      return !autor || !creditos.some(t => /Google Maps/.test(t) && t.includes(autor));
    }).map(x => x.k);
    check(`${rotulo}: o crédito de cada foto do Google carregada (${carregadas.length}) com "Google Maps" e quem publicou`, !semAutor.length, JSON.stringify({ semAutor, creditos: creditos.slice(0, 4) }));
    // A abertura
    if (s.capa && s.capa.real) {
      const capaNaDobra = a.fotoDaDobra.startsWith(`/p/${s.slug}/a/${s.capa.real}-`);
      check(`${rotulo}: a abertura (${a.dobra}) com a capa autorizada${largura === 1440 ? ', o título por cima da foto' : ''}`,
        capaNaDobra && a.dobra === s.dobra && (largura !== 1440 || a.tituloSobreAFoto >= 50), JSON.stringify({ dobra: a.dobra, foto: a.fotoDaDobra, sobre: a.tituloSobreAFoto }));
      const lc = ['direita', 'topo'].includes(s.capa.lc) ? `capa-lc-${s.capa.lc}` : '';
      check(`${rotulo}: o texto da abertura no lado calmo da foto (${s.capa.lc})`, lc ? a.classes.split(/\s+/).includes(lc) : !/capa-lc-/.test(a.classes), a.classes);
    } else {
      const capaGoogle = /\/foto\/\d+\//.test(a.fotoDaDobra);
      check(`${rotulo}: a abertura (${a.dobra}) com a capa do Google ao lado do texto (o título fora da foto)`,
        capaGoogle && a.dobra === s.dobra && a.tituloSobreAFoto === 0, JSON.stringify({ dobra: a.dobra, foto: a.fotoDaDobra, sobre: a.tituloSobreAFoto }));
    }
    if (largura === 1440) {
      const html = await A.page.content();
      check(`${s.nome}: a página não leva a chave do Google nem o nome das fotos no Google`, !html.includes(CHAVE) && !/places\/[\w-]+\/photos\//.test(html) && !html.includes('lh3.googleusercontent.com/place-photos'));
      if (s.capa && s.capa.real) {
        const og = `${BASE}/p/${s.slug}/a/${s.capa.real}-link.jpg`;
        const r = await fetch(og, { headers: { 'user-agent': 'WhatsApp/2.24.1 A' } });
        const tipo = r.headers.get('content-type') || '';
        const corpo = Buffer.from(await r.arrayBuffer());
        check(`${s.nome}: a prévia do link (og:image) é a capa autorizada, e a imagem abre (também para o robô do WhatsApp)`,
          a.og === og && r.status === 200 && /^image\/jpeg/.test(tipo) && corpo.length > 1000, JSON.stringify({ og: a.og, status: r.status, tipo }));
      } else {
        check(`${s.nome}: sem capa autorizada, a página não tem prévia do link (og:image)`, a.og === '', a.og);
      }
    }
    await A.ctx.close();
  }

  // As capturas da primeira tela, com a densidade de uma tela de celular (só com CAPTURAS)
  if (CAPTURAS) {
    fs.mkdirSync(CAPTURAS, { recursive: true });
    for (const largura of [390, 1440]) {
      const C = await abrir(browser, s, largura, { escala: 2 });
      await rolarTudo(C.page);
      await C.page.screenshot({ path: path.join(CAPTURAS, `${s.id}-${largura}.png`) });
      await C.ctx.close();
    }
  }

  // Com movimento (as seções aparecem ao rolar): depois de rolar, tudo à vista e o crédito no lugar
  const N = await abrir(browser, s, 360, { reduzido: false });
  await rolarTudo(N.page);
  const nm = await N.page.evaluate(movimentoNaPagina);
  const nf = await N.page.evaluate(QF.fotosNaPagina);
  const na = await N.page.evaluate(analisarNaPagina, s.slug);
  check(`${s.nome}, com movimento: depois de rolar, tudo à vista, as medições das fotos sem problema e sem erro no console`,
    !nm.escondidos && !problemasDasFotos(nf).length && !na.quebradas.length && !N.v.erros.length && !na.rolagemLateral,
    JSON.stringify({ escondidos: nm.escondidos, fotos: problemasDasFotos(nf), quebradas: na.quebradas, erros: N.v.erros.slice(0, 3) }));
  await N.ctx.close();

  // A conferência do sistema: as autorizadas de verdade, blocos neutros no lugar das do Google, nada pedido ao Google
  const midias = G.midias;
  const Q = await abrir(browser, s, 1440, { conferencia: true });
  await rolarTudo(Q.page);
  const q = await Q.page.evaluate(analisarNaPagina, s.slug);
  const qf = await Q.page.evaluate(QF.fotosNaPagina);
  const nomes = nomesDeClientes.filter(x => q.texto.includes(x));
  check(`${s.nome}, conferência do sistema: as autorizadas de verdade (${q.reais.length}), blocos neutros no lugar das do Google (${q.google.length}), nada pedido ao Google e nenhum nome de quem publicou`,
    q.reais.length >= 2 && q.reais.every(x => x.carregada || !x.visivel) && Q.rede.reais.every(x => x.status === 200) && q.google.length >= 1 &&
    Q.rede.fotos.every(x => x.status === 200 && /^image\/svg\+xml/.test(x.tipo)) && !Q.rede.google.length && G.midias === midias &&
    !nomes.length && !q.quebradas.length && !Q.v.erros.length && !problemasDasFotos(qf).length,
    JSON.stringify({ reais: q.reais.length, fotos: Q.rede.fotos.slice(0, 3), google: Q.rede.google.length, midias: G.midias - midias, nomes, quebradas: q.quebradas, erros: Q.v.erros.slice(0, 3), problemas: problemasDasFotos(qf) }));
  await Q.ctx.close();

  // Sem as fotos do Google (?semGoogle=1: o Google fora do ar ou o limite do dia): o layout se sustenta
  for (const largura of [390, 1440]) {
    const Z = await abrir(browser, s, largura, { conferencia: true, caminho: '?semGoogle=1' });
    await rolarTudo(Z.page);
    const z = await Z.page.evaluate(analisarNaPagina, s.slug);
    const zf = await Z.page.evaluate(QF.fotosNaPagina);
    check(`${s.nome}, sem as fotos do Google (${largura} px): o layout se sustenta (abertura ${z.dobra || '?'}, o título à vista, sem rolagem lateral, nenhuma moldura vazia, nenhuma imagem quebrada) e só as autorizadas`,
      z.google.length === 0 && !Z.rede.fotos.length && !Z.rede.google.length && z.reais.length >= 2 && z.reais.every(x => x.carregada || !x.visivel) &&
      z.titulo && z.titulo.visivel && z.titulo.dentro && !z.rolagemLateral && !z.vazias.length && !z.quebradas.length && !Z.v.erros.length && !problemasDasFotos(zf).length,
      JSON.stringify({ google: z.google.length, pedidos: Z.rede.fotos.length, reais: z.reais.length, titulo: z.titulo, lateral: z.rolagemLateral, vazias: z.vazias, quebradas: z.quebradas, erros: Z.v.erros.slice(0, 3), problemas: problemasDasFotos(zf) }));
    await Z.ctx.close();
  }
}

// ─── A conferência completa do sistema (qa.conferir) ──────────────────────────
async function conferenciaCompleta(s) {
  const previa = require('../src/previa');
  const inicio = Date.now();
  const conf = await qa.conferir(`${BASE}/p/${s.slug}`, { pasta: path.join(DATA, `conferencia-${s.id}`), ...previa.opcoesDaConferencia(s.lead) });
  const medidas = conf.fotosReais || {};
  const problemas = Object.entries(medidas).filter(([k]) => !/layout$/.test(k)).flatMap(([k, m]) => problemasDasFotos(m).map(p => `${k}: ${p}`));
  const layout = Object.entries(medidas).filter(([k]) => /layout$/.test(k)).filter(([, m]) => m.rolagemLateral || m.fora.length || m.sobrepostos.length || m.quebradas.length);
  const dasFotos = (conf.erros || []).filter(e => /foto|Google|banco|ilustrativa|quebrada/i.test(e));
  check(`qa.conferir (${s.nome}): as fotos medidas em ${Object.keys(medidas).length} passadas (com e sem as fotos do Google), sem nenhum problema de foto, em ${Math.round((Date.now() - inicio) / 1000)} s`,
    conf.disponivel && Object.keys(medidas).some(k => k.endsWith('-sem-google')) && Object.keys(medidas).length >= 4 && !problemas.length && !layout.length && !dasFotos.length,
    JSON.stringify({ disponivel: conf.disponivel, passadas: Object.keys(medidas), problemas: problemas.slice(0, 4), layout: layout.map(([k]) => k), erros: dasFotos.slice(0, 3) }));
  // O crédito das fotos do Google e o endereço sem a foto da fachada não baixam a nota (src/previa.js CONF_ERRADA: o crédito
  // saindo da tela no celular, a frase repetida do crédito e as laterais vazias no endereço)
  const fixos = [...(conf.avisos || []), ...(conf.erros || [])].filter(t => previa.CONF_ERRADA.some(re => re.test(t)));
  check(`qa.conferir (${s.nome}): o crédito das fotos do Google e o endereço não baixam a nota (nada saindo da tela, sem laterais vazias, sem frase repetida)`,
    !fixos.length, JSON.stringify({ fixos: fixos.slice(0, 3), tetos: conf.tetos }));
  if ((conf.erros || []).length) console.log(`     (outros apontamentos da conferência: ${conf.erros.slice(0, 4).join(' | ')})`);
}

// ─── Lighthouse no celular (opcional: LIGHTHOUSE=<cli.js>) ────────────────────
async function lighthouse(sites) {
  const pasta = path.join(DATA, 'lighthouse');
  fs.mkdirSync(pasta, { recursive: true });
  // As fotos do Google por um servidor local no endereço do Google: o Chromium do Lighthouse resolve o endereço do
  // Google para cá (com um certificado feito na hora)
  let servidor;
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(pasta, 'chave.pem'), '-out', path.join(pasta, 'cert.pem'),
      '-days', '2', '-subj', '/CN=lh3.googleusercontent.com', '-addext', 'subjectAltName=DNS:lh3.googleusercontent.com'], { stdio: 'ignore' });
    servidor = https.createServer({ key: fs.readFileSync(path.join(pasta, 'chave.pem')), cert: fs.readFileSync(path.join(pasta, 'cert.pem')) }, async (req, res) => {
      const f = URIS.get(`https://lh3.googleusercontent.com${req.url}`);
      if (!f) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400' });
      res.end(await jpegDoGoogle(f));
    });
    await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  } catch (e) {
    check('Lighthouse: o servidor das fotos do Google no endereço do Google (precisa do openssl)', false, e.message);
    return;
  }
  const porta = servidor.address().port;
  const resultados = [];
  for (const s of sites) {
    const arq = path.join(pasta, `${s.id}.json`);
    try {
      // Sem parar este processo, que serve as páginas e as fotos (scripts/rodar-lighthouse.js)
      const j = await rodarLighthouse({
        cli: LIGHTHOUSE, url: `${BASE}/p/${s.slug}`, saida: arq, log: path.join(pasta, `${s.id}.log`), chromium: CHROMIUM,
        flagsDoChromium: ['--no-proxy-server', '--ignore-certificate-errors', `--host-resolver-rules="MAP lh3.googleusercontent.com:443 127.0.0.1:${porta}"`]
      });
      const n = (c) => Math.round(((j.categories[c] || {}).score || 0) * 100);
      const r = {
        desempenho: n('performance'), acessibilidade: n('accessibility'), boasPraticas: n('best-practices'), seo: n('seo'),
        lcp: (j.audits['largest-contentful-paint'] || {}).displayValue, cls: (j.audits['cumulative-layout-shift'] || {}).displayValue,
        tbt: (j.audits['total-blocking-time'] || {}).displayValue, lcpElemento: (((j.audits['largest-contentful-paint-element'] || {}).details || {}).items || [])
          .flatMap(i => (i.items || [i])).map(i => (i.node && i.node.snippet) || '').filter(Boolean)[0] || ''
      };
      resultados.push({ site: s.nome, ...r });
      check(`Lighthouse no celular (${s.nome}, capa ${s.capa && s.capa.real ? 'autorizada' : 'do Google'}): desempenho ${r.desempenho}, acessibilidade ${r.acessibilidade}, boas práticas ${r.boasPraticas} (meta: 90 ou mais); SEO ${r.seo}; LCP ${r.lcp}, CLS ${r.cls}${j.repetidoPor ? ` (medido de novo: o Lighthouse deu ${j.repetidoPor} na 1ª vez)` : ''}`,
        r.desempenho >= 90 && r.acessibilidade >= 90 && r.boasPraticas >= 90, JSON.stringify(r));
    } catch (e) {
      check(`Lighthouse no celular (${s.nome})`, false, e.message);
    }
  }
  servidor.close();
  if (process.env.LIGHTHOUSE_SAIDA) fs.writeFileSync(path.resolve(process.env.LIGHTHOUSE_SAIDA), JSON.stringify(resultados, null, 2));
}

(async () => {
  let browser;
  const inicio = Date.now();
  try {
    await subirServidor();
    const sites = [];
    for (const d of DEFS) sites.push(await montarSite(d));
    const CM = require('../src/site/criativo/comum');
    for (const s of sites) {
      const textoSobre = CM.TEXTO_NA_FOTO.dobra.includes(s.dobra);
      const certo = s.lead.previa.projeto.criativo.fotos === 2 && Boolean(s.capa) && s.dobra === s.caso.bruto.primeira_dobra &&
        (s.capa.real ? s.capa.real === s.fotos[0].id && textoSobre : s.capa.i === 0 && !textoSobre);
      check(`${s.nome}: montado com a marca (fotos: 2), ${s.escolha.reais} autorizadas e ${s.escolha.google} do Google; abertura ${s.dobra} com a capa ${s.capa && s.capa.real ? 'autorizada (texto por cima, no lado calmo)' : 'do Google (a foto ao lado do texto)'}`,
        Boolean(certo), JSON.stringify({ capa: s.capa, dobra: s.dobra, trocas: s.trocas.slice(0, 4) }));
    }

    if (SO_LIGHTHOUSE) console.log('\n(SO_LIGHTHOUSE=1: só o Lighthouse, sem as conferências no navegador)');
    else browser = await puppeteer.launch({
      executablePath: CHROMIUM, headless: true, protocolTimeout: 90000,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
    });
    if (!SO_LIGHTHOUSE) {
      for (const s of sites) {
        console.log(`\n${s.nome} (${s.nicho}, ${s.slug})`);
        try { await conferirSite(browser, s); } catch (e) { check(`${s.nome}: o teste do site chega ao fim`, false, e && e.stack ? e.stack : e); }
      }
      await browser.close().catch(() => {});
      browser = null;

      console.log('\nA conferência completa do sistema (um site de cada nicho)');
      for (const id of ['fsn-od-b', 'fsn-bb-a', 'fsn-pz-b']) {
        const s = sites.find(x => x.id === id);
        try { await conferenciaCompleta(s); } catch (e) { check(`qa.conferir (${s.nome}) chega ao fim`, false, e && e.stack ? e.stack : e); }
      }
      console.log('\nA conferência completa de um site só com as fotos do Google');
      for (const d of SO_GOOGLE) {
        try { await conferenciaCompleta(await montarSite(d)); } catch (e) { check(`qa.conferir (${d.nome}) chega ao fim`, false, e && e.stack ? e.stack : e); }
      }
    }

    if (LIGHTHOUSE) {
      console.log('\nLighthouse no celular');
      await lighthouse(sites);
    } else {
      console.log('\n(Lighthouse no celular: defina LIGHTHOUSE=<caminho do cli.js do Lighthouse> para medir também)');
    }
    check('a chave do Google só no cabeçalho dos pedidos ao Google', G.chaves.size === 1 && G.chaves.has(CHAVE), [...G.chaves].join(', '));
  } catch (e) {
    falhas++;
    console.log(`FALHA erro no teste: ${e && e.stack ? e.stack : e}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    google.close();
    fs.rmSync(DATA, { recursive: true, force: true });
  }
  console.log(`\n${ok} ok, ${falhas} falhas (${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(falhas ? 1 : 0);
})();
