/**
 * Rotas da versão oficial do agendamento das barbearias e dos consultórios de odontologia, em /s/<código> (montadas
 * antes do login da GBL). O código diz de quem é a conta (src/agenda/contas.js, deCodigo): cada pasta tem as suas
 * contas, o seu segredo e as suas sessões, e uma não abre a outra.
 *
 *   Páginas      GET  /s/:codigo                 → site da empresa (se a GBL informou) ou o agendamento
 *                GET  /s/:codigo/agendar         → agendamento online (fechado: página "em preparação")
 *                GET  /s/:codigo/painel          → painel do dono (sem sessão: página de entrar)
 *                POST /s/:codigo/entrar | /sair  → sessão do dono (cookie assinado, 30 dias)
 *                GET  /s/:codigo/tema.css | /icone.svg | /privacidade
 *   Cliente      GET  /s/:codigo/api/agenda?rev=           horários ocupados (sem nomes nem telefones)
 *                POST /s/:codigo/api/agendamentos          { pedido, repeticao } → 201 só depois de gravar
 *                POST /s/:codigo/api/consultar             { codigo, whats } (errado: sempre a mesma resposta)
 *                POST /s/:codigo/api/meus                  { itens: [{ id, chave }] }
 *                POST /s/:codigo/api/agendamentos/:id/cancelar | /remarcar   { chave, ... }
 *   Dono         GET  /s/:codigo/api/painel?rev=           todos os dados da agenda
 *                POST /s/:codigo/api/painel/acoes          { acao, dados } (as ações do motor + abrir/fechar a agenda)
 *                POST /s/:codigo/api/painel/senha          { atual, nova }
 *
 * Segurança: pedidos que mudam algo exigem a mesma origem (Origin / Sec-Fetch-Site) e JSON (o login, formulário);
 * limites de acesso por IP; tamanho máximo por rota; sem dados pessoais nos registros (logs).
 */
const express = require('express');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const contas = require('./contas');
const telas = require('./oficial-paginas');
const M = require('./motor');
const auth = require('../auth');
const { esc } = require('../site/pagina');

const IS_PROD = process.env.NODE_ENV === 'production';
const COOKIE = 'gbl_dono';
const SESSAO_MS = 30 * 24 * 3600 * 1000;
const MSG_CONSULTA = 'Não encontramos um agendamento com esse código e esse WhatsApp. Confira os dois.';
/** Os textos que citam a empresa (barbearia: exatamente os de sempre). */
const PALAVRAS = {
  barbearia: {
    fechada: 'O agendamento online não está aberto no momento. Fale com a barbearia.',
    muitos: 'Muitos agendamentos seguidos deste aparelho. Aguarde alguns minutos ou fale com a barbearia.',
    foraDoAr: 'O agendamento online está fora do ar no momento. Fale com a barbearia.',
    indisponivel: 'Tente de novo mais tarde ou fale com a barbearia.',
    preparando: (nome) => `A ${esc(nome)} está preparando a agenda online. Enquanto isso, fale com a barbearia.`,
    danificada: 'O arquivo da agenda está danificado. No sistema da GBL, abra a ficha da barbearia e restaure a última cópia de segurança.',
    senhaGbl: 'A GBL gera uma senha nova pela ficha da barbearia, no sistema da GBL.'
  },
  odontologia: {
    fechada: 'O agendamento online não está aberto no momento. Fale com o consultório.',
    muitos: 'Muitos agendamentos seguidos deste aparelho. Aguarde alguns minutos ou fale com o consultório.',
    foraDoAr: 'O agendamento online está fora do ar no momento. Fale com o consultório.',
    indisponivel: 'Tente de novo mais tarde ou fale com o consultório.',
    preparando: (nome) => `O agendamento online de ${esc(nome)} está em preparação. Enquanto isso, fale com o consultório.`,
    danificada: 'O arquivo da agenda está danificado. No sistema da GBL, abra a ficha do consultório e restaure a última cópia de segurança.',
    senhaGbl: 'A GBL gera uma senha nova pela ficha do consultório, no sistema da GBL.'
  }
};
const P = (req) => PALAVRAS[req.od ? 'odontologia' : 'barbearia'];
/** O prefixo dos registros (logs) de cada pasta. */
const LOG = (req) => (req.contas ? contas.TIPOS[req.contas.NICHO].log : '[barbearias]');

/** Limites por IP: [janela em ms, pedidos]. Nos testes, AGENDA_LIMITES (JSON) muda os números. */
function limites() {
  const l = { paginas: [60e3, 240], leitura: [60e3, 120], agendar: [600e3, 10], consultar: [600e3, 20], alterar: [600e3, 20], entrar: [900e3, 10], painel: [60e3, 300] };
  if (process.env.NODE_ENV === 'test' && process.env.AGENDA_LIMITES) {
    try { Object.assign(l, JSON.parse(process.env.AGENDA_LIMITES)); } catch (e) { /* ignore */ }
  }
  return l;
}

const txt = (v, max) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' && isFinite(v) ? String(v) : '');
const ehApi = (req) => /\/api\//.test(req.originalUrl);

function lerCookies(req, nome) {
  return String(req.headers.cookie || '').split(';').map(s => s.trim()).filter(s => s.startsWith(`${nome}=`)).map(s => {
    try { return decodeURIComponent(s.slice(nome.length + 1)); } catch (e) { return ''; }
  });
}

function criar({ csp, leads = null } = {}) {
  const r = express.Router({ caseSensitive: true });
  const L = limites();
  const limite = (nome, { mensagem, ...extra } = {}) => rateLimit({
    windowMs: L[nome][0], limit: L[nome][1], standardHeaders: true, legacyHeaders: false, ...extra,
    handler: (req, res) => {
      const m = typeof mensagem === 'function' ? mensagem(req) : mensagem;
      if (ehApi(req)) return res.status(429).json({ ok: false, erros: [m || 'Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo.'] });
      return res.status(429).type('text/plain').send('Muitos acessos seguidos. Tente de novo em instantes.');
    }
  });
  const lim = {
    paginas: limite('paginas'),
    leitura: limite('leitura'),
    agendar: limite('agendar', { mensagem: (req) => P(req).muitos }),
    // Só as consultas que não acham nada contam (quem erra o código muitas vezes espera)
    consultar: limite('consultar', { skipSuccessfulRequests: true, mensagem: 'Muitas consultas sem resultado. Aguarde alguns minutos e confira o código e o WhatsApp.' }),
    alterar: limite('alterar'),
    painel: limite('painel'),
    senha: limite('entrar', { mensagem: 'Muitas tentativas. Aguarde 15 minutos.' }),
    // Login: só as tentativas erradas contam; ao passar do limite, volta para a página de entrar com o aviso
    entrar: rateLimit({
      windowMs: L.entrar[0], limit: L.entrar[1], standardHeaders: true, legacyHeaders: false,
      requestWasSuccessful: (req, res) => res.locals.entrou === true, skipSuccessfulRequests: true,
      handler: (req, res) => res.redirect(303, `/s/${encodeURIComponent(req.params.codigo || '')}/painel?erro=limite`)
    })
  };

  r.use(compression(), (req, res, next) => {
    if (csp) res.set('Content-Security-Policy', csp);
    res.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.set('Referrer-Policy', 'same-origin');
    res.set('Cache-Control', 'no-store');
    next();
  });

  // A conta da barbearia ou do consultório (sem conta: 404, sem criar nada no disco)
  r.param('codigo', (req, res, next, codigo) => {
    const k = contas.deCodigo(codigo);
    if (!k) {
      if (ehApi(req)) return res.status(404).json({ ok: false, erros: ['Agenda não encontrada.'] });
      return res.status(404).type('html').send(telas.paginaNaoEncontrada());
    }
    req.contas = k.contas;
    req.conta = k.conta;
    req.od = k.contas.NICHO === 'odontologia';
    next();
  });

  /** O visual da página: o site atual da empresa (ficha da GBL) ou a cópia guardada na ativação. */
  function visual(c) {
    const vivo = c.leadId && leads ? leads.find(c.leadId) : null;
    const b = vivo && vivo.previa && vivo.previa.projeto ? vivo : (c.visual || {});
    if (!b.previa || !b.previa.projeto) return null;
    return {
      id: c.leadId, name: b.name, address: b.address || '', city: b.city || '', uf: b.uf || '', bairro: b.bairro || '', segment: b.segment || (c.nicho === 'odontologia' ? 'odontologia' : 'barbearia'),
      phone: b.phone || '', mobile: Boolean(b.mobile), mapsUrl: b.mapsUrl || '', hours: b.hours || [], photos: [],
      previa: { slug: c.codigo, projeto: b.previa.projeto, fotos: [] }
    };
  }
  function semVisual(res) { return res.status(404).type('html').send(telas.paginaNaoEncontrada()); }

  // ─── Sessão do dono ─────────────────────────────────────────────────────────
  function sessao(req) {
    const c = req.conta;
    for (const v of lerCookies(req, COOKIE)) {
      const [cod, ver, exp, sig] = v.split('.');
      if (cod !== c.codigo || Number(ver) !== Number(c.senha && c.senha.versao) || !(Number(exp) > Date.now()) || !sig) continue;
      if (c.situacao === 'suspensa') continue;
      try { if (contas.iguais(sig, req.contas.assinar(`dono:${cod}:${ver}:${exp}`))) return { tipo: 'dono' }; } catch (e) { return null; }
    }
    if (auth.isLoggedIn(req)) return { tipo: 'gbl' };
    return null;
  }
  function emitirSessao(req, res, c) {
    const exp = String(Date.now() + SESSAO_MS);
    const ver = String(c.senha.versao);
    res.cookie(COOKIE, `${c.codigo}.${ver}.${exp}.${req.contas.assinar(`dono:${c.codigo}:${ver}:${exp}`)}`,
      { httpOnly: true, sameSite: 'lax', secure: IS_PROD, maxAge: SESSAO_MS, path: `/s/${c.codigo}` });
  }
  function limparSessao(res, c) { res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: IS_PROD, path: `/s/${c.codigo}` }); }
  function exigirSessao(req, res, next) {
    const s = sessao(req);
    if (!s) return res.status(401).json({ ok: false, sessao: false, erros: ['Entre de novo no painel.'] });
    req.sessao = s;
    next();
  }

  // ─── Pedidos que mudam algo: mesma origem e JSON ────────────────────────────
  function mesmaOrigem(req, res, next) {
    const site = String(req.get('sec-fetch-site') || '');
    const origem = String(req.get('origin') || '');
    let ok;
    if (origem) {
      let host = '';
      try { host = new URL(origem).host; } catch (e) { host = ''; }
      ok = Boolean(host) && (host === req.get('host') || (Boolean(req.app.get('trust proxy')) && host === req.get('x-forwarded-host')));
    } else {
      ok = site === 'same-origin';
    }
    if (ok && site && site !== 'same-origin' && site !== 'none') ok = false;
    if (ok) return next();
    if (ehApi(req)) return res.status(403).json({ ok: false, erros: ['Pedido recusado. Recarregue a página e tente de novo.'] });
    return res.status(403).type('text/plain').send('Pedido recusado. Volte para a página e tente de novo.');
  }
  const json = (tamanho) => [express.json({ limit: tamanho, type: 'application/json' }), (req, res, next) => {
    if (!req.is('application/json') || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(415).json({ ok: false, erros: ['Pedido inválido.'] });
    next();
  }];
  /** Gravação que não aconteceu: nada foi confirmado. */
  function falha(req, res, e) {
    if (e && e.tipo === 'danificado') return res.status(503).json({ ok: false, erros: ['Agenda indisponível no momento. Tente de novo mais tarde.'] });
    if (e && e.status === 404) return res.status(404).json({ ok: false, erros: [e.message] });
    console.error(`${LOG(req)} não gravou:`, e && (e.code || e.message));
    return res.status(503).json({ ok: false, erros: ['Não foi possível salvar agora: nada foi alterado. Tente de novo em instantes.'] });
  }
  const podeAgendar = (req) => req.conta.situacao === 'ativa' && (req.conta.agendaAberta || Boolean(sessao(req)));
  const fechada = (req, res) => res.status(409).json({ ok: false, fechada: true, erros: [P(req).fechada] });
  /** O pedido do site, só com os campos esperados. No consultório, sem observação: o paciente informa só nome e WhatsApp. */
  function pedidoDe(p, od) {
    p = p && typeof p === 'object' ? p : {};
    const cl = p.cliente && typeof p.cliente === 'object' ? p.cliente : {};
    return {
      servicos: Array.isArray(p.servicos) ? p.servicos.slice(0, 10).map(x => txt(x, 40)) : [],
      profissional: txt(p.profissional, 40) || 'qualquer', data: txt(p.data, 10), ini: p.ini === null || p.ini === '' ? NaN : Number(p.ini),
      cliente: { nome: txt(cl.nome, 120), whats: txt(cl.whats, 30), obs: od ? '' : txt(cl.obs, 400) }
    };
  }
  const opcoesCliente = (hoje) => ({ porDono: false, origem: 'site', agora: hoje, aleatorio: contas.aleatorio, limiteCliente: contas.LIMITE_CLIENTE });
  const contaDoPainel = (c, db) => ({ agendaAberta: Boolean(c.agendaAberta), situacao: c.situacao, pendencias: M.pendencias(db), senhaInicial: Boolean(c.senha && c.senha.inicial) });

  // ─── Páginas ────────────────────────────────────────────────────────────────
  r.get('/:codigo', lim.paginas, (req, res) => res.redirect(302, req.conta.siteUrl || `/s/${req.conta.codigo}/agendar`));

  r.get('/:codigo/agendar', lim.paginas, (req, res) => {
    const c = req.conta;
    const v = visual(c);
    if (!v) return semVisual(res);
    if (c.situacao !== 'ativa') {
      return res.status(503).type('html').send(telas.paginaAviso(v, { conta: c, titulo: 'Agendamento indisponível', texto: P(req).foraDoAr }));
    }
    let estado;
    try { estado = req.contas.agenda(c.codigo); } catch (e) {
      return res.status(503).type('html').send(telas.paginaAviso(v, { conta: c, titulo: 'Agenda indisponível no momento', texto: P(req).indisponivel }));
    }
    const dono = sessao(req);
    if (!c.agendaAberta && !dono) {
      return res.type('html').send(telas.paginaAviso(v, { conta: c, titulo: 'Agendamento online em preparação', texto: P(req).preparando(estado.db.empresa.nome) }));
    }
    res.type('html').send(telas.paginaAgendar(v, { conta: c, publico: req.contas.visaoPublica(c, estado), previaDono: !c.agendaAberta }));
  });

  r.get('/:codigo/painel', lim.paginas, (req, res) => {
    const c = req.conta;
    const v = visual(c);
    if (!v) return semVisual(res);
    const s = sessao(req);
    if (!s) {
      const erro = c.situacao === 'suspensa' ? 'suspensa' : ['senha', 'limite', 'saiu'].includes(req.query.erro) ? req.query.erro : '';
      return res.type('html').send(telas.paginaEntrar(v, { conta: c, erro }));
    }
    let estado;
    try { estado = req.contas.agenda(c.codigo); } catch (e) {
      return res.status(503).type('html').send(telas.paginaAviso(v, { conta: c, mostrarContato: false, titulo: 'Agenda indisponível no momento',
        texto: s.tipo === 'gbl' ? P(req).danificada : 'Tente de novo mais tarde. Se continuar, fale com a GBL.' }));
    }
    if (s.tipo === 'gbl') req.contas.registrarAcessoGbl(c.codigo);
    res.type('html').send(telas.paginaPainel(v, { conta: c, db: estado.db, sessao: s, rev: estado.rev }));
  });

  r.post('/:codigo/entrar', lim.entrar, mesmaOrigem, express.urlencoded({ extended: false, limit: '2kb' }), async (req, res, next) => {
    try {
      const c = req.conta;
      if (c.situacao !== 'ativa') return res.redirect(303, `/s/${c.codigo}/painel?erro=suspensa`);
      const ok = await req.contas.entrar(c.codigo, req.body && typeof req.body.senha === 'string' ? req.body.senha : '');
      if (!ok) return res.redirect(303, `/s/${c.codigo}/painel?erro=senha`);
      res.locals.entrou = true;
      emitirSessao(req, res, req.contas.conta(c.codigo));
      res.redirect(303, `/s/${c.codigo}/painel`);
    } catch (e) { next(e); }
  });
  r.post('/:codigo/sair', lim.paginas, mesmaOrigem, (req, res) => {
    limparSessao(res, req.conta);
    res.redirect(303, `/s/${req.conta.codigo}/painel?erro=saiu`);
  });

  r.get('/:codigo/tema.css', lim.paginas, (req, res) => {
    const v = visual(req.conta);
    if (!v) return res.status(404).type('text/css').send('');
    res.set('Cache-Control', 'no-cache');
    res.type('text/css').send(telas.css(v));
  });
  r.get('/:codigo/icone.svg', lim.paginas, (req, res) => {
    const v = visual(req.conta);
    if (!v) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=3600');
    res.type('image/svg+xml').send(telas.iconeSvg(v));
  });
  r.get('/:codigo/privacidade', lim.paginas, (req, res) => {
    const v = visual(req.conta);
    if (!v) return semVisual(res);
    res.type('html').send(telas.paginaPrivacidade(v, { conta: req.conta }));
  });

  // ─── API do cliente ─────────────────────────────────────────────────────────
  r.get('/:codigo/api/agenda', lim.leitura, (req, res) => {
    const c = req.conta;
    if (!podeAgendar(req)) return fechada(req, res);
    const estado = req.contas.agenda(c.codigo);
    const rev = Number(req.query.rev);
    if (rev === estado.rev) return res.json({ ok: true, rev, mudou: false });
    res.json({ ok: true, rev: estado.rev, mudou: true, publico: req.contas.visaoPublica(c, estado) });
  });

  r.post('/:codigo/api/agendamentos', lim.agendar, mesmaOrigem, json('16kb'), async (req, res) => {
    const c = req.conta;
    if (!podeAgendar(req)) return fechada(req, res);
    const pedido = pedidoDe(req.body.pedido, req.od);
    const repeticao = typeof req.body.repeticao === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(req.body.repeticao) ? req.body.repeticao : '';
    try {
      const x = await req.contas.mutar(c.codigo, (estado, hoje) => {
        // O mesmo pedido de novo (clique duplo, internet que caiu no meio): devolve o agendamento já feito
        const k = repeticao ? contas.chaveRepeticao(repeticao, pedido.cliente.whats) : '';
        if (k && estado.chaves[k]) {
          const ag = M.agendamento(estado.db, estado.chaves[k].id);
          if (ag) return { ok: true, agendamento: ag, repetido: true, naoGravar: true };
        }
        const y = M.executar(estado.db, 'agendar', pedido, opcoesCliente(hoje));
        if (y.ok && k) estado.chaves[k] = { id: y.agendamento.id, em: Date.now() };
        return y;
      });
      const estado = x.estado || req.contas.agenda(c.codigo);
      if (!x.ok) {
        return res.status(x.conflito ? 409 : 422).json({ ok: false, erros: x.erros, campos: x.campos || {}, conflito: Boolean(x.conflito), publico: req.contas.visaoPublica(c, estado), rev: estado.rev });
      }
      const ag = M.agendamento(estado.db, x.agendamento.id);
      res.status(x.repetido ? 200 : 201).json({
        ok: true, repetido: Boolean(x.repetido), ...req.contas.visaoDoCliente(c, estado.db, ag), chave: req.contas.chaveDoCliente(c.codigo, ag.id),
        publico: req.contas.visaoPublica(c, estado), rev: estado.rev
      });
    } catch (e) { falha(req, res, e); }
  });

  r.post('/:codigo/api/consultar', lim.consultar, mesmaOrigem, json('4kb'), (req, res) => {
    const c = req.conta;
    let estado;
    try { estado = req.contas.agenda(c.codigo); } catch (e) { return falha(req, res, e); }
    const ag = M.buscar(estado.db, txt(req.body.codigo, 20), txt(req.body.whats, 30));
    if (!ag || ag.anonimizado) return res.status(404).json({ ok: false, erros: [MSG_CONSULTA] });
    res.json({ ok: true, ...req.contas.visaoDoCliente(c, estado.db, ag), chave: req.contas.chaveDoCliente(c.codigo, ag.id), rev: estado.rev });
  });

  r.post('/:codigo/api/meus', lim.leitura, mesmaOrigem, json('8kb'), (req, res) => {
    const c = req.conta;
    let estado;
    try { estado = req.contas.agenda(c.codigo); } catch (e) { return falha(req, res, e); }
    const itens = Array.isArray(req.body.itens) ? req.body.itens.slice(0, 30) : [];
    const lista = [];
    const invalidos = [];
    for (const it of itens) {
      const id = txt(it && it.id, 60);
      const ag = id && req.contas.confereChave(c.codigo, id, it && it.chave) ? M.agendamento(estado.db, id) : null;
      if (ag && !ag.anonimizado) lista.push(req.contas.visaoDoCliente(c, estado.db, ag)); else if (id) invalidos.push(id);
    }
    res.json({ ok: true, itens: lista, invalidos, rev: estado.rev });
  });

  async function alterar(req, res, acao) {
    const c = req.conta;
    const id = txt(req.params.id, 60);
    if (!req.contas.confereChave(c.codigo, id, req.body.chave)) return res.status(404).json({ ok: false, erros: ['Agendamento não encontrado.'] });
    if (acao === 'remarcar' && !podeAgendar(req)) return fechada(req, res);
    const dados = acao === 'cancelar'
      ? { id, motivo: req.od ? '' : txt(req.body.motivo, 140) }
      : { id, data: txt(req.body.data, 10), ini: req.body.ini === null || req.body.ini === '' ? NaN : Number(req.body.ini), profissional: txt(req.body.profissional, 40) || undefined };
    try {
      const x = await req.contas.mutar(c.codigo, (estado, hoje) => {
        const ag = M.agendamento(estado.db, id);
        if (!ag || ag.anonimizado) return { ok: false, naoAchou: true, erros: ['Agendamento não encontrado.'] };
        return M.executar(estado.db, acao, dados, opcoesCliente(hoje));
      });
      const estado = x.estado || req.contas.agenda(c.codigo);
      if (!x.ok) return res.status(x.naoAchou ? 404 : 409).json({ ok: false, erros: x.erros, conflito: Boolean(x.conflito), publico: req.contas.visaoPublica(c, estado), rev: estado.rev });
      const ag = M.agendamento(estado.db, id);
      res.json({ ok: true, ...req.contas.visaoDoCliente(c, estado.db, ag), chave: req.contas.chaveDoCliente(c.codigo, id), publico: req.contas.visaoPublica(c, estado), rev: estado.rev });
    } catch (e) { falha(req, res, e); }
  }
  r.post('/:codigo/api/agendamentos/:id/cancelar', lim.alterar, mesmaOrigem, json('4kb'), (req, res) => alterar(req, res, 'cancelar'));
  r.post('/:codigo/api/agendamentos/:id/remarcar', lim.alterar, mesmaOrigem, json('4kb'), (req, res) => alterar(req, res, 'remarcar'));

  // ─── API do painel do dono ──────────────────────────────────────────────────
  r.get('/:codigo/api/painel', lim.painel, exigirSessao, (req, res) => {
    const c = req.conta;
    const estado = req.contas.agenda(c.codigo);
    const rev = Number(req.query.rev);
    const mudou = rev !== estado.rev;
    res.json({ ok: true, rev: estado.rev, mudou, ...(mudou ? { db: estado.db } : {}), conta: contaDoPainel(c, estado.db) });
  });

  r.post('/:codigo/api/painel/acoes', lim.painel, mesmaOrigem, exigirSessao, json('64kb'), async (req, res) => {
    const c = req.conta;
    const acao = txt(req.body.acao, 40);
    const dados = req.body.dados && typeof req.body.dados === 'object' && !Array.isArray(req.body.dados) ? req.body.dados : {};
    const por = req.sessao.tipo === 'gbl' ? 'gbl' : 'dono';
    try {
      if (acao === 'agenda-abrir' || acao === 'agenda-fechar') {
        const x = await req.contas.abrirAgenda(c.codigo, acao === 'agenda-abrir', por);
        const estado = req.contas.agenda(c.codigo);
        return res.status(x.ok ? 200 : 422).json({ ok: x.ok, erros: x.erros || [], db: estado.db, rev: estado.rev, conta: contaDoPainel(req.contas.conta(c.codigo), estado.db) });
      }
      if (!M.ACOES.includes(acao)) return res.status(400).json({ ok: false, erros: ['Ação desconhecida.'] });
      const x = await req.contas.mutar(c.codigo, (estado, hoje) => M.executar(estado.db, acao, dados, { porDono: true, origem: 'painel', agora: hoje, aleatorio: contas.aleatorio }));
      const estado = x.estado || req.contas.agenda(c.codigo);
      const { estado: _e, rev: _r, ...resposta } = x;
      res.status(x.ok ? 200 : 422).json({ ...resposta, erros: x.erros || [], db: estado.db, rev: estado.rev, conta: contaDoPainel(req.contas.conta(c.codigo), estado.db) });
    } catch (e) { falha(req, res, e); }
  });

  r.post('/:codigo/api/painel/senha', lim.senha, mesmaOrigem, exigirSessao, json('4kb'), async (req, res) => {
    const c = req.conta;
    if (req.sessao.tipo !== 'dono') return res.status(403).json({ ok: false, erros: [P(req).senhaGbl] });
    try {
      const x = await req.contas.trocarSenha(c.codigo, txt(req.body.atual, 200), txt(req.body.nova, 300));
      if (!x.ok) return res.status(x.status).json({ ok: false, erros: [x.erro] });
      emitirSessao(req, res, x.conta); // este aparelho continua dentro; os outros saem
      res.json({ ok: true });
    } catch (e) { falha(req, res, e); }
  });

  // Pedido grande demais, JSON quebrado, agenda danificada
  r.use((err, req, res, next) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) return res.status(413).json({ ok: false, erros: ['Pedido grande demais.'] });
    if (err && (err.type === 'entity.parse.failed' || err.status === 400)) return res.status(400).json({ ok: false, erros: ['Pedido inválido.'] });
    if (err && err.tipo === 'danificado') {
      if (ehApi(req)) return res.status(503).json({ ok: false, erros: ['Agenda indisponível no momento. Tente de novo mais tarde.'] });
      return res.status(503).type('text/plain').send('Agenda indisponível no momento.');
    }
    console.error(`${LOG(req)} erro:`, err && err.message);
    if (ehApi(req)) return res.status(500).json({ ok: false, erros: ['Erro interno.'] });
    return res.status(500).type('text/plain').send('Erro interno.');
  });

  return r;
}

module.exports = { criar, COOKIE };
