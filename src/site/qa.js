/**
 * Conferência do site no navegador (o Chromium do sistema, via puppeteer-core), antes de publicar:
 * abre a prévia em 360, 768 e 1440 px, mede problemas, testa os cliques e tira as capturas.
 *
 * - Só acessa o próprio sistema (todo o resto é bloqueado) e manda o cabeçalho interno da conferência,
 *   para a visita não contar como abertura da empresa.
 * - Um navegador por vez, fechado no fim de cada site (memória do Railway).
 * - Sem Chromium (CHROMIUM_PATH ou os caminhos comuns), devolve { disponivel: false } e o site fica
 *   marcado como "sem conferência visual".
 *
 * Devolve { ok, erros, avisos, tetos, medidas, interacoes, capturas, duracaoMs }:
 * - erros: problemas técnicos (o site não pode ser aprovado nem enviado);
 * - avisos: problemas de qualidade (entram na revisão e limitam a nota pelos "tetos").
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CAMINHOS = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/lib/chromium/chromium', '/opt/pw-browsers/chromium'];
const TOKEN = crypto.randomBytes(18).toString('hex');
const CABECALHO = 'x-gbl-conferencia';
const TELAS = [
  { nome: 'celular', largura: 360, altura: 780, movel: true },
  { nome: 'tablet', largura: 768, altura: 1024, movel: true },
  { nome: 'computador', largura: 1440, altura: 900, movel: false }
];

function caminhoChromium() {
  const env = String(process.env.CHROMIUM_PATH || '').trim();
  if (env) return fs.existsSync(env) ? env : '';
  return CAMINHOS.find(p => fs.existsSync(p)) || '';
}
const disponivel = () => Boolean(caminhoChromium());
/** A visita é da própria conferência? (o servidor não conta como abertura) */
const ehConferencia = (req) => Boolean(req && req.get && req.get(CABECALHO) === TOKEN);
/** Cabeçalho para os acessos internos do sistema (validação do link): também não contam como abertura. */
const cabecalhos = () => ({ [CABECALHO]: TOKEN });

let fila = Promise.resolve();
/** Confere um site (um por vez). url: endereço local da prévia; pasta: onde salvar as capturas. */
function conferir(url, opts = {}) {
  const r = fila.then(() => rodar(url, opts));
  fila = r.catch(() => {});
  return r;
}

const espera = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Percorre o agendamento online aberto na página, como um cliente, até a confirmação. Lança um erro com o motivo
 * quando uma etapa não funciona. naPrimeiraTela: roda na escolha do serviço (a captura da conferência).
 * - Barbearia: 7 etapas (vários serviços e "Continuar"; o horário numa etapa própria).
 * - Consultório (odontologia): um atendimento por consulta, que já avança; o profissional só quando mais de um atende;
 *   a data e o horário na mesma tela; a confirmação na hora ou o pedido que o consultório confirma.
 */
async function percorrerAgendamento(pg, { naPrimeiraTela } = {}) {
  const confirmar = (cond, msg) => { if (!cond) throw new Error(msg); };
  const etapa = (id) => pg.waitForFunction((x) => document.body.getAttribute('data-etapa') === x, { timeout: 8000 }, id).catch(() => { throw new Error(`não chegou na etapa "${id}"`); });
  // o "Continuar" que está na tela (no celular, o da barra de baixo)
  const continuar = () => pg.evaluate(() => { const bs = [...document.querySelectorAll('.ag-continuar')]; const b = bs.find(x => x.getClientRects().length) || bs[0]; if (b) b.click(); return Boolean(b); });
  const qualquerProfissional = () => pg.evaluate(() => { const b = document.querySelector('.ag-prof[data-id="qualquer"]') || document.querySelector('.ag-prof'); if (b) b.click(); return Boolean(b); });
  const od = await pg.evaluate(() => document.body.getAttribute('data-nicho') === 'odontologia');
  await etapa('servico');
  if (naPrimeiraTela) await naPrimeiraTela();
  if (od) {
    // de preferência um atendimento confirmado na hora (o que o consultório confirma também vale)
    confirmar(await pg.evaluate(() => { const l = [...document.querySelectorAll('.ag-serv')]; const b = l.find(x => !x.querySelector('.ag-conf.is-consultorio')) || l[0]; if (b) b.click(); return Boolean(b); }), 'não há atendimentos para escolher');
    await pg.waitForFunction(() => /^(profissional|data)$/.test(document.body.getAttribute('data-etapa') || ''), { timeout: 8000 }).catch(() => { throw new Error('o atendimento escolhido não avançou'); });
    if ((await pg.evaluate(() => document.body.getAttribute('data-etapa'))) === 'profissional') confirmar(await qualquerProfissional(), 'não há profissionais para escolher');
  } else {
    confirmar(await pg.evaluate(() => { const b = document.querySelector('.ag-serv'); if (b) b.click(); return Boolean(b); }), 'não há serviços para escolher');
    confirmar(await continuar(), 'não há o botão "Continuar"');
    await etapa('profissional');
    confirmar(await qualquerProfissional(), 'não há profissionais para escolher');
  }
  await etapa('data');
  let dia = false;
  for (let mes = 0; mes < 3 && !dia; mes++) {
    dia = await pg.evaluate(() => { const b = document.querySelector('.ag-dia.is-livre'); if (b) b.click(); return Boolean(b); });
    if (!dia) { await pg.evaluate(() => { const b = document.querySelector('[data-acao="mes"][data-d="1"]'); if (b) b.click(); }); await espera(200); }
  }
  confirmar(dia, 'o calendário não mostrou nenhum dia livre');
  // consultório: os horários do dia aparecem logo abaixo do calendário, na mesma etapa
  if (od) await pg.waitForFunction(() => Boolean(document.querySelector('#ag-horas .ag-hora[data-acao="hora"]')), { timeout: 8000 }).catch(() => { throw new Error('o dia escolhido não mostrou horários livres'); });
  else await etapa('horario');
  confirmar(await pg.evaluate(() => { const b = document.querySelector('.ag-hora[data-acao="hora"]'); if (b) b.click(); return Boolean(b); }), 'o dia escolhido não mostrou horários livres');
  await etapa('dados');
  await pg.type('#ag-nome', 'Teste da Conferência');
  await pg.type('#ag-whats', '11987654321');
  confirmar(await continuar(), 'não há o botão "Revisar"');
  await etapa('revisao');
  await pg.evaluate(() => document.getElementById('ag-confirmar').click());
  await etapa('confirmado');
  // sem diferenciar maiúsculas: o estilo do site pode pôr o título da confirmação em caixa alta (o innerText vem assim)
  confirmar(await pg.evaluate((consultorio) => (consultorio ? /Seu agendamento foi confirmado!|Solicitação recebida\. Aguardando confirmação do consultório\./i : /confirmado com sucesso/i)
    .test(document.getElementById('ag-tela').innerText), od), 'a confirmação não apareceu');
}

// Nos testes do robô (QA_FALSO=1): só confere que a página abre, sem navegador (rápido)
async function falsa(url, { odonto = false } = {}) {
  const inicio = Date.now();
  const r = await fetch(url, { headers: cabecalhos() });
  const html = await r.text();
  const ok = r.status === 200 && html.includes('data-previa');
  return { disponivel: true, falsa: true, ok, erros: ok ? [] : [`A página respondeu ${r.status}.`], avisos: [], tetos: { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 }, medidas: {}, interacoes: {}, capturas: [], ...(odonto ? { odonto: { medidas: {}, problemas: [], avisos: [], erro: '' } } : {}), duracaoMs: Date.now() - inicio };
}

/**
 * Na página: as marcas do motor de direção criativa (html.v3) que esta conferência e o script das páginas procuram (o
 * menu, a abertura com o título e o botão, o final, a barra de agendar, as abas, o carrossel, as perguntas e o mapa de
 * cada seção que tem um deles). Devolve as que faltam, ou null fora do motor novo.
 */
function marcasQueFaltam() {
  if (!document.documentElement.classList.contains('v3')) return null;
  const f = [];
  const exigir = (sel, dentro = document) => { if (!dentro.querySelector(sel)) f.push(sel); };
  ['#topo', '#topo .logo', '#menu-btn', '#nav[data-espiao]', '.hero#inicio', '#inicio .hero-tit', '#inicio .acoes .btn', '#final'].forEach(s => exigir(s));
  if (document.documentElement.classList.contains('com-agenda')) exigir('.barra-agendar a.btn');
  for (const s of document.querySelectorAll('section[data-c]')) {
    const c = s.getAttribute('data-c');
    if (c === 'oferta:abas') exigir('[data-abas]', s);
    if (/:carrossel$/.test(c)) exigir('[data-car]', s);
    if (/^duvidas:/.test(c)) exigir('.faq details', s);
    if (/^local:/.test(c)) { exigir('#mapa', s); exigir('#mapa-carregar', s); }
  }
  return f.map(x => x.replace(/^#inicio /, 'abertura: '));
}

/**
 * Odontologia (opção odonto, só a montagem da odontologia pede): as medições de src/site/qa-odontologia.js em 360 e
 * 1440 px (espaço vazio, laterais vazias, trechos sem foto, convites para agendar, fotos esticadas, textos e
 * acessibilidade), que viram avisos e tetos de nota, e a página inteira legível para a revisão: o computador em até 4
 * partes e o celular em até 2 folhas de colunas (fora do painel). limitesOdonto: os limites ajustados ao padrão de
 * qualidade (sem eles, os de sempre). Devolve também odonto: { medidas, problemas, avisos, erro }. Os sites do motor
 * novo de outros nichos pedem as mesmas medições com odonto: '<nicho>' (o nome vai junto: odonto.nicho).
 * assinatura ({ nome }: o nome da empresa): a assinatura visual do site em 360 e 1440 px (src/site/qa-assinatura.js),
 * para a comparação com os sites anteriores, medida com a página já rolada até o fim. Devolve também assinatura (ou
 * null, quando a medição falhou).
 * Motor novo, com estilo exclusivo da IA: a página é medida com e sem ele em 360, 768 e 1440 px (src/site/qa-estilo.js).
 * Devolve também estiloIA: { medido: [larguras], quebrou: [motivos com a tela] }; o que ele quebra reprova a página.
 */
async function rodar(url, { pasta, tempoMax = 150000, odonto = false, limitesOdonto = null, assinatura = null } = {}) {
  if (process.env.NODE_ENV === 'test' && process.env.QA_FALSO === '1') return falsa(url, { odonto });
  const executavel = caminhoChromium();
  if (!executavel) return { disponivel: false, ok: true, erros: [], avisos: ['Sem conferência visual: o Chromium não está instalado no servidor.'], tetos: {}, medidas: {}, interacoes: {}, capturas: [] };
  const puppeteer = require('puppeteer-core');
  const inicio = Date.now();
  const origem = new URL(url).origin;
  const erros = new Set();
  const avisos = new Set();
  const tetos = { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 };
  const motivosTeto = {}; // por que cada teto baixou (vai para o motivo da nota)
  const limitar = (criterio, nota, motivo, lista = avisos) => {
    tetos[criterio] = Math.min(tetos[criterio] ?? 10, nota); // critério sem teto ainda vale 10
    lista.add(motivo);
    const m = motivosTeto[criterio] || (motivosTeto[criterio] = []);
    if (!m.includes(motivo) && m.length < 4) m.push(motivo);
  };
  const medidas = {};
  const interacoes = {};
  const capturas = [];
  if (pasta) fs.mkdirSync(pasta, { recursive: true });
  const QO = odonto ? require('./qa-odontologia') : null;
  const medOd = {};
  const errosOd = [];
  const QA_A = assinatura ? require('./qa-assinatura') : null;
  const medA = {};
  const QE = require('./qa-estilo');
  const estiloIA = { medido: [], quebrou: [] };

  const browser = await puppeteer.launch({
    executablePath: executavel, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  const tempo = setTimeout(() => { browser.close().catch(() => {}); }, tempoMax);
  try {
    // Página nova, presa ao próprio sistema, com o registro de erros
    async function abrir(tela, { escala = 1, reduzido = false, caminho = '' } = {}) {
      const page = await browser.newPage();
      const log = [];
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: escala, isMobile: tela.movel, hasTouch: tela.movel });
      if (reduzido) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const u = req.url();
        if (u.startsWith('data:') || u.startsWith('about:')) return req.continue();
        if (u.startsWith(origem)) return req.continue({ headers: { ...req.headers(), [CABECALHO]: TOKEN } });
        return req.abort('blockedbyclient');
      });
      page.on('pageerror', (e) => log.push(`Erro de script: ${String(e && e.message || e).slice(0, 160)}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/blocked|ERR_BLOCKED|Failed to load resource/i.test(m.text())) log.push(`Erro no console: ${m.text().slice(0, 160)}`); });
      page.on('requestfailed', (req) => { if (req.url().startsWith(origem)) log.push(`Arquivo não carregou: ${req.url().replace(origem, '')}`); });
      page.on('response', (res) => { if (res.url().startsWith(origem) && res.status() >= 400) log.push(`Arquivo com erro ${res.status()}: ${res.url().replace(origem, '')}`); });
      await page.evaluateOnNewDocument(() => {
        window.__cls = 0; window.__lcp = 0;
        try {
          new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
          new PerformanceObserver((l) => { const e = l.getEntries(); if (e.length) window.__lcp = e[e.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch (e) { /* navegador sem suporte */ }
      });
      const res = await page.goto(url + caminho, { waitUntil: 'networkidle0', timeout: 30000 });
      if (!res || res.status() !== 200) throw new Error(`A página${caminho ? ` ${caminho}` : ''} respondeu ${res ? res.status() : 'nada'}.`);
      const marca = await page.evaluate(() => document.body && document.body.hasAttribute('data-previa'));
      if (!marca) throw new Error(`A página${caminho ? ` ${caminho}` : ''} abriu, mas não é o site da prévia.`);
      await espera(caminho ? 500 : 1300); // animações da abertura
      return { page, log };
    }
    async function rolarAteOFim(page) {
      const altura = await page.evaluate(() => document.documentElement.scrollHeight);
      const passo = await page.evaluate(() => Math.round(window.innerHeight * 0.7));
      for (let y = 0; y < altura; y += passo) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await espera(90); }
      await espera(1000);
    }
    async function salvar(page, nome, opts = {}) {
      if (!pasta) return null;
      const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 72, ...opts }));
      fs.writeFileSync(path.join(pasta, nome), buf);
      capturas.push(nome);
      return buf;
    }
    // Página inteira em colunas lado a lado (uma imagem legível para a revisão)
    async function folha(page, nome, { escala, coluna }) {
      if (!pasta) return;
      // Como o visitante vê: sem o preenchimento nem os avisos deixados pelo teste do formulário
      await page.evaluate(() => {
        for (const f of document.querySelectorAll('form')) {
          f.reset();
          for (const c of f.querySelectorAll('[aria-invalid]')) c.setAttribute('aria-invalid', 'false');
          const entrega = f.querySelector('select[name="entrega"]');
          if (entrega) entrega.dispatchEvent(new Event('change', { bubbles: true }));
        }
        for (const e of document.querySelectorAll('form [id^="e-"]')) e.hidden = true;
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      }).catch(() => {});
      await espera(400); // a borda do campo volta ao normal com uma transição
      const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 70, fullPage: true, captureBeyondViewport: true }));
      const { largura, altura } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, altura: document.documentElement.scrollHeight }));
      const w = Math.round(largura * escala);
      const h = Math.round(altura * escala);
      const n = Math.max(1, Math.ceil(h / coluna));
      const alt = Math.min(coluna, h);
      const p2 = await browser.newPage();
      await p2.setViewport({ width: n * w + (n - 1) * 14, height: alt, deviceScaleFactor: 1 });
      const src = `data:image/jpeg;base64,${buf.toString('base64')}`;
      const colunas = Array.from({ length: n }, (_, i) => `<div style="position:relative;width:${w}px;height:${alt}px;overflow:hidden;flex:none"><img src="${src}" style="position:absolute;left:0;top:${-i * coluna}px;width:${w}px;height:${h}px"></div>`).join('');
      await p2.setContent(`<body style="margin:0;background:#555;display:flex;gap:14px;align-items:flex-start">${colunas}</body>`, { waitUntil: 'load' });
      fs.writeFileSync(path.join(pasta, nome), Buffer.from(await p2.screenshot({ type: 'jpeg', quality: 70 })));
      capturas.push(nome);
      await p2.close();
    }
    // Odontologia: as medições de src/site/qa-odontologia.js (uma falha fica registrada e a conferência segue)
    async function medirOdonto(page, tela) {
      if (QO) {
        try { medOd[tela.largura] = await QO.medir(page, tela, { foco: !tela.movel }); } catch (e) { errosOd.push(`medições em ${tela.largura} px: ${String(e && e.message || e).slice(0, 100)}`); }
      }
      await medirAssinatura(page, tela);
    }
    // A assinatura visual (a comparação com os sites anteriores): mede a partir do topo e devolve a página onde estava
    async function medirAssinatura(page, tela) {
      if (!QA_A) return;
      try {
        const y = await page.evaluate(() => window.scrollY);
        medA[tela.largura] = await QA_A.medir(page, tela.largura, { nome: assinatura.nome || '' });
        await page.evaluate((v) => window.scrollTo(0, v), y);
      } catch (e) { /* sem assinatura nesta largura: o site só não é comparado por ela */ }
    }
    // Motor novo: o estilo exclusivo da IA medido com e sem ele (src/site/qa-estilo.js). O que ele quebra (sobreposição,
    // contraste, rolagem lateral, selos e avisos) reprova a página; a montagem tira o estilo e confere de novo
    async function conferirEstilo(page, tela) {
      const onde = tela.largura === 360 ? 'no celular' : tela.largura === 768 ? 'no tablet' : 'no computador';
      try {
        const r = await QE.conferir(page);
        if (!r) return;
        estiloIA.medido.push(tela.largura);
        for (const m of r.quebrou) estiloIA.quebrou.push(`${m} ${onde}`);
        if (r.quebrou.length) limitar('funcionalidades', 5, `O estilo exclusivo quebrou a página ${onde}: ${r.quebrou.slice(0, 2).join('; ')}.`, erros);
      } catch (e) {
        avisos.add(`O estilo exclusivo não foi medido ${onde}: ${String(e && e.message || e).slice(0, 100)}`);
      }
    }
    // Odontologia: a página inteira legível para a revisão (fora da lista do painel), por recortes: uma captura só de
    // página muito longa sai deformada. Cada imagem com até 1,15 megapixel e 1.568 px no lado maior (o que a IA lê
    // sem reduzir).
    async function recorte(page, y, largura, altura, escala) {
      return Buffer.from(await page.screenshot({ type: 'jpeg', quality: 74, clip: { x: 0, y, width: largura, height: altura, scale: escala }, captureBeyondViewport: true }));
    }
    // Computador: até 4 partes, de cima para baixo
    async function paginaEmPartes(page) {
      const { largura, altura } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, altura: document.documentElement.scrollHeight }));
      const n = Math.min(4, Math.max(1, Math.ceil(altura / 2200)));
      const parte = Math.ceil(altura / n);
      let escala = Math.min(1, 1568 / parte, Math.sqrt(1150000 / (largura * parte)));
      // o recorte arredonda para cima: reduz um pouco até caber de fato
      while (escala > 0.2 && Math.ceil(largura * escala) * Math.ceil(parte * escala) > 1150000) escala *= 0.99;
      for (let i = 0; i < n; i++) {
        const y = i * parte;
        fs.writeFileSync(path.join(pasta, `computador-parte-${i + 1}.jpg`), await recorte(page, y, largura, Math.min(parte, altura - y), escala));
      }
    }
    // Celular: até 2 folhas, cada uma com a página em colunas lado a lado
    async function paginaEmFolhas(page) {
      const { largura, altura } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, altura: document.documentElement.scrollHeight }));
      const nFolhas = altura > 6000 ? 2 : 1;
      const porFolha = Math.ceil(altura / nFolhas);
      const cols = Math.max(1, Math.round(Math.sqrt(porFolha / largura)));
      const coluna = Math.ceil(porFolha / cols);
      const vao = 12;
      let escala = Math.min(1, 1568 / coluna, (1568 - (cols - 1) * vao) / (cols * largura));
      while (escala > 0.2 && (cols * largura * escala + (cols - 1) * vao) * coluna * escala > 1150000) escala *= 0.97;
      const w = Math.round(largura * escala);
      for (let f = 0; f < nFolhas; f++) {
        const partes = [];
        for (let c = 0; c < cols; c++) {
          const y = f * porFolha + c * coluna;
          const alt = Math.min(coluna, altura - y, (f + 1) * porFolha - y);
          if (alt <= 0) break;
          partes.push({ src: `data:image/jpeg;base64,${(await recorte(page, y, largura, alt, escala)).toString('base64')}`, h: Math.round(alt * escala) });
        }
        if (!partes.length) break;
        const p2 = await browser.newPage();
        await p2.setViewport({ width: partes.length * w + (partes.length - 1) * vao, height: Math.max(...partes.map(p => p.h)), deviceScaleFactor: 1 });
        await p2.setContent(`<body style="margin:0;background:#555;display:flex;gap:${vao}px;align-items:flex-start">${partes.map(p => `<img src="${p.src}" style="display:block;flex:none;width:${w}px;height:${p.h}px">`).join('')}</body>`, { waitUntil: 'load' });
        fs.writeFileSync(path.join(pasta, `celular-folha-${f + 1}.jpg`), Buffer.from(await p2.screenshot({ type: 'jpeg', quality: 74 })));
        await p2.close();
      }
    }
    async function capturasOdonto(page, fn) {
      if (!QO || !pasta) return;
      try { await fn(page); } catch (e) { errosOd.push(`capturas completas: ${String(e && e.message || e).slice(0, 100)}`); }
    }
    // Contraste do título sobre a foto da abertura (o texto some e mede-se o fundo atrás dele)
    async function contrasteDaAbertura(page) {
      const caixa = await page.evaluate(() => {
        const t = document.querySelector('.hero-imersiva .hero-tit');
        if (!t) return null;
        const r = t.getBoundingClientRect();
        document.querySelector('.hero-imersiva .hero-txt').style.visibility = 'hidden';
        return { x: Math.max(0, r.left), y: Math.max(0, r.top + window.scrollY), width: Math.min(r.width, document.documentElement.clientWidth), height: r.height };
      });
      if (!caixa || caixa.width < 10 || caixa.height < 10) return null;
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(250);
      const buf = Buffer.from(await page.screenshot({ type: 'png', clip: caixa, captureBeyondViewport: true }));
      await page.evaluate(() => { document.querySelector('.hero-imersiva .hero-txt').style.visibility = ''; });
      const p2 = await browser.newPage();
      await p2.setContent('<body></body>');
      const lum = await p2.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const ls = [];
        for (let i = 0; i < d.length; i += 16) ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
        ls.sort((a, b) => a - b);
        return ls[Math.floor(ls.length * 0.85)] || 0;
      }, `data:image/png;base64,${buf.toString('base64')}`);
      await p2.close();
      return 1.05 / (lum + 0.05);
    }
    // Medidas de layout depois de rolar a página.
    // extra (páginas do agendamento): também ignora o que está num bloco fechado (<details>), numa área com rolagem
    // lateral própria (tabela) e os rótulos escondidos dos botões só com ícone (leitores de tela).
    async function medirLayout(page, extra = false) {
      return page.evaluate((extra) => {
        const vw = document.documentElement.clientWidth;
        const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
        const fechado = (el) => { const d = el.closest('details'); return Boolean(d && !d.open && !el.closest('summary')); };
        const comRolagem = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
        // Odontologia (estrutura própria): o que está dentro do carrossel e da lista de abas, que rolam de lado de propósito
        const rolaDeLado = (el) => Boolean(el.parentElement && el.parentElement.closest('.od-car-lista, .od-abas-lista'));
        // Motor novo (html.v3): a foto maior que a moldura (o enquadramento fechado amplia a foto) fica cortada por ela;
        // com a moldura dentro da tela, nada sai da tela
        const fotoRecortada = (el) => {
          if (!document.documentElement.classList.contains('v3') || !/^(IMG|VIDEO|PICTURE)$/.test(el.tagName)) return false;
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (!/(hidden|clip)/.test(getComputedStyle(p).overflowX)) continue;
            const r = p.getBoundingClientRect();
            return r.left >= -1 && r.right <= vw + 1;
          }
          return false;
        };
        const ignorar = (el) => el.closest('.galeria-carrossel, .filtro, dialog, .hero-deco, .sr, .nav, .pular, .hero-midia, .faixa-midia') || (extra && (fechado(el) || comRolagem(el))) || rolaDeLado(el) || fotoRecortada(el);
        const visivel = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && !el.closest('[hidden], .escondido, dialog:not([open])'); };
        const fora = new Set();
        const cortados = new Set();
        for (const el of document.querySelectorAll('main *, header *, footer *, .gbl')) {
          if (ignorar(el) || !visivel(el)) continue;
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (r.right > vw + 1 || r.left < -1) fora.add(nome(el));
          if (/^(H1|H2|H3|H4|P|A|BUTTON|SPAN|LI|SUMMARY|LABEL|STRONG)$/.test(el.tagName) && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && !el.classList.contains('logo-nome') &&
            !(extra && (el.clientWidth <= 1 || el.clientHeight <= 1))) cortados.add(nome(el));
        }
        // Peças da primeira dobra que não podem se sobrepor
        const chave = ['.gbl', '.topo .logo', '.menu-btn', '.hero-rotulo', '.hero-tit', '.hero-sub', '.hero .acoes'].map(s => document.querySelector(s)).filter(el => el && visivel(el));
        const sobrepostos = [];
        for (let i = 0; i < chave.length; i++) {
          for (let j = i + 1; j < chave.length; j++) {
            const a = chave[i].getBoundingClientRect(); const b = chave[j].getBoundingClientRect();
            if (chave[i].contains(chave[j]) || chave[j].contains(chave[i])) continue;
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (x > 4 && y > 4) sobrepostos.push(`${nome(chave[i])} e ${nome(chave[j])}`);
          }
        }
        const pequenos = new Set();
        for (const el of document.querySelectorAll('a, button, summary, select, input, textarea')) {
          if (!visivel(el) || el.closest('.sr, .pular') || el.type === 'hidden') continue;
          if (el.tagName === 'A' && !el.classList.contains('btn') && el.closest('p, li') && !el.closest('nav')) continue; // link dentro do texto
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (r.height < 24 || r.width < 24 || (el.classList.contains('btn') && r.height < 40)) pequenos.add(`${nome(el)} (${Math.round(r.width)}x${Math.round(r.height)})`);
        }
        const invisiveis = [...document.querySelectorAll('.rv')].filter(el => visivel(el) && getComputedStyle(el).opacity !== '1').length;
        const quebradas = [...document.images].filter(i => i.src && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));
        const recursos = performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'));
        return {
          rolagemLateral: document.documentElement.scrollWidth > vw + 1, fora: [...fora].slice(0, 8), cortados: [...cortados].slice(0, 8),
          sobrepostos, pequenos: [...pequenos].slice(0, 8), invisiveis, quebradas,
          altura: document.documentElement.scrollHeight, pesoKb: Math.round(recursos.reduce((s, r) => s + (r.transferSize || 0), 0) / 1024),
          cls: Math.round((window.__cls || 0) * 1000) / 1000, lcpMs: Math.round(window.__lcp || 0)
        };
      }, extra);
    }
    function registrar(tela, m, log) {
      medidas[tela.largura] = m;
      const onde = tela.largura === 360 ? 'no celular' : tela.largura === 768 ? 'no tablet' : 'no computador';
      for (const e of log) limitar('funcionalidades', 4, e, erros);
      if (m.quebradas.length) limitar('desempenho', 6, `Imagem quebrada: ${m.quebradas[0]}`, erros);
      const criterio = tela.largura === 360 ? 'mobile' : 'fluidez';
      if (m.rolagemLateral) limitar(criterio, 5, `Rolagem lateral ${onde}.`);
      if (m.fora.length) limitar(criterio, 7, `Elementos saindo da tela ${onde}: ${m.fora.slice(0, 3).join(', ')}.`);
      if (m.cortados.length) limitar(criterio, 7, `Texto cortado ${onde}: ${m.cortados.slice(0, 3).join(', ')}.`);
      if (m.sobrepostos.length) limitar(criterio, 6, `Elementos sobrepostos na abertura ${onde}: ${m.sobrepostos.slice(0, 2).join('; ')}.`);
      if (tela.largura === 360 && m.pequenos.length) limitar('mobile', 8, `Alvos de toque pequenos no celular: ${m.pequenos.slice(0, 3).join(', ')}.`);
      if (m.invisiveis) limitar('animacoes', 5, `${m.invisiveis} bloco(s) continuam invisíveis depois de rolar ${onde}.`);
      if (m.cls > 0.25) limitar('desempenho', 5, `A página pula ao carregar ${onde} (CLS ${m.cls}).`);
      else if (m.cls > 0.1) limitar('desempenho', 7, `A página pula um pouco ao carregar ${onde} (CLS ${m.cls}).`);
    }
    // Páginas do agendamento (barbearia): os mesmos problemas da página principal, com o nome da página no motivo
    async function medirExtra(page, log, onde) {
      const m = await medirLayout(page, true);
      for (const e of log) limitar('funcionalidades', 4, `${e} (${onde})`, erros);
      if (m.quebradas.length) limitar('desempenho', 6, `Imagem quebrada ${onde}: ${m.quebradas[0]}`, erros);
      if (m.rolagemLateral) limitar('mobile', 5, `Rolagem lateral ${onde}.`);
      if (m.fora.length) limitar('mobile', 7, `Elementos saindo da tela ${onde}: ${m.fora.slice(0, 3).join(', ')}.`);
      if (m.cortados.length) limitar('mobile', 7, `Texto cortado ${onde}: ${m.cortados.slice(0, 3).join(', ')}.`);
      if (m.pequenos.length) limitar('mobile', 8, `Alvos de toque pequenos ${onde}: ${m.pequenos.slice(0, 3).join(', ')}.`);
      return m;
    }
    async function tentar(nome, fn) {
      try { const r = await fn(); interacoes[nome] = r === undefined ? 'ok' : r; } catch (e) {
        interacoes[nome] = `falhou: ${String(e && e.message || e).slice(0, 120)}`;
        limitar('funcionalidades', 5, `Não funcionou: ${nome} (${String(e && e.message || e).slice(0, 80)}).`, erros);
      }
    }
    const confirmar = (cond, msg) => { if (!cond) throw new Error(msg); };

    // ── Celular: primeira dobra, cliques, rolagem e página inteira ──
    {
      const tela = TELAS[0];
      const { page, log } = await abrir(tela, { escala: 2 });
      await salvar(page, 'celular-topo.jpg');
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const contraste = await contrasteDaAbertura(page);
      if (contraste !== null && contraste < 3) limitar('mobile', 6, `Título da abertura com pouco contraste sobre a foto no celular (${contraste.toFixed(1)}:1).`);
      const tem = async (sel) => Boolean(await page.$(sel));
      // Motor de direção criativa (html.v3): as marcas que esta conferência e o script das páginas procuram. Sem elas, os
      // testes de clique abaixo passariam em silêncio ("não se aplica"); a página com alguma faltando é reprovada.
      await tentar('marcas do motor novo', async () => {
        const faltam = await page.evaluate(marcasQueFaltam);
        if (faltam === null) return 'não se aplica';
        confirmar(!faltam.length, `faltam as marcas ${faltam.slice(0, 4).join(', ')}`);
      });
      await tentar('menu', async () => {
        if (!(await page.$('#menu-btn')) || !(await page.evaluate(() => getComputedStyle(document.getElementById('menu-btn')).display !== 'none'))) return 'não se aplica';
        await page.click('#menu-btn');
        await espera(350);
        confirmar(await page.evaluate(() => document.getElementById('nav').classList.contains('aberto') && document.getElementById('nav').getBoundingClientRect().height > 40), 'o menu não abriu');
        await page.evaluate(() => { const a = document.querySelector('#nav a[href^="#"]'); if (a) a.click(); });
        await espera(350);
        confirmar(await page.evaluate(() => !document.getElementById('nav').classList.contains('aberto')), 'o menu não fechou depois do clique');
        await page.evaluate(() => window.scrollTo(0, 0));
      });
      await rolarAteOFim(page);
      const comAgenda = await page.evaluate(() => document.documentElement.classList.contains('com-agenda'));
      await tentar('botão flutuante', async () => {
        if (!(await tem('.flutuante')) || await page.evaluate(() => getComputedStyle(document.querySelector('.flutuante')).display === 'none')) return 'não se aplica';
        await page.evaluate(() => { const h = document.querySelector('.hero'); window.scrollTo(0, (h ? h.offsetTop + h.offsetHeight : 600) + 300); });
        await espera(500);
        confirmar(await page.evaluate(() => document.querySelector('.flutuante').classList.contains('visivel')), 'o botão do WhatsApp não apareceu depois da abertura');
      });
      // Com agendamento online, o botão da barra leva para ele; sem (a pizzaria), para o formulário da própria página
      await tentar(comAgenda ? 'barra de agendar' : 'barra do celular', async () => {
        if (!(await tem('.barra-agendar'))) return 'não se aplica';
        await page.evaluate(() => { const h = document.querySelector('.hero'); window.scrollTo(0, (h ? h.offsetTop + h.offsetHeight : 600) + 300); });
        await espera(600);
        const r = await page.evaluate(() => {
          const b = document.querySelector('.barra-agendar');
          const a = b.querySelector('a.btn');
          const caixa = b.getBoundingClientRect();
          const href = a ? a.getAttribute('href') || '' : '';
          let alvo = false;
          try { alvo = /^#./.test(href) && Boolean(document.getElementById(decodeURIComponent(href.slice(1)))); } catch (e) { /* endereço inválido */ }
          return { visivel: b.classList.contains('visivel') && getComputedStyle(b).visibility !== 'hidden' && caixa.bottom <= window.innerHeight + 1, href, alvo };
        });
        confirmar(r.visivel, comAgenda ? 'a barra "Agendar horário" não apareceu depois da abertura' : 'a barra do celular não apareceu depois da abertura');
        if (comAgenda) confirmar(/\/agendar$/.test(r.href), 'o botão da barra não leva para o agendamento');
        else confirmar(r.alvo, 'o botão da barra não leva para o formulário da página');
      });
      registrar(tela, await medirLayout(page), log);
      await medirOdonto(page, tela);
      await conferirEstilo(page, tela);
      await tentar('filtro do catálogo', async () => {
        if (!(await tem('.filtro-btn[data-cat]:not([data-cat="*"])'))) return 'não se aplica';
        const r = await page.evaluate(async () => {
          const b = document.querySelector('.filtro-btn[data-cat]:not([data-cat="*"])');
          b.scrollIntoView({ block: 'center' });
          b.click();
          await new Promise(res => setTimeout(res, 300));
          const sec = b.closest('section');
          const itens = [...sec.querySelectorAll('[data-cat]:not(.filtro-btn)')];
          const escondidos = itens.filter(i => i.classList.contains('escondido')).length;
          const certos = itens.filter(i => !i.classList.contains('escondido')).every(i => i.getAttribute('data-cat') === b.getAttribute('data-cat'));
          sec.querySelector('.filtro-btn[data-cat="*"]').click();
          await new Promise(res => setTimeout(res, 200));
          return { escondidos, certos, todos: itens.every(i => !i.classList.contains('escondido')) };
        });
        confirmar(r.escondidos > 0 && r.certos, 'o filtro não separou as categorias');
        confirmar(r.todos, 'o botão "Tudo" não mostrou tudo de novo');
      });
      await tentar('fotos ampliadas', async () => {
        if (!(await tem('.foto'))) return 'não se aplica';
        await page.evaluate(() => { const f = document.querySelector('.foto'); f.scrollIntoView({ block: 'center' }); f.click(); });
        await page.waitForFunction(() => { const lb = document.getElementById('lightbox'); const im = document.getElementById('lb-img'); return lb.open && im.complete && im.naturalWidth > 0; }, { timeout: 8000 });
        const antes = await page.evaluate(() => document.getElementById('lb-img').getAttribute('src'));
        await page.keyboard.press('ArrowRight');
        await espera(200);
        confirmar(await page.evaluate((a) => document.getElementById('lb-img').getAttribute('src') !== a, antes), 'a seta não trocou a foto');
        await page.keyboard.press('Escape');
        await espera(200);
        confirmar(await page.evaluate(() => !document.getElementById('lightbox').open), 'a foto ampliada não fechou');
      });
      const demo = await page.evaluate(() => document.body.getAttribute('data-modo') !== 'oficial');
      await tentar('janela de demonstração', async () => {
        if (!demo) return 'não se aplica';
        confirmar(await page.evaluate(() => !document.querySelector('a[href^="https://wa.me/"]:not(.gbl a), a[href^="tel:"]')), 'há link real de WhatsApp ou telefone da empresa na demonstração');
        const achou = await page.evaluate(() => {
          const visivel = (b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden';
          const todos = [...document.querySelectorAll('main [data-demo="whatsapp"]'), ...document.querySelectorAll('[data-demo="whatsapp"]')];
          const b = todos.find(visivel) || todos[0];
          if (!b) return false;
          b.scrollIntoView({ block: 'center' });
          b.click();
          return true;
        });
        if (!achou) return 'não se aplica';
        await espera(400);
        const r = await page.evaluate(() => ({ aberta: document.getElementById('demo').open, msg: document.getElementById('demo-msg').textContent.trim() }));
        confirmar(r.aberta && r.msg.length > 5, 'o botão do WhatsApp não abriu a demonstração');
        await page.click('#demo-ok');
        await espera(300);
        confirmar(await page.evaluate(() => !document.getElementById('demo').open), 'a demonstração não fechou');
      });
      await tentar('perguntas', async () => {
        if (!(await tem('.faq details:nth-of-type(2) summary'))) return 'não se aplica';
        await page.evaluate(() => { const s = document.querySelector('.faq details:nth-of-type(2) summary'); s.scrollIntoView({ block: 'center' }); s.click(); });
        await espera(250);
        confirmar(await page.evaluate(() => document.querySelector('.faq details:nth-of-type(2)').open), 'a pergunta não abriu');
      });
      await tentar('formulário', async () => {
        if (!(await tem('#form-acao'))) return 'não se aplica';
        await page.evaluate(() => { const b = document.querySelector('#form-acao [type="submit"]'); b.scrollIntoView({ block: 'center' }); b.click(); });
        await espera(250);
        confirmar(await page.evaluate(() => document.querySelectorAll('#form-acao [aria-invalid="true"]').length > 0 && [...document.querySelectorAll('#form-acao .erro')].some(e => !e.hidden)), 'o formulário vazio não mostrou os erros');
        const nome = 'Teste da Conferência';
        await page.evaluate((n) => {
          for (const c of document.querySelectorAll('#form-acao [data-obrigatorio]')) {
            if (c.closest('[hidden]')) continue;
            if (c.tagName === 'SELECT') c.value = c.options[c.options.length > 1 ? 1 : 0].value;
            else if (c.type === 'date') c.value = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
            else c.value = c.name === 'nome' ? n : 'Teste';
            c.dispatchEvent(new Event('change', { bubbles: true }));
          }
          document.querySelector('#form-acao [type="submit"]').click();
        }, nome);
        await espera(400);
        if (demo) {
          const r = await page.evaluate(() => ({ aberta: document.getElementById('demo').open, msg: document.getElementById('demo-msg').textContent }));
          confirmar(r.aberta && r.msg.includes(nome), 'o formulário preenchido não mostrou a mensagem na demonstração');
          await page.click('#demo-ok');
        }
      });
      await tentar('mapa', async () => {
        if (!(await tem('#mapa-carregar'))) return 'não se aplica';
        await page.evaluate(() => { const b = document.getElementById('mapa-carregar'); b.scrollIntoView({ block: 'center' }); b.click(); });
        await espera(250);
        confirmar(await page.evaluate(() => Boolean(document.querySelector('#mapa iframe'))), 'o botão não carregou o mapa');
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(600);
      await folha(page, 'celular-pagina.jpg', { escala: 1, coluna: 2000 });
      await capturasOdonto(page, paginaEmFolhas);
      await page.close();

      // ── Agendamento online (até a confirmação) e painel, no celular ──
      // Tudo fica no navegador da conferência (dados de demonstração): nada é enviado.
      if (comAgenda) {
        await tentar('agendamento online', async () => {
          const { page: pg, log: lg } = await abrir(tela, { caminho: '/agendar' });
          try {
            await percorrerAgendamento(pg, { naPrimeiraTela: () => salvar(pg, 'celular-agendar.jpg') });
            await rolarAteOFim(pg);
            await medirExtra(pg, lg, 'no agendamento (celular)');
          } finally { await pg.close(); }
        });
        await tentar('painel do dono', async () => {
          const { page: pg, log: lg } = await abrir(tela, { caminho: '/painel' });
          try {
            await pg.waitForFunction(() => document.body.getAttribute('data-aba') === 'inicio' && document.querySelectorAll('.pn-kpi').length > 0, { timeout: 8000 }).catch(() => { throw new Error('o início do painel não mostrou os números'); });
            await salvar(pg, 'celular-painel.jpg');
            await rolarAteOFim(pg);
            await medirExtra(pg, lg, 'no painel (celular)');
            await pg.evaluate(() => { window.scrollTo(0, 0); location.hash = 'agenda'; });
            // visão do dia: uma coluna por profissional (mesmo com a barbearia fechada hoje)
            await pg.waitForFunction(() => document.body.getAttribute('data-aba') === 'agenda' && document.querySelectorAll('.pn-dia .pn-prof-col').length > 0, { timeout: 8000 }).catch(() => { throw new Error('a agenda do painel não abriu'); });
            await espera(300);
            await medirExtra(pg, [], 'na agenda do painel (celular)');
          } finally { await pg.close(); }
        });
      }
    }

    // ── Tablet ──
    {
      const tela = TELAS[1];
      const { page, log } = await abrir(tela);
      await salvar(page, 'tablet-topo.jpg');
      await rolarAteOFim(page);
      registrar(tela, await medirLayout(page), log);
      await conferirEstilo(page, tela);
      await page.close();
    }

    // ── Computador ──
    {
      const tela = TELAS[2];
      const { page, log } = await abrir(tela);
      await salvar(page, 'computador-topo.jpg');
      const contraste = await contrasteDaAbertura(page);
      if (contraste !== null && contraste < 3) limitar('fluidez', 6, `Título da abertura com pouco contraste sobre a foto no computador (${contraste.toFixed(1)}:1).`);
      await rolarAteOFim(page);
      const m = await medirLayout(page);
      registrar(tela, m, log);
      const inicial = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => r.startTime < 1500).concat(performance.getEntriesByType('navigation')).reduce((s, r) => s + (r.transferSize || 0), 0));
      m.pesoInicialKb = Math.round(inicial / 1024);
      if (m.pesoInicialKb > 2500) limitar('desempenho', 7, `Página pesada na abertura (${m.pesoInicialKb} KB).`);
      else if (m.pesoInicialKb > 1500) limitar('desempenho', 8, `Página um pouco pesada na abertura (${m.pesoInicialKb} KB).`);
      await medirOdonto(page, tela);
      await conferirEstilo(page, tela);
      await tentar('carrossel', async () => {
        if (!(await page.$('#carrossel'))) return 'não se aplica';
        const r = await page.evaluate(async () => {
          const c = document.getElementById('carrossel');
          c.scrollIntoView({ block: 'center' });
          const antes = c.scrollLeft;
          document.querySelector('[data-carrossel="1"]').click();
          await new Promise(res => setTimeout(res, 900));
          return c.scrollWidth > c.clientWidth + 4 ? c.scrollLeft > antes : true;
        });
        confirmar(r, 'a seta do carrossel não passou as fotos');
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(600);
      await folha(page, 'computador-pagina.jpg', { escala: 0.5, coluna: 1900 });
      await capturasOdonto(page, paginaEmPartes);
      await page.close();
    }

    // ── Movimento reduzido: tudo aparece sem rolar e sem animação ──
    await tentar('movimento reduzido', async () => {
      const { page, log } = await abrir(TELAS[0], { reduzido: true });
      const r = await page.evaluate(() => [...document.querySelectorAll('.rv')].filter(el => getComputedStyle(el).opacity !== '1').length);
      for (const e of log) erros.add(e);
      await page.close();
      if (r) {
        limitar('animacoes', 6, `${r} bloco(s) ficaram escondidos com o movimento reduzido ligado.`, erros);
        throw new Error(`${r} bloco(s) escondidos com movimento reduzido`);
      }
    });
  } catch (e) {
    erros.add(`A conferência não terminou: ${String(e && e.message || e).slice(0, 160)}`);
  } finally {
    clearTimeout(tempo);
    await browser.close().catch(() => {});
  }
  // Odontologia: os problemas medidos viram tetos de nota e avisos (com a seção onde acontecem)
  let od = null;
  if (QO) {
    const a = QO.avaliar(medOd, limitesOdonto || QO.LIMITES);
    // Os tetos de antes destas medições: sem eles, QO.semTetos não refaz os tetos sem os problemas sem correção possível
    const gerais = { tetos: { ...tetos }, motivosTeto: JSON.parse(JSON.stringify(motivosTeto)) };
    for (const t of a.tetos) limitar(t.criterio, t.nota, t.motivo);
    for (const x of a.avisos) avisos.add(x);
    od = { medidas: medOd, problemas: a.problemas, avisos: a.avisos, tetos: a.tetos, gerais, erro: errosOd.join(' | '), ...(typeof odonto === 'string' ? { nicho: odonto } : {}) };
  }
  const ass = QA_A ? (Object.keys(medA).length ? QA_A.juntar(medA) : null) : undefined;
  return { disponivel: true, ok: erros.size === 0, erros: [...erros], avisos: [...avisos], tetos, motivosTeto, medidas, interacoes, capturas, ...(od ? { odonto: od } : {}), ...(ass !== undefined ? { assinatura: ass } : {}), ...(estiloIA.medido.length ? { estiloIA } : {}), duracaoMs: Date.now() - inicio };
}

/**
 * As assinaturas de sites já prontos (src/site/qa-assinatura.js: os sites anteriores ainda sem assinatura), na mesma
 * fila da conferência (um navegador por vez). lista: [{ url, nome }]. Devolve [{ url, assinatura | erro }].
 */
function assinaturas(lista, opts = {}) {
  const falsa = process.env.NODE_ENV === 'test' && process.env.QA_FALSO === '1';
  const r = fila.then(() => (falsa || !caminhoChromium() ? lista.map(x => ({ url: x.url, erro: 'sem navegador' })) : require('./qa-assinatura').assinaturas(lista, opts)));
  fila = r.catch(() => {});
  return r;
}

module.exports = { conferir, assinaturas, disponivel, ehConferencia, cabecalhos, caminhoChromium, percorrerAgendamento, marcasQueFaltam, CABECALHO };
