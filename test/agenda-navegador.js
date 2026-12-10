/**
 * Teste no navegador do agendamento online e do painel do dono (barbearia, demonstração): npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Não depende da data de hoje: os dias usados saem dos próprios dados da demonstração, que a página guarda no aparelho.
 * Confere:
 * - agendamento, no celular (360 px) e no computador: as etapas, o calendário igual ao motor de horários, o horário
 *   agendado ocupado, o arquivo da agenda (.ics), os dados depois de recarregar, consultar, remarcar e cancelar;
 * - painel do dono: criar, remarcar, cancelar, reativar, concluído, falta, bloquear, serviços e preço, profissionais,
 *   funcionamento, feriado e data especial, visões do dia, da semana e do mês, clientes e restaurar o exemplo,
 *   com o agendamento do cliente mostrando cada mudança (e o painel mostrando o agendamento do cliente);
 * - em tudo: sem rolagem lateral, sem erro no console, sem bloqueio da política de segurança e nenhuma requisição
 *   com os dados digitados (na demonstração, nada sai do aparelho).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const qa = require('../src/site/qa');
const M = require('../src/agenda/motor');
const exemplo = require('../src/agenda/exemplo');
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
const SLUG = 'barbearia-navegador-abc123';
const DIGITADOS = /Cliente(%20|\+| )(Teste|Online)|98765|987654321|99887|98877|Imprevisto|Prefiro|Dentista|Hidrata|Bruno(%20|\+| )Teste|municipal(%20|\+| )teste|Combo(%20|\+| )teste/i;
const diaDaSemana = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();

// ─── Servidor de teste, com a barbearia de exemplo ───────────────────────────
async function subirServidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agenda-navegador-'));
  const projeto = pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA)), fx.BARBEARIA, { totalFotos: 0 }).projeto;
  const lead = {
    ...JSON.parse(JSON.stringify(fx.BARBEARIA)), id: 'teste-navegador',
    previa: { versao: 2, slug: SLUG, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() }
  };
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([lead]));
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
    url: `http://127.0.0.1:${port}/p/${SLUG}`,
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
    // guarda o último arquivo gerado (o .ics), para o teste ler o conteúdo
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

function ferramentas(page) {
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
    await page.bringToFront(); // aba de trás não desenha a tela (o clique ficaria esperando)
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
  t.banco = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), `gbl-agenda:${SLUG}`);
  return t;
}
/** "Agora" na barbearia (mesmo cálculo da página). */
const agoraDe = (db) => M.agoraNoFuso(db.config.fuso, new Date());

// ─── 1. Agendamento ──────────────────────────────────────────────────────────
async function agendamento(browser, url, tela) {
  const movel = tela.largura < 600;
  const pre = `agendamento (${tela.nome})`;
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: tela.largura, height: tela.altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const etapa = (id) => t.esperar(x => document.body.getAttribute('data-etapa') === x, id);
  const continuar = () => t.clicar(movel ? '#ag-barra .ag-continuar' : '#ag-resumo .ag-continuar');
  const rolagem = [];
  const semRolagem = async (onde) => { if (!(await t.semRolagem())) rolagem.push(onde); };
  const dias = () => page.$$eval('.ag-dia[data-data]', l => l.map(e => ({ d: e.getAttribute('data-data'), off: e.getAttribute('aria-disabled') === 'true', rotulo: e.getAttribute('aria-label') || '' })));
  const horasLivres = () => page.$$eval('.ag-hora[data-acao="hora"]', l => l.map(e => Number(e.getAttribute('data-ini'))));
  /** Vai ao mês da data (pelas setas do calendário). */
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

  await page.goto(`${url}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  const db = await t.banco();
  const S = Object.fromEntries(db.servicos.map(s => [s.id, s]));
  check(`${pre}: abre na etapa do serviço, com os dados da demonstração guardados no aparelho`, (await page.evaluate(() => location.hash)) === '#servico' && db.agendamentos.length > 30);
  if (movel) {
    check(`${pre}: sem serviço escolhido, a barra de baixo fica escondida`, !(await t.visivel('#ag-barra')));
  } else {
    await continuar();
    check(`${pre}: continuar sem serviço mostra a dica`, /Escolha pelo menos um serviço/.test(await t.texto('#ag-msg')), await t.texto('#ag-msg'));
  }
  // O combo (Corte e barba) já inclui o corte: escolher o combo tira o corte; o corte sozinho não entra junto
  await t.clicar('.ag-serv[data-id="s2"]');
  await t.clicar('.ag-serv[data-id="s6"]');
  const sel = await page.$$eval('.ag-serv[aria-pressed="true"]', l => l.map(e => e.getAttribute('data-id')));
  check(`${pre}: o combo tira o serviço que ele já inclui`, sel.join() === 's6', sel.join());
  await t.clicar('.ag-serv[data-id="s2"]');
  check(`${pre}: serviço incluído no combo não entra sozinho`, /já está incluído/.test(await t.texto('#ag-msg')), await t.texto('#ag-msg'));
  await t.clicar('.ag-serv[data-id="s6"]');
  await t.clicar('.ag-serv[data-id="s1"]');
  await t.clicar('.ag-serv[data-id="s3"]');
  const resumo = await t.texto(movel ? '#ag-barra' : '#ag-resumo');
  if (movel) check(`${pre}: a barra aparece com os serviços escolhidos`, (await t.visivel('#ag-barra')) && resumo.includes(`${S.s1.nome} + ${S.s3.nome}`), resumo);
  check(`${pre}: soma a duração (45 + 15 min = 1h)`, /\b1h\b/.test(resumo), resumo.replace(/\n/g, ' | '));
  check(`${pre}: o cliente não vê preço inventado`, !/R\$/.test(await t.texto('body')));
  await semRolagem('serviço');
  await continuar();
  await etapa('profissional');
  const profs = await page.$$eval('.ag-prof', l => l.map(e => e.getAttribute('data-id')));
  check(`${pre}: profissional: "qualquer" e só quem faz os dois serviços`, profs.join() === 'qualquer,p1,p2', profs.join());
  check(`${pre}: profissionais de exemplo marcados`, /exemplo/i.test(await t.texto('.ag-prof[data-id="p1"]')));
  await semRolagem('profissional');
  await t.clicar('.ag-prof[data-id="p1"]');
  await etapa('data');

  // Calendário: cada dia igual ao motor de horários (o dia de hoje fica de fora: muda com o relógio)
  const agora = agoraDe(db);
  const servicos = ['s1', 's3'];
  const cal = await dias();
  const errados = cal.filter(x => x.d !== agora.data && x.off !== (M.situacaoDoDia(db, { data: x.d, servicos, profissional: 'p1', agora }).status !== 'livre'));
  check(`${pre}: calendário igual ao motor (passado, fechado, feriado, limite de dias e dias lotados bloqueados)`, cal.length >= 28 && !errados.length, errados.slice(0, 3).map(x => `${x.d} ${x.off}`).join('; '));
  check(`${pre}: domingos e segundas (fechados) bloqueados`, cal.filter(x => [0, 1].includes(diaDaSemana(x.d))).every(x => x.off));
  const feriado = cal.find(x => M.feriadoDe(db, x.d));
  if (feriado) check(`${pre}: feriado bloqueado e com o nome`, feriado.off && feriado.rotulo.includes(M.feriadoDe(db, feriado.d).nome), feriado.rotulo);
  const fechado = cal.find(x => x.off && x.d > agora.data && [0, 1].includes(diaDaSemana(x.d)));
  if (fechado) {
    await t.clicar(`.ag-dia[data-data="${fechado.d}"]`);
    check(`${pre}: tocar num dia bloqueado explica o motivo e não avança`, (await t.texto('#ag-cal-msg')).length > 10 && (await page.evaluate(() => location.hash)) === '#data', await t.texto('#ag-cal-msg'));
  }
  await page.focus('.ag-dia[tabindex="0"]');
  const antes = await page.evaluate(() => document.activeElement.getAttribute('data-data'));
  await page.keyboard.press('ArrowRight');
  const depois = await page.evaluate(() => document.activeElement.getAttribute('data-data'));
  check(`${pre}: teclado: a seta para a direita vai para o dia seguinte`, depois === M.somarDias(antes, 1), `${antes} → ${depois}`);
  await semRolagem('data');
  const dia = await livreDepois(agora.data);
  check(`${pre}: há dia com horário livre`, Boolean(dia));
  await t.clicar(`.ag-dia[data-data="${dia}"]`);
  await etapa('horario');
  const horas = await horasLivres();
  const doMotor = M.horariosLivres(db, { data: dia, servicos, profissional: 'p1', agora }).map(s => s.ini);
  check(`${pre}: horários livres iguais aos do motor (os ocupados ficam desabilitados)`, horas.length > 0 && horas.join() === doMotor.join(), `${horas.length} × ${doMotor.length}`);
  await semRolagem('horário');
  const ini = horas[0];
  await t.clicar(`.ag-hora[data-ini="${ini}"]`);
  await etapa('dados');
  await continuar();
  const e1 = await t.texto('#ag-e-nome');
  const e2 = await t.texto('#ag-e-whats');
  check(`${pre}: dados: confere o nome e o WhatsApp`, e1.length > 3 && e2.length > 3, `${e1} / ${e2}`);
  await t.digitar('#ag-nome', 'Cliente Teste');
  await t.digitar('#ag-whats', '11987654321');
  check(`${pre}: dados: máscara do WhatsApp`, (await page.$eval('#ag-whats', e => e.value)) === '(11) 98765-4321', await page.$eval('#ag-whats', e => e.value));
  await t.digitar('#ag-obs', 'Prefiro máquina 2');
  await semRolagem('dados');
  await continuar();
  await etapa('revisao');
  const rev = await t.texto('#ag-tela');
  check(`${pre}: revisão: serviços, profissional, data, horário, nome e WhatsApp`, [S.s1.nome, S.s3.nome, 'Lucas', 'Cliente Teste', '(11) 98765-4321', M.hhmm(ini)].every(x => rev.includes(x)), rev.replace(/\n/g, ' | ').slice(0, 300));
  check(`${pre}: revisão: "Valor definido pela barbearia"`, /Valor definido pela barbearia/.test(rev));
  await semRolagem('revisão');
  await t.clicar('#ag-confirmar');
  await etapa('confirmado');
  const conf = await t.texto('#ag-tela');
  check(`${pre}: "Agendamento confirmado com sucesso!" só depois de gravar`, /Agendamento confirmado com sucesso!/i.test(conf));
  const codigo = (await t.texto('.ag-codigo-txt')).trim();
  check(`${pre}: código no formato XXX-XXX`, /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(codigo), codigo);
  check(`${pre}: endereço real da barbearia`, conf.includes(fx.BARBEARIA.address.split(' - ')[0]));
  const gravado = (await t.banco()).agendamentos.find(a => M.codigoTexto(a.codigo) === codigo);
  check(`${pre}: gravado no aparelho (Lucas, dia e horário escolhidos, origem site)`, gravado && gravado.profissional === 'p1' && gravado.data === dia && gravado.ini === ini &&
    gravado.status === 'confirmado' && gravado.origem === 'site' && gravado.cliente.obs === 'Prefiro máquina 2', JSON.stringify(gravado));
  await semRolagem('confirmado');
  await t.clicar('[data-acao="ics"]');
  const ics = await page.evaluate(() => (window.__ultimoArquivo ? window.__ultimoArquivo.text() : ''));
  // o .ics usa o horário UTC: de volta ao fuso da barbearia, tem de dar o dia e o horário agendados
  const dt = /DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)\d\dZ/.exec(ics);
  const local = dt && M.agoraNoFuso(db.config.fuso, new Date(Date.UTC(+dt[1], dt[2] - 1, +dt[3], +dt[4], +dt[5])));
  check(`${pre}: arquivo da agenda (.ics) com o horário certo e "(demonstração)"`, /BEGIN:VEVENT/.test(ics) && /demonstra/.test(ics) && local && local.data === dia && local.min === ini,
    `${dt && dt[0]} → ${JSON.stringify(local)}`);
  const google = await page.$eval('a[href^="https://calendar.google.com"], a[href^="https://www.google.com/calendar"]', e => e.href).catch(() => '');
  check(`${pre}: link do Google Agenda com "(demonstração)"`, /demonstra/.test(decodeURIComponent(google)), google.slice(0, 80));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.ag-codigo-txt');
  check(`${pre}: recarregar a página mantém a confirmação`, (await t.texto('.ag-codigo-txt')).trim() === codigo);

  // O horário agendado ficou ocupado para o mesmo profissional
  await t.clicar('[data-acao="novo"]');
  await etapa('servico');
  await t.clicar('.ag-serv[data-id="s1"]');
  await t.clicar('.ag-serv[data-id="s3"]');
  await continuar();
  await etapa('profissional');
  await t.clicar('.ag-prof[data-id="p1"]');
  await etapa('data');
  await irAoMes(dia);
  await t.clicar(`.ag-dia[data-data="${dia}"]`);
  await etapa('horario');
  const horas2 = await horasLivres();
  check(`${pre}: o horário agendado ficou ocupado`, !horas2.includes(ini) && (await t.existe(`.ag-hora.is-ocupado[aria-label^="${M.hhmm(ini)}"]`)), horas2.slice(0, 5).join());

  // Consultar pelo código e pelo WhatsApp
  await page.goto('about:blank');
  await page.goto(`${url}/agendar#consultar`, { waitUntil: 'load' });
  await page.waitForSelector('#ag-busca');
  check(`${pre}: consultar: lista o agendamento feito neste aparelho`, (await t.qtd('.ag-meu')) >= 1);
  await t.digitar('#ag-codigo', 'ZZZ999');
  await t.digitar('#ag-bwhats', '11987654321');
  await t.clicar('#ag-busca button[type=submit]');
  check(`${pre}: consultar: código errado avisa`, /Não encontramos/.test(await t.texto('#ag-busca-msg')), await t.texto('#ag-busca-msg'));
  await t.digitar('#ag-codigo', codigo.replace('-', '').toLowerCase());
  check(`${pre}: consultar: máscara do código`, (await page.$eval('#ag-codigo', e => e.value)) === codigo);
  await t.clicar('#ag-busca button[type=submit]');
  await etapa('detalhe');
  check(`${pre}: consultar: abre o agendamento certo`, (await t.texto('#ag-tela')).includes(codigo));
  await semRolagem('consultar');

  // Remarcar: outro dia, mesmo código
  await t.clicar('[data-acao="remarcar"]');
  await etapa('data');
  check(`${pre}: remarcar: mostra que está remarcando`, (await t.qtd('.ag-remarcando')) === 1);
  const dia2 = await livreDepois(dia);
  await t.clicar(`.ag-dia[data-data="${dia2}"]`);
  await etapa('horario');
  const horas3 = await horasLivres();
  const ini2 = horas3[1] !== undefined ? horas3[1] : horas3[0];
  await t.clicar(`.ag-hora[data-ini="${ini2}"]`);
  await etapa('revisao');
  check(`${pre}: remarcar: a revisão mostra o horário de antes`, /Antes/i.test(await t.texto('#ag-tela')));
  await t.clicar('#ag-confirmar');
  await etapa('confirmado');
  check(`${pre}: remarcar: "Agendamento remarcado com sucesso!" com o mesmo código`, /remarcado com sucesso/i.test(await t.texto('#ag-tela')) && (await t.texto('.ag-codigo-txt')).trim() === codigo);
  const remarcado = (await t.banco()).agendamentos.find(a => M.codigoTexto(a.codigo) === codigo);
  check(`${pre}: remarcar: gravado no novo dia e horário, com o histórico`, remarcado.data === dia2 && remarcado.ini === ini2 && remarcado.historico.some(h => h.acao === 'remarcado'), JSON.stringify(remarcado.historico));

  // Cancelar
  await t.clicar('[data-acao="cancelar"]');
  await page.waitForSelector('#ag-dialogo[open]');
  await t.digitar('#ag-motivo', 'Imprevisto');
  await t.clicar('[data-acao="cancelar-sim"]');
  await etapa('detalhe');
  const det = await t.texto('#ag-tela');
  check(`${pre}: cancelar: cancelado, com o aviso de horário livre e o motivo`, /Cancelado/i.test(det) && /horário ficou livre/.test(det) && /motivo: Imprevisto/.test(det), det.slice(0, 200));
  check(`${pre}: cancelar: gravado`, (await t.banco()).agendamentos.find(a => M.codigoTexto(a.codigo) === codigo).status === 'cancelado');

  check(`${pre}: sem rolagem lateral em nenhuma etapa`, !rolagem.length, rolagem.join(', '));
  const vazou = v.reqs.filter(r => DIGITADOS.test(r));
  check(`${pre}: nenhuma requisição levou os dados digitados`, !vazou.length, vazou.join('\n'));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── 2. Painel do dono ───────────────────────────────────────────────────────
async function painel(browser, url) {
  const pre = 'painel';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const v = await vigiar(page, 'painel');
  const t = ferramentas(page);
  const dialogo = () => page.waitForSelector('#pn-dialogo[open]');
  const fechado = () => t.esperar(() => !document.querySelector('#pn-dialogo').open);
  const titulo = () => t.texto('#pn-dialogo-tit');
  /** Espera o aviso (toast) com o texto esperado. */
  const aviso = (re) => t.esperar(x => { const e = document.querySelector('#pn-toast'); return e && !e.hidden && new RegExp(x, 'i').test(e.innerText); }, re.source);
  const erroNaJanela = (re) => t.esperar(x => { const e = document.querySelector('#pn-form-erro'); return e && !e.hidden && new RegExp(x, 'i').test(e.innerText); }, re.source, 3000);
  const aba = async (a) => { await t.clicar(`.pn-aba[data-aba="${a}"]`); await t.esperar(x => document.body.getAttribute('data-aba') === x, a); };
  const irDia = async (d) => {
    await aba('agenda');
    if (await t.existe('[data-acao="visao"][data-v="dia"][aria-pressed="false"]')) await t.clicar('[data-acao="visao"][data-v="dia"]');
    await t.definir('#pn-ir-data', d);
    return t.esperar(x => document.querySelector('#pn-ir-data') && document.querySelector('#pn-ir-data').value === x && document.querySelector('.pn-dia'), d);
  };
  const item = (id) => `button.pn-item[data-id="${id}"]`;
  const doBanco = async (id) => (await t.banco()).agendamentos.find(a => a.id === id);

  await page.goto(`${url}/painel`, { waitUntil: 'load' });
  await page.waitForSelector('.pn-kpis');
  const base = await t.banco();
  check(`${pre}: dados fictícios guardados neste aparelho, sem mudanças ainda`, base && base.agendamentos.length > 30 && base.alterado === false);

  // Dias de teste (sem agendamento fictício: eles vão só até 7 dias à frente; dentro do limite de 30 dias do cliente)
  const agora = agoraDe(base);
  const trabalha = (pid, d) => M.janelas(base, M.profissional(base, pid), d).length > 0;
  const futuros = Array.from({ length: 20 }, (_, i) => M.somarDias(agora.data, 9 + i));
  const D = futuros.find(d => [4, 5].includes(diaDaSemana(d)) && trabalha('p1', d) && trabalha('p2', d)); // quinta ou sexta
  const SAB = futuros.find(d => diaDaSemana(d) === 6 && trabalha('p1', d));
  const QUA = futuros.find(d => diaDaSemana(d) === 3);
  const livres = futuros.filter(d => ![D, SAB].includes(d) && diaDaSemana(d) !== 6 && trabalha('p1', d));
  const [FER, ESP] = livres;
  check(`${pre}: dias de teste encontrados`, D && SAB && QUA && FER && ESP, [D, SAB, QUA, FER, ESP].join(' '));

  // Início: os números batem com a prévia do site (mesmo cálculo)
  const pr = exemplo.previaDoPainel(base, { agora: new Date() });
  const kpi = async (i) => (await page.$$eval('.pn-kpi .pn-kpi-v', (l, k) => l[k].innerText, i)).trim();
  check(`${pre}: início: agendamentos e concluídos iguais aos da prévia no site`, Number(await kpi(0)) === pr.agendamentos && Number(await kpi(2)) === pr.concluidos, `${await kpi(0)}/${pr.agendamentos} ${await kpi(2)}/${pr.concluidos}`);
  // A agenda abre no mesmo dia do início (hoje ou, com o dia de hoje encerrado, o próximo dia de atendimento)
  const diaDoTexto = (s) => ((String(s).match(/(\d{1,2}) de ([a-zç]+)/i) || []).slice(1).join(' ')).toLowerCase();
  const diaInicio = diaDoTexto(await t.texto('.pn-h1'));
  await aba('agenda');
  const diaAgenda = diaDoTexto(await t.texto('#pn-periodo'));
  check(`${pre}: a agenda abre no mesmo dia do início`, Boolean(diaInicio) && diaInicio === diaAgenda, `${diaInicio} / ${diaAgenda}`);
  await aba('inicio');
  check(`${pre}: início: "Dados fictícios para exemplificar o painel."`, /Dados fictícios para exemplificar o painel\./.test(await t.texto('#pn-conteudo')));
  check(`${pre}: início: gráfico e tabela da semana (7 dias)`, (await t.qtd('.pn-col')) === 7 && (await t.qtd('.pn-tabela tbody tr')) === 7);
  check(`${pre}: início: faturamento marcado como fictício`, /fictício/i.test(await page.$$eval('.pn-kpi', l => l[3].innerText)));

  // Novo agendamento pelo painel
  await t.clicar('.pn-cab [data-acao="novo"]');
  await dialogo();
  check(`${pre}: novo: abre o formulário`, /Novo agendamento/i.test(await titulo()));
  await t.clicar('form[data-form="agendamento"] button[type=submit]');
  check(`${pre}: novo: sem serviço não salva`, await erroNaJanela(/serviço/));
  await t.marcar('input[name="servico"][value="s6"]');
  await page.$eval('input[name="servico"][value="s2"]', e => e.click());
  check(`${pre}: novo: serviço incluído no combo não entra junto`, !(await t.marcado('input[name="servico"][value="s2"]')) && /incluído/.test(await t.texto('#pn-servicos-total')));
  await t.marcar('input[name="servico"][value="s6"]', false);
  await t.marcar('input[name="servico"][value="s1"]');
  await t.marcar('input[name="servico"][value="s3"]');
  check(`${pre}: novo: soma a duração (1h)`, /\b1h\b/.test(await t.texto('#pn-servicos-total')), await t.texto('#pn-servicos-total'));
  const aptos = await t.opcoes('#pn-f-pro');
  check(`${pre}: novo: só profissionais que fazem os serviços`, aptos.includes('p1') && aptos.includes('p2') && !aptos.includes('p3'), aptos.join());
  await t.definir('#pn-f-data', D);
  await t.escolher('#pn-f-pro', 'p1');
  await t.esperar(() => document.querySelectorAll('#pn-f-hora option').length > 3);
  const horas = (await t.opcoes('#pn-f-hora')).map(Number);
  check(`${pre}: novo: horários do dia começam na abertura (09:00)`, horas[0] === 540, horas.slice(0, 4).join());
  check(`${pre}: novo: respeita o almoço do Lucas (12:00–13:00)`, !horas.some(h => h + 60 > 720 && h < 780), horas.join());
  await t.escolher('#pn-f-hora', 600);
  await t.digitar('#pn-f-nome', 'Cliente Teste Painel');
  await t.digitar('#pn-f-whats', '43999887766');
  check(`${pre}: novo: máscara do WhatsApp`, (await page.$eval('#pn-f-whats', e => e.value)) === '(43) 99988-7766');
  await t.clicar('form[data-form="agendamento"] button[type=submit]');
  check(`${pre}: novo: aviso de criado`, await aviso(/Agendamento criado/));
  await fechado();
  let db = await t.banco();
  const novo = db.agendamentos.find(a => a.cliente.nome === 'Cliente Teste Painel');
  check(`${pre}: novo: gravado (Lucas, 10:00–11:00, pelo painel, confirmado)`, novo && novo.profissional === 'p1' && novo.data === D && novo.ini === 600 && novo.fim === 660 &&
    novo.origem === 'painel' && novo.status === 'confirmado' && db.alterado === true, JSON.stringify(novo));

  // Sem agendamento duplo: o mesmo horário some da lista
  await t.clicar('.pn-cab [data-acao="novo"]');
  await dialogo();
  await t.marcar('input[name="servico"][value="s2"]');
  await t.definir('#pn-f-data', D);
  await t.escolher('#pn-f-pro', 'p1');
  const horas2 = (await t.opcoes('#pn-f-hora')).map(Number);
  check(`${pre}: duplo: nada que encoste em 10:00–11:00 do Lucas`, !horas2.some(h => h + 30 > 600 && h < 660) && horas2.includes(570) && horas2.includes(660), horas2.slice(0, 8).join());
  await t.clicar('#pn-dialogo [data-fechar]');
  await fechado();

  // Agenda do dia: detalhe e remarcar
  await irDia(D);
  check(`${pre}: agenda do dia: o novo aparece na coluna do Lucas`, (await t.qtd(item(novo.id))) === 1 && (await page.$$eval('.pn-prof-col', l => l[0].innerText)).includes('Cliente Teste Painel'));
  await t.clicar(item(novo.id));
  await dialogo();
  const det = await t.texto('#pn-dialogo');
  check(`${pre}: detalhe: código, serviços, profissional e WhatsApp`, /Código/.test(det) && det.includes(base.servicos[0].nome) && /Lucas/.test(det) && /\(43\) 99988-7766/.test(det), det.slice(0, 200));
  check(`${pre}: detalhe: o cliente vê "valor definido pela barbearia"; o painel, o valor fictício`, /valor definido pela barbearia/i.test(det) && /fictício/.test(det));
  check(`${pre}: detalhe: dia que ainda não chegou não tem "Concluído"`, (await t.qtd('#pn-dialogo [data-status="concluido"]')) === 0);
  await t.clicar('#pn-dialogo [data-acao="editar"]');
  await t.esperar(() => /Remarcar ou editar/i.test(document.querySelector('#pn-dialogo-tit').innerText));
  check(`${pre}: remarcar: abre com o agendamento e o próprio horário continua livre`, (await page.$eval('#pn-f-nome', e => e.value)) === 'Cliente Teste Painel' &&
    (await t.opcoes('#pn-f-hora')).includes('600'));
  await t.escolher('#pn-f-pro', 'p2');
  check(`${pre}: remarcar: escolhe o horário com outro profissional`, await t.escolher('#pn-f-hora', 900));
  await t.clicar('form[data-form="agendamento"] button[type=submit]');
  check(`${pre}: remarcar: aviso de atualizado`, await aviso(/Agendamento atualizado/));
  await fechado();
  let x = await doBanco(novo.id);
  check(`${pre}: remarcar: Rafael às 15:00, mesmo código e histórico`, x.profissional === 'p2' && x.ini === 900 && x.codigo === novo.codigo && x.historico.some(h => /remarcado|editado/.test(h.acao)), JSON.stringify(x.historico));
  check(`${pre}: remarcar: a agenda mostra na coluna do Rafael`, (await page.$$eval('.pn-prof-col', l => l[1].innerText)).includes('Cliente Teste Painel'));

  // Cancelar e reativar
  await t.clicar(item(novo.id));
  await dialogo();
  await t.clicar('#pn-dialogo [data-acao="cancelar"]');
  await t.esperar(() => /Cancelar o agendamento\?/i.test(document.querySelector('#pn-dialogo-tit').innerText));
  await t.digitar('#pn-motivo', 'Cliente pediu');
  await t.clicar('form[data-form="cancelar"] button[type=submit]');
  check(`${pre}: cancelar: aviso`, await aviso(/cancelado/));
  await fechado();
  x = await doBanco(novo.id);
  check(`${pre}: cancelar: cancelado pela barbearia, com o motivo`, x.status === 'cancelado' && x.historico.some(h => h.acao === 'cancelado' && h.motivo === 'Cliente pediu' && h.por === 'dono'));
  check(`${pre}: cancelar: some da agenda (o filtro padrão esconde os cancelados)`, (await t.qtd(item(novo.id))) === 0);
  await t.escolher('#pn-f-status', 'cancelado');
  check(`${pre}: filtro "Cancelados" mostra o cancelado`, (await t.qtd(item(novo.id))) === 1);
  await t.clicar(item(novo.id));
  await dialogo();
  await t.clicar('#pn-dialogo [data-status="confirmado"]');
  check(`${pre}: reativar: aviso`, await aviso(/confirmado/));
  await fechado();
  check(`${pre}: reativar: volta para confirmado`, (await doBanco(novo.id)).status === 'confirmado');
  await t.escolher('#pn-f-status', '');

  // Concluído e falta (num dia que já passou)
  const passado = base.agendamentos.filter(a => a.status === 'concluido' && a.data < agora.data).sort((a, b) => (a.data === b.data ? a.ini - b.ini : a.data < b.data ? 1 : -1))[0];
  await irDia(passado.data);
  const status = async (s, re) => {
    await t.clicar(item(passado.id));
    await dialogo();
    await t.clicar(`#pn-dialogo [data-status="${s}"]`);
    const r = await aviso(re);
    await fechado();
    return r && (await doBanco(passado.id)).status === s;
  };
  check(`${pre}: voltar para confirmado (dia que já passou)`, await status('confirmado', /confirmado/));
  check(`${pre}: não compareceu`, await status('faltou', /não compareceu/));
  check(`${pre}: a falta fica marcada na agenda`, (await t.qtd(`button.pn-item.pn-st-faltou[data-id="${passado.id}"]`)) === 1);
  await status('confirmado', /confirmado/);
  check(`${pre}: concluído`, await status('concluido', /concluído/));

  // Bloquear horário (e o aviso de conflito com um agendamento)
  await irDia(D);
  await t.clicar('.pn-cab [data-acao="bloquear"]');
  await dialogo();
  await t.escolher('#pn-b-pro', 'p2');
  await t.definir('#pn-b-data', D);
  await t.definir('#pn-b-ini', '14:30');
  await t.definir('#pn-b-fim', '16:00');
  await t.clicar('form[data-form="bloqueio"] button[type=submit]');
  check(`${pre}: bloquear: recusa por cima de um agendamento`, await erroNaJanela(/agendamento/));
  await t.definir('#pn-b-ini', '09:00');
  await t.definir('#pn-b-fim', '10:30');
  await t.digitar('#pn-b-motivo', 'Dentista');
  await t.clicar('form[data-form="bloqueio"] button[type=submit]');
  check(`${pre}: bloquear: aviso`, await aviso(/bloqueado/));
  await fechado();
  const bl = (await t.banco()).config.bloqueios.find(b => b.motivo === 'Dentista');
  check(`${pre}: bloquear: gravado (Rafael, 09:00–10:30)`, bl && bl.profissional === 'p2' && bl.data === D && bl.ini === 540 && bl.fim === 630, JSON.stringify(bl));
  const colRafael = await page.$$eval('.pn-prof-col', l => l[1].innerText);
  check(`${pre}: bloquear: aparece na coluna do Rafael`, /Bloqueado/.test(colRafael) && /Dentista/.test(colRafael));

  // O cliente vê tudo isso no agendamento online (outra aba, o mesmo aparelho)
  const cli = await ctx.newPage();
  await cli.setViewport({ width: 1280, height: 900 });
  const vc = await vigiar(cli, 'agendar (pelo painel)');
  const c = ferramentas(cli);
  const etapa = (id) => c.esperar(y => document.body.getAttribute('data-etapa') === y, id);
  const continuar = () => c.clicar('#ag-resumo .ag-continuar');
  const irAoMes = async (data) => {
    for (let i = 0; i < 3 && !(await c.existe(`.ag-dia[data-data="${data}"]`)); i++) await c.clicar('.ag-cal-nav[data-d="1"]');
  };
  /** Agendamento do zero: serviço, profissional e data (abre os horários do dia). */
  const abrirAgendar = async () => {
    await cli.evaluate(() => sessionStorage.clear()).catch(() => {});
    await cli.goto('about:blank');
    await cli.goto(`${url}/agendar#servico`, { waitUntil: 'load' });
    await cli.waitForSelector('.ag-serv');
  };
  const ateOsHorarios = async (serv, prof, data) => {
    await abrirAgendar();
    await c.clicar(`.ag-serv[data-id="${serv}"]`);
    await continuar();
    await etapa('profissional');
    await c.clicar(`.ag-prof[data-id="${prof}"]`);
    await etapa('data');
    if (!data) return;
    await irAoMes(data);
    await c.clicar(`.ag-dia[data-data="${data}"]`);
    await etapa('horario');
  };
  const todasAsHoras = () => cli.$$eval('.ag-hora', l => l.map(e => e.getAttribute('data-ini') ? Number(e.getAttribute('data-ini')) : -1));
  const livresCli = () => cli.$$eval('.ag-hora[data-acao="hora"]', l => l.map(e => Number(e.getAttribute('data-ini'))));
  await ateOsHorarios('s2', 'p2', D);
  const hc = await livresCli();
  check(`${pre} → agendar: o bloqueio do Rafael (09:00–10:30) não aparece livre`, hc.length > 0 && !hc.some(h => h < 630), hc.slice(0, 5).join());
  check(`${pre} → agendar: o agendamento do painel (15:00) ocupa o horário`, !hc.includes(900) && !hc.includes(885), hc.join());
  const horaCli = hc.find(h => h >= 660);
  await c.clicar(`.ag-hora[data-ini="${horaCli}"]`);
  await etapa('dados');
  await c.digitar('#ag-nome', 'Cliente Online');
  await c.digitar('#ag-whats', '43988776655');
  await continuar();
  await etapa('revisao');
  await c.clicar('#ag-confirmar');
  await etapa('confirmado');
  await page.bringToFront();
  const sincronizou = await t.esperar(() => /Cliente Online/.test(document.querySelector('#pn-conteudo').innerText), null, 5000);
  check(`${pre}: o agendamento do cliente aparece no painel aberto, sem recarregar`, sincronizou);

  // Serviços: preço digitado no painel aparece no agendamento; combo novo; serviço sem preço
  await aba('servicos');
  await t.clicar('[data-acao="serv-editar"][data-id="s2"]');
  await dialogo();
  await t.digitar('#pn-s-preco', 'abc');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  check(`${pre}: serviço: preço inválido avisa`, await erroNaJanela(/preço/));
  await t.digitar('#pn-s-preco', '50,00');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  check(`${pre}: serviço: preço salvo`, await aviso(/Serviço atualizado/));
  await fechado();
  check(`${pre}: serviço: a lista mostra R$ 50,00`, /R\$\s?50,00/.test(await t.texto('#pn-conteudo')));
  await t.clicar('[data-acao="serv-editar"][data-combo="1"]');
  await dialogo();
  await t.digitar('#pn-s-nome', 'Combo teste');
  await t.marcar('input[name="itens"][value="s1"]');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  check(`${pre}: combo: precisa de dois serviços`, await erroNaJanela(/dois serviços/));
  await t.marcar('input[name="itens"][value="s3"]');
  await t.escolher('#pn-s-dur', 60);
  await t.digitar('#pn-s-preco', '70');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  check(`${pre}: combo: cadastrado`, await aviso(/Serviço cadastrado/));
  await fechado();
  await t.clicar('[data-acao="serv-editar"][data-id=""]:not([data-combo])');
  await dialogo();
  await t.digitar('#pn-s-nome', 'Hidratação');
  await t.escolher('#pn-s-dur', 20);
  for (const p of ['p2', 'p3']) await t.marcar(`input[name="profs"][value="${p}"]`, false);
  await t.clicar('form[data-form="serv"] button[type=submit]');
  check(`${pre}: serviço novo: cadastrado`, await aviso(/Serviço cadastrado/));
  await fechado();
  db = await t.banco();
  const combo = db.servicos.find(s => s.nome === 'Combo teste');
  const hid = db.servicos.find(s => s.nome === 'Hidratação');
  check(`${pre}: serviço novo: só o Lucas faz`, hid && M.profissional(db, 'p1').servicos.includes(hid.id) && !M.profissional(db, 'p2').servicos.includes(hid.id));
  await abrirAgendar();
  check(`${pre} → agendar: o preço digitado aparece para o cliente (R$ 50,00)`, /R\$\s?50,00/.test(await c.texto('.ag-serv[data-id="s2"]')), await c.texto('.ag-serv[data-id="s2"]'));
  const txtCombo = await c.texto(`.ag-serv[data-id="${combo.id}"]`);
  check(`${pre} → agendar: o combo novo, com o preço`, /Combo teste/.test(txtCombo) && /R\$\s?70,00/.test(txtCombo), txtCombo);
  check(`${pre} → agendar: serviço sem preço: "Valor definido pela barbearia"`, /Valor definido pela barbearia/i.test(await c.texto(`.ag-serv[data-id="${hid.id}"]`)) &&
    /Valor definido pela barbearia/i.test(await c.texto('.ag-serv[data-id="s1"]')));
  await c.clicar(`.ag-serv[data-id="${hid.id}"]`);
  await continuar();
  await etapa('profissional');
  const pc = await cli.$$eval('.ag-prof', l => l.map(e => e.getAttribute('data-id')));
  check(`${pre} → agendar: para a hidratação, só o Lucas (e "qualquer")`, pc.join() === 'qualquer,p1', pc.join());

  // Profissionais: novo, com horário próprio e folga; depois inativo
  await aba('profissionais');
  await t.clicar('[data-acao="prof-editar"][data-id=""]');
  await dialogo();
  await t.digitar('#pn-p-nome', 'Bruno Teste');
  await t.digitar('#pn-p-esp', 'Degradê, Navalhado');
  await page.$$eval('.pn-cor', l => l[3].click());
  for (const s of ['s3', 's4', 's5', hid.id]) await t.marcar(`input[name="servicos"][value="${s}"]`, false);
  await t.marcar('input[name="proprio"]');
  await t.definir('#pn-p-ent', '13:00');
  await t.definir('#pn-p-sai', '12:00');
  await t.clicar('form[data-form="prof"] button[type=submit]');
  check(`${pre}: profissional: confere o horário (saída antes da entrada)`, await erroNaJanela(/saída/));
  await t.definir('#pn-p-sai', '19:00');
  await t.marcar('input[name="folgas"][value="3"]');
  await t.clicar('form[data-form="prof"] button[type=submit]');
  check(`${pre}: profissional: cadastrado`, await aviso(/Profissional cadastrado/));
  await fechado();
  const bruno = (await t.banco()).profissionais.find(p => p.nome === 'Bruno Teste');
  check(`${pre}: profissional: 13:00–19:00, folga na quarta e sem a marca de exemplo`, bruno && bruno.horarios && JSON.stringify(bruno.horarios[5]) === '[[780,1140]]' &&
    bruno.folgas.join() === '3' && bruno.exemplo === false, JSON.stringify(bruno));
  await ateOsHorarios('s2', bruno.id, null);
  await irAoMes(QUA);
  check(`${pre} → agendar: a folga do novo profissional (quarta) fica bloqueada`, (await cli.$eval(`.ag-dia[data-data="${QUA}"]`, e => e.getAttribute('aria-disabled'))) === 'true');
  await irAoMes(D);
  await c.clicar(`.ag-dia[data-data="${D}"]`);
  await etapa('horario');
  const hb = await livresCli();
  check(`${pre} → agendar: os horários do novo profissional começam às 13:00`, hb[0] === 780, hb.slice(0, 3).join());
  await t.clicar(`[data-acao="prof-editar"][data-id="${bruno.id}"]`);
  await dialogo();
  await t.marcar('input[name="ativo"]', false);
  await t.clicar('form[data-form="prof"] button[type=submit]');
  await aviso(/Profissional/);
  await fechado();
  await abrirAgendar();
  await c.clicar('.ag-serv[data-id="s2"]');
  await continuar();
  await etapa('profissional');
  check(`${pre} → agendar: profissional inativo some`, (await c.qtd(`.ag-prof[data-id="${bruno.id}"]`)) === 0 && (await c.qtd('.ag-prof')) >= 3);

  // Funcionamento: sábado até 14:00, feriado e data especial
  await aba('funcionamento');
  await t.definir('input[name="fecha-6"]', '14:00');
  await t.definir('input[name="pausaIni-5"]', '18:00');
  await t.definir('input[name="pausaFim-5"]', '17:00');
  await t.clicar('form[data-form="funcionamento"] button[type=submit]');
  check(`${pre}: funcionamento: pausa errada avisa`, await erroNaJanela(/pausa/));
  await t.definir('input[name="pausaIni-5"]', '');
  await t.definir('input[name="pausaFim-5"]', '');
  await t.clicar('form[data-form="funcionamento"] button[type=submit]');
  check(`${pre}: funcionamento: salvo`, await aviso(/Funcionamento salvo/));
  check(`${pre}: funcionamento: sábado 09:00–14:00 gravado`, JSON.stringify((await t.banco()).config.funcionamento['6']) === '[[540,840]]');
  await t.definir('#pn-fe-data', FER);
  await t.digitar('#pn-fe-nome', 'Feriado municipal teste');
  await t.clicar('form[data-form="feriado"] button[type=submit]');
  check(`${pre}: feriado: adicionado`, await aviso(/Feriado adicionado/));
  await t.definir('#pn-es-data', ESP);
  await t.digitar('#pn-es-nome', 'Horário reduzido');
  await t.definir('#pn-es-a', '09:00');
  await t.definir('#pn-es-f', '12:00');
  await t.clicar('form[data-form="especial"] button[type=submit]');
  check(`${pre}: data especial: salva`, await aviso(/Data especial salva/));
  const listas = await t.texto('.pn-func-listas');
  check(`${pre}: feriado, data especial e bloqueio na lista`, /Feriado municipal teste/.test(listas) && /Horário reduzido/.test(listas) && /Dentista/.test(listas));
  await ateOsHorarios('s2', 'p1', null);
  await irAoMes(FER);
  const rotFer = await cli.$eval(`.ag-dia[data-data="${FER}"]`, e => [e.getAttribute('aria-disabled'), e.getAttribute('aria-label')]);
  check(`${pre} → agendar: o feriado novo fica bloqueado, com o nome`, rotFer[0] === 'true' && /Feriado municipal teste/.test(rotFer[1]), rotFer.join(' '));
  await irAoMes(SAB);
  await c.clicar(`.ag-dia[data-data="${SAB}"]`);
  await etapa('horario');
  check(`${pre} → agendar: sábado termina às 14:00 (último início 13:30)`, Math.max(...(await todasAsHoras())) === 810, (await todasAsHoras()).join());
  await cli.goBack();
  await etapa('data');
  await irAoMes(ESP);
  await c.clicar(`.ag-dia[data-data="${ESP}"]`);
  await etapa('horario');
  const he = await todasAsHoras();
  check(`${pre} → agendar: data especial das 09:00 às 12:00 (último início 11:30)`, Math.min(...he) === 540 && Math.max(...he) === 690, he.join());
  await t.clicar(`[data-acao="feriado-remover"][data-data="${FER}"]`);
  check(`${pre}: feriado: removido`, await aviso(/Feriado removido/));

  // Visões: dia (com filtros), semana e mês
  await irDia(passado.data);
  await t.escolher('#pn-f-prof', passado.profissional);
  check(`${pre}: filtro por profissional: uma coluna só`, (await t.qtd('.pn-prof-col')) === 1);
  await t.escolher('#pn-f-status', 'concluido');
  const sts = await page.$$eval('button.pn-item', l => l.map(e => e.className));
  check(`${pre}: filtro por situação: só concluídos`, sts.length > 0 && sts.every(cl => /pn-st-concluido/.test(cl)), sts.join('|'));
  await t.escolher('#pn-f-prof', '');
  await t.escolher('#pn-f-status', '');
  await t.clicar('[data-acao="visao"][data-v="semana"]');
  check(`${pre}: semana: 7 dias`, (await t.qtd('.pn-sem-dia')) === 7);
  const sem1 = await t.texto('#pn-periodo');
  await t.clicar('[data-acao="navegar"][data-d="1"]');
  const seg = M.somarDias(M.inicioDaSemana(passado.data), 7);
  const sem2 = await t.texto('#pn-periodo');
  check(`${pre}: semana: a seta vai para a semana seguinte`, sem2 !== sem1 && sem2.includes(`${Number(seg.slice(8))} `), `${sem1} → ${sem2}`);
  await t.clicar('[data-acao="visao"][data-v="mes"]');
  const [ano, mes] = seg.split('-').map(Number);
  check(`${pre}: mês: todos os dias do mês`, (await t.qtd('.pn-mes-dia')) === new Date(Date.UTC(ano, mes, 0)).getUTCDate(), await t.qtd('.pn-mes-dia'));
  await t.clicar(`.pn-mes-dia[data-data="${seg}"]`);
  check(`${pre}: mês: tocar no dia abre a visão do dia`, (await t.qtd('[data-acao="visao"][data-v="dia"][aria-pressed="true"]')) === 1 &&
    (await t.texto('#pn-periodo')).includes(`${Number(seg.slice(8))} de ${M.MESES[mes - 1]}`), await t.texto('#pn-periodo'));
  await t.clicar('[data-acao="navegar"][data-d="1"]');
  const amanha = M.somarDias(seg, 1);
  check(`${pre}: dia: a seta vai para o dia seguinte`, (await t.texto('#pn-periodo')).includes(`${Number(amanha.slice(8))} de ${M.MESES[Number(amanha.slice(5, 7)) - 1]}`));
  await t.clicar('[data-acao="navegar"][data-d="0"]');
  check(`${pre}: dia: "Hoje" volta para hoje`, (await t.texto('#pn-periodo')).includes(`${Number(agora.data.slice(8))} de ${M.MESES[Number(agora.data.slice(5, 7)) - 1]}`));

  // Clientes
  await aba('clientes');
  await t.digitar('#pn-busca', 'teste painel');
  check(`${pre}: clientes: busca pelo nome`, (await t.qtd('.pn-cli')) === 1 && /Cliente Teste Painel/.test(await t.texto('.pn-clis')));
  await t.digitar('#pn-busca', '99887');
  check(`${pre}: clientes: busca pelo WhatsApp`, (await t.qtd('.pn-cli')) === 1);
  await t.clicar('.pn-cli');
  await dialogo();
  check(`${pre}: clientes: histórico do cliente`, /Histórico/.test(await t.texto('#pn-dialogo')) && (await t.qtd('.pn-cli-ag')) >= 1);
  await t.clicar('.pn-cli-ag');
  check(`${pre}: clientes: do histórico abre o agendamento`, await t.esperar(() => /Código/.test(document.querySelector('#pn-dialogo').innerText)));
  await page.keyboard.press('Escape');
  await fechado();

  // Recarregar mantém; restaurar volta ao exemplo
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.pn-h1');
  db = await t.banco();
  check(`${pre}: recarregar mantém as mudanças (agendamento, preço e profissional)`, db.agendamentos.some(a => a.cliente.nome === 'Cliente Teste Painel') &&
    M.servico(db, 's2').preco === 50 && db.profissionais.some(p => p.nome === 'Bruno Teste'));
  await t.clicar('#pn-restaurar');
  await dialogo();
  await t.clicar('[data-acao="restaurar-sim"]');
  check(`${pre}: restaurar: aviso`, await aviso(/Exemplo restaurado/));
  db = await t.banco();
  check(`${pre}: restaurar: volta ao exemplo (sem os testes, sem preço) e sem a marca de mudado`, !db.agendamentos.some(a => /Cliente (Teste Painel|Online)/.test(a.cliente.nome)) &&
    M.servico(db, 's2').preco === null && !db.profissionais.some(p => p.nome === 'Bruno Teste') && db.alterado === false);

  const vazou = [...v.reqs, ...vc.reqs].filter(r => DIGITADOS.test(r));
  check(`${pre}: nenhuma requisição levou os dados digitados`, !vazou.length, vazou.join('\n'));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length && !vc.erros.length, [...v.erros, ...vc.erros].join('\n'));
  await ctx.close();
}

// ─── 3. Painel no celular: cada aba sem rolagem lateral ───────────────────────
async function painelNoCelular(browser, url) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
  const v = await vigiar(page, 'painel (celular)');
  const t = ferramentas(page);
  await page.goto(`${url}/painel`, { waitUntil: 'load' });
  await page.waitForSelector('.pn-kpi');
  const ruins = [];
  for (const a of ['inicio', 'agenda', 'clientes', 'profissionais', 'servicos', 'funcionamento']) {
    await page.evaluate(x => { location.hash = x; }, a);
    await t.esperar(x => document.body.getAttribute('data-aba') === x, a);
    if (!(await t.semRolagem())) ruins.push(a);
  }
  for (const vis of ['semana', 'mes']) {
    await page.evaluate(() => { location.hash = 'agenda'; });
    await t.esperar(() => document.body.getAttribute('data-aba') === 'agenda');
    await t.clicar(`[data-acao="visao"][data-v="${vis}"]`);
    if (!(await t.semRolagem())) ruins.push(`agenda (${vis})`);
  }
  await t.clicar('.pn-cab [data-acao="novo"]');
  await page.waitForSelector('#pn-dialogo[open]');
  const janela = await page.$eval('#pn-dialogo', e => e.getBoundingClientRect().width <= window.innerWidth && e.scrollWidth <= e.clientWidth + 1);
  check('painel (celular): todas as abas e visões sem rolagem lateral', !ruins.length, ruins.join(', '));
  check('painel (celular): a janela de novo agendamento cabe na tela', janela);
  check('painel (celular): sem erros no console', !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── A conferência do sistema (src/site/qa.js) percorre o agendamento da barbearia ─
// A mesma rotina que a conferência no navegador usa para dar a nota do site (no celular, como ela).
async function conferenciaDoSistema(browser, url) {
  const pre = 'conferência do sistema';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  await page.goto(`${url}/agendar`, { waitUntil: 'load' });
  let erro = '';
  try { await qa.percorrerAgendamento(page); } catch (e) { erro = e.message || String(e); }
  const db = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), `gbl-agenda:${SLUG}`);
  const feito = db && db.agendamentos.find(a => a.cliente && a.cliente.nome === 'Teste da Conferência');
  check(`${pre}: agenda as 7 etapas até "confirmado com sucesso"`, !erro && feito && feito.status === 'confirmado', erro || JSON.stringify(feito));
  check(`${pre}: sem erros no console`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

(async () => {
  const inicio = Date.now();
  const srv = await subirServidor();
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM, headless: true, protocolTimeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  try {
    await agendamento(browser, srv.url, { nome: 'celular', largura: 360, altura: 780 });
    await agendamento(browser, srv.url, { nome: 'computador', largura: 1280, altura: 900 });
    await painel(browser, srv.url);
    await painelNoCelular(browser, srv.url);
    await conferenciaDoSistema(browser, srv.url);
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
