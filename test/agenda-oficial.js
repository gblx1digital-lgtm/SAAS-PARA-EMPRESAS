/**
 * Testes da versão oficial do agendamento das barbearias (/s/<código>), com o servidor de verdade e uma pasta de
 * dados temporária. Sem internet, sem IA e sem WhatsApp de verdade:
 * - ativação: 404 antes de ativar (sem criar nada no disco), recusa quem não tem agenda (pizzaria), o consultório
 *   sem o responsável técnico e o CRO (a versão oficial dele é testada em test/consultorio-oficial.js) e quem não tem o site novo,
 *   ativar duas vezes dá 409, nada inventado (serviços desligados e "a revisar", sem equipe), senha só com scrypt;
 * - agenda fechada até a lista estar completa; login, sessão por barbearia, troca de senha derruba os outros aparelhos;
 * - agendamento: 20 pedidos ao mesmo tempo para o mesmo horário → só 1 confirma; 201 só com o agendamento gravado;
 *   a mesma chave de repetição devolve o mesmo agendamento; o mesmo WhatsApp não fica em dois horários; limite por
 *   cliente; consultar (errado dá sempre a mesma resposta), cancelar e remarcar com as regras da barbearia;
 * - a resposta pública não traz nome, WhatsApp, código nem motivo de bloqueio;
 * - segurança: origem de fora e pedido que não é JSON são recusados; limites de acesso por IP;
 * - gravação: falha → nada confirmado e o arquivo igual; arquivo danificado → conta em erro (nunca agenda vazia),
 *   a GBL restaura a última versão boa; cópia de segurança do dia;
 * - quadro da GBL: senha nova, suspender, reativar, abrir/fechar, endereço do site, empresa não pode ser apagada;
 * - .zip com o agendamento de verdade; a demonstração continua sem gravar nada; sem volume do Railway não ativa.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const M = require('../src/agenda/motor');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const lerJson = (arq) => JSON.parse(fs.readFileSync(arq, 'utf8'));

// ─── Empresas de teste ────────────────────────────────────────────────────────
const projetoB = pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 0 }).projeto;
const projetoP = pj.conferir(copia(fx.PROJETO_PIZZARIA), fx.PIZZARIA, { totalFotos: 0 }).projeto;
const projetoC = pj.conferir(copia(fx.PROJETO_CLINICA), fx.CLINICA, { totalFotos: 0 }).projeto;
function leadDe(base, projeto, id, slug) {
  const l = copia(base);
  l.id = id;
  if (projeto) {
    l.previa = { versao: 2, slug, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() };
  }
  return l;
}

// Datas dos agendamentos: a partir de depois de amanhã, sem feriado nacional (a barbearia abre todo dia no teste)
const FUSO = 'America/Sao_Paulo';
const HOJE = M.agoraNoFuso(FUSO).data;
const ANO = Number(HOJE.slice(0, 4));
const FERIADOS = new Set([...M.feriadosNacionais(ANO), ...M.feriadosNacionais(ANO + 1)].map(f => f.data));
const diaLivre = (d) => { while (FERIADOS.has(d)) d = M.somarDias(d, 1); return d; };
const D1 = diaLivre(M.somarDias(HOJE, 2));
const D2 = diaLivre(M.somarDias(D1, 1));
const D3 = diaLivre(M.somarDias(D2, 1));

// Horário do teste: todos os dias, das 0h às 23h45 (o resultado não depende da hora em que o teste roda)
const DIAS_ABERTOS = {};
for (let k = 0; k < 7; k++) DIAS_ABERTOS[k] = { aberto: true, abre: '00:00', fecha: '23:45', pausaIni: '', pausaFim: '' };
const FUNC = { dias: DIAS_ABERTOS, intervaloMin: 0, passoMin: 15, antecedenciaMin: 30, horizonteDias: 30, cancelamentoHoras: 2, multiplos: true, clienteCancela: true, clienteRemarca: true };

// ─── Navegador de mentira: cookies por aparelho, IP por pedido ────────────────
let BASE = '';
function aparelho() { return { cookies: new Map() }; }
function guardarCookies(ap, lista) {
  for (const sc of lista) {
    const [par, ...attrs] = sc.split(';');
    const i = par.indexOf('=');
    const nome = par.slice(0, i).trim();
    const valor = par.slice(i + 1).trim();
    const vencido = attrs.some(a => /^\s*max-age=0\s*$/i.test(a)) || attrs.some(a => /^\s*expires=/i.test(a) && Date.parse(a.split('=').slice(1).join('=')) < Date.now());
    if (vencido || !valor) ap.cookies.delete(nome); else ap.cookies.set(nome, valor);
  }
}
/**
 * Um pedido ao servidor. o: { corpo (objeto → JSON; texto → como está), tipo (Content-Type), form (formulário),
 * ap (aparelho com cookies), ip, origem (true = a do servidor; texto = outra; false = nenhuma), cabecalhos }.
 */
async function pedir(metodo, url, o = {}) {
  const h = { 'X-Forwarded-For': o.ip || '10.1.0.1', ...(o.cabecalhos || {}) };
  if (o.origem === undefined || o.origem === true) h.Origin = BASE; else if (typeof o.origem === 'string') h.Origin = o.origem;
  if (o.ap && o.ap.cookies.size) h.Cookie = [...o.ap.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  let body;
  if (o.form) { body = new URLSearchParams(o.form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  else if (o.corpo !== undefined) { body = typeof o.corpo === 'string' ? o.corpo : JSON.stringify(o.corpo); h['Content-Type'] = o.tipo || 'application/json'; }
  const r = await fetch(BASE + url, { method: metodo, headers: h, body, redirect: 'manual' });
  const setCookie = r.headers.getSetCookie();
  if (o.ap) guardarCookies(o.ap, setCookie);
  const texto = await r.text();
  let dados = null;
  try { dados = JSON.parse(texto); } catch (e) { /* página */ }
  return { status: r.status, texto, dados, local: r.headers.get('location') || '', setCookie, h: r.headers };
}
const get = (url, o) => pedir('GET', url, o);
const post = (url, corpo, o = {}) => pedir('POST', url, { ...o, corpo });
const dadosDaPagina = (html) => { const m = /<script type="application\/json" id="agenda-dados">([\s\S]*?)<\/script>/.exec(html); return m ? JSON.parse(m[1]) : null; };
let seqRep = 0;
const novaRepeticao = () => `rep-${Date.now().toString(36)}-${(++seqRep).toString(36)}-abcdefgh`.slice(0, 40);
const whats = (n) => `(43) 99${String(100 + Math.floor(n / 10000)).slice(-3)}-${String(n % 10000).padStart(4, '0')}`;

/** Lê os arquivos de um .zip sem compressão (como o kit.makeZip grava). */
function lerZip(buf) {
  const arquivos = {};
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const tam = buf.readUInt32LE(i + 18);
    const n = buf.readUInt16LE(i + 26);
    const x = buf.readUInt16LE(i + 28);
    const nome = buf.slice(i + 30, i + 30 + n).toString('utf8');
    const ini = i + 30 + n + x;
    arquivos[nome] = buf.slice(ini, ini + tam).toString('utf8');
    i = ini + tam;
  }
  return arquivos;
}

function subir(env) {
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let saida = '';
  app.stderr.on('data', d => { saida += String(d); });
  app.stdout.on('data', d => { saida += String(d); });
  const pronto = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`o servidor não subiu: ${saida.slice(-400)}`)), 20000);
    app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
    app.on('exit', c => { clearTimeout(t); reject(new Error(`servidor saiu (${c}): ${saida.slice(-400)}`)); });
  });
  return { app, pronto, saida: () => saida };
}
async function parar(app) { if (app.exitCode === null) await new Promise(r => { app.once('exit', r); app.kill(); }); }
function ambiente(extra) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('RAILWAY_')) delete env[k];
  return { ...env, ANTHROPIC_API_KEY: '', ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1', TRUST_PROXY: '1', ...extra };
}

// ─── O servidor principal ─────────────────────────────────────────────────────
async function principal() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agenda-oficial-'));
  const port = 4600 + Math.floor(Math.random() * 300);
  BASE = `http://127.0.0.1:${port}`;
  const barbA = leadDe(fx.BARBEARIA, projetoB, 'teste-a', 'barbearia-seu-zeca-a1b2c3');
  const barbB = leadDe({ ...fx.BARBEARIA, name: 'Barbearia Dois Irmãos', placeId: 'p-b' }, projetoB, 'teste-b', 'barbearia-dois-irmaos-d4e5f6');
  const semSite = leadDe({ ...fx.BARBEARIA, name: 'Barbearia Sem Site', placeId: 'p-s' }, null, 'teste-sem-site');
  const pizza = leadDe(fx.PIZZARIA, projetoP, 'teste-pizza', 'pizzaria-teste-g7h8i9');
  const clinica = leadDe(fx.CLINICA, projetoC, 'teste-clinica', 'clinica-sorriso-leve-j1k2l3');
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([barbA, barbB, semSite, pizza, clinica]));
  const limites = { agendar: [600000, 6], consultar: [600000, 5], entrar: [900000, 4], alterar: [600000, 40], leitura: [60000, 2000], paginas: [60000, 2000], painel: [60000, 2000] };
  const srv = subir(ambiente({ PORT: String(port), DATA_DIR: dataDir, PREVIA_URL: BASE, AGENDA_LIMITES: JSON.stringify(limites) }));
  const PASTA = path.join(dataDir, 'barbearias');
  try {
    await srv.pronto;

    // ─── 1. Antes de ativar ────────────────────────────────────────────────────
    let r = await get('/s/barbearia-nao-existe-ab12/agendar');
    check('antes de ativar: código que não existe dá 404 (página)', r.status === 404 && /não encontrada/i.test(r.texto), r.status);
    r = await get('/s/barbearia-nao-existe-ab12/api/agenda');
    check('antes de ativar: a API também dá 404', r.status === 404 && r.dados && r.dados.ok === false, r.status);
    r = await get('/s/..%2Fleads/agendar');
    const r2 = await get('/s/A_B/painel');
    check('código fora do formato dá 404', r.status === 404 && r2.status === 404, `${r.status} ${r2.status}`);
    check('antes de ativar: nenhuma pasta de barbearia no disco', !fs.existsSync(PASTA));

    const gbl = aparelho();
    r = await post('/api/login', { password: 'senha-de-teste' }, { ap: gbl });
    check('GBL entra no sistema', r.status === 200 && gbl.cookies.has('sites_sessao'), r.status);
    r = await get('/api/leads/teste-a/oficial', { ap: gbl });
    check('quadro da GBL: barbearia com o site novo pode ativar', r.status === 200 && r.dados && r.dados.existe === false && r.dados.podeAtivar === true && !r.dados.motivos.length, r.texto.slice(0, 200));
    r = await get('/api/leads/teste-pizza/oficial', { ap: gbl });
    check('quadro da GBL: pizzaria não tem versão oficial do agendamento', r.status === 200 && r.dados === null, r.texto.slice(0, 120));
    r = await post('/api/leads/teste-pizza/oficial/ativar', {}, { ap: gbl });
    check('ativar uma pizzaria dá 400', r.status === 400 && /barbearias/i.test(r.dados.error), r.texto.slice(0, 160));
    // O consultório tem o quadro próprio: só ativa com o responsável técnico e o CRO (test/consultorio-oficial.js)
    r = await get('/api/leads/teste-clinica', { ap: gbl });
    check('ficha do consultório: o quadro "Versão oficial" do consultório (nicho odontologia)', r.status === 200 && r.dados && r.dados.id === 'teste-clinica' &&
      r.dados.oficial && r.dados.oficial.existe === false && r.dados.oficial.nicho === 'odontologia', r.texto.slice(0, 160));
    r = await get('/api/leads/teste-clinica/oficial', { ap: gbl });
    check('quadro da GBL: o consultório pode ativar (com os dados do responsável técnico)', r.status === 200 && r.dados && r.dados.podeAtivar === true && r.dados.nicho === 'odontologia', r.texto.slice(0, 120));
    r = await post('/api/leads/teste-clinica/oficial/ativar', {}, { ap: gbl });
    check('ativar um consultório sem o responsável técnico e o CRO dá 400 (com os campos)', r.status === 400 && r.dados.campos && r.dados.campos.responsavel && r.dados.campos.cro && /responsável técnico/.test(r.dados.error), r.texto.slice(0, 160));
    r = await post('/api/leads/teste-sem-site/oficial/ativar', {}, { ap: gbl });
    check('ativar barbearia sem o site novo dá 400 (com o motivo)', r.status === 400 && /site novo/i.test(r.dados.error), r.texto.slice(0, 160));
    r = await post('/api/leads/teste-a/oficial/ativar', {}, { origem: false });
    check('ativar sem entrar no sistema da GBL dá 401', r.status === 401, r.status);
    check('as recusas não criam nada no disco', !fs.existsSync(PASTA) && !fs.existsSync(path.join(dataDir, 'consultorios')) &&
      !(lerJson(path.join(dataDir, 'leads.json')).find(l => l.id === 'teste-clinica') || {}).oficial);

    // ─── 2. Ativação ───────────────────────────────────────────────────────────
    r = await post('/api/leads/teste-a/oficial/ativar', {}, { ap: gbl });
    const senhaA = r.dados && r.dados.senha;
    const A = r.dados && r.dados.ficha && r.dados.ficha.oficial && r.dados.ficha.oficial.codigo;
    check('ativar: 200 com a senha inicial (12 letras e números, sem os que confundem) e o código', r.status === 200 && /^[A-HJ-NP-Za-km-np-z2-9]{12}$/.test(senhaA || '') &&
      /^barbearia-seu-zeca-[a-z0-9]{4}$/.test(A || ''), r.texto.slice(0, 200));
    const fichaA = r.dados.ficha.oficial;
    check('ativar: links completos do agendamento e do painel, agenda fechada e a lista do que falta', fichaA.urls.agendar === `${BASE}/s/${A}/agendar` && fichaA.urls.painel === `${BASE}/s/${A}/painel` &&
      fichaA.agendaAberta === false && fichaA.situacao === 'ativa' && fichaA.senhaInicial === true && fichaA.pendencias.length === 3 && fichaA.pendencias.every(p => !p.ok), JSON.stringify(fichaA).slice(0, 300));
    r = await post('/api/leads/teste-a/oficial/ativar', {}, { ap: gbl });
    check('ativar duas vezes dá 409', r.status === 409, r.status);
    const pastaA = path.join(PASTA, A);
    const arqAgendaA = path.join(pastaA, 'agenda.json');
    const contaA = lerJson(path.join(pastaA, 'conta.json'));
    check('ativação: conta, agenda, pasta das cópias e o segredo no volume', fs.existsSync(path.join(PASTA, '.segredo')) && fs.existsSync(arqAgendaA) && fs.statSync(path.join(pastaA, 'copias')).isDirectory() &&
      (fs.statSync(path.join(PASTA, '.segredo')).mode & 0o077) === 0);
    check('ativação: a senha só fica como scrypt (nunca o texto)', !fs.readFileSync(path.join(pastaA, 'conta.json'), 'utf8').includes(senhaA) && contaA.senha.hash && contaA.senha.sal &&
      contaA.senha.N === 32768 && contaA.senha.versao === 1 && contaA.agendaAberta === false && contaA.situacao === 'ativa');
    const agA0 = lerJson(arqAgendaA);
    check('ativação: nada inventado (serviços do site desligados e "a revisar", sem preço, sem equipe nem agendamentos)', agA0.db.servicos.length >= 3 &&
      agA0.db.servicos.every(s => s.ativo === false && s.revisar === true && s.preco === null && !s.precoExemplo && !s.exemplo) && agA0.db.profissionais.length === 0 &&
      agA0.db.agendamentos.length === 0 && agA0.db.config.horarioConfirmado === false && agA0.rev === 1, JSON.stringify(agA0.db.servicos[0]));
    check('ativação: o horário veio do Google (terça a sábado, 9h às 19h) e espera a confirmação do dono', JSON.stringify(agA0.db.config.funcionamento[2]) === '[[540,1140]]' &&
      !agA0.db.config.funcionamento[1].length && !agA0.db.config.funcionamento[0].length);
    check('ativação: feriados nacionais deste ano e do próximo', agA0.db.config.feriados.some(f => f.data === `${ANO}-12-25`) && agA0.db.config.feriados.some(f => f.data === `${ANO + 1}-01-01`));
    const leadsGravados = lerJson(path.join(dataDir, 'leads.json'));
    check('ativação: a ficha da empresa guarda o código', (leadsGravados.find(l => l.id === 'teste-a').oficial || {}).codigo === A);
    r = await post('/api/leads/teste-b/oficial/ativar', {}, { ap: gbl });
    const senhaB = r.dados && r.dados.senha;
    const B = r.dados && r.dados.ficha && r.dados.ficha.oficial && r.dados.ficha.oficial.codigo;
    check('outra barbearia ativa com outro código e outra senha', r.status === 200 && B && B !== A && /^barbearia-dois-irmaos-[a-z0-9]{4}$/.test(B) && senhaB !== senhaA, r.texto.slice(0, 160));

    // ─── 3. Agenda fechada ─────────────────────────────────────────────────────
    r = await get(`/s/${A}`);
    check('/s/<código> leva ao agendamento (sem site informado)', r.status === 302 && r.local === `/s/${A}/agendar`, `${r.status} ${r.local}`);
    r = await get(`/s/${A}/agendar`);
    check('agenda fechada: o cliente vê "em preparação" (sem o agendamento)', r.status === 200 && /Agendamento online em preparação/.test(r.texto) && !/oficial-agendar\.js/.test(r.texto), r.status);
    const csp = r.h.get('content-security-policy') || '';
    check('páginas /s/: política de segurança sem script em linha, fora do Google e sem guardar em cache', /script-src 'self'/.test(csp) && !/unsafe-inline/.test(csp) &&
      /noindex/.test(r.h.get('x-robots-tag') || '') && /no-store/.test(r.h.get('cache-control') || ''), csp.slice(0, 80));
    r = await get(`/s/${A}/api/agenda`);
    check('agenda fechada: a API dos horários dá 409', r.status === 409 && r.dados.fechada === true, r.status);
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s1'], data: D1, ini: 600, cliente: { nome: 'Teste', whats: whats(1) } }, repeticao: novaRepeticao() }, { ip: '10.19.0.1' });
    check('agenda fechada: agendar dá 409', r.status === 409 && r.dados.fechada === true, r.status);
    r = await get(`/s/${A}/painel`);
    check('painel sem sessão: página de entrar (formulário que funciona sem JavaScript)', r.status === 200 && /data-pagina="entrar"/.test(r.texto) && r.texto.includes(`action="/s/${A}/entrar"`) &&
      !/agenda-dados/.test(r.texto), r.status);
    const extras = await Promise.all([get(`/s/${A}/privacidade`), get(`/s/${A}/tema.css`), get(`/s/${A}/icone.svg`)]);
    check('privacidade, tema e ícone da barbearia abrem', extras[0].status === 200 && /Seus direitos/.test(extras[0].texto) && extras[1].status === 200 && /text\/css/.test(extras[1].h.get('content-type')) &&
      extras[2].status === 200 && /svg/.test(extras[2].h.get('content-type')), extras.map(x => x.status).join(','));
    check('privacidade e entrar: o nome com a preposição dele ("da Barbearia ...")', /Agendamento online da Barbearia Seu Zeca\./.test(extras[0].texto) && /horários da Barbearia Seu Zeca\./.test(r.texto), (extras[0].texto.match(/Agendamento online[^<]*/) || [''])[0]);

    // ─── 4. Entrar no painel ───────────────────────────────────────────────────
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: 'senha-errada-123' }, ip: '10.2.0.1' });
    check('senha errada: volta para a página de entrar com o aviso, sem cookie', r.status === 303 && r.local === `/s/${A}/painel?erro=senha` && !r.setCookie.some(c => c.startsWith('gbl_dono=')), `${r.status} ${r.local}`);
    r = await get(`/s/${A}/painel?erro=senha`);
    check('página de entrar mostra "Senha incorreta"', /Senha incorreta/.test(r.texto));
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaA }, ip: '10.2.0.2', origem: false });
    check('entrar sem a origem do site dá 403', r.status === 403, r.status);
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaA }, ip: '10.2.0.2', origem: 'https://golpe.example' });
    check('entrar a partir de outro site dá 403', r.status === 403, r.status);
    const donoA1 = aparelho();
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaA }, ap: donoA1, ip: '10.2.0.3' });
    const ck = r.setCookie.find(c => c.startsWith('gbl_dono=')) || '';
    check('senha certa: entra no painel com cookie HttpOnly, SameSite=Lax, só no caminho da barbearia, por 30 dias', r.status === 303 && r.local === `/s/${A}/painel` &&
      /HttpOnly/i.test(ck) && /SameSite=Lax/i.test(ck) && ck.includes(`Path=/s/${A}`) && /Max-Age=2592000/.test(ck) && ck.startsWith(`gbl_dono=${A}.1.`), ck);
    r = await get(`/s/${A}/painel`, { ap: donoA1 });
    check('painel do dono abre com os dados reais (sem faixa da GBL, com o botão de senha)', r.status === 200 && /data-pagina="painel"/.test(r.texto) && /oficial-painel\.js/.test(r.texto) &&
      !/of-faixa-gbl/.test(r.texto) && /id="pn-senha"/.test(r.texto) && (dadosDaPagina(r.texto) || {}).oficial === true, r.status);
    r = await get(`/s/${A}/api/painel`);
    check('API do painel sem sessão dá 401', r.status === 401 && r.dados.sessao === false, r.status);
    r = await get(`/s/${A}/api/painel`, { ap: donoA1 });
    const revA = r.dados && r.dados.rev;
    check('API do painel com sessão: dados e a lista do que falta para abrir', r.status === 200 && r.dados.db && r.dados.conta.pendencias.length === 3 && r.dados.conta.agendaAberta === false, r.status);
    r = await get(`/s/${A}/api/painel?rev=${revA}`, { ap: donoA1 });
    check('API do painel: sem mudança, não manda os dados de novo', r.status === 200 && r.dados.mudou === false && !r.dados.db, r.texto.slice(0, 100));
    const donoA2 = aparelho();
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaA }, ap: donoA2, ip: '10.2.0.4' });
    check('o dono entra também em outro aparelho', r.status === 303 && donoA2.cookies.has('gbl_dono'));

    // ─── 5. O dono prepara a agenda ────────────────────────────────────────────
    const acao = (ap, a, dados, o = {}) => post(`/s/${o.codigo || A}/api/painel/acoes`, { acao: a, dados }, { ap, ip: o.ip || '10.3.0.1' });
    r = await acao(donoA1, 'agenda-abrir', {});
    check('abrir a agenda antes da lista completa dá 422 (com o que falta)', r.status === 422 && r.dados.erros.length === 3, r.texto.slice(0, 200));
    r = await pedir('POST', `/s/${A}/api/painel/acoes`, { corpo: 'acao=servico', tipo: 'text/plain', ap: donoA1 });
    check('ação do painel que não é JSON dá 415', r.status === 415, r.status);
    r = await acao(donoA1, 'apagar-tudo', {});
    check('ação desconhecida dá 400', r.status === 400, r.status);
    r = await acao(null, 'servico', { id: 's1', nome: 'Degradê', duracao: 45, preco: '50,00', ativo: true });
    check('ação do painel sem sessão dá 401', r.status === 401, r.status);
    r = await acao(donoA1, 'servico', { id: 's1', nome: 'Degradê', duracao: 45, preco: '50,00', ativo: true });
    check('dono revisa o serviço: fica ativo, com preço, sem "a revisar"', r.status === 200 && r.dados.servico.ativo === true && r.dados.servico.preco === 50 && r.dados.servico.revisar === false, r.texto.slice(0, 200));
    r = await acao(donoA1, 'servico', { id: 's2', nome: 'Corte na tesoura', duracao: 30, preco: '', ativo: true });
    check('serviço sem preço fica ativo (o valor é combinado na barbearia)', r.status === 200 && r.dados.servico.preco === null && r.dados.servico.ativo === true, r.texto.slice(0, 200));
    r = await acao(donoA1, 'profissional', { id: '', nome: 'Carlos Lima', especialidades: 'Degradê', cor: 2, servicos: ['s1', 's2'], ativo: true });
    const pC = r.dados && r.dados.profissional && r.dados.profissional.id;
    r = await acao(donoA1, 'profissional', { id: '', nome: 'Diego Souza', cor: 3, servicos: ['s1', 's2'], ativo: true });
    const pD = r.dados && r.dados.profissional && r.dados.profissional.id;
    check('dono cadastra a equipe', Boolean(pC && pD && pC !== pD), `${pC} ${pD}`);
    r = await acao(donoA1, 'agenda-abrir', {});
    check('ainda falta confirmar o horário: 422', r.status === 422 && r.dados.erros.length === 1 && /horário/i.test(r.dados.erros[0]), r.texto.slice(0, 200));
    r = await acao(donoA1, 'funcionamento', FUNC);
    check('dono confirma o horário', r.status === 200 && r.dados.db.config.horarioConfirmado === true && r.dados.conta.pendencias.every(p => p.ok), r.texto.slice(0, 200));
    r = await get(`/s/${A}/agendar`);
    const r3 = await get(`/s/${A}/agendar`, { ap: donoA1 });
    check('antes de abrir: o cliente ainda vê "em preparação"; o dono testa o agendamento com o aviso', /em preparação/.test(r.texto) && /oficial-agendar\.js/.test(r3.texto) && /of-previa/.test(r3.texto));
    r = await acao(donoA1, 'agenda-abrir', {});
    check('lista completa: a agenda abre para os clientes', r.status === 200 && r.dados.conta.agendaAberta === true, r.texto.slice(0, 200));
    r = await get('/api/leads/teste-a/oficial', { ap: gbl });
    check('quadro da GBL: agenda aberta, tudo certo, e o evento no histórico', r.dados.agendaAberta === true && r.dados.pendencias.every(p => p.ok) &&
      r.dados.eventos.some(e => e.tipo === 'agenda-aberta' && e.por === 'dono') && r.dados.contagens.servicosAtivos === 2 && r.dados.contagens.profissionaisAtivos === 2, JSON.stringify(r.dados).slice(0, 300));
    check('as cópias de segurança do dia e da versão anterior existem', fs.readdirSync(path.join(pastaA, 'copias')).some(n => /^agenda-\d{4}-\d{2}-\d{2}\.json$/.test(n)) &&
      fs.existsSync(path.join(pastaA, 'agenda.anterior.json')));

    // ─── 6. Agendar ────────────────────────────────────────────────────────────
    r = await get(`/s/${A}/agendar`);
    const pg = dadosDaPagina(r.texto) || {};
    check('agenda aberta: página do agendamento com os serviços revisados e a equipe', r.status === 200 && /oficial-agendar\.js/.test(r.texto) && pg.oficial === true &&
      pg.api === `/s/${A}/api` && pg.base.servicos.map(s => s.id).join(',') === 's1,s2' && pg.base.profissionais.length === 2, r.status);
    r = await get(`/s/${A}/api/agenda`);
    check('API dos horários: abre, com a revisão', r.status === 200 && r.dados.mudou === true && r.dados.publico.servicos.length === 2 && Number.isInteger(r.dados.rev), r.status);
    const revPub = r.dados.rev;
    r = await get(`/s/${A}/api/agenda?rev=${revPub}`);
    check('API dos horários: sem mudança, resposta curta', r.status === 200 && r.dados.mudou === false && !r.dados.publico);

    // 20 pedidos ao mesmo tempo para o mesmo horário: só 1 confirma (e o 201 só sai com o agendamento no disco)
    const pedidos = Array.from({ length: 20 }, (_, i) => ({
      corpo: { pedido: { servicos: ['s1'], profissional: pC, data: D1, ini: 600, cliente: { nome: `Cliente ${i + 1}`, whats: whats(1000 + i) } }, repeticao: novaRepeticao() },
      ip: `10.20.0.${i + 1}`
    }));
    const noDiscoNa201 = [];
    const respostas = await Promise.all(pedidos.map(p => post(`/s/${A}/api/agendamentos`, p.corpo, { ip: p.ip }).then(x => {
      if (x.status === 201) noDiscoNa201.push(fs.readFileSync(arqAgendaA, 'utf8').includes(x.dados.agendamento.codigo));
      return x;
    })));
    const criados = respostas.filter(x => x.status === 201);
    const ocupados = respostas.filter(x => x.status === 409 && x.dados.conflito === true && /acabou de ser ocupado/.test(x.dados.erros.join(' ')));
    check('20 pedidos ao mesmo tempo para o mesmo horário: só 1 confirma, os outros recebem "acabou de ser ocupado"', criados.length === 1 && ocupados.length === 19,
      respostas.map(x => x.status).join(','));
    check('o 201 só sai com o agendamento já gravado no disco', noDiscoNa201.length === 1 && noDiscoNa201[0] === true);
    const agDisco = lerJson(arqAgendaA).db.agendamentos.filter(a => a.data === D1 && a.ini === 600 && a.profissional === pC && a.status === 'confirmado');
    check('no disco: um agendamento só nesse horário', agDisco.length === 1 && lerJson(arqAgendaA).db.agendamentos.length === 1);
    const venc = criados[0] ? criados[0].dados : null;
    const iVenc = venc ? respostas.indexOf(criados[0]) : -1;
    const agV = venc && venc.agendamento;
    check('confirmação: código de 6 letras, chave do aparelho, sem o preço de exemplo', agV && /^[A-Z2-9]{6}$/.test(agV.codigo) && /^[\w-]{32}$/.test(venc.chave) && agV.status === 'confirmado' &&
      agV.valor === 50 && agV.fim === 645 && agV.cliente.nome === `Cliente ${iVenc + 1}`, JSON.stringify(agV).slice(0, 200));
    check('as respostas recusadas trazem os horários atualizados (para escolher outro)', ocupados.every(x => x.dados.publico && x.dados.publico.agendamentos.length === 1));
    const revAntes = lerJson(arqAgendaA).rev;
    r = await post(`/s/${A}/api/agendamentos`, pedidos[iVenc].corpo, { ip: pedidos[iVenc].ip });
    check('o mesmo pedido de novo (internet caiu): devolve o mesmo agendamento, sem gravar outro', r.status === 200 && r.dados.repetido === true && r.dados.agendamento.id === agV.id &&
      r.dados.agendamento.codigo === agV.codigo && lerJson(arqAgendaA).db.agendamentos.length === 1 && lerJson(arqAgendaA).rev === revAntes, `${r.status} ${r.texto.slice(0, 160)}`);
    const wV = pedidos[iVenc].corpo.pedido.cliente.whats;
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s2'], profissional: pD, data: D1, ini: 615, cliente: { nome: 'Outro Nome', whats: wV } }, repeticao: novaRepeticao() }, { ip: '10.21.0.1' });
    check('o mesmo WhatsApp não fica em dois horários ao mesmo tempo (e a resposta não mostra o outro código)', r.status === 422 && /já tem um agendamento nesse horário/.test(r.dados.erros.join(' ')) &&
      !r.texto.includes(agV.codigo), `${r.status} ${r.texto.slice(0, 160)}`);
    const w2 = whats(2000);
    const meusW2 = [];
    for (const ini of [600, 660, 720, 780]) {
      r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s2'], profissional: 'qualquer', data: D2, ini, cliente: { nome: 'Cliente Frequente', whats: w2 } }, repeticao: novaRepeticao() }, { ip: '10.22.0.1' });
      if (r.status === 201) meusW2.push(r.dados);
    }
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s2'], profissional: 'qualquer', data: D2, ini: 900, cliente: { nome: 'Cliente Frequente', whats: w2 } }, repeticao: novaRepeticao() }, { ip: '10.22.0.1' });
    check('limite de agendamentos futuros por WhatsApp (4): o quinto é recusado', meusW2.length === 4 && r.status === 422 && /já tem 4 agendamentos marcados/.test(r.dados.erros.join(' ')), `${meusW2.length} ${r.status} ${r.texto.slice(0, 160)}`);
    check('"qualquer profissional": distribui entre a equipe', new Set(meusW2.map(x => x.agendamento.profissional)).size === 2);
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s3'], profissional: 'qualquer', data: D2, ini: 960, cliente: { nome: 'Cliente', whats: whats(2001) } }, repeticao: novaRepeticao() }, { ip: '10.23.0.1' });
    check('serviço ainda "a revisar" não pode ser agendado', r.status === 422 && /não está mais disponível/.test(r.dados.erros.join(' ')), r.texto.slice(0, 160));
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: 'qualquer', data: D2, ini: 960, cliente: { nome: '', whats: '123' } }, repeticao: novaRepeticao() }, { ip: '10.23.0.1' });
    check('dados do cliente conferidos no servidor (nome e WhatsApp)', r.status === 422 && r.dados.campos.nome && r.dados.campos.whats, r.texto.slice(0, 200));
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: 'qualquer', data: M.somarDias(HOJE, 40), ini: 600, cliente: { nome: 'Cliente', whats: whats(2002) } }, repeticao: novaRepeticao() }, { ip: '10.23.0.1' });
    check('data além do limite de dias da barbearia é recusada', r.status === 422 && /ainda não está aberta/.test(r.dados.erros.join(' ')), r.texto.slice(0, 160));

    // ─── 7. Consultar, cancelar e remarcar ─────────────────────────────────────
    r = await post(`/s/${A}/api/consultar`, { codigo: agV.codigo.toLowerCase(), whats: wV.replace(/\D/g, '') }, { ip: '10.30.0.1' });
    check('consultar com o código e o WhatsApp', r.status === 200 && r.dados.agendamento.id === agV.id && r.dados.chave === venc.chave, r.texto.slice(0, 160));
    const errC = await post(`/s/${A}/api/consultar`, { codigo: 'ZZZZZZ', whats: wV }, { ip: '10.30.0.1' });
    const errW = await post(`/s/${A}/api/consultar`, { codigo: agV.codigo, whats: whats(9999) }, { ip: '10.30.0.1' });
    check('código errado e WhatsApp errado dão exatamente a mesma resposta', errC.status === 404 && errW.status === 404 && errC.texto === errW.texto, `${errC.texto} | ${errW.texto}`);
    r = await post(`/s/${A}/api/meus`, { itens: [{ id: agV.id, chave: venc.chave }, { id: meusW2[0].agendamento.id, chave: venc.chave }] }, { ip: '10.30.0.1' });
    check('meus agendamentos: só com a chave certa de cada um', r.status === 200 && r.dados.itens.length === 1 && r.dados.itens[0].agendamento.id === agV.id && r.dados.invalidos.join() === meusW2[0].agendamento.id, r.texto.slice(0, 200));
    r = await post(`/s/${A}/api/agendamentos/${agV.id}/cancelar`, { chave: meusW2[0].chave }, { ip: '10.30.0.1' });
    check('cancelar com a chave de outro agendamento dá 404', r.status === 404, r.status);
    r = await post(`/s/${A}/api/agendamentos/${agV.id}/remarcar`, { chave: venc.chave, data: D3, ini: 600, profissional: pC }, { ip: '10.30.0.1' });
    check('remarcar: muda o dia e o horário', r.status === 200 && r.dados.agendamento.data === D3 && r.dados.agendamento.ini === 600 && r.dados.agendamento.codigo === agV.codigo, r.texto.slice(0, 200));
    r = await post(`/s/${A}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: pC, data: D1, ini: 600, cliente: { nome: 'Cliente Novo', whats: whats(3000) } }, repeticao: novaRepeticao() }, { ip: '10.28.0.1' });
    check('o horário antigo fica livre para outro cliente', r.status === 201, r.status);
    // Prazo para cancelar e regras da barbearia
    r = await acao(donoA1, 'funcionamento', { ...FUNC, cancelamentoHoras: 168 });
    const rc = await post(`/s/${A}/api/agendamentos/${agV.id}/cancelar`, { chave: venc.chave }, { ip: '10.30.0.1' });
    check('cancelar fora do prazo da barbearia dá 409', r.status === 200 && rc.status === 409 && /Faltam menos de 168 horas/.test(rc.dados.erros.join(' ')), `${r.status} ${rc.texto.slice(0, 160)}`);
    await acao(donoA1, 'funcionamento', { ...FUNC, clienteCancela: false, clienteRemarca: false });
    const rc2 = await post(`/s/${A}/api/agendamentos/${agV.id}/cancelar`, { chave: venc.chave }, { ip: '10.30.0.1' });
    const rr2 = await post(`/s/${A}/api/agendamentos/${agV.id}/remarcar`, { chave: venc.chave, data: D3, ini: 660, profissional: pC }, { ip: '10.30.0.1' });
    check('barbearia que não deixa o cliente cancelar nem remarcar: 409 "fale com a barbearia"', rc2.status === 409 && /fale com a barbearia/.test(rc2.dados.erros.join(' ')) &&
      rr2.status === 409 && /fale com a barbearia/.test(rr2.dados.erros.join(' ')), `${rc2.status} ${rr2.status}`);
    await acao(donoA1, 'funcionamento', FUNC);
    r = await post(`/s/${A}/api/agendamentos/${agV.id}/cancelar`, { chave: venc.chave, motivo: 'Não vou poder ir' }, { ip: '10.30.0.1' });
    check('cancelar dentro do prazo', r.status === 200 && r.dados.agendamento.status === 'cancelado', r.texto.slice(0, 160));
    r = await post(`/s/${A}/api/agendamentos/${agV.id}/cancelar`, { chave: venc.chave }, { ip: '10.30.0.1' });
    check('cancelar de novo dá 409 ("já foi cancelado")', r.status === 409 && /já foi cancelado/.test(r.dados.erros.join(' ')), r.texto.slice(0, 160));
    r = await get(`/s/${A}/api/painel`, { ap: donoA1 });
    const doCliente = r.dados.db.agendamentos.find(a => a.id === agV.id);
    check('o dono vê no painel o agendamento do site, remarcado e cancelado pelo cliente', doCliente && doCliente.origem === 'site' && doCliente.status === 'cancelado' &&
      doCliente.historico.map(h => h.acao).join(',') === 'criado,remarcado,cancelado' && doCliente.cliente.whats, JSON.stringify(doCliente && doCliente.historico));

    // ─── 8. Privacidade da resposta pública ────────────────────────────────────
    r = await acao(donoA1, 'bloquear', { profissional: pD, data: D2, ini: '14:00', fim: '15:00', motivo: 'Consulta médica do Diego' });
    check('dono bloqueia um horário com motivo', r.status === 200, r.texto.slice(0, 160));
    r = await get(`/s/${A}/api/agenda`);
    const pub = JSON.stringify(r.dados.publico);
    const todos = lerJson(arqAgendaA).db.agendamentos;
    const vazou = [/Cliente/, /Frequente/, /99\d{3}-\d{4}/, /Consulta médica/, /motivo/i, /whats/i, /"codigo"/]
      .filter(re => re.test(pub)).map(String).concat(todos.filter(a => pub.includes(a.codigo) || pub.includes(`"${a.id}"`)).map(a => a.codigo));
    check('resposta pública: sem nome, WhatsApp, código, id nem motivo de bloqueio', r.status === 200 && !vazou.length && r.dados.publico.agendamentos.length >= 5 &&
      r.dados.publico.config.bloqueios.length === 1 && Object.keys(r.dados.publico.config.bloqueios[0]).sort().join() === 'data,fim,ini,profissional', vazou.join(' '));
    r = await get(`/s/${A}/agendar`);
    check('página do agendamento: também sem dados de outros clientes', !/Cliente Frequente|Consulta médica/.test(r.texto) && !todos.some(a => r.texto.includes(a.codigo)));

    // ─── 9. Limites de acesso ──────────────────────────────────────────────────
    const lim = [];
    for (let i = 0; i < 7; i++) lim.push((await post(`/s/${A}/api/agendamentos`, { pedido: {}, repeticao: novaRepeticao() }, { ip: '10.24.0.1' })).status);
    check('limite de agendamentos por aparelho: o sétimo pedido em 10 minutos dá 429', lim.slice(0, 6).every(s => s === 422) && lim[6] === 429, lim.join(','));
    const limC = [];
    for (let i = 0; i < 6; i++) limC.push((await post(`/s/${A}/api/consultar`, { codigo: 'AAAAAA', whats: whats(5000 + i) }, { ip: '10.31.0.1' })).status);
    check('consultas sem resultado: a sexta seguida dá 429', limC.slice(0, 5).every(s => s === 404) && limC[5] === 429, limC.join(','));
    const limE = [];
    for (let i = 0; i < 5; i++) limE.push((await pedir('POST', `/s/${A}/entrar`, { form: { senha: `errada-${i}-xxxxxx` }, ip: '10.2.9.9' })).local);
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaA }, ip: '10.2.9.9' });
    check('login: depois de 4 senhas erradas, o IP espera (nem a senha certa entra)', limE.slice(0, 4).every(l => /erro=senha/.test(l)) && /erro=limite/.test(limE[4]) && /erro=limite/.test(r.local), limE.concat(r.local).join(' '));
    r = await get(`/s/${A}/painel?erro=limite`);
    check('página de entrar avisa para aguardar 15 minutos', /Aguarde 15 minutos/.test(r.texto));

    // ─── 10. Falha na gravação ─────────────────────────────────────────────────
    r = await post('/api/test/agenda/falhar', { n: 1 }, { ap: gbl });
    const antes = fs.readFileSync(arqAgendaA);
    const pedidoF = { pedido: { servicos: ['s2'], profissional: pD, data: D3, ini: 720, cliente: { nome: 'Cliente Falha', whats: whats(4000) } }, repeticao: novaRepeticao() };
    r = await post(`/s/${A}/api/agendamentos`, pedidoF, { ip: '10.25.0.1' });
    check('falha na gravação: nada é confirmado (503 com "nada foi alterado")', r.status === 503 && /nada foi alterado/.test(r.dados.erros.join(' ')) && !r.dados.agendamento, `${r.status} ${r.texto.slice(0, 160)}`);
    check('falha na gravação: o arquivo continua igual', Buffer.compare(antes, fs.readFileSync(arqAgendaA)) === 0);
    r = await get(`/s/${A}/api/painel`, { ap: donoA1 });
    check('falha na gravação: a memória também não mudou', !r.dados.db.agendamentos.some(a => a.cliente && a.cliente.nome === 'Cliente Falha'));
    r = await post(`/s/${A}/api/agendamentos`, pedidoF, { ip: '10.25.0.1' });
    check('tentar de novo depois da falha: agenda normalmente (201, não "repetido")', r.status === 201 && r.dados.repetido === false, r.status);

    // ─── 11. Pedidos que mudam algo: origem e JSON ─────────────────────────────
    const pedidoX = { pedido: { servicos: ['s2'], profissional: pD, data: D3, ini: 840, cliente: { nome: 'Cliente X', whats: whats(4100) } }, repeticao: novaRepeticao() };
    r = await post(`/s/${A}/api/agendamentos`, pedidoX, { ip: '10.26.0.1', origem: 'https://golpe.example' });
    const rSf = await post(`/s/${A}/api/agendamentos`, pedidoX, { ip: '10.26.0.2', cabecalhos: { 'Sec-Fetch-Site': 'cross-site' } });
    const rSem = await post(`/s/${A}/api/agendamentos`, pedidoX, { ip: '10.26.0.3', origem: false });
    check('origem de fora, Sec-Fetch-Site de outro site ou sem origem nenhuma: 403', r.status === 403 && rSf.status === 403 && rSem.status === 403, `${r.status} ${rSf.status} ${rSem.status}`);
    r = await post(`/s/${A}/api/consultar`, { codigo: 'BBBBBB', whats: whats(4200) }, { ip: '10.26.0.4', origem: false, cabecalhos: { 'Sec-Fetch-Site': 'same-origin' } });
    check('navegador sem Origin mas com Sec-Fetch-Site: same-origin passa', r.status === 404, r.status);
    r = await pedir('POST', `/s/${A}/api/agendamentos`, { corpo: JSON.stringify(pedidoX), tipo: 'text/plain', ip: '10.27.0.1' });
    const rQ = await pedir('POST', `/s/${A}/api/agendamentos`, { corpo: '{"pedido":', ip: '10.27.0.1' });
    const rG = await post(`/s/${A}/api/agendamentos`, { pedido: { cliente: { obs: 'x'.repeat(20000) } } }, { ip: '10.27.0.1' });
    check('pedido que não é JSON (415), JSON quebrado (400) e grande demais (413)', r.status === 415 && rQ.status === 400 && rG.status === 413, `${r.status} ${rQ.status} ${rG.status}`);
    check('nenhum desses pedidos gravou algo', !lerJson(arqAgendaA).db.agendamentos.some(a => a.cliente && a.cliente.nome === 'Cliente X'));

    // ─── 12. Sessões, senha e acesso da GBL ────────────────────────────────────
    r = await get(`/s/${B}/api/painel`, { ap: donoA1 });
    check('o cookie de uma barbearia não abre o painel de outra', r.status === 401, r.status);
    const falso = aparelho();
    const [cod, ver, exp, sig] = donoA1.cookies.get('gbl_dono').split('.');
    falso.cookies.set('gbl_dono', [cod, ver, String(Number(exp) + 86400000), sig].join('.'));
    r = await get(`/s/${A}/api/painel`, { ap: falso });
    check('cookie adulterado (validade mudada) não entra', r.status === 401, r.status);
    r = await post(`/s/${A}/api/painel/senha`, { atual: senhaA, nova: 'curta' }, { ap: donoA1, ip: '10.50.0.1' });
    const rS2 = await post(`/s/${A}/api/painel/senha`, { atual: 'nao-e-a-senha', nova: 'Barbearia-Nova-2026' }, { ap: donoA1, ip: '10.50.0.1' });
    check('trocar senha: nova curta (422) e atual errada (403)', r.status === 422 && /pelo menos 10/.test(r.dados.erros[0]) && rS2.status === 403, `${r.status} ${rS2.status}`);
    const senhaNova = 'Barbearia-Nova-2026';
    r = await post(`/s/${A}/api/painel/senha`, { atual: senhaA, nova: senhaNova }, { ap: donoA1, ip: '10.50.0.1' });
    check('trocar senha: este aparelho continua dentro (cookie novo)', r.status === 200 && r.setCookie.some(c => c.startsWith(`gbl_dono=${A}.2.`)), `${r.status} ${r.texto.slice(0, 100)}`);
    const [a1, a2] = await Promise.all([get(`/s/${A}/api/painel`, { ap: donoA1 }), get(`/s/${A}/api/painel`, { ap: donoA2 })]);
    check('trocar senha: os outros aparelhos saem do painel', a1.status === 200 && a2.status === 401, `${a1.status} ${a2.status}`);
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaA }, ip: '10.2.1.1' });
    const donoA3 = aparelho();
    const rN = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaNova }, ap: donoA3, ip: '10.2.1.2' });
    check('senha antiga não entra mais; a nova entra', /erro=senha/.test(r.local) && rN.local === `/s/${A}/painel` && donoA3.cookies.has('gbl_dono'), `${r.local} ${rN.local}`);
    r = await get('/api/leads/teste-a/oficial', { ap: gbl });
    check('quadro da GBL: senha trocada pelo dono (não é mais a inicial)', r.dados.senhaInicial === false && r.dados.eventos.some(e => e.tipo === 'senha-trocada'));

    r = await get(`/s/${A}/painel`, { ap: gbl });
    check('GBL abre o painel da barbearia com a faixa "Acesso da GBL" (sem trocar a senha do dono)', r.status === 200 && /of-faixa-gbl/.test(r.texto) && !/id="pn-senha"/.test(r.texto) && /Sistema da GBL/.test(r.texto), r.status);
    let registrou = false;
    for (let i = 0; i < 20 && !registrou; i++) { const f = await get('/api/leads/teste-a/oficial', { ap: gbl }); registrou = f.dados.eventos.some(e => e.tipo === 'acesso-gbl'); if (!registrou) await esperar(50); }
    check('o acesso da GBL fica no histórico da barbearia', registrou);
    r = await post(`/s/${A}/api/painel/senha`, { atual: senhaNova, nova: 'Outra-Senha-12345' }, { ap: gbl, ip: '10.50.0.2' });
    check('GBL não troca a senha pelo painel (403)', r.status === 403, r.status);
    r = await acao(gbl, 'feriado', { data: D3, nome: 'Folga coletiva' }, { ip: '10.3.0.2' });
    check('GBL ajusta a agenda pelo painel (ex.: um feriado)', r.status === 200, r.texto.slice(0, 160));
    await acao(gbl, 'feriado-remover', { data: D3 }, { ip: '10.3.0.2' });

    // ─── 13. Quadro da GBL ─────────────────────────────────────────────────────
    r = await post('/api/leads/teste-a/oficial/senha', {}, { ap: gbl });
    const senhaGbl = r.dados && r.dados.senha;
    const [s1, s3] = await Promise.all([get(`/s/${A}/api/painel`, { ap: donoA1 }), get(`/s/${A}/api/painel`, { ap: donoA3 })]);
    check('GBL gera senha nova: mostra uma vez e derruba todos os aparelhos', r.status === 200 && /^[A-HJ-NP-Za-km-np-z2-9]{12}$/.test(senhaGbl || '') && s1.status === 401 && s3.status === 401 &&
      r.dados.ficha.oficial.senhaInicial === true, `${r.status} ${s1.status} ${s3.status}`);
    const dono = aparelho();
    r = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaGbl }, ap: dono, ip: '10.2.2.1' });
    check('o dono entra com a senha nova da GBL', r.local === `/s/${A}/painel`, r.local);
    r = await post('/api/leads/teste-a/oficial/suspender', {}, { ap: gbl });
    const [sAg, sApi, sPn, sPg] = await Promise.all([get(`/s/${A}/agendar`), get(`/s/${A}/api/agenda`), get(`/s/${A}/api/painel`, { ap: dono }), get(`/s/${A}/painel`)]);
    const sEnt = await pedir('POST', `/s/${A}/entrar`, { form: { senha: senhaGbl }, ip: '10.2.2.2' });
    check('suspender: agendamento fora do ar (503), API fechada, painel do dono bloqueado', r.status === 200 && r.dados.ficha.oficial.situacao === 'suspensa' && sAg.status === 503 &&
      sApi.status === 409 && sPn.status === 401 && /suspenso/.test(sPg.texto) && /erro=suspensa/.test(sEnt.local), [r.status, sAg.status, sApi.status, sPn.status, sEnt.local].join(' '));
    r = await post('/api/leads/teste-a/oficial/reativar', {}, { ap: gbl });
    const [ra1, ra2] = await Promise.all([get(`/s/${A}/api/agenda`), get(`/s/${A}/api/painel`, { ap: dono })]);
    check('reativar: tudo volta (a sessão do dono continua valendo)', r.status === 200 && r.dados.ficha.oficial.situacao === 'ativa' && ra1.status === 200 && ra2.status === 200, `${ra1.status} ${ra2.status}`);
    r = await post('/api/leads/teste-a/oficial/fechar', {}, { ap: gbl });
    const fAg = await get(`/s/${A}/agendar`);
    const rAb = await post('/api/leads/teste-a/oficial/abrir', {}, { ap: gbl });
    check('GBL fecha e abre a agenda pelo quadro', r.status === 200 && r.dados.ficha.oficial.agendaAberta === false && /em preparação/.test(fAg.texto) && rAb.status === 200 &&
      rAb.dados.ficha.oficial.agendaAberta === true, `${r.status} ${rAb.status}`);
    const rJs = await pedir('PUT', '/api/leads/teste-a/oficial', { corpo: { siteUrl: 'javascript:alert(1)' }, ap: gbl });
    const rHttp = await pedir('PUT', '/api/leads/teste-a/oficial', { corpo: { siteUrl: 'http://barbearia-exemplo.example' }, ap: gbl });
    r = await pedir('PUT', '/api/leads/teste-a/oficial', { corpo: { siteUrl: 'https://barbearia-exemplo.example' }, ap: gbl });
    const rLink = await get(`/s/${A}`);
    check('endereço do site: só https (javascript: e http dão 400); /s/<código> leva ao site', rJs.status === 400 && rHttp.status === 400 && r.status === 200 &&
      r.dados.ficha.oficial.siteUrl === 'https://barbearia-exemplo.example' && rLink.status === 302 && rLink.local === 'https://barbearia-exemplo.example', `${rJs.status} ${rHttp.status} ${r.status} ${rLink.local}`);
    r = await pedir('DELETE', '/api/leads/teste-a', { ap: gbl });
    check('empresa com versão oficial não pode ser apagada (409)', r.status === 409 && fs.existsSync(pastaA), r.status);

    // ─── 14. Site oficial (.zip) ───────────────────────────────────────────────
    let resp = await fetch(`${BASE}/api/leads/teste-a/previa/exportar.zip`, { headers: { Cookie: `sites_sessao=${gbl.cookies.get('sites_sessao')}` } });
    let zip = lerZip(Buffer.from(await resp.arrayBuffer()));
    const html = zip['index.html'] || '';
    const leia = zip['LEIA-ME.txt'] || '';
    check('.zip com a agenda aberta: os botões levam ao agendamento de verdade (endereço completo, com o serviço)', resp.status === 200 && html.includes(`${BASE}/s/${A}/agendar?servico=s1`) &&
      html.includes(`${BASE}/s/${A}/agendar?servico=s2`) && !/href="\/p\//.test(html) && !html.includes(`/s/${A}/agendar?servico=s3`), Object.keys(zip).join(','));
    check('.zip: serviços, preço e equipe da conta da barbearia (sem nada de exemplo)', /50,00/.test(html) && /Carlos Lima/.test(html) && /Diego Souza/.test(html) && /Consulte/.test(html) &&
      !/fictíci|de exemplo|a definir/i.test(html));
    check('.zip: LEIA-ME explica o agendamento online com o endereço', /AGENDAMENTO ONLINE/.test(leia) && leia.includes(`${BASE}/s/${A}/agendar`), leia.slice(0, 200));
    resp = await fetch(`${BASE}/api/leads/teste-b/previa/exportar.zip`, { headers: { Cookie: `sites_sessao=${gbl.cookies.get('sites_sessao')}` } });
    zip = lerZip(Buffer.from(await resp.arrayBuffer()));
    check('.zip com a agenda ainda fechada: continua o formulário do WhatsApp, e o LEIA-ME avisa', resp.status === 200 && !(zip['index.html'] || '').includes(`/s/${B}/agendar`) &&
      /id="form-acao"/.test(zip['index.html'] || '') && /AGENDAMENTO ONLINE/.test(zip['LEIA-ME.txt'] || ''), Object.keys(zip).length);

    // ─── 15. Arquivo danificado e cópias de segurança ──────────────────────────
    const donoB = aparelho();
    await pedir('POST', `/s/${B}/entrar`, { form: { senha: senhaB }, ap: donoB, ip: '10.2.3.1' });
    r = await acao(donoB, 'servico', { id: 's1', nome: 'Degradê', duracao: 40, preco: '45', ativo: true }, { codigo: B });
    const rB2 = await acao(donoB, 'servico', { id: 's2', nome: 'Corte na tesoura', duracao: 30, preco: '35', ativo: true }, { codigo: B });
    check('outra barbearia: o dono revisa dois serviços', r.status === 200 && rB2.status === 200, `${r.status} ${rB2.status}`);
    const arqB = path.join(PASTA, B, 'agenda.json');
    const lixo = '{"rev": 3, "db": {"servicos": [';
    fs.writeFileSync(arqB, lixo);
    await post('/api/test/agenda/esquecer', { codigo: B }, { ap: gbl });
    const [dPn, dAc, dAg, dFicha] = await Promise.all([get(`/s/${B}/api/painel`, { ap: donoB }), acao(donoB, 'servico', { id: 's3', nome: 'Pezinho', duracao: 15, ativo: true }, { codigo: B }),
      get(`/s/${B}/agendar`), get('/api/leads/teste-b/oficial', { ap: gbl })]);
    check('arquivo danificado: a agenda fica indisponível (503), nunca recomeça vazia', dPn.status === 503 && dAc.status === 503 && dAg.status === 503 && /indisponível/.test(dAg.texto),
      `${dPn.status} ${dAc.status} ${dAg.status}`);
    check('arquivo danificado: nada sobrescreve o arquivo, e o quadro da GBL mostra o erro', fs.readFileSync(arqB, 'utf8') === lixo && dFicha.dados.danificada === true, JSON.stringify(dFicha.dados).slice(0, 160));
    r = await post('/api/leads/teste-b/oficial/restaurar', {}, { ap: gbl });
    const depois = await get(`/s/${B}/api/painel`, { ap: donoB });
    const servB = depois.dados && depois.dados.db ? depois.dados.db.servicos : [];
    check('GBL restaura a última versão boa (a de antes da última mudança)', r.status === 200 && r.dados.ficha.oficial.danificada === false && depois.status === 200 &&
      servB.find(s => s.id === 's1').ativo === true && servB.find(s => s.id === 's2').revisar === true && depois.dados.rev >= 1000, `${r.status} ${depois.status} ${r.texto.slice(0, 160)}`);
    check('o arquivo danificado fica guardado ao lado', fs.readdirSync(path.join(PASTA, B)).some(n => /^agenda\.danificada-\d+\.json$/.test(n) && fs.readFileSync(path.join(PASTA, B, n), 'utf8') === lixo));
    check('o histórico da barbearia registra a restauração', r.dados.ficha.oficial.eventos.some(e => e.tipo === 'restaurada'));
    // Sem a versão anterior boa: volta para a cópia do dia; se ela não tem tudo, a agenda fecha para os clientes
    fs.writeFileSync(arqAgendaA, lixo);
    fs.writeFileSync(path.join(pastaA, 'agenda.anterior.json'), lixo);
    await post('/api/test/agenda/esquecer', { codigo: A }, { ap: gbl });
    r = await post('/api/leads/teste-a/oficial/restaurar', {}, { ap: gbl });
    const [fA1, fA2] = await Promise.all([get(`/s/${A}/api/agenda`), get(`/s/${A}/agendar`)]);
    check('sem a versão anterior: volta para a cópia do dia e fecha a agenda (a cópia não tem serviços revisados)', r.status === 200 && r.dados.ficha.oficial.agendaAberta === false &&
      r.dados.ficha.oficial.eventos.some(e => e.tipo === 'agenda-fechada') && fA1.status === 409 && /em preparação/.test(fA2.texto), `${r.status} ${fA1.status} ${r.texto.slice(0, 200)}`);

    // ─── 16. A demonstração continua sem gravar nada ───────────────────────────
    const demo = await Promise.all([get('/p/barbearia-seu-zeca-a1b2c3'), get('/p/barbearia-seu-zeca-a1b2c3/agendar'), get('/p/barbearia-seu-zeca-a1b2c3/painel')]);
    check('a demonstração continua abrindo (site, agendamento e painel de exemplo)', demo.every(x => x.status === 200), demo.map(x => x.status).join(','));
    check('a demonstração não grava nada: em barbearias/ só as duas contas ativadas e o segredo', JSON.stringify(fs.readdirSync(PASTA).sort()) === JSON.stringify(['.segredo', A, B].sort()) &&
      !fs.readdirSync(dataDir).some(f => /agenda/i.test(f)), fs.readdirSync(PASTA).join(','));
    check('o servidor não registrou dados pessoais dos clientes', !/Cliente \d|Cliente Frequente|99\d{3}-\d{4}/.test(srv.saida()), srv.saida().slice(-300));
  } finally {
    await parar(srv.app);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// ─── Sem volume do Railway: não ativa ─────────────────────────────────────────
async function semVolume() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agenda-oficial-sem-volume-'));
  const programa = fs.mkdtempSync(path.join(os.tmpdir(), 'agenda-oficial-programa-'));
  const port = 4900 + Math.floor(Math.random() * 90);
  BASE = `http://127.0.0.1:${port}`;
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([leadDe(fx.BARBEARIA, projetoB, 'teste-a', 'barbearia-seu-zeca-a1b2c3')]));
  // No Railway, sem volume: a pasta dos dados fica no mesmo disco do programa
  const srv = subir(ambiente({ PORT: String(port), DATA_DIR: dataDir, PREVIA_URL: BASE, RAILWAY_PROJECT_ID: 'projeto-de-teste', TESTE_PASTA_DO_PROGRAMA: programa }));
  try {
    await srv.pronto;
    const gbl = aparelho();
    await post('/api/login', { password: 'senha-de-teste' }, { ap: gbl });
    let r = await get('/api/leads/teste-a/oficial', { ap: gbl });
    check('sem volume do Railway: o quadro mostra o motivo e não deixa ativar', r.dados && r.dados.podeAtivar === false && r.dados.motivos.some(m => /volume/i.test(m)), r.texto.slice(0, 200));
    r = await post('/api/leads/teste-a/oficial/ativar', {}, { ap: gbl });
    check('sem volume do Railway: ativar dá 400 e não cria nada', r.status === 400 && /volume/i.test(r.dados.error) && !fs.existsSync(path.join(dataDir, 'barbearias')), r.texto.slice(0, 160));
  } finally {
    await parar(srv.app);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    fs.rmSync(programa, { recursive: true, force: true });
  }
}

(async () => {
  console.log(`Datas do teste: hoje ${HOJE}, agendamentos em ${D1}, ${D2} e ${D3}`);
  for (const etapa of [principal, semVolume]) {
    try { await etapa(); } catch (e) { falhas++; console.log(`FALHA ${etapa.name}: ${e.stack || e.message}`); }
  }
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})();
