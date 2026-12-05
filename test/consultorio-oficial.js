/**
 * Testes da versão oficial do agendamento dos consultórios de odontologia (/s/<código>), com o servidor de verdade e
 * uma pasta de dados temporária. Sem internet, sem IA e sem WhatsApp de verdade. Os nomes são fictícios.
 * - ativação: só com o responsável técnico e o CRO (conferidos no servidor, com as regras do CFO nos textos), na pasta
 *   consultorios/ (a das barbearias não muda), nada inventado (atendimentos desligados e "a revisar", sem
 *   profissionais, horário do Google só quando ele existe), senha só com scrypt, segredo próprio;
 * - agenda: confirmação na hora ou pelo consultório; 20 pedidos ao mesmo tempo para o mesmo horário → só 1, nos
 *   dois tipos; o pedido que aguarda o consultório segura o horário e entra no limite por paciente; confirmar e
 *   recusar (o motivo da recusa não chega ao paciente); o paciente informa só nome e WhatsApp (observação e motivo
 *   do cancelamento não são gravados);
 * - sessão de um consultório não abre outro nem uma barbearia (e o contrário); códigos únicos nas duas pastas;
 * - páginas com os textos do consultório, privacidade sem informação de saúde, quadro da GBL (dados do consultório);
 * - .zip exige o CRO; com a agenda aberta, os botões levam ao agendamento de verdade, só nos atendimentos ativos;
 * - a demonstração não grava nada no servidor; nenhum dado de paciente nos registros;
 * - fotos autorizadas pelo consultório (só o site oficial): só com login e com a autorização marcada; HEIC, tipo que
 *   não bate, mais de 12 MB, foto pequena, PNG com partes transparentes e a 10ª foto do consultório são recusados sem
 *   gravar nada; a foto sai girada e sem EXIF/GPS; retrato novo substitui o anterior; o .zip leva só as fotos usadas
 *   (sem o selo de ilustrativa) e o LEIA-ME registra a autorização; a demonstração nunca as usa; "Remover" apaga os
 *   arquivos. As fotos dos testes são geradas aqui (jimp), nunca do banco nem de outra empresa.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Jimp } = require('jimp');
const M = require('../src/agenda/motor');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const lerJson = (arq) => JSON.parse(fs.readFileSync(arq, 'utf8'));

// ─── Empresas de teste (fictícias) ────────────────────────────────────────────
const projetoC = pj.conferir(copia(fx.PROJETO_CLINICA), fx.CLINICA, { totalFotos: 0 }).projeto;
const projetoB = pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 0 }).projeto;
function leadDe(base, projeto, id, slug) {
  const l = copia(base);
  l.id = id;
  if (projeto) {
    l.previa = { versao: 2, slug, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() };
  }
  return l;
}
// O responsável técnico (fictício) dos testes
const RT_A = { responsavel: 'Helena Prado Costa', cro: 'mg 23456', especialidades: 'Ortodontia', formacao: 'Graduação em Odontologia' };
const RT_B = { responsavel: 'Marcos Teixeira Lima', cro: 'CRO/SP 98765' };

// Datas dos agendamentos: a partir de depois de amanhã, sem feriado nacional (o consultório abre todo dia no teste)
const FUSO = 'America/Sao_Paulo';
const HOJE = M.agoraNoFuso(FUSO).data;
const ANO = Number(HOJE.slice(0, 4));
const FERIADOS = new Set([...M.feriadosNacionais(ANO), ...M.feriadosNacionais(ANO + 1)].map(f => f.data));
const diaLivre = (d) => { while (FERIADOS.has(d)) d = M.somarDias(d, 1); return d; };
const D1 = diaLivre(M.somarDias(HOJE, 2));
const D2 = diaLivre(M.somarDias(D1, 1));
const D3 = diaLivre(M.somarDias(D2, 1));

// Horário do teste: todos os dias, das 0h às 23h45; um atendimento por consulta
const DIAS_ABERTOS = {};
for (let k = 0; k < 7; k++) DIAS_ABERTOS[k] = { aberto: true, abre: '00:00', fecha: '23:45', pausaIni: '', pausaFim: '' };
const FUNC = { dias: DIAS_ABERTOS, intervaloMin: 0, passoMin: 15, antecedenciaMin: 30, horizonteDias: 30, cancelamentoHoras: 2, multiplos: false, clienteCancela: true, clienteRemarca: true };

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
 * Um pedido ao servidor. o: { corpo (objeto → JSON), form (formulário), ap (aparelho com cookies; manda todos os
 * cookies, sem olhar o caminho: assim o servidor é quem precisa recusar a sessão de outra empresa), ip, origem }.
 */
async function pedir(metodo, url, o = {}) {
  const h = { 'X-Forwarded-For': o.ip || '10.1.0.1', ...(o.cabecalhos || {}) };
  if (o.origem === undefined || o.origem === true) h.Origin = BASE; else if (typeof o.origem === 'string') h.Origin = o.origem;
  if (o.ap && o.ap.cookies.size) h.Cookie = [...o.ap.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  let body;
  if (o.form) { body = new URLSearchParams(o.form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  else if (o.corpo !== undefined) { body = typeof o.corpo === 'string' || Buffer.isBuffer(o.corpo) ? o.corpo : JSON.stringify(o.corpo); h['Content-Type'] = o.tipo || 'application/json'; }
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
const put = (url, corpo, o = {}) => pedir('PUT', url, { ...o, corpo });
const semTags = (h) => String(h || '').replace(/<[^>]+>/g, '');
const dadosDaPagina = (html) => { const m = /<script type="application\/json" id="agenda-dados">([\s\S]*?)<\/script>/.exec(html); return m ? JSON.parse(m[1]) : null; };
let seqRep = 0;
const novaRepeticao = () => `rep-${Date.now().toString(36)}-${(++seqRep).toString(36)}-abcdefgh`.slice(0, 40);
const whats = (n) => `(31) 99${String(100 + Math.floor(n / 10000)).slice(-3)}-${String(n % 10000).padStart(4, '0')}`;

/** Lê os arquivos de um .zip sem compressão (como o kit.makeZip grava); com bin, os bytes de cada arquivo. */
function lerZip(buf, { bin = false } = {}) {
  const arquivos = {};
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const tam = buf.readUInt32LE(i + 18);
    const n = buf.readUInt16LE(i + 26);
    const x = buf.readUInt16LE(i + 28);
    const nome = buf.slice(i + 30, i + 30 + n).toString('utf8');
    const ini = i + 30 + n + x;
    arquivos[nome] = bin ? buf.slice(ini, ini + tam) : buf.slice(ini, ini + tam).toString('utf8');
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
// ─── Fotos de teste (geradas aqui: gradiente com um canto vermelho em cima, à esquerda) ──
async function fotoDeTeste(w, h, semente, tipo = 'image/jpeg') {
  const img = new Jimp({ width: w, height: h, color: 0xffffffff });
  const d = img.bitmap.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const canto = x < Math.round(w * 0.1) && y < Math.round(h * 0.05);
      d[i] = canto ? 255 : (Math.round(x * 200 / w) + semente * 37) % 200;
      d[i + 1] = canto ? 0 : (Math.round(y * 200 / h) + semente * 71) % 200 + 30;
      d[i + 2] = canto ? 0 : (Math.round((x + y) * 120 / (w + h)) + semente * 53) % 200 + 40;
      d[i + 3] = 255;
    }
  }
  return img.getBuffer(tipo, tipo === 'image/jpeg' ? { quality: 85 } : undefined);
}
/** Bloco APP1 (EXIF) com a orientação da câmera, um texto marcador e a latitude no bloco do GPS. */
function exifCom({ orientacao = 1, marcador = 'GPS-SECRETO-123' } = {}) {
  const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b; };
  const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
  const desc = Buffer.from(`${marcador}\0`);
  const ifd0 = 8; const descOff = ifd0 + 42; const gpsOff = descOff + desc.length; const latOff = gpsOff + 30;
  const ent = (tag, tipo, n, val) => Buffer.concat([u16(tag), u16(tipo), u32(n), val]);
  const tiff = Buffer.concat([
    Buffer.from('II*\0'), u32(ifd0),
    u16(3), ent(0x010e, 2, desc.length, u32(descOff)), ent(0x0112, 3, 1, Buffer.concat([u16(orientacao), u16(0)])), ent(0x8825, 4, 1, u32(gpsOff)), u32(0),
    desc,
    u16(2), ent(0x0001, 2, 2, Buffer.from('S\0\0\0')), ent(0x0002, 5, 3, u32(latOff)), u32(0),
    u32(19), u32(1), u32(55), u32(1), u32(1234), u32(100)
  ]);
  const dados = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
  const seg = Buffer.alloc(4);
  seg.writeUInt16BE(0xffe1, 0);
  seg.writeUInt16BE(dados.length + 2, 2);
  return Buffer.concat([seg, dados]);
}
/** Os marcadores do JPEG até o começo da imagem (para conferir que não sobrou bloco EXIF). */
function marcadoresJpeg(buf) {
  const lista = [];
  let i = 2;
  while (i + 4 <= buf.length && buf[i] === 0xff) {
    const m = buf[i + 1];
    lista.push(m);
    if (m === 0xda || m === 0xd9) break;
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return lista;
}

async function parar(app) { if (app.exitCode === null) await new Promise(r => { app.once('exit', r); app.kill(); }); }
function ambiente(extra) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('RAILWAY_')) delete env[k];
  return { ...env, ANTHROPIC_API_KEY: '', ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1', TRUST_PROXY: '1', ...extra };
}

async function principal() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'consultorio-oficial-'));
  const port = 5100 + Math.floor(Math.random() * 300);
  BASE = `http://127.0.0.1:${port}`;
  const consA = leadDe(fx.CLINICA, projetoC, 'cons-a', 'clinica-sorriso-leve-a1b2c3');
  // Sem horário no Google: a agenda começa fechada em todos os dias
  const consB = leadDe({ ...fx.CLINICA, name: 'Clínica Odonto Vida', placeId: 'p-cb', hours: [] }, projetoC, 'cons-b', 'clinica-odonto-vida-b4c5d6');
  const consC = leadDe({ ...fx.CLINICA, name: 'Clínica Dente Claro', placeId: 'p-cc' }, projetoC, 'cons-c', 'clinica-dente-claro-e7f8g9');
  const barb = leadDe(fx.BARBEARIA, projetoB, 'barb-a', 'barbearia-seu-zeca-a1b2c3');
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([consA, consB, consC, barb]));
  const limites = { agendar: [600000, 6], consultar: [600000, 5], entrar: [900000, 4], alterar: [600000, 40], leitura: [60000, 2000], paginas: [60000, 2000], painel: [60000, 2000] };
  const srv = subir(ambiente({ PORT: String(port), DATA_DIR: dataDir, PREVIA_URL: BASE, AGENDA_LIMITES: JSON.stringify(limites) }));
  const PASTA = path.join(dataDir, 'consultorios');
  const PASTA_B = path.join(dataDir, 'barbearias');
  try {
    await srv.pronto;
    const gbl = aparelho();
    let r = await post('/api/login', { password: 'senha-de-teste' }, { ap: gbl });
    check('GBL entra no sistema', r.status === 200 && gbl.cookies.has('sites_sessao'), r.status);

    // ─── 1. Ativação: só com o responsável técnico e o CRO ─────────────────────
    r = await get('/api/leads/cons-a/oficial', { ap: gbl });
    check('quadro da GBL: o consultório com o site novo pode ativar (quadro do consultório)', r.status === 200 && r.dados && r.dados.existe === false && r.dados.nicho === 'odontologia' &&
      r.dados.podeAtivar === true, r.texto.slice(0, 200));
    r = await post('/api/leads/cons-a/oficial/ativar', {}, { ap: gbl });
    check('ativar sem o responsável técnico e o CRO dá 400 (com os dois campos)', r.status === 400 && r.dados.campos.responsavel && r.dados.campos.cro && /responsável técnico/.test(r.dados.error),
      r.texto.slice(0, 200));
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: { responsavel: 'Helena', cro: '12345' } }, { ap: gbl });
    check('nome sem sobrenome e CRO sem o estado: 400 nos dois campos', r.status === 400 && r.dados.campos.responsavel && r.dados.campos.cro, r.texto.slice(0, 200));
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: { responsavel: 'Helena Prado Costa', cro: 'XX 12345' } }, { ap: gbl });
    const rCro8 = await post('/api/leads/cons-a/oficial/ativar', { consultorio: { responsavel: 'Helena Prado Costa', cro: 'SP 123456789' } }, { ap: gbl });
    check('CRO de um estado que não existe ou com número grande demais: 400', r.status === 400 && r.dados.campos.cro && rCro8.status === 400 && rCro8.dados.campos.cro, `${r.status} ${rCro8.status}`);
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: { ...RT_A, texto: 'Atendimento sem dor, com o melhor dentista da região.' } }, { ap: gbl });
    check('texto com promessa ("sem dor", "o melhor"): 400, com as regras do CFO', r.status === 400 && r.dados.campos.texto && /CFO/.test(r.dados.campos.texto) && !r.dados.campos.cro,
      r.texto.slice(0, 200));
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: { ...RT_A, texto: 'Especialista em implantes.' } }, { ap: gbl });
    check('título no texto livre: 400 (formação e especialidades vão nos campos próprios)', r.status === 400 && r.dados.campos.texto && /campos próprios/.test(r.dados.campos.texto), r.texto.slice(0, 200));
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: { ...RT_A, formacao: 'Veja em https://exemplo.com.br' } }, { ap: gbl });
    check('link na formação: 400', r.status === 400 && r.dados.campos.formacao, r.texto.slice(0, 200));
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: RT_A }, { origem: false });
    check('ativar sem entrar no sistema da GBL dá 401', r.status === 401, r.status);
    check('as recusas não criam nada no disco', !fs.existsSync(PASTA) && !fs.existsSync(PASTA_B) && !(lerJson(path.join(dataDir, 'leads.json')).find(l => l.id === 'cons-a') || {}).oficial);

    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: RT_A }, { ap: gbl });
    const senhaA = r.dados && r.dados.senha;
    const fichaA = r.dados && r.dados.ficha && r.dados.ficha.oficial;
    const KA = fichaA && fichaA.codigo;
    check('ativar com o responsável técnico e o CRO: 200 com a senha inicial e o código', r.status === 200 && /^[A-HJ-NP-Za-km-np-z2-9]{12}$/.test(senhaA || '') &&
      /^clinica-sorriso-leve-[a-z0-9]{4}$/.test(KA || ''), r.texto.slice(0, 200));
    check('ativar: o CRO fica no formato do conselho e os dados vão para o quadro', fichaA && fichaA.nicho === 'odontologia' && fichaA.consultorio.responsavel === 'Helena Prado Costa' &&
      fichaA.consultorio.cro === 'CRO-MG 23456' && fichaA.consultorio.especialidades === 'Ortodontia' && fichaA.consultorio.formacao === 'Graduação em Odontologia',
      JSON.stringify(fichaA && fichaA.consultorio));
    check('ativar: links do agendamento e do painel, agenda fechada, 3 pendências e nenhuma solicitação', fichaA.urls.agendar === `${BASE}/s/${KA}/agendar` && fichaA.urls.painel === `${BASE}/s/${KA}/painel` &&
      fichaA.agendaAberta === false && fichaA.pendencias.length === 3 && fichaA.pendencias.every(p => !p.ok) && fichaA.contagens.solicitacoes === 0, JSON.stringify(fichaA).slice(0, 300));
    check('ativar: o histórico registra o responsável técnico', fichaA.eventos.some(e => e.tipo === 'consultorio' && /Helena Prado Costa \(CRO-MG 23456\)/.test(e.texto)) &&
      fichaA.eventos.some(e => e.tipo === 'ativada'), JSON.stringify(fichaA.eventos));
    r = await post('/api/leads/cons-a/oficial/ativar', { consultorio: RT_A }, { ap: gbl });
    check('ativar duas vezes dá 409 (texto do consultório)', r.status === 409 && /deste consultório/.test(r.dados.error), r.texto.slice(0, 160));
    const pastaA = path.join(PASTA, KA);
    const arqAgendaA = path.join(pastaA, 'agenda.json');
    const contaA = lerJson(path.join(pastaA, 'conta.json'));
    check('ativação: pasta consultorios/<código> (conta, agenda, cópias e o segredo), nada na pasta das barbearias', fs.existsSync(arqAgendaA) && fs.statSync(path.join(pastaA, 'copias')).isDirectory() &&
      fs.existsSync(path.join(PASTA, '.segredo')) && (fs.statSync(path.join(PASTA, '.segredo')).mode & 0o077) === 0 && !fs.existsSync(PASTA_B));
    check('ativação: a senha só fica como scrypt; a conta guarda o nicho e o responsável técnico', !fs.readFileSync(path.join(pastaA, 'conta.json'), 'utf8').includes(senhaA) &&
      contaA.senha.hash && contaA.senha.N === 32768 && contaA.nicho === 'odontologia' && contaA.consultorio.cro === 'CRO-MG 23456' && contaA.agendaAberta === false);
    const agA0 = lerJson(arqAgendaA);
    const idsA = agA0.db.servicos.map(s => s.id);
    check('ativação: nada inventado (atendimentos do site desligados e "a revisar", sem preço, confirmados pelo consultório até ele escolher)',
      agA0.db.nicho === 'odontologia' && idsA.join(',') === 's1,s2,s3,s4,s5,s6,ret' &&
      agA0.db.servicos.every(s => s.ativo === false && s.revisar === true && s.preco === null && !s.exemplo && s.confirmacao === 'consultorio'), JSON.stringify(agA0.db.servicos[0]));
    check('ativação: sem profissionais, sem agendamentos, um atendimento por consulta, horário esperando a confirmação', agA0.db.profissionais.length === 0 && agA0.db.agendamentos.length === 0 &&
      agA0.db.config.multiplos === false && agA0.db.config.horarioConfirmado === false && agA0.rev === 1);
    check('ativação: o horário veio do Google (segunda a sexta, 8h às 18h)', JSON.stringify(agA0.db.config.funcionamento[1]) === '[[480,1080]]' &&
      !agA0.db.config.funcionamento[0].length && !agA0.db.config.funcionamento[6].length, JSON.stringify(agA0.db.config.funcionamento));

    r = await post('/api/leads/cons-b/oficial/ativar', { consultorio: RT_B }, { ap: gbl });
    const senhaB = r.dados && r.dados.senha;
    const KB = r.dados && r.dados.ficha && r.dados.ficha.oficial && r.dados.ficha.oficial.codigo;
    check('outro consultório ativa com outro código e outra senha (CRO "CRO/SP 98765" vira "CRO-SP 98765")', r.status === 200 && /^clinica-odonto-vida-[a-z0-9]{4}$/.test(KB || '') &&
      senhaB !== senhaA && r.dados.ficha.oficial.consultorio.cro === 'CRO-SP 98765', r.texto.slice(0, 200));
    const agB0 = lerJson(path.join(PASTA, KB, 'agenda.json'));
    check('sem horário no Google: a agenda começa fechada em todos os dias (nada inventado)', [0, 1, 2, 3, 4, 5, 6].every(k => !agB0.db.config.funcionamento[k].length),
      JSON.stringify(agB0.db.config.funcionamento));
    r = await post('/api/leads/barb-a/oficial/ativar', {}, { ap: gbl });
    const senhaBar = r.dados && r.dados.senha;
    const BAR = r.dados && r.dados.ficha && r.dados.ficha.oficial && r.dados.ficha.oficial.codigo;
    check('a barbearia continua ativando sem esses dados, na pasta dela', r.status === 200 && /^barbearia-seu-zeca-[a-z0-9]{4}$/.test(BAR || '') && fs.existsSync(path.join(PASTA_B, BAR, 'conta.json')) &&
      !(r.dados.ficha.oficial.consultorio), r.texto.slice(0, 160));
    check('códigos únicos nas duas pastas e um segredo para cada tipo', new Set([KA, KB, BAR]).size === 3 && !fs.existsSync(path.join(PASTA_B, KA)) && !fs.existsSync(path.join(PASTA, BAR)) &&
      fs.readFileSync(path.join(PASTA, '.segredo'), 'utf8') !== fs.readFileSync(path.join(PASTA_B, '.segredo'), 'utf8'));
    r = await get('/api/leads/cons-a', { ap: gbl });
    check('ficha do consultório: o quadro com os dados do consultório', r.status === 200 && r.dados.oficial && r.dados.oficial.codigo === KA && r.dados.oficial.consultorio.cro === 'CRO-MG 23456');

    // ─── 2. Agenda fechada e páginas do consultório ────────────────────────────
    r = await get(`/s/${KA}`);
    check('/s/<código> leva ao agendamento', r.status === 302 && r.local === `/s/${KA}/agendar`, `${r.status} ${r.local}`);
    r = await get(`/s/${KA}/agendar`);
    check('agenda fechada: o paciente vê "em preparação" com o texto do consultório', r.status === 200 && /Agendamento online em preparação/.test(r.texto) &&
      /está em preparação\. Enquanto isso, fale com o consultório/.test(r.texto) && /Ligar para o consultório/.test(r.texto) && !/oficial-agendar\.js/.test(r.texto) && !/barbearia/i.test(r.texto), r.status);
    r = await get(`/s/${KA}/api/agenda`);
    check('agenda fechada: a API dos horários dá 409 ("fale com o consultório")', r.status === 409 && r.dados.fechada === true && /consultório/.test(r.dados.erros[0]), r.texto.slice(0, 160));
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s1'], data: D1, ini: 600, cliente: { nome: 'Paciente Teste', whats: whats(1) } }, repeticao: novaRepeticao() }, { ip: '10.19.0.1' });
    check('agenda fechada: agendar dá 409', r.status === 409 && r.dados.fechada === true, r.status);
    r = await get(`/s/${KA}/painel`);
    check('painel sem sessão: página de entrar do consultório', r.status === 200 && /data-pagina="entrar"/.test(r.texto) && /Painel do consultório/.test(r.texto) && !/agenda-dados/.test(r.texto) &&
      !/barbearia/i.test(r.texto), r.status);
    r = await get(`/s/${KA}/privacidade`);
    check('privacidade do consultório: só nome e WhatsApp, nenhuma informação de saúde, e o responsável técnico', r.status === 200 && /data-nicho="odontologia"/.test(r.texto) &&
      /seu nome e seu WhatsApp\. Nada além disso/.test(r.texto) && /não pede informações de saúde/.test(r.texto) && /Paciente removido/.test(r.texto) &&
      semTags(r.texto).includes('Responsável técnico: Helena Prado Costa · CRO-MG 23456') && r.texto.includes('<span class="of-cro">CRO-MG 23456</span>') && !/barbearia/i.test(r.texto), r.status);
    const extras = await Promise.all([get(`/s/${KA}/tema.css`), get(`/s/${KA}/icone.svg`)]);
    check('tema e ícone do consultório abrem', extras[0].status === 200 && /text\/css/.test(extras[0].h.get('content-type')) && extras[1].status === 200, extras.map(x => x.status).join(','));

    // ─── 3. Entrar no painel ───────────────────────────────────────────────────
    r = await pedir('POST', `/s/${KA}/entrar`, { form: { senha: 'senha-errada-123' }, ip: '10.2.0.1' });
    check('senha errada: volta para a página de entrar, sem cookie', r.status === 303 && r.local === `/s/${KA}/painel?erro=senha` && !r.setCookie.some(c => c.startsWith('gbl_dono=')), `${r.status} ${r.local}`);
    const donoA = aparelho();
    r = await pedir('POST', `/s/${KA}/entrar`, { form: { senha: senhaA }, ap: donoA, ip: '10.2.0.2' });
    const ck = r.setCookie.find(c => c.startsWith('gbl_dono=')) || '';
    check('senha certa: cookie HttpOnly, SameSite=Lax, só no caminho do consultório', r.status === 303 && r.local === `/s/${KA}/painel` && /HttpOnly/i.test(ck) && /SameSite=Lax/i.test(ck) &&
      ck.includes(`Path=/s/${KA}`) && ck.startsWith(`gbl_dono=${KA}.1.`), ck);
    r = await get(`/s/${KA}/painel`, { ap: donoA });
    check('painel do consultório: abas Pacientes e Atendimentos, "Ver como paciente", sem "barbearia"', r.status === 200 && /data-pagina="painel"/.test(r.texto) && /Painel do consultório/.test(r.texto) &&
      />Pacientes</.test(r.texto) && />Atendimentos</.test(r.texto) && /Ver como paciente/.test(r.texto) && !/barbearia/i.test(r.texto) && (dadosDaPagina(r.texto) || {}).oficial === true, r.status);
    r = await get(`/s/${KA}/api/painel`, { ap: donoA });
    check('API do painel: o que falta para abrir, com o texto do consultório', r.status === 200 && r.dados.db.nicho === 'odontologia' && r.dados.conta.pendencias.length === 3 &&
      /atendimentos/.test(r.dados.conta.pendencias[0].texto) && /tipo de confirmação/.test(r.dados.conta.pendencias[0].texto), r.texto.slice(0, 200));

    // ─── 4. O consultório prepara a agenda ─────────────────────────────────────
    const acao = (ap, a, dados, o = {}) => post(`/s/${o.codigo || KA}/api/painel/acoes`, { acao: a, dados }, { ap, ip: o.ip || '10.3.0.1' });
    r = await acao(donoA, 'agenda-abrir', {});
    check('abrir a agenda antes da lista completa dá 422', r.status === 422 && r.dados.erros.length === 3, r.texto.slice(0, 200));
    r = await acao(donoA, 'servico', { id: 's1', nome: 'Avaliação', duracao: 30, preco: '150,00', confirmacao: 'automatica', ativo: true });
    check('atendimento revisado com confirmação na hora: ativo, sem preço (o consultório não mostra valores)', r.status === 200 && r.dados.servico.ativo === true && r.dados.servico.revisar === false &&
      r.dados.servico.confirmacao === 'automatica' && r.dados.servico.preco === null, r.texto.slice(0, 200));
    r = await acao(donoA, 'servico', { id: 's2', nome: 'Limpeza', duracao: 45, confirmacao: 'automatica', ativo: true });
    const rRet = await acao(donoA, 'servico', { id: 'ret', nome: 'Consulta de retorno', duracao: 30, confirmacao: 'consultorio', ativo: true });
    check('atendimento "o consultório confirma"', r.status === 200 && rRet.status === 200 && rRet.dados.servico.confirmacao === 'consultorio', rRet.texto.slice(0, 200));
    r = await acao(donoA, 'profissional', { id: '', nome: 'Dra. Helena Prado Costa', cro: 'abc', cor: 1, servicos: ['s1', 's2', 'ret'], ativo: true });
    check('CRO do profissional conferido no servidor (422)', r.status === 422 && /Confira o CRO/.test(r.dados.erros.join(' ')), r.texto.slice(0, 200));
    r = await acao(donoA, 'profissional', { id: '', nome: 'Dra. Helena Prado Costa', cro: 'mg 23456', cor: 1, servicos: ['s1', 's2', 'ret'], ativo: true });
    const pH = r.dados && r.dados.profissional && r.dados.profissional.id;
    check('profissional com CRO (no formato do conselho) e a inicial sem o título ("Dra. Helena" → H)', r.status === 200 && r.dados.profissional.cro === 'CRO-MG 23456' &&
      r.dados.profissional.iniciais === 'H', r.texto.slice(0, 200));
    r = await acao(donoA, 'profissional', { id: '', nome: 'Dr. Rafael Nunes', cor: 2, servicos: ['s1', 's2', 'ret'], ativo: true });
    const pR = r.dados && r.dados.profissional && r.dados.profissional.id;
    check('profissional sem CRO informado (opcional)', r.status === 200 && r.dados.profissional.cro === '' && pR && pR !== pH, r.texto.slice(0, 200));
    r = await acao(donoA, 'funcionamento', FUNC);
    check('o consultório confirma o horário', r.status === 200 && r.dados.db.config.horarioConfirmado === true && r.dados.conta.pendencias.every(p => p.ok), r.texto.slice(0, 200));
    r = await acao(donoA, 'agenda-abrir', {});
    check('lista completa: a agenda abre para os pacientes', r.status === 200 && r.dados.conta.agendaAberta === true, r.texto.slice(0, 200));
    r = await get('/api/leads/cons-a/oficial', { ap: gbl });
    check('quadro da GBL: agenda aberta, 3 atendimentos e 2 profissionais', r.dados.agendaAberta === true && r.dados.contagens.servicosAtivos === 3 && r.dados.contagens.profissionaisAtivos === 2 &&
      r.dados.contagens.servicosRevisar === 4, JSON.stringify(r.dados.contagens));

    // ─── 5. Agendar ────────────────────────────────────────────────────────────
    r = await get(`/s/${KA}/agendar`);
    const pg = dadosDaPagina(r.texto) || {};
    check('página do agendamento do consultório: textos, privacidade e responsável técnico', r.status === 200 && /oficial-agendar\.js/.test(r.texto) && /data-nicho="odontologia"/.test(r.texto) &&
      /<title>Agendar consulta/.test(r.texto) && /Agende sua consulta/.test(r.texto) && /Não pedimos informações de saúde/.test(r.texto) &&
      semTags(r.texto).includes('Responsável técnico: Helena Prado Costa · CRO-MG 23456') && !/barbearia/i.test(r.texto), r.status);
    check('dados da página: só os atendimentos revisados, com o tipo de confirmação; profissionais com CRO', pg.oficial === true && pg.base.nicho === 'odontologia' &&
      pg.base.servicos.map(s => `${s.id}:${s.confirmacao}`).join(',') === 's1:automatica,s2:automatica,ret:consultorio' &&
      pg.base.profissionais.map(p => p.cro).join('|') === 'CRO-MG 23456|', JSON.stringify(pg.base && pg.base.servicos).slice(0, 200));

    // 20 pedidos ao mesmo tempo para o mesmo horário, confirmação na hora: só 1 confirma (o 201 só sai com o agendamento no disco)
    const disputa = async (servico, ini, base, rede) => {
      const pedidos = Array.from({ length: 20 }, (_, i) => ({
        corpo: { pedido: { servicos: [servico], profissional: pH, data: D1, ini, cliente: { nome: `Paciente ${base + i}`, whats: whats(base + i) } }, repeticao: novaRepeticao() },
        ip: `10.${rede}.0.${i + 1}`
      }));
      const noDisco = [];
      const respostas = await Promise.all(pedidos.map(p => post(`/s/${KA}/api/agendamentos`, p.corpo, { ip: p.ip }).then(x => {
        if (x.status === 201) noDisco.push(fs.readFileSync(arqAgendaA, 'utf8').includes(x.dados.agendamento.codigo));
        return x;
      })));
      const criados = respostas.filter(x => x.status === 201);
      const ocupados = respostas.filter(x => x.status === 409 && x.dados.conflito === true && /acabou de ser ocupado/.test(x.dados.erros.join(' ')));
      return { pedidos, respostas, criados, ocupados, noDisco };
    };
    const dA = await disputa('s1', 600, 1000, 20);
    check('confirmação na hora: 20 pedidos ao mesmo tempo para o mesmo horário → só 1 confirma, 19 "acabou de ser ocupado"', dA.criados.length === 1 && dA.ocupados.length === 19 &&
      dA.criados[0].dados.agendamento.status === 'confirmado', dA.respostas.map(x => x.status).join(','));
    check('confirmação na hora: o 201 só sai com o agendamento já gravado no disco', dA.noDisco.length === 1 && dA.noDisco[0] === true);
    const dP = await disputa('ret', 720, 1100, 21);
    check('"o consultório confirma": 20 pedidos ao mesmo tempo → só 1 solicitação (aguardando), 19 recusados', dP.criados.length === 1 && dP.ocupados.length === 19 &&
      dP.criados[0].dados.agendamento.status === 'pendente', dP.respostas.map(x => x.status).join(','));
    check('"o consultório confirma": a solicitação também só é aceita depois de gravada', dP.noDisco.length === 1 && dP.noDisco[0] === true);
    const disco1 = lerJson(arqAgendaA).db.agendamentos;
    check('no disco: um agendamento confirmado e uma solicitação, nada mais', disco1.length === 2 && disco1.filter(a => a.status === 'confirmado').length === 1 &&
      disco1.filter(a => a.status === 'pendente').length === 1, disco1.map(a => a.status).join(','));
    const solic = dP.criados[0].dados;
    const iSolic = dP.respostas.indexOf(dP.criados[0]);
    r = await post(`/s/${KA}/api/agendamentos`, dP.pedidos[iSolic].corpo, { ip: dP.pedidos[iSolic].ip });
    check('o mesmo pedido de novo (clique duplo): devolve a mesma solicitação, sem gravar outra', r.status === 200 && r.dados.repetido === true && r.dados.agendamento.id === solic.agendamento.id &&
      lerJson(arqAgendaA).db.agendamentos.length === 2, `${r.status} ${r.texto.slice(0, 120)}`);
    r = await get(`/s/${KA}/api/agenda`);
    const pub = JSON.stringify(r.dados.publico);
    check('grade pública: a solicitação segura o horário (aparece só como ocupado, sem nome, WhatsApp nem "pendente")', r.status === 200 &&
      r.dados.publico.agendamentos.some(a => a.data === D1 && a.ini === 720 && a.profissional === pH) && r.dados.publico.agendamentos.every(a => a.status === 'confirmado') &&
      !/pendente|Paciente|whats|"codigo"|99\d{3}-\d{4}/i.test(pub), pub.slice(0, 200));
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: pH, data: D1, ini: 720, cliente: { nome: 'Paciente Atrasado', whats: whats(1200) } }, repeticao: novaRepeticao() }, { ip: '10.22.0.1' });
    check('o horário da solicitação não pode ser agendado por outro paciente (409)', r.status === 409 && r.dados.conflito === true, r.texto.slice(0, 160));
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s1', 's2'], profissional: pH, data: D2, ini: 600, cliente: { nome: 'Paciente Dois', whats: whats(1201) } }, repeticao: novaRepeticao() }, { ip: '10.22.0.2' });
    check('um atendimento por consulta: dois de uma vez dão 422', r.status === 422 && /Escolha só um atendimento por agendamento/.test(r.dados.erros.join(' ')), r.texto.slice(0, 160));
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s3'], profissional: pH, data: D2, ini: 600, cliente: { nome: 'Paciente Dois', whats: whats(1201) } }, repeticao: novaRepeticao() }, { ip: '10.22.0.2' });
    check('atendimento ainda "a revisar" não pode ser agendado', r.status === 422 && /Esse atendimento não está mais disponível/.test(r.dados.erros.join(' ')), r.texto.slice(0, 160));
    // O paciente informa só nome e WhatsApp: a observação (que poderia trazer informação de saúde) não é gravada
    const pedidoObs = { pedido: { servicos: ['s1'], profissional: pR, data: D2, ini: 660, cliente: { nome: 'Paciente Obs', whats: whats(1300), obs: 'Tenho dor no dente do siso' } }, repeticao: novaRepeticao() };
    r = await post(`/s/${KA}/api/agendamentos`, pedidoObs, { ip: '10.22.0.3' });
    const agObs = r.dados && r.dados.agendamento;
    check('observação do paciente: não é gravada nem devolvida', r.status === 201 && agObs.cliente.obs === '' && !fs.readFileSync(arqAgendaA, 'utf8').includes('siso') && !r.texto.includes('siso'),
      r.texto.slice(0, 200));
    const chaveObs = r.dados && r.dados.chave;

    // Limite por paciente: a solicitação que aguarda também conta
    const wL = whats(1400);
    const meusL = [];
    for (const [servico, ini] of [['ret', 600], ['s1', 660], ['s1', 720], ['s1', 780]]) {
      r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: [servico], profissional: pR, data: D3, ini, cliente: { nome: 'Paciente Frequente', whats: wL } }, repeticao: novaRepeticao() }, { ip: '10.23.0.1' });
      if (r.status === 201) meusL.push(r.dados);
    }
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: pR, data: D3, ini: 900, cliente: { nome: 'Paciente Frequente', whats: wL } }, repeticao: novaRepeticao() }, { ip: '10.23.0.2' });
    check('limite por paciente (4, contando a solicitação que aguarda): o quinto é recusado', meusL.length === 4 && meusL[0].agendamento.status === 'pendente' && r.status === 422 &&
      /já tem 4 agendamentos marcados/.test(r.dados.erros.join(' ')) && /fale com o consultório/.test(r.dados.erros.join(' ')), `${meusL.length} ${r.status} ${r.texto.slice(0, 160)}`);
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: pH, data: D3, ini: 600, cliente: { nome: 'Paciente Frequente', whats: wL } }, repeticao: novaRepeticao() }, { ip: '10.23.0.3' });
    check('o mesmo WhatsApp não fica em dois horários ao mesmo tempo (mesmo com a solicitação aguardando)', r.status === 422 && /já tem um agendamento nesse horário/.test(r.dados.erros.join(' ')),
      r.texto.slice(0, 160));

    // ─── 6. Confirmar e recusar ────────────────────────────────────────────────
    r = await post(`/s/${KA}/api/meus`, { itens: [{ id: solic.agendamento.id, chave: solic.chave }] }, { ip: '10.30.0.1' });
    check('o paciente vê a solicitação como "aguardando"', r.status === 200 && r.dados.itens.length === 1 && r.dados.itens[0].agendamento.status === 'pendente', r.texto.slice(0, 160));
    r = await get('/api/leads/cons-a/oficial', { ap: gbl });
    check('quadro da GBL: conta as solicitações aguardando', r.dados.contagens.solicitacoes === 2, JSON.stringify(r.dados.contagens));
    r = await acao(null, 'confirmar', { id: solic.agendamento.id });
    check('confirmar sem sessão dá 401', r.status === 401, r.status);
    r = await acao(donoA, 'confirmar', { id: solic.agendamento.id });
    check('o consultório confirma a solicitação', r.status === 200 && r.dados.agendamento.status === 'confirmado', r.texto.slice(0, 160));
    r = await acao(donoA, 'confirmar', { id: solic.agendamento.id });
    check('confirmar de novo: 422 "já está confirmado"', r.status === 422 && /já está confirmado/.test(r.dados.erros.join(' ')), r.texto.slice(0, 160));
    r = await post(`/s/${KA}/api/meus`, { itens: [{ id: solic.agendamento.id, chave: solic.chave }] }, { ip: '10.30.0.1' });
    const itConf = r.dados && r.dados.itens[0];
    check('o paciente vê "confirmado", com a resposta do consultório no histórico', itConf && itConf.agendamento.status === 'confirmado' &&
      itConf.agendamento.historico.map(h => h.acao).join(',') === 'solicitado,confirmacao', JSON.stringify(itConf && itConf.agendamento.historico));
    const solL = meusL[0];
    r = await acao(donoA, 'recusar', { id: solL.agendamento.id, motivo: 'Agenda do Dr. Rafael cheia nessa semana' });
    check('o consultório recusa uma solicitação (com motivo interno)', r.status === 200 && r.dados.agendamento.status === 'cancelado' && r.dados.agendamento.recusado === true, r.texto.slice(0, 160));
    r = await post(`/s/${KA}/api/consultar`, { codigo: solL.agendamento.codigo, whats: wL }, { ip: '10.30.0.2' });
    check('o paciente vê a recusa, sem o motivo que o consultório anotou', r.status === 200 && r.dados.agendamento.status === 'cancelado' &&
      r.dados.agendamento.historico.some(h => h.acao === 'recusado' && h.por === 'dono' && !h.motivo) && !r.texto.includes('cheia'), r.texto.slice(0, 200));
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s1'], profissional: pR, data: D3, ini: 600, cliente: { nome: 'Paciente Novo', whats: whats(1500) } }, repeticao: novaRepeticao() }, { ip: '10.23.0.4' });
    check('depois da recusa, o horário fica livre para outro paciente', r.status === 201 && r.dados.agendamento.status === 'confirmado', r.texto.slice(0, 160));
    r = await acao(donoA, 'recusar', { id: solL.agendamento.id });
    check('recusar de novo: 422', r.status === 422, r.status);
    // O paciente cancela: o motivo não é gravado (poderia trazer informação de saúde)
    r = await post(`/s/${KA}/api/agendamentos/${agObs.id}/cancelar`, { chave: chaveObs, motivo: 'Estou com dor de dente' }, { ip: '10.30.0.3' });
    const histObs = r.dados && r.dados.agendamento && r.dados.agendamento.historico;
    check('o paciente cancela: o motivo não é gravado', r.status === 200 && r.dados.agendamento.status === 'cancelado' && !fs.readFileSync(arqAgendaA, 'utf8').includes('Estou com dor') &&
      histObs.some(h => h.acao === 'cancelado' && !h.motivo), r.texto.slice(0, 200));
    r = await get(`/s/${KA}/api/painel`, { ap: donoA });
    const noPainel = r.dados.db.agendamentos.find(a => a.id === solic.agendamento.id);
    check('o painel mostra a consulta do site confirmada pelo consultório', noPainel && noPainel.origem === 'site' && noPainel.status === 'confirmado' && noPainel.cliente.whats &&
      noPainel.historico.some(h => h.acao === 'confirmacao' && h.por === 'dono'), JSON.stringify(noPainel && noPainel.historico));

    // ─── 7. Falha na gravação: nada confirmado ─────────────────────────────────
    await post('/api/test/agenda/falhar', { n: 1 }, { ap: gbl });
    const antes = fs.readFileSync(arqAgendaA);
    r = await post(`/s/${KA}/api/agendamentos`, { pedido: { servicos: ['s2'], profissional: pH, data: D3, ini: 960, cliente: { nome: 'Paciente Falha', whats: whats(1600) } }, repeticao: novaRepeticao() }, { ip: '10.25.0.1' });
    check('falha na gravação: nada confirmado (503) e o arquivo igual', r.status === 503 && /nada foi alterado/.test(r.dados.erros.join(' ')) && Buffer.compare(antes, fs.readFileSync(arqAgendaA)) === 0,
      `${r.status} ${r.texto.slice(0, 120)}`);

    // ─── 8. Uma sessão não abre outra empresa ──────────────────────────────────
    const donoB = aparelho();
    await pedir('POST', `/s/${KB}/entrar`, { form: { senha: senhaB }, ap: donoB, ip: '10.2.1.1' });
    const donoBar = aparelho();
    await pedir('POST', `/s/${BAR}/entrar`, { form: { senha: senhaBar }, ap: donoBar, ip: '10.2.1.2' });
    const [sB, sBar, sA] = await Promise.all([get(`/s/${KB}/api/painel`, { ap: donoB }), get(`/s/${BAR}/api/painel`, { ap: donoBar }), get(`/s/${KA}/api/painel`, { ap: donoA })]);
    check('cada um entra no próprio painel', sB.status === 200 && sBar.status === 200 && sA.status === 200, `${sB.status} ${sBar.status} ${sA.status}`);
    const cruz = await Promise.all([get(`/s/${KB}/api/painel`, { ap: donoA }), get(`/s/${BAR}/api/painel`, { ap: donoA }), get(`/s/${KA}/api/painel`, { ap: donoBar }),
      get(`/s/${KA}/api/painel`, { ap: donoB }), acao(donoA, 'servico', { id: 's1', nome: 'Avaliação', duracao: 30, confirmacao: 'automatica', ativo: true }, { codigo: KB }),
      get(`/s/${KB}/painel`, { ap: donoA })]);
    check('a sessão de um consultório não abre outro consultório nem a barbearia (e a da barbearia não abre o consultório)',
      cruz.slice(0, 5).every(x => x.status === 401) && /data-pagina="entrar"/.test(cruz[5].texto), cruz.map(x => x.status).join(','));
    const forjar = (ap, codigo) => {
      const [, ver, exp, sig] = ap.cookies.get('gbl_dono').split('.');
      const f = aparelho();
      f.cookies.set('gbl_dono', [codigo, ver, exp, sig].join('.'));
      return f;
    };
    const forjados = await Promise.all([get(`/s/${KB}/api/painel`, { ap: forjar(donoA, KB) }), get(`/s/${KA}/api/painel`, { ap: forjar(donoBar, KA) }),
      get(`/s/${BAR}/api/painel`, { ap: forjar(donoA, BAR) })]);
    check('cookie com o código de outra empresa (assinatura de outra) não entra', forjados.every(x => x.status === 401), forjados.map(x => x.status).join(','));
    check('nenhuma dessas tentativas mudou a agenda do outro consultório', lerJson(path.join(PASTA, KB, 'agenda.json')).db.servicos.every(s => s.revisar === true));
    r = await get(`/s/${KA}/painel`, { ap: gbl });
    check('a GBL abre o painel do consultório com a faixa "Acesso da GBL"', r.status === 200 && /of-faixa-gbl/.test(r.texto) && /consultório/.test(r.texto), r.status);

    // ─── 9. Quadro da GBL: dados do consultório, suspender, apagar ─────────────
    r = await put('/api/leads/cons-a/oficial/consultorio', { consultorio: { ...RT_A, cro: 'MG' } }, { ap: gbl });
    const rTxt = await put('/api/leads/cons-a/oficial/consultorio', { consultorio: { ...RT_A, texto: 'Resultados garantidos em 2 sessões.' } }, { ap: gbl });
    check('dados do consultório conferidos no servidor (CRO sem número, promessa no texto: 400)', r.status === 400 && r.dados.campos.cro && rTxt.status === 400 && rTxt.dados.campos.texto,
      `${r.status} ${rTxt.status}`);
    r = await put('/api/leads/cons-a/oficial/consultorio', { consultorio: { ...RT_A, especialidades: 'Ortodontia e Implantodontia', texto: 'Consultas com hora marcada e cada etapa conversada antes.' } }, { origem: false });
    check('mudar os dados sem entrar no sistema da GBL dá 401', r.status === 401, r.status);
    r = await put('/api/leads/cons-a/oficial/consultorio', { consultorio: { ...RT_A, especialidades: 'Ortodontia e Implantodontia', texto: 'Consultas com hora marcada e cada etapa conversada antes.' } }, { ap: gbl });
    check('a GBL atualiza os dados do consultório (e o histórico registra)', r.status === 200 && r.dados.ficha.oficial.consultorio.especialidades === 'Ortodontia e Implantodontia' &&
      r.dados.ficha.oficial.eventos.some(e => e.tipo === 'consultorio' && /atualizados/.test(e.texto)), r.texto.slice(0, 200));
    r = await put('/api/leads/barb-a/oficial/consultorio', { consultorio: RT_A }, { ap: gbl });
    check('a barbearia não tem esses dados (400)', r.status === 400, r.status);
    r = await post('/api/leads/cons-b/oficial/suspender', {}, { ap: gbl });
    const [sAg, sPn] = await Promise.all([get(`/s/${KB}/agendar`), get(`/s/${KB}/api/painel`, { ap: donoB })]);
    check('suspender o consultório: agendamento fora do ar ("fale com o consultório") e painel bloqueado', r.status === 200 && sAg.status === 503 && /Fale com o consultório/.test(sAg.texto) &&
      sPn.status === 401, `${r.status} ${sAg.status} ${sPn.status}`);
    r = await get(`/s/${KB}/painel`);
    check('página de entrar do consultório suspenso', /O painel deste consultório está suspenso/.test(r.texto));
    await post('/api/leads/cons-b/oficial/reativar', {}, { ap: gbl });
    r = await pedir('DELETE', '/api/leads/cons-a', { ap: gbl });
    check('consultório com a versão oficial não pode ser apagado (409)', r.status === 409 && /Este consultório/.test(r.dados.error) && fs.existsSync(pastaA), r.texto.slice(0, 160));

    // ─── 10. Site oficial (.zip) ───────────────────────────────────────────────
    const baixar = async (id) => {
      const resp = await fetch(`${BASE}/api/leads/${id}/previa/exportar.zip`, { headers: { Cookie: `sites_sessao=${gbl.cookies.get('sites_sessao')}` } });
      const buf = Buffer.from(await resp.arrayBuffer());
      return { status: resp.status, zip: resp.status === 200 ? lerZip(buf) : {}, texto: resp.status === 200 ? '' : buf.toString('utf8') };
    };
    let z = await baixar('cons-c');
    check('.zip exige o CRO: consultório sem a versão oficial dá 409 (com o que fazer)', z.status === 409 && /CRO do responsável técnico/.test(z.texto), `${z.status} ${z.texto.slice(0, 160)}`);
    z = await baixar('cons-a');
    const html = z.zip['index.html'] || '';
    const leia = z.zip['LEIA-ME.txt'] || '';
    check('.zip com a agenda aberta: os botões levam ao agendamento de verdade, só nos atendimentos ativos', z.status === 200 && html.includes(`${BASE}/s/${KA}/agendar?servico=s1`) &&
      html.includes(`${BASE}/s/${KA}/agendar?servico=s2`) && !/agendar\?servico=s[3-6]\b/.test(html) && !/href="\/p\//.test(html), Object.keys(z.zip).join(','));
    check('.zip: o responsável técnico e o CRO no rodapé (o CRO sem quebrar); a equipe da conta, com o CRO de quem informou',
      semTags(html).includes('Responsável técnico: Helena Prado Costa · CRO-MG 23456') && html.includes('<span class="od-cro">CRO-MG 23456</span>') &&
      /Dentista · CRO-MG 23456/.test(semTags(html)) && /Dr\. Rafael Nunes/.test(html));
    check('.zip: a equipe em placas numeradas, sem círculo de iniciais (os nomes com o título)', /class="od-placa-n" aria-hidden="true">01</.test(html) &&
      /class="od-placa-n" aria-hidden="true">02</.test(html) && !/od-membro-av|od-prof-mono/.test(html) && /<h3>Dra\. Helena/.test(html),
      (html.match(/class="od-placa-n"[^<]*</g) || []).join(' '));
    check('.zip: nenhum item nem nota de exemplo, sem a faixa da demonstração', !/de exemplo|class="etiqueta|Demonstração não oficial|faixa-gbl/i.test(html) && /data-modo="oficial"/.test(html));
    check('.zip: o LEIA-ME explica o agendamento online e traz o responsável técnico', /AGENDAMENTO ONLINE/.test(leia) && leia.includes(`${BASE}/s/${KA}/agendar`) && /Helena Prado Costa/.test(leia),
      leia.slice(0, 200));
    z = await baixar('cons-b');
    const htmlB = z.zip['index.html'] || '';
    check('.zip com a agenda ainda fechada: sai (com o CRO), sem botão para a agenda fechada', z.status === 200 && !htmlB.includes(`/s/${KB}/agendar`) &&
      semTags(htmlB).includes('Responsável técnico: Marcos Teixeira Lima · CRO-SP 98765') && /AGENDAMENTO ONLINE/.test(z.zip['LEIA-ME.txt'] || ''), `${z.status} ${Object.keys(z.zip).length}`);

    // ─── 11. A demonstração não grava nada no servidor ─────────────────────────
    const demo = await Promise.all([get('/p/clinica-sorriso-leve-a1b2c3'), get('/p/clinica-sorriso-leve-a1b2c3/agendar'), get('/p/clinica-sorriso-leve-a1b2c3/painel')]);
    const dadosDemo = dadosDaPagina(demo[1].texto) || {};
    check('a demonstração continua abrindo (site, agendamento e painel de exemplo)', demo.every(x => x.status === 200) && /data-modo="demo"/.test(demo[1].texto), demo.map(x => x.status).join(','));
    check('a demonstração não usa a agenda de verdade (sem API, sem o código da conta)', !dadosDemo.api && !dadosDemo.oficial && !demo.some(x => x.texto.includes(`/s/${KA}`)),
      JSON.stringify(Object.keys(dadosDemo)));
    const pedidoDemo = { pedido: { servicos: ['s1'], data: D1, ini: 600, cliente: { nome: 'Paciente Demo', whats: whats(1700) } } };
    const tentativas = await Promise.all([post('/p/clinica-sorriso-leve-a1b2c3/api/agendamentos', pedidoDemo, { ip: '10.40.0.1' }),
      post('/p/clinica-sorriso-leve-a1b2c3/agendar', pedidoDemo, { ip: '10.40.0.2' }),
      post('/p/clinica-sorriso-leve-a1b2c3/api/agendamentos', pedidoDemo, { ap: gbl, ip: '10.40.0.3' }),
      post('/p/clinica-sorriso-leve-a1b2c3/agendar', pedidoDemo, { ap: gbl, ip: '10.40.0.4' })]);
    check('não existe rota que grave pela demonstração (o visitante vai para o login; com a sessão da GBL, 404)',
      tentativas.slice(0, 2).every(x => x.status === 302 && x.local === '/login') && tentativas.slice(2).every(x => x.status === 404), tentativas.map(x => `${x.status} ${x.local}`).join(','));
    check('a demonstração não grava nada: em consultorios/ só as duas contas ativadas e o segredo', JSON.stringify(fs.readdirSync(PASTA).sort()) === JSON.stringify(['.segredo', KA, KB].sort()) &&
      !fs.readdirSync(dataDir).some(f => /agenda/i.test(f)), fs.readdirSync(PASTA).join(','));
    check('o servidor não registrou dados dos pacientes', !/Paciente|99\d{3}-\d{4}|siso|Estou com dor/.test(srv.saida()), srv.saida().slice(-300));

    // ─── 12. Fotos autorizadas pelo consultório (só no site oficial) ───────────
    const PASTA_FOTOS = path.join(PASTA, KA, 'fotos');
    const arquivosDeFotos = () => (fs.existsSync(PASTA_FOTOS) ? fs.readdirSync(PASTA_FOTOS).sort() : []);
    const fotosDaConta = () => lerJson(path.join(PASTA, KA, 'conta.json')).fotos || [];
    const enviar = (buf, q, o = {}) => pedir('POST', `/api/leads/${o.lead || 'cons-a'}/oficial/fotos?${new URLSearchParams({ autorizado: '1', ...q })}`,
      { corpo: buf, tipo: o.tipo || 'image/jpeg', ap: o.ap === undefined ? gbl : o.ap, origem: o.origem });
    const jpgRecepcao = await fotoDeTeste(1200, 1600, 1);
    // Guardada em pé (1200 × 1600) com a orientação 6 da câmera: aparece deitada (1600 × 1200), com o canto vermelho em cima, à direita
    const jpgExif = Buffer.concat([jpgRecepcao.subarray(0, 2), exifCom({ orientacao: 6 }), jpgRecepcao.subarray(2)]);
    r = await get('/api/leads/cons-a', { ap: gbl });
    const possiveis = (r.dados && r.dados.oficial && r.dados.oficial.retratosPossiveis) || [];
    check('ficha: nenhuma foto ainda, até 9 do consultório, e os retratos possíveis (responsável técnico e os 2 profissionais ativos)',
      r.status === 200 && Array.isArray(r.dados.oficial.fotos) && !r.dados.oficial.fotos.length && r.dados.oficial.fotosLimite === 9 && possiveis.length === 3 &&
      possiveis[0].quem === 'rt' && possiveis[0].nome === 'Helena Prado Costa' && possiveis.some(p => p.quem === `p:${pR}` && p.nome === 'Dr. Rafael Nunes'), JSON.stringify(possiveis));

    // Recusas: nada gravado
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(4000, 1)]);
    const pngPequeno = await fotoDeTeste(700, 500, 2, 'image/png');
    const transp = new Jimp({ width: 800, height: 800, color: 0x336699ff });
    for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) transp.setPixelColor(0x00000000, x, y);
    const pngTransp = await transp.getBuffer('image/png');
    const recusas = {
      semLogin: await enviar(jpgExif, { tipo: 'consultorio', local: 'recepcao' }, { ap: null, origem: false }),
      semAutorizacao: await pedir('POST', '/api/leads/cons-a/oficial/fotos?tipo=consultorio&local=recepcao', { corpo: jpgExif, tipo: 'image/jpeg', ap: gbl }),
      semTipo: await enviar(jpgExif, {}),
      quemInvalido: await enviar(jpgExif, { tipo: 'retrato', quem: 'p:naoexiste1' }),
      localInvalido: await enviar(jpgExif, { tipo: 'consultorio', local: 'cozinha' }),
      heic: await enviar(heic, { tipo: 'consultorio', local: 'recepcao' }, { tipo: 'image/heic' }),
      heicComoJpeg: await enviar(heic, { tipo: 'consultorio', local: 'recepcao' }),
      pngComoJpeg: await enviar(pngTransp, { tipo: 'consultorio', local: 'recepcao' }),
      texto: await enviar(Buffer.from('não é foto'), { tipo: 'consultorio', local: 'recepcao' }, { tipo: 'text/plain' }),
      grande: await enviar(Buffer.concat([jpgExif, Buffer.alloc(12 * 1024 * 1024 + 1 - jpgExif.length)]), { tipo: 'consultorio', local: 'recepcao' }),
      pequena: await enviar(pngPequeno, { tipo: 'consultorio', local: 'sala' }, { tipo: 'image/png' }),
      transparente: await enviar(pngTransp, { tipo: 'consultorio', local: 'sala' }, { tipo: 'image/png' }),
      barbearia: await enviar(jpgExif, { tipo: 'consultorio', local: 'recepcao' }, { lead: 'barb-a' }),
      semVersaoOficial: await enviar(jpgExif, { tipo: 'consultorio', local: 'recepcao' }, { lead: 'cons-c' })
    };
    const st = Object.fromEntries(Object.entries(recusas).map(([k, v]) => [k, v.status]));
    const erroDe = (k) => (recusas[k].dados && recusas[k].dados.error) || '';
    check('envio de foto sem entrar no sistema da GBL: 401', st.semLogin === 401, JSON.stringify(st));
    check('sem a autorização marcada, sem o tipo, retrato de quem não está na agenda, local que não existe: 400 com o que fazer',
      st.semAutorizacao === 400 && /autorização/.test(erroDe('semAutorizacao')) && st.semTipo === 400 && /tipo da foto/.test(erroDe('semTipo')) &&
      st.quemInvalido === 400 && /responsável técnico ou um profissional ativo/.test(erroDe('quemInvalido')) && st.localInvalido === 400 && /onde a foto foi tirada/.test(erroDe('localInvalido')),
      JSON.stringify(st));
    check('HEIC (pelo tipo ou pelos bytes): 415 com a dica do iPhone ("Mais compatível")', st.heic === 415 && st.heicComoJpeg === 415 &&
      /HEIC/.test(erroDe('heic')) && /Mais compatível/.test(erroDe('heicComoJpeg')), JSON.stringify(st));
    check('tipo que não bate com os bytes e arquivo que não é foto: 415', st.pngComoJpeg === 415 && /não é de uma foto JPEG ou PNG/.test(erroDe('pngComoJpeg')) &&
      st.texto === 415 && /JPEG ou PNG/.test(erroDe('texto')), JSON.stringify(st));
    check('mais de 12 MB: 413', st.grande === 413 && /12 MB/.test(erroDe('grande')), JSON.stringify(st));
    check('foto pequena (lado menor < 600 px) e PNG com partes transparentes: 422 com o motivo', st.pequena === 422 && /700 × 500 px/.test(erroDe('pequena')) &&
      st.transparente === 422 && /transparentes/.test(erroDe('transparente')), JSON.stringify(st));
    check('barbearia: 400 (só consultório tem fotos autorizadas); consultório sem a versão oficial: 404', st.barbearia === 400 && /Só consultórios/.test(erroDe('barbearia')) &&
      st.semVersaoOficial === 404, JSON.stringify(st));
    check('as recusas não gravam nada (nenhum arquivo, nenhuma foto na conta)', !arquivosDeFotos().length && !fotosDaConta().length, arquivosDeFotos().join(','));

    // Foto do consultório com EXIF (orientação e GPS)
    r = await enviar(jpgExif, { tipo: 'consultorio', local: 'recepcao' });
    const idRecepcao = r.dados && r.dados.foto && r.dados.foto.id;
    const fRec = r.dados && r.dados.ficha && (r.dados.ficha.oficial.fotos || []).find(f => f.id === idRecepcao);
    check('foto da recepção salva: a ficha mostra (girada: 1600 × 1200, texto alternativo padrão, autorização com data)', r.status === 200 && /^[a-f0-9]{12}$/.test(idRecepcao || '') && fRec &&
      fRec.tipo === 'consultorio' && fRec.local === 'recepcao' && fRec.w === 1600 && fRec.h === 1200 && fRec.alt === 'Recepção do consultório' && fRec.valeNoSite === true &&
      !Number.isNaN(Date.parse(fRec.autorizadoEm)), r.texto.slice(0, 300));
    check('3 larguras gravadas (480, 800, 1200), arquivos 600 na pasta 700, sem sobra do arquivo enviado',
      JSON.stringify(arquivosDeFotos()) === JSON.stringify([`${idRecepcao}-1200.jpg`, `${idRecepcao}-480.jpg`, `${idRecepcao}-800.jpg`]) &&
      arquivosDeFotos().every(f => (fs.statSync(path.join(PASTA_FOTOS, f)).mode & 0o777) === 0o600) && (fs.statSync(PASTA_FOTOS).mode & 0o777) === 0o700, arquivosDeFotos().join(','));
    const saidas = [480, 800, 1200].map(w => fs.readFileSync(path.join(PASTA_FOTOS, `${idRecepcao}-${w}.jpg`)));
    check('a foto preparada não tem EXIF nem GPS (sem bloco APP1, sem o texto marcador)', saidas.every(b => !marcadoresJpeg(b).includes(0xe1) && !b.includes(Buffer.from('Exif')) &&
      !b.includes(Buffer.from('GPS-SECRETO'))), saidas.map(b => marcadoresJpeg(b).map(m => m.toString(16)).join(' ')).join(' | '));
    const img1200 = await Jimp.read(saidas[2]);
    const vermelho = (x, y) => { const c = img1200.getPixelColor(x, y) >>> 8; return (c >> 16) > 200 && ((c >> 8) & 255) < 60 && (c & 255) < 60; };
    check('a foto saiu girada pela orientação da câmera (1200 × 900, canto vermelho em cima, à direita)', img1200.bitmap.width === 1200 && img1200.bitmap.height === 900 &&
      vermelho(1195, 4) && !vermelho(4, 4), `${img1200.bitmap.width}x${img1200.bitmap.height}`);
    const evFoto = (r.dados.ficha.oficial.eventos || []).find(e => e.tipo === 'foto');
    check('o histórico registra a foto autorizada', evFoto && /Foto autorizada: recepção/.test(evFoto.texto), JSON.stringify(evFoto));

    // Miniatura da ficha: só com login, nunca em cache compartilhado
    const mini = await fetch(`${BASE}/api/leads/cons-a/oficial/fotos/${idRecepcao}/480`, { headers: { Cookie: `sites_sessao=${gbl.cookies.get('sites_sessao')}` } });
    const miniBuf = Buffer.from(await mini.arrayBuffer());
    const [miniSem, miniOutra, miniLarg] = await Promise.all([get(`/api/leads/cons-a/oficial/fotos/${idRecepcao}/480`, { origem: false }),
      get('/api/leads/cons-a/oficial/fotos/abcdefabcdef/480', { ap: gbl }), get(`/api/leads/cons-a/oficial/fotos/${idRecepcao}/999`, { ap: gbl })]);
    check('miniatura na ficha: JPEG com login (private, no-store); sem login 401; foto que não existe ou largura fora da lista: não abre',
      mini.status === 200 && /image\/jpeg/.test(mini.headers.get('content-type')) && /private/.test(mini.headers.get('cache-control')) && /no-store/.test(mini.headers.get('cache-control')) &&
      miniBuf[0] === 0xff && miniBuf[1] === 0xd8 && miniSem.status === 401 && miniOutra.status === 404 && miniLarg.status !== 200,
      `${mini.status} ${mini.headers.get('cache-control')} ${miniSem.status} ${miniOutra.status} ${miniLarg.status}`);

    // Retratos: do responsável técnico e de um profissional; um retrato novo substitui o anterior
    r = await enviar(await fotoDeTeste(900, 1200, 3), { tipo: 'retrato', quem: 'rt' });
    const idRt1 = r.dados && r.dados.foto && r.dados.foto.id;
    check('retrato do responsável técnico salvo (texto alternativo com o nome)', r.status === 200 && r.dados.ficha.oficial.fotos.some(f => f.id === idRt1 && f.tipo === 'retrato' &&
      f.quem === 'rt' && f.nome === 'Helena Prado Costa' && f.alt === 'Retrato de Helena Prado Costa'), r.texto.slice(0, 200));
    r = await enviar(await fotoDeTeste(800, 1000, 4), { tipo: 'retrato', quem: `p:${pR}`, alt: 'Dr. Rafael Nunes no consultório' });
    const idRafael = r.dados && r.dados.foto && r.dados.foto.id;
    check('retrato de um profissional da agenda salvo (com o texto alternativo informado)', r.status === 200 && r.dados.ficha.oficial.fotos.some(f => f.id === idRafael &&
      f.nome === 'Dr. Rafael Nunes' && f.alt === 'Dr. Rafael Nunes no consultório'), r.texto.slice(0, 200));
    r = await enviar(await fotoDeTeste(900, 1100, 5), { tipo: 'retrato', quem: 'rt' });
    const idRt2 = r.dados && r.dados.foto && r.dados.foto.id;
    const retratosRt = r.dados && r.dados.ficha.oficial.fotos.filter(f => f.tipo === 'retrato' && f.quem === 'rt');
    check('retrato novo do responsável técnico substitui o anterior (os arquivos do antigo são apagados)', r.status === 200 && retratosRt.length === 1 && retratosRt[0].id === idRt2 &&
      !arquivosDeFotos().some(f => f.startsWith(idRt1)) && arquivosDeFotos().filter(f => f.startsWith(idRt2)).length === 3 &&
      r.dados.ficha.oficial.eventos.some(e => /no lugar do anterior/.test(e.texto)), arquivosDeFotos().join(','));
    // PNG opaco (com canal alfa, sem ponto transparente) passa
    r = await enviar(await fotoDeTeste(1000, 700, 6, 'image/png'), { tipo: 'consultorio', local: 'sala' }, { tipo: 'image/png' });
    const idSala = r.dados && r.dados.foto && r.dados.foto.id;
    check('PNG sem partes transparentes (mesmo com canal alfa) é aceito', r.status === 200 && idSala && arquivosDeFotos().filter(f => f.startsWith(idSala)).length === 3, r.texto.slice(0, 200));

    // Limite: até 9 fotos do consultório (a 10ª é recusada antes de receber a imagem)
    const locais = ['ambiente', 'equipamentos', 'fachada', 'sala', 'ambiente', 'equipamentos', 'ambiente'];
    const idsMais = [];
    for (let i = 0; i < locais.length; i++) {
      r = await enviar(await fotoDeTeste(i % 2 ? 1000 : 1200, i % 2 ? 1000 : 800, 10 + i), { tipo: 'consultorio', local: locais[i] });
      if (r.status === 200) idsMais.push(r.dados.foto.id);
    }
    const antesDaDecima = arquivosDeFotos().length;
    r = await enviar(await fotoDeTeste(1200, 800, 30), { tipo: 'consultorio', local: 'recepcao' });
    check('9 fotos do consultório: a 10ª dá 409 (remova uma antes) e nada é gravado', idsMais.length === 7 && r.status === 409 && /até 9 fotos/.test(r.dados.error) &&
      arquivosDeFotos().length === antesDaDecima && fotosDaConta().filter(f => f.tipo === 'consultorio').length === 9, `${idsMais.length} ${r.status} ${r.texto.slice(0, 120)}`);
    check('os retratos não contam no limite do consultório', fotosDaConta().filter(f => f.tipo === 'retrato').length === 2);

    // Site oficial (.zip): as fotos autorizadas no topo, no "Sobre", no responsável técnico, na equipe e na estrutura
    const baixarBin = async (id) => {
      const resp = await fetch(`${BASE}/api/leads/${id}/previa/exportar.zip`, { headers: { Cookie: `sites_sessao=${gbl.cookies.get('sites_sessao')}` } });
      return { status: resp.status, zip: resp.status === 200 ? lerZip(Buffer.from(await resp.arrayBuffer()), { bin: true }) : {} };
    };
    let zb = await baixarBin('cons-a');
    let htmlF = zb.zip['index.html'] ? zb.zip['index.html'].toString('utf8') : '';
    const leiaF = zb.zip['LEIA-ME.txt'] ? zb.zip['LEIA-ME.txt'].toString('utf8') : '';
    const usadas = [...new Set((htmlF.match(/fotos\/consultorio-[a-f0-9]{12}-(?:480|800|1200)\.jpg/g) || []))];
    const noZip = Object.keys(zb.zip).filter(n => n.startsWith('fotos/consultorio-'));
    check('.zip: a abertura com a foto da recepção (deitada), sem selo de ilustrativa', zb.status === 200 && htmlF.includes(`href="fotos/consultorio-${idRecepcao}-800.jpg"`) &&
      new RegExp(`<img[^>]*data-autorizada="${idRecepcao}"`).test(htmlF), usadas.join(' '));
    check('.zip: o retrato do responsável técnico (o novo) e o do profissional na equipe; o antigo não aparece',
      new RegExp(`class="od-rt-retrato"><img[^>]*data-autorizada="${idRt2}"`).test(htmlF) && new RegExp(`class="od-placa-retrato"><img[^>]*data-autorizada="${idRafael}"`).test(htmlF) &&
      !htmlF.includes(idRt1) && /od-placa com-retrato/.test(htmlF), (htmlF.match(/class="od-(?:rt|placa)-retrato">[^>]*>/g) || []).join(' | ').slice(0, 400));
    check('.zip: na equipe com retratos, quem ainda não tem foto ganha o painel com as iniciais (sem caixa vazia)',
      /<div class="od-placa-retrato od-placa-mono" aria-hidden="true"><span class="od-placa-ini">HC<\/span>/.test(htmlF), (htmlF.match(/od-placa-mono.{0,120}/) || [''])[0]);
    check('.zip: fotos do consultório na estrutura (galeria), com a foto inteira para ampliar', /id="estrutura"/.test(htmlF) && idsMais.some(id => htmlF.includes(`data-full="fotos/consultorio-${id}-1200.jpg"`)));
    const semSelo = htmlF.split('data-autorizada="').slice(1).every(parte => !/Imagem ilustrativa/.test(parte.slice(0, Math.max(0, parte.search(/<\/figure>|<\/div>|<\/li>/)) || 400)));
    check('.zip: nenhuma foto autorizada com o selo "Imagem ilustrativa"', semSelo && (htmlF.match(/data-autorizada="/g) || []).length >= 5, (htmlF.match(/data-autorizada="/g) || []).length);
    check('.zip: leva exatamente as fotos usadas, iguais às preparadas', usadas.length > 0 && JSON.stringify(noZip.sort()) === JSON.stringify(usadas.sort()) &&
      noZip.every(n => { const [, id, w] = /consultorio-([a-f0-9]{12})-(\d+)\.jpg$/.exec(n); return Buffer.compare(zb.zip[n], fs.readFileSync(path.join(PASTA_FOTOS, `${id}-${w}.jpg`))) === 0; }) &&
      !Object.keys(zb.zip).some(n => /\.envio-|consultorios\//.test(n)), `${usadas.length} ${noZip.length}`);
    check('.zip: o LEIA-ME registra as fotos autorizadas (quantidade e data) e como remover', /FOTOS AUTORIZADAS PELO CONSULTÓRIO/.test(leiaF) && /autoriza/i.test(leiaF) &&
      new RegExp(new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }).replace(/\//g, '\\/')).test(leiaF) && /Remover/.test(leiaF), leiaF.slice(leiaF.indexOf('FOTOS AUTORIZADAS'), leiaF.indexOf('FOTOS AUTORIZADAS') + 400));
    const demoF = await Promise.all([get('/p/clinica-sorriso-leve-a1b2c3'), get('/p/clinica-sorriso-leve-a1b2c3/agendar')]);
    check('a demonstração nunca usa as fotos autorizadas', demoF.every(x => x.status === 200 && !/data-autorizada|consultorio-[a-f0-9]{12}|\/oficial\/fotos\//.test(x.texto)) &&
      ![idRecepcao, idRt2, idRafael, idSala, ...idsMais].some(id => demoF.some(x => x.texto.includes(id))));

    // O retrato só vale com o mesmo nome: o responsável técnico mudou → fora do site
    r = await put('/api/leads/cons-a/oficial/consultorio', { consultorio: { ...RT_A, responsavel: 'Helena Prado Souza' } }, { ap: gbl });
    const rtFora = r.dados && r.dados.ficha.oficial.fotos.find(f => f.id === idRt2);
    zb = await baixarBin('cons-a');
    htmlF = zb.zip['index.html'] ? zb.zip['index.html'].toString('utf8') : '';
    check('responsável técnico com outro nome: o retrato antigo sai do site (a ficha avisa)', r.status === 200 && rtFora && rtFora.valeNoSite === false && !htmlF.includes(idRt2) &&
      !Object.keys(zb.zip).some(n => n.includes(idRt2)), JSON.stringify(rtFora));
    await put('/api/leads/cons-a/oficial/consultorio', { consultorio: RT_A }, { ap: gbl });

    // Remover: apaga os arquivos e tira do site
    r = await pedir('DELETE', `/api/leads/cons-a/oficial/fotos/${idRecepcao}`, { origem: false });
    check('remover sem entrar no sistema da GBL: 401 (nada apagado)', r.status === 401 && arquivosDeFotos().filter(f => f.startsWith(idRecepcao)).length === 3, r.status);
    r = await pedir('DELETE', `/api/leads/cons-a/oficial/fotos/${idRecepcao}`, { ap: gbl });
    check('remover: a foto sai da ficha e os arquivos são apagados (o histórico registra)', r.status === 200 && !r.dados.ficha.oficial.fotos.some(f => f.id === idRecepcao) &&
      !arquivosDeFotos().some(f => f.startsWith(idRecepcao)) && r.dados.ficha.oficial.eventos.some(e => /Foto removida: recepção/.test(e.texto)), r.texto.slice(0, 200));
    r = await pedir('DELETE', `/api/leads/cons-a/oficial/fotos/${idRecepcao}`, { ap: gbl });
    const rBar = await pedir('DELETE', `/api/leads/barb-a/oficial/fotos/${idSala}`, { ap: gbl });
    check('remover de novo: 404; pela barbearia: 400', r.status === 404 && rBar.status === 400 && arquivosDeFotos().filter(f => f.startsWith(idSala)).length === 3, `${r.status} ${rBar.status}`);
    zb = await baixarBin('cons-a');
    htmlF = zb.zip['index.html'] ? zb.zip['index.html'].toString('utf8') : '';
    check('.zip depois de remover: nada da foto removida', zb.status === 200 && !htmlF.includes(idRecepcao) && !Object.keys(zb.zip).some(n => n.includes(idRecepcao)));
    check('o servidor não registrou nada das fotos (EXIF, GPS ou nomes de arquivo)', !/GPS-SECRETO|Exif|\.envio-|consultorio-[a-f0-9]{12}/.test(srv.saida()), srv.saida().slice(-300));
  } finally {
    await parar(srv.app);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

(async () => {
  console.log(`Datas do teste: hoje ${HOJE}, agendamentos em ${D1}, ${D2} e ${D3}`);
  try { await principal(); } catch (e) { falhas++; console.log(`FALHA principal: ${e.stack || e.message}`); }
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})();
