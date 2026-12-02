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
const ia = require('./src/ia');
const iaRegras = require('./src/ia-regras');
const { SEGMENTS, DEFAULT_AREAS } = require('./src/segments');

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
  const op = ia.opcoes();
  return {
    areas: Array.isArray(s.areas) && s.areas.length ? s.areas : DEFAULT_AREAS,
    senderName: s.senderName || '',
    iaInstrucoes: iaRegras.instrucoesDe(s),
    iaInstrucoesPadrao: !(typeof s.iaInstrucoes === 'string' && s.iaInstrucoes.trim()),
    iaModelo: op.modelo,
    iaLimiteMes: op.limiteMes
  };
}

app.get('/api/config', (req, res) => {
  res.json({
    segments: SEGMENTS,
    statuses: leads.STATUSES,
    settings: settings(),
    states: cities.states(),
    googleConfigured: google.isConfigured(),
    ia: { configurada: ia.configurada(), modelos: iaRegras.MODELOS, instrucoesPadrao: iaRegras.INSTRUCOES_PADRAO, limiteDia: ia.LIMITE_DIA }
  });
});

app.put('/api/settings', (req, res) => {
  const b = req.body || {};
  const cur = storage.read('settings', {});
  // Confere tudo antes de mudar qualquer coisa
  let instrucoes;
  if (b.iaInstrucoes !== undefined) {
    instrucoes = String(b.iaInstrucoes || '').replace(/\r\n/g, '\n').trim();
    if (instrucoes.length > iaRegras.MAX_INSTRUCOES) return res.status(400).json({ error: `As instruções para a IA passaram de ${iaRegras.MAX_INSTRUCOES.toLocaleString('pt-BR')} letras.` });
  }
  if (b.iaModelo !== undefined && !iaRegras.MODELOS.some(m => m.id === b.iaModelo)) return res.status(400).json({ error: 'Modelo da IA inválido.' });
  let limiteMes;
  if (b.iaLimiteMes !== undefined) {
    limiteMes = Number(String(b.iaLimiteMes).replace(',', '.'));
    if (!(limiteMes >= 1 && limiteMes <= 1000)) return res.status(400).json({ error: 'O limite de gasto da IA por mês vai de US$ 1 a US$ 1.000.' });
  }
  if (b.areas !== undefined) {
    cur.areas = (Array.isArray(b.areas) ? b.areas : String(b.areas || '').split('\n')).map(x => String(x).trim()).filter(Boolean).slice(0, 300);
  }
  if (b.senderName !== undefined) cur.senderName = String(b.senderName || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 60);
  // Vazio ou igual ao padrão = segue o padrão (inclusive quando ele for melhorado)
  if (instrucoes !== undefined) { if (!instrucoes || instrucoes === iaRegras.INSTRUCOES_PADRAO) delete cur.iaInstrucoes; else cur.iaInstrucoes = instrucoes; }
  if (b.iaModelo !== undefined) cur.iaModelo = b.iaModelo;
  if (limiteMes !== undefined) cur.iaLimiteMes = Math.round(limiteMes * 100) / 100;
  delete cur.templates; // modelos fixos antigos: não são mais usados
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

/** A mensagem da IA desta empresa, para a ficha. */
function mensagemIA(lead) {
  const texto = ia.pronta(lead);
  const recente = lead.iaErro && Date.now() - Date.parse(lead.iaErro.em) < 24 * 3600000;
  return {
    texto,                                                   // já escrita e ainda válida (com a saudação de agora)
    editada: Boolean(texto && lead.ia.editada),
    argumento: texto && !lead.ia.editada ? lead.ia.argumento || '' : '',
    dadosUsados: texto && !lead.ia.editada ? lead.ia.dadosUsados || [] : [],
    em: texto ? lead.ia.editadaEm || lead.ia.geradaEm || null : null,
    desatualizada: Boolean(lead.ia && lead.ia.mensagem && !texto), // escrita antes de mudar instruções, modelo, nome ou dados
    escrevendo: ia.escrevendo(lead),
    erro: recente ? lead.iaErro.motivo : '',
    enviada: lead.contactedAt ? lead.autoMessage || '' : ''
  };
}

function fichaCompleta(id) {
  const lead = leads.full(id);
  return lead ? { ...lead, ia: undefined, iaErro: undefined, mensagemIA: mensagemIA(leads.find(id)) } : null;
}

app.get('/api/leads/:id', (req, res) => {
  const lead = fichaCompleta(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json(lead);
});

// ─── Mensagem escrita pela IA ─────────────────────────────────────────────────
const iaLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === 'test' ? 1000 : 30, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Muitos pedidos à IA nesta hora (máximo 30). Aguarde um pouco.' } });
const STATUS_IA = { config: 503, pausa: 503, limite: 429, temporario: 502, empresa: 422 };

// Escreve a mensagem desta empresa ({ nova: true } escreve outra no lugar)
app.post('/api/leads/:id/mensagem', iaLimiter, async (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  if (lead.contactedAt) return res.status(409).json({ error: 'Esta empresa já recebeu mensagem.' });
  try {
    await ia.preparar(lead, { nova: req.body?.nova === true, motivo: 'manual' });
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(STATUS_IA[e.tipo] || 500).json({ error: e.message, tipo: e.tipo || null });
  }
});

// A sua edição: é enviada como está
app.put('/api/leads/:id/mensagem', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  if (lead.contactedAt) return res.status(409).json({ error: 'Esta empresa já recebeu mensagem.' });
  try {
    ia.editar(lead, req.body?.mensagem);
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Exemplo com as instruções que estão na tela (mesmo sem salvar): a próxima da fila ou uma empresa fictícia
app.post('/api/ia/exemplo', iaLimiter, async (req, res) => {
  const lead = autosend.queue()[0] || ia.EMPRESA_EXEMPLO;
  try {
    const r = await ia.exemplo(lead, { instrucoes: req.body?.instrucoes, modelo: req.body?.modelo });
    res.json({ empresa: { id: lead.id || null, name: lead.name, ficticia: !lead.id }, ...r, gasto: ia.gasto() });
  } catch (e) {
    res.status(STATUS_IA[e.tipo] || 500).json({ error: e.message, tipo: e.tipo || null });
  }
});

app.patch('/api/leads/:id', (req, res) => {
  try {
    const lead = leads.update(req.params.id, { status: req.body?.status, notes: req.body?.notes, instagram: req.body?.instagram, autoSkip: req.body?.autoSkip });
    if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
    res.json(fichaCompleta(lead.id));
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
    whatsapp: whatsapp.status(),
    ia: ia.gasto()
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
    if (!ia.configurada()) {
      return res.status(400).json({ error: 'Coloque a chave da IA (ANTHROPIC_API_KEY) nas variáveis do Railway antes de ligar o envio automático. Veja o README.' });
    }
  }
  autosend.saveConfig(b);
  res.json(autosendPayload());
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
