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
 * Preparação (em segundo plano, com o robô ligado), uma por vez: o site (src/previa.js: projeto da IA, conferência no
 * navegador, nota, link validado) e a mensagem com o link (src/ia.js). O envio em si nunca espera a IA. A reserva à frente
 * conta só os sites que vão sair (aprovados por você ou no padrão): 5 com "Aprovar antes" ligado; no automático, o máximo
 * por dia do envio (de 5 a 30), para o robô deixar pronto de noite o envio do dia seguinte. O site abaixo do padrão não
 * ocupa vaga: o robô corrige, dá a segunda chance (do zero, com outra direção) e separa o que não chegou ao padrão.
 *
 * Aprovação (padrão: ligada): só sai a empresa que você aprovou na aba Aprovar (o site e a mensagem
 * daquela versão), na ordem da fila. Sem a aprovação, só saem sites no padrão: status "Aprovado" (média 9,5 ou mais,
 * nenhum critério abaixo de 9 e as outras condições da liberação: src/site/revisao.js) e, com a metodologia nova ligada,
 * a avaliação nova confirmada por uma segunda avaliação. Os separados nunca saem sozinhos.
 * O link do site é aberto de novo logo antes de cada envio: se não abrir, a mensagem não sai. Com as fotos do Google do
 * dia no fim, o site com fotos do Google espera (quem abrisse depois do limite o veria sem as fotos).
 *
 * Travas: a última conferência é feita logo antes de a mensagem sair, depois do "digitando..."
 * (pausou, a empresa respondeu ou saiu da fila? não sai, e a empresa volta para a fila). WhatsApp
 * desconectado pelo celular desliga o robô. No Railway sem volume, o robô não liga (src/volume.js).
 * Depois de reiniciar, o intervalo desde a última mensagem continua valendo.
 */
const storage = require('./storage');
const volume = require('./volume');
const leads = require('./leads');
const messages = require('./messages');
const whatsapp = require('./whatsapp');
const { BY_ID } = require('./segments');
const { STATE_NAMES } = require('./cities');
const intel = require('./intel');
const ia = require('./ia');
const previa = require('./previa');
const fotosGoogle = require('./fotos-google');

// Em testes (NODE_ENV=test + AUTOSEND_FAST=1) o tempo corre 600x mais rápido
const SCALE = process.env.NODE_ENV === 'test' && process.env.AUTOSEND_FAST === '1' ? 600 : 1;
const MIN_GAP_MS = 60000 / SCALE;         // 1 minuto, sempre
const HOUR_MS = 3600000 / SCALE;
const MAX_PER_HOUR_CEILING = 60;          // com 1 minuto entre mensagens, mais que 60 por hora é impossível
const MAX_PER_DAY_CEILING = 500;          // evita um zero a mais digitado sem querer
const RECOMMENDED = { hour: 10, day: 30 }; // chip novo, nas primeiras semanas
const TICK_MS = Math.max(5000 / SCALE, 5);
const ERROR_BACKOFF_MS = 5 * 60000 / SCALE;
const PREPARAR_A_FRENTE = 5;              // sites que vão sair, prontos à frente do envio, com "Aprovar antes" ligado
const A_FRENTE_MAX = 30;                  // no automático: o máximo por dia do envio, de 5 a 30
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
let prepararDepois = 0; // depois de um erro da IA, a preparação espera um pouco (não insiste na hora)
let busy = false;
let consecutiveErrors = 0;
let pausedReason = '';
let timer = null;

function config() {
  const s = storage.read('settings', {});
  const cfg = { ...DEFAULTS, ...(s.autosend || {}) };
  // Nicho que saiu da busca não conta no filtro (se só ele estava marcado, volta a "todos os nichos")
  cfg.segments = (cfg.segments || []).filter(id => BY_ID[id]);
  return cfg;
}

/** Intervalo até a próxima mensagem: a hora dividida pelo máximo por hora, variando 25% para mais ou para menos. */
function gapMs(cfg) {
  const avg = HOUR_MS / cfg.hourlyLimit;
  return Math.max(MIN_GAP_MS, Math.round(avg * (0.75 + Math.random() * 0.5)));
}

const limit = (v, fallback, max) => Math.min(Math.max(Math.round(Number(v)) || fallback, 1), max);

function saveConfig(changes = {}) {
  const s = storage.read('settings', {});
  const cur = config(); // já sem os nichos que saíram da busca
  const prevHourly = cur.hourlyLimit;
  const hhmm = (v, fb) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : fb);
  if (changes.enabled !== undefined) {
    const antes = cur.enabled;
    cur.enabled = Boolean(changes.enabled);
    if (cur.enabled) { pausedReason = ''; consecutiveErrors = 0; prepararDepois = 0; }
    // Quando você liga o robô (a montagem que falhou por créditos, chave ou pedido recusado ganha a nova tentativa depois)
    if (cur.enabled && !antes) cur.ligadoEm = new Date().toISOString();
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

/** Pode receber mensagem automática? (sem olhar os filtros de nicho, estado e cidade; nicho que saiu da busca não recebe) */
function eligible(l, cfg) {
  return l.status === 'novo' && Boolean(BY_ID[l.segment]) && l.mobile && !l.contactedAt && !l.autoSkip && !String(l.notes || '').trim() &&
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

// ─── Preparação e aprovação ───────────────────────────────────────────────────
/** Já preparada: site novo montado (ou só a mensagem, com a prévia desligada). */
function preparada(l) {
  if (previa.ligada()) return Boolean(l.previa && l.previa.versao === 2 && previa.valida(l) && l.previa.situacao !== 'montando' && !previa.montando(l));
  return Boolean(ia.pronta(l));
}
const emPreparo = (l) => previa.montando(l) || ia.escrevendo(l);

/**
 * Não deu para montar o site e espera você (Tentar de novo, na aba Aprovar): o robô e o "Preparar a próxima" passam para
 * a seguinte. A montagem que parou ganha uma nova tentativa sozinha (src/previa.js repeticaoDevida): a de créditos, chave
 * ou pedido recusado depois que você liga o robô de novo, a do limite quando ele libera, as outras depois de 1 hora e a
 * interrompida por um reinício na hora (até 2 seguidas). Enquanto ela espera essa hora, também não é pendente sua.
 */
function falhaPendente(l, now = Date.now()) {
  if (!previa.ligada() || !l.previaFalha || preparada(l) || previa.montando(l)) return false;
  return !previa.repeticaoPossivel(l, now);
}

/**
 * O robô pode montar o site desta empresa agora? Sem site pronto, ativa, fora dos separados e sem montagem parada (ou com
 * a nova tentativa já devida: a hora certa de cada tipo de falha).
 */
function podeMontar(l, cfg, now = Date.now()) {
  if (preparada(l) || previa.desativada(l) || previa.separado(l) || emPreparo(l)) return false;
  if (!previa.ligada()) return true;
  return !previa.montagemParada(l, now) || previa.repeticaoDevida(l, { ligadoEm: cfg.ligadoEm, now });
}

/**
 * O ramo automático do envio: o site sai sem a sua aprovação? Só o site no padrão (src/previa.js saiSozinho: "Aprovado",
 * com a metodologia nova ligada a avaliação nova confirmada, nada esperando o robô ou você e fora dos separados). Não
 * olha a mensagem nem as fotos do Google do dia. Com o site desligado nas mensagens, sai a mensagem pronta.
 */
function podeSairSozinho(l, now = Date.now()) {
  return !previa.ligada() || previa.saiSozinho(l, now);
}

/** Ocupa uma vaga à frente: pronto e vai sair (aprovado por você ou no padrão). Os separados e os abaixo do padrão, não. */
function contaAFrente(l, now = Date.now()) {
  return preparada(l) && (previa.aprovada(l) || podeSairSozinho(l, now));
}

/** Quantos sites que vão sair ficam prontos à frente: 5 com "Aprovar antes"; no automático, o máximo por dia (de 5 a 30). */
function aFrente(cfg = config()) {
  return previa.aprovarAntes() ? PREPARAR_A_FRENTE : Math.min(A_FRENTE_MAX, Math.max(PREPARAR_A_FRENTE, cfg.dailyLimit || PREPARAR_A_FRENTE));
}

/** As fotos do Google do dia estão no fim e o site mostra fotos do Google: espera (o site sem elas continua saindo). */
function travaFotos(l, now = Date.now()) {
  return previa.ligada() && previa.comFotosDoGoogle(l) && fotosGoogle.noFim(now);
}

/**
 * Pode sair agora: mensagem pronta, site pronto (montado, sem erro, link validado, ativo) e aprovado por você. Sem a
 * aprovação ligada, só o site no padrão (podeSairSozinho: status "Aprovado" pela src/site/revisao.js, com média 9,5 ou
 * mais, nenhum critério abaixo de 9, testes, telas, link, sem erro crítico, sem informação inventada, demonstração
 * identificada e diferente dos sites anteriores; com a metodologia nova ligada, a avaliação nova confirmada).
 */
function podeEnviar(l) {
  if (!ia.pronta(l)) return false;
  if (previa.ligada() && (!previa.pronta(l) || previa.montando(l))) return false;
  if (previa.aprovada(l)) return true; // aprovada por você (vale também no modo automático)
  if (previa.aprovarAntes()) return false;
  return podeSairSozinho(l);
}

/**
 * Por que a mensagem não pode mais sair ('' = pode). Conferido depois do link e de novo logo antes
 * de enviar, depois do "digitando...": o envio leva alguns segundos e muita coisa muda nesse tempo.
 */
function motivoParaParar(l) {
  if (!config().enabled) return 'o envio foi pausado';
  if (l.status !== 'novo') return 'a empresa respondeu ou mudou de situação durante o envio';
  if (contacted().has(l.phone)) return 'este número conversou com o seu WhatsApp durante o envio';
  if (l.autoSkip || String(l.notes || '').trim()) return 'a empresa saiu da fila durante o envio';
  if (!podeEnviar(l)) return 'a empresa saiu da aprovação durante o envio';
  return '';
}

/**
 * Prepara à frente do envio, um passo por vez (só com o robô ligado). A ordem:
 *  1. sem IA, mesmo com a IA em pausa: o link que falhou é conferido de novo (1 vez por hora) e os sites que não
 *     chegaram ao padrão e que o robô não vai mais tentar vão para os separados;
 *  2. a mensagem que faltou num site pronto;
 *  3. o freio de qualidade (a maioria dos sites novos não chega ao padrão): para de montar e corrigir aqui;
 *  4. os "refazer" de sempre, um site por vez e na cota do dia: a odontologia antiga com o padrão novo, os avaliados com a
 *     conferência errada, as fotos reais, o motor novo, o ciclo de qualidade da metodologia nova e os sites com 8;
 *  5. a segunda chance do site que não chegou ao padrão (do zero, com outra direção), na mesma cota;
 *  6. a nova tentativa da montagem que parou (falha ou reinício) e o site "Reprovado" sem nota porque parou no meio;
 *  7. a reserva: com os sites que vão sair já prontos à frente (aFrente), para; senão, o site da próxima empresa da fila
 *     (pulando os separados e as falhas que esperam a hora delas).
 */
function prepararAFrente(cfg, now = Date.now()) {
  if (!cfg.enabled || !volume.atual().persistente) return;
  const fila = queue(cfg);
  if (previa.ligada()) {
    const link = previa.proximaLink(fila, now);
    if (link) previa.conferirLinkDeNovo(link).catch(e => console.error('[link]', link.id, e.message));
    previa.marcarSeparados({ now });
  }
  if (now < prepararDepois || !ia.configurada() || messages.missingSenderName(storage.read('settings', {})) || ia.limiteAtingido(now)) return;
  if (fila.some(emPreparo)) return;
  const semMensagem = fila.find(l => preparada(l) && previa.pronta(l) && !ia.pronta(l) && !l.contactedAt);
  if (previa.ligada() && semMensagem) {
    ia.preparar(semMensagem, { motivo: 'envio' }).catch(e => falhaDaIA(semMensagem, e));
    return;
  }
  if (!previa.ligada()) {
    if (fila.filter(l => contaAFrente(l, now)).length >= aFrente(cfg)) return;
    const proxima = fila.find(l => podeMontar(l, cfg, now));
    if (proxima) ia.preparar(proxima, { motivo: 'envio' }).catch(e => falhaDaIA(proxima, e));
    return;
  }
  // O freio de qualidade: o envio dos aprovados, a mensagem e a conferência do link continuam
  if (previa.freio()) return;
  const outraMontando = () => leads.all().some(l => previa.montando(l));
  // Odontologia: um site antigo por vez, refeito com o padrão novo (com cópia do anterior), dentro do limite do dia
  const antiga = previa.proximaPadraoNovo(fila, now);
  if (antiga) {
    if (previa.limiteDoDia(now) || outraMontando()) return;
    previa.refazerComPadrao(antiga).catch(e => falhaDaIA(antiga, e));
    return;
  }
  // Os sites avaliados com a conferência errada (previa.marcarReconferir): passam pelo ciclo de qualidade de novo, um
  // por vez, antes dos outros "refazer" e na mesma cota do dia
  const reconf = previa.proximaReconferir(fila, now);
  if (reconf) {
    if (outraMontando()) return;
    previa.qualidadePeloRobo(reconf).catch(e => falhaDaIA(reconf, e));
    return;
  }
  // Fotos reais: um site por vez, refeito com as fotos da própria empresa (com cópia do anterior), na mesma cota do dia
  // do motor novo: primeiro os que ganharam fotos novas, depois a odontologia com as imagens do banco e os outros
  const comFotos = previa.proximaFotos(fila, now);
  if (comFotos) {
    if (previa.limiteDoDia(now) || outraMontando()) return;
    previa.refazerComFotos(comFotos).catch(e => falhaDaIA(comFotos, e));
    return;
  }
  // Motor novo: um site feito antes da direção criativa por vez (com cópia do anterior), na cota do dia e dentro do limite
  const refazer = previa.proximaMotorNovo(fila, now);
  if (refazer) {
    if (previa.limiteDoDia(now) || outraMontando()) return;
    previa.refazerComMotor(refazer).catch(e => falhaDaIA(refazer, e));
    return;
  }
  // Metodologia nova ligada (Mensagens e IA): os sites do motor novo ainda sem a avaliação nova passam pelo ciclo de
  // qualidade (avaliar e corrigir), um por vez, na mesma cota do dia do motor novo (no lugar do refazer dos sites com 8)
  const ciclo = previa.proximaQualidade(fila, now);
  if (ciclo) {
    if (outraMontando()) return;
    previa.qualidadePeloRobo(ciclo).catch(e => falhaDaIA(ciclo, e));
    return;
  }
  // Os sites do motor novo que ficaram com 8 na revisão de antes: um por vez, refeitos com a correção nova (com cópia do
  // anterior, que volta se o novo não ficar melhor), na mesma cota do dia do motor novo
  const nota = previa.proximaNota(fila, now);
  if (nota) {
    if (previa.limiteDoDia(now) || outraMontando()) return;
    previa.refazerComNota(nota).catch(e => falhaDaIA(nota, e));
    return;
  }
  // A segunda chance: o site que não chegou ao padrão é montado de novo, do zero, com outra direção (com cópia do
  // anterior: fica o melhor para enviar), na mesma cota do dia. Só sem limite do dia e sem outra montagem em andamento
  const segunda = previa.proximaSegundaChance(fila, now);
  if (segunda) {
    if (previa.limiteDoDia(now) || outraMontando()) return;
    previa.refazerSegundaChance(segunda).catch(e => falhaDaIA(segunda, e));
    return;
  }
  // A montagem que parou (falha ou reinício) e o site "Reprovado" sem nota porque parou no meio: a nova tentativa
  const parada = previa.proximaReconstrucao(fila, { ligadoEm: cfg.ligadoEm, now });
  if (parada) {
    if (previa.limiteDoDia(now) || outraMontando()) return;
    previa.prepararPeloRobo(parada, now).catch(e => falhaDaIA(parada, e));
    return;
  }
  // A reserva: só contam os sites que vão sair (os abaixo do padrão e os separados não ocupam vaga)
  if (fila.filter(l => contaAFrente(l, now)).length >= aFrente(cfg)) return;
  const proxima = fila.find(l => podeMontar(l, cfg, now));
  if (!proxima || previa.limiteDoDia(now)) return;
  previa.prepararPeloRobo(proxima, now).catch(e => falhaDaIA(proxima, e));
}

/** Resumo de uma empresa para a fila e para a aba Aprovar (olhar a tela nunca chama a IA). */
function resumo(l, pos, now = Date.now()) {
  const p = previa.info(l);
  const message = ia.pronta(l, new Date(now));
  const recente = l.iaErro && now - Date.parse(l.iaErro.em) < 24 * 3600000;
  return {
    id: l.id, name: l.name, segment: l.segment, category: l.category || '', city: l.city, uf: l.uf, bairro: l.bairro || '', phone: l.phone,
    rating: l.rating, ratingCount: l.ratingCount, score: intel.score(l).score, naFila: pos.has(l.id), posicao: pos.get(l.id) || null,
    previa: p, previaUrl: previa.urlDe(l), message, editada: Boolean(message && l.ia.editada),
    argumento: message && !l.ia.editada ? l.ia.argumento || '' : '', mensagemErro: recente ? l.iaErro.motivo : '',
    escrevendo: emPreparo(l), preparada: preparada(l), aprovada: previa.aprovada(l), podeEnviar: podeEnviar(l),
    // O envio automático só com site 100%: sai sozinho (no padrão), espera as fotos do Google do dia, separado
    saiSozinho: previa.ligada() ? previa.saiSozinho(l, now) : false, esperaFotosDoDia: podeEnviar(l) && travaFotos(l, now), separado: previa.separado(l)
  };
}

/** Próximas da fila, com a situação de cada uma. */
function preview(n = 8, now = Date.now()) {
  const fila = queue();
  const pos = new Map(fila.map((l, i) => [l.id, i + 1]));
  return fila.slice(0, n).map(l => resumo(l, pos, now));
}

/**
 * Aba Aprovar: sites montando, esperando a sua aprovação, aprovados esperando o envio (na ordem da fila) e os separados
 * ("Não chegaram ao padrão": o robô não envia). Empresas fora da fila atual (outro filtro) também aparecem, marcadas.
 */
function painelAprovar(now = Date.now()) {
  const cfg = config();
  const fila = queue(cfg);
  const pos = new Map(fila.map((l, i) => [l.id, i + 1]));
  const comSite = (l) => l.previa && l.previa.versao === 2 && (previa.valida(l, now) || previa.montando(l));
  // Não deu para montar (erro ou o sistema reiniciou no meio) e a empresa ainda não tem site
  const falhou = (l) => previa.ligada() && Boolean(l.previaFalha) && !previa.montando(l) && !comSite(l);
  const candidatas = leads.all().filter(l => !l.contactedAt && !l.autoSkip && l.status === 'novo' &&
    (previa.montando(l) || comSite(l) || falhou(l) || (!previa.ligada() && ia.pronta(l))));
  const ordem = (a, b) => (pos.get(a.id) || 1e9) - (pos.get(b.id) || 1e9) || String(a.previa && a.previa.criadaEm).localeCompare(String(b.previa && b.previa.criadaEm));
  const lista = (f) => candidatas.filter(f).sort(ordem).map(l => resumo(l, pos, now));
  const separadoAqui = (l) => !previa.montando(l) && !falhou(l) && !previa.aprovada(l) && previa.separado(l);
  return {
    aprovarAntes: previa.aprovarAntes(), ligada: previa.ligada(), aFrente: aFrente(cfg),
    prontosAFrente: fila.filter(l => contaAFrente(l, now)).length,
    sitesHoje: previa.sitesHoje(now), sitesPorDia: previa.sitesPorDia(), dailyLimit: cfg.dailyLimit,
    montando: lista(l => previa.montando(l)),
    falhas: lista(falhou),
    aguardando: lista(l => !previa.montando(l) && !falhou(l) && !previa.aprovada(l) && !previa.separado(l)),
    aprovadas: lista(l => !previa.montando(l) && !falhou(l) && previa.aprovada(l)),
    separados: lista(separadoAqui),
    // O freio de qualidade (a maioria dos sites novos não chega ao padrão: o robô parou de montar e corrigir) e as fotos
    // do Google do dia no fim (os sites com elas esperam)
    freio: previa.ligada() ? previa.freio() : null,
    fotosNoFim: previa.ligada() && fotosGoogle.noFim(now),
    metodologiaNova: previa.ligada() && storage.read('settings', {}).metodologiaNova === true,
    padrao: previa.painelPadrao(), // odontologia: o padrão de qualidade da revisão (ou por que ainda não há)
    motor: previa.painelMotor(now) // motor novo: os sites feitos antes que o robô refaz (null sem nicho ligado)
  };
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
  if (!volume.atual().persistente) return { ...base, state: 'sem_volume', message: volume.aviso(volume.atual()) };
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
  // Sai a primeira da fila que já pode sair (aprovada por você ou, sem a aprovação, no padrão); as outras continuam sendo
  // preparadas. O site com fotos do Google espera quando as fotos do Google do dia estão no fim (o sem elas continua saindo)
  const podem = fila.filter(podeEnviar);
  if (podem.some(l => !travaFotos(l, now))) return { ...base, state: 'pronto', message: 'Enviando...' };
  const separados = previa.ligada() ? fila.filter(l => previa.separado(l) && !podeEnviar(l)).length : 0;
  const separadosTxt = separados ? ` ${separados === 1 ? '1 site não chegou' : `${separados} sites não chegaram`} ao padrão e ${separados === 1 ? 'ficou separado' : 'ficaram separados'} na aba Aprovar (o robô não envia).` : '';
  if (podem.length) {
    return { ...base, state: 'limite_fotos', message: `${podem.length === 1 ? 'O site pronto para sair mostra' : `Os ${podem.length} sites prontos para sair mostram`} fotos do Google, e as fotos do Google de hoje estão no fim: ${podem.length === 1 ? 'ele espera' : 'eles esperam'} o limite de amanhã (quem abrisse agora veria o site sem as fotos). Para não esperar, aumente "Fotos do Google por dia" em Mensagens e IA. O robô continua preparando os próximos.` };
  }
  // Prontos e esperando: a sua aprovação ou, sem a aprovação ligada, o robô (correção, segunda chance, conferência do link
  // ou a mensagem); os separados ficam de fora
  const esperandoL = fila.filter(l => preparada(l) && !podeEnviar(l) && !previa.separado(l));
  const comRobo = previa.aprovarAntes() || !previa.ligada() ? 0 : esperandoL.filter(l => previa.pendenteDoRobo(l, { now }) || (previa.pronta(l, now) && !ia.pronta(l))).length;
  const esperando = esperandoL.length - comRobo;
  const aprovar = (comRobo ? ` ${comRobo === 1 ? '1 site está' : `${comRobo} sites estão`} com o robô (correção, segunda chance, conferência do link ou a mensagem).` : '') +
    (esperando ? ` ${esperando === 1 ? '1 empresa espera' : `${esperando} empresas esperam`} a sua aprovação na aba Aprovar.` : '');
  const agora = fila.find(emPreparo);
  if (agora) {
    const et = previa.info(agora).etapa;
    return { ...base, state: 'preparando', message: `Preparando ${previa.ligada() ? 'o site' : 'a mensagem'} da ${agora.name}${et ? ` (${et.texto.charAt(0).toLowerCase()}${et.texto.slice(1)})` : ''}...${aprovar}${separadosTxt}` };
  }
  const falhas = fila.filter(l => falhaPendente(l, now)).length;
  const semMontar = falhas ? ` ${falhas === 1 ? '1 empresa não deu' : `${falhas} empresas não deram`} para montar: veja o motivo na aba Aprovar e clique em Tentar de novo.` : '';
  const aPreparar = fila.some(l => podeMontar(l, cfg, now));
  const cheia = fila.filter(l => contaAFrente(l, now)).length >= aFrente(cfg);
  const nenhumNoPadrao = previa.aprovarAntes() ? '' : 'Nenhum site aprovado no padrão (média 9,5 ou mais, nenhum critério abaixo de 9 e todos os testes) para enviar sozinho.';
  if ((esperandoL.length || separados) && (cheia || !aPreparar)) {
    return { ...base, state: 'aguardando_aprovacao', message: `${nenhumNoPadrao}${aprovar}${separadosTxt}${semMontar}`.trim() };
  }
  if (!aPreparar && falhas) return { ...base, state: 'falha_montagem', message: semMontar.trim() };
  // O freio de qualidade: o robô parou de montar e corrigir (o envio dos aprovados continua)
  const fr = previa.ligada() ? previa.freio() : null;
  if (fr) return { ...base, state: 'freio', message: `${fr.texto}${aprovar}${separadosTxt}` };
  // O limite de gasto só segura sites e mensagens novos: um já pronto (e pago) ainda sai
  const limiteIa = ia.limiteAtingido(now);
  if (limiteIa) return { ...base, state: 'limite_ia', message: `${limiteIa}${aprovar}${separadosTxt}` };
  const limiteSites = previa.ligada() ? previa.limiteDoDia(now) : '';
  if (limiteSites) return { ...base, state: 'limite_sites', message: `${limiteSites}${aprovar}${separadosTxt}` };
  return { ...base, state: 'preparando', message: `A IA vai preparar ${previa.ligada() ? 'o site e a mensagem' : 'a mensagem'} da próxima empresa...${aprovar}${separadosTxt}` };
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
  prepararDepois = now + (e.tipo === 'empresa' ? MIN_GAP_MS : ERROR_BACKOFF_MS);
  nextAt = Math.max(nextAt, prepararDepois);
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
    const cfg = config();
    prepararAFrente(cfg, now); // em segundo plano (o envio não espera)
    const st = describe(now);
    if (st.state !== 'pronto') return;
    const lead = queue(cfg).find(l => podeEnviar(l) && !travaFotos(l, now));
    if (!lead) return;
    // O link do site precisa abrir agora, pelo endereço público (a mensagem nunca sai com link quebrado)
    if (previa.ligada() && lead.previa) {
      const v = await previa.revalidar(lead);
      if (!v.ok) {
        consecutiveErrors++;
        nextAt = Date.now() + MIN_GAP_MS;
        addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'erro', error: `Não enviada: ${v.erro}` });
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          pausedReason = `Pausado automaticamente após ${MAX_CONSECUTIVE_ERRORS} erros seguidos (${v.erro}). Confira o endereço dos sites e ligue de novo.`;
          saveConfig({ enabled: false });
        }
        return;
      }
      if (motivoParaParar(lead)) return; // pausou ou mudou algo enquanto o link era conferido
    }
    const text = ia.pronta(lead, new Date()); // já escrita, conferida e aprovada; só a saudação é acertada agora
    if (!text) return;

    // Reserva a empresa antes de enviar e grava na hora (não manda duas vezes, nem se o servidor cair)
    const reserva = new Date().toISOString();
    lead.contactedAt = reserva;
    storage.save('leads');
    storage.flush();
    // A prévia do link vai pronta (título e descrição da página): o WhatsApp não busca a página nem a foto do Google. A
    // miniatura só sai com foto autorizada pela empresa na abertura (a mesma da prévia do link da página)
    const linkPreview = await previa.previaDoLinkComMiniatura(lead, text);
    const r = await whatsapp.sendText(lead.phone, text, { antesDeEnviar: () => !motivoParaParar(lead), linkPreview });
    if (r.reason === 'cancelado') {
      // Não saiu: volta para a fila se continua "Nova" (quem respondeu fica de fora, como sempre)
      if (lead.status === 'novo' && lead.contactedAt === reserva) lead.contactedAt = null;
      storage.save('leads');
      nextAt = Date.now() + MIN_GAP_MS;
      const motivo = motivoParaParar(lead) || 'a empresa mudou durante o envio';
      addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'cancelada', error: `Não enviada: ${motivo}.` });
      // Você mandou mensagem pelo celular nesse meio-tempo (a reserva escondia): fica registrada como "pelo celular"
      if (lead.status === 'novo' && contacted().has(lead.phone)) await handleOutgoing(lead.phone);
      return;
    }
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
      previa.registrarEnvio(lead);
      addLog({ leadId: lead.id, name: lead.name, phone: lead.phone, result: 'enviada', comPrevia: Boolean(link && text.includes(link)), aprovada: Boolean(lead.aprovacao) });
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

/** WhatsApp desconectado pelo celular: o robô desliga (ler o QR de novo, até com outro chip, não religa). */
function desconectadoPeloCelular() {
  saveConfig({ enabled: false });
  pausedReason = 'O WhatsApp foi desconectado pelo celular. Conecte de novo e ligue o envio quando quiser.';
}

/** Quando saiu a última mensagem automática (0 = nunca). */
function ultimoEnvio() {
  const l = log();
  for (let i = l.length - 1; i >= 0; i--) if (l[i].result === 'enviada') return new Date(l[i].at).getTime() || 0;
  return 0;
}

function start() {
  whatsapp.setIncomingHandler(handleIncoming);
  whatsapp.setOutgoingHandler(handleOutgoing);
  whatsapp.setLoggedOutHandler(desconectadoPeloCelular);
  // Cada publicação reinicia o servidor: o intervalo desde a última mensagem continua valendo
  const ultimo = ultimoEnvio();
  if (ultimo) nextAt = Math.max(nextAt, ultimo + gapMs(config()));
  clearInterval(timer);
  timer = setInterval(tick, TICK_MS);
  if (timer.unref) timer.unref();
}

module.exports = {
  start, tick, describe, config, saveConfig, queue, available, preview, painelAprovar, preparada, podeEnviar, falhaPendente, log, replies, handleIncoming, handleOutgoing,
  prepararAFrente, podeMontar, podeSairSozinho, contaAFrente, aFrente, travaFotos,
  phoneVariants, LIMITS: { MIN_GAP_MS, HOUR_MS, MAX_PER_HOUR_CEILING, MAX_PER_DAY_CEILING, RECOMMENDED, SCALE, PREPARAR_A_FRENTE, A_FRENTE_MAX }
};
