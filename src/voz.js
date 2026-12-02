/**
 * Voz gerada pelo computador (Google Cloud Text-to-Speech), para mandar a primeira mensagem
 * também em áudio, com o nome de cada empresa.
 *
 * Chave: GOOGLE_TTS_API_KEY ou, sem ela, a mesma GOOGLE_PLACES_API_KEY da busca. No Google Cloud,
 * ative a "Cloud Text-to-Speech API" no projeto e libere essa API na chave.
 *
 * - O áudio já vem em OGG/Opus, o formato dos áudios do WhatsApp (sem conversão).
 * - Cada áudio fica guardado por 30 dias: o mesmo texto com a mesma voz não é pago duas vezes.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const storage = require('./storage');

const BASE_URL = () => (process.env.TTS_BASE_URL || 'https://texttospeech.googleapis.com').trim().replace(/\/+$/, '');
const CACHE_DIR = path.join(storage.DATA_DIR, 'voz-cache');
const CACHE_DAYS = 30;
const VOICES_TTL_MS = 24 * 3600000;
const DEFAULT_VOICE = 'pt-BR-Chirp3-HD-Charon';
const MAX_CHARS = 1500;

function apiKey() { return String(process.env.GOOGLE_TTS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || '').trim(); }
function isConfigured() { return apiKey().length > 10; }

/** Erro do Google em português, com o que fazer. */
function explain(status, json) {
  const e = json?.error || {};
  const msg = String(e.message || '');
  const reasons = (e.details || []).map(d => d.reason).filter(Boolean).join(' ');
  const all = `${e.status || ''} ${reasons} ${msg}`;
  if (/SERVICE_DISABLED|has not been used|is disabled/i.test(all)) {
    return 'A API de voz (Cloud Text-to-Speech) não está ativada no seu projeto do Google. Ative em console.cloud.google.com → APIs e serviços → Biblioteca → Cloud Text-to-Speech API.';
  }
  if (/API_KEY_SERVICE_BLOCKED|blocked/i.test(all)) {
    return 'A sua chave do Google não tem permissão para a API de voz. Em APIs e serviços → Credenciais, edite a chave e adicione a "Cloud Text-to-Speech API" nas APIs permitidas.';
  }
  if (/API key not valid|API_KEY_INVALID/i.test(all)) return 'A chave do Google é inválida. Confira a variável GOOGLE_TTS_API_KEY (ou GOOGLE_PLACES_API_KEY).';
  // Resposta do Google real quando a chave não está liberada para a voz (mesmo com a chave valendo para a busca)
  if (/ACCESS_DENIED|Permission denied on the service/i.test(all)) {
    return 'O Google recusou a chave para a voz. 1) Em APIs e serviços → Biblioteca, ative a "Cloud Text-to-Speech API" no mesmo projeto da busca. 2) Em APIs e serviços → Credenciais, edite a chave e, em Restrições de API, marque também a "Cloud Text-to-Speech API". Se continuar recusando, crie uma chave nova só para a voz e coloque em GOOGLE_TTS_API_KEY.';
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(all)) return 'A cota da API de voz do Google acabou por agora. Tente de novo mais tarde.';
  if (/voice|name/i.test(msg) && status === 400) return `O Google não aceitou esta voz (${msg}). Escolha outra voz.`;
  return `A voz do Google respondeu com erro: ${msg || `HTTP ${status}`}`;
}

async function call(url, opts = {}) {
  if (!isConfigured()) throw Object.assign(new Error('Falta a chave do Google para a voz (GOOGLE_TTS_API_KEY ou GOOGLE_PLACES_API_KEY).'), { status: 503 });
  let res;
  try {
    res = await fetch(url, { ...opts, headers: { 'X-Goog-Api-Key': apiKey(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch (e) {
    throw Object.assign(new Error(`Não consegui falar com a voz do Google (${e.message}).`), { status: 502 });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(explain(res.status, json)), { status: res.status >= 500 ? 502 : 400 });
  return json;
}

function cacheFile(text, voice, rate) {
  return path.join(CACHE_DIR, `${crypto.createHash('sha1').update(`${voice}|${rate}|${text}`).digest('hex')}.ogg`);
}

/**
 * Texto → áudio OGG/Opus (Buffer). rate: velocidade da fala (1 = normal).
 * fresh: pergunta ao Google mesmo se já estiver guardado (para conferir se a voz está funcionando).
 */
async function synthesize(text, { voice = DEFAULT_VOICE, rate = 1 } = {}, { fresh = false } = {}) {
  const t = String(text || '').trim();
  if (!t) throw Object.assign(new Error('O texto do áudio está vazio.'), { status: 400 });
  if (t.length > MAX_CHARS) throw Object.assign(new Error(`O texto do áudio passou de ${MAX_CHARS} letras.`), { status: 400 });
  const v = String(voice || DEFAULT_VOICE);
  const r = Math.min(Math.max(Number(rate) || 1, 0.75), 1.25);
  const file = cacheFile(t, v, r);
  if (!fresh) {
    try {
      if (Date.now() - fs.statSync(file).mtimeMs < CACHE_DAYS * 86400000) return fs.readFileSync(file);
    } catch (e) { /* não está em cache */ }
  }
  const languageCode = (v.match(/^[a-z]{2}-[A-Z]{2}/) || ['pt-BR'])[0];
  const body = {
    input: { text: t },
    voice: { languageCode, name: v },
    audioConfig: { audioEncoding: 'OGG_OPUS', ...(r !== 1 ? { speakingRate: r } : {}) }
  };
  const json = await call(`${BASE_URL()}/v1/text:synthesize`, { method: 'POST', body: JSON.stringify(body) });
  if (!json.audioContent) throw Object.assign(new Error('A voz do Google não devolveu o áudio.'), { status: 502 });
  const buf = Buffer.from(json.audioContent, 'base64');
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, file);
  return buf;
}

let voicesCache = null;
/** Vozes em português do Brasil, das mais naturais (Chirp 3 HD) para as mais simples. */
async function voices() {
  if (voicesCache && Date.now() - voicesCache.at < VOICES_TTL_MS) return voicesCache.list;
  const json = await call(`${BASE_URL()}/v1/voices?languageCode=pt-BR`);
  const rank = (n) => (/Chirp3-HD/.test(n) ? 0 : /Chirp-HD|Studio/.test(n) ? 1 : /Neural2/.test(n) ? 2 : /Wavenet/.test(n) ? 3 : 4);
  const familia = (n) => (/Chirp3-HD/.test(n) ? 'Chirp 3 HD' : /Chirp-HD/.test(n) ? 'Chirp HD' : /Studio/.test(n) ? 'Studio' : /Neural2/.test(n) ? 'Neural2' : /Wavenet/.test(n) ? 'WaveNet' : 'Padrão');
  const list = (json.voices || [])
    .filter(v => (v.languageCodes || []).includes('pt-BR') && v.name)
    .map(v => ({
      name: v.name,
      label: `${v.name.replace(/^pt-BR-(Chirp3-HD-|Chirp-HD-|Neural2-|Wavenet-|Standard-|Studio-)/, '')} · ${v.ssmlGender === 'FEMALE' ? 'feminina' : v.ssmlGender === 'MALE' ? 'masculina' : 'neutra'} · ${familia(v.name)}`,
      gender: v.ssmlGender || '', rank: rank(v.name)
    }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  voicesCache = { at: Date.now(), list };
  return list;
}

module.exports = { synthesize, voices, isConfigured, DEFAULT_VOICE, MAX_CHARS };
