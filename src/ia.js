/**
 * Mensagens de prospecção escritas pela IA (Claude, da Anthropic), uma para cada empresa.
 *
 * Chave: ANTHROPIC_API_KEY (console.anthropic.com → API Keys), nas variáveis do Railway.
 *
 * - A IA recebe as instruções (a metodologia da GBL) e a ficha da empresa (veja src/ia-regras.js).
 * - A resposta vem em JSON. O sistema confere a mensagem; se falhar, a IA reescreve uma vez.
 * - A mensagem aprovada fica guardada na empresa (lead.ia) e só é escrita de novo se mudar algo que
 *   entra na escrita: instruções, modelo, seu nome ou os dados da empresa.
 * - Cada chamada fica registrada com o custo estimado (ia-log). Limites: gasto por mês (você escolhe)
 *   e 300 chamadas por dia.
 */
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk').default;
const storage = require('./storage');
const leads = require('./leads');
const messages = require('./messages');
const regras = require('./ia-regras');
const previaPagina = require('./previa-pagina');

// A prévia do site (src/previa.js) usa este módulo; aqui ela é lida só na hora (evita o ciclo de require)
const previaMod = () => require('./previa');
/** A mensagem desta empresa vai com o link da prévia? (prévia ligada e válida) */
function comPreviaDe(lead) {
  const pv = previaMod();
  return Boolean(lead && lead.id && pv.ligada() && pv.valida(lead));
}

const VERSAO = 2;                    // muda quando o jeito de pedir muda (as mensagens guardadas deixam de valer)
const EFFORT = 'medium';
const LIMITE_DIA = 300;              // chamadas à IA por dia
const LIMITE_MES_PADRAO = 50;        // US$ por mês
const BLOQUEIO_MS = 24 * 3600000;    // empresa cuja mensagem não passou na conferência: fora da fila por 24 h
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const TESTE = process.env.NODE_ENV === 'test';

/**
 * Tipos de erro:
 *  pausa       chave recusada, sem créditos, modelo inexistente, pedido inválido: o envio para até você resolver
 *  limite      chegou no seu limite de gasto do mês ou no limite de chamadas do dia
 *  config      falta a chave
 *  temporario  IA instável, rede, muitos pedidos: tenta de novo depois
 *  empresa     problema só com esta empresa (a mensagem não passou na conferência, recusa, resposta cortada)
 */
function erro(tipo, message) { return Object.assign(new Error(message), { tipo }); }

function configurada() { return String(process.env.ANTHROPIC_API_KEY || '').trim().length > 10; }

const SEM_CHAVE = 'Falta a chave da IA (ANTHROPIC_API_KEY) nas variáveis do Railway. Veja o README.';
const SEM_NOME = 'Preencha seu nome em Mensagens: a IA precisa saber quem se apresenta.';

function opcoes(extra = {}) {
  const s = storage.read('settings', {});
  return {
    modelo: regras.MODELOS.some(m => m.id === s.iaModelo) ? s.iaModelo : regras.MODELO_PADRAO,
    instrucoes: regras.instrucoesDe(s),
    limiteMes: Number(s.iaLimiteMes) > 0 ? Number(s.iaLimiteMes) : LIMITE_MES_PADRAO,
    remetente: String(s.senderName || '').trim(),
    ...extra
  };
}

let client = null;
let clientDe = '';
function cliente() {
  const key = String(process.env.ANTHROPIC_API_KEY || '').trim();
  const base = String(process.env.ANTHROPIC_BASE_URL || '').trim();
  if (!configurada()) throw erro('config', SEM_CHAVE);
  // Nos testes, só o servidor falso: nunca a IA de verdade
  if (TESTE && !base) throw erro('config', 'Nos testes, a IA só pode ser chamada pelo servidor falso (ANTHROPIC_BASE_URL).');
  if (!client || clientDe !== `${key}|${base}`) {
    client = new Anthropic({ apiKey: key, ...(base ? { baseURL: base } : {}), timeout: 120000, maxRetries: TESTE ? 0 : 2 });
    clientDe = `${key}|${base}`;
  }
  return client;
}

/** Chave da mensagem guardada: muda quando qualquer coisa que entra na escrita muda. */
function chaveDe(lead, op = opcoes()) {
  const previa = comPreviaDe(lead) ? lead.previa.slug : '';
  return crypto.createHash('sha1')
    .update(JSON.stringify([VERSAO, op.modelo, EFFORT, regras.sistema(op.instrucoes), regras.ficha(lead), op.remetente, previa]))
    .digest('hex').slice(0, 20);
}

/**
 * A mensagem guardada desta empresa, se ainda vale, com a saudação do momento e o link da prévia
 * no lugar de [[LINK_DA_PREVIA]]. Senão, null.
 */
function pronta(lead, agora = new Date()) {
  const ia = lead && lead.ia;
  if (!ia || !ia.mensagem) return null;
  if (!ia.editada && ia.chave !== chaveDe(lead)) return null;
  let texto = regras.ajustarSaudacao(ia.mensagem, agora);
  if (texto.includes(regras.TOKEN_LINK)) {
    const url = comPreviaDe(lead) ? previaMod().urlDe(lead) : '';
    if (!url) return null; // prévia vencida ou desligada: a mensagem precisa ser escrita de novo
    texto = texto.split(regras.TOKEN_LINK).join(url);
  }
  return texto;
}

/** A mensagem desta empresa não passou na conferência há menos de 24 h, com os mesmos dados? */
function bloqueada(lead) {
  const e = lead && lead.iaErro;
  if (!e || Date.now() - Date.parse(e.em) >= BLOQUEIO_MS) return false;
  return e.chave === chaveDe(lead);
}

// ─── Gasto ────────────────────────────────────────────────────────────────────
/** Início do dia e do mês no horário de Brasília. */
function inicios(now = Date.now()) {
  const b = messages.brt(new Date(now));
  const tres = 3 * 3600000;
  return {
    dia: Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) + tres,
    mes: Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 1) + tres
  };
}

/** Registra o uso de uma chamada e devolve o custo estimado (US$), pelo modelo que respondeu. */
function registrar(res, modelo, motivo, leadId) {
  const u = (res && res.usage) || {};
  const servido = (res && res.model) || modelo;
  const p = regras.PRECOS[servido] || regras.PRECOS[modelo] || regras.PRECOS[regras.MODELO_PADRAO];
  const cc = u.cache_creation || null;
  const grav1h = cc ? Number(cc.ephemeral_1h_input_tokens) || 0 : Number(u.cache_creation_input_tokens) || 0;
  const grav5m = cc ? Number(cc.ephemeral_5m_input_tokens) || 0 : 0;
  const entrada = Number(u.input_tokens) || 0;
  const lido = Number(u.cache_read_input_tokens) || 0;
  const saida = Number(u.output_tokens) || 0;
  const custo = (entrada * p.in + grav1h * p.in * 2 + grav5m * p.in * 1.25 + lido * p.cacheRead + saida * p.out) / 1e6;
  const log = storage.read('ia-log', []);
  log.push({
    at: new Date().toISOString(), motivo: motivo || 'envio', leadId: leadId || null, modelo, servidoPor: servido,
    entrada, cacheGravado: grav1h + grav5m, cacheLido: lido, saida, custo: Math.round(custo * 1e6) / 1e6
  });
  // Guarda só os últimos 70 dias
  const corte = Date.now() - 70 * 86400000;
  let i = 0;
  while (i < log.length && Date.parse(log[i].at) < corte) i++;
  if (i) log.splice(0, i);
  storage.save('ia-log');
  return custo;
}

/** Gasto do mês e chamadas do dia (horário de Brasília). */
function gasto(now = Date.now()) {
  const { dia, mes } = inicios(now);
  let custoMes = 0, chamadasMes = 0, chamadasDia = 0;
  for (const e of storage.read('ia-log', [])) {
    const t = Date.parse(e.at);
    if (t >= mes) { custoMes += Number(e.custo) || 0; chamadasMes++; }
    if (t >= dia) chamadasDia++;
  }
  return { custoMes: Math.round(custoMes * 10000) / 10000, chamadasMes, chamadasDia, limiteMes: opcoes().limiteMes, limiteDia: LIMITE_DIA };
}

/** Texto explicando o limite atingido, ou '' se ainda pode escrever. */
function limiteAtingido(now = Date.now()) {
  const g = gasto(now);
  if (g.custoMes >= g.limiteMes) {
    return `Chegou no limite de gasto da IA deste mês (US$ ${g.limiteMes.toFixed(2).replace('.', ',')}). Aumente o limite em Mensagens ou espere o próximo mês.`;
  }
  if (g.chamadasDia >= LIMITE_DIA) return `Chegou no limite de ${LIMITE_DIA} mensagens escritas pela IA hoje. Continua amanhã.`;
  return '';
}

// ─── Chamada à IA ─────────────────────────────────────────────────────────────
/** Erro do SDK → erro do sistema, com o que fazer, em português. */
function classificar(e, modelo) {
  if (e && e.tipo) return e;
  const msg = String((e && e.message) || '');
  const status = e && e.status;
  if (status === 402 || /credit balance|insufficient (credit|funds)|billing/i.test(msg)) {
    return erro('pausa', 'Acabaram os créditos da IA. Adicione créditos em console.anthropic.com (Plans & Billing).');
  }
  if (e instanceof Anthropic.AuthenticationError) return erro('pausa', 'A chave da IA (ANTHROPIC_API_KEY) foi recusada. Confira a chave nas variáveis do Railway.');
  if (e instanceof Anthropic.PermissionDeniedError) return erro('pausa', 'A chave da IA não tem permissão para usar este modelo. Confira a sua conta em console.anthropic.com.');
  if (e instanceof Anthropic.NotFoundError) return erro('pausa', `O modelo da IA não foi encontrado (${modelo}). Escolha outro em Mensagens.`);
  if (e instanceof Anthropic.RateLimitError) {
    if (/spend/i.test(msg)) return erro('pausa', 'A sua conta da Anthropic chegou no limite de gasto definido lá. Aumente o limite em console.anthropic.com ou espere.');
    return erro('temporario', 'A IA está recebendo muitos pedidos agora. Tento de novo daqui a pouco.');
  }
  if (e instanceof Anthropic.BadRequestError) return erro('pausa', `A IA recusou o pedido: ${msg.slice(0, 200)}`);
  if (e instanceof Anthropic.APIConnectionTimeoutError) return erro('temporario', 'A IA demorou demais para responder.');
  if (e instanceof Anthropic.APIConnectionError) return erro('temporario', 'Não consegui falar com a IA (conexão).');
  if (e instanceof Anthropic.APIError && status >= 500) return erro('temporario', 'A IA está instável no momento.');
  if (e instanceof Anthropic.APIError) return erro('pausa', `Erro da IA (${status || 'sem código'}): ${msg.slice(0, 200)}`);
  return erro('temporario', `Erro ao escrever a mensagem: ${msg.slice(0, 200)}`);
}

/**
 * Uma chamada à IA com resposta em JSON. O prompt de sistema fica guardado em cache por 1 hora
 * (é igual para todas as empresas). Devolve { json, custo, servidoPor }.
 */
async function chamarIA({ modelo, system, schema, user, motivo, leadId }) {
  const limite = limiteAtingido();
  if (limite) throw erro('limite', limite);
  const params = {
    model: modelo,
    max_tokens: 16000,
    output_config: { effort: EFFORT, format: { type: 'json_schema', schema } },
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral', ttl: '1h' } }],
    messages: [{ role: 'user', content: user }]
  };
  // Se o modelo recusar o pedido, outro modelo responde no lugar (o Haiku não tem essa opção)
  if (modelo !== 'claude-haiku-5-5') { params.betas = [FALLBACK_BETA]; params.fallbacks = 'default'; }
  let res;
  try {
    res = await cliente().beta.messages.create(params);
  } catch (e) {
    throw classificar(e, modelo);
  }
  const custo = registrar(res, modelo, motivo, leadId);
  if (res.stop_reason === 'refusal') {
    const cat = (res.stop_details && res.stop_details.category) || '';
    throw erro(cat === 'reasoning_extraction' ? 'pausa' : 'empresa', `A IA recusou escrever para esta empresa${cat ? ` (${cat})` : ''}.`);
  }
  if (res.stop_reason === 'max_tokens') throw erro('empresa', 'A resposta da IA veio cortada.');
  const bloco = (res.content || []).find(b => b.type === 'text');
  let json = null;
  try { json = JSON.parse(bloco ? bloco.text : ''); } catch (e) { /* fora do formato */ }
  if (!json || typeof json !== 'object') throw erro('empresa', 'A IA respondeu fora do formato combinado.');
  return { json, custo, servidoPor: res.model || modelo };
}

/** A mensagem de prospecção de uma empresa (uma chamada). */
async function chamar(lead, op, { motivo, anterior, problemas, comPrevia } = {}) {
  const r = await chamarIA({
    modelo: op.modelo,
    system: regras.sistema(op.instrucoes),
    schema: regras.SCHEMA,
    user: regras.pedido(lead, { remetente: op.remetente, saudacao: messages.greeting(new Date()), anterior, problemas, comPrevia, recursosPrevia: previaPagina.recursos(lead) }),
    motivo,
    leadId: lead.id
  });
  if (typeof r.json.mensagem !== 'string') throw erro('empresa', 'A IA respondeu fora do formato combinado.');
  return r;
}

/** Escreve e confere. Se a 1ª mensagem não passar, a IA reescreve uma vez, sabendo os problemas. */
async function escrever(lead, op, motivo, comPrevia = false) {
  let r = await chamar(lead, op, { motivo, comPrevia });
  let custo = r.custo;
  const problemas = regras.conferir(r.json, lead, op.remetente, { comPrevia });
  if (problemas.length) {
    const r2 = await chamar(lead, op, { motivo, anterior: r.json.mensagem, problemas, comPrevia });
    custo += r2.custo;
    const ainda = regras.conferir(r2.json, lead, op.remetente, { comPrevia });
    if (ainda.length) throw erro('empresa', `A mensagem da IA não passou na conferência: ${ainda.join(' ')}`);
    r = r2;
  }
  return {
    mensagem: r.json.mensagem.trim(),
    fraseSaida: String(r.json.frase_saida || '').trim(),
    argumento: String(r.json.argumento || '').trim().slice(0, 200),
    dadosUsados: (Array.isArray(r.json.dados_usados) ? r.json.dados_usados : []).map(x => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 12),
    modelo: op.modelo,
    servidoPor: r.servidoPor,
    custo: Math.round(custo * 1e6) / 1e6,
    tentativas: problemas.length ? 2 : 1,
    comPrevia
  };
}

/**
 * Textos da prévia do site (src/previa.js). Confere e, se não passar, pede de novo uma vez.
 * Devolve { textos, custo }; se não der, lança o erro (a prévia usa os textos padrão).
 */
async function escreverTextosPrevia(lead, { motivo = 'previa' } = {}) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const op = opcoes();
  const pedir = (extra) => chamarIA({ modelo: op.modelo, system: previaPagina.SISTEMA, schema: previaPagina.SCHEMA, user: previaPagina.pedido(lead, extra), motivo, leadId: lead.id });
  try {
    let r = await pedir({});
    let custo = r.custo;
    let c = previaPagina.conferirTextos(r.json, lead);
    if (c.problemas.length) {
      r = await pedir({ anterior: r.json, problemas: c.problemas });
      custo += r.custo;
      c = previaPagina.conferirTextos(r.json, lead);
      if (c.problemas.length) throw erro('empresa', `Os textos da prévia não passaram na conferência: ${c.problemas.join(' ')}`);
    }
    return { textos: c.textos, custo: Math.round(custo * 1e6) / 1e6 };
  } catch (e) {
    throw classificar(e, op.modelo);
  }
}

const emAndamento = new Map(); // `${id}:${chave}` → Promise

/** A IA está escrevendo a mensagem desta empresa agora? */
function escrevendo(lead) {
  for (const k of emAndamento.keys()) if (lead && k.startsWith(`${lead.id}:`)) return true;
  return false;
}

/**
 * Escreve (ou reaproveita) a mensagem da empresa e guarda em lead.ia.
 * nova: escreve outra mesmo se já houver uma guardada (botão "Escrever outra").
 * Erros saem classificados (veja `erro`); "empresa" também marca a empresa por 24 h.
 */
function preparar(lead, { nova = false, motivo = 'envio' } = {}) {
  const op = opcoes();
  const chave = chaveDe(lead, op);
  if (!nova && pronta(lead)) return Promise.resolve(lead.ia);
  const k = `${lead.id}:${chave}`;
  if (emAndamento.has(k)) return emAndamento.get(k);
  const comPrevia = comPreviaDe(lead);
  const p = (async () => {
    if (!op.remetente) throw erro('pausa', SEM_NOME);
    if (!configurada()) throw erro('config', SEM_CHAVE);
    const r = await escrever(lead, op, motivo, comPrevia);
    // Grava só se ainda faz sentido: a empresa existe, não recebeu mensagem e você não editou no meio
    if (leads.find(lead.id) !== lead || lead.contactedAt) return { ...r, chave };
    if (lead.ia && lead.ia.editada && !nova) return lead.ia;
    lead.ia = { ...r, chave, geradaEm: new Date().toISOString(), editada: false };
    delete lead.iaErro;
    storage.save('leads');
    return lead.ia;
  })().catch(e => {
    const c = classificar(e, op.modelo);
    if (c.tipo === 'empresa' && leads.find(lead.id) === lead) {
      lead.iaErro = { chave, em: new Date().toISOString(), motivo: c.message };
      storage.save('leads');
    }
    throw c;
  }).finally(() => emAndamento.delete(k));
  emAndamento.set(k, p);
  return p;
}

/** A sua edição da mensagem: é enviada como está. */
function editar(lead, texto) {
  const t = String(texto || '').replace(/\r\n/g, '\n').trim();
  if (!t) throw Object.assign(new Error('A mensagem está vazia.'), { status: 400 });
  if (t.length > 2000) throw Object.assign(new Error('A mensagem passou de 2.000 letras.'), { status: 400 });
  if (/[{}]/.test(t)) throw Object.assign(new Error('Tire as chaves { } da mensagem: elas sairiam assim para a empresa.'), { status: 400 });
  lead.ia = { ...(lead.ia || {}), mensagem: t, editada: true, editadaEm: new Date().toISOString() };
  delete lead.iaErro;
  storage.save('leads');
  return lead.ia;
}

/** Exemplo com as instruções e o modelo da tela (mesmo sem salvar). Nunca grava na empresa. */
async function exemplo(lead, { instrucoes, modelo } = {}) {
  const extra = typeof instrucoes === 'string' && instrucoes.trim() ? { instrucoes: instrucoes.trim().slice(0, regras.MAX_INSTRUCOES) } : {};
  if (regras.MODELOS.some(m => m.id === modelo)) extra.modelo = modelo;
  const op = opcoes(extra);
  if (!op.remetente) throw erro('pausa', SEM_NOME);
  if (!configurada()) throw erro('config', SEM_CHAVE);
  try {
    // Igual ao envio: com a prévia ligada, cria (ou reaproveita) o site da empresa antes de escrever.
    // A prévia fica guardada na empresa e o envio automático usa a mesma, sem pagar de novo.
    const pv = previaMod();
    if (lead.id && pv.ligada() && !pv.valida(lead) && !lead.contactedAt) {
      try { await pv.criar(lead, { motivo: 'exemplo' }); } catch (e) { if (['pausa', 'config', 'limite'].includes(e.tipo)) throw e; }
    }
    const comPrevia = comPreviaDe(lead);
    const r = await escrever(lead, op, 'exemplo', comPrevia);
    let mensagem = regras.ajustarSaudacao(r.mensagem, new Date());
    if (comPrevia) mensagem = mensagem.split(regras.TOKEN_LINK).join(previaMod().urlDe(lead));
    return { ...r, mensagem, previaUrl: comPrevia ? previaMod().urlDe(lead) : '', palavras: regras.contaPalavras(r.mensagem.split(regras.TOKEN_LINK).join(' ')) };
  } catch (e) {
    throw classificar(e, op.modelo);
  }
}

// Empresa fictícia para o exemplo quando a fila está vazia
const EMPRESA_EXEMPLO = {
  id: null, name: 'Pizzaria Bella Massa', segment: 'pizzaria', category: 'Pizzaria', bairro: 'Centro', city: 'Joinville', uf: 'SC',
  rating: 4.8, ratingCount: 214, website: '',
  hours: ['segunda-feira: Fechado', 'terça a domingo: 18:00–23:30'],
  services: [{ label: 'Delivery', value: true }, { label: 'Retirada no local', value: true }, { label: 'Comer no local', value: true }],
  payment: [{ label: 'Cartão de crédito', value: true }, { label: 'Pagamento por aproximação', value: true }],
  photos: Array.from({ length: 8 }, () => ({ authors: [] })),
  reviews: [
    { rating: 5, when: 'há 2 semanas', text: 'Massa fininha e muito recheio. A de calabresa com catupiry é a melhor da cidade!' },
    { rating: 5, when: 'há 1 mês', text: 'Atendimento rápido, pizza chegou quentinha. Pedimos pelo WhatsApp e foi tranquilo.' },
    { rating: 4, when: 'há 2 meses', text: 'Muito boa, só demorou um pouco na sexta à noite.' }
  ]
};

module.exports = {
  configurada, opcoes, chaveDe, pronta, bloqueada, preparar, editar, exemplo, escrevendo, gasto, limiteAtingido, classificar, escreverTextosPrevia, comPreviaDe,
  EMPRESA_EXEMPLO, LIMITE_DIA, LIMITE_MES_PADRAO, EFFORT
};
