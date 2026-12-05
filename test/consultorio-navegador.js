/**
 * Teste no navegador da versão oficial do consultório (odontologia ativada pela GBL): npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Servidor de verdade com uma pasta de dados temporária; todos os nomes são fictícios. Confere:
 * - painel do consultório (computador): entrar com a senha; revisar os atendimentos (duração e tipo de confirmação, sem
 *   preço); cadastrar os profissionais (o CRO é conferido no servidor; a inicial sai sem o "Dra."); confirmar o horário
 *   e abrir a agenda;
 * - paciente no celular (360 px, com movimento reduzido): o atendimento que o consultório confirma ("Solicitação
 *   recebida. Aguardando confirmação do consultório.", gravado como aguardando, segurando o horário) e o confirmado na
 *   hora ("Seu agendamento foi confirmado!", só com o agendamento gravado no servidor); "Meus agendamentos"; as chaves
 *   da demonstração do mesmo consultório ficam intactas;
 * - o consultório confirma no painel (mensagem pronta e "Avisar pelo WhatsApp", que o próprio consultório envia) e o
 *   paciente vê "Confirmado"; outro paciente (computador) tem o pedido recusado: vê que o consultório não pôde
 *   confirmar, sem o motivo, e o horário fica livre de novo; no computador, o quadro do consultório ao lado da primeira
 *   etapa, só com texto (sem foto), com o responsável técnico e o monograma no logo;
 * - a tela de confirmação segue a situação de agora: depois da recusa, quem volta a ela vê "O consultório não pôde
 *   confirmar este horário" (sem a agenda do celular) e "Escolher outro horário" abre a data com o mesmo atendimento, o
 *   mesmo profissional e o nome já preenchido;
 * - duas abas (390 px) disputando o mesmo horário, nos dois tipos de confirmação: a segunda volta para a data e o
 *   horário com "acabou de ser ocupado" (o pedido que aguarda o consultório também segura o horário);
 * - internet que cai depois de o servidor gravar: nada de confirmação; "Tentar de novo" devolve o mesmo código; depois,
 *   o consultório cancela a consulta e a tela de confirmação mostra "Este agendamento foi cancelado";
 * - painel no celular: privacidade, entrar, todas as abas e a resposta a um pedido;
 * - em tudo: sem rolagem lateral, sem erro no console, sem bloqueio da política de segurança, sem texto de
 *   demonstração, sem preço e sem "barbearia"; o CRO do rodapé não quebra no meio.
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
const SLUG = 'clinica-oficial-nav-abc123';
const LEAD = 'teste-consultorio-oficial';
// O responsável técnico (fictício), digitado como a GBL digitaria
const RT = { responsavel: 'Helena Prado Costa', cro: 'mg 23456' };
const FUSO = 'America/Sao_Paulo';
const HOJE = M.agoraNoFuso(FUSO).data;
const ANO = Number(HOJE.slice(0, 4));
const FERIADOS = new Set([...M.feriadosNacionais(ANO), ...M.feriadosNacionais(ANO + 1)].map(f => f.data));
const diaLivre = (d) => { while (FERIADOS.has(d)) d = M.somarDias(d, 1); return d; };
const D1 = diaLivre(M.somarDias(HOJE, 2));
const D2 = diaLivre(M.somarDias(D1, 1));
const D3 = diaLivre(M.somarDias(D2, 1));
const DEMO = /demonstra|fictíci|de exemplo/i;
const RUINS = /barbearia|barbeiro|R\$/i;
const PENDENTE = 'Solicitação recebida. Aguardando confirmação do consultório.';
const CONFIRMADO = 'Seu agendamento foi confirmado!';

let BASE = '';
let ARQ = '';
const lerAgenda = () => JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const doDisco = (codigo) => lerAgenda().db.agendamentos.find(a => M.codigoTexto(a.codigo) === codigo);

// ─── Servidor de teste: o consultório ativado pela GBL ───────────────────────
async function subirServidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'consultorio-navegador-'));
  const projeto = pj.conferir(copia(fx.PROJETO_CLINICA), fx.CLINICA, { totalFotos: 0 }).projeto;
  const lead = {
    ...copia(fx.CLINICA), id: LEAD,
    previa: { versao: 2, slug: SLUG, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() }
  };
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([lead]));
  const port = 5400 + Math.floor(Math.random() * 150);
  BASE = `http://127.0.0.1:${port}`;
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('RAILWAY_')) delete env[k];
  const limites = { agendar: [600000, 500], consultar: [600000, 500], entrar: [900000, 100], alterar: [600000, 500], leitura: [60000, 9000], paginas: [60000, 9000], painel: [60000, 9000] };
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...env, ANTHROPIC_API_KEY: '', PORT: String(port), DATA_DIR: dataDir, PREVIA_URL: BASE, ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1',
      AGENDA_LIMITES: JSON.stringify(limites) },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const parar = async () => {
    if (app.exitCode === null) await new Promise(res => { app.once('exit', res); app.kill(); });
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('o servidor não subiu')), 20000);
    app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
    app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });
  // A GBL entra no sistema e ativa a versão oficial com o responsável técnico (a senha inicial aparece uma vez só)
  const json = { 'Content-Type': 'application/json', Origin: BASE };
  const login = await fetch(`${BASE}/api/login`, { method: 'POST', headers: json, body: JSON.stringify({ password: 'senha-de-teste' }) });
  const cookieGbl = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const r = await (await fetch(`${BASE}/api/leads/${LEAD}/oficial/ativar`, { method: 'POST', headers: { ...json, Cookie: cookieGbl }, body: JSON.stringify({ consultorio: RT }) })).json();
  if (!r.ficha || !r.ficha.oficial || !r.senha) { await parar(); throw new Error(`a ativação falhou: ${JSON.stringify(r).slice(0, 300)}`); }
  const codigo = r.ficha.oficial.codigo;
  ARQ = path.join(dataDir, 'consultorios', codigo, 'agenda.json');
  return {
    codigo, senha: r.senha, parar,
    ficha: async () => (await fetch(`${BASE}/api/leads/${LEAD}/oficial`, { headers: { Cookie: cookieGbl } })).json()
  };
}

// ─── Ajudantes do navegador ──────────────────────────────────────────────────
/**
 * Registra erros do console, bloqueios da política de segurança, arquivos que não abriram e falhas de rede.
 * As respostas de erro da API (409 do horário ocupado, 422 do CRO inválido) fazem parte do fluxo e ficam de fora;
 * páginas, estilos, scripts e fontes com erro entram.
 */
async function vigiar(page, nome) {
  const v = { erros: [], ignorarFalha: null };
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('pageerror', e => v.erros.push(`${nome}: erro na página: ${e.message || e}`));
  page.on('console', m => {
    if (!/^(error|warn|warning)$/.test(m.type()) || /Failed to load resource: the server responded with a status of/.test(m.text())) return;
    if (v.ignorarFalha && /net::ERR_INTERNET_DISCONNECTED/.test(m.text())) return;
    v.erros.push(`${nome}: ${m.type()}: ${m.text()}`);
  });
  page.on('response', r => { if (r.status() >= 400 && !/\/api\//.test(r.url()) && !/[?&]erro=/.test(r.url())) v.erros.push(`${nome}: ${r.status()} ${r.url()}`); });
  page.on('requestfailed', r => {
    if (/^(blob|data|about):/.test(r.url()) || (v.ignorarFalha && v.ignorarFalha.test(r.url()))) return;
    v.erros.push(`${nome}: falhou ${r.url()} ${(r.failure() || {}).errorText || ''}`);
  });
  try { await (await page.createCDPSession()).send('Page.setDownloadBehavior', { behavior: 'deny' }); } catch (e) { /* sem download de verdade */ }
  return v;
}

function ferramentas(page) {
  const t = {};
  t.texto = (sel) => page.$eval(sel, e => e.innerText).catch(() => '');
  t.qtd = (sel) => page.$$eval(sel, l => l.length);
  t.existe = async (sel) => Boolean(await page.$(sel));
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
  t.esperar = (fn, arg, ms = 8000) => page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg).then(() => true, () => false);
  t.semRolagem = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  t.etapa = (id) => t.esperar(x => document.body.getAttribute('data-etapa') === x, id);
  t.titulo = async () => (await t.texto('.ag-ok-tit')).replace(/\s+/g, ' ').trim();
  /** O CRO do rodapé numa linha só (não quebra entre a sigla e o número). */
  t.croInteiro = () => page.$eval('.of-rt .of-cro', e => e.getClientRects().length === 1 && e.textContent === 'CRO-MG 23456').catch(() => false);
  return t;
}

/** Os passos do agendamento do consultório (a data e o horário ficam na mesma tela). */
function passos(page, t, movel) {
  const p = {};
  p.continuar = () => t.clicar(movel ? '#ag-barra .ag-continuar' : '#ag-resumo .ag-continuar');
  p.dias = () => page.$$eval('.ag-dia[data-data]', l => l.map(e => ({ d: e.getAttribute('data-data'), off: e.getAttribute('aria-disabled') === 'true' })));
  p.horasLivres = () => page.$$eval('#ag-horas .ag-hora[data-acao="hora"]', l => l.map(e => Number(e.getAttribute('data-ini'))));
  p.ocupadas = () => page.$$eval('#ag-horas .ag-hora.is-ocupado', l => l.map(e => e.getAttribute('aria-label')));
  p.irAoMes = async (data) => {
    for (let i = 0; i < 3 && !(await t.existe(`.ag-dia[data-data="${data}"]`)); i++) {
      const primeiro = (await p.dias())[0].d;
      await t.clicar(`.ag-cal-nav[data-d="${data > primeiro ? 1 : -1}"]`);
    }
    return t.existe(`.ag-dia[data-data="${data}"]`);
  };
  /** Escolhe o dia: os horários dele aparecem logo abaixo do calendário. */
  p.escolherDia = async (d) => {
    await p.irAoMes(d);
    await t.clicar(`.ag-dia[data-data="${d}"]`);
    return t.esperar(x => { const e = document.querySelector('.ag-dia.is-sel'); return Boolean(e && e.getAttribute('data-data') === x && document.querySelector('#ag-horas')); }, d);
  };
  /** Do atendimento até a revisão (o horário precisa estar livre). Devolve os horários livres e os ocupados do dia. */
  p.ateRevisao = async ({ servico, prof, data, ini, nome, whats }, semRolagem = async () => {}) => {
    await t.clicar(`.ag-serv[data-id="${servico}"]`);
    await t.etapa('profissional');
    await t.clicar(`.ag-prof[data-id="${prof}"]`);
    await t.etapa('data');
    await p.escolherDia(data);
    await semRolagem('data e horário');
    const livres = await p.horasLivres();
    const ocupadas = await p.ocupadas();
    await t.clicar(`#ag-horas .ag-hora[data-ini="${ini}"]`);
    await t.etapa('dados');
    await t.digitar('#ag-nome', nome);
    await t.digitar('#ag-whats', whats);
    await semRolagem('dados');
    await p.continuar();
    await t.etapa('revisao');
    await semRolagem('revisão');
    return { livres, ocupadas };
  };
  return p;
}

/** "Meus agendamentos" deste aparelho. */
async function meusAgendamentos(page, t, srv) {
  await page.goto('about:blank');
  await page.goto(`${BASE}/s/${srv.codigo}/agendar#consultar`, { waitUntil: 'load' });
  await page.waitForSelector('#ag-busca');
  return (id) => page.$eval(`.ag-meu[data-id="${id}"] .ag-pill`, e => e.textContent.trim()).catch(() => '');
}

// ─── 1. Painel do consultório: entrar e preparar a agenda ────────────────────
async function prepararPainel(browser, srv) {
  const pre = 'painel do consultório';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const P = { ctx, page, v, t, pre };
  P.dialogo = () => page.waitForSelector('#pn-dialogo[open]');
  P.fechado = () => t.esperar(() => !document.querySelector('#pn-dialogo').open);
  P.aviso = (re) => t.esperar(x => { const e = document.querySelector('#pn-toast'); return e && !e.hidden && new RegExp(x, 'i').test(e.innerText); }, re.source);
  P.aba = async (a) => { await t.clicar(`.pn-aba[data-aba="${a}"]`); await t.esperar(x => document.body.getAttribute('data-aba') === x, a); };

  await page.goto(`${BASE}/s/${srv.codigo}/painel`, { waitUntil: 'load' });
  const entrar = await t.texto('body');
  check(`${pre}: sem sessão, abre a página de entrar do consultório`, (await page.$eval('body', b => b.getAttribute('data-pagina'))) === 'entrar' && /Painel do consultório/i.test(entrar) &&
    !RUINS.test(entrar) && (await t.semRolagem()), entrar.slice(0, 200));
  await t.digitar('#of-senha', 'senha-errada-123');
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar('form.of-form button[type=submit]')]);
  check(`${pre}: senha errada avisa`, /Senha incorreta/.test(await t.texto('.ag-alerta')), await t.texto('main'));
  await t.digitar('#of-senha', srv.senha);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar('form.of-form button[type=submit]')]);
  await page.waitForSelector('.of-agenda');
  check(`${pre}: entrou: a agenda começa fechada, com os 3 itens que faltam e o botão de abrir desligado`, (await t.qtd('.of-agenda.is-fechada .of-pend li.is-falta')) === 3 &&
    (await page.$eval('[data-acao="agenda-abrir"]', b => b.disabled)) && /Abrir agenda para pacientes/.test(await t.texto('.of-agenda')), await t.texto('.of-agenda'));
  const inicio = await t.texto('#pn-conteudo');
  check(`${pre}: o que falta fala dos atendimentos e do tipo de confirmação, sem demonstração, preço ou "barbearia"`, /tipo de confirmação/.test(inicio) && !DEMO.test(inicio) && !RUINS.test(inicio),
    (inicio.match(DEMO) || inicio.match(RUINS) || [inicio.slice(0, 200)])[0]);

  // Atendimentos: vieram do site, desligados e "a revisar"
  await P.aba('servicos');
  check(`${pre}: atendimentos marcados "a revisar", com a explicação do consultório e sem preço`, (await t.qtd('.etq-rev')) >= 3 &&
    /confira a duração e o tipo de confirmação/.test(await t.texto('.of-aviso')) && !RUINS.test(await t.texto('#pn-conteudo')));
  const revisar = async (id, confirmacao) => {
    await t.clicar(`[data-acao="serv-editar"][data-id="${id}"]`);
    await P.dialogo();
    const janela = (await t.marcado('form[data-form="serv"] input[name="ativo"]')) && /Veio do site e está desligado\. Confira a duração e o tipo de confirmação/.test(await t.texto('#pn-dialogo')) &&
      !(await t.existe('#pn-s-preco')) && (await t.qtd('input[name="confirmacao"]')) === 2;
    await t.escolher('#pn-s-dur', 30);
    await t.marcar(`input[name="confirmacao"][value="${confirmacao}"]`);
    await t.clicar('form[data-form="serv"] button[type=submit]');
    const salvo = await P.aviso(/Atendimento atualizado/);
    await P.fechado();
    return janela && salvo;
  };
  check(`${pre}: atendimento "a revisar": abre com "Ativo" marcado, o aviso e a escolha da confirmação, sem preço; salvo como "confirmação na hora"`, await revisar('s1', 'automatica'));
  check(`${pre}: consulta de retorno salva como "o consultório confirma"`, await revisar('ret', 'consultorio'));
  let db = lerAgenda().db;
  const S = (id) => M.servico(db, id) || {};
  check(`${pre}: no servidor: os dois ativos, revisados, sem preço e cada um com o seu tipo de confirmação; os outros continuam desligados`,
    S('s1').ativo && !S('s1').revisar && S('s1').confirmacao === 'automatica' && S('s1').preco === null && S('s1').duracao === 30 &&
    S('ret').ativo && !S('ret').revisar && S('ret').confirmacao === 'consultorio' && S('s2').revisar === true && S('s2').ativo === false,
    JSON.stringify(db.servicos.map(s => [s.id, s.ativo, s.revisar, s.confirmacao, s.preco, s.duracao])));

  // Profissionais: o CRO é conferido no servidor
  await P.aba('profissionais');
  check(`${pre}: sem profissionais: pede para cadastrar quem atende`, /Nenhum profissional cadastrado/.test(await t.texto('#pn-conteudo')), (await t.texto('#pn-conteudo')).slice(0, 200));
  await t.clicar('[data-acao="prof-editar"][data-id=""]');
  await P.dialogo();
  await t.digitar('#pn-p-nome', 'Dra. Helena Prado Costa');
  await t.digitar('#pn-p-cro', 'abc');
  await t.clicar('form[data-form="prof"] button[type=submit]');
  const erroCro = await t.esperar(() => { const e = document.querySelector('#pn-form-erro'); return Boolean(e && !e.hidden && /Confira o CRO/.test(e.innerText)); });
  check(`${pre}: CRO inválido: o servidor recusa e a janela mostra o erro, sem fechar`, erroCro && (await page.$eval('#pn-dialogo', d => d.open)) && !lerAgenda().db.profissionais.length, await t.texto('#pn-form-erro'));
  await t.digitar('#pn-p-cro', 'mg 23456');
  await t.clicar('form[data-form="prof"] button[type=submit]');
  check(`${pre}: profissional cadastrado com o CRO corrigido`, await P.aviso(/Profissional cadastrado/));
  await P.fechado();
  await t.clicar('[data-acao="prof-editar"][data-id=""]');
  await P.dialogo();
  await t.digitar('#pn-p-nome', 'Dr. Rafael Nunes');
  await t.clicar('form[data-form="prof"] button[type=submit]');
  await P.aviso(/Profissional cadastrado/);
  await P.fechado();
  db = lerAgenda().db;
  const pH = db.profissionais.find(p => p.nome === 'Dra. Helena Prado Costa') || {};
  const pR = db.profissionais.find(p => p.nome === 'Dr. Rafael Nunes') || {};
  check(`${pre}: no servidor: CRO no formato do conselho, inicial sem o título e os dois fazendo os atendimentos ativos`, pH.cro === 'CRO-MG 23456' && pH.iniciais === 'H' &&
    !pR.cro && pR.iniciais === 'R' && ['s1', 'ret'].every(s => (pH.servicos || []).includes(s) && (pR.servicos || []).includes(s)),
    JSON.stringify(db.profissionais.map(p => [p.nome, p.cro, p.iniciais, p.servicos])));
  const avs = await page.$$eval('#pn-conteudo .ag-av', l => l.map(e => e.textContent.trim()));
  check(`${pre}: cartões dos profissionais: o CRO e as iniciais sem o título`, (await t.texto('#pn-conteudo')).includes('CRO-MG 23456') && avs.includes('H') && avs.includes('R') && !avs.includes('D'), avs.join());

  // Horário: veio do Google; o teste abre todos os dias, das 0h às 23h45 (não depende da hora em que roda)
  await P.aba('funcionamento');
  check(`${pre}: funcionamento: pede para conferir o horário do Google, sem a opção de vários atendimentos numa consulta`, /veio do Google/.test(await t.texto('#pn-conteudo')) &&
    !(await t.existe('input[name="multiplos"]')));
  for (let k = 0; k < 7; k++) {
    await t.marcar(`input[name="aberto-${k}"]`, true);
    await t.definir(`input[name="abre-${k}"]`, '00:00');
    await t.definir(`input[name="fecha-${k}"]`, '23:45');
    await t.definir(`input[name="pausaIni-${k}"]`, '');
    await t.definir(`input[name="pausaFim-${k}"]`, '');
  }
  await t.clicar('form[data-form="funcionamento"] button[type=submit]');
  check(`${pre}: funcionamento salvo`, await P.aviso(/Funcionamento salvo/));

  // Abrir a agenda
  await P.aba('inicio');
  check(`${pre}: lista completa: o botão de abrir liga`, (await t.qtd('.of-pend li.is-ok')) === 3 && !(await page.$eval('[data-acao="agenda-abrir"]', b => b.disabled)));
  await t.clicar('[data-acao="agenda-abrir"]');
  check(`${pre}: abrir a agenda: aviso e o cartão de agenda aberta`, (await P.aviso(/Agenda aberta/)) && (await t.esperar(() => Boolean(document.querySelector('.of-agenda.is-aberta')))));
  const f = await srv.ficha();
  check(`${pre}: quadro da GBL: agenda aberta pelo consultório, 2 atendimentos e 2 profissionais`, f.agendaAberta === true && f.eventos.some(e => e.tipo === 'agenda-aberta' && e.por === 'dono') &&
    f.contagens.servicosAtivos === 2 && f.contagens.profissionaisAtivos === 2, JSON.stringify(f.contagens));
  check(`${pre}: sem rolagem lateral`, await t.semRolagem());
  Object.assign(P, { pH: pH.id, pR: pR.id });
  return P;
}

// ─── O consultório responde a um pedido no painel ────────────────────────────
async function responder(P, srv, pedido, resposta, whats) {
  const { page, t } = P;
  const pre = `${P.pre}: ${resposta}`;
  await page.bringToFront();
  await page.goto('about:blank');
  await page.goto(`${BASE}/s/${srv.codigo}/painel#inicio`, { waitUntil: 'load' });
  await page.waitForSelector('.of-agenda');
  const sols = await page.$$eval('.pn-sol [data-acao="confirmar"]', l => l.map(b => b.getAttribute('data-id')));
  check(`${pre}: o pedido do paciente está em "Solicitações", com Confirmar e Recusar`, sols.includes(pedido.id) && (await t.existe(`.pn-sol [data-acao="recusar"][data-id="${pedido.id}"]`)), sols.join());
  if (resposta === 'confirmar') {
    await t.clicar(`.pn-sol [data-acao="confirmar"][data-id="${pedido.id}"]`);
  } else {
    await t.clicar(`.pn-sol [data-acao="recusar"][data-id="${pedido.id}"]`);
    await page.waitForSelector('#pn-dialogo[open] form[data-form="recusar"]');
    await t.digitar('#pn-motivo', 'Agenda cheia');
    await t.clicar('form[data-form="recusar"] button[type=submit]');
  }
  await page.waitForSelector('#pn-dialogo[open] .pn-msg');
  const msg = (await t.texto('#pn-dialogo .pn-msg p')).trim();
  const wa = await page.$eval('#pn-dialogo a[href^="https://wa.me/"]', a => ({ href: a.getAttribute('href'), alvo: a.getAttribute('target'), rel: a.getAttribute('rel'), txt: a.textContent.trim() })).catch(() => null);
  const texto = wa ? decodeURIComponent(wa.href.split('?text=')[1] || '') : '';
  if (resposta === 'confirmar') {
    check(`${pre}: mensagem pronta para o paciente ("sua consulta está confirmada", com o código)`, /^Olá, Paciente! Mensagem de /.test(msg) && /sua consulta está confirmada/.test(msg) && msg.includes(pedido.codigo), msg);
  } else {
    check(`${pre}: mensagem pronta ("não conseguimos confirmar", com o link para escolher outro horário e sem o motivo interno)`, /^Olá, Paciente! Mensagem de /.test(msg) && /não conseguimos confirmar/.test(msg) &&
      msg.includes(`${BASE}/s/${srv.codigo}/agendar`) && !msg.includes('Agenda cheia'), msg);
  }
  check(`${pre}: "Avisar pelo WhatsApp" abre o WhatsApp do consultório com a mensagem pronta (quem envia é o consultório)`, wa && wa.href.startsWith(`https://wa.me/55${whats}?text=`) &&
    texto === msg && wa.alvo === '_blank' && /noopener/.test(wa.rel) && /Avisar pelo WhatsApp/.test(wa.txt) && /O sistema não manda mensagem sozinho/.test(await t.texto('#pn-dialogo')) &&
    !DEMO.test(await t.texto('#pn-dialogo')), JSON.stringify(wa));
  await page.keyboard.press('Escape');
  await P.fechado();
  const x = doDisco(pedido.codigo) || {};
  if (resposta === 'confirmar') {
    check(`${pre}: no servidor: confirmado pelo consultório`, x.status === 'confirmado' && (x.historico || []).some(h => h.acao === 'confirmacao' && h.por === 'dono'), JSON.stringify(x.historico));
  } else {
    check(`${pre}: no servidor: recusado (cancelado, com o motivo só no histórico do consultório)`, x.status === 'cancelado' && x.recusado === true &&
      (x.historico || []).some(h => h.acao === 'recusado' && h.motivo === 'Agenda cheia'), JSON.stringify(x.historico));
  }
  check(`${pre}: o pedido sai de "Solicitações"`, !(await t.existe(`.pn-sol [data-acao="confirmar"][data-id="${pedido.id}"]`)));
}

// ─── 2. Paciente no celular: os dois tipos de confirmação ────────────────────
async function pacienteCelular(browser, srv, P) {
  const pre = 'paciente (celular, 360 px)';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const p = passos(page, t, true);
  const rolagem = [];
  const semRolagem = async (onde) => { if (!(await t.semRolagem())) rolagem.push(onde); };
  const WHATS = '31991110001';

  // A demonstração do mesmo consultório, aberta antes no mesmo aparelho: as chaves dela não podem mudar
  await page.goto(`${BASE}/p/${SLUG}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  const chavesDemo = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gbl-agenda')).sort().map(k => [k, localStorage.getItem(k)]));
  const demoAntes = await chavesDemo();

  await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  const cartoes = await page.$$eval('.ag-serv', l => l.map(b => ({ id: b.getAttribute('data-id'), selo: ((b.querySelector('.ag-conf') || {}).textContent || '').trim(), cons: Boolean(b.querySelector('.ag-conf.is-consultorio')) })));
  check(`${pre}: só os atendimentos revisados, cada um com o seu tipo de confirmação`, cartoes.map(c => c.id).join() === 's1,ret' && /Confirmação na hora/.test(cartoes[0].selo) && !cartoes[0].cons &&
    /O consultório confirma/.test(cartoes[1].selo) && cartoes[1].cons, JSON.stringify(cartoes));
  const corpo = await t.texto('body');
  check(`${pre}: sem texto de demonstração, sem preço e sem "barbearia"`, !DEMO.test(corpo) && !RUINS.test(corpo), (corpo.match(DEMO) || corpo.match(RUINS) || [''])[0]);
  check(`${pre}: rodapé com o responsável técnico, e o CRO não quebra no meio`, (await t.texto('.of-rt')).includes('Responsável técnico: Helena Prado Costa · CRO-MG 23456') && (await t.croInteiro()),
    await t.texto('.of-rt'));
  await semRolagem('atendimento');

  // Atendimento que o consultório confirma
  await t.clicar('.ag-serv[data-id="ret"]');
  await t.etapa('profissional');
  const profs = await page.$$eval('.ag-prof', l => l.map(e => `${e.getAttribute('data-id')}:${(e.querySelector('.ag-av') || {}).textContent || ''}`));
  check(`${pre}: profissionais: o primeiro disponível e os dois cadastrados, com as iniciais sem o título`, profs.join() === `qualquer:,${P.pH}:H,${P.pR}:R`, profs.join());
  await semRolagem('profissional');
  await t.clicar(`.ag-prof[data-id="${P.pH}"]`);
  await t.etapa('data');
  await p.escolherDia(D1);
  check(`${pre}: data e horário na mesma tela (o consultório abre o dia todo no teste)`, (await p.horasLivres()).includes(540));
  await semRolagem('data e horário');
  await t.clicar('#ag-horas .ag-hora[data-ini="540"]');
  await t.etapa('dados');
  check(`${pre}: seus dados: só nome e WhatsApp, sem observação`, (await t.existe('#ag-nome')) && (await t.existe('#ag-whats')) && !(await t.existe('#ag-obs')));
  await t.digitar('#ag-nome', 'Paciente Celular');
  await t.digitar('#ag-whats', WHATS);
  check(`${pre}: máscara do WhatsApp`, (await page.$eval('#ag-whats', e => e.value)) === '(31) 99111-0001');
  await semRolagem('dados');
  await p.continuar();
  await t.etapa('revisao');
  const rev = await t.texto('#ag-tela');
  check(`${pre}: revisão: atendimento, profissional, horário e paciente; avisa que o consultório confirma; sem valor`,
    ['Dra. Helena Prado Costa', 'Paciente Celular', '(31) 99111-0001', '09:00'].every(x => rev.includes(x)) && /O consultório confirma este atendimento/.test(rev) && !/R\$|Valor/.test(rev),
    rev.replace(/\n/g, ' | ').slice(0, 300));
  await semRolagem('revisão');
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  check(`${pre}: pedido: "${PENDENTE}"`, (await t.titulo()) === PENDENTE, await t.titulo());
  check(`${pre}: pedido: sem "Adicionar à agenda" (ainda não é consulta confirmada) e sem texto de demonstração`, !(await t.existe('[data-acao="ics"]')) && !DEMO.test(await t.texto('#ag-tela')));
  const codPedido = (await t.texto('.ag-codigo-txt')).trim();
  const pedido = doDisco(codPedido) || {};
  check(`${pre}: no servidor: o pedido gravado como aguardando o consultório`, /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(codPedido) && pedido.status === 'pendente' &&
    ((pedido.historico || [])[0] || {}).acao === 'solicitado' && (pedido.servicos || []).join() === 'ret' && pedido.profissional === P.pH && pedido.data === D1 && pedido.ini === 540 &&
    pedido.origem === 'site' && !(pedido.cliente || {}).obs, JSON.stringify(pedido));
  await semRolagem('pedido');

  // Atendimento confirmado na hora, com o mesmo profissional, no mesmo dia: o pedido segura o horário dele
  await t.clicar('[data-acao="novo"]');
  await t.etapa('servico');
  const { livres, ocupadas } = await p.ateRevisao({ servico: 's1', prof: P.pH, data: D1, ini: 600, nome: 'Paciente Celular', whats: WHATS }, semRolagem);
  check(`${pre}: o horário do pedido aguardando aparece ocupado para os outros atendimentos`, !livres.includes(540) && ocupadas.includes('09:00, ocupado'), ocupadas.slice(0, 4).join());
  check(`${pre}: revisão do atendimento na hora`, /Confirmação na hora/.test(await t.texto('#ag-tela')));
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  check(`${pre}: confirmado na hora: "${CONFIRMADO}"`, (await t.titulo()) === CONFIRMADO, await t.titulo());
  const codConf = (await t.texto('.ag-codigo-txt')).trim();
  const conf = doDisco(codConf) || {};
  check(`${pre}: a confirmação só aparece com o agendamento gravado no servidor`, conf.status === 'confirmado' && ((conf.historico || [])[0] || {}).acao === 'criado' && conf.data === D1 && conf.ini === 600 &&
    conf.profissional === P.pH && (conf.servicos || []).join() === 's1', JSON.stringify(conf));
  check(`${pre}: confirmação com o endereço, o código e "Adicionar à agenda"`, (await t.texto('#ag-tela')).includes('Avenida do Contorno') && (await t.existe('[data-acao="ics"]')) && !DEMO.test(await t.texto('#ag-tela')));
  await semRolagem('confirmado');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.ag-codigo-txt');
  check(`${pre}: recarregar mantém a confirmação (dados vindos do servidor)`, (await t.texto('.ag-codigo-txt')).trim() === codConf && (await t.titulo()) === CONFIRMADO);

  let pilula = await meusAgendamentos(page, t, srv);
  check(`${pre}: meus agendamentos: "Aguardando confirmação" e "Confirmado"`, (await pilula(pedido.id)) === 'Aguardando confirmação' && (await pilula(conf.id)) === 'Confirmado',
    `${await pilula(pedido.id)} / ${await pilula(conf.id)}`);
  await semRolagem('meus agendamentos');
  const meus = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), `gbl-oficial-meus:${srv.codigo}`);
  check(`${pre}: o aparelho guarda só o id, o código e a chave de cada agendamento`, meus.length === 2 && meus.every(m => Object.keys(m).sort().join() === 'chave,codigo,id' && /^[\w-]{32}$/.test(m.chave)),
    JSON.stringify(meus));
  check(`${pre}: as chaves da demonstração ficaram intactas`, demoAntes.length > 0 && JSON.stringify(await chavesDemo()) === JSON.stringify(demoAntes), demoAntes.map(x => x[0]).join());
  const mov = await page.evaluate(() => ({ trans: getComputedStyle(document.querySelector('.ag-meu')).transitionDuration, anims: document.getAnimations().length }));
  check(`${pre}: movimento reduzido: sem transições nem animações`, mov.trans === '0s' && mov.anims === 0, JSON.stringify(mov));

  // O consultório confirma o pedido no painel; o paciente vê "Confirmado"
  await responder(P, srv, { id: pedido.id, codigo: codPedido }, 'confirmar', WHATS);
  await page.bringToFront();
  pilula = await meusAgendamentos(page, t, srv);
  check(`${pre}: depois que o consultório confirma, o paciente vê "Confirmado"`, (await pilula(pedido.id)) === 'Confirmado', await pilula(pedido.id));
  await t.clicar(`.ag-meu[data-id="${pedido.id}"]`);
  await t.etapa('detalhe');
  const det = await t.texto('#ag-tela');
  check(`${pre}: o detalhe mostra a consulta confirmada, com o código`, det.includes(codPedido) && /Confirmado/.test(det) && !/Aguardando/.test(det), det.replace(/\n/g, ' | ').slice(0, 300));
  await semRolagem('detalhe');
  check(`${pre}: sem rolagem lateral em nenhuma tela`, !rolagem.length, rolagem.join(', '));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── 3. Paciente no computador: o consultório recusa o pedido ────────────────
async function pacienteComputador(browser, srv, P) {
  const pre = 'paciente (computador)';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const p = passos(page, t, false);
  const rolagem = [];
  const semRolagem = async (onde) => { if (!(await t.semRolagem())) rolagem.push(onde); };
  const WHATS = '31992220002';
  await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  await semRolagem('atendimento');
  // Ao lado da primeira etapa: o resumo e o quadro do consultório, só com texto (nenhuma foto), com o responsável técnico
  const quadro = await page.evaluate(() => {
    const q = document.querySelector('.od-agq');
    const cro = q && q.querySelector('.of-cro');
    return q ? { visivel: getComputedStyle(q).display !== 'none', foto: Boolean(q.querySelector('img, figure')), texto: q.innerText.replace(/\s+/g, ' '),
      croInteiro: Boolean(cro && cro.getClientRects().length === 1), logo: (document.querySelector('.ag-topo .logo-marca') || {}).className || '' } : null;
  });
  check(`${pre}: ao lado da primeira etapa, o quadro do consultório só com texto: nome, passos, endereço e o responsável técnico`,
    quadro && quadro.visivel && !quadro.foto && quadro.croInteiro && /Como agendar/i.test(quadro.texto) && quadro.texto.includes('Responsável técnico: Helena Prado Costa · CRO-MG 23456') &&
    /od-mono/.test(quadro.logo), JSON.stringify(quadro));
  await p.ateRevisao({ servico: 'ret', prof: P.pR, data: D2, ini: 540, nome: 'Paciente Computador', whats: WHATS }, semRolagem);
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  check(`${pre}: pedido: "${PENDENTE}"`, (await t.titulo()) === PENDENTE, await t.titulo());
  const codigo = (await t.texto('.ag-codigo-txt')).trim();
  const pedido = doDisco(codigo) || {};
  check(`${pre}: no servidor: aguardando o consultório`, pedido.status === 'pendente' && pedido.profissional === P.pR && pedido.data === D2, JSON.stringify(pedido));
  await semRolagem('pedido');

  await responder(P, srv, { id: pedido.id, codigo }, 'recusar', WHATS);
  await page.bringToFront();
  const pilula = await meusAgendamentos(page, t, srv);
  check(`${pre}: depois da recusa, o paciente vê "Cancelado"`, (await pilula(pedido.id)) === 'Cancelado', await pilula(pedido.id));
  await t.clicar(`.ag-meu[data-id="${pedido.id}"]`);
  await t.etapa('detalhe');
  check(`${pre}: o detalhe explica que o consultório não pôde confirmar, sem mostrar o motivo interno`, /O consultório não pôde confirmar este horário/.test(await t.texto('#ag-tela')) &&
    !(await page.content()).includes('Agenda cheia'));
  await semRolagem('detalhe');
  // Quem volta à tela de confirmação vê a situação de agora (não "confirmado" nem "aguardando")
  await page.goto('about:blank');
  await page.goto(`${BASE}/s/${srv.codigo}/agendar#confirmado`, { waitUntil: 'load' });
  await t.etapa('confirmado');
  const telaRec = await t.texto('#ag-tela');
  check(`${pre}: ao voltar, a tela de confirmação diz que o consultório não pôde confirmar, sem a agenda do celular e sem o motivo interno`,
    (await t.titulo()) === 'O consultório não pôde confirmar este horário' && !/foi confirmado|Aguardando confirmação do consultório/.test(telaRec) &&
    !(await t.existe('[data-acao="ics"]')) && telaRec.includes(codigo) && /Cancelado/.test(await t.texto('.ag-ok-aguarda')) && !(await page.content()).includes('Agenda cheia'),
    telaRec.replace(/\n/g, ' | ').slice(0, 300));
  await semRolagem('confirmação depois da recusa');
  // "Escolher outro horário": o mesmo atendimento e o mesmo profissional, direto na data; o horário recusado está livre de novo
  await t.clicar('[data-acao="outro-horario"]');
  await t.etapa('data');
  const escolha = await page.evaluate(() => {
    const k = Object.keys(sessionStorage).find(x => /-passo:/.test(x));
    const e = k ? JSON.parse(sessionStorage.getItem(k)) : {};
    return { servicos: (e.servicos || []).join(), profissional: e.profissional, nome: (e.cliente || {}).nome };
  });
  await p.escolherDia(D2);
  check(`${pre}: "Escolher outro horário" abre a data com o mesmo atendimento e o mesmo profissional, e o horário recusado está livre de novo`,
    escolha.servicos === 'ret' && escolha.profissional === P.pR && (await p.horasLivres()).includes(540), JSON.stringify(escolha));
  await t.clicar('#ag-horas .ag-hora[data-ini="540"]');
  await t.etapa('dados');
  check(`${pre}: o nome e o WhatsApp já vêm preenchidos`, (await page.$eval('#ag-nome', e => e.value)) === 'Paciente Computador' &&
    (await page.$eval('#ag-whats', e => e.value)).replace(/\D/g, '') === WHATS);
  check(`${pre}: sem rolagem lateral em nenhuma tela`, !rolagem.length, rolagem.join(', '));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── 4. Duas abas disputando o mesmo horário ─────────────────────────────────
async function duasAbas(browser, srv, caso) {
  const pre = `duas abas (${caso.rotulo})`;
  const abas = [];
  for (const [nome, whats] of caso.pacientes) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const v = await vigiar(page, `${pre} (${nome})`);
    const t = ferramentas(page);
    const p = passos(page, t, true);
    await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
    await page.waitForSelector('.ag-serv');
    await p.ateRevisao({ servico: caso.servico, prof: caso.prof, data: D3, ini: 600, nome, whats });
    abas.push({ ctx, page, v, t, p });
  }
  const [a, b] = abas;
  await a.t.clicar('#ag-confirmar');
  check(`${pre}: a primeira consegue ("${caso.titulo}")`, (await a.t.etapa('confirmado')) && (await a.t.titulo()) === caso.titulo, await a.t.titulo());
  await b.t.clicar('#ag-confirmar');
  const voltou = await b.t.etapa('data');
  const msg = await b.t.texto('#ag-tela');
  check(`${pre}: a segunda volta para a data e o horário com "acabou de ser ocupado"`, voltou && /acabou de ser ocupado/i.test(msg) && !(await b.t.existe('.ag-codigo-txt')), msg.replace(/\n/g, ' | ').slice(0, 200));
  check(`${pre}: o horário disputado aparece ocupado na segunda aba`, !(await b.p.horasLivres()).includes(600) && (await b.p.ocupadas()).includes('10:00, ocupado'));
  await b.t.clicar('#ag-horas .ag-hora[data-ini="660"]');
  await b.t.etapa('dados');
  check(`${pre}: os dados digitados continuam preenchidos`, (await b.page.$eval('#ag-nome', e => e.value)) === caso.pacientes[1][0]);
  await b.p.continuar();
  await b.t.etapa('revisao');
  await b.t.clicar('#ag-confirmar');
  check(`${pre}: a segunda consegue em outro horário`, (await b.t.etapa('confirmado')) && (await b.t.titulo()) === caso.titulo, await b.t.titulo());
  const no600 = lerAgenda().db.agendamentos.filter(x => x.data === D3 && x.ini === 600 && x.profissional === caso.prof && x.status !== 'cancelado');
  check(`${pre}: no servidor, um só no horário disputado (o da primeira aba, ${caso.status})`, no600.length === 1 && no600[0].cliente.nome === caso.pacientes[0][0] && no600[0].status === caso.status,
    JSON.stringify(no600.map(x => [x.cliente.nome, x.status])));
  check(`${pre}: sem rolagem lateral (390 px)`, (await a.t.semRolagem()) && (await b.t.semRolagem()));
  check(`${pre}: sem erros no console`, !a.v.erros.length && !b.v.erros.length, [...a.v.erros, ...b.v.erros].join('\n'));
  for (const x of abas) await x.ctx.close();
}

// ─── 5. A internet cai depois de o servidor gravar; depois, o consultório cancela ───
async function internetCaiu(browser, srv, P) {
  const pre = 'paciente (internet caiu)';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  v.ignorarFalha = /\/api\/agendamentos$/;
  const t = ferramentas(page);
  const p = passos(page, t, true);
  await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  await p.ateRevisao({ servico: 's1', prof: P.pH, data: D2, ini: 840, nome: 'Paciente Rede', whats: '31994440001' });
  // O pedido chega ao servidor (que grava), mas a resposta se perde no caminho
  await page.setRequestInterception(true);
  let perdido = null;
  page.on('request', (req) => {
    if (!perdido && req.method() === 'POST' && /\/api\/agendamentos$/.test(req.url())) {
      perdido = (async () => {
        const r = await fetch(req.url(), { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: req.postData() });
        const j = await r.json();
        await req.abort('internetdisconnected');
        return { status: r.status, codigo: j.agendamento ? M.codigoTexto(j.agendamento.codigo) : '' };
      })();
      return;
    }
    req.continue().catch(() => {});
  });
  await t.clicar('#ag-confirmar');
  const avisou = await t.esperar(() => /sem conexão/i.test((document.querySelector('#ag-tela .ag-alerta') || {}).innerText || ''));
  const servidor = await perdido;
  check(`${pre}: o servidor gravou, mas a tela não confirma (avisa e oferece "Tentar de novo")`, avisou && servidor.status === 201 && (await page.$eval('body', b => b.getAttribute('data-etapa'))) === 'revisao' &&
    /Tentar de novo/.test(await t.texto('#ag-confirmar')) && !(await t.existe('.ag-codigo-txt')), JSON.stringify(servidor));
  await page.setRequestInterception(false);
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  const codigo = (await t.texto('.ag-codigo-txt')).trim();
  check(`${pre}: "Tentar de novo" devolve o mesmo agendamento (mesmo código), sem marcar duas vezes`, codigo === servidor.codigo && (await t.titulo()) === CONFIRMADO &&
    lerAgenda().db.agendamentos.filter(x => x.cliente.nome === 'Paciente Rede').length === 1, `${codigo} × ${servidor.codigo}`);

  // O consultório cancela a consulta (pelo painel, com a sessão dele); quem volta à confirmação vê o cancelamento
  const ag = doDisco(codigo) || {};
  const cancelou = await P.page.evaluate(async (url, id) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'cancelar', dados: { id, motivo: 'Imprevisto na agenda' } }) });
    return r.status;
  }, `${BASE}/s/${srv.codigo}/api/painel/acoes`, ag.id);
  const noDisco = doDisco(codigo) || {};
  check(`${pre}: no servidor: cancelado pelo consultório`, cancelou === 200 && noDisco.status === 'cancelado' && (noDisco.historico || []).some(h => h.acao === 'cancelado' && h.por === 'dono'),
    `${cancelou} ${noDisco.status}`);
  await page.goto('about:blank');
  await page.goto(`${BASE}/s/${srv.codigo}/agendar#confirmado`, { waitUntil: 'load' });
  await t.etapa('confirmado');
  const tela = await t.texto('#ag-tela');
  check(`${pre}: ao voltar, a tela de confirmação mostra o cancelamento pelo consultório, sem "confirmado" e sem a agenda do celular`,
    (await t.titulo()) === 'Este agendamento foi cancelado' && /Cancelado pelo consultório/.test(tela) && !/foi confirmado/.test(tela) &&
    !(await t.existe('[data-acao="ics"]')) && (await t.existe('[data-acao="outro-horario"]')) && tela.includes(codigo), tela.replace(/\n/g, ' | ').slice(0, 300));
  check(`${pre}: sem rolagem lateral (390 px)`, await t.semRolagem());
  check(`${pre}: sem erros no console (fora a falha de rede simulada)`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── 6. Painel no celular: privacidade, entrar, todas as abas e responder ────
async function painelCelular(browser, srv) {
  const pre = 'painel do consultório (celular, 360 px)';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  await page.goto(`${BASE}/s/${srv.codigo}/privacidade`, { waitUntil: 'load' });
  const priv = await t.texto('body');
  check(`${pre}: privacidade do consultório: só nome e WhatsApp, o responsável técnico e o CRO inteiro, sem rolagem lateral`, /seu nome e seu WhatsApp/.test(priv) &&
    priv.includes('Responsável técnico: Helena Prado Costa · CRO-MG 23456') && (await t.croInteiro()) && !RUINS.test(priv) && (await t.semRolagem()), priv.slice(0, 200));
  await page.goto(`${BASE}/s/${srv.codigo}/painel`, { waitUntil: 'load' });
  check(`${pre}: página de entrar sem rolagem lateral`, (await page.$eval('body', b => b.getAttribute('data-pagina'))) === 'entrar' && (await t.semRolagem()));
  await t.digitar('#of-senha', srv.senha);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar('form.of-form button[type=submit]')]);
  await page.waitForSelector('.of-agenda');
  // Os pedidos que aguardam: os dois do retorno das duas abas
  const sols = await page.$$eval('.pn-sol [data-acao="confirmar"]', l => l.map(b => b.getAttribute('data-id')));
  const pendentes = lerAgenda().db.agendamentos.filter(a => a.status === 'pendente').map(a => a.id);
  check(`${pre}: "Solicitações" com os pedidos que aguardam`, sols.length === 2 && pendentes.length === 2 && pendentes.every(id => sols.includes(id)), `${sols.join()} × ${pendentes.join()}`);
  await t.clicar(`.pn-sol [data-acao="confirmar"][data-id="${sols[0]}"]`);
  await page.waitForSelector('#pn-dialogo[open] .pn-msg');
  check(`${pre}: confirmar no celular: a janela cabe na tela, com a mensagem e "Avisar pelo WhatsApp"`, (await page.$eval('#pn-dialogo', e => e.getBoundingClientRect().width <= window.innerWidth && e.scrollWidth <= e.clientWidth + 1)) &&
    (await t.existe('#pn-dialogo a[href^="https://wa.me/55"]')) && (await t.semRolagem()));
  await page.keyboard.press('Escape');
  await t.esperar(() => !document.querySelector('#pn-dialogo').open);
  check(`${pre}: no servidor: confirmado`, (lerAgenda().db.agendamentos.find(a => a.id === sols[0]) || {}).status === 'confirmado');
  const ruins = [];
  for (const a of ['inicio', 'agenda', 'clientes', 'profissionais', 'servicos', 'funcionamento']) {
    await page.evaluate(x => { location.hash = x; }, a);
    await t.esperar(x => document.body.getAttribute('data-aba') === x, a);
    if (!(await t.semRolagem())) ruins.push(`${a}: rolagem lateral`);
    const txt = await t.texto('#pn-conteudo');
    const achou = txt.match(RUINS) || txt.match(DEMO);
    if (achou) ruins.push(`${a}: ${achou[0]}`);
  }
  check(`${pre}: todas as abas sem rolagem lateral, sem demonstração, preço ou "barbearia"`, !ruins.length, ruins.join('; '));
  await page.evaluate(() => { location.hash = 'agenda'; });
  await t.esperar(() => document.body.getAttribute('data-aba') === 'agenda');
  const visoes = [];
  for (const vis of ['semana', 'mes', 'dia']) {
    if (!(await t.existe(`[data-acao="visao"][data-v="${vis}"]`))) { visoes.push(`${vis}: sem botão`); continue; }
    await t.clicar(`[data-acao="visao"][data-v="${vis}"]`);
    if (!(await t.semRolagem())) visoes.push(vis);
  }
  check(`${pre}: agenda do dia, da semana e do mês sem rolagem lateral`, !visoes.length, visoes.join(', '));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

(async () => {
  const inicio = Date.now();
  console.log(`Datas do teste: hoje ${HOJE}, agendamentos em ${D1}, ${D2} e ${D3}`);
  const srv = await subirServidor();
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM, headless: true, protocolTimeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  try {
    const P = await prepararPainel(browser, srv);
    await pacienteCelular(browser, srv, P);
    await pacienteComputador(browser, srv, P);
    await duasAbas(browser, srv, { rotulo: 'o consultório confirma', servico: 'ret', prof: P.pH, titulo: PENDENTE, status: 'pendente',
      pacientes: [['Paciente Aba Um', '31993330001'], ['Paciente Aba Dois', '31993330002']] });
    await duasAbas(browser, srv, { rotulo: 'confirmação na hora', servico: 's1', prof: P.pR, titulo: CONFIRMADO, status: 'confirmado',
      pacientes: [['Paciente Aba Tres', '31993330003'], ['Paciente Aba Quatro', '31993330004']] });
    await internetCaiu(browser, srv, P);
    await painelCelular(browser, srv);
    check(`${P.pre}: sem erros no console nem bloqueios da política de segurança`, !P.v.erros.length, P.v.erros.join('\n'));
    await P.ctx.close();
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
