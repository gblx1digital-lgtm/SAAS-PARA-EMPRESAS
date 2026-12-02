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
    templates: messages.templatesOf(s)
  };
}

app.get('/api/config', (req, res) => {
  res.json({
    segments: SEGMENTS,
    statuses: leads.STATUSES,
    settings: settings(),
    states: cities.states(),
    googleConfigured: google.isConfigured(),
    defaultTemplates: messages.DEFAULT_TEMPLATES
  });
});

app.put('/api/settings', (req, res) => {
  const b = req.body || {};
  const cur = storage.read('settings', {});
  // Confere as mensagens antes de mudar qualquer coisa
  let templates = null;
  if (b.templates && typeof b.templates === 'object') {
    templates = { ...(cur.templates || {}) };
    for (const id of Object.keys(messages.DEFAULT_TEMPLATES)) {
      if (typeof b.templates[id] !== 'string') continue;
      const t = b.templates[id].replace(/\r\n/g, '\n').trim();
      const label = BY_ID[id].label;
      if (t.length > messages.MAX_TEMPLATE) return res.status(400).json({ error: `A mensagem de ${label} passou de ${messages.MAX_TEMPLATE} letras.` });
      const bad = messages.unknownVariables(t);
      if (bad.length) return res.status(400).json({ error: `Variável desconhecida na mensagem de ${label}: {${bad[0]}}. Use {saudacao}, {seunome}, {nome}, {cidade} ou {elogio}.` });
      // Igual ao padrão (ou vazia) = segue o padrão, inclusive quando ele for melhorado
      if (!t || t === messages.DEFAULT_TEMPLATES[id]) delete templates[id]; else templates[id] = t;
    }
  }
  if (b.areas !== undefined) {
    cur.areas = (Array.isArray(b.areas) ? b.areas : String(b.areas || '').split('\n')).map(x => String(x).trim()).filter(Boolean).slice(0, 300);
  }
  if (b.senderName !== undefined) cur.senderName = String(b.senderName || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 60);
  if (templates) cur.templates = templates;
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
app.put('/api/autosend', (req, res) => {
  const b = req.body || {};
  if (b.enabled === true) {
    if (whatsapp.status().status !== 'connected') {
      return res.status(400).json({ error: 'Conecte o WhatsApp pelo QR Code antes de ligar o envio automático.' });
    }
    if (messages.missingSenderName(storage.read('settings', {}))) {
      return res.status(400).json({ error: 'Preencha seu nome em Mensagens antes de ligar o envio automático.' });
    }
  }
  autosend.saveConfig(b);
  res.json(autosendPayload());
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

// Rotas só para os testes automáticos (WhatsApp simulado)
if (whatsapp.FAKE) {
  app.post('/api/test/wa/pair', (req, res) => { whatsapp.fake.pair(); res.json(whatsapp.status()); });
  app.post('/api/test/wa/incoming', async (req, res) => res.json({ lead: await whatsapp.fake.incoming(req.body.phone, req.body.text) }));
  app.post('/api/test/wa/outgoing', async (req, res) => res.json({ lead: await whatsapp.fake.outgoing(req.body.phone) }));
  app.get('/api/test/wa/sent', (req, res) => res.json(whatsapp.fake.sent));
  app.post('/api/test/wa/no-whatsapp', (req, res) => { whatsapp.fake.noWhatsApp.add(req.body.phone); res.json({ ok: true }); });
  app.post('/api/test/wa/fail', (req, res) => { whatsapp.fake.failNext = Number(req.body.n) || 0; res.json({ ok: true }); });
}

app.use((err, req, res, next) => {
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
