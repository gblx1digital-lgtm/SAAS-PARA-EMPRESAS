/**
 * Testes da conexão com o WhatsApp por QR Code (src/whatsapp.js), sem internet: a biblioteca do WhatsApp é trocada
 * por uma simulada que se comporta como a de verdade (o QR, a leitura, o pedido de reconexão depois da leitura e as
 * quedas). Confere:
 * - uma conexão só: "Gerar outro QR" fecha a anterior sem que ela volte sozinha, e "Conectar" com um QR na tela ou já
 *   conectado não abre outra;
 * - avisos de uma conexão que já foi trocada não mudam o que o painel mostra;
 * - a leitura do QR: o pedido de reconexão do WhatsApp vira "QR Code lido. Terminando de conectar..." e conecta;
 * - quando o WhatsApp recusa antes de mostrar o QR, o painel diz o motivo (e não que o QR expirou);
 * - o QR que ninguém leu expira e para de tentar; 403 com o número conectado para e explica;
 * - a versão do WhatsApp Web: nunca mais antiga que a da biblioteca, e a consulta lenta não trava a conexão;
 * - Desconectar no meio da abertura não deixa uma conexão aberta; ao reiniciar, só reconecta sessão já pareada.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

process.env.NODE_ENV = 'test';
delete process.env.WHATSAPP_FAKE;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'whatsapp-conexao-'));

const whatsapp = require('../src/whatsapp');
const AUTH_DIR = path.join(process.env.DATA_DIR, 'whatsapp-auth');

let ok = 0;
let falhas = 0;
function check(nome, cond, detalhe = '') {
  if (cond) { ok++; console.log(`ok - ${nome}`); } else { falhas++; console.log(`FALHOU - ${nome}${detalhe ? ` (${detalhe})` : ''}`); }
}
const espera = (ms) => new Promise(r => setTimeout(r, ms));
async function ate(cond, ms = 2000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (cond()) return true; await espera(5); }
  return cond();
}

// ─── A biblioteca simulada ───────────────────────────────────────────────────
const VERSAO_DA_BIBLIOTECA = [2, 3000, 1056491763];
const erro = (statusCode, message) => Object.assign(new Error(message), { output: { statusCode } });
const sockets = [];
const lib = {
  aoCriar: null,                                        // o que cada conexão nova faz sozinha
  consulta: async () => ({ version: [2, 3000, 1], isLatest: true }), // versão publicada (mais antiga, de propósito)
  DEFAULT_CONNECTION_CONFIG: { version: VERSAO_DA_BIBLIOTECA },
  DisconnectReason: { loggedOut: 401, forbidden: 403, timedOut: 408, connectionClosed: 428, connectionReplaced: 440, restartRequired: 515 },
  Browsers: { macOS: (b) => ['Mac OS', b, '14.4.1'] },
  fetchLatestBaileysVersion: () => lib.consulta(),
  async useMultiFileAuthState(dir) {
    const arq = path.join(dir, 'creds.json');
    const creds = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : { noiseKey: 'chave-de-teste' };
    return { state: { creds, keys: {} }, saveCreds: async () => { if (fs.existsSync(dir)) fs.writeFileSync(arq, JSON.stringify(creds)); } };
  },
  default(opts) {
    // Como a biblioteca de verdade: end() fecha sem pressa e só depois avisa "close" (quando a conexão nova pode já
    // estar aberta). Esta também continua avisando depois de fechada, para conferir que o sistema ignora os avisos
    // de uma conexão que já foi trocada.
    const ev = new EventEmitter();
    const s = {
      opts, ev, fechada: false, user: null,
      async end(e) {
        if (s.fechada) return;
        s.fechada = true;
        await espera(3);
        ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: e, date: new Date() } });
      },
      async logout() { await s.end(erro(401, 'Intentional Logout')); },
      mostrarQr(codigo) { ev.emit('connection.update', { qr: codigo }); },
      parear(me) { opts.auth.creds.me = me; ev.emit('creds.update', { me }); },
      abrir(me) { s.user = me; ev.emit('connection.update', { connection: 'open' }); },
      fechar(code, msg) { return s.end(erro(code, msg)); }
    };
    sockets.push(s);
    if (lib.aoCriar) setImmediate(() => lib.aoCriar(s));
    return s;
  }
};
whatsapp._paraTestes(lib, { reconectar: 40, aposLerQr: 20, versao: 60 });
const abertas = () => sockets.filter(s => !s.fechada).length;
const ultima = () => sockets[sockets.length - 1];
const ME = { id: '5531999998888:3@s.whatsapp.net', name: 'GBL Teste' };

(async () => {
  // 1) Conectar: um QR, com a versão da biblioteca (a publicada é mais antiga)
  let st = await whatsapp.start(false, true);
  check('conectar: abre uma conexão', sockets.length === 1 && abertas() === 1, String(sockets.length));
  check('versão: a publicada mais antiga que a da biblioteca não é usada', JSON.stringify(sockets[0].opts.version) === JSON.stringify(VERSAO_DA_BIBLIOTECA), JSON.stringify(sockets[0].opts.version));
  sockets[0].mostrarQr('qr-1');
  await ate(() => whatsapp.status().status === 'qr' && whatsapp.status().qrDataUrl);
  const qr1 = whatsapp.status().qrDataUrl;
  check('conectar: o QR aparece no painel', whatsapp.status().status === 'qr' && /^data:image\/png/.test(qr1 || ''));
  check('antes de ler o QR, não há sessão salva', whatsapp.status().hasSession === false);

  // 2) "Conectar" de novo com o QR na tela não abre outra conexão
  await whatsapp.start(false, true);
  check('conectar com o QR na tela: não abre outra conexão', sockets.length === 1);

  // 3) "Gerar outro QR": a anterior fecha e não volta sozinha
  st = await whatsapp.start(true, true);
  check('gerar outro QR: a conexão anterior fecha', sockets[0].fechada && sockets.length === 2 && abertas() === 1);
  sockets[1].mostrarQr('qr-2');
  await ate(() => whatsapp.status().qrDataUrl && whatsapp.status().qrDataUrl !== qr1);
  const qr2 = whatsapp.status().qrDataUrl;
  await espera(150); // mais que a espera para reconectar
  check('gerar outro QR: a anterior não reconecta sozinha (uma conexão só)', sockets.length === 2 && abertas() === 1, `${sockets.length} criadas, ${abertas()} abertas`);
  sockets[0].mostrarQr('qr-velho');
  sockets[0].ev.emit('connection.update', { connection: 'open' });
  await espera(40);
  check('avisos da conexão trocada são ignorados (o QR e a situação não mudam)', whatsapp.status().qrDataUrl === qr2 && whatsapp.status().status === 'qr');

  // 4) Ler o QR: o WhatsApp pede para reconectar, e conecta
  sockets[1].parear(ME);
  await ate(() => whatsapp.status().hasSession);
  check('QR lido: a sessão fica salva', whatsapp.status().hasSession === true);
  await sockets[1].fechar(515, 'Stream Errored (restart required)');
  st = whatsapp.status();
  check('QR lido: o painel diz que está terminando de conectar', st.status === 'reconnecting' && st.lastError === 'QR Code lido. Terminando de conectar...', JSON.stringify(st.lastError));
  await ate(() => sockets.length === 3);
  check('QR lido: reconecta com a sessão salva', sockets.length === 3 && sockets[2].opts.auth.creds.me && sockets[2].opts.auth.creds.me.id === ME.id);
  sockets[2].abrir(ME);
  await ate(() => whatsapp.status().status === 'connected');
  st = whatsapp.status();
  check('conectado: número e nome no painel, uma conexão aberta', st.status === 'connected' && st.phone === '(31) 99999-8888' && st.name === 'GBL Teste' && abertas() === 1, JSON.stringify({ s: st.status, p: st.phone, a: abertas() }));
  await whatsapp.start(false, true);
  check('conectado: clicar em Conectar não abre outra conexão', sockets.length === 3);

  // 5) Queda comum: tenta de novo e volta
  await sockets[2].fechar(428, 'Connection Closed');
  check('queda: o painel diz o motivo e que vai tentar de novo', whatsapp.status().status === 'reconnecting' && /428/.test(whatsapp.status().lastError) && /Tentando de novo/.test(whatsapp.status().lastError));
  await ate(() => sockets.length === 4);
  ultima().abrir(ME);
  await ate(() => whatsapp.status().status === 'connected');
  check('queda: reconecta sozinho', whatsapp.status().status === 'connected' && abertas() === 1);

  // 6) 403 com o número conectado: para e explica
  await ultima().fechar(403, 'Connection Failure');
  const criadas403 = sockets.length;
  await espera(150);
  st = whatsapp.status();
  check('403 com o número conectado: para de tentar e explica', st.status === 'error' && /403/.test(st.lastError) && sockets.length === criadas403, JSON.stringify(st.lastError));

  // 7) Desconectar: apaga a sessão e não volta sozinho
  await whatsapp.start(false, true);
  await ate(() => sockets.length === criadas403 + 1);
  ultima().abrir(ME);
  await ate(() => whatsapp.status().status === 'connected');
  st = await whatsapp.logout();
  const criadasLogout = sockets.length;
  await espera(150);
  check('desconectar: sessão apagada, nada abre de novo', st.status === 'off' && !st.hasSession && !fs.existsSync(path.join(AUTH_DIR, 'creds.json')) && sockets.length === criadasLogout && abertas() === 0);

  // 8) O WhatsApp recusa antes do QR: o painel diz o motivo, não que o QR expirou
  let antes = sockets.length;
  lib.aoCriar = (s) => s.fechar(405, 'Connection Failure');
  await whatsapp.start(false, true);
  await ate(() => whatsapp.status().status === 'off');
  st = whatsapp.status();
  check('recusa antes do QR: para depois de 5 tentativas', sockets.length - antes === 5, String(sockets.length - antes));
  check('recusa antes do QR: o painel mostra o motivo, sem dizer que o QR expirou', /Não foi possível falar com o WhatsApp/.test(st.lastError) && /405/.test(st.lastError) && !/expirou/.test(st.lastError), JSON.stringify(st.lastError));

  // 9) QR que ninguém lê: expira e para
  antes = sockets.length;
  lib.aoCriar = (s) => { s.mostrarQr(`qr-${sockets.length}`); setTimeout(() => s.fechar(408, 'QR refs attempts ended'), 25); };
  await whatsapp.start(false, true);
  await ate(() => whatsapp.status().status === 'off');
  st = whatsapp.status();
  check('QR sem leitura: expira e para de tentar', sockets.length - antes === 5 && /expirou sem ser lido/.test(st.lastError), JSON.stringify({ n: sockets.length - antes, e: st.lastError }));
  lib.aoCriar = null;

  // 10) Versão: a publicada mais nova vale; consulta lenta ou com erro fica com a da biblioteca, sem travar
  lib.consulta = async () => ({ version: [2, 3000, 1099999999], isLatest: true });
  await whatsapp.start(true, true);
  check('versão: a publicada mais nova é usada', JSON.stringify(ultima().opts.version) === '[2,3000,1099999999]', JSON.stringify(ultima().opts.version));
  lib.consulta = () => new Promise(() => {});
  let t0 = Date.now();
  await whatsapp.start(true, true);
  check('versão: consulta sem resposta não trava e fica com a da biblioteca', Date.now() - t0 < 1000 && JSON.stringify(ultima().opts.version) === JSON.stringify(VERSAO_DA_BIBLIOTECA), `${Date.now() - t0} ms`);
  lib.consulta = async () => { throw new Error('sem internet'); };
  await whatsapp.start(true, true);
  check('versão: consulta com erro fica com a da biblioteca', JSON.stringify(ultima().opts.version) === JSON.stringify(VERSAO_DA_BIBLIOTECA));
  lib.consulta = async () => ({ version: [2, 3000, 1], isLatest: true });

  // 11) Desconectar enquanto a conexão abre: nada fica aberto
  await whatsapp.logout();
  antes = sockets.length;
  lib.consulta = () => new Promise(r => setTimeout(r, 30, { version: [2, 3000, 1], isLatest: true }));
  const abrindo = whatsapp.start(false, true);
  await whatsapp.logout();
  await abrindo;
  await espera(80);
  check('desconectar no meio da abertura: nenhuma conexão abre', sockets.length === antes && whatsapp.status().status === 'off', `${sockets.length - antes} abertas`);
  lib.consulta = async () => ({ version: [2, 3000, 1], isLatest: true });

  // 12) Ao reiniciar o servidor: só reconecta sessão já pareada
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(path.join(AUTH_DIR, 'creds.json'), JSON.stringify({ noiseKey: 'sem-numero' }));
  antes = sockets.length;
  whatsapp.autoStart();
  await espera(60);
  check('reinício: sessão sem número (QR não lido) não abre conexão', sockets.length === antes && whatsapp.status().hasSession === false);
  fs.writeFileSync(path.join(AUTH_DIR, 'creds.json'), JSON.stringify({ noiseKey: 'com-numero', me: ME }));
  whatsapp.autoStart();
  await ate(() => sockets.length === antes + 1);
  check('reinício: sessão pareada reconecta sozinha', sockets.length === antes + 1 && whatsapp.status().hasSession === true);

  await whatsapp.logout();
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
