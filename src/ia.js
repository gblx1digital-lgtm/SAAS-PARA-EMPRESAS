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
const formato = require('./ia-formato');
const pj = require('./site/projeto');
const revisao = require('./site/revisao');
const pv3 = require('./site/criativo/prompt');
const avaliacao = require('./site/avaliacao');
const correcao = require('./site/criativo/correcao');
const fotosIa = require('./fotos-reais-ia');

// A prévia do site (src/previa.js) usa este módulo; aqui ela é lida só na hora (evita o ciclo de require)
const previaMod = () => require('./previa');
/** A mensagem desta empresa vai com o link do site? (prévia ligada e site pronto: montado, sem erro, link validado) */
function comPreviaDe(lead) {
  const pv = previaMod();
  return Boolean(lead && lead.id && pv.ligada() && pv.pronta(lead));
}
/** Barbearia ou consultório com o site pronto: a mensagem leva dois links (o site com o agendamento e o painel). */
function doisLinksDe(lead) {
  return comPreviaDe(lead) && temPainel(lead);
}
/** A demonstração tem o painel do dono: o da agenda (barbearia e consultório) ou o de pedidos (pizzaria com os pedidos online). */
function temPainel(lead) {
  return Boolean(pj.segmentoDe(lead).agenda) || require('./pedidos/exemplo').temPedidos(lead);
}
/**
 * Barbearia ou consultório com o site pronto e a mensagem guardada sem o link do painel (escrita ou editada
 * antes dos 2 links): não vale. A mensagem não sai, a aprovação dela cai e a IA escreve a nova, com os 2 links.
 */
function faltaPainel(lead) {
  return doisLinksDe(lead) && !String((lead.ia && lead.ia.mensagem) || '').includes(regras.TOKEN_PAINEL);
}
/** Troca as marcas dos links pelos links de verdade ('' se algum faltar e a marca estiver no texto). */
function comLinks(texto, lead) {
  let t = String(texto || '');
  if (t.includes(regras.TOKEN_PAINEL)) {
    const painel = comPreviaDe(lead) ? previaMod().urlPainelEnviavel(lead) : '';
    if (!painel) return '';
    t = t.split(regras.TOKEN_PAINEL).join(painel);
  }
  if (t.includes(regras.TOKEN_LINK)) {
    const url = comPreviaDe(lead) ? previaMod().urlEnviavel(lead) : '';
    if (!url) return '';
    t = t.split(regras.TOKEN_LINK).join(url);
  }
  return t;
}

const VERSAO = 2;                    // muda quando o jeito de pedir muda (as mensagens guardadas deixam de valer)
const EFFORT = 'medium';
const LIMITE_DIA = 300;              // chamadas à IA por dia
const LIMITE_MES_PADRAO = 50;        // US$ por mês
const BLOQUEIO_MS = 24 * 3600000;    // empresa cuja mensagem não passou na conferência: fora da fila por 24 h
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MODELO_SITE_PADRAO = 'claude-opus-5-5';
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

/** Modelo da IA dos sites (projeto e revisão): você escolhe em Mensagens; padrão: Opus 5.5. */
function modeloSite() {
  const s = storage.read('settings', {});
  return regras.MODELOS.some(m => m.id === s.iaModeloSite) ? s.iaModeloSite : MODELO_SITE_PADRAO;
}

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
  // Com o site pronto, a mensagem descreve o site: refazer o site pede mensagem nova
  // A barbearia e o consultório levam também o link do painel: a chave muda (as mensagens dos outros nichos continuam valendo)
  const previa = comPreviaDe(lead) ? `${lead.previa.slug}:${lead.previa.versaoSite || 0}${doisLinksDe(lead) ? ':painel' : ''}` : '';
  return crypto.createHash('sha1')
    .update(JSON.stringify([VERSAO, op.modelo, EFFORT, regras.sistema(op.instrucoes), regras.ficha(lead), op.remetente, previa]))
    .digest('hex').slice(0, 20);
}

/**
 * A mensagem guardada desta empresa, se ainda vale, com a saudação do momento e os links da prévia
 * no lugar de [[LINK_DA_PREVIA]] e [[LINK_DO_PAINEL]]. Senão, null.
 */
function pronta(lead, agora = new Date()) {
  const ia = lead && lead.ia;
  if (!ia || !ia.mensagem) return null;
  if (!ia.editada && ia.chave !== chaveDe(lead)) return null;
  if (faltaPainel(lead)) return null;
  // Site vencido, desativado ou com erro: a mensagem não sai
  return comLinks(regras.ajustarSaudacao(ia.mensagem, agora), lead) || null;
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
  // O texto do erro da API (sem o JSON inteiro em volta), para aparecer legível na tela
  const detalhe = String((e && (e.apiMessage || (e.error && e.error.error && e.error.error.message))) || msg).slice(0, 200);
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
  if (e instanceof Anthropic.BadRequestError) return erro('pausa', `A IA recusou o pedido: ${detalhe}`);
  if (e instanceof Anthropic.APIConnectionTimeoutError) return erro('temporario', 'A IA demorou demais para responder.');
  if (e instanceof Anthropic.APIConnectionError) return erro('temporario', 'Não consegui falar com a IA (conexão).');
  if (e instanceof Anthropic.APIError && status >= 500) return erro('temporario', 'A IA está instável no momento.');
  if (e instanceof Anthropic.APIError) return erro('pausa', `Erro da IA (${status || 'sem código'}): ${detalhe}`);
  return erro('temporario', `Erro ao escrever a mensagem: ${msg.slice(0, 200)}`);
}

// Schemas que a API recusou (gramática grande demais): até o sistema reiniciar, esses pedidos vão
// direto sem o formato, com o molde do JSON na mensagem (src/ia-formato.js)
const semFormato = new Set();
const NOMES_DOS_PEDIDOS = new Map([[pj.SCHEMA, 'projeto do site'], [pv3.SCHEMA_V3, 'projeto do site (direção criativa)'], [revisao.SCHEMA, 'revisão do site'],
  [avaliacao.SCHEMA, 'avaliação do site'], [correcao.SCHEMA, 'correção do site'], [fotosIa.SCHEMA, 'análise de foto']]);
const nomeDoPedido = (schema) => NOMES_DOS_PEDIDOS.get(schema) || 'mensagem';

/**
 * Uma chamada à IA com resposta em JSON. O prompt de sistema fica guardado em cache por 1 hora
 * (é igual para todas as empresas). system: texto ou lista de textos (cada um com o seu cache: o motor de direção
 * criativa manda as instruções comuns e o guia do nicho). user: texto ou blocos (texto e imagens).
 * stream: para respostas grandes (o projeto do site), recebe aos poucos e junta no fim. effort: o esforço do modelo
 * (o padrão de sempre; a avaliação e a correção da metodologia nova usam "high").
 * Se a API recusar o schema, repete uma vez sem ele (a conferência da resposta é a mesma).
 * Devolve { json, custo, servidoPor }.
 */
async function chamarIA({ modelo, system, schema, user, motivo, leadId, maxTokens = 16000, stream = false, effort = EFFORT }) {
  const limite = limiteAtingido();
  if (limite) throw erro('limite', limite);
  const comFormato = !semFormato.has(schema);
  const params = {
    model: modelo,
    max_tokens: maxTokens,
    output_config: comFormato ? { effort, format: { type: 'json_schema', schema } } : { effort },
    system: (Array.isArray(system) ? system : [system]).map(text => ({ type: 'text', text, cache_control: { type: 'ephemeral', ttl: '1h' } })),
    messages: [{ role: 'user', content: comFormato ? user : formato.comInstrucaoJson(user, schema) }]
  };
  // Se o modelo recusar o pedido, outro modelo responde no lugar (o Haiku não tem essa opção)
  if (modelo !== 'claude-haiku-5-5') { params.betas = [FALLBACK_BETA]; params.fallbacks = 'default'; }
  let res;
  try {
    res = stream ? await cliente().beta.messages.stream(params).finalMessage() : await cliente().beta.messages.create(params);
  } catch (e) {
    if (comFormato && formato.formatoRecusado(e && e.status, e && (e.apiMessage || e.message))) {
      semFormato.add(schema);
      console.warn(`[ia] A API recusou o formato do pedido (${nomeDoPedido(schema)}): ${String(e.apiMessage || e.message).slice(0, 200)} Repetindo sem o formato.`);
      return chamarIA({ modelo, system, schema, user, motivo, leadId, maxTokens, stream, effort });
    }
    throw classificar(e, modelo);
  }
  const custo = registrar(res, modelo, motivo, leadId);
  if (res.stop_reason === 'refusal') {
    const cat = (res.stop_details && res.stop_details.category) || '';
    throw erro(cat === 'reasoning_extraction' ? 'pausa' : 'empresa', `A IA recusou escrever para esta empresa${cat ? ` (${cat})` : ''}.`);
  }
  if (res.stop_reason === 'max_tokens') throw erro('empresa', 'A resposta da IA veio cortada.');
  const bloco = (res.content || []).find(b => b.type === 'text');
  const json = formato.lerJson(bloco ? bloco.text : '');
  if (!json) throw erro('empresa', 'A IA respondeu fora do formato combinado.');
  return { json, custo, servidoPor: res.model || modelo };
}

/** A mensagem de prospecção de uma empresa (uma chamada). */
async function chamar(lead, op, { motivo, anterior, problemas, comPrevia, doisLinks } = {}) {
  const projeto = comPrevia && lead.previa ? lead.previa.projeto : null;
  const r = await chamarIA({
    modelo: op.modelo,
    system: regras.sistema(op.instrucoes),
    schema: regras.SCHEMA,
    user: regras.pedido(lead, {
      remetente: op.remetente, saudacao: messages.greeting(new Date()), anterior, problemas, comPrevia, doisLinks,
      recursosPrevia: projeto ? pj.recursos(projeto, lead) : '', argumentoSite: projeto && projeto.analise ? projeto.analise.argumento : ''
    }),
    motivo,
    leadId: lead.id
  });
  if (typeof r.json.mensagem !== 'string') throw erro('empresa', 'A IA respondeu fora do formato combinado.');
  return r;
}

/** Escreve e confere. Se a 1ª mensagem não passar, a IA reescreve uma vez, sabendo os problemas. */
async function escrever(lead, op, motivo, comPrevia = false) {
  const doisLinks = comPrevia && temPainel(lead);
  let r = await chamar(lead, op, { motivo, comPrevia, doisLinks });
  let custo = r.custo;
  const problemas = regras.conferir(r.json, lead, op.remetente, { comPrevia, doisLinks });
  if (problemas.length) {
    const r2 = await chamar(lead, op, { motivo, anterior: r.json.mensagem, problemas, comPrevia, doisLinks });
    custo += r2.custo;
    const ainda = regras.conferir(r2.json, lead, op.remetente, { comPrevia, doisLinks });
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

// ─── IA dos sites ─────────────────────────────────────────────────────────────
/** Blocos do pedido do projeto: cada foto (miniatura de 768 px) com o número dela, e o texto. */
function blocosDoProjeto(lead, { fotos = [], imagens = [], recentes = [], anterior, problemas, revisao: rev, semImagens = false } = {}) {
  const blocos = [];
  for (const im of imagens) {
    blocos.push({ type: 'text', text: `Foto ${im.k + 1}` });
    blocos.push({ type: 'image', source: { type: 'base64', media_type: im.tipo || 'image/jpeg', data: im.base64 } });
  }
  blocos.push({ type: 'text', text: pj.pedido(lead, { fotos, recentes, anterior, problemas, revisao: rev, semImagens }) });
  return blocos;
}

/**
 * Projeto do site (src/site/projeto.js): a IA analisa a ficha e as fotos e devolve análise, direção
 * de arte, seções e textos. O sistema confere; se não passar, a IA refaz uma vez sabendo os problemas.
 * Com anterior/problemas/revisao, é a rodada de melhoria. Devolve { projeto, custo, tentativas }.
 */
async function projetarSite(lead, { fotos = [], imagens = [], recentes = [], anterior, problemas, revisao: rev, motivo = 'site', semImagens = false } = {}) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const modelo = modeloSite();
  // semImagens: as fotos do Google vão só como dados (a IA não vê essas fotos); nenhuma imagem segue no pedido
  const pedir = (extra) => chamarIA({
    modelo, system: pj.SISTEMA, schema: pj.SCHEMA, user: blocosDoProjeto(lead, { fotos, imagens: semImagens ? [] : imagens, recentes, semImagens, ...extra }),
    motivo, leadId: lead.id, maxTokens: 32000, stream: true
  });
  try {
    let r = await pedir({ anterior, problemas, revisao: rev });
    let custo = r.custo;
    let c = pj.conferir(r.json, lead, { totalFotos: fotos.length });
    let tentativas = 1;
    if (c.problemas.length) {
      r = await pedir({ anterior: r.json, problemas: c.problemas });
      custo += r.custo;
      tentativas++;
      c = pj.conferir(r.json, lead, { totalFotos: fotos.length });
      if (c.problemas.length) throw erro('empresa', `O projeto do site não passou na conferência: ${c.problemas.join(' ')}`);
    }
    return { projeto: c.projeto, custo: Math.round(custo * 1e6) / 1e6, tentativas, servidoPor: r.servidoPor };
  } catch (e) {
    throw classificar(e, modelo);
  }
}

/**
 * Projeto do site no motor de direção criativa (src/site/criativo/prompt.js): a análise, a direção criativa, o plano de
 * navegação, os textos e o estilo exclusivo, numa chamada. Os textos passam pela conferência de sempre; se não
 * passarem, a IA refaz uma vez sabendo os problemas. A direção criativa volta crua (bruto): quem chama confere com os
 * fatos do nicho (src/site/criativo/motor.js), sem outra chamada. contexto: { nicho, curta, recentes } (motor.contexto).
 * Com anterior/problemas/revisao/parecido, é a rodada de melhoria. Devolve { projeto, bruto, trocas, custo, tentativas }.
 * Fotos reais (contexto.fotos2, a marca fotos: 2): as instruções sem o banco de imagens, as imagens só das fotos
 * autorizadas pela empresa (cada uma com real: true; a do Google nunca segue) e textoFotos (src/site/criativo/fotos.js
 * textoParaIA) no lugar do texto das fotos.
 */
async function projetarSiteV3(lead, { fotos = [], imagens = [], contexto = {}, anterior, problemas, revisao: rev, parecido, motivo = 'site', semImagens = false, textoFotos = '', licoes = null } = {}) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const modelo = modeloSite();
  const fotos2 = Boolean(contexto.fotos2);
  // semImagens: as fotos do Google vão só como dados (a IA não vê essas fotos); nenhuma imagem segue no pedido. Com as
  // fotos reais, só as imagens das autorizadas
  const vistas = fotos2 ? imagens.filter(im => im && im.real === true) : (semImagens ? [] : imagens);
  const blocos = (extra) => {
    const b = [];
    for (const im of vistas) {
      b.push({ type: 'text', text: `Foto ${im.k + 1}` });
      b.push({ type: 'image', source: { type: 'base64', media_type: im.tipo || 'image/jpeg', data: im.base64 } });
    }
    // licoes (a segunda chance): o que a 1ª tentativa ensinou vale também na reescrita dos textos
    b.push({ type: 'text', text: pv3.pedidoV3(lead, { fotos, curta: contexto.curta, recentes: contexto.recentes || [], semImagens: semImagens || fotos2, textoFotos: fotos2 ? textoFotos : '', licoes, ...extra }) });
    return b;
  };
  const pedir = (extra) => chamarIA({
    modelo, system: pv3.sistemaV3(contexto.nicho, { fotos2 }), schema: pv3.SCHEMA_V3, user: blocos(extra),
    motivo, leadId: lead.id, maxTokens: 32000, stream: true
  });
  try {
    let r = await pedir({ anterior, problemas, revisao: rev, parecido });
    let custo = r.custo;
    let c = pv3.conferirV3(r.json, lead, { totalFotos: fotos.length });
    let tentativas = 1;
    // Os avisos (as repetições entre linhas vizinhas) pedem a mesma reescrita, mas o que sobrar deles não barra o site
    if (c.problemas.length || (c.avisos || []).length) {
      r = await pedir({ resposta: r.json, problemas: [...c.problemas, ...(c.avisos || [])] });
      custo += r.custo;
      tentativas++;
      c = pv3.conferirV3(r.json, lead, { totalFotos: fotos.length });
      if (c.problemas.length) throw erro('empresa', `O projeto do site não passou na conferência: ${c.problemas.join(' ')}`);
    }
    return { projeto: c.projeto, bruto: c.bruto, trocas: c.trocas, custo: Math.round(custo * 1e6) / 1e6, tentativas, servidoPor: r.servidoPor };
  } catch (e) {
    throw classificar(e, modelo);
  }
}

/**
 * Revisão do site com nota (src/site/revisao.js): capturas, projeto e medições do navegador. padrao (odontologia): as
 * capturas do padrão de qualidade, que vão antes, com a régua (src/site/padrao.js). vizinhos (motor novo): a primeira
 * dobra dos sites anteriores mais parecidos, para a personalização.
 */
async function revisarSite(lead, { projeto, qa, capturas = [], padrao = null, vizinhos = [] } = {}) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const modelo = modeloSite();
  try {
    const r = await chamarIA({
      modelo, system: revisao.SISTEMA, schema: revisao.SCHEMA, user: revisao.pedido(lead, projeto, qa, capturas, { padrao, vizinhos }),
      motivo: 'revisao', leadId: lead.id, maxTokens: 12000, stream: true
    });
    if (!r.json.notas || typeof r.json.notas !== 'object') throw erro('empresa', 'A revisão da IA veio fora do formato combinado.');
    return r;
  } catch (e) {
    throw classificar(e, modelo);
  }
}

/**
 * A avaliação da metodologia nova (src/site/avaliacao.js): só o site montado (as capturas com rótulo, as medições, os
 * testes e os textos da página), a ficha e os vizinhos; da 2ª rodada em diante, o histórico. Esforço alto, com espaço
 * para a resposta. Devolve { json, custo, servidoPor, rotulos ({ C1: arquivo }), validos (os rótulos que existem) }.
 */
async function avaliarSite(lead, { conf, pasta, vizinhos = [], historico = null, padrao = null } = {}) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const modelo = modeloSite();
  const p = avaliacao.pedido(lead, conf || {}, pasta, { padrao, vizinhos, historico });
  try {
    const r = await chamarIA({
      modelo, system: avaliacao.SISTEMA, schema: avaliacao.SCHEMA, user: p.blocos,
      motivo: 'avaliacao', leadId: lead.id, maxTokens: 32000, stream: true, effort: 'high'
    });
    if (!r.json.notas || typeof r.json.notas !== 'object') throw erro('empresa', 'A avaliação da IA veio fora do formato combinado.');
    return { ...r, rotulos: p.rotulos, validos: p.validos };
  } catch (e) {
    throw classificar(e, modelo);
  }
}

/**
 * A correção da metodologia nova (src/site/criativo/correcao.js): o plano por critério e as operações pontuais (o
 * sistema aplica e confere depois: correcao.aplicar). dados: os de correcao.pedido mais pasta, rotulos e vizinhos (as
 * capturas citadas vão como imagem). As instruções: as do corretor e o guia do nicho (cada uma com o seu cache).
 */
async function corrigirSite(lead, dados = {}) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const modelo = modeloSite();
  // Fotos reais (a marca fotos: 2): o guia do nicho sem o banco de imagens
  const guia = pv3.guiaV3(lead.segment, { fotos2: Boolean(dados.projeto && dados.projeto.criativo && dados.projeto.criativo.fotos === 2) });
  try {
    const r = await chamarIA({
      modelo, system: guia ? [correcao.SISTEMA, guia] : correcao.SISTEMA, schema: correcao.SCHEMA,
      user: correcao.blocos(lead, dados, { pasta: dados.pasta, rotulos: dados.rotulos || {}, vizinhos: dados.vizinhos || [] }),
      motivo: 'correcao', leadId: lead.id, maxTokens: 24000, stream: true, effort: 'high'
    });
    if (!Array.isArray(r.json.operacoes)) throw erro('empresa', 'A correção da IA veio fora do formato combinado.');
    return r;
  } catch (e) {
    throw classificar(e, modelo);
  }
}

/**
 * A análise de uma foto autorizada pela empresa (src/fotos-reais.js; o pedido e as regras: src/fotos-reais-ia.js): a
 * foto (JPEG de até 768 px, sem metadados) e só o segmento da empresa, sem o nome, o telefone ou quem enviou. Esforço
 * baixo: é a leitura de uma foto. As fotos do Google nunca chegam aqui. Devolve { analise, custo, servidoPor }.
 */
async function analisarFoto(lead, foto, base64) {
  if (!configurada()) throw erro('config', SEM_CHAVE);
  const modelo = modeloSite();
  try {
    const r = await chamarIA({
      modelo, system: fotosIa.SISTEMA, schema: fotosIa.SCHEMA, user: fotosIa.pedido(lead, foto, base64),
      motivo: 'foto', leadId: lead.id, maxTokens: 4000, effort: 'low'
    });
    const analise = fotosIa.normalizar(r.json);
    if (!analise) throw erro('empresa', 'A análise da foto veio fora do formato combinado.');
    return { analise, custo: r.custo, servidoPor: r.servidoPor };
  } catch (e) {
    throw classificar(e, modelo);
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
    if (lead.ia && lead.ia.editada && !nova && !faltaPainel(lead)) return lead.ia;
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
  // Os links voltam a ser as marcas: na hora do envio eles só entram se o site estiver pronto e validado.
  // O do painel primeiro (o link do site é o começo dele).
  const url = lead.previa ? previaMod().urlPublica(lead) : '';
  const painel = lead.previa ? previaMod().urlPainel(lead) : '';
  let m = t;
  if (painel) m = m.split(painel).join(regras.TOKEN_PAINEL);
  if (url) m = m.split(url).join(regras.TOKEN_LINK);
  // Barbearia ou consultório com o site pronto: a mensagem leva os 2 links (o do site e o do painel)
  if (doisLinksDe(lead) && !(m.includes(regras.TOKEN_LINK) && m.includes(regras.TOKEN_PAINEL))) {
    throw Object.assign(new Error(`A mensagem ${regras.ehConsultorio(lead) ? 'do consultório' : 'da barbearia'} precisa ter os 2 links, cada um numa linha própria: o do site (${url}) e o do painel (${painel}).`), { status: 400 });
  }
  lead.ia = { ...(lead.ia || {}), mensagem: m, editada: true, editadaEm: new Date().toISOString() };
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
    // Com a prévia ligada e sem o site pronto, monta o site da empresa (em segundo plano: leva alguns
    // minutos) e ele vai para a aba Aprovar, com a mensagem. O envio automático usa o mesmo site.
    const pv = previaMod();
    if (lead.id && pv.montando(lead)) return { montando: true, etapa: pv.info(lead).etapa };
    if (lead.id && pv.ligada() && !lead.contactedAt && !pv.desativada(lead) && !(lead.previa && lead.previa.versao === 2 && pv.valida(lead))) {
      // Erros na hora (chave, limite do dia) aparecem já; a montagem segue sozinha
      const montagem = pv.preparar(lead, { motivo: 'exemplo' });
      await Promise.race([montagem, new Promise(r => setTimeout(r, 300))]);
      montagem.catch(e => console.error('[site]', lead.id, e.message));
      return { montando: true, etapa: pv.info(lead).etapa };
    }
    const comPrevia = comPreviaDe(lead);
    const r = await escrever(lead, op, 'exemplo', comPrevia);
    let mensagem = regras.ajustarSaudacao(r.mensagem, new Date());
    if (comPrevia) mensagem = comLinks(mensagem, lead) || mensagem;
    return {
      ...r, mensagem, previaUrl: comPrevia ? previaMod().urlEnviavel(lead) : '', painelUrl: comPrevia ? previaMod().urlPainelEnviavel(lead) : '',
      palavras: regras.contaPalavras(r.mensagem.split(regras.TOKEN_LINK).join(' ').split(regras.TOKEN_PAINEL).join(' '))
    };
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
  configurada, opcoes, modeloSite, chaveDe, pronta, bloqueada, preparar, editar, exemplo, escrevendo, gasto, limiteAtingido, classificar,
  projetarSite, projetarSiteV3, revisarSite, avaliarSite, corrigirSite, analisarFoto, comPreviaDe, doisLinksDe, faltaPainel, VERSAO, EMPRESA_EXEMPLO, LIMITE_DIA, LIMITE_MES_PADRAO, MODELO_SITE_PADRAO, EFFORT
};
