/**
 * Teste no navegador do consultório (odontologia, demonstração): site, agendamento e painel. npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Não depende da data de hoje: os dias usados saem dos próprios dados da demonstração, que a página guarda no aparelho.
 * Dois consultórios: uma clínica (2 profissionais de exemplo, 6 etapas), no celular (360 px), e uma dentista (o nome
 * da empresa é o dela: 5 etapas, sem a do profissional), no computador. Em cada um, confere:
 * - site: "Saiba mais" abre a janela do tratamento; "Agendar" do tratamento abre o agendamento com ele já escolhido;
 *   o mapa só carrega no clique;
 * - agendamento: o atendimento confirmado na hora ("Seu agendamento foi confirmado!", com o arquivo da agenda) e o que
 *   o consultório confirma ("Solicitação recebida. Aguardando confirmação do consultório.", sem o arquivo); calendário
 *   e horários iguais aos do motor; o horário agendado some; "Meus agendamentos" com as duas situações; no computador,
 *   o quadro do consultório (a foto do topo do site, com o selo) embaixo do resumo, só na primeira etapa, com o
 *   "Continuar" sempre na tela; no celular, o quadro não aparece;
 * - painel: as solicitações do início, confirmar e recusar (o aviso ao paciente é só simulado, sem WhatsApp), novo
 *   agendamento pelo consultório (já confirmado), o tipo de confirmação de um atendimento (o paciente vê o selo novo)
 *   e a resposta do consultório em "Meus agendamentos";
 * - fotos e movimento: a foto do topo com o selo "Imagem ilustrativa", o botão principal sem rolar (360×780), horários
 *   do cartão, categorias, nada escondido depois de rolar, a foto final com parallax (computador) e o retorno ao tocar
 *   em "Agendar";
 * - em tudo: sem rolagem lateral, sem erro no console, sem bloqueio da política de segurança e nenhuma requisição com os
 *   dados digitados (na demonstração, nada sai do aparelho); com "reduzir movimento", nada se mexe.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const qa = require('../src/site/qa');
const M = require('../src/agenda/motor');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');

const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  process.exit(0);
}
const puppeteer = require('puppeteer-core');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const DIGITADOS = /Paciente(%20|\+| )(Teste|Dois|Tres)|98765|987654321|91234|912345678|Agenda(%20|\+| )cheia/i;
const CASOS = [
  { rotulo: 'clínica', nome: fx.CLINICA.name, slug: 'clinica-navegador-abc123', tela: { nome: 'celular', largura: 360, altura: 780 }, etapas: 6, resposta: 'confirmar' },
  { rotulo: 'dentista', nome: 'Dra. Marina Lopes', slug: 'dra-marina-navegador-abc123', tela: { nome: 'computador', largura: 1280, altura: 900 }, etapas: 5, resposta: 'recusar' }
];

// ─── Servidor de teste, com os dois consultórios ─────────────────────────────
function leadDe(c, i) {
  const base = { ...copia(fx.CLINICA), id: `teste-od-navegador-${i}`, name: c.nome };
  const p = c.nome === fx.CLINICA.name ? copia(fx.PROJETO_CLINICA) : JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, c.nome));
  const projeto = pj.conferir(p, base, { totalFotos: 0 }).projeto;
  return { ...base, previa: { versao: 2, slug: c.slug, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() } };
}
async function subirServidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-navegador-'));
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify(CASOS.map(leadDe)));
  const port = 4500 + Math.floor(Math.random() * 400);
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('o servidor não subiu')), 20000);
    app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
    app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });
  return {
    url: (slug) => `http://127.0.0.1:${port}/p/${slug}`,
    async parar() {
      if (app.exitCode === null) await new Promise(r => { app.once('exit', r); app.kill(); });
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
}

// ─── Ajudantes do navegador ──────────────────────────────────────────────────
/** Registra erros do console, bloqueios da política de segurança e as requisições (com o corpo). */
async function vigiar(page, nome) {
  const v = { erros: [], reqs: [] };
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
    // guarda o último arquivo gerado (o da agenda), para o teste ler o conteúdo
    const criar = URL.createObjectURL;
    URL.createObjectURL = function (b) { window.__ultimoArquivo = b; return criar.call(URL, b); };
  });
  page.on('pageerror', e => v.erros.push(`${nome}: erro na página: ${e.message || e}`));
  page.on('console', m => { if (/^(error|warn|warning)$/.test(m.type())) v.erros.push(`${nome}: ${m.type()}: ${m.text()}`); });
  page.on('request', r => v.reqs.push(`${r.url()} ${r.postData() || ''}`));
  page.on('requestfailed', r => { if (!/^(blob|data|about):/.test(r.url())) v.erros.push(`${nome}: falhou ${r.url()} ${(r.failure() || {}).errorText || ''}`); });
  try { await (await page.createCDPSession()).send('Page.setDownloadBehavior', { behavior: 'deny' }); } catch (e) { /* sem download de verdade */ }
  return v;
}
/**
 * O mapa do Google responde aqui mesmo (uma página vazia): o teste confere que ele só é pedido no clique, sem depender
 * da internet. As outras requisições seguem normalmente.
 */
async function mapaFalso(page) {
  await page.setRequestInterception(true);
  page.on('request', r => {
    if (r.isInterceptResolutionHandled()) return;
    if (/^https:\/\/(www\.|maps\.)?google\.[a-z.]+\//.test(r.url())) r.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Mapa</title>' });
    else r.continue();
  });
}
function ferramentas(page, slug) {
  const t = {};
  t.texto = (sel) => page.$eval(sel, e => e.innerText).catch(() => '');
  t.qtd = (sel) => page.$$eval(sel, l => l.length);
  t.existe = async (sel) => Boolean(await page.$(sel));
  t.visivel = (sel) => page.$eval(sel, e => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return !e.closest('[hidden]') && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  }).catch(() => false);
  /** Clique de verdade (mouse), com o elemento no meio da tela: longe do topo fixo e das barras de baixo. */
  t.clicar = async (sel) => {
    await page.bringToFront();
    await page.waitForSelector(sel, { visible: true, timeout: 8000 });
    await page.$eval(sel, e => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
    await page.click(sel);
  };
  t.digitar = async (sel, v) => {
    await page.$eval(sel, e => { e.focus(); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.type(sel, v);
  };
  t.definir = (sel, v) => page.$eval(sel, (e, x) => {
    e.value = x;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, v);
  t.escolher = async (sel, v) => (await page.select(sel, String(v))).includes(String(v));
  t.marcado = (sel) => page.$eval(sel, e => e.checked);
  t.marcar = async (sel, quer = true) => { if ((await t.marcado(sel)) !== quer) await page.$eval(sel, e => e.click()); };
  t.opcoes = (sel) => page.$$eval(`${sel} option`, l => l.map(o => o.value));
  t.esperar = (fn, arg, ms = 8000) => page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg).then(() => true, () => false);
  t.semRolagem = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  t.banco = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), `gbl-agenda:${slug}`);
  return t;
}
/** "Agora" no consultório (mesmo cálculo da página). */
const agoraDe = (db) => M.agoraNoFuso(db.config.fuso, new Date());

// ─── Um consultório: site, agendamento e painel ──────────────────────────────
async function consultorio(browser, srv, c) {
  const { tela } = c;
  const movel = tela.largura < 600;
  const pre = `${c.rotulo} (${tela.nome})`;
  const url = srv.url(c.slug);
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: tela.largura, height: tela.altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  await mapaFalso(page);
  const t = ferramentas(page, c.slug);
  const rolagem = [];
  const semRolagem = async (onde) => { if (!(await t.semRolagem())) rolagem.push(onde); };
  const etapa = (id) => t.esperar(x => document.body.getAttribute('data-etapa') === x, id);
  const continuar = () => t.clicar(movel ? '#ag-barra .ag-continuar' : '#ag-resumo .ag-continuar');
  const titulo = async () => (await t.texto('.ag-ok-tit')).replace(/\s+/g, ' ').trim();
  const dias = () => page.$$eval('.ag-dia[data-data]', l => l.map(e => ({ d: e.getAttribute('data-data'), off: e.getAttribute('aria-disabled') === 'true' })));
  const horasLivres = () => page.$$eval('#ag-horas .ag-hora[data-acao="hora"]', l => l.map(e => Number(e.getAttribute('data-ini'))));
  const diaEscolhido = () => page.$eval('.ag-dia.is-sel', e => e.getAttribute('data-data')).catch(() => '');
  const irAoMes = async (data) => {
    for (let i = 0; i < 3 && !(await t.existe(`.ag-dia[data-data="${data}"]`)); i++) {
      const primeiro = (await dias())[0].d;
      await t.clicar(`.ag-cal-nav[data-d="${data > primeiro ? 1 : -1}"]`);
    }
    return t.existe(`.ag-dia[data-data="${data}"]`);
  };
  /** O primeiro dia com horário livre depois de uma data (passa de mês se precisar). */
  const livreDepois = async (depois) => {
    for (let i = 0; i < 3; i++) {
      const d = (await dias()).find(x => !x.off && x.d > depois);
      if (d) return d.d;
      if (!(await t.existe('.ag-cal-nav[data-d="1"]:not([disabled])'))) break;
      await t.clicar('.ag-cal-nav[data-d="1"]');
    }
    return null;
  };
  /** Escolhe o dia: os horários dele aparecem logo abaixo do calendário. */
  const escolherDia = async (d) => {
    await irAoMes(d);
    await t.clicar(`.ag-dia[data-data="${d}"]`);
    return t.esperar(x => { const e = document.querySelector('.ag-dia.is-sel'); return Boolean(e && e.getAttribute('data-data') === x && document.querySelector('#ag-horas')); }, d);
  };
  const meus = async () => {
    await page.goto('about:blank');
    await page.goto(`${url}/agendar#consultar`, { waitUntil: 'load' });
    await page.waitForSelector('#ag-busca');
  };
  const pilula = (id) => page.$eval(`.ag-meu[data-id="${id}"] .ag-pill`, e => e.textContent.trim()).catch(() => '');
  /** O quadro do consultório ao lado das etapas (computador, primeira etapa): visível, a foto carregada, o selo e o "Continuar" na tela. */
  const quadro = () => page.evaluate(() => {
    const q = document.querySelector('.od-agq');
    const tr = document.querySelector('.od-trilho');
    const img = q && q.querySelector('img');
    const cont = document.querySelector('#ag-resumo .ag-continuar');
    const r = cont && cont.getBoundingClientRect();
    return {
      quadro: Boolean(q && getComputedStyle(q).display !== 'none'), trilho: Boolean(tr && getComputedStyle(tr).display !== 'none'),
      foto: Boolean(img && img.complete && img.naturalWidth > 0), selo: Boolean(q && q.querySelector('.od-aviso-ilus')),
      resumoNoTrilho: Boolean(tr && tr.contains(document.getElementById('ag-resumo'))), continuarNaTela: Boolean(r && r.width && r.bottom <= innerHeight && r.top >= 0)
    };
  });

  // ─── Site ───────────────────────────────────────────────────────────────
  await page.goto(url, { waitUntil: 'load' });
  check(`${pre}: site do consultório, em demonstração`, (await page.evaluate(() => document.documentElement.classList.contains('od'))) && (await page.content()).includes(`data-previa="${c.slug}"`));
  await semRolagem('site');
  const janelas = await page.$$eval('.od-saiba', l => l.map(b => b.getAttribute('data-janela')));
  const jan = janelas[1] || janelas[0];
  await t.clicar(`.od-saiba[data-janela="${jan}"]`);
  const abriu = await t.esperar(id => { const d = document.getElementById(id); return Boolean(d && d.open); }, jan);
  const txtJan = await t.texto(`#${jan}`);
  const agJan = await page.$eval(`#${jan} .od-janela-acao a`, a => a.getAttribute('href')).catch(() => '');
  check(`${pre}: site: "Saiba mais" abre a janela do tratamento (o que é, como começa e o agendar dele)`,
    janelas.length >= 4 && abriu && /O que é/.test(txtJan) && /Como começa/.test(txtJan) && agJan.endsWith(`?servico=s${jan.slice(3)}`), `${janelas.length} ${abriu} ${agJan}`);
  await semRolagem('janela do tratamento');
  await page.keyboard.press('Escape');
  check(`${pre}: site: a janela fecha com Esc`, await t.esperar(id => !document.getElementById(id).open, jan));
  const mapaAntes = v.reqs.filter(r => /google\.[a-z.]+\/maps|maps\.google/.test(r));
  check(`${pre}: site: o mapa não carrega antes do clique`, !(await t.existe('#mapa iframe')) && !mapaAntes.length, mapaAntes.join(' '));
  await t.clicar('#mapa-carregar');
  check(`${pre}: site: "Ver mapa" carrega o mapa`, await t.esperar(() => { const f = document.querySelector('#mapa iframe'); return Boolean(f && /google/.test(f.src)); }));
  const doTratamento = 'a.od-agendar[href$="servico=s1"]';
  const hrefS1 = await page.$eval(doTratamento, a => a.href).catch(() => '');
  check(`${pre}: site: "Agendar" do tratamento leva ao agendamento com ele escolhido`, /\/p\/[^/]+\/agendar\?servico=s1$/.test(hrefS1), hrefS1);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar(doTratamento)]);

  // ─── Agendamento: atendimento com confirmação na hora, vindo do site ───────
  const inicial = c.etapas === 6 ? 'profissional' : 'data';
  const chegou = await etapa(inicial);
  const db0 = await t.banco();
  const S = Object.fromEntries(db0.servicos.map(s => [s.id, s]));
  check(`${pre}: agendamento: abre com "${S.s1.nome}" já escolhido, na etapa ${inicial === 'data' ? 'da data e do horário' : 'do profissional'}`,
    chegou && (await page.$eval('#ag-resumo', e => e.textContent)).includes(S.s1.nome) && S.s1.confirmacao === 'automatica', await page.evaluate(() => document.body.getAttribute('data-etapa')));
  check(`${pre}: agendamento: ${c.etapas} etapas`, (await page.$eval('#ag-progresso', e => e.getAttribute('data-n'))) === String(c.etapas) && (await t.qtd('#ag-progresso > li')) === c.etapas);
  check(`${pre}: agendamento: demonstração avisada e sem preço`, /nenhum horário é reservado no consultório/.test(await page.content()) && !/R\$/.test(await t.texto('body')));
  if (c.etapas === 6) {
    const profs = await page.$$eval('.ag-prof', l => l.map(e => e.getAttribute('data-id')));
    check(`${pre}: profissional: os 2 de exemplo (marcados) e o primeiro disponível`, ['qualquer', 'p1', 'p2'].every(id => profs.includes(id)) && /exemplo/i.test(await t.texto('.ag-prof[data-id="p1"]')), profs.join());
    await semRolagem('profissional');
    await t.clicar('.ag-prof[data-id="p1"]');
    await etapa('data');
  }
  const agora = agoraDe(db0);
  const cal = await dias();
  const errados = cal.filter(x => x.d !== agora.data && x.off !== (M.situacaoDoDia(db0, { data: x.d, servicos: ['s1'], profissional: 'p1', agora }).status !== 'livre'));
  check(`${pre}: calendário igual ao motor de horários`, cal.length >= 28 && !errados.length, errados.slice(0, 3).map(x => `${x.d} ${x.off}`).join('; '));
  const primeiro = await diaEscolhido();
  check(`${pre}: data e horário na mesma tela: o primeiro dia livre já vem com os horários`, Boolean(primeiro) && (await horasLivres()).length > 0, primeiro);
  await semRolagem('data e horário');
  let dia = primeiro;
  if (dia === agora.data) { dia = await livreDepois(agora.data); await escolherDia(dia); } // o dia de hoje muda com o relógio
  const horas = await horasLivres();
  const doMotor = M.horariosLivres(db0, { data: dia, servicos: ['s1'], profissional: 'p1', agora }).map(s => s.ini);
  check(`${pre}: horários livres iguais aos do motor`, horas.length > 0 && horas.join() === doMotor.join(), `${dia}: ${horas.length} × ${doMotor.length}`);
  const ini = horas[0];
  await t.clicar(`#ag-horas .ag-hora[data-ini="${ini}"]`);
  await etapa('dados');
  check(`${pre}: seus dados: só nome e WhatsApp (sem observação)`, (await t.existe('#ag-nome')) && (await t.existe('#ag-whats')) && !(await t.existe('#ag-obs')));
  await t.digitar('#ag-nome', 'Paciente Teste');
  await t.digitar('#ag-whats', '11987654321');
  check(`${pre}: seus dados: máscara do WhatsApp`, (await page.$eval('#ag-whats', e => e.value)) === '(11) 98765-4321');
  await semRolagem('dados');
  await continuar();
  await etapa('revisao');
  const rev = await t.texto('#ag-tela');
  const nomeProf = M.profissional(db0, 'p1').nome;
  check(`${pre}: revisão: atendimento, profissional, horário, paciente e WhatsApp, com "Alterar" e sem valor`,
    [S.s1.nome, nomeProf, 'Paciente Teste', '(11) 98765-4321', M.hhmm(ini), 'Confirmação na hora'].every(x => rev.includes(x)) && (await t.qtd('#ag-tela .ag-alterar')) >= 4 && !/R\$|Valor/.test(rev),
    rev.replace(/\n/g, ' | ').slice(0, 300));
  await semRolagem('revisão');
  await t.clicar('#ag-confirmar');
  await etapa('confirmado');
  check(`${pre}: confirmação na hora: "Seu agendamento foi confirmado!"`, (await titulo()) === 'Seu agendamento foi confirmado!', await titulo());
  const qConf = await quadro();
  check(`${pre}: na confirmação, nem o resumo nem o quadro do consultório ao lado`, !qConf.trilho && !qConf.quadro, JSON.stringify(qConf));
  const codigo = (await t.texto('.ag-codigo-txt')).trim();
  const gravado = (await t.banco()).agendamentos.find(a => M.codigoTexto(a.codigo) === codigo);
  check(`${pre}: gravado no aparelho como confirmado (atendimento, profissional, dia e horário escolhidos)`, gravado && gravado.status === 'confirmado' && gravado.servicos.join() === 's1' &&
    gravado.profissional === 'p1' && gravado.data === dia && gravado.ini === ini && gravado.origem === 'site' && !gravado.cliente.obs, JSON.stringify(gravado));
  check(`${pre}: confirmação com o endereço e o código`, (await t.texto('#ag-tela')).includes('Avenida do Contorno') && /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(codigo), codigo);
  await semRolagem('confirmação');
  await t.clicar('[data-acao="ics"]');
  const ics = await page.evaluate(() => (window.__ultimoArquivo ? window.__ultimoArquivo.text() : ''));
  const dt = /DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)\d\dZ/.exec(ics);
  const local = dt && M.agoraNoFuso(db0.config.fuso, new Date(Date.UTC(+dt[1], dt[2] - 1, +dt[3], +dt[4], +dt[5])));
  check(`${pre}: arquivo da agenda com o dia e o horário certos (demonstração)`, /BEGIN:VEVENT/.test(ics) && /demonstra/i.test(ics) && local && local.data === dia && local.min === ini, `${dt && dt[0]} → ${JSON.stringify(local)}`);
  // O horário agendado some para o mesmo profissional
  await t.clicar('[data-acao="novo"]');
  await etapa('servico');
  await t.clicar('.ag-serv[data-id="s1"]');
  if (c.etapas === 6) { await etapa('profissional'); await t.clicar('.ag-prof[data-id="p1"]'); }
  await etapa('data');
  await escolherDia(dia);
  const horas2 = await horasLivres();
  check(`${pre}: o horário agendado some da lista (fica ocupado)`, !horas2.includes(ini) && (await t.existe(`#ag-horas .ag-hora.is-ocupado[aria-label^="${M.hhmm(ini)}"]`)), horas2.slice(0, 5).join());

  // ─── Agendamento: atendimento que o consultório confirma ───────────────────
  await page.evaluate(() => { location.hash = 'servico'; window.scrollTo(0, 0); });
  await etapa('servico');
  const q1 = await quadro();
  if (movel) check(`${pre}: no celular, nem o resumo ao lado nem o quadro do consultório (a barra de baixo continua)`, !q1.quadro && !q1.trilho, JSON.stringify(q1));
  else {
    check(`${pre}: primeira etapa: ao lado, o resumo com o "Continuar" na tela e, embaixo, o quadro com a foto do topo do site e o selo`,
      q1.quadro && q1.trilho && q1.resumoNoTrilho && q1.foto && q1.selo && q1.continuarNaTela, JSON.stringify(q1));
  }
  const cartoes = await page.$$eval('.ag-serv', l => l.map(b => ({ id: b.getAttribute('data-id'), consultorio: Boolean(b.querySelector('.ag-conf.is-consultorio')), selo: (b.querySelector('.ag-conf') || {}).textContent || '' })));
  check(`${pre}: cada atendimento mostra se a confirmação é na hora ou pelo consultório`, cartoes.length === db0.servicos.filter(s => s.ativo !== false).length &&
    cartoes.every(x => /Confirmação na hora|O consultório confirma/.test(x.selo) && x.consultorio === (S[x.id].confirmacao === 'consultorio')), JSON.stringify(cartoes));
  await semRolagem('atendimento');
  await t.clicar('.ag-serv[data-id="s5"]');
  // Trocar o atendimento mantém o profissional já escolhido (quando ele também faz o novo): vai direto para a data
  check(`${pre}: trocar o atendimento mantém o profissional escolhido`, (await etapa('data')) && (await page.$eval('#ag-resumo', e => e.textContent)).includes(M.profissional(db0, 'p1').nome),
    await page.evaluate(() => document.body.getAttribute('data-etapa')));
  if (!movel) {
    const q2 = await quadro();
    check(`${pre}: depois da primeira etapa, o resumo fica sozinho ao lado, com o "Continuar" na tela`, !q2.quadro && q2.trilho && q2.continuarNaTela, JSON.stringify(q2));
  }
  const dia2 = await livreDepois(dia);
  await escolherDia(dia2);
  const ini2 = (await horasLivres())[0];
  await t.clicar(`#ag-horas .ag-hora[data-ini="${ini2}"]`);
  await etapa('dados');
  await t.digitar('#ag-nome', 'Paciente Dois');
  await t.digitar('#ag-whats', '11912345678');
  await continuar();
  await etapa('revisao');
  check(`${pre}: revisão: avisa que o consultório confirma`, /O consultório confirma este atendimento/.test(await t.texto('#ag-tela')));
  await t.clicar('#ag-confirmar');
  await etapa('confirmado');
  check(`${pre}: pedido: "Solicitação recebida. Aguardando confirmação do consultório."`, (await titulo()) === 'Solicitação recebida. Aguardando confirmação do consultório.', await titulo());
  check(`${pre}: pedido: sem "Adicionar à agenda" (ainda não é consulta confirmada)`, !(await t.existe('[data-acao="ics"]')));
  const cod2 = (await t.texto('.ag-codigo-txt')).trim();
  const pedido = (await t.banco()).agendamentos.find(a => M.codigoTexto(a.codigo) === cod2);
  check(`${pre}: pedido gravado como aguardando`, pedido && pedido.status === 'pendente' && pedido.historico[0].acao === 'solicitado' && pedido.servicos.join() === 's5' && pedido.profissional === 'p1' && pedido.data === dia2, JSON.stringify(pedido));
  await semRolagem('pedido');
  await meus();
  check(`${pre}: meus agendamentos sem o quadro do consultório`, !(await quadro()).trilho);
  check(`${pre}: meus agendamentos: "Confirmado" e "Aguardando confirmação"`, (await pilula(gravado.id)) === 'Confirmado' && (await pilula(pedido.id)) === 'Aguardando confirmação',
    `${await pilula(gravado.id)} / ${await pilula(pedido.id)}`);
  await semRolagem('meus agendamentos');

  // ─── Painel do consultório ──────────────────────────────────────────────
  const dialogo = () => page.waitForSelector('#pn-dialogo[open]');
  const fechado = () => t.esperar(() => !document.querySelector('#pn-dialogo').open);
  const fechar = async () => { await page.keyboard.press('Escape'); return fechado(); };
  const aba = async (a) => { await page.evaluate(x => { location.hash = x; }, a); return t.esperar(x => document.body.getAttribute('data-aba') === x, a); };
  const semWhatsApp = async () => !(await t.existe('#pn-dialogo a[href*="wa.me"]')) && !v.reqs.some(r => /wa\.me|whatsapp\.com/.test(r));
  await page.goto(`${url}/painel`, { waitUntil: 'load' });
  await page.waitForSelector('.pn-kpis');
  let db = await t.banco();
  const exemplos = db.agendamentos.filter(a => a.status === 'pendente' && a.origem === 'exemplo');
  const sols = await page.$$eval('.pn-sol .pn-sol-ver', l => l.map(b => b.getAttribute('data-id')));
  check(`${pre}: painel: o pedido do paciente e os 2 de exemplo em "Solicitações aguardando"`, sols.length === 3 && sols.includes(pedido.id) && exemplos.length === 2 && exemplos.every(e => sols.includes(e.id)), sols.join());
  const kpis = await page.$$eval('.pn-kpi', l => l.map(e => e.innerText.replace(/\s+/g, ' ')));
  check(`${pre}: painel: início sem faturamento nem valores`, kpis.length === 4 && kpis.some(k => /Solicitações/.test(k)) && !kpis.some(k => /fatur|R\$/i.test(k)) && !/R\$/.test(await t.texto('#pn-conteudo')), kpis.join(' / '));
  await semRolagem('painel: início');
  await t.clicar(`.pn-sol-ver[data-id="${pedido.id}"]`);
  await dialogo();
  const det = await t.texto('#pn-dialogo');
  check(`${pre}: painel: o pedido abre com Confirmar e Recusar`, det.includes('Paciente Dois') && /Aguardando confirmação/.test(det) && /Confirmar/.test(det) && /Recusar/.test(det), det.replace(/\n/g, ' | ').slice(0, 200));
  await fechar();
  const confirmar = async (id) => {
    await t.clicar(`.pn-sol [data-acao="confirmar"][data-id="${id}"]`);
    await page.waitForSelector('#pn-dialogo[open] .pn-msg');
    return t.texto('#pn-dialogo .pn-msg');
  };
  const recusar = async (id) => {
    await t.clicar(`.pn-sol [data-acao="recusar"][data-id="${id}"]`);
    await page.waitForSelector('#pn-dialogo[open] form[data-form="recusar"]');
    await t.digitar('#pn-motivo', 'Agenda cheia');
    await t.clicar('form[data-form="recusar"] button[type=submit]');
    await page.waitForSelector('#pn-dialogo[open] .pn-msg');
    return t.texto('#pn-dialogo .pn-msg');
  };
  /** O aviso ao paciente do site (tem WhatsApp): na demonstração, só simulado. */
  const avisoSimulado = async () => {
    if (!(await t.existe('#pn-dialogo [data-acao="avisar-demo"]'))) return false;
    await t.clicar('#pn-dialogo [data-acao="avisar-demo"]');
    return (await t.visivel('#pn-msg-demo')) && semWhatsApp();
  };
  const [ex1] = exemplos;
  if (c.resposta === 'confirmar') {
    const m1 = await confirmar(pedido.id);
    check(`${pre}: confirmar: mensagem pronta para o paciente ("sua consulta está confirmada", com o código)`, /Olá, Paciente!/.test(m1) && /sua consulta está confirmada/.test(m1) && m1.includes(cod2), m1);
    check(`${pre}: confirmar: na demonstração, o aviso pelo WhatsApp é só simulado`, await avisoSimulado());
    await fechar();
    const m2 = await recusar(ex1.id);
    check(`${pre}: recusar (pedido de exemplo): mensagem pronta ("não conseguimos confirmar"), sem WhatsApp`, /não conseguimos confirmar/.test(m2) && (await semWhatsApp()), m2);
    await fechar();
  } else {
    const m1 = await recusar(pedido.id);
    check(`${pre}: recusar: mensagem pronta para o paciente ("não conseguimos confirmar", com o link para escolher outro horário)`, /Olá, Paciente!/.test(m1) && /não conseguimos confirmar/.test(m1) && m1.includes(`${url}/agendar`), m1);
    check(`${pre}: recusar: na demonstração, o aviso pelo WhatsApp é só simulado`, await avisoSimulado());
    await fechar();
    const m2 = await confirmar(ex1.id);
    check(`${pre}: confirmar (pedido de exemplo): mensagem pronta ("sua consulta está confirmada"), sem WhatsApp`, /sua consulta está confirmada/.test(m2) && (await semWhatsApp()), m2);
    await fechar();
  }
  db = await t.banco();
  const meuPedido = db.agendamentos.find(a => a.id === pedido.id);
  const doExemplo = db.agendamentos.find(a => a.id === ex1.id);
  const [conf, rec] = c.resposta === 'confirmar' ? [meuPedido, doExemplo] : [doExemplo, meuPedido];
  check(`${pre}: confirmado e recusado gravados (com o motivo no histórico)`, conf.status === 'confirmado' && conf.historico.some(h => h.acao === 'confirmacao') &&
    rec.status === 'cancelado' && rec.recusado === true && rec.historico.some(h => h.acao === 'recusado' && h.motivo === 'Agenda cheia'), JSON.stringify([conf.historico, rec.historico]));
  check(`${pre}: o recusado libera o horário`, M.horariosLivres(db, { data: rec.data, servicos: rec.servicos, profissional: rec.profissional, agora: agoraDe(db) }).some(s => s.ini === rec.ini));
  check(`${pre}: sobra 1 solicitação no início`, (await t.qtd('.pn-sol')) === 1, await t.qtd('.pn-sol'));

  // Novo agendamento pelo consultório: já entra confirmado (mesmo de um atendimento que o consultório confirma)
  const p1 = M.profissional(db, 'p1');
  const D = Array.from({ length: 20 }, (_, i) => M.somarDias(agora.data, 9 + i)).find(d => M.janelas(db, p1, d).length > 0);
  await t.clicar('.pn-cab [data-acao="novo"]');
  await dialogo();
  check(`${pre}: novo agendamento: um atendimento só, sem observação, com o aviso de que já entra confirmado`,
    (await t.qtd('input[name="servico"][type="radio"]')) > 2 && !(await t.qtd('input[name="servico"][type="checkbox"]')) && !(await t.existe('#pn-f-obs')) && /já entra como confirmado/.test(await t.texto('#pn-dialogo')));
  if (movel) check(`${pre}: novo agendamento: a janela cabe na tela`, await page.$eval('#pn-dialogo', e => e.getBoundingClientRect().width <= window.innerWidth && e.scrollWidth <= e.clientWidth + 1));
  await t.marcar('input[name="servico"][value="ret"]');
  await t.definir('#pn-f-data', D);
  await t.escolher('#pn-f-pro', 'p1');
  await t.esperar(() => document.querySelectorAll('#pn-f-hora option').length > 3);
  const hora = (await t.opcoes('#pn-f-hora'))[0];
  await t.escolher('#pn-f-hora', hora);
  await t.digitar('#pn-f-nome', 'Paciente Tres');
  await t.clicar('form[data-form="agendamento"] button[type=submit]');
  await fechado();
  db = await t.banco();
  const novo = db.agendamentos.find(a => a.cliente.nome === 'Paciente Tres');
  check(`${pre}: novo agendamento pelo consultório já entra confirmado`, novo && novo.status === 'confirmado' && novo.origem === 'painel' && novo.servicos.join() === 'ret' && novo.data === D &&
    novo.profissional === 'p1' && String(novo.ini) === hora, JSON.stringify(novo));

  // Tipo de confirmação de um atendimento
  await aba('servicos');
  check(`${pre}: atendimentos: o selo de cada um, sem preço`, (await t.qtd('#pn-conteudo .ag-conf.is-consultorio')) === db.servicos.filter(s => s.confirmacao === 'consultorio').length &&
    !/R\$/.test(await t.texto('#pn-conteudo')));
  await t.clicar('[data-acao="serv-editar"][data-id="s2"]');
  await dialogo();
  check(`${pre}: editar atendimento: sem preço, com a escolha da confirmação (hoje "na hora")`, !(await t.existe('#pn-s-preco')) && (await t.qtd('input[name="confirmacao"]')) === 2 &&
    (await t.marcado('input[name="confirmacao"][value="automatica"]')));
  await t.marcar('input[name="confirmacao"][value="consultorio"]');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  await fechado();
  db = await t.banco();
  check(`${pre}: "${S.s2.nome}" passa a ser confirmado pelo consultório`, M.servico(db, 's2').confirmacao === 'consultorio');

  // Pacientes e as outras abas
  await aba('clientes');
  const pac = await t.texto('#pn-conteudo');
  check(`${pre}: pacientes: os do site e o do consultório aparecem`, ['Paciente Teste', 'Paciente Dois', 'Paciente Tres'].every(n => pac.includes(n)), pac.slice(0, 200));
  await t.clicar('.pn-cli[data-chave="11987654321"]');
  await dialogo();
  const ficha = await t.texto('#pn-dialogo');
  check(`${pre}: paciente: atendimentos e próximos, sem valores`, ficha.includes('Paciente Teste') && !/R\$/.test(ficha) && /agendamento futuro|atendimento/i.test(ficha), ficha.replace(/\n/g, ' | ').slice(0, 200));
  await fechar();
  const ruins = [];
  for (const a of ['inicio', 'agenda', 'clientes', 'profissionais', 'servicos', 'funcionamento']) {
    await aba(a);
    await semRolagem(`painel: ${a}`);
    const txt = await t.texto('#pn-conteudo');
    const achou = txt.match(/barbearia|barbeiro|R\$/gi);
    if (achou) ruins.push(`${a}: ${achou.join(',')}`);
  }
  check(`${pre}: painel: nenhuma aba fala de barbearia nem de valores`, !ruins.length, ruins.join('; '));
  check(`${pre}: funcionamento: sem a opção de vários atendimentos numa consulta`, !(await t.existe('input[name="multiplos"]')));
  await aba('agenda');
  for (const vis of ['semana', 'mes', 'dia']) {
    await t.clicar(`[data-acao="visao"][data-v="${vis}"]`);
    await semRolagem(`agenda: ${vis}`);
  }

  // ─── O paciente vê a resposta do consultório ───────────────────────────
  await meus();
  if (c.resposta === 'confirmar') {
    check(`${pre}: o paciente vê a consulta confirmada em "Meus agendamentos"`, (await pilula(pedido.id)) === 'Confirmado', await pilula(pedido.id));
  } else {
    check(`${pre}: o paciente vê o pedido recusado em "Meus agendamentos"`, (await pilula(pedido.id)) === 'Cancelado', await pilula(pedido.id));
    await t.clicar(`.ag-meu[data-id="${pedido.id}"]`);
    await etapa('detalhe');
    check(`${pre}: o pedido recusado explica: "O consultório não pôde confirmar este horário"`, /O consultório não pôde confirmar este horário/.test(await t.texto('#ag-tela')));
  }
  await page.goto('about:blank');
  await page.goto(`${url}/agendar#servico`, { waitUntil: 'load' });
  await etapa('servico');
  check(`${pre}: o paciente vê o selo novo de "${S.s2.nome}" ("O consultório confirma")`, await t.existe('.ag-serv[data-id="s2"] .ag-conf.is-consultorio'));

  check(`${pre}: sem rolagem lateral em nenhuma tela`, !rolagem.length, rolagem.join(', '));
  const vazou = v.reqs.filter(r => DIGITADOS.test(r));
  check(`${pre}: nenhuma requisição levou os dados digitados`, !vazou.length, vazou.join('\n'));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── Fotos, primeira dobra e movimento do site ───────────────────────────────
// A foto do topo carrega com o selo "Imagem ilustrativa"; o botão principal aparece sem rolar (360×780); os horários do
// cartão e as categorias funcionam; depois de rolar, nada fica escondido (cortina das fotos aberta); a foto da chamada
// final se move devagar (computador); tocar em "Agendar" marca o botão enquanto a página do agendamento abre.
async function fotosEMovimento(browser, srv) {
  for (const c of CASOS) {
    const movel = c.tela.largura < 600;
    const pre = `fotos e movimento (${c.rotulo}, ${c.tela.nome})`;
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: c.tela.largura, height: movel ? 780 : 800, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
    const v = await vigiar(page, pre);
    await mapaFalso(page);
    const t = ferramentas(page, c.slug);
    await page.goto(srv.url(c.slug), { waitUntil: 'load' });
    await pausa(1300);
    const topo = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('.hero img')];
      const selo = document.querySelector('.hero .od-aviso-ilus');
      const r = selo && selo.getBoundingClientRect();
      const cta = document.querySelector('.hero .acoes .btn');
      return { imgs: imgs.length, carregadas: imgs.filter(i => i.complete && i.naturalWidth > 0).length, ilustrativas: imgs.filter(i => i.hasAttribute('data-ilustrativa')).length,
        selo: Boolean(r && r.width > 40 && r.height > 12 && r.top >= 0 && getComputedStyle(selo).visibility !== 'hidden'), ctaFim: cta ? Math.round(cta.getBoundingClientRect().bottom) : 9999, altura: innerHeight };
    });
    check(`${pre}: topo com a foto carregada e o selo "Imagem ilustrativa" à vista`, topo.imgs >= 1 && topo.carregadas === topo.imgs && topo.ilustrativas >= 1 && topo.selo, JSON.stringify(topo));
    check(`${pre}: "Agendar avaliação" na primeira dobra, sem rolar`, topo.ctaFim <= topo.altura, `${topo.ctaFim} de ${topo.altura}`);
    const horas = await page.$$eval('.od-mini-horas a', l => l.map(a => a.getAttribute('href')));
    check(`${pre}: cartão de horários: cada horário abre o agendamento`, horas.length >= 1 && horas.every(h => /\/agendar\?/.test(h)), horas.join(' '));
    const cats = await page.$$eval('#catalogo .filtro-btn', l => l.map(b => b.getAttribute('data-cat')));
    const cartoes = () => page.$$eval('#catalogo [data-cat]:not(.filtro-btn)', l => l.map(e => ({ cat: e.getAttribute('data-cat'), vis: getComputedStyle(e).display !== 'none' })));
    let filtro = { cats: cats.length };
    if (cats.length >= 3) {
      await t.clicar(`#catalogo .filtro-btn[data-cat="${cats[1]}"]`);
      await pausa(150);
      const so = await cartoes();
      await t.clicar('#catalogo .filtro-btn[data-cat="*"]');
      await pausa(150);
      const todos = await cartoes();
      filtro = { cats: cats.length, total: so.length, grupo: so.filter(x => x.vis).length, certos: so.filter(x => x.vis).every(x => x.cat === cats[1]), todos: todos.filter(x => x.vis).length };
    }
    check(`${pre}: categorias mostram só os tratamentos do grupo, e "Todos" volta a lista inteira`,
      filtro.cats >= 3 && filtro.grupo >= 1 && filtro.grupo < filtro.total && filtro.certos && filtro.todos === filtro.total, JSON.stringify(filtro));
    const alt = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < alt; y += 450) { await page.evaluate(yy => window.scrollTo({ top: yy, behavior: 'instant' }), y); await pausa(80); }
    await pausa(1500);
    const depois = await page.evaluate(() => ({
      escondidos: [...document.querySelectorAll('.rv')].filter(e => getComputedStyle(e).opacity !== '1').length,
      cortinas: [...document.querySelectorAll('.od-par')].filter(e => /100%/.test(getComputedStyle(e).clipPath)).length,
      selosApagados: [...document.querySelectorAll('.od-aviso-ilus')].filter(e => getComputedStyle(e).opacity !== '1').length,
      fotosQuebradas: [...document.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).length
    }));
    check(`${pre}: depois de rolar, tudo à vista (sem cortina fechada, selo apagado nem foto quebrada)`, !depois.escondidos && !depois.cortinas && !depois.selosApagados && !depois.fotosQuebradas, JSON.stringify(depois));
    if (!movel) {
      const posicao = async (dy) => {
        await page.evaluate(d => { document.getElementById('final').scrollIntoView({ block: 'center', behavior: 'instant' }); window.scrollBy({ top: d, behavior: 'instant' }); }, dy);
        await pausa(250);
        return page.$eval('.od-final .od-par-faixa', e => e.style.transform).catch(() => '');
      };
      const a = await posicao(-160);
      const b = await posicao(160);
      check(`${pre}: a foto da chamada final se move devagar ao rolar`, Boolean(a) && Boolean(b) && a !== b, `${a} → ${b}`);
    }
    // O topo não rola por dentro: com a foto deslocada pelo parallax (a página está lá embaixo), trazer o botão ao meio
    // da tela (como o foco pelo teclado ou uma âncora) rola só a página, e o texto do topo não sai do lugar.
    const dentro = await page.$eval('.hero .acoes .btn', b => { b.scrollIntoView({ block: 'center', behavior: 'instant' }); return b.closest('.hero').scrollTop; });
    check(`${pre}: o topo não rola por dentro ao trazer o botão para a tela`, dentro === 0, dentro);
    // Sem navegar: o clique é cancelado depois de chegar ao site (a janela ouve por último)
    await page.evaluate(() => window.addEventListener('click', e => e.preventDefault()));
    await t.clicar('.hero .acoes .btn');
    const indo = await page.$eval('.hero .acoes .btn', e => ({ ok: e.classList.contains('od-indo') && e.getAttribute('aria-busy') === 'true', href: e.getAttribute('href'),
      marcados: [...document.querySelectorAll('.od-indo')].map(x => x.className) }));
    check(`${pre}: tocar em "Agendar avaliação" marca o botão enquanto o agendamento abre`, indo.ok, JSON.stringify(indo));
    check(`${pre}: sem rolagem lateral`, await t.semRolagem());
    check(`${pre}: sem erros no console`, !v.erros.length, v.erros.join('\n'));
    await ctx.close();
  }
}

// ─── Movimento reduzido: nada se mexe (site, agendamento e painel) ───────────
async function movimentoReduzido(browser, srv) {
  const pre = 'movimento reduzido';
  const c = CASOS[0];
  const url = srv.url(c.slug);
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const v = await vigiar(page, pre);
  const parado = () => page.evaluate(() => !document.getAnimations().some(a => a.playState === 'running'));
  await page.goto(url, { waitUntil: 'load' });
  await pausa(300);
  const site = await page.evaluate(() => ({ rolagem: getComputedStyle(document.documentElement).scrollBehavior, escondidos: [...document.querySelectorAll('.rv')].filter(e => getComputedStyle(e).opacity !== '1').length }));
  check(`${pre}: site parado, tudo à vista sem esperar e rolagem sem animação`, (await parado()) && site.rolagem === 'auto' && site.escondidos === 0, JSON.stringify(site));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
  await pausa(300);
  check(`${pre}: site parado também depois de rolar`, await parado());
  const fotos = await page.evaluate(() => [...document.querySelectorAll('.od-par')].filter(e => getComputedStyle(e).clipPath !== 'none' || getComputedStyle(e).transform !== 'none').length);
  check(`${pre}: fotos sem cortina e sem parallax`, fotos === 0, fotos);
  for (const pg of ['agendar', 'painel']) {
    await page.goto(`${url}/${pg}`, { waitUntil: 'load' });
    await pausa(300);
    check(`${pre}: ${pg} parado`, await parado());
  }
  check(`${pre}: sem erros no console`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── A conferência do sistema (src/site/qa.js) percorre o agendamento do consultório ─
// A mesma rotina que a conferência no navegador usa para dar a nota do site (no celular, como ela).
async function conferenciaDoSistema(browser, srv) {
  for (const c of CASOS) {
    const pre = `conferência do sistema (${c.rotulo})`;
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const v = await vigiar(page, pre);
    await page.goto(`${srv.url(c.slug)}/agendar`, { waitUntil: 'load' });
    let erro = '';
    try { await qa.percorrerAgendamento(page); } catch (e) { erro = e.message || String(e); }
    const db = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), `gbl-agenda:${c.slug}`);
    const feito = db && db.agendamentos.find(a => a.cliente && a.cliente.nome === 'Teste da Conferência');
    check(`${pre}: agenda até "Seu agendamento foi confirmado!" (${c.etapas} etapas)`, !erro && (await page.$eval('.ag-ok-tit', e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '')) === 'Seu agendamento foi confirmado!' &&
      feito && feito.status === 'confirmado', erro || JSON.stringify(feito));
    check(`${pre}: sem erros no console`, !v.erros.length, v.erros.join('\n'));
    await ctx.close();
  }
}

(async () => {
  const inicio = Date.now();
  const srv = await subirServidor();
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM, headless: true, protocolTimeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  try {
    for (const c of CASOS) await consultorio(browser, srv, c);
    await fotosEMovimento(browser, srv);
    await movimentoReduzido(browser, srv);
    await conferenciaDoSistema(browser, srv);
  } catch (e) {
    falhas++;
    console.log(`FALHA o teste parou: ${e.stack || e}`);
  } finally {
    await browser.close().catch(() => {});
    await srv.parar();
  }
  console.log(`\n${ok} ok, ${falhas} falhas (${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(falhas ? 1 : 0);
})();
