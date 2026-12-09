#!/usr/bin/env node
/**
 * Provas reais das fotos do Google ao vivo (Places API nova), com a chave de verdade. Sem IA, sem WhatsApp, e nada do
 * Google fica guardado: o sistema sobe numa pasta temporária, apagada no fim (as capturas e o relatório ficam na pasta
 * de saída, para você conferir o crédito; apague depois de olhar).
 * A chave: na Railway, a variável GOOGLE_PLACES_API_KEY; numa sessão do Claude Code na nuvem, o segredo de rede do
 * ambiente (host places.googleapis.com, cabeçalho X-Goog-Api-Key): o proxy da sessão põe a chave nos pedidos, e ela
 * nunca aparece aqui. Na sessão, rode com NODE_USE_ENV_PROXY=1 (o fetch do Node passa pelo proxy).
 *
 * 1. Uma empresa real de cada nicho (barbearia, pizzaria e odontologia): a busca só dos Place IDs (sem custo) e a
 *    conferência pelo Place ID (o mesmo id, o nome e o endereço, na cidade certa).
 * 2. A lista de fotos (só id,photos, sem custo), duas vezes: os campos de cada foto e se os nomes, a ordem, os
 *    tamanhos e os autores ficam iguais (o site acha cada foto pela posição e pela orientação).
 * 3. O endereço de uma foto (photoUri): o endereço do Google (o da política de segurança dos sites), sem a chave, e a
 *    foto abre no tamanho pedido. Com --validade, o mesmo endereço é aberto de novo em +5, +30, +60 e +120 minutos (o
 *    cache do endereço no navegador, CACHE_ENDERECO_S, fica em até metade disso).
 * 4. O nome de uma foto que não vale mais: a resposta do Google e a recuperação do sistema (a lista nova, uma vez).
 * 5. Pelo próprio sistema, numa porta local: o site de cada empresa (o desenho de antes, com as fotos ao vivo): o 302
 *    para a foto, a conferência sem pedir foto ao Google, o robô sem foto, o crédito à vista nas capturas (360 e
 *    1440 px) e nada do Google gravado no disco.
 * 6. Lighthouse no celular (com --lighthouse <caminho do cli.js do Lighthouse>): a meta é 90 ou mais.
 * 7. A contagem das chamadas de cada tipo, para conferir na cobrança (cerca de 40 fotos no total).
 *
 *   NODE_USE_ENV_PROXY=1 node scripts/verificar-google-fotos.js --saida <pasta>
 *   --cidade "Belo Horizonte"     a cidade da busca (padrão: Belo Horizonte)
 *   --ids id1,id2,id3             os Place IDs (barbearia, pizzaria, odontologia), sem a busca
 *   --validade                    fica aberto por 2 horas medindo quanto tempo vale o endereço de uma foto
 *   --lighthouse <cli.js>         roda o Lighthouse no celular em cada site
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const arg = (nome, padrao = '') => { const i = args.indexOf(`--${nome}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : padrao; };
const SAIDA = path.resolve(arg('saida', path.join(os.tmpdir(), 'verificar-google-fotos')));
const CIDADE = arg('cidade', 'Belo Horizonte');
const IDS = arg('ids').split(',').map(s => s.trim()).filter(Boolean);
const VALIDADE = args.includes('--validade');
const LIGHTHOUSE = arg('lighthouse');

if (process.env.HTTPS_PROXY && process.env.NODE_USE_ENV_PROXY !== '1') {
  console.log('Rode com NODE_USE_ENV_PROXY=1 (o fetch do Node passa pelo proxy desta sessão).');
  process.exit(2);
}
// Na sessão, o proxy põe a chave de verdade no cabeçalho: aqui vai só um texto no lugar (o sistema pede uma chave)
if (!process.env.GOOGLE_PLACES_API_KEY && process.env.HTTPS_PROXY) process.env.GOOGLE_PLACES_API_KEY = 'chave-posta-pelo-proxy-da-sessao';
if (!process.env.GOOGLE_PLACES_API_KEY) {
  console.log('Falta a chave: GOOGLE_PLACES_API_KEY (Railway) ou o segredo de rede do ambiente (sessão na nuvem).');
  process.exit(2);
}

// O sistema sobe neste processo, numa pasta temporária (antes de carregar qualquer módulo que lê a pasta)
const DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'verificar-google-fotos-dados-'));
const PORTA = 7960 + Math.floor(Math.random() * 140);
Object.assign(process.env, { DATA_DIR: DADOS, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: `prova-${Date.now()}`, WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '', PREVIA_URL: `http://127.0.0.1:${PORTA}` });
delete process.env.QA_FALSO;
delete process.env.PLACES_BASE_URL;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
fs.mkdirSync(SAIDA, { recursive: true });

const fotosGoogle = require('../src/fotos-google');
const qa = require('../src/site/qa');
const { rodarLighthouse } = require('./rodar-lighthouse');
const pj = require('../src/site/projeto');
const fx = require('../test/fixtures/sites');
const ANTIGA = require('../test/fixtures/odontologia-antiga.json');

const GOOGLE = 'https://places.googleapis.com/v1';
const LOCAL = `http://127.0.0.1:${PORTA}`;
const UA_PESSOA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const UA_ROBO = 'WhatsApp/2.24.10.0 A';
const FOTOS_POR_SITE = 4;

let ok = 0;
let falhas = 0;
const relatorio = { em: new Date().toISOString(), cidade: CIDADE, empresas: [], chamadas: {}, validade: [], lighthouse: [], verificacoes: [] };
function check(nome, cond, extra = '') {
  relatorio.verificacoes.push({ nome, ok: Boolean(cond), extra: cond ? '' : String(extra).slice(0, 600) });
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${String(extra).slice(0, 600)}` : ''}`); }
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const copia = (o) => JSON.parse(JSON.stringify(o));

// ─── Chamadas diretas ao Google (contadas) ───────────────────────────────────
const CHAMADAS = { buscaSoIds: 0, identidade: 0, lista: 0, foto: 0, fotoComNomeVencido: 0, aberturaDoEndereco: 0 };
async function google(caminho, { tipo, metodo = 'GET', mascara, corpo } = {}) {
  CHAMADAS[tipo]++;
  const headers = { 'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY };
  if (mascara) headers['X-Goog-FieldMask'] = mascara;
  if (corpo) headers['content-type'] = 'application/json';
  try {
    const res = await fetch(`${GOOGLE}${caminho}`, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined, redirect: 'manual', signal: AbortSignal.timeout(20000) });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  } catch (e) {
    return { status: 0, json: {}, erro: `${e.message}${e.cause ? ` (${e.cause.code || e.cause.message})` : ''}` };
  }
}
/** Abre o endereço de uma foto (no Google, sem a chave): o tipo e o tamanho. A foto fica só na memória e é descartada. */
async function abrirEndereco(uri) {
  CHAMADAS.aberturaDoEndereco++;
  try {
    const res = await fetch(uri, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
    const buf = Buffer.from(await res.arrayBuffer());
    let w = 0; let h = 0;
    if (res.ok) { try { const m = await require('sharp')(buf).metadata(); w = m.width; h = m.height; } catch (e) { /* não é imagem */ } }
    return { status: res.status, tipo: res.headers.get('content-type') || '', bytes: buf.length, w, h, cache: res.headers.get('cache-control') || '' };
  } catch (e) {
    return { status: 0, erro: e.message };
  }
}
const semChave = (u) => !/[?&]key=/i.test(u) && !/AIza[0-9A-Za-z_-]{20,}/.test(u);

// ─── 1 e 2. As empresas e as listas de fotos ─────────────────────────────────
const NICHOS = [
  { nicho: 'barbearia', busca: `barbearia em ${CIDADE}` },
  { nicho: 'pizzaria', busca: `pizzaria em ${CIDADE}` },
  { nicho: 'odontologia', busca: `clínica odontológica em ${CIDADE}` }
];
const CAMPOS_FOTO = (p) => typeof p.name === 'string' && p.widthPx > 0 && p.heightPx > 0 && Array.isArray(p.authorAttributions) &&
  p.authorAttributions.every(a => typeof a.displayName === 'string' && /^https:\/\//.test(a.uri || '')) && /^https:\/\//.test(p.flagContentUri || '') && /^https:\/\//.test(p.googleMapsUri || '');
const resumoDaLista = (fotos) => fotos.map(p => `${p.widthPx}x${p.heightPx}:${(p.authorAttributions || []).map(a => a.displayName).join('+')}`);

async function escolherEmpresa(n, i) {
  let candidatos = IDS[i] ? [IDS[i]] : [];
  if (!candidatos.length) {
    const r = await google('/places:searchText', { tipo: 'buscaSoIds', metodo: 'POST', mascara: 'places.id', corpo: { textQuery: n.busca, languageCode: 'pt-BR', regionCode: 'BR', pageSize: 8 } });
    if (r.status !== 200) return { erro: `a busca respondeu ${r.status || r.erro} ${JSON.stringify(r.json.error || '').slice(0, 200)}` };
    candidatos = (r.json.places || []).map(p => p.id).filter(Boolean);
  }
  for (const id of candidatos) {
    const l = await google(`/places/${encodeURIComponent(id)}`, { tipo: 'lista', mascara: 'id,photos' });
    if (l.status !== 200) return { erro: `a lista respondeu ${l.status || l.erro} ${JSON.stringify(l.json.error || '').slice(0, 200)}` };
    if ((l.json.photos || []).length >= FOTOS_POR_SITE) return { id, lista: l.json };
  }
  return { erro: `nenhuma das ${candidatos.length} empresas tem ${FOTOS_POR_SITE} fotos ou mais` };
}

// ─── 5. O site de cada empresa no próprio sistema (o desenho de antes, já migrado: só a posição e a orientação) ─
function siteDe(n, empresa) {
  const fotos = empresa.lista.photos.slice(0, FOTOS_POR_SITE).map((p, i) => ({ i, o: fotosGoogle.orientacao(p.widthPx, p.heightPx) }));
  const slug = `prova-${n.nicho}`;
  let lead;
  if (n.nicho === 'odontologia') {
    lead = copia(ANTIGA.casos.find(c => c.rotulo === 'moderna/dividida-5').lead);
    lead.previa.projeto.direcao.fotos = lead.previa.projeto.direcao.fotos.slice(0, fotos.length).map(f => ({ ...f, alt: '' }));
  } else {
    const [base, projeto] = n.nicho === 'pizzaria' ? [fx.PIZZARIA, fx.PROJETO_PIZZARIA] : [fx.BARBEARIA, fx.PROJETO_BARBEARIA];
    lead = copia(base);
    const p = copia(projeto);
    p.direcao.abertura = 'dividida';
    p.direcao.capa = 1;
    p.direcao.fotos = fotos.map((f, k) => ({ n: k + 1, uso: k === 1 ? 'sobre' : 'galeria', alt: '' }));
    lead.previa = { versao: 2, projeto: pj.conferir(p, lead, { totalFotos: fotos.length }).projeto };
  }
  delete lead.photos;
  Object.assign(lead, { id: `prova-${n.nicho}`, name: empresa.nome || lead.name, placeId: empresa.id, status: 'novo', fotosGoogle: { total: empresa.lista.photos.length, daEmpresa: 0 } });
  Object.assign(lead.previa, { slug, fotos, criadaEm: new Date(Date.now() - 3600000).toISOString(), expiraEm: new Date(Date.now() + 2 * 86400000).toISOString(), desativadaEm: null, capturas: [] });
  return lead;
}

async function subirSistema(leads) {
  fs.writeFileSync(path.join(DADOS, 'leads.json'), JSON.stringify(leads));
  fs.writeFileSync(path.join(DADOS, 'settings.json'), JSON.stringify({ migracoes: { fotosGoogleV1: new Date().toISOString() } }));
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${LOCAL}/p/${leads[0].previa.slug}`, { headers: qa.cabecalhos() })).status === 200) return; } catch (e) { /* ainda subindo */ }
    await pausa(100);
  }
  throw new Error('o sistema não subiu');
}

/** Tudo o que ficou na pasta de dados do sistema: nenhum arquivo pode ter endereço, nome ou bytes de foto do Google. */
function procurarNoDisco() {
  const achados = [];
  const andar = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { andar(f); continue; }
      const buf = fs.readFileSync(f);
      const txt = buf.toString('latin1');
      if (/googleusercontent\.com|places\/[\w-]+\/photos\/|photoUri|authorAttributions/.test(txt) || (buf[0] === 0xff && buf[1] === 0xd8) || /^RIFF....WEBP/.test(txt.slice(0, 12))) achados.push(path.relative(DADOS, f));
    }
  };
  andar(DADOS);
  return { achados, arquivos: fs.readdirSync(DADOS) };
}

async function capturas(leads) {
  const chromium = qa.caminhoChromium();
  if (!chromium) { console.log('(sem Chromium: as capturas ficam de fora)'); return; }
  const puppeteer = require('puppeteer-core');
  const proxy = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : [];
  const browser = await puppeteer.launch({ executablePath: chromium, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', ...proxy] });
  try {
    for (const lead of leads) {
      for (const [largura, altura, movel] of [[360, 740, true], [1440, 900, false]]) {
        const ctx = await browser.createBrowserContext();
        const page = await ctx.newPage();
        await page.setViewport({ width: largura, height: altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
        await page.setUserAgent(UA_PESSOA);
        const erros = [];
        page.on('console', m => { if (/^(error|warning)$/.test(m.type())) erros.push(m.text()); });
        page.on('requestfailed', r => erros.push(`falhou ${r.url().split('?')[0]}`));
        await page.goto(`${LOCAL}/p/${lead.previa.slug}`, { waitUntil: 'networkidle0', timeout: 60000 });
        const alturaPg = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y <= alturaPg; y += Math.round(altura * 0.6)) { await page.evaluate(yy => window.scrollTo(0, yy), y); await pausa(120); }
        await pausa(1500);
        await page.evaluate(() => window.scrollTo(0, 0));
        await pausa(500);
        const r = await page.evaluate((slug) => {
          const fotos = [...document.querySelectorAll('img')].filter(i => (i.getAttribute('src') || '').startsWith(`/p/${slug}/foto/`));
          const selos = [...document.querySelectorAll('.gbl-gm.gbl-pronto')];
          const legendas = [...document.querySelectorAll('.gbl-leg')];
          return {
            fotos: fotos.length, carregadas: fotos.filter(i => i.complete && i.naturalWidth > 0).length,
            quebradas: [...document.querySelectorAll('img')].filter(i => i.complete && i.getAttribute('src') && i.naturalWidth === 0).length,
            selos: selos.map(s => s.textContent), legendas: legendas.map(l => l.textContent),
            links: [...document.querySelectorAll('.gbl-gm a, .gbl-leg a')].map(a => a.href.split('?')[0])
          };
        }, lead.previa.slug);
        check(`${lead.id} ${largura} px: as fotos do Google abrem (${r.carregadas} de ${r.fotos}), nenhuma quebrada, sem erro`, r.fotos > 0 && r.carregadas === r.fotos && !r.quebradas && !erros.length, JSON.stringify({ ...r, erros: erros.slice(0, 4) }));
        check(`${lead.id} ${largura} px: o crédito à vista ("Google Maps", quem publicou, os links do perfil e para denunciar)`,
          (r.selos.length || r.legendas.length) && r.selos.every(s => s.startsWith('Google Maps')) && r.links.some(h => /^https:\/\/(www\.)?google\.com\/local\/imagery\/report/.test(h) || /^https:\/\/maps\.google\.com\/maps\/contrib\//.test(h)),
          JSON.stringify(r));
        await page.screenshot({ path: path.join(SAIDA, `${lead.id}-${largura}-topo.jpg`), type: 'jpeg', quality: 70 });
        const alvo = await page.$('.gbl-gm.gbl-pronto');
        if (alvo) {
          await alvo.evaluate(el => el.scrollIntoView({ block: 'center' }));
          await pausa(400);
          await page.screenshot({ path: path.join(SAIDA, `${lead.id}-${largura}-credito.jpg`), type: 'jpeg', quality: 70 });
        }
        await ctx.close();
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

async function lighthouse(lead) {
  const chromium = qa.caminhoChromium();
  const proxy = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : [];
  const arq = path.join(SAIDA, `lighthouse-${lead.id}.json`);
  try {
    // Sem parar este processo, que serve as páginas (scripts/rodar-lighthouse.js)
    const j = await rodarLighthouse({ cli: LIGHTHOUSE, url: `${LOCAL}/p/${lead.previa.slug}`, saida: arq, log: path.join(SAIDA, `lighthouse-${lead.id}.log`), chromium, flagsDoChromium: proxy });
    const n = (c) => Math.round(((j.categories[c] || {}).score || 0) * 100);
    const r = { site: lead.id, desempenho: n('performance'), acessibilidade: n('accessibility'), boasPraticas: n('best-practices'), seo: n('seo'),
      lcp: (j.audits['largest-contentful-paint'] || {}).displayValue, cls: (j.audits['cumulative-layout-shift'] || {}).displayValue };
    relatorio.lighthouse.push(r);
    check(`${lead.id}: Lighthouse no celular ${r.desempenho} de desempenho (meta: 90 ou mais)`, r.desempenho >= 90, JSON.stringify(r));
  } catch (e) {
    check(`${lead.id}: Lighthouse no celular`, false, e.message);
  }
}

// ─── A validade do endereço de uma foto ──────────────────────────────────────
async function medirValidade(enderecos) {
  const marcos = [5, 30, 60, 120];
  const inicio = Date.now();
  for (const min of marcos) {
    const falta = inicio + min * 60000 - Date.now();
    if (falta > 0) await pausa(falta);
    for (const e of enderecos) {
      const r = await abrirEndereco(e.uri);
      relatorio.validade.push({ empresa: e.empresa, minutos: min, status: r.status, bytes: r.bytes || 0 });
      console.log(`validade: ${e.empresa}, +${min} min: ${r.status}${r.erro ? ` (${r.erro})` : ''}`);
    }
    fs.writeFileSync(path.join(SAIDA, 'relatorio.json'), JSON.stringify({ ...relatorio, chamadas: { ...CHAMADAS } }, null, 2));
  }
  // O último marco em que todos os endereços ainda abriam (sem nenhum vencido antes)
  let ate = 0;
  for (const min of marcos) {
    if (relatorio.validade.filter(v => v.minutos === min).every(v => v.status === 200)) ate = min;
    else break;
  }
  check(`o endereço de uma foto vale pelo menos ${ate} min; o navegador guarda o endereço por ${fotosGoogle.CACHE_ENDERECO_S / 60} min (até a metade)`, ate * 60 >= 2 * fotosGoogle.CACHE_ENDERECO_S, JSON.stringify(relatorio.validade));
}

(async () => {
  let leads = [];
  const enderecos = [];
  try {
    console.log(`\n1 e 2. Uma empresa de cada nicho em ${CIDADE} e a lista de fotos (duas vezes)`);
    for (const [i, n] of NICHOS.entries()) {
      const e = await escolherEmpresa(n, i);
      if (e.erro) {
        check(`${n.nicho}: uma empresa com ${FOTOS_POR_SITE} fotos ou mais`, false, e.erro);
        if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(e.erro)) {
          console.log('\nO Google recusou a chave: na sessão, o segredo de rede do ambiente (places.googleapis.com, cabeçalho X-Goog-Api-Key, sem prefixo) ainda não foi salvo ou não está valendo; na Railway, confira GOOGLE_PLACES_API_KEY e se a "Places API (New)" está ligada na chave.');
          break;
        }
        if (/ECONNREFUSED|ENOTFOUND|407|blocked|fetch failed|ECONNRESET/i.test(e.erro)) {
          console.log('\nO Google não respondeu por esta sessão (a rede bloqueou places.googleapis.com?).');
          break;
        }
        continue;
      }
      const d = await google(`/places/${encodeURIComponent(e.id)}`, { tipo: 'identidade', mascara: 'id,displayName,formattedAddress,businessStatus' });
      const nome = (d.json.displayName || {}).text || '';
      const endereco = d.json.formattedAddress || '';
      check(`${n.nicho}: a empresa certa pelo Place ID (${nome}, ${endereco})`, d.status === 200 && d.json.id === e.id && nome && new RegExp(CIDADE.split(' ')[0], 'i').test(endereco), JSON.stringify(d.json).slice(0, 300));
      const fotos = e.lista.photos;
      check(`${n.nicho}: os campos de cada foto (nome, tamanho, autores com link, link para denunciar e link do Maps), ${fotos.length} fotos`, fotos.every(CAMPOS_FOTO) && fotos.length <= fotosGoogle.MAX_FOTOS,
        JSON.stringify(fotos.find(p => !CAMPOS_FOTO(p)) || fotos.length));
      const l2 = await google(`/places/${encodeURIComponent(e.id)}`, { tipo: 'lista', mascara: 'id,photos' });
      const f2 = l2.json.photos || [];
      const nomesIguais = f2.length === fotos.length && f2.every((p, k) => p.name === fotos[k].name);
      const ordemIgual = JSON.stringify(resumoDaLista(f2)) === JSON.stringify(resumoDaLista(fotos));
      console.log(`     nomes das fotos iguais nas duas consultas: ${nomesIguais ? 'sim' : 'não'}; a mesma ordem, os mesmos tamanhos e autores: ${ordemIgual ? 'sim' : 'não'}`);
      check(`${n.nicho}: a mesma ordem, os mesmos tamanhos e os mesmos autores nas duas consultas (o site acha cada foto pela posição)`, ordemIgual, JSON.stringify([resumoDaLista(fotos), resumoDaLista(f2)]));
      relatorio.empresas.push({ nicho: n.nicho, placeId: e.id, nome, endereco, fotos: fotos.length, nomesIguais, ordemIgual });
      e.nome = nome;
      e.nicho = n;

      console.log(`\n3. O endereço de uma foto (${n.nicho})`);
      const m = await google(`/${fotos[0].name}/media?maxWidthPx=800&skipHttpRedirect=true`, { tipo: 'foto' });
      const uri = (m.json && m.json.photoUri) || '';
      let host = '';
      try { host = new URL(uri).host; } catch (x) { /* sem endereço */ }
      console.log(`     o endereço da foto fica em: ${host || '(nenhum)'}`);
      check(`${n.nicho}: o endereço da foto é do Google (${host}), o mesmo da política de segurança, e não leva a chave`, m.status === 200 && fotosGoogle.HOST_FOTO.test(uri) && semChave(uri), `${m.status} ${host}`);
      const a = await abrirEndereco(uri);
      check(`${n.nicho}: a foto abre pelo endereço (${a.tipo}, ${a.w}x${a.h}, até 800 px de largura)`, a.status === 200 && /^image\//.test(a.tipo) && a.w > 0 && a.w <= 800, JSON.stringify(a));
      enderecos.push({ empresa: n.nicho, uri });

      console.log(`\n4. O nome de uma foto que não vale mais (${n.nicho})`);
      // Uma letra do meio da referência trocada. A última letra não serve: num texto em base64 ela pode ser só
      // enchimento, e o Google aceitou o nome com a última letra trocada (dava a mesma foto, com 200)
      const [baseFoto, ref = ''] = fotos[0].name.split('/photos/');
      const meio = Math.floor(ref.length / 2);
      const vencido = `${baseFoto}/photos/${ref.slice(0, meio)}${ref[meio] === 'A' ? 'B' : 'A'}${ref.slice(meio + 1)}`;
      const v = await google(`/${vencido}/media?maxWidthPx=800&skipHttpRedirect=true`, { tipo: 'fotoComNomeVencido' });
      console.log(`     o Google responde ${v.status}: ${JSON.stringify((v.json.error || {}).message || '').slice(0, 160)}`);
      check(`${n.nicho}: o nome que não vale mais responde 400 ou 404 (o sistema pede a lista nova)`, [400, 404].includes(v.status), v.status);
      fotosGoogle._limpar();
      const viva = await fotosGoogle.vivo(e.id);
      if (viva && viva.fotos[0]) viva.fotos[0].name = vencido; // a lista da memória com o nome que não vale mais
      const antes = fotosGoogle.usoDoDia();
      const rec = await fotosGoogle.midia(e.id, 0, 800);
      const depois = fotosGoogle.usoDoDia();
      check(`${n.nicho}: o sistema se recupera sozinho (a lista nova, uma vez, e a foto certa)`, Boolean(rec.uri) && fotosGoogle.HOST_FOTO.test(rec.uri) && depois.listas === antes.listas + 1, JSON.stringify({ rec, antes, depois }));
      fotosGoogle._limpar();
      leads.push(siteDe(n, e));
    }

    if (leads.length) {
      console.log('\n5. Pelo próprio sistema, numa porta local');
      await subirSistema(leads);
      for (const lead of leads) {
        const pg = await fetch(`${LOCAL}/p/${lead.previa.slug}`, { headers: { 'user-agent': UA_PESSOA } });
        const html = await pg.text();
        const csp = pg.headers.get('content-security-policy') || '';
        check(`${lead.id}: a página com o crédito ao vivo, sem a chave e sem o nome das fotos no Google; a política de segurança com o endereço das fotos`,
          pg.status === 200 && html.includes('id="gbl-google-fotos"') && !/AIza[0-9A-Za-z_-]{20,}/.test(html) && !html.includes(process.env.GOOGLE_PLACES_API_KEY) && !/places\/[\w-]+\/photos\//.test(html) && csp.includes(fotosGoogle.HOSTS_FOTOS[0]),
          `${pg.status} ${csp}`);
        const usoAntes = fotosGoogle.usoDoDia().fotos;
        const f = await fetch(`${LOCAL}/p/${lead.previa.slug}/foto/0/800`, { headers: { 'user-agent': UA_PESSOA }, redirect: 'manual' });
        const destino = f.headers.get('location') || '';
        check(`${lead.id}: a foto vai direto ao Google (302, guardada só no navegador por ${fotosGoogle.CACHE_ENDERECO_S} s, sem referência)`,
          f.status === 302 && fotosGoogle.HOST_FOTO.test(destino) && semChave(destino) && f.headers.get('cache-control') === `private, max-age=${fotosGoogle.CACHE_ENDERECO_S}` && f.headers.get('referrer-policy') === 'no-referrer' && fotosGoogle.usoDoDia().fotos === usoAntes + 1,
          `${f.status} ${f.headers.get('cache-control')} ${f.headers.get('referrer-policy')}`);
        const usoQ = fotosGoogle.usoDoDia().fotos;
        const q = await fetch(`${LOCAL}/p/${lead.previa.slug}/foto/0/800`, { headers: qa.cabecalhos(), redirect: 'manual' });
        check(`${lead.id}: a conferência recebe o bloco neutro, sem pedir foto ao Google`, q.status === 200 && /image\/svg\+xml/.test(q.headers.get('content-type') || '') && fotosGoogle.usoDoDia().fotos === usoQ, q.status);
        const r = await fetch(`${LOCAL}/p/${lead.previa.slug}/foto/0/800`, { headers: { 'user-agent': UA_ROBO }, redirect: 'manual' });
        check(`${lead.id}: o robô (leitor de link do WhatsApp) não recebe a foto`, r.status === 404 && fotosGoogle.usoDoDia().fotos === usoQ, r.status);
      }
      await capturas(leads);
      if (LIGHTHOUSE) {
        console.log('\n6. Lighthouse no celular');
        for (const lead of leads) await lighthouse(lead);
      }
      const disco = procurarNoDisco();
      check('nada do Google gravado no disco do sistema (nenhuma foto, nenhum endereço, nenhum nome de foto, nenhum autor)', !disco.achados.length, JSON.stringify(disco));
      const uso = fotosGoogle.usoDoDia();
      relatorio.chamadas.sistema = uso;
      console.log(`\n7. As chamadas desta prova: ${JSON.stringify(CHAMADAS)}`);
      console.log(`   As chamadas do sistema (google-uso.json, hoje): ${JSON.stringify(uso)}`);
      console.log('   Na cobrança: "Text Search Essentials (IDs Only)" e "Place Details Essentials (IDs Only)" sem custo; "Place Details Pro" (a conferência pelo nome) e "Place Details Photos" (cada foto).');
    }
  } catch (e) {
    falhas++;
    console.log(`FALHA erro na prova: ${e && e.stack ? e.stack : e}`);
  }
  relatorio.chamadas.prova = { ...CHAMADAS };
  fs.writeFileSync(path.join(SAIDA, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
  if (VALIDADE && enderecos.length) {
    console.log('\n3b. Quanto tempo vale o endereço de uma foto (+5, +30, +60 e +120 min)');
    await medirValidade(enderecos);
    fs.writeFileSync(path.join(SAIDA, 'relatorio.json'), JSON.stringify({ ...relatorio, chamadas: { ...relatorio.chamadas, prova: { ...CHAMADAS } } }, null, 2));
  }
  fs.rmSync(DADOS, { recursive: true, force: true });
  console.log(`\n${ok} ok, ${falhas} falhas (relatório e capturas em ${SAIDA})`);
  process.exit(falhas ? 1 : 0);
})();
