/**
 * Fotos do Google ao vivo (Places API "New"), dentro das regras do Google Maps Platform:
 * - só o Place ID de cada empresa fica guardado. A lista de fotos (nomes, tamanhos e autores) é pedida ao Google na
 *   hora (Place Details só com o campo photos, consulta sem custo) e fica só na memória do servidor por até 1 minuto:
 *   o tempo da visita (a página e as fotos dela). Nada vai para o disco;
 * - cada foto mostrada é pedida na hora (Place Photos com skipHttpRedirect): o navegador de quem abre o site vai direto
 *   ao endereço da foto no Google (photoUri), que não leva a chave. A chave nunca sai do servidor;
 * - nenhuma foto do Google vai para a IA, para o .zip, para o kit ou para a miniatura do WhatsApp;
 * - limite de fotos por dia (Configurações → "Fotos do Google por dia"), contado em DATA_DIR/google-uso.json (só os
 *   números de chamadas, por dia). A conferência do sistema e os robôs não pedem fotos.
 *
 * PLACES_BASE_URL troca o endereço do Google nos testes (o mesmo de src/google.js).
 */
const storage = require('./storage');

const BASE_URL = () => (process.env.PLACES_BASE_URL || 'https://places.googleapis.com/v1').trim().replace(/\/+$/, '');
const apiKey = () => String(process.env.GOOGLE_PLACES_API_KEY || '').trim();
const configurado = () => apiKey().length > 10;

const TEMPO_LISTA_MS = 2500;      // a lista de fotos: depois disso a página sai sem as fotos do Google
const TEMPO_FOTO_MS = 4000;       // o endereço de uma foto
const MEMORIA_MS = 60000;         // a lista fica na memória só durante a visita
const MEMORIA_FALHA_MS = 10000;   // depois de uma falha, tenta de novo em 10 s (sem uma consulta por foto)
const MEMORIA_MAX = 300;
const MAX_FOTOS = 10;             // o Google devolve no máximo 10 fotos por empresa
const LARGURAS = [400, 480, 800, 1200, 1600];
const FOTOS_POR_DIA_PADRAO = 300;
const FOTOS_POR_DIA_MAX = 5000;
const DIAS_GUARDADOS = 40;
const PLACE_ID = /^[A-Za-z0-9_-]{2,300}$/;
const NOME_FOTO = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
// Onde o Google entrega as fotos (photoUri): só esse endereço entra na política de segurança dos sites e do painel, e
// o servidor só redireciona para ele
const HOSTS_FOTOS = ['https://*.googleusercontent.com'];
const HOST_FOTO = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i;
const PRECONECTAR = 'https://lh3.googleusercontent.com';
// Quanto tempo o navegador de quem abre o site guarda o endereço de uma foto (até a metade da validade medida do
// endereço; a foto em si fica no Google). Nada fica guardado no servidor.
const CACHE_ENDERECO_S = 300;

/** Orientação pela proporção: h (deitada), v (em pé) ou q (quase quadrada). */
function orientacao(w, h) {
  const r = Number(w) / Number(h);
  if (!(r > 0) || !Number.isFinite(r)) return 'q';
  return r >= 1.15 ? 'h' : r <= 1 / 1.15 ? 'v' : 'q';
}

// ─── Uso por dia (só os números) ──────────────────────────────────────────────
const diaDe = (ms = Date.now()) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10); // dia de Brasília
function usoDados() {
  const u = storage.read('google-uso', {});
  if (!u.dias || typeof u.dias !== 'object') u.dias = {};
  return u;
}
function registrar(tipo, n = 1) {
  const u = usoDados();
  const dia = diaDe();
  const d = u.dias[dia] || (u.dias[dia] = { fotos: 0, listas: 0, situacao: 0, falhas: 0 });
  d[tipo] = (d[tipo] || 0) + n;
  const dias = Object.keys(u.dias).sort();
  for (const velho of dias.slice(0, Math.max(0, dias.length - DIAS_GUARDADOS))) delete u.dias[velho];
  storage.save('google-uso');
}
/** O uso de hoje (ou de outro dia): { fotos, listas, situacao, falhas }. */
function usoDoDia(ms = Date.now()) {
  const d = usoDados().dias[diaDe(ms)] || {};
  return { fotos: d.fotos || 0, listas: d.listas || 0, situacao: d.situacao || 0, falhas: d.falhas || 0 };
}
/** O uso do mês corrente (para conferir na cobrança do Google): { fotos, listas, situacao, falhas, dias }. */
function usoDoMes(ms = Date.now()) {
  const mes = diaDe(ms).slice(0, 7);
  const soma = { fotos: 0, listas: 0, situacao: 0, falhas: 0, dias: 0 };
  for (const [dia, d] of Object.entries(usoDados().dias)) {
    if (!dia.startsWith(mes)) continue;
    soma.dias++;
    for (const k of ['fotos', 'listas', 'situacao', 'falhas']) soma[k] += d[k] || 0;
  }
  return soma;
}
/** Fotos do Google por dia (Configurações). 0 desliga as fotos do Google nos sites. */
function fotosPorDia() {
  const v = Number(storage.read('settings', {}).googleFotosPorDia);
  return Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), FOTOS_POR_DIA_MAX) : FOTOS_POR_DIA_PADRAO;
}
const dentroDoLimite = () => usoDoDia().fotos < fotosPorDia();
/**
 * As fotos do Google de hoje estão no fim? Restam menos que o menor entre 40 fotos e 15% do limite do dia (só com o
 * limite maior que 0). Nessa hora o envio automático segura os sites com fotos do Google: quem abrisse o site depois do
 * limite o veria sem as fotos (src/autosend.js).
 */
function noFim(ms = Date.now()) {
  const lim = fotosPorDia();
  if (lim <= 0) return false;
  return lim - usoDoDia(ms).fotos < Math.min(40, lim * 0.15);
}

// ─── Chamadas ao Google ───────────────────────────────────────────────────────
async function chamar(url, { mascara, tempo }) {
  const headers = { 'X-Goog-Api-Key': apiKey() };
  if (mascara) headers['X-Goog-FieldMask'] = mascara;
  let res;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(tempo), redirect: 'manual' });
  } catch (e) {
    throw Object.assign(new Error(e && e.name === 'TimeoutError' ? 'o Google demorou demais' : 'o Google não respondeu'), { status: 0 });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((json && json.error && json.error.message) || `HTTP ${res.status}`), { status: res.status });
  return json;
}

const texto = (s, max = 200) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
const httpsOu = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '');

/** A foto como o Google mandou → o formato usado aqui (só o que a página precisa mostrar e creditar). */
function daFoto(p) {
  const w = Number(p.widthPx) || 0;
  const h = Number(p.heightPx) || 0;
  return {
    name: String(p.name || ''),
    w, h, o: orientacao(w, h),
    autores: (Array.isArray(p.authorAttributions) ? p.authorAttributions : []).map(a => ({ nome: texto(a.displayName, 80), uri: httpsOu(a.uri) })).filter(a => a.nome),
    denunciar: httpsOu(p.flagContentUri),
    maps: httpsOu(p.googleMapsUri)
  };
}

async function buscarLista(placeId) {
  const json = await chamar(`${BASE_URL()}/places/${encodeURIComponent(placeId)}`, { mascara: 'id,photos', tempo: TEMPO_LISTA_MS });
  registrar('listas');
  const fotos = (Array.isArray(json.photos) ? json.photos : []).slice(0, MAX_FOTOS).map(daFoto).filter(f => NOME_FOTO.test(f.name) && f.w > 0 && f.h > 0);
  return { placeId, fotos, em: Date.now() };
}

const memoria = new Map(); // placeId → { em, promessa } (só na memória, por até 1 minuto)
function guardarNaMemoria(placeId, item) {
  memoria.set(placeId, item);
  if (memoria.size > MEMORIA_MAX) {
    const limite = Date.now() - MEMORIA_MS;
    for (const [k, v] of memoria) if (v.em < limite || memoria.size > MEMORIA_MAX) memoria.delete(k);
  }
}

/**
 * A lista de fotos da empresa, ao vivo: { placeId, fotos: [{ name, w, h, o, autores: [{ nome, uri }], denunciar, maps }] }
 * ou null (sem chave, Google fora do ar ou demorando: a página sai sem as fotos do Google). Pedidos ao mesmo tempo
 * dividem a mesma consulta. novo: ignora a lista da memória (o nome de uma foto venceu).
 */
function vivo(placeId, { novo = false } = {}) {
  const id = String(placeId || '');
  if (!configurado() || !PLACE_ID.test(id)) return Promise.resolve(null);
  const m = memoria.get(id);
  if (m && !novo && Date.now() - m.em < MEMORIA_MS) return m.promessa;
  const item = { em: Date.now(), promessa: null };
  item.promessa = buscarLista(id).catch((e) => {
    registrar('falhas');
    item.em = Date.now() - MEMORIA_MS + MEMORIA_FALHA_MS;
    if (e && e.status && e.status !== 404) console.error(`[fotos do Google] lista: ${texto(e.message, 160)}`);
    return null;
  });
  guardarNaMemoria(id, item);
  return item.promessa;
}

/** Largura pedida ao Google: a da página, arredondada para cima entre as de sempre. */
function larguraDe(w) {
  const n = Number(w) || 1200;
  return LARGURAS.find(x => x >= n) || 1600;
}

/**
 * O endereço de uma foto no Google (photoUri, sem a chave), na largura da página. Conta no limite do dia.
 * Se o nome da foto venceu, a lista é pedida de novo uma vez e a foto da mesma posição é usada.
 * Devolve { uri } ou { erro, status }.
 */
async function midia(placeId, j, largura) {
  const pegar = async (lista) => {
    const f = lista && lista.fotos[j];
    if (!f) return { erro: 'foto indisponível', status: 404 };
    const json = await chamar(`${BASE_URL()}/${f.name}/media?maxWidthPx=${larguraDe(largura)}&skipHttpRedirect=true`, { tempo: TEMPO_FOTO_MS });
    const uri = httpsOu(json.photoUri);
    if (!uri) return { erro: 'o Google não mandou o endereço da foto', status: 502 };
    if (!HOST_FOTO.test(uri)) {
      console.error(`[fotos do Google] endereço de foto fora do esperado: ${texto(uri.split('/').slice(0, 3).join('/'), 80)}`);
      return { erro: 'endereço de foto fora do esperado', status: 502 };
    }
    return { uri };
  };
  try {
    const r = await pegar(await vivo(placeId));
    if (r.uri) registrar('fotos');
    return r;
  } catch (e) {
    // Nome vencido ou foto que saiu do Google: a lista nova, uma vez
    if ([400, 404].includes(e.status)) {
      try {
        const r = await pegar(await vivo(placeId, { novo: true }));
        if (r.uri) registrar('fotos');
        return r;
      } catch (e2) {
        registrar('falhas');
        return { erro: texto(e2.message, 160), status: 404 };
      }
    }
    registrar('falhas');
    return { erro: texto(e.message, 160), status: e.status === 429 ? 429 : 502 };
  }
}

/**
 * A situação da empresa no Google (uma vez por montagem do site): { status, movida } — status: OPERATIONAL,
 * CLOSED_TEMPORARILY ou CLOSED_PERMANENTLY; movida: o Place ID novo, quando a empresa mudou de lugar. null sem resposta.
 */
async function situacao(placeId) {
  const id = String(placeId || '');
  if (!configurado() || !PLACE_ID.test(id)) return null;
  try {
    const json = await chamar(`${BASE_URL()}/places/${encodeURIComponent(id)}`, { mascara: 'id,businessStatus,movedPlaceId', tempo: 8000 });
    registrar('situacao');
    const movida = PLACE_ID.test(String(json.movedPlaceId || '')) ? String(json.movedPlaceId) : '';
    return { status: String(json.businessStatus || ''), movida };
  } catch (e) {
    registrar('falhas');
    return null;
  }
}

/**
 * Robôs (buscadores, leitores de link das redes e do WhatsApp, programas sem navegador): não recebem fotos do Google
 * (o Google não permite copiar as fotos, e cada foto mostrada custa).
 */
const ROBOS = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|discord|slack|skype|embedly|preview|vkshare|pinterest|tumblr|bitly|quora|redditbot|headlesschrome|phantomjs|python|curl|wget|go-http|java\/|okhttp|axios|node-fetch|undici|libwww|httpclient|scrapy|guzzle|postman|insomnia/i;
function ehRobo(req) {
  const ua = String((req && req.get && req.get('user-agent')) || '');
  return !ua || ROBOS.test(ua);
}

/** Esquece a memória (testes). */
function _limpar() { memoria.clear(); }

module.exports = {
  vivo, midia, situacao, ehRobo, orientacao, configurado, larguraDe,
  usoDoDia, usoDoMes, fotosPorDia, dentroDoLimite, noFim, registrar,
  FOTOS_POR_DIA_PADRAO, FOTOS_POR_DIA_MAX, MEMORIA_MS, MAX_FOTOS, NOME_FOTO, HOSTS_FOTOS, HOST_FOTO, PRECONECTAR, CACHE_ENDERECO_S, _limpar
};
