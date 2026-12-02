/**
 * Prospecção de Sites — encontra no Google Maps empresas SEM SITE (odontologia, pizzaria,
 * lanchonete), reúne todas as informações delas (contato, endereço, horário, avaliações e fotos)
 * e, se você ligar, envia a primeira mensagem pelo WhatsApp sozinho, com limites.
 */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const auth = require('./src/auth');
const storage = require('./src/storage');
const leads = require('./src/leads');
const google = require('./src/google');
const cities = require('./src/cities');
const messages = require('./src/messages');
const whatsapp = require('./src/whatsapp');
const autosend = require('./src/autosend');
const kit = require('./src/kit');
const voz = require('./src/voz');
const gravacoes = require('./src/gravacoes');
const { SEGMENTS, BY_ID, DEFAULT_AREAS } = require('./src/segments');

const app = express();
const IS_PROD = process.env.NODE_ENV === 'production';
if (IS_PROD || process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      mediaSrc: ["'self'", 'blob:', 'data:'], // prévia do áudio da voz
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));
app.use(express.json({ limit: '200kb' }));
app.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });

// ─── Login ────────────────────────────────────────────────────────────────────
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde 15 minutos.' } });

app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/login.css', (req, res) => res.sendFile(path.join(__dirname, 'public', 'app.css')));
app.get('/login.js', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.js')));

app.post('/api/login', loginLimiter, (req, res) => {
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 8) {
    return res.status(503).json({ error: 'Defina ADMIN_PASSWORD (mínimo 8 caracteres) nas variáveis do servidor.' });
  }
  if (!auth.checkPassword(req.body?.password)) return res.status(401).json({ error: 'Senha incorreta.' });
  auth.issue(res);
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => { auth.clear(res); res.json({ ok: true }); });
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Daqui para baixo, só com login
app.use(auth.requireLogin);
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

// ─── Configurações ────────────────────────────────────────────────────────────
function settings() {
  const s = storage.read('settings', {});
  return {
    areas: Array.isArray(s.areas) && s.areas.length ? s.areas : DEFAULT_AREAS,
    senderName: s.senderName || '',
    templates: messages.templatesOf(s),
    audioTemplates: messages.audioTemplatesOf(s),
    audioIntro: messages.audioIntroOf(s),
    voz: autosend.vozConfig(s),
    audioFonte: autosend.fonteAudio(s),
    gravacoes: gravacoes.lista(s)
  };
}

const VARIAVEIS = 'Use {saudacao}, {seunome}, {nome}, {cidade} ou {elogio}.';

/**
 * Confere um grupo de mensagens por nicho e devolve o que salvar (igual ao padrão ou vazia = segue o padrão).
 * Erro: { error }.
 */
function conferirPorNicho(recebidas, atuais, padroes, max, oQue) {
  const out = { ...(atuais || {}) };
  for (const id of Object.keys(padroes)) {
    if (typeof recebidas[id] !== 'string') continue;
    const t = recebidas[id].replace(/\r\n/g, '\n').trim();
    const label = BY_ID[id].label;
    if (t.length > max) return { error: `${oQue} de ${label} passou de ${max} letras.` };
    const bad = messages.unknownVariables(t);
    if (bad.length) return { error: `Variável desconhecida em ${oQue.toLowerCase()} de ${label}: {${bad[0]}}. ${VARIAVEIS}` };
    if (!t || t === padroes[id]) delete out[id]; else out[id] = t;
  }
  return { valor: out };
}

app.get('/api/config', (req, res) => {
  res.json({
    segments: SEGMENTS,
    statuses: leads.STATUSES,
    settings: settings(),
    states: cities.states(),
    googleConfigured: google.isConfigured(),
    defaultTemplates: messages.DEFAULT_TEMPLATES,
    defaultAudioTemplates: messages.DEFAULT_AUDIO_TEMPLATES,
    defaultAudioIntro: messages.DEFAULT_AUDIO_INTRO,
    vozConfigured: voz.isConfigured()
  });
});

app.put('/api/settings', (req, res) => {
  const b = req.body || {};
  const cur = storage.read('settings', {});
  // Confere as mensagens antes de mudar qualquer coisa
  let templates = null, audioTemplates = null, audioIntro;
  if (b.templates && typeof b.templates === 'object') {
    const r = conferirPorNicho(b.templates, cur.templates, messages.DEFAULT_TEMPLATES, messages.MAX_TEMPLATE, 'A mensagem');
    if (r.error) return res.status(400).json({ error: r.error });
    templates = r.valor;
  }
  if (b.audioTemplates && typeof b.audioTemplates === 'object') {
    const r = conferirPorNicho(b.audioTemplates, cur.audioTemplates, messages.DEFAULT_AUDIO_TEMPLATES, messages.MAX_AUDIO_TEMPLATE, 'O texto do áudio');
    if (r.error) return res.status(400).json({ error: r.error });
    audioTemplates = r.valor;
  }
  if (typeof b.audioIntro === 'string') {
    const t = b.audioIntro.replace(/\r\n/g, '\n').trim();
    if (t.length > messages.MAX_TEMPLATE) return res.status(400).json({ error: `O texto antes do áudio passou de ${messages.MAX_TEMPLATE} letras.` });
    const bad = messages.unknownVariables(t);
    if (bad.length) return res.status(400).json({ error: `Variável desconhecida no texto antes do áudio: {${bad[0]}}. ${VARIAVEIS}` });
    audioIntro = !t || t === messages.DEFAULT_AUDIO_INTRO ? '' : t;
  }
  let vozNova = null;
  if (b.voz && typeof b.voz === 'object') {
    const voice = String(b.voz.voice || '').trim();
    if (voice && !/^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9-]{1,60}$/.test(voice)) return res.status(400).json({ error: 'Voz inválida.' });
    const rate = Number(b.voz.rate);
    vozNova = { voice: voice || voz.DEFAULT_VOICE, rate: rate >= 0.75 && rate <= 1.25 ? Math.round(rate * 100) / 100 : 1 };
  }
  if (b.areas !== undefined) {
    cur.areas = (Array.isArray(b.areas) ? b.areas : String(b.areas || '').split('\n')).map(x => String(x).trim()).filter(Boolean).slice(0, 300);
  }
  if (b.senderName !== undefined) cur.senderName = String(b.senderName || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 60);
  if (templates) cur.templates = templates;
  if (audioTemplates) cur.audioTemplates = audioTemplates;
  if (audioIntro !== undefined) cur.audioIntro = audioIntro;
  if (vozNova) cur.voz = vozNova;
  if (b.audioFonte === 'gravacao' || b.audioFonte === 'voz') cur.audioFonte = b.audioFonte;
  storage.save('settings');
  res.json(settings());
});

app.get('/api/cities', (req, res) => {
  const uf = cities.ufFromText(req.query.uf || '');
  if (!uf) return res.status(400).json({ error: 'Estado não encontrado.' });
  const list = cities.citiesOf(uf, Number(req.query.min) || 0);
  res.json({ uf, name: cities.STATE_NAMES[uf], total: list.length, cities: list });
});

// ─── Empresas ─────────────────────────────────────────────────────────────────
app.get('/api/leads', (req, res) => res.json({ ...leads.query(req.query), stats: leads.stats() }));

app.get('/api/leads.csv', (req, res) => {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="empresas-sem-site-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(leads.toCsv(req.query));
});

app.get('/api/leads/:id', (req, res) => {
  const lead = leads.full(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json(lead);
});

app.patch('/api/leads/:id', (req, res) => {
  try {
    const lead = leads.update(req.params.id, { status: req.body?.status, notes: req.body?.notes, instagram: req.body?.instagram, autoSkip: req.body?.autoSkip });
    if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
    res.json(leads.full(lead.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Fotos e dados para montar a prévia do site: .zip com as fotos em 1600 px + ficha em texto
app.get('/api/leads/:id/kit.zip', async (req, res) => {
  const lead = leads.full(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  try {
    const k = await kit.build(lead);
    res.set('Content-Type', 'application/zip');
    res.set('Content-Disposition', `attachment; filename="${k.nome}"`);
    res.send(k.zip);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Só a ficha em texto (botão "Copiar dados")
app.get('/api/leads/:id/dados.txt', (req, res) => {
  const lead = leads.full(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  const fotos = (lead.photos || []).map((p, i) => ({ arquivo: `foto-${String(i + 1).padStart(2, '0')}`, autores: (p.authors || []).map(a => a.name).filter(Boolean).join(', ') }));
  res.type('text/plain; charset=utf-8').send(kit.fichaTexto(lead, fotos));
});

// Você abriu o WhatsApp da empresa pelo sistema: ela sai do envio automático
app.post('/api/leads/:id/whatsapp-aberto', (req, res) => {
  const lead = leads.markWhatsappOpened(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json({ ok: true });
});

app.delete('/api/leads/:id', (req, res) => {
  if (!leads.remove(req.params.id)) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json({ ok: true });
});

app.post('/api/leads/:id/refresh', async (req, res) => {
  try {
    await google.refresh(req.params.id);
    res.json(leads.full(req.params.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ─── Fotos (baixadas do Google pelo servidor, a chave não vai para o navegador) ───
app.get('/api/photo', async (req, res) => {
  try {
    const { file, type } = await google.photo(String(req.query.name || ''), req.query.w);
    res.set('Cache-Control', 'private, max-age=604800');
    res.type(type);
    res.sendFile(file);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ─── Busca no Google Maps ─────────────────────────────────────────────────────
app.post('/api/google/plan', (req, res) => {
  const { segs, areaList, pending, skippedRecent } = google.plan(req.body || {});
  res.json({ segments: segs.length, areas: areaList.length, queries: pending.length, skippedRecent });
});

app.post('/api/google/search', async (req, res) => {
  try {
    res.json(await google.run(req.body || {}));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ─── WhatsApp (QR Code) e envio automático ────────────────────────────────────
app.get('/api/whatsapp/status', (req, res) => res.json(whatsapp.status()));
app.post('/api/whatsapp/connect', async (req, res) => res.json(await whatsapp.start(Boolean(req.body?.forceNew), true)));
app.post('/api/whatsapp/logout', async (req, res) => {
  autosend.saveConfig({ enabled: false }); // sem WhatsApp, não faz sentido continuar ligado
  res.json(await whatsapp.logout());
});

function autosendPayload() {
  return {
    config: autosend.config(),
    status: autosend.describe(),
    limits: { minGapSeconds: 60, maxPerHour: autosend.LIMITS.MAX_PER_HOUR_CEILING, maxPerDay: autosend.LIMITS.MAX_PER_DAY_CEILING, recommended: autosend.LIMITS.RECOMMENDED },
    available: autosend.available(),
    next: autosend.preview(8),
    log: autosend.log().slice(-60).reverse(),
    replies: autosend.replies().slice(0, 40),
    waiting: leads.stats().byStatus.respondeu || 0, // responderam e esperam você
    whatsapp: whatsapp.status()
  };
}

app.get('/api/autosend', (req, res) => res.json(autosendPayload()));
app.put('/api/autosend', async (req, res) => {
  const b = req.body || {};
  // Ligar agora, ou trocar o modo com o envio já ligado: confere tudo antes
  const vaiLigar = b.enabled === true || (b.mode !== undefined && b.enabled !== false && autosend.config().enabled);
  if (vaiLigar) {
    if (whatsapp.status().status !== 'connected') {
      return res.status(400).json({ error: 'Conecte o WhatsApp pelo QR Code antes de ligar o envio automático.' });
    }
    if (messages.missingSenderName(storage.read('settings', {}))) {
      return res.status(400).json({ error: 'Preencha seu nome em Mensagens antes de ligar o envio automático.' });
    }
    // Com áudio: confere antes de ligar (melhor descobrir agora do que no meio dos envios)
    const mode = autosend.MODES.includes(b.mode) ? b.mode : autosend.config().mode;
    if (autosend.usaAudio(mode) && autosend.fonteAudio() === 'gravacao') {
      const faltam = autosend.faltaGravacao({ ...autosend.config(), ...(Array.isArray(b.segments) ? { segments: b.segments.filter(id => BY_ID[id]) } : {}) });
      if (faltam.length) return res.status(400).json({ error: `Grave o seu áudio antes de ligar (em "Áudio"). Falta para: ${faltam.map(id => BY_ID[id].label).join(', ')}.` });
    } else if (autosend.usaAudio(mode)) {
      try { await voz.synthesize('Teste de voz.', autosend.vozConfig(), { fresh: true }); }
      catch (e) { return res.status(400).json({ error: `A voz não está funcionando: ${e.message}` }); }
    }
  }
  autosend.saveConfig(b);
  res.json(autosendPayload());
});

// Vozes do Google em português do Brasil (para escolher na tela)
app.get('/api/voz/vozes', async (req, res) => {
  try { res.json({ vozes: await voz.voices(), padrao: voz.DEFAULT_VOICE }); }
  catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

/** Empresa de exemplo para as prévias: a próxima da fila desse nicho, ou uma fictícia. */
function empresaExemplo(segment) {
  return autosend.queue({ ...autosend.config(), segments: [segment], states: [], cities: [] })[0] ||
    { name: segment === 'odontologia' ? 'Clínica Sorriso' : segment === 'pizzaria' ? 'Pizzaria Bella Massa' : 'Lanchonete do Bairro', segment, city: 'Joinville', rating: 4.8, ratingCount: 120 };
}

// Ouvir como fica o áudio (com o texto que você está escrevendo, ainda sem salvar)
app.post('/api/autosend/audio-exemplo', async (req, res) => {
  const segment = String(req.body?.segment || '');
  if (!messages.DEFAULT_AUDIO_TEMPLATES[segment]) return res.status(400).json({ error: 'Nicho inválido.' });
  const s = storage.read('settings', {});
  const draft = {
    senderName: req.body?.senderName !== undefined ? String(req.body.senderName) : s.senderName,
    audioTemplates: { ...(s.audioTemplates || {}), ...(typeof req.body?.script === 'string' ? { [segment]: req.body.script } : {}) }
  };
  const bad = messages.unknownVariables(draft.audioTemplates[segment]);
  if (bad.length) return res.status(400).json({ error: `Variável desconhecida: {${bad[0]}}. ${VARIAVEIS}` });
  const lead = empresaExemplo(segment);
  const texto = messages.buildAudio(lead, draft, new Date(), () => 0);
  const cfg = { ...autosend.vozConfig(s), ...(req.body?.voice ? { voice: String(req.body.voice) } : {}), ...(req.body?.rate ? { rate: Number(req.body.rate) } : {}) };
  try {
    const audio = await voz.synthesize(texto, cfg);
    res.json({ texto, audioBase64: audio.toString('base64'), lead: { name: lead.name, example: !lead.id }, missingName: messages.missingSenderName(draft) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message, texto });
  }
});

// Enviar um teste (no modo escolhido) para o seu próprio WhatsApp, para ver como chega
const testeLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Limite de 10 testes por hora. Tente mais tarde.' } });
app.post('/api/autosend/teste', testeLimiter, async (req, res) => {
  const phone = leads.normalizePhone(req.body?.phone);
  if (!phone) return res.status(400).json({ error: 'Número inválido. Use DDD + número, ex.: (13) 99999-8888.' });
  if (whatsapp.status().status !== 'connected') return res.status(400).json({ error: 'Conecte o WhatsApp pelo QR Code primeiro.' });
  const s = storage.read('settings', {});
  if (messages.missingSenderName(s)) return res.status(400).json({ error: 'Preencha seu nome em Mensagens primeiro.' });
  const mode = autosend.MODES.includes(req.body?.mode) ? req.body.mode : autosend.config().mode;
  const segment = messages.DEFAULT_TEMPLATES[req.body?.segment] ? req.body.segment : 'odontologia';
  const lead = empresaExemplo(segment);
  let { text, audioText } = autosend.compose(lead, s, new Date(), mode);
  let audio = null;
  if (audioText && autosend.fonteAudio(s) === 'gravacao') {
    const g = gravacoes.escolher(segment);
    if (!g) return res.status(400).json({ error: 'Grave o seu áudio primeiro (em "Áudio").' });
    audio = g.buffer;
    audioText = g.descricao;
  } else if (audioText) {
    try { audio = await voz.synthesize(audioText, autosend.vozConfig(s)); }
    catch (e) { return res.status(e.status || 500).json({ error: `A voz não está funcionando: ${e.message}` }); }
  }
  const r = await whatsapp.send(phone, { text, audio });
  if (!r.ok) return res.status(400).json({ error: r.reason === 'no_whatsapp' ? 'Esse número não tem WhatsApp.' : `Não foi possível enviar (${r.error || r.reason}).` });
  res.json({ ok: true, empresa: lead.name, texto: text, audioTexto: audioText, foiAudio: Boolean(audio) && r.sentAudio !== false });
});

// Exemplo de mensagem com o texto que você está escrevendo (ainda sem salvar)
app.post('/api/autosend/exemplo', (req, res) => {
  const segment = String(req.body?.segment || '');
  if (!messages.DEFAULT_TEMPLATES[segment]) return res.status(400).json({ error: 'Nicho inválido.' });
  const s = storage.read('settings', {});
  const draft = {
    senderName: req.body?.senderName !== undefined ? String(req.body.senderName) : s.senderName,
    templates: { ...(s.templates || {}), ...(typeof req.body?.template === 'string' ? { [segment]: req.body.template } : {}) }
  };
  const bad = messages.unknownVariables(draft.templates[segment]);
  // Empresa de exemplo: a próxima da fila desse nicho, ou uma fictícia
  const lead = autosend.queue({ ...autosend.config(), segments: [segment], states: [], cities: [] })[0] ||
    { name: segment === 'odontologia' ? 'Clínica Sorriso' : segment === 'pizzaria' ? 'Pizzaria Bella Massa' : 'Lanchonete do Bairro', segment, city: 'Joinville', rating: 4.8, ratingCount: 120 };
  const versions = messages.variants(messages.templatesOf(draft)[segment]).length;
  res.json({
    lead: { name: lead.name, city: lead.city, rating: lead.rating, ratingCount: lead.ratingCount, example: !lead.id },
    versions,
    messages: Array.from({ length: versions }, (_, i) => messages.build(lead, draft, new Date(), () => i / versions)),
    unknown: bad,
    missingName: messages.missingSenderName(draft)
  });
});

// ─── Gravações com a sua voz ─────────────────────────────────────────────────
// Corpo: o áudio cru (do microfone ou de um arquivo). O servidor converte para o formato do WhatsApp.
app.post('/api/gravacoes/:espaco', express.raw({ type: ['audio/*', 'video/*', 'application/octet-stream'], limit: gravacoes.MAX_BYTES }), async (req, res) => {
  try {
    res.json({ gravacoes: await gravacoes.salvar(String(req.params.espaco), Buffer.isBuffer(req.body) ? req.body : null) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não consegui salvar a gravação.' });
  }
});

app.get('/api/gravacoes/:espaco/:id.ogg', (req, res) => {
  const f = gravacoes.arquivo(String(req.params.espaco), String(req.params.id));
  if (!f) return res.status(404).json({ error: 'Gravação não encontrada.' });
  res.set('Cache-Control', 'private, max-age=3600');
  res.type('audio/ogg');
  res.sendFile(f);
});

app.delete('/api/gravacoes/:espaco/:id', (req, res) => {
  try { res.json({ gravacoes: gravacoes.apagar(String(req.params.espaco), String(req.params.id)) }); }
  catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

// Rotas só para os testes automáticos (WhatsApp simulado)
if (whatsapp.FAKE) {
  app.post('/api/test/wa/pair', (req, res) => { whatsapp.fake.pair(); res.json(whatsapp.status()); });
  app.post('/api/test/wa/incoming', async (req, res) => res.json({ lead: await whatsapp.fake.incoming(req.body.phone, req.body.text) }));
  app.post('/api/test/wa/outgoing', async (req, res) => res.json({ lead: await whatsapp.fake.outgoing(req.body.phone) }));
  app.get('/api/test/wa/sent', (req, res) => res.json(whatsapp.fake.sent));
  app.post('/api/test/wa/no-whatsapp', (req, res) => { whatsapp.fake.noWhatsApp.add(req.body.phone); res.json({ ok: true }); });
  app.post('/api/test/wa/fail', (req, res) => { whatsapp.fake.failNext = Number(req.body.n) || 0; res.json({ ok: true }); });
  app.post('/api/test/wa/fail-audio', (req, res) => { whatsapp.fake.failAudioNext = Number(req.body.n) || 0; res.json({ ok: true }); });
}

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Arquivo grande demais (máximo 15 MB). Grave pelo sistema ou envie um áudio em mp3/m4a.' });
  }
  console.error('[erro]', err);
  res.status(500).json({ error: 'Erro interno.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🔎 Prospecção de Sites rodando na porta ${PORT}`);
  if (!process.env.ADMIN_PASSWORD) console.warn('⚠️  Defina ADMIN_PASSWORD para conseguir entrar.');
  if (!google.isConfigured()) console.warn('⚠️  Defina GOOGLE_PLACES_API_KEY para buscar empresas no Google.');
  whatsapp.autoStart();  // reconecta se já leu o QR antes
  autosend.start();      // motor de envio (só envia se estiver ligado na tela)
});
