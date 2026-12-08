/**
 * Teste no navegador das fotos autorizadas pela empresa: o bloco "Fotos da empresa (autorizadas)" da ficha (public/app.js
 * e public/app.css) e a página do dono no celular (src/site/pagina-fotos-dono.js e fotos-dono.js). npm run test:navegador
 * O sistema sobe neste processo com a IA falsa (servidor local no lugar da API). Sem o Chromium, o teste é pulado.
 * - Ficha (1440 px): enviar duas fotos com a autorização; a lista se atualiza sozinha até a análise terminar (aprovada e
 *   "Revisar" por causa de pessoas); as miniaturas carregam; mudar o texto alternativo; aprovar confirmando a autorização
 *   das pessoas; criar o link do dono.
 * - Página do dono (celular, 390 px): sem rolagem lateral; os avisos (sem nome, foto em HEIC); enviar uma foto e ver o
 *   status mudar de "em análise" para "Aprovada", com a miniatura.
 * - De volta na ficha: a foto do dono aparece ("Enviada pelo dono"); remover uma foto; a ficha no celular sem rolagem
 *   lateral. Nenhum erro no console.
 * PRINTS=<pasta>: guarda as telas (2x) para conferir a olho.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-reais-nav-'));
const PORTA = 6950 + Math.floor(Math.random() * 250);
Object.assign(process.env, {
  DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1',
  ANTHROPIC_API_KEY: 'sk-ant-chave-falsa-do-teste', PREVIA_URL: `http://127.0.0.1:${PORTA}`, GOOGLE_PLACES_API_KEY: ''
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

const PRINTS = process.env.PRINTS ? path.resolve(process.env.PRINTS) : '';
if (PRINTS) fs.mkdirSync(PRINTS, { recursive: true });
let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${String(extra).slice(0, 600)}` : ''}`); }
}
const BASE = `http://127.0.0.1:${PORTA}`;
let browser = null;

// ─── Fotos do teste (padrões, sem pessoas) ────────────────────────────────────
function aleatorio(semente) {
  let s = semente >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
async function foto(arquivo, w, h, semente) {
  const r = aleatorio(semente);
  const data = Buffer.alloc(w * h * 3);
  const blocos = Array.from({ length: 24 }, () => [r() * w, r() * h, 40 + r() * 160, [r() * 255, r() * 255, r() * 255]]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 3;
      let c = [120, 110, 100];
      for (const [bx, by, br, bc] of blocos) if (Math.abs(x - bx) < br && Math.abs(y - by) < br * 0.7) { c = bc; break; }
      const ruido = (r() - 0.5) * 60;
      data[p] = Math.max(0, Math.min(255, c[0] + ruido)); data[p + 1] = Math.max(0, Math.min(255, c[1] + ruido)); data[p + 2] = Math.max(0, Math.min(255, c[2] + ruido));
    }
  }
  await sharp(data, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 85 }).toFile(arquivo);
  return arquivo;
}

// ─── IA falsa ─────────────────────────────────────────────────────────────────
const RESPOSTAS = [];
const servidorIA = http.createServer((req, res) => {
  let corpo = '';
  req.on('data', d => { corpo += d; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(corpo || '{}'); } catch (e) { /* sem JSON */ }
    const r = RESPOSTAS.shift() || {};
    const j = {
      categoria: 'interno', impropria: false, qualidade: { nota: 8, problemas: [] }, combina: true,
      pessoas: { rostos: 0, identificaveis: false, criancas: false, paciente: false }, dados_pessoais: [],
      foco: { x: 0.5, y: 0.5 }, lado_calmo: 'direita', alt: 'Salão com cadeiras de couro e espelhos iluminados',
      ve: [{ item: 'cadeiras de couro', confianca: 'alta' }], cores_marca: [], resumo: 'O salão por dentro, bem iluminado.', ...r
    };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null,
      content: [{ type: 'text', text: JSON.stringify(j) }], usage: { input_tokens: 1500, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 1200 } }));
  });
});

(async () => {
  const inicio = Date.now();
  try {
    await new Promise(r => servidorIA.listen(0, '127.0.0.1', r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${servidorIA.address().port}`;
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-reais-arquivos-'));
    const F1 = await foto(path.join(pasta, 'salao.jpg'), 1600, 1067, 11);
    const F2 = await foto(path.join(pasta, 'equipe.jpg'), 1200, 900, 22);
    const F3 = await foto(path.join(pasta, 'fachada.jpg'), 1000, 1000, 33);
    const HEIC = path.join(pasta, 'IMG_0001.heic');
    fs.writeFileSync(HEIC, Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(64)]));

    browser = await puppeteer.launch({
      executablePath: CHROMIUM, headless: true, protocolTimeout: 60000,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
    });
    const storage = require('../src/storage');
    const leads = require('../src/leads');
    require('../server.js');
    for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* subindo */ } await new Promise(r => setTimeout(r, 50)); }
    leads.upsert({ placeId: 'place-navalha-nav', segment: 'barbearia', name: 'Barbearia Navalha Teste', phone: '(47) 99999-0000', city: 'Joinville', uf: 'SC' });
    const lead = leads.all().find(l => l.placeId === 'place-navalha-nav');
    lead.previa = { slug: 'barbearia-navalha-teste-n1', criadaEm: new Date().toISOString() };
    storage.save('leads');

    // ─── A ficha (1440 px) ──────────────────────────────────────────────────────
    const page = await browser.newPage();
    const erros = [];
    let registrar = false;
    page.on('console', m => { if (registrar && m.type() === 'error' && !/favicon\.ico/.test((m.location() || {}).url || '')) erros.push(m.text()); });
    page.on('pageerror', e => erros.push(e.message));
    page.on('dialog', d => d.accept());
    const escala = PRINTS ? 2 : 1;
    const print = async (p, nome, sel) => {
      if (!PRINTS) return;
      const el = sel ? await p.$(sel) : null;
      fs.writeFileSync(path.join(PRINTS, `${nome}.png`), Buffer.from(await (el || p).screenshot({ type: 'png' })));
    };
    await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: escala });
    await page.goto(`${BASE}/login`, { waitUntil: 'load' });
    await page.type('#password', 'senha-de-teste');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#login-form button[type="submit"]')]);
    registrar = true;
    await page.evaluate((id) => openDetail(id), lead.id);
    await page.waitForSelector('#detail[open] #d-fotos-reais .fr-envio', { timeout: 10000 });
    const vazio = await page.$eval('#d-fotos-reais', el => el.textContent.replace(/\s+/g, ' '));
    check('ficha: o bloco "Fotos da empresa (autorizadas)" com o envio, a autorização e o link do dono',
      /Nenhuma foto ainda/.test(vazio) && /A empresa autorizou o uso destas fotos/.test(vazio) && /Criar link para o dono/.test(vazio), vazio.slice(0, 300));

    // Enviar sem marcar a autorização
    const entrada = await page.$('#d-fr-arq');
    await entrada.uploadFile(F1, F2);
    await page.click('[data-fr="enviar"]');
    const aviso = await page.$eval('#d-fr-msg', el => el.textContent);
    check('ficha: enviar sem marcar a autorização da empresa pede a autorização', /autorização/.test(aviso), aviso);
    RESPOSTAS.push({}, { categoria: 'equipe', pessoas: { rostos: 2, identificaveis: true, criancas: false, paciente: false }, alt: 'Dois barbeiros sorrindo no salão', resumo: 'A equipe no salão.' });
    await page.click('#d-fr-autorizo');
    await page.click('[data-fr="enviar"]');
    await page.waitForFunction(() => document.querySelectorAll('#d-fotos-reais .fr-foto').length === 2 && !document.querySelector('#d-fotos-reais .fr-analisando'), { timeout: 30000 });
    const lista = await page.$$eval('#d-fotos-reais .fr-foto', els => els.map(li => ({
      classe: li.className, texto: li.textContent.replace(/\s+/g, ' '), img: (li.querySelector('img') || {}).naturalWidth || 0
    })));
    check('ficha: as duas fotos chegam, a lista se atualiza sozinha e a análise aparece (aprovada; com pessoas, para revisar)',
      lista.some(f => /fr-ok/.test(f.classe) && /Aprovada/.test(f.texto) && /O salão por dentro/.test(f.texto) && /Qualidade 8\/10/.test(f.texto)) &&
      lista.some(f => /fr-revisar/.test(f.classe) && /Revisar/.test(f.texto) && /pessoas/i.test(f.texto)), JSON.stringify(lista.map(f => f.texto.slice(0, 160))));
    await page.waitForFunction(() => [...document.querySelectorAll('#d-fotos-reais .fr-foto img')].every(i => i.complete && i.naturalWidth > 0), { timeout: 10000 });
    check('ficha: as miniaturas carregam', true);
    const resumo = await page.$eval('#d-fotos-reais .fr-resumo', el => el.textContent);
    check('ficha: o resumo (1 aprovada, 1 para revisar, 2 de 40)', /1 aprovada/.test(resumo) && /1 para você revisar/.test(resumo) && /2 de 40 fotos/.test(resumo), resumo);
    await print(page, '1-ficha-fotos', '#d-fotos-reais');

    // Mudar o texto alternativo da aprovada
    const ok1 = '#d-fotos-reais .fr-foto.fr-ok';
    await page.click(`${ok1} [data-fr-campo="alt"]`, { clickCount: 3 });
    await page.type(`${ok1} [data-fr-campo="alt"]`, 'Salão com três cadeiras antigas');
    await page.click(`${ok1} [data-fr="salvar"]`);
    await page.waitForFunction((s) => { const i = document.querySelector(`${s} [data-fr-campo="alt"]`); return i && i.value === 'Salão com três cadeiras antigas' && !document.querySelector('[data-fr-sujo]'); }, { timeout: 10000 }, ok1);
    const alt = await page.$eval(`${ok1} img`, el => el.alt);
    check('ficha: o texto alternativo escolhido vale (e vai para a miniatura)', alt === 'Salão com três cadeiras antigas', alt);

    // Aprovar a que tem pessoas: confirma que elas autorizaram
    await page.click('#d-fotos-reais .fr-foto.fr-revisar [data-fr="aprovar"]');
    await page.waitForFunction(() => document.querySelectorAll('#d-fotos-reais .fr-foto.fr-ok').length === 2, { timeout: 10000 });
    const aprovada = await page.$$eval('#d-fotos-reais .fr-foto', els => els.map(li => li.textContent.replace(/\s+/g, ' ')).join(' | '));
    check('ficha: aprovar a foto com pessoas confirmando a autorização delas', /as pessoas da foto autorizaram/.test(aprovada) && /Aprovada por você/.test(aprovada), aprovada.slice(0, 300));

    // O link do dono
    await page.click('[data-fr="criar-link"]');
    await page.waitForSelector('#d-fr-link', { timeout: 10000 });
    const link = await page.$eval('#d-fr-link', el => el.value);
    check('ficha: o link do dono criado, com o endereço do site', link.startsWith(`${BASE}/p/barbearia-navalha-teste-n1/fotos?t=`), link);

    // ─── A página do dono no celular (390 px) ────────────────────────────────────
    const dono = await browser.newPage();
    const errosDono = [];
    dono.on('console', m => { if (m.type() === 'error') errosDono.push(m.text()); });
    dono.on('pageerror', e => errosDono.push(e.message));
    await dono.setViewport({ width: 390, height: 844, deviceScaleFactor: escala, isMobile: true, hasTouch: true });
    await dono.goto(link, { waitUntil: 'load' });
    const medida = await dono.evaluate(() => ({ larg: document.documentElement.scrollWidth, botao: document.querySelector('#fd-enviar').getBoundingClientRect().height }));
    check('página do dono: no celular, sem rolagem lateral e com o botão de enviar de 44 px ou mais', medida.larg <= 390 && medida.botao >= 44, JSON.stringify(medida));
    await print(dono, '2-dono-celular');
    const escolher = await dono.$('#fd-fotos');
    await escolher.uploadFile(F3);
    await dono.click('#fd-autorizo');
    await dono.click('#fd-enviar');
    const semNome = await dono.$eval('#fd-erro', el => el.textContent);
    check('página do dono: sem o nome, o aviso pede o nome', /nome/.test(semNome), semNome);
    await escolher.uploadFile(HEIC);
    await dono.type('#fd-nome', 'Carlos Teste');
    await dono.click('#fd-enviar');
    await dono.waitForFunction(() => /HEIC/.test(document.querySelector('#fd-lista').textContent), { timeout: 10000 });
    check('página do dono: a foto em HEIC não sai do celular, com a dica do iPhone', true);
    const heic = await dono.$eval('#fd-lista .fd-foto', li => ({ neutro: Boolean(li.querySelector('.fd-miniatura')), img: Boolean(li.querySelector('img')) }));
    check('página do dono: a foto em HEIC fica com o quadro neutro (sem ícone de imagem quebrada)', heic.neutro && !heic.img, JSON.stringify(heic));
    await escolher.uploadFile(F3);
    await dono.click('#fd-enviar');
    await dono.waitForFunction(() => /Aprovada/.test(document.querySelector('#fd-lista').textContent), { timeout: 30000 });
    const doDono = await dono.$$eval('#fd-lista .fd-foto', els => els.map(li => ({ texto: li.textContent.replace(/\s+/g, ' '), img: (li.querySelector('img') || {}).naturalWidth || 0 })));
    check('página do dono: a foto enviada aparece "Aprovada", com a miniatura do sistema',
      doDono.some(f => /Aprovada/.test(f.texto) && f.img > 0), JSON.stringify(doDono));
    check('página do dono: sem rolagem lateral com a lista', (await dono.evaluate(() => document.documentElement.scrollWidth)) <= 390);
    await dono.evaluate(() => document.querySelector('#fd-lista').scrollIntoView());
    await dono.waitForFunction(() => [...document.querySelectorAll('#fd-lista img')].every(i => i.complete), { timeout: 10000 });
    check('página do dono: nenhuma miniatura quebrada na lista', await dono.$$eval('#fd-lista img', els => els.length > 0 && els.every(i => i.naturalWidth > 0)));
    await print(dono, '3-dono-enviada');
    check('página do dono: nenhum erro no console', !errosDono.length, errosDono.join(' | '));

    // ─── De volta na ficha ───────────────────────────────────────────────────────
    // Volta para a aba do painel: o Chrome segura o confirm() de uma aba que está atrás
    await page.bringToFront();
    await page.evaluate(() => document.querySelector('#detail').close());
    await page.evaluate((id) => openDetail(id), lead.id);
    await page.waitForFunction(() => document.querySelectorAll('#d-fotos-reais .fr-foto').length === 3, { timeout: 10000 });
    const tres = await page.$eval('#d-fotos-reais', el => el.textContent.replace(/\s+/g, ' '));
    check('ficha: a foto do dono aparece na lista ("Enviada pelo dono")', /Enviada pelo dono/.test(tres), tres.slice(0, 300));
    await page.click('#d-fotos-reais .fr-foto [data-fr="remover"]');
    await page.waitForFunction(() => document.querySelectorAll('#d-fotos-reais .fr-foto').length === 2, { timeout: 10000 });
    check('ficha: remover uma foto (confirmando)', true);
    // Trocar para celular recarrega a página (isMobile): abre a ficha de novo
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: escala, isMobile: true, hasTouch: true });
    await page.waitForFunction(() => typeof openDetail === 'function', { timeout: 10000 });
    await page.evaluate((id) => openDetail(id), lead.id);
    await page.waitForFunction(() => document.querySelectorAll('#d-fotos-reais .fr-foto').length === 2, { timeout: 10000 });
    // As miniaturas carregam quando o bloco aparece na tela (loading="lazy")
    await page.evaluate(() => document.querySelector('#d-fotos-reais').scrollIntoView());
    await page.waitForFunction(() => [...document.querySelectorAll('#d-fotos-reais .fr-foto img')].every(i => i.complete && i.naturalWidth > 0), { timeout: 10000 });
    const larg = await page.evaluate(() => {
      const box = document.querySelector('#d-fotos-reais');
      const r = box.getBoundingClientRect();
      const fora = [...box.querySelectorAll('button, select, input, img, label, p')].filter(el => el.getBoundingClientRect().right > r.right + 1)
        .map(el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className ? '.' + String(el.className).trim().replace(/\s+/g, '.') : ''} ${Math.round(el.getBoundingClientRect().right)}>${Math.round(r.right)}`);
      return { dentro: !fora.length, fora: fora.slice(0, 6), pagina: document.documentElement.scrollWidth };
    });
    check('ficha no celular (390 px): o bloco das fotos sem nada para fora', larg.dentro && larg.pagina <= 390, JSON.stringify(larg));
    // Capturas da tela do celular: a lista e o envio (o bloco fica dentro da ficha, que rola)
    await page.evaluate(() => document.querySelector('#d-fotos-reais .fr-foto').scrollIntoView());
    await print(page, '4-ficha-celular');
    await page.evaluate(() => document.querySelector('#d-fotos-reais .fr-envio').scrollIntoView());
    await print(page, '5-ficha-celular-envio');
    check('ficha: nenhum erro no console', !erros.length, erros.join(' | '));
    fs.rmSync(pasta, { recursive: true, force: true });
  } catch (e) {
    falhas++;
    console.log(`FALHA o teste parou: ${e.stack || e}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    servidorIA.close();
    fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  console.log(`\n${ok} ok, ${falhas} falhas (${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(falhas ? 1 : 0);
})();
