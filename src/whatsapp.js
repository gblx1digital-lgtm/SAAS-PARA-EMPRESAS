/**
 * Conexão com o WhatsApp por QR Code (WhatsApp Web, biblioteca Baileys).
 *
 * A sessão fica salva em DATA_DIR/whatsapp-auth: depois de ler o QR uma vez, o site reconecta
 * sozinho a cada reinício. Para trocar de número, use "Desconectar" e leia um QR novo.
 *
 * Em testes (NODE_ENV=test e WHATSAPP_FAKE=1) usa um WhatsApp simulado, sem internet.
 */
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const pino = require('pino');
const storage = require('./storage');

const AUTH_DIR = path.join(storage.DATA_DIR, 'whatsapp-auth');
const FAKE = process.env.NODE_ENV === 'test' && process.env.WHATSAPP_FAKE === '1';

const state = {
  status: 'off',        // off | starting | qr | connected | reconnecting | error
  qrDataUrl: null,
  phone: '',
  name: '',
  connectedAt: null,
  lastError: null
};
let sock = null;
let starting = false;
let reconnectTimer = null;
let onIncoming = () => {};
let onOutgoing = () => {};
let onLoggedOut = () => {};
let unpairedRetries = 0; // tentativas sem ninguém ler o QR (para não ficar gerando QR para sempre)
const MAX_UNPAIRED_RETRIES = 4;
let qrMostrado = false;  // algum QR apareceu desde o último clique em Conectar
let geracao = 0;         // muda a cada Desconectar (uma conexão que estava abrindo não continua)
// Esperas, em milissegundos (os testes usam valores menores)
const TEMPO = { reconectar: 5000, aposLerQr: 1000, versao: 8000 };
let bibliotecaDeTeste = null; // só nos testes: uma biblioteca simulada no lugar da Baileys
const lidToPhone = new Map(); // WhatsApp novo usa "LID" em vez do número em algumas conversas

/** Só dígitos com DDI 55: "31999998888" -> "5531999998888". */
function toIntl(digits) {
  const d = String(digits || '').replace(/\D/g, '');
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`;
}

/** "5531999998888@s.whatsapp.net" -> "31999998888" */
function jidToLocal(jid) {
  const raw = String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return raw.startsWith('55') && raw.length >= 12 ? raw.slice(2) : raw;
}

function formatDisplay(d) {
  if (!d) return '';
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}

/** O QR já foi lido: a sessão salva tem o número conectado (antes disso o arquivo pode existir sem ele). */
function sessaoPareada() {
  try {
    const creds = JSON.parse(fs.readFileSync(path.join(AUTH_DIR, 'creds.json'), 'utf8'));
    return Boolean(creds && creds.me && creds.me.id);
  } catch (e) {
    return false;
  }
}

function status() {
  return { ...state, hasSession: FAKE ? fake.paired : sessaoPareada() };
}

/** Compara versões do WhatsApp Web ([2, 3000, 1056491763]). */
function compararVersao(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/**
 * A versão do WhatsApp Web que a conexão informa. O WhatsApp recusa versões antigas, então vale a
 * mais nova entre a que vem na biblioteca e a publicada pelos autores dela (se a consulta responder a
 * tempo). Nunca volta para uma versão mais antiga que a da biblioteca.
 */
async function versaoDoWhatsApp(baileys) {
  const valida = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const candidatas = [baileys.DEFAULT_CONNECTION_CONFIG?.version];
  let timer;
  try {
    const prazo = new Promise(resolve => { timer = setTimeout(resolve, TEMPO.versao, null); });
    const consulta = await Promise.race([Promise.resolve(baileys.fetchLatestBaileysVersion()), prazo]);
    if (consulta && consulta.isLatest) candidatas.push(consulta.version);
  } catch (e) {
    /* sem resposta: fica a da biblioteca */
  } finally {
    clearTimeout(timer);
  }
  return candidatas.filter(valida).sort(compararVersao).pop();
}

/** Fecha a conexão aberta sem que ela tente reconectar nem mude o que o painel mostra. */
function encerrarConexao() {
  clearTimeout(reconnectTimer);
  const antiga = sock;
  sock = null; // daqui em diante, os avisos da conexão antiga são ignorados
  if (antiga) {
    // A biblioteca fecha sem pressa e avisa "close" depois; um erro aí não pode derrubar o servidor
    try { Promise.resolve(antiga.end(undefined)).catch(() => {}); } catch (e) { /* ignore */ }
  }
}

function setIncomingHandler(fn) { onIncoming = fn; }
/** Mensagens que VOCÊ mandou pelo celular (fora do sistema): a empresa sai do envio automático. */
function setOutgoingHandler(fn) { onOutgoing = fn; }
/** Sessão encerrada pelo celular (Aparelhos conectados → Desconectar): o envio automático desliga. */
function setLoggedOutHandler(fn) { onLoggedOut = fn; }
function avisarDesconexao() {
  try {
    Promise.resolve(onLoggedOut()).catch(err => console.error('[WhatsApp desconectado]', err.message));
  } catch (err) {
    console.error('[WhatsApp desconectado]', err.message);
  }
}

/** Número da conversa (o WhatsApp novo às vezes usa um "LID" no lugar do número). */
function phoneOf(jids) {
  const pnJid = jids.find(j => j.endsWith('@s.whatsapp.net'));
  const lid = jids.find(j => j.endsWith('@lid'));
  const lidKey = lid ? lid.split('@')[0].split(':')[0] : '';
  if (pnJid) {
    const phone = jidToLocal(pnJid);
    if (lidKey && phone) lidToPhone.set(lidKey, phone);
    return phone;
  }
  return lidKey ? lidToPhone.get(lidKey) || '' : '';
}

function textOf(msg) {
  const m = msg.message || {};
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText || m.listResponseMessage?.title || '';
}

async function start(forceNew = false, manual = false) {
  if (FAKE) return fake.start(forceNew);
  if (starting) return status();
  // Já conectado, ou com um QR na tela: clicar em Conectar de novo não abre outra conexão
  if (!forceNew && sock && ['connected', 'qr', 'starting'].includes(state.status)) return status();
  if (manual) { unpairedRetries = 0; qrMostrado = false; }
  starting = true;
  const minha = geracao;
  try {
    // Nunca duas conexões ao mesmo tempo: cada uma mostraria um QR diferente, e a que sobrasse
    // derrubaria a outra depois de você ler o código
    encerrarConexao();
    if (forceNew) fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    Object.assign(state, { status: 'starting', qrDataUrl: null, lastError: null });

    const baileys = bibliotecaDeTeste || await import('@whiskeysockets/baileys');
    const makeWASocket = baileys.default?.default || baileys.default || baileys.makeWASocket;
    const { useMultiFileAuthState, DisconnectReason, Browsers } = baileys;
    const { state: auth, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const version = await versaoDoWhatsApp(baileys);
    if (minha !== geracao) return status(); // você clicou em Desconectar enquanto abria

    const s = makeWASocket({
      ...(version ? { version } : {}),
      auth,
      printQRInTerminal: false,
      logger: pino({ level: 'silent' }),
      browser: Browsers ? Browsers.macOS('Desktop') : ['Prospeccao Sites', 'Chrome', '120.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false // não aparece "online" o tempo todo
    });
    sock = s;
    if (version) console.log(`[WhatsApp] conectando (versão do WhatsApp Web ${version.join('.')})`);
    s.ev.on('creds.update', saveCreds);

    s.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (sock !== s) return; // aviso de uma conexão que já foi trocada por outra
      if (qr) {
        if (!qrMostrado) console.log('[WhatsApp] QR Code pronto para ler');
        qrMostrado = true;
        const imagem = await QRCode.toDataURL(qr, { width: 300, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } }).catch(() => null);
        if (sock !== s || state.status === 'connected') return;
        Object.assign(state, { status: 'qr', qrDataUrl: imagem, lastError: null });
      }
      if (connection === 'open') {
        unpairedRetries = 0;
        qrMostrado = false;
        Object.assign(state, {
          status: 'connected', qrDataUrl: null, lastError: null, connectedAt: new Date().toISOString(),
          phone: formatDisplay(jidToLocal(s.user?.id)), name: s.user?.name || s.user?.verifiedName || ''
        });
        console.log(`✅ WhatsApp conectado: ${state.phone}`);
      }
      if (connection === 'close') {
        sock = null;
        const erro = lastDisconnect?.error;
        const code = erro?.output?.statusCode;
        const motivo = [code, erro?.message].filter(Boolean).join(' - ') || 'sem resposta';
        console.log(`[WhatsApp] conexão fechada (${motivo})`);
        if (code === DisconnectReason.loggedOut) {
          // Desconectado pelo celular: apaga a sessão e espera um QR novo
          Object.assign(state, { status: 'off', qrDataUrl: null, phone: '', name: '', lastError: 'Sessão encerrada pelo celular. Conecte de novo.' });
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          avisarDesconexao(); // o envio automático desliga (ler o QR de novo não religa sozinho)
        } else if (code === DisconnectReason.forbidden && sessaoPareada()) {
          // O WhatsApp recusou este número: insistir sem parar só piora
          Object.assign(state, {
            status: 'error', qrDataUrl: null,
            lastError: 'O WhatsApp recusou a conexão deste número (código 403). Abra o WhatsApp no celular do chip e veja se aparece algum aviso de bloqueio ou restrição.'
          });
        } else if (!sessaoPareada() && ++unpairedRetries > MAX_UNPAIRED_RETRIES) {
          // Ninguém leu o QR, ou o WhatsApp não aceitou a conexão: para até você clicar em Conectar de novo
          unpairedRetries = 0;
          const lastError = qrMostrado
            ? 'O QR Code expirou sem ser lido. Clique em "Conectar WhatsApp" para gerar outro.'
            : `Não foi possível falar com o WhatsApp (motivo: ${motivo}). Clique em "Conectar WhatsApp" para tentar de novo daqui a alguns minutos.`;
          qrMostrado = false;
          Object.assign(state, { status: 'off', qrDataUrl: null, lastError });
        } else {
          // Depois de ler o QR, o WhatsApp sempre pede para reconectar: é o último passo
          const lido = code === DisconnectReason.restartRequired;
          Object.assign(state, {
            status: 'reconnecting', qrDataUrl: null,
            lastError: lido ? 'QR Code lido. Terminando de conectar...' : `A conexão caiu (motivo: ${motivo}). Tentando de novo...`
          });
          reconnectTimer = setTimeout(() => start(false).catch(() => {}), lido ? TEMPO.aposLerQr : TEMPO.reconectar);
        }
      }
    });

    s.ev.on('messages.upsert', ({ messages, type }) => {
      for (const msg of messages || []) {
        const key = msg.key || {};
        const jids = [key.remoteJid, key.remoteJidAlt, key.senderPn, key.participant, key.participantAlt].filter(Boolean);
        if (!jids.length || jids.some(j => j.endsWith('@g.us') || j.endsWith('@broadcast') || j.endsWith('@newsletter'))) continue;
        const phone = phoneOf(jids);
        if (!phone) continue;
        if (key.fromMe) {
          // Enviada por este número (pelo celular ou pelo próprio sistema): quem já recebeu não entra na fila
          Promise.resolve(onOutgoing(phone)).catch(err => console.error('[WhatsApp enviada]', err.message));
          continue;
        }
        if (type !== 'notify') continue; // histórico antigo não conta como resposta nova
        const text = textOf(msg);
        Promise.resolve(onIncoming(phone, text)).catch(err => console.error('[WhatsApp resposta]', err.message));
      }
    });
  } catch (e) {
    console.log(`[WhatsApp] não abriu a conexão (${e.message})`);
    state.status = 'error';
    state.lastError = e.message;
  } finally {
    starting = false;
  }
  return status();
}

async function logout() {
  if (FAKE) return fake.logout();
  geracao++;
  unpairedRetries = 0;
  qrMostrado = false;
  clearTimeout(reconnectTimer);
  try { if (sock) await sock.logout(); } catch (e) { /* ignore */ }
  try { if (sock) Promise.resolve(sock.end(undefined)).catch(() => {}); } catch (e) { /* ignore */ }
  sock = null;
  fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  Object.assign(state, { status: 'off', qrDataUrl: null, phone: '', name: '', connectedAt: null, lastError: null });
  return status();
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Envia um texto. Confere antes se o número tem WhatsApp e mostra "digitando..." por alguns
 * segundos, como uma pessoa faria. Devolve { ok, reason, jid }.
 *   reason: not_connected | no_whatsapp | cancelado | error
 * antesDeEnviar: conferência feita logo antes de a mensagem sair, depois do "digitando..." (se
 * devolver falso, não envia: você pausou, a empresa respondeu ou saiu da fila nesse meio-tempo).
 * linkPreview: a prévia do link feita pelo sistema ({ 'canonical-url', 'matched-text', title, description } e, só com
 * foto autorizada pela empresa na abertura do site, a miniatura jpegThumbnail) ou null (sem prévia). Com ela, o
 * WhatsApp não busca a página nem a imagem do link.
 */
async function sendText(localDigits, text, { antesDeEnviar, linkPreview } = {}) {
  if (FAKE) return fake.send(localDigits, text, { antesDeEnviar, linkPreview });
  if (state.status !== 'connected' || !sock) return { ok: false, reason: 'not_connected' };
  try {
    const [found] = await sock.onWhatsApp(toIntl(localDigits));
    if (!found || !found.exists) return { ok: false, reason: 'no_whatsapp' };
    const jid = found.jid;
    if (found.lid) lidToPhone.set(String(found.lid).split('@')[0].split(':')[0], jidToLocal(jid));
    try {
      await sock.presenceSubscribe(jid);
      await sock.sendPresenceUpdate('composing', jid);
      await sleep(2500 + Math.round(Math.random() * 3000) + Math.min(text.length * 15, 4000));
      await sock.sendPresenceUpdate('paused', jid);
    } catch (e) { /* "digitando" é só cortesia */ }
    if (state.status !== 'connected' || !sock) return { ok: false, reason: 'not_connected' };
    if (antesDeEnviar && !antesDeEnviar()) return { ok: false, reason: 'cancelado' };
    await sock.sendMessage(jid, linkPreview === undefined ? { text } : { text, linkPreview });
    return { ok: true, jid, waPhone: jidToLocal(jid) };
  } catch (e) {
    return { ok: false, reason: 'error', error: e.message };
  }
}

/** Reconecta sozinho ao subir o servidor se já existe sessão salva. */
function autoStart() {
  if (FAKE) return;
  if (sessaoPareada()) start(false).catch(() => {});
}

/** Só nos testes: troca a biblioteca do WhatsApp por uma simulada e encurta as esperas. */
function _paraTestes(biblioteca, tempos = {}) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Só para testes');
  bibliotecaDeTeste = biblioteca;
  Object.assign(TEMPO, tempos);
}

// ─── WhatsApp simulado (somente testes) ─────────────────────────────────────
const fake = {
  paired: false,
  sent: [],
  noWhatsApp: new Set(),
  failNext: 0,
  digitandoMs: 0,   // quanto tempo fica "digitando..." (para testar a pausa no meio do envio)
  digitando: null,  // celular que está "digitando" agora
  async start(forceNew) {
    if (forceNew) this.paired = false;
    if (!this.paired) {
      Object.assign(state, { status: 'qr', qrDataUrl: await QRCode.toDataURL('teste-qr-prospeccao-sites'), phone: '', name: '' });
    }
    return status();
  },
  pair(phone = '31911112222') {
    this.paired = true;
    Object.assign(state, { status: 'connected', qrDataUrl: null, phone: formatDisplay(phone), name: 'Teste', connectedAt: new Date().toISOString() });
  },
  logout() {
    this.paired = false;
    Object.assign(state, { status: 'off', qrDataUrl: null, phone: '', name: '' });
    return status();
  },
  /** Desconectado pelo celular (como o WhatsApp avisa). */
  logoutFromPhone() {
    this.paired = false;
    Object.assign(state, { status: 'off', qrDataUrl: null, phone: '', name: '', lastError: 'Sessão encerrada pelo celular. Conecte de novo.' });
    avisarDesconexao();
    return status();
  },
  async send(phone, text, { antesDeEnviar, linkPreview } = {}) {
    if (state.status !== 'connected') return { ok: false, reason: 'not_connected' };
    if (this.failNext > 0) { this.failNext--; return { ok: false, reason: 'error', error: 'falha simulada' }; }
    if (this.noWhatsApp.has(phone)) return { ok: false, reason: 'no_whatsapp' };
    if (this.digitandoMs) {
      this.digitando = phone;
      await sleep(this.digitandoMs);
      this.digitando = null;
    }
    if (state.status !== 'connected') return { ok: false, reason: 'not_connected' };
    if (antesDeEnviar && !antesDeEnviar()) return { ok: false, reason: 'cancelado' };
    this.sent.push({ phone, text, at: Date.now(), ...(linkPreview !== undefined ? { linkPreview } : {}) });
    return { ok: true, jid: `55${phone}@s.whatsapp.net`, waPhone: phone };
  },
  incoming(phone, text) { return onIncoming(phone, text); },
  outgoing(phone) { return onOutgoing(phone); }
};

module.exports = { start, logout, status, sendText, autoStart, setIncomingHandler, setOutgoingHandler, setLoggedOutHandler, FAKE, fake, formatDisplay, _paraTestes };
