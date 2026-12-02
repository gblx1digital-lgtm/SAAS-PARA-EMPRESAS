/**
 * Envio automático da primeira mensagem para as empresas sem site, com limites para proteger o número.
 *
 * Você escolhe: máximo por hora (1 a 60), máximo por dia (1 a 500), horário, dias da semana,
 * nichos, estados e cidades. As mensagens da hora são espalhadas: com 10 por hora, sai cerca de
 * 1 a cada 6 minutos, com intervalos variados (entre 4,5 e 7,5 minutos).
 * Proteção FIXA: no mínimo 1 minuto entre uma mensagem e outra.
 *
 * Quem entra na fila: empresa "Nova", com celular, sem site próprio, que nunca recebeu mensagem
 * deste número, sem anotações suas e sem a opção "não enviar mensagem automática". Um número que
 * já conversou com este WhatsApp nunca recebe de novo, mesmo se a empresa for excluída e
 * encontrada outra vez na busca, ou se duas empresas tiverem o mesmo celular.
 * Quem responde sai da fila (você assume a conversa); quem pede para parar
 * vira "Não quer contato" e nunca mais recebe mensagem.
 *
 * A mensagem de cada empresa é escrita pela IA (src/ia.js) um pouco antes da hora do envio, em
 * segundo plano, junto com a prévia do site (src/previa.js), se estiver ligada: o envio em si nunca
 * espera a IA (nada demora entre reservar a empresa e enviar).
 */
const storage = require('./storage');
const leads = require('./leads');
const messages = require('./messages');
const whatsapp = require('./whatsapp');
const { BY_ID } = require('./segments');
const { STATE_NAMES } = require('./cities');
const intel = require('./intel');
const ia = require('./ia');
const previa = require('./previa');

// Em testes (NODE_ENV=test + AUTOSEND_FAST=1) o tempo corre 600x mais rápido
const SCALE = process.env.NODE_ENV === 'test' && process.env.AUTOSEND_FAST === '1' ? 600 : 1;
const MIN_GAP_MS = 60000 / SCALE;         // 1 minuto, sempre
const HOUR_MS = 3600000 / SCALE;
const MAX_PER_HOUR_CEILING = 60;          // com 1 minuto entre mensagens, mais que 60 por hora é impossível
const MAX_PER_DAY_CEILING = 500;          // evita um zero a mais digitado sem querer
const RECOMMENDED = { hour: 10, day: 30 }; // chip novo, nas primeiras semanas
const TICK_MS = Math.max(5000 / SCALE, 5);
const ERROR_BACKOFF_MS = 5 * 60000 / SCALE;
const PREPARE_AHEAD_MS = 180000 / SCALE;  // a prévia e a mensagem começam 3 minutos antes do envio
const MAX_CONSECUTIVE_ERRORS = 3;

const DEFAULTS = {
  enabled: false,
  hourlyLimit: RECOMMENDED.hour, // chip novo: comece baixo e aumente aos poucos
  dailyLimit: RECOMMENDED.day,
  start: '09:00',
  end: '18:00',
  days: [1, 2, 3, 4, 5],   // 0 = domingo ... 6 = sábado
  segments: [],            // vazio = todos os nichos
  states: [],              // siglas (vazio = todos)
  cities: [],              // vazio = todas
  onlyWithoutSite: true    // só quem não tem site próprio
};

let nextAt = 0;
let busy = false;
let consecutiveErrors = 0;
let pausedReason = '';
let timer = null;

function config() {
  const s = storage.read('settings', {});
  return { ...DEFAULTS, ...(s.autosend || {}) };
}

/** Intervalo até a próxima mensagem: a hora dividida pelo máximo por hora, variando 25% para mais ou para menos. */
function gapMs(cfg) {
  const avg = HOUR_MS / cfg.hourlyLimit;
  return Math.max(MIN_GAP_MS, Math.round(avg * (0.75 + Math.random() * 0.5)));
}

const limit = (v, fallback, max) => Math.min(Math.max(Math.round(Number(v)) || fallback, 1), max);

function saveConfig(changes = {}) {
  const s = storage.read('settings', {});
  const cur = { ...DEFAULTS, ...(s.autosend || {}) };
  const prevHourly = cur.hourlyLimit;
  const hhmm = (v, fb) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : fb);
  if (changes.enabled !== undefined) {
    cur.enabled = Boolean(changes.enabled);
    if (cur.enabled) { pausedReason = ''; consecutiveErrors = 0; }
  }
  if (changes.hourlyLimit !== undefined) cur.hourlyLimit = limit(changes.hourlyLimit, DEFAULTS.hourlyLimit, MAX_PER_HOUR_CEILING);
  if (changes.dailyLimit !== undefined) cur.dailyLimit = limit(changes.dailyLimit, DEFAULTS.dailyLimit, MAX_PER_DAY_CEILING);
  // Aumentou o máximo por hora: a espera que já estava marcada encurta na hora
  if (cur.hourlyLimit > prevHourly) nextAt = Math.min(nextAt, Date.now() + gapMs(cur));
  if (changes.start !== undefined) cur.start = hhmm(changes.start, cur.start);
  if (changes.end !== undefined) cur.end = hhmm(changes.end, cur.end);
  if (Array.isArray(changes.days)) cur.days = [...new Set(changes.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (Array.isArray(changes.segments)) cur.segments = [...new Set(changes.segments.filter(id => BY_ID[id]))];
  if (Array.isArray(changes.states)) cur.states = [...new Set(changes.states.map(x => String(x).toUpperCase()).filter(x => STATE_NAMES[x]))];
  if (Array.isArray(changes.cities)) cur.cities = [...new Set(changes.cities.map(c => String(c).trim()).filter(Boolean))].slice(0, 100);
  if (changes.onlyWithoutSite !== undefined) cur.onlyWithoutSite = Boolean(changes.onlyWithoutSite);
  s.autosend = cur;
  storage.save('settings');
  return cur;
}

function log() { return storage.read('send-log', []); }

// Celulares que já trocaram mensagem com este número (lista que só cresce, guardada à parte)
let phoneSet = null;
function contacted() {
  if (!phoneSet) phoneSet = new Set(storage.read('contacted-phones', []));
  return phoneSet;
}
function markPhone(...phones) {
  const list = storage.read('contacted-phones', []);
  for (const p of phones) {
    if (!p || contacted().has(p)) continue;
    contacted().add(p);
    list.push(p);
    storage.save('contacted-phones');
  }
}
function replies() { return storage.read('replies', []); }

function addLog(entry) {
  const list = log();
  list.push({ at: new Date().toISOString(), ...entry });
  if (list.length > 3000) list.splice(0, list.length - 3000);
  storage.save('send-log');
}

function sentSince(ms) {
  return log().filter(e => e.result === 'enviada' && new Date(e.at).getTime() >= ms).length;
}

function brtMidnightMs(now) {
  const b = messages.brt(new Date(now));
  return Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) + 3 * 3600000;
}

function inWindow(cfg, now) {
  if (SCALE !== 1 && cfg.start === '00:00' && cfg.end === '23:59') return true;
  const b = messages.brt(new Date(now));
  if (!cfg.days.includes(b.getUTCDay())) return false;
  const mins = b.getUTCHours() * 60 + b.getUTCMinutes();
  const [sh, sm] = cfg.start.split(':').map(Number);
  const [eh, em] = cfg.end.split(':').map(Number);
  return mins >= sh * 60 + sm && mins < eh * 60 + em;
}

function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

/** Pode receber mensagem automática? (sem olhar os filtros de nicho, estado e cidade) */
function eligible(l, cfg) {
  return l.status === 'novo' && l.mobile && !l.contactedAt && !l.autoSkip && !String(l.notes || '').trim() &&
    !contacted().has(l.phone) &&
    (!l.businessStatus || l.businessStatus === 'OPERATIONAL') &&
    (!cfg.onlyWithoutSite || intel.classifySite(l).kind !== 'proprio');
}

/**
 * Fila: empresas que podem receber, dentro dos filtros. Ordem: maior prioridade primeiro
 * (sem site, celular, nota e avaliações), depois mais avaliações, depois as mais antigas.
 */
function queue(cfg = config()) {
  const cities = cfg.cities.map(norm);
  return leads.all()
    .filter(l => eligible(l, cfg) && !ia.bloqueada(l) &&
      (!cfg.segments.length || cfg.segments.includes(l.segment)) &&
      (!cfg.states.length || cfg.states.includes(String(l.uf || '').toUpperCase())) &&
      (!cities.length || cities.includes(norm(l.city))))
    .map(l => ({ l, s: intel.score(l).score }))
    .sort((a, b) => b.s - a.s || (b.l.ratingCount || 0) - (a.l.ratingCount || 0) || String(a.l.createdAt).localeCompare(String(b.l.createdAt)))
    .map(x => x.l);
}

/** Quantas empresas podem receber em cada estado e em cada nicho (para os filtros da tela). */
function available(cfg = config()) {
  const byState = {}, bySegment = {};
  for (const l of leads.all()) {
    if (!eligible(l, cfg)) continue;
    const uf = String(l.uf || '').toUpperCase();
    if (uf) byState[uf] = (byState[uf] || 0) + 1;
    bySegment[l.segment] = (bySegment[l.segment] || 0) + 1;
  }
  return { byState, bySegment };
}

/**
 * Próximas da fila. A primeira vem com a mensagem que a IA já escreveu para ela (se já escreveu):
 * olhar a tela nunca chama a IA.
 */
function preview(n = 8, now = Date.now()) {
  return queue().slice(0, n).map((l, i) => {
    const item = {
      id: l.id, name: l.name, segment: l.segment, city: l.city, uf: l.uf, phone: l.phone,
      rating: l.rating, ratingCount: l.ratingCount, score: intel.score(l).score
    };
    if (i === 0) {
      item.message = ia.pronta(l, new Date(now));
      item.editada = Boolean(item.message && l.ia.editada);
      item.argumento = item.message && !l.ia.editada ? l.ia.argumento || '' : '';
      item.escrevendo = ia.escrevendo(l) || previa.criando(l);
      item.previaUrl = previa.urlDe(l);
    }
    return item;
  });
}

/** Situação atual (o que o robô está esperando e por quê). */
function describe(now = Date.now()) {
  const cfg = config();
  const wa = whatsapp.status();
  const hourCount = sentSince(now - HOUR_MS);
  const dayCount = sentSince(brtMidnightMs(now));
  const fila = queue(cfg);
  const q = fila.length;
  const base = { enabled: cfg.enabled, hourCount, hourLimit: cfg.hourlyLimit, dayCount, dayLimit: cfg.dailyLimit, queue: q, nextAt: null, pausedReason };
  if (!cfg.enabled) return { ...base, state: 'desligado', message: pausedReason || 'Envio automático desligado.' };
  if (wa.status !== 'connected') return { ...base, state: 'sem_conexao', message: 'Aguardando o WhatsApp conectar.' };
  if (messages.missingSenderName(storage.read('settings', {}))) return { ...base, state: 'sem_nome', message: 'Preencha seu nome em Mensagens para começar.' };
  if (!ia.configurada()) return { ...base, state: 'sem_ia', message: 'Falta a chave da IA (ANTHROPIC_API_KEY) nas variáveis do Railway. Veja o README.' };
  if (!inWindow(cfg, now)) return { ...base, state: 'fora_horario', message: `Fora do horário de envio (${cfg.start} às ${cfg.end}, ${cfg.days.length === 7 ? 'todos os dias' : 'nos dias marcados'}).` };
  if (dayCount >= cfg.dailyLimit) return { ...base, state: 'limite_dia', message: `Limite do dia atingido (${cfg.dailyLimit}). Continua amanhã.` };
  if (hourCount >= cfg.hourlyLimit) {
    // Libera quando a mais antiga da última hora completar 1 hora
    const times = log().filter(e => e.result === 'enviada' && new Date(e.at).getTime() >= now - HOUR_MS)
      .map(e => new Date(e.at).getTime()).sort((a, b) => a - b);
    const freeAt = times[hourCount - cfg.hourlyLimit] + HOUR_MS;
    return { ...base, state: 'limite_hora', message: `Máximo de ${cfg.hourlyLimit} mensagens por hora atingido.`, nextAt: new Date(freeAt).toISOString() };
  }
  if (!q) return { ...base, state: 'sem_fila', message: 'Nenhuma empresa na fila com esses filtros. Busque mais empresas ou mude os filtros.' };
  if (now < nextAt) return { ...base, state: 'aguardando', message: 'Aguardando o intervalo entre mensagens.', nextAt: new Date(nextAt).toISOString() };
  if (!ia.pronta(fila[0], new Date(now))) {
    // O limite de gasto só segura mensagens novas: uma já escrita (e paga) ainda sai
    const limiteIa = ia.limiteAtingido(now);
    if (limiteIa) return { ...base, state: 'limite_ia', message: limiteIa };
    return { ...base, state: 'preparando', message: previa.ligada() ? 'A IA está preparando a prévia do site e a mensagem da próxima empresa...' : 'A IA está escrevendo a mensagem da próxima empresa...' };
  }
  return { ...base, state: 'pronto', message: 'Enviando...' };
}

/** A prévia do site (se ligada) e a mensagem da próxima da fila, em segundo plano (o envio não espera). */
function prepararProxima(lead) {
  previa.prepararTudo(lead, { motivo: 'envio' }).catch(e => falhaDaIA(lead, e));
}

/**
 * Erro da IA ao escrever:
 *  - chave recusada, sem créditos, modelo inexistente...: pausa na hora, com o motivo;
 *  - limite de gasto: não tenta mais (o estado "limite_ia" explica e o envio continua quando liberar);
 *  - IA instável, rede, ou problema só com aquela empresa: conta como erro seguido (3 seguidos pausam).
 *    A empresa cuja mensagem não passou na conferência sai da fila por 24 h.
 */
function falhaDaIA(lead, e) {
  const now = Date.now();
  if (e.tipo === 'limite') return; // o estado "limite_ia" explica; continua sozinho quando liberar
  addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'erro', error: `IA: ${e.message}` });
  if (e.tipo === 'pausa' || e.tipo === 'config') {
    pausedReason = `Envio pausado: ${e.message}`;
    saveConfig({ enabled: false });
    return;
  }
  consecutiveErrors++;
  nextAt = Math.max(nextAt, now + (e.tipo === 'empresa' ? MIN_GAP_MS : ERROR_BACKOFF_MS));
  if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
    pausedReason = `Pausado automaticamente após ${MAX_CONSECUTIVE_ERRORS} erros seguidos (IA: ${e.message}). Confira e ligue de novo.`;
    saveConfig({ enabled: false });
  }
}

async function tick() {
  if (busy) return;
  busy = true;
  try {
    const now = Date.now();
    const st = describe(now);
    // Pouco antes da hora (ou já na hora), a IA escreve a mensagem da próxima da fila, sem esperar
    if (st.state === 'preparando' || (st.state === 'aguardando' && nextAt - now <= PREPARE_AHEAD_MS)) {
      const head = queue()[0];
      // Com o limite de gasto atingido, nem tenta: na hora do envio, o estado "limite_ia" explica
      if (head && !ia.pronta(head) && !ia.escrevendo(head) && !previa.criando(head) && !ia.limiteAtingido(now)) prepararProxima(head);
      return;
    }
    if (st.state !== 'pronto') return;
    const cfg = config();
    const lead = queue(cfg)[0];
    if (!lead) return;
    const text = ia.pronta(lead, new Date(now)); // já escrita e conferida; só a saudação é acertada agora
    if (!text) return;

    // Reserva a empresa antes de enviar e grava na hora (não manda duas vezes, nem se o servidor cair)
    lead.contactedAt = new Date().toISOString();
    storage.save('leads');
    storage.flush();
    const r = await whatsapp.sendText(lead.phone, text);
    nextAt = Date.now() + gapMs(cfg);

    if (r.ok) {
      consecutiveErrors = 0;
      lead.contactedVia = 'automatico';
      lead.autoMessage = text; // o texto exato que saiu
      if (r.waPhone) lead.waPhone = r.waPhone;
      markPhone(lead.phone, r.waPhone);
      // Só vira "Mensagem enviada" se ainda estava "Nova" (uma resposta pode ter chegado durante o envio)
      if (lead.status === 'novo') leads.update(lead.id, { status: 'contatado' });
      else storage.save('leads');
      const link = previa.urlDe(lead);
      addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'enviada', comPrevia: Boolean(link && text.includes(link)) });
    } else if (r.reason === 'no_whatsapp') {
      consecutiveErrors = 0;
      markPhone(lead.phone);
      leads.update(lead.id, { status: 'invalido' });
      addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'sem_whatsapp' });
    } else {
      lead.contactedAt = null; // devolve para a fila
      storage.save('leads');
      consecutiveErrors++;
      nextAt = Date.now() + ERROR_BACKOFF_MS;
      addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'erro', error: r.error || r.reason });
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        pausedReason = `Pausado automaticamente após ${MAX_CONSECUTIVE_ERRORS} erros seguidos (${r.error || r.reason}). Confira a conexão e ligue de novo.`;
        saveConfig({ enabled: false });
      }
    }
  } catch (e) {
    console.error('[envio automático]', e.message);
  } finally {
    busy = false;
  }
}

/** Variações do número com e sem o 9 (números antigos aparecem sem ele no WhatsApp). */
function phoneVariants(d) {
  const v = new Set([d]);
  if (d.length === 11 && d[2] === '9') v.add(d.slice(0, 2) + d.slice(3));
  if (d.length === 10 && /[6-9]/.test(d[2])) v.add(`${d.slice(0, 2)}9${d.slice(2)}`);
  return v;
}

function leadByPhone(phone) {
  const variants = phoneVariants(String(phone || '').replace(/\D/g, ''));
  return leads.all().find(l => [l.phone, l.waPhone].some(p => p && variants.has(p))) || null;
}

/**
 * Resposta recebida: tira da fila; se recusou ou pediu para parar, vira "Não quer contato".
 * A recusa só é lida enquanto a empresa está no começo da conversa (Nova, Mensagem enviada ou
 * Respondeu): em "Negociando" ou "Virou cliente" você já está conversando, e um "não quero o plano
 * mensal" não pode mudar o status sozinho. Em "Respostas recebidas" entra só a primeira resposta
 * e a recusa (o resto da conversa você vê no celular).
 */
async function handleIncoming(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  markPhone(...phoneVariants(digits));
  const lead = leadByPhone(digits);
  if (!lead) return null;
  const at = new Date().toISOString();
  lead.lastReply = { at, text: String(text || '').slice(0, 500) };
  if (!lead.contactedAt) lead.contactedAt = at; // garante que não entra na fila
  markPhone(lead.phone);
  const optOut = ['novo', 'contatado', 'respondeu'].includes(lead.status) && messages.isOptOut(text);
  const firstReply = ['novo', 'contatado'].includes(lead.status);
  if (optOut) leads.update(lead.id, { status: 'sem_interesse' });
  else if (firstReply) leads.update(lead.id, { status: 'respondeu' });
  storage.save('leads');
  if (optOut || firstReply) {
    const list = replies();
    list.unshift({ at, leadId: lead.id, name: lead.name, phone: lead.phone, text: lead.lastReply.text, optOut });
    if (list.length > 500) list.length = 500;
    storage.save('replies');
  }
  return lead;
}

/**
 * Mensagem enviada por este número para uma empresa da lista (por você, pelo celular): ela já foi
 * abordada e não recebe também a mensagem automática. As do próprio robô já estão marcadas.
 */
async function handleOutgoing(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  markPhone(...phoneVariants(digits)); // conversou com este número: o robô não chama depois, nem se ele virar empresa da lista
  const lead = leadByPhone(digits);
  if (!lead) return null;
  markPhone(lead.phone);
  if (lead.contactedAt) return null;
  lead.contactedAt = new Date().toISOString();
  lead.contactedVia = 'celular';
  if (lead.status === 'novo') leads.update(lead.id, { status: 'contatado' });
  storage.save('leads');
  addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'manual' });
  return lead;
}

function start() {
  whatsapp.setIncomingHandler(handleIncoming);
  whatsapp.setOutgoingHandler(handleOutgoing);
  clearInterval(timer);
  timer = setInterval(tick, TICK_MS);
  if (timer.unref) timer.unref();
}

module.exports = {
  start, tick, describe, config, saveConfig, queue, available, preview, log, replies, handleIncoming, handleOutgoing,
  phoneVariants, LIMITS: { MIN_GAP_MS, HOUR_MS, MAX_PER_HOUR_CEILING, MAX_PER_DAY_CEILING, RECOMMENDED, SCALE }
};
