/**
 * Prospecção de Sites — encontra no Google Maps empresas SEM SITE (odontologia, pizzaria,
 * barbearia), reúne todas as informações delas (contato, endereço, horário, avaliações e fotos)
 * e, se você ligar, envia a primeira mensagem pelo WhatsApp sozinho, com limites.
 */
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const auth = require('./src/auth');
const storage = require('./src/storage');
const volume = require('./src/volume');
const leads = require('./src/leads');
const google = require('./src/google');
const cities = require('./src/cities');
const messages = require('./src/messages');
const whatsapp = require('./src/whatsapp');
const autosend = require('./src/autosend');
const kit = require('./src/kit');
const ia = require('./src/ia');
const previa = require('./src/previa');
const ciclo = require('./src/site/ciclo');
const iaRegras = require('./src/ia-regras');
const qa = require('./src/site/qa');
const temas = require('./src/site/temas');
const fotosSite = require('./src/site/fotos');
const fotosGoogle = require('./src/fotos-google');
const fotosVivo = require('./src/site/fotos-vivo');
const fotosReais = require('./src/fotos-reais');
const regrasFotos = require('./src/fotos-reais-ia');
const prepFotos = require('./src/fotos-reais-sharp');
const gbp = require('./src/gbp');
const paginaFotosDono = require('./src/site/pagina-fotos-dono');
const agendaPaginas = require('./src/agenda/paginas');
const agendaExemplo = require('./src/agenda/exemplo');
const pedidosPaginas = require('./src/pedidos/paginas');
const pedidosExemplo = require('./src/pedidos/exemplo');
const agendaContas = require('./src/agenda/contas');
const pj = require('./src/site/projeto');
const ilustrativas = require('./src/site/ilustrativas');
const agendaRotas = require('./src/agenda/rotas');
const { SEGMENTS, ANTIGOS, DEFAULT_AREAS } = require('./src/segments');

const app = express();
const IS_PROD = process.env.NODE_ENV === 'production';
if (IS_PROD || process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      // As fotos do Google, ao vivo, na ficha da empresa ("Ver fotos do Google"): o navegador vai direto ao Google
      imgSrc: ["'self'", 'data:', ...fotosGoogle.HOSTS_FOTOS],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));
// /s/ (agendamento oficial das barbearias) tem limites de tamanho próprios, rota a rota
const jsonGeral = express.json({ limit: '200kb' });
app.use((req, res, next) => (req.path.startsWith('/s/') ? next() : jsonGeral(req, res, next)));
app.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
// Robôs de busca: o painel fica fechado; os sites de demonstração podem ser lidos só para verem o "noindex". As fotos
// do Google dos sites ficam fechadas (a regra do Google não permite copiar as fotos; cada foto mostrada custa), e a
// página do dono para mandar as fotos também
app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /p/*/foto/\nAllow: /p/\nDisallow: /\nDisallow: /p/*/fotos\n'));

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

// ─── Sites das empresas (públicos, sem login: o link vai para a empresa) ──────
// A conferência do próprio sistema (navegador e validação do link) não entra no limite de acessos
const previaLimiter = rateLimit({ windowMs: 60 * 1000, max: 240, standardHeaders: true, legacyHeaders: false,
  skip: (req) => qa.ehConferencia(req), message: 'Muitos acessos seguidos. Tente de novo em instantes.' });

// As páginas dos sites podem mostrar o mapa do Google (só quando a pessoa pede) e as fotos do Google, ao vivo (o
// navegador vai direto à foto no Google); o resto continua só do sistema
const CSP_PREVIA = `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: ${fotosGoogle.HOSTS_FOTOS.join(' ')}; font-src 'self'; ` +
  "frame-src https://www.google.com https://maps.google.com; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
app.use('/p', compression(), (req, res, next) => {
  res.set('Content-Security-Policy', CSP_PREVIA);
  res.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
});

// CSS, script e fontes dos sites (iguais para todos: ficam em cache)
const ARQUIVOS_PREVIA = {
  'v2/site.css': ['text/css; charset=utf-8', path.join(__dirname, 'src', 'site', 'estilo.css')],
  'v2/site.js': ['application/javascript; charset=utf-8', path.join(__dirname, 'src', 'site', 'site.js')],
  // nomes antigos (páginas abertas antes da atualização)
  'site.css': ['text/css; charset=utf-8', path.join(__dirname, 'src', 'site', 'estilo.css')],
  'site.js': ['application/javascript; charset=utf-8', path.join(__dirname, 'src', 'site', 'site.js')],
  // O crédito das fotos do Google (quem publicou, "Google Maps" e o link para denunciar a foto)
  'google-credito.css': ['text/css; charset=utf-8', path.join(__dirname, 'src', 'site', 'google-credito.css')],
  'google-credito.js': ['application/javascript; charset=utf-8', path.join(__dirname, 'src', 'site', 'google-credito.js')],
  // A página do dono para mandar as fotos do site (src/site/pagina-fotos-dono.js)
  'fotos-dono.css': ['text/css; charset=utf-8', path.join(__dirname, 'src', 'site', 'fotos-dono.css')],
  'fotos-dono.js': ['application/javascript; charset=utf-8', path.join(__dirname, 'src', 'site', 'fotos-dono.js')],
  ...Object.fromEntries(Object.entries(temas.arquivosDeFontes()).map(([nome, arq]) => [nome, ['font/woff2', arq]])),
  // As fontes novas do motor de direção criativa (src/site/criativo/fontes.js); as de sempre continuam acima
  ...Object.fromEntries(Object.entries(require('./src/site/criativo/fontes').arquivosNovos()).map(([nome, arq]) => [nome, ['font/woff2', arq]]))
};
app.get(/^\/p\/arquivos\/(.+)$/, previaLimiter, (req, res) => {
  // Agendamento online das barbearias: motor + tela num arquivo só (a versão vai no endereço: ?v=...)
  const nome = req.params[0];
  const pacote = nome.startsWith('v2/') && agendaPaginas.PACOTES[nome.slice(3)] ? agendaPaginas.pacote(nome.slice(3)) : null;
  if (pacote) {
    res.set('Cache-Control', IS_PROD ? 'public, max-age=86400' : 'no-cache');
    return res.type(pacote.tipo).send(pacote.conteudo);
  }
  // Odontologia: imagens ilustrativas do banco (só os arquivos do catálogo; o nome muda com o conteúdo: cache longo)
  if (nome.startsWith('od/')) {
    const il = ilustrativas.arquivo(nome.slice(3));
    if (!il) return res.status(404).end();
    res.set('Cache-Control', IS_PROD ? 'public, max-age=31536000, immutable' : 'no-cache');
    return res.type(il.tipo).sendFile(il.caminho);
  }
  const a = ARQUIVOS_PREVIA[nome];
  if (!a) return res.status(404).end();
  res.set('Cache-Control', IS_PROD ? 'public, max-age=86400' : 'no-cache');
  res.type(a[0]).sendFile(a[1]);
});

/**
 * As fotos do Google do site, ao vivo e só na memória (src/site/fotos-vivo.js): a página, o CSS e cada foto pedem a
 * lista ao Google (consulta sem custo, 1 minuto na memória) e acham as fotos pela posição guardada. Sem a lista (Google
 * fora do ar, sem chave ou limite do dia esgotado), o site sai sem as fotos do Google. A conferência do sistema recebe
 * o mesmo desenho, com blocos neutros no lugar das fotos e sem o nome de quem publicou (nada do Google vai para a IA).
 * Devolve { lead, mapa }: a cópia para montar a página e, para cada foto da página, a posição dela na lista do Google.
 */
async function aoVivo(req, lead) {
  const doSite = fotosVivo.doSite(lead);
  if (!doSite.length) return { lead, mapa: [] };
  const conferencia = qa.ehConferencia(req);
  // Sites com as fotos reais: as autorizadas ficam só enquanto continuam aprovadas; sem foto do Google no site, nada é
  // pedido ao Google
  const aprovadas = doSite.some(fotosVivo.ehReal) ? fotosReais.idsAprovados(lead) : null;
  const pedir = fotosVivo.temGoogle(lead) && (conferencia || fotosGoogle.dentroDoLimite());
  const lista = pedir ? await fotosGoogle.vivo(lead.placeId) : null;
  return fotosVivo.hidratar(lead, lista, { conferencia, aprovadas });
}

/**
 * O crédito das fotos do Google na página (as regras do Google Maps Platform): quem publicou cada foto (com o link do
 * perfil), "Google Maps" e o link para denunciar a foto, num bloco de dados da própria página (src/site/google-credito.js
 * põe o crédito por cima das fotos, sem mudar o desenho). Os dados vêm ao vivo: nada fica guardado.
 */
function comCreditoDoGoogle(html, lead, { conferencia = false } = {}) {
  const f = {};
  (lead.previa.fotos || []).forEach((x, k) => {
    if (Array.isArray(x.autores)) f[k] = { a: x.autores.map(a => [a.nome, a.uri || '']), d: x.denunciar || '', m: x.maps || '' };
    // A conferência dos sites com as fotos reais confere o crédito no lugar: um texto do mesmo tamanho no lugar do nome
    // de quem publicou e nenhum link (nada do Google)
    else if (conferencia && !fotosVivo.ehReal(x) && x.autor === fotosVivo.AUTOR_NA_CONFERENCIA) f[k] = { a: [[x.autor, '']], d: '', m: '' };
  });
  if (!Object.keys(f).length) return html;
  const json = JSON.stringify({ v: 1, f }).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ');
  const cabeca = `${conferencia ? '' : `<link rel="preconnect" href="${fotosGoogle.PRECONECTAR}">`}<link rel="stylesheet" href="/p/arquivos/google-credito.css">`;
  const fim = `<script type="application/json" id="gbl-google-fotos">${json}</script><script src="/p/arquivos/google-credito.js" defer></script>`;
  return html.replace('</head>', () => `${cabeca}\n</head>`).replace(/<\/body>(?![\s\S]*<\/body>)/, () => `${fim}\n</body>`);
}

app.get('/p/:slug', previaLimiter, async (req, res) => {
  const lead = previa.porSlug(req.params.slug);
  res.set('Cache-Control', 'no-store');
  if (!lead || !lead.previa.projeto) return res.status(404).type('html').send(previa.paginaNaoEncontrada());
  if (!previa.valida(lead)) return res.status(410).type('html').send(previa.paginaExpirada(lead));
  if (previa.desativada(lead)) return res.status(410).type('html').send(previa.paginaDesativada(lead));
  try {
    const conferencia = qa.ehConferencia(req);
    let vivo = (await aoVivo(req, lead)).lead;
    // Sites com as fotos reais: a conferência também passa sem as fotos do Google (?semGoogle=1), para provar que o
    // layout se sustenta sem elas, e confere o crédito de cada uma (sem nada do Google)
    const fotos2 = fotosVivo.comFotosReais(vivo.previa.projeto);
    if (conferencia && fotos2 && req.query.semGoogle === '1') vivo = fotosVivo.semFotos(vivo, 'google');
    const html = previa.pagina(vivo);
    res.type('html').send(conferencia ? (fotos2 ? comCreditoDoGoogle(html, vivo, { conferencia: true }) : html) : comCreditoDoGoogle(html, vivo));
  } catch (e) {
    console.error(`[site] ${req.params.slug}: ${e.message}`);
    res.status(500).type('html').send(previa.paginaNaoEncontrada());
  }
});

// O CSS da página também conta a abertura: robôs que só leem o HTML, você (com login) e a conferência não contam
app.get('/p/:slug/estilo.css', previaLimiter, async (req, res) => {
  const lead = previa.porSlug(req.params.slug);
  if (!lead || !lead.previa.projeto) return res.status(404).type('text/css').send('');
  if (previa.valida(lead) && !previa.desativada(lead) && !auth.isLoggedIn(req) && !qa.ehConferencia(req)) previa.registrarAbertura(lead);
  res.set('Cache-Control', 'no-store');
  try {
    res.type('text/css').send(previa.css((await aoVivo(req, lead)).lead));
  } catch (e) {
    res.status(500).type('text/css').send('');
  }
});

// Tema do site para as páginas do agendamento (não conta abertura do site: quem chega nelas já abriu o site).
// O painel do dono (barbearia) pede ?pg=painel e conta à parte: é o segundo link da mensagem.
app.get('/p/:slug/tema.css', previaLimiter, async (req, res) => {
  const lead = previa.porSlug(req.params.slug);
  if (!lead || !lead.previa.projeto) return res.status(404).type('text/css').send('');
  if (req.query.pg === 'painel' && (agendaExemplo.temAgenda(lead) || pedidosExemplo.temPedidos(lead)) && previa.valida(lead) && !previa.desativada(lead) && !auth.isLoggedIn(req) && !qa.ehConferencia(req)) {
    previa.registrarAberturaPainel(lead);
  }
  res.set('Cache-Control', 'no-store');
  try {
    res.type('text/css').send(previa.css((await aoVivo(req, lead)).lead));
  } catch (e) {
    res.status(500).type('text/css').send('');
  }
});

// Agendamento online e painel do dono (só barbearias, demonstração: os dados ficam no aparelho de quem abre)
function leadDaAgenda(req, res) {
  const lead = previa.porSlug(req.params.slug);
  res.set('Cache-Control', 'no-store');
  if (!lead || !lead.previa.projeto || !agendaExemplo.temAgenda(lead)) { res.status(404).type('html').send(previa.paginaNaoEncontrada()); return null; }
  if (!previa.valida(lead)) { res.status(410).type('html').send(previa.paginaExpirada(lead)); return null; }
  if (previa.desativada(lead)) { res.status(410).type('html').send(previa.paginaDesativada(lead)); return null; }
  return lead;
}
app.get('/p/:slug/agendar', previaLimiter, async (req, res) => {
  const lead = leadDaAgenda(req, res);
  if (!lead) return;
  // As fotos do Google ao vivo, como na página do site: a que não está disponível agora (o limite do dia, o Google sem
  // resposta) sai da página em vez de virar um bloco cinza no lado da agenda (a regra das fotos reais)
  let vivo = lead;
  try { vivo = (await aoVivo(req, lead)).lead; } catch (e) { vivo = fotosVivo.semFotos(lead, 'google'); }
  // Um erro ao montar a página responde 500, como a do site: depois do await ele não chegaria ao Express e derrubaria
  // o servidor inteiro (e a prospecção junto)
  try {
    res.type('html').send(agendaPaginas.paginaAgendar(vivo));
  } catch (e) {
    console.error(`[agenda] ${req.params.slug}: ${e.message}`);
    res.status(500).type('html').send(previa.paginaNaoEncontrada());
  }
});
// O painel do dono: o da agenda (barbearia e consultório) ou o de pedidos (pizzaria com os pedidos online)
app.get('/p/:slug/painel', previaLimiter, (req, res) => {
  const pz = previa.porSlug(req.params.slug);
  if (pz && pz.previa && pz.previa.projeto && pedidosExemplo.temPedidos(pz)) {
    const lead = leadDosPedidos(req, res);
    if (lead) res.type('html').send(pedidosPaginas.paginaPainel(lead));
    return;
  }
  const lead = leadDaAgenda(req, res);
  if (lead) res.type('html').send(agendaPaginas.paginaPainel(lead));
});

// Pedidos online das pizzarias (demonstração: os dados ficam no aparelho de quem abre; nada é enviado nem cobrado)
function leadDosPedidos(req, res) {
  const lead = previa.porSlug(req.params.slug);
  res.set('Cache-Control', 'no-store');
  if (!lead || !lead.previa.projeto || !pedidosExemplo.temPedidos(lead)) { res.status(404).type('html').send(previa.paginaNaoEncontrada()); return null; }
  if (!previa.valida(lead)) { res.status(410).type('html').send(previa.paginaExpirada(lead)); return null; }
  if (previa.desativada(lead)) { res.status(410).type('html').send(previa.paginaDesativada(lead)); return null; }
  return lead;
}
app.get('/p/:slug/cardapio', previaLimiter, (req, res) => {
  const lead = leadDosPedidos(req, res);
  if (lead) res.type('html').send(pedidosPaginas.paginaCardapio(lead));
});
app.get('/p/:slug/finalizar', previaLimiter, (req, res) => {
  const lead = leadDosPedidos(req, res);
  if (lead) res.type('html').send(pedidosPaginas.paginaFinalizar(lead));
});
app.get('/p/:slug/acompanhar', previaLimiter, (req, res) => {
  const lead = leadDosPedidos(req, res);
  if (lead) res.type('html').send(pedidosPaginas.paginaAcompanhar(lead));
});

app.get('/p/:slug/icone.svg', previaLimiter, (req, res) => {
  const lead = previa.porSlug(req.params.slug);
  if (!lead || !lead.previa.projeto) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=3600');
  res.type('image/svg+xml').send(previa.icone(lead));
});

/**
 * As fotos do Google do site, ao vivo: o navegador de quem abre vai direto à foto no Google (o endereço não leva a
 * chave), e nada fica guardado aqui. Nesta ordem: site vencido ou desativado, 404; conferência do sistema, bloco neutro
 * (nada do Google, sem custo); robô, 404; limite do dia esgotado ou Google sem resposta, bloco neutro (a página nunca
 * mostra imagem quebrada); o resto, 302 para a foto, com cache curto só no navegador de quem abre e sem referência.
 */
async function enviarFoto(req, res, k, largura) {
  const lead = previa.porSlug(req.params.slug);
  const guardada = lead && lead.previa && previa.valida(lead) && !previa.desativada(lead) && Number.isInteger(k) && k >= 0 ? fotosVivo.doSite(lead)[k] : null;
  if (!guardada) return res.status(404).end();
  const conferencia = qa.ehConferencia(req);
  if (!conferencia && fotosGoogle.ehRobo(req)) return res.status(404).end();
  let vivo;
  try { vivo = await aoVivo(req, lead); } catch (e) { vivo = { lead, mapa: [] }; }
  const foto = vivo.lead.previa.fotos[k];
  // As fotos autorizadas têm a rota delas (/p/<site>/a/...): por aqui, só as do Google
  if (fotosVivo.ehReal(foto)) return res.status(404).end();
  const espera = () => {
    const [w, h] = foto && foto.w > 0 && foto.h > 0 ? [foto.w, foto.h] : fotosVivo.RESERVA[guardada.o] || fotosVivo.RESERVA.h;
    res.set('Cache-Control', 'no-store');
    res.type('image/svg+xml').send(fotosVivo.svgEspera(w, h));
  };
  if (conferencia) return espera();
  const j = foto ? vivo.mapa[k] : -1;
  if (!(j >= 0) || !fotosGoogle.dentroDoLimite()) return espera();
  const r = await fotosGoogle.midia(lead.placeId, j, largura);
  if (!r.uri) return espera();
  res.set('Cache-Control', `private, max-age=${fotosGoogle.CACHE_ENDERECO_S}`);
  res.set('Referrer-Policy', 'no-referrer');
  res.redirect(302, r.uri);
}
app.get('/p/:slug/foto/:k/:w', previaLimiter, (req, res) => enviarFoto(req, res, Number(req.params.k), Number(req.params.w)));
app.get('/p/:slug/foto/:n', previaLimiter, (req, res) => enviarFoto(req, res, Number(req.params.n), 1200));

/**
 * As fotos autorizadas pela empresa nos sites com as fotos reais (src/site/criativo/fotos.js): só as aprovadas que estão
 * no site, nos tamanhos preparados (<id>-<largura>.webp) e a prévia do link (<id>-link.jpg, a miniatura do WhatsApp).
 * Removida ou desaprovada: 404 (a página já não mostra: fotos-vivo hidratar). Sem o tamanho pedido (a foto é menor), o
 * maior que existe. Robôs também recebem: a foto é da empresa, e a prévia do link precisa dela.
 */
app.get('/p/:slug/a/:arq', previaLimiter, (req, res) => {
  const lead = previa.porSlug(req.params.slug);
  const m = /^([a-f0-9]{12})-(?:(\d{3,4})\.webp|link\.jpg)$/.exec(String(req.params.arq || ''));
  if (!lead || !m || !lead.previa || !previa.valida(lead) || previa.desativada(lead)) return res.status(404).end();
  const [, id, largura] = m;
  if (!fotosVivo.doSite(lead).some(f => f && f.real === id) || !fotosReais.idsAprovados(lead).has(id)) return res.status(404).end();
  const arq = largura ? fotosReais.arquivoMaisProximo(lead.id, id, Number(largura)) : fotosReais.arquivo(lead.id, id, 'link.jpg');
  if (!arq) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type(largura ? 'image/webp' : 'image/jpeg');
  res.sendFile(path.resolve(arq));
});

// ─── Fotos autorizadas pela empresa: a página do dono (/p/<site>/fotos?t=...) ─────────────────────────────────
// O link vem da ficha da empresa ("Copiar link para o dono"): assinado, vale 14 dias e pode ser cancelado. A página
// fica fora dos buscadores, sem login: quem tem o link manda as fotos, e a análise e a sua revisão decidem o que entra
// no site. Os envios só da própria página (mesma origem), com limites por IP (10 em 10 minutos), por dia e por site.
// O nome de quem envia vai num cabeçalho (não no endereço, que pode aparecer nos registros de acesso).
const CSP_DONO = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; " +
  "base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const donoLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Muitos envios seguidos. Espere alguns minutos e continue.' } });
const corpoDaFotoReal = express.raw({ type: () => true, limit: prepFotos.MAX_BYTES });
const avisosDoDono = new Map(); // a mensagem da volta do Perfil da Empresa (id → { tipo, texto, leadId, em }), 10 minutos

/** A empresa do link do dono, ou responde (página ou JSON) e devolve null. */
function linkDoDono(req, res, json) {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  const lead = previa.porSlug(req.params.slug);
  const estado = lead ? fotosReais.conferirToken(lead, String(req.query.t || '')) : 'invalido';
  if (estado === 'ok') return lead;
  const st = estado === 'vencido' ? 410 : 404;
  if (json) res.status(st).json({ error: estado === 'vencido' ? 'Este link venceu ou foi cancelado. Peça um link novo para a GBL.' : 'Link não encontrado.' });
  else res.status(st).type('html').send(paginaFotosDono.paginaLinkInvalido(lead, estado === 'vencido'));
  return null;
}
/** Volta para a página do dono com um aviso (a volta do Perfil da Empresa). */
function voltarAoDono(res, lead, token, mensagem) {
  const agora = Date.now();
  for (const [k, a] of avisosDoDono) if (agora - a.em > 10 * 60 * 1000) avisosDoDono.delete(k);
  let q = `t=${encodeURIComponent(token)}`;
  if (mensagem && mensagem.texto && avisosDoDono.size < 500) {
    const id = crypto.randomBytes(9).toString('base64url');
    avisosDoDono.set(id, { tipo: mensagem.tipo, texto: mensagem.texto, leadId: lead.id, em: agora });
    q += `&aviso=${id}`;
  }
  res.redirect(303, `/p/${encodeURIComponent(lead.previa.slug)}/fotos?${q}`);
}
/** O envio vem da própria página? (sem os cabeçalhos, num navegador antigo, vale o token do link) */
function mesmaOrigem(req) {
  const site = String(req.get('sec-fetch-site') || '');
  if (site) return site === 'same-origin';
  const origem = String(req.get('origin') || '');
  if (!origem) return true;
  try { return new URL(origem).host === req.get('host'); } catch (e) { return false; }
}
/** Recebe a foto pura no corpo (até 20 MB). */
function receberFotoReal(req, res, next) {
  corpoDaFotoReal(req, res, (e) => {
    if (e && e.type === 'entity.too.large') return res.status(413).json({ error: 'A foto passa de 20 MB. Envie uma versão menor.' });
    if (e) return res.status(400).json({ error: 'A foto não chegou inteira. Tente de novo.' });
    next();
  });
}
function erroDaFoto(res, e, onde) {
  if (!e.status) console.error(`[fotos-reais] ${onde}:`, e.code || e.message);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Não deu para receber a foto agora. Tente de novo.' });
}

app.get('/p/:slug/fotos', previaLimiter, (req, res) => {
  res.set('Content-Security-Policy', CSP_DONO);
  const lead = linkDoDono(req, res, false);
  if (!lead) return;
  const a = avisosDoDono.get(String(req.query.aviso || ''));
  const link = fotosReais.linkAtual(lead);
  res.type('html').send(paginaFotosDono.paginaFotosDono(lead, {
    token: String(req.query.t), expira: link.expira, gbp: gbp.configurado(), mensagem: a && a.leadId === lead.id ? a : null
  }));
});
app.post('/p/:slug/fotos/enviar', donoLimiter, (req, res, next) => {
  const lead = linkDoDono(req, res, true);
  if (!lead) return;
  if (!mesmaOrigem(req)) return res.status(403).json({ error: 'Envie as fotos pela página do link.' });
  if (String(req.query.autorizo || '') !== '1') return res.status(400).json({ error: 'Marque a autorização para enviar.' });
  let nome = '';
  try { nome = decodeURIComponent(String(req.get('x-fotos-nome') || '')).replace(/\s+/g, ' ').trim(); } catch (e) { nome = ''; }
  if (nome.length < 2 || nome.length > 80) return res.status(400).json({ error: 'Escreva o seu nome.' });
  const limite = fotosReais.limiteDoDono(lead);
  if (limite) return res.status(429).json({ error: limite });
  res.locals.dono = { lead, nome };
  next();
}, receberFotoReal, async (req, res) => {
  const { lead, nome } = res.locals.dono;
  try {
    const f = await fotosReais.adicionar(lead, Buffer.isBuffer(req.body) ? req.body : null, req.get('content-type'),
      { origem: 'dono', autorizacao: { pessoas: req.query.pessoas === '1', nome } });
    res.json({ foto: { id: f.id, status: f.status } });
  } catch (e) { erroDaFoto(res, e, 'envio do dono'); }
});
app.get('/p/:slug/fotos/lista', previaLimiter, (req, res) => {
  const lead = linkDoDono(req, res, true);
  if (lead) res.json({ fotos: fotosReais.doDono(lead) });
});
app.get('/p/:slug/fotos/f/:foto', previaLimiter, (req, res) => {
  const lead = linkDoDono(req, res, true);
  if (!lead) return;
  const foto = String(req.params.foto);
  const arq = fotosReais.doDono(lead).some(f => f.id === foto) ? fotosReais.arquivo(lead.id, foto, '480.webp') : '';
  if (!arq) return res.status(404).end();
  res.type('image/webp').sendFile(arq);
});
// Perfil da Empresa no Google: vai para o login do Google (src/gbp.js) e volta em /oauth/gbp/retorno
app.get('/p/:slug/fotos/gbp', previaLimiter, (req, res) => {
  const lead = linkDoDono(req, res, false);
  if (!lead) return;
  const token = String(req.query.t);
  if (!gbp.configurado()) return voltarAoDono(res, lead, token, { tipo: 'erro', texto: 'A importação do Perfil da Empresa não está ligada. Envie as fotos por esta página.' });
  try {
    res.redirect(303, gbp.inicio(lead, token));
  } catch (e) {
    voltarAoDono(res, lead, token, { tipo: 'erro', texto: e.status ? e.message : 'Não deu para conectar agora. Tente de novo em alguns minutos.' });
  }
});
app.get('/oauth/gbp/retorno', previaLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  const q = (k) => (typeof req.query[k] === 'string' ? req.query[k] : '');
  const r = await gbp.retorno({ code: q('code'), state: q('state'), error: q('error') });
  if (!r.lead || !r.lead.previa || !r.lead.previa.slug) {
    return res.status(400).type('html').send(paginaFotosDono.paginaLinkInvalido(null, true, 'A conexão com o Google venceu. Volte ao link que você recebeu e tente de novo.'));
  }
  voltarAoDono(res, r.lead, r.tokenDoLink, r.mensagem);
});

// Versão oficial do agendamento das barbearias e dos consultórios (página do cliente e painel do dono, com senha)
app.use('/s', agendaRotas.criar({ csp: CSP_PREVIA, leads }));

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
    iaLimiteMes: op.limiteMes,
    iaModeloSite: ia.modeloSite(),
    previaLigada: s.previaLigada !== false,
    aprovarAntes: previa.aprovarAntes(),
    sitesPorDia: previa.sitesPorDia(),
    // Sites corrigidos ou refeitos por dia pelo robô (a escolha; vale no máximo metade dos sites por dia)
    refazerPorDia: previa.refazerPorDiaEscolhido(),
    refazerPorDiaValendo: previa.refazerPorDia(),
    // Fotos do Google mostradas nos sites por dia (cada foto mostrada custa; 0 desliga as fotos do Google nos sites)
    googleFotosPorDia: fotosGoogle.fotosPorDia(),
    // A metodologia nova de qualidade em todos os sites (desligada até você aprovar o teste) e as rodadas de correção
    metodologiaNova: ciclo.opcoes().metodologiaNova,
    rodadasQualidade: ciclo.opcoes().rodadas
  };
}

app.get('/api/config', (req, res) => {
  res.json({
    segments: SEGMENTS,
    segmentosAntigos: ANTIGOS, // não são mais buscados; só para mostrar e filtrar as empresas que ficaram
    statuses: leads.STATUSES,
    settings: settings(),
    states: cities.states(),
    googleConfigured: google.isConfigured(),
    googleFotos: { porDiaMax: fotosGoogle.FOTOS_POR_DIA_MAX, padrao: fotosGoogle.FOTOS_POR_DIA_PADRAO, hoje: fotosGoogle.usoDoDia(), mes: fotosGoogle.usoDoMes() },
    ia: { configurada: ia.configurada(), modelos: iaRegras.MODELOS, instrucoesPadrao: iaRegras.INSTRUCOES_PADRAO, limiteDia: ia.LIMITE_DIA },
    previa: { configurada: previa.configurada(), base: previa.base(), navegador: qa.disponivel(), sitesPorDiaMax: previa.SITES_POR_DIA_MAX, refazerPorDiaMax: previa.REFAZER_POR_DIA_MAX, modeloSitePadrao: ia.MODELO_SITE_PADRAO, rodadasMax: ciclo.RODADAS_MAX, focos: Object.fromEntries(Object.entries(ciclo.NOMES_ACAO)) },
    volume: { ...volume.atual(), aviso: volume.aviso(volume.atual()) }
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
  if (b.iaModeloSite !== undefined && !iaRegras.MODELOS.some(m => m.id === b.iaModeloSite)) return res.status(400).json({ error: 'Modelo da IA dos sites inválido.' });
  let sitesPorDia;
  if (b.sitesPorDia !== undefined) {
    sitesPorDia = Math.round(Number(b.sitesPorDia));
    if (!(sitesPorDia >= 1 && sitesPorDia <= previa.SITES_POR_DIA_MAX)) return res.status(400).json({ error: `Sites por dia vai de 1 a ${previa.SITES_POR_DIA_MAX}.` });
  }
  let refazerPorDia;
  if (b.refazerPorDia !== undefined) {
    refazerPorDia = Math.round(Number(b.refazerPorDia));
    if (!(refazerPorDia >= 1 && refazerPorDia <= previa.REFAZER_POR_DIA_MAX)) return res.status(400).json({ error: `Sites corrigidos ou refeitos por dia vai de 1 a ${previa.REFAZER_POR_DIA_MAX}.` });
  }
  let rodadasQualidade;
  if (b.rodadasQualidade !== undefined) {
    rodadasQualidade = Math.round(Number(b.rodadasQualidade));
    if (!(rodadasQualidade >= 1 && rodadasQualidade <= ciclo.RODADAS_MAX)) return res.status(400).json({ error: `As rodadas de correção vão de 1 a ${ciclo.RODADAS_MAX}.` });
  }
  let googleFotosPorDia;
  if (b.googleFotosPorDia !== undefined) {
    googleFotosPorDia = Math.round(Number(b.googleFotosPorDia));
    if (!(googleFotosPorDia >= 0 && googleFotosPorDia <= fotosGoogle.FOTOS_POR_DIA_MAX)) return res.status(400).json({ error: `Fotos do Google por dia vai de 0 a ${fotosGoogle.FOTOS_POR_DIA_MAX.toLocaleString('pt-BR')}.` });
  }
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
  if (typeof b.previaLigada === 'boolean') cur.previaLigada = b.previaLigada;
  if (b.iaModeloSite !== undefined) cur.iaModeloSite = b.iaModeloSite;
  if (sitesPorDia !== undefined) cur.sitesPorDia = sitesPorDia;
  if (refazerPorDia !== undefined) cur.refazerPorDia = refazerPorDia;
  if (typeof b.aprovarAntes === 'boolean') cur.aprovarAntes = b.aprovarAntes;
  if (typeof b.metodologiaNova === 'boolean') cur.metodologiaNova = b.metodologiaNova;
  if (rodadasQualidade !== undefined) cur.rodadasQualidade = rodadasQualidade;
  if (googleFotosPorDia !== undefined) cur.googleFotosPorDia = googleFotosPorDia;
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
  if (!lead) return null;
  const raw = leads.find(id);
  return { ...lead, ia: undefined, iaErro: undefined, aprovacao: undefined, previa: previa.info(raw), mensagemIA: mensagemIA(raw), aprovada: previa.aprovada(raw), oficial: oficialDe(raw) };
}

// ─── Versão oficial do agendamento (barbearias e consultórios que fecharam) ───
/** Barbearias e consultórios de odontologia com o site novo (o consultório ativa com o responsável técnico e o CRO). */
const temVersaoOficial = (lead) => ['barbearia', 'odontologia'].includes(pj.segmentoDe(lead).site);
const ehConsultorio = (lead) => pj.segmentoDe(lead).site === 'odontologia';
/** Os textos da ficha que citam a empresa (barbearia: os de sempre). */
const OFICIAL_TXT = {
  barbearia: {
    log: '[barbearias]', jaAtivada: 'A versão oficial desta barbearia já está ativada.', naoAtivada: 'A versão oficial desta barbearia não está ativada.',
    naoApagar: 'Esta barbearia tem a versão oficial do agendamento ativada: ela não pode ser apagada.'
  },
  odontologia: {
    log: '[consultorios]', jaAtivada: 'A versão oficial deste consultório já está ativada.', naoAtivada: 'A versão oficial deste consultório não está ativada.',
    naoApagar: 'Este consultório tem a versão oficial do agendamento ativada: ele não pode ser apagado.'
  }
};
const oficialTxt = (lead) => OFICIAL_TXT[agendaContas.doLead(lead).NICHO];
/** O que falta para ativar (vazio = pode ativar). */
function motivosParaNaoAtivar(lead) {
  const m = [];
  if (!agendaExemplo.temAgenda(lead) || !temVersaoOficial(lead)) m.push('Só barbearias e consultórios de odontologia com o site novo têm a versão oficial do agendamento.');
  if (!previa.configurada()) m.push('Falta o endereço público do sistema (PREVIA_URL ou o domínio do Railway): sem ele, os links do agendamento não funcionam.');
  if (!volume.atual().persistente) m.push('Crie o volume do Railway antes: sem ele, os agendamentos sumiriam a cada publicação.');
  return m;
}
/** O quadro "Versão oficial" da ficha. */
function oficialDe(lead) {
  if (!lead) return null;
  const codigo = lead.oficial && lead.oficial.codigo;
  if (codigo) {
    const r = agendaContas.doLead(lead).resumo(codigo, { base: previa.base() });
    if (r) return r;
  }
  if (!pj.segmentoDe(lead).agenda || !temVersaoOficial(lead)) return null;
  const motivos = motivosParaNaoAtivar(lead);
  return { existe: false, ...(ehConsultorio(lead) ? { nicho: 'odontologia' } : {}), podeAtivar: motivos.length === 0, motivos };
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
    await previa.prepararTudo(lead, { nova: req.body?.nova === true, motivo: 'manual' });
    res.json(fichaCompleta(lead.id)); // com o site sendo montado, a tela acompanha pela etapa
  } catch (e) {
    res.status(STATUS_IA[e.tipo] || 500).json({ error: e.message, tipo: e.tipo || null });
  }
});

// Monta (ou refaz) o site desta empresa, em segundo plano. Ao refazer, o link continua o mesmo.
app.post('/api/leads/:id/previa', iaLimiter, async (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  if (!previa.configurada()) return res.status(503).json({ error: 'Falta o endereço público do sistema para os links dos sites (PREVIA_URL). Veja o README.' });
  try {
    // Com a metodologia nova ligada, o site de agora fica guardado e só sai se o novo ficar melhor
    const montagem = previa.refazer(lead, { motivo: 'manual' });
    // Erros na hora (chave, limite do dia) aparecem já; a montagem segue sozinha (a tela acompanha)
    await Promise.race([montagem, new Promise(r => setTimeout(r, 300))]);
    montagem.catch(e => console.error('[site]', lead.id, e.message));
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(STATUS_IA[e.tipo] || e.status || 500).json({ error: e.message, tipo: e.tipo || null });
  }
});

// Aba Aprovar: sites montando, esperando aprovação e aprovados esperando o envio
app.get('/api/aprovar', (req, res) => res.json(autosend.painelAprovar()));

// Prepara (monta) o site da próxima empresa da fila que ainda não tem, mesmo com o robô desligado. Passa as que não deram
// para montar (cada uma tem o seu Tentar de novo) e os separados ("Não chegaram ao padrão": cada um tem o seu Refazer site)
app.post('/api/aprovar/preparar', iaLimiter, async (req, res) => {
  const fila = autosend.queue();
  const falhou = (l) => previa.ligada() && Boolean(l.previaFalha) && !autosend.preparada(l);
  const lead = fila.find(l => !autosend.preparada(l) && !previa.montando(l) && !previa.desativada(l) && !falhou(l) && !previa.separado(l));
  if (!lead) {
    return res.status(409).json({ error: fila.some(falhou)
      ? 'As empresas que faltam na fila não deram para montar: veja o motivo nos cartões abaixo e clique em Tentar de novo.'
      : 'Todas as empresas da fila já estão preparadas (ou a fila está vazia).' });
  }
  try {
    const p = previa.ligada() ? previa.preparar(lead, { motivo: 'manual' }) : ia.preparar(lead, { motivo: 'manual' });
    await Promise.race([p, new Promise(r => setTimeout(r, 300))]);
    p.catch(e => console.error('[preparar]', lead.id, e.message));
    res.json({ empresa: { id: lead.id, name: lead.name }, ...autosend.painelAprovar() });
  } catch (e) {
    res.status(STATUS_IA[e.tipo] || e.status || 500).json({ error: e.message, tipo: e.tipo || null });
  }
});

// Relatório da qualidade dos sites (o que ainda segura as notas): os dados e o texto para copiar
app.get('/api/qualidade/relatorio', (req, res) => res.json(previa.relatorioQualidade()));
// O freio de qualidade: Continuar (a contagem dos sites novos recomeça daqui)
app.post('/api/qualidade/continuar', (req, res) => {
  previa.liberarFreio();
  res.json(autosend.painelAprovar());
});

// Capturas da conferência no navegador
app.get('/api/leads/:id/previa/captura/:nome', (req, res) => {
  const f = previa.arquivoCaptura(leads.find(req.params.id), req.params.nome);
  if (!f) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  res.type('image/jpeg').sendFile(f);
});

// Metodologia nova de qualidade (src/site/ciclo.js): Avaliar e corrigir, as correções focadas e Reavaliar. Em segundo
// plano, na fila da montagem (a tela acompanha pela etapa). Não vale para sites já enviados.
app.post('/api/leads/:id/qualidade/:acao', iaLimiter, async (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  if (!ciclo.ACOES.includes(req.params.acao)) return res.status(400).json({ error: 'Ação desconhecida.' });
  try {
    const p = previa.qualidade(lead, { acao: req.params.acao, origem: 'manual' });
    await Promise.race([p, new Promise(r => setTimeout(r, 300))]);
    p.catch(e => console.error('[qualidade]', lead.id, e.message));
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(STATUS_IA[e.tipo] || e.status || 500).json({ error: e.message, tipo: e.tipo || null });
  }
});
// As versões do site (os ciclos, as notas, as correções e as capturas de cada versão)
app.get('/api/leads/:id/previa/versoes', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json(previa.versoes(lead));
});
app.get('/api/leads/:id/previa/versoes/:n/captura/:nome', (req, res) => {
  const f = previa.arquivoCapturaVersao(leads.find(req.params.id), Number(req.params.n), req.params.nome);
  if (!f) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=86400');
  res.type('image/jpeg').sendFile(f);
});

// Você aprova o site e a mensagem (o texto da tela vai como está)
app.post('/api/leads/:id/aprovar', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  try {
    previa.aprovar(lead, { mensagem: req.body?.mensagem });
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});
app.post('/api/leads/:id/desaprovar', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  previa.desaprovar(lead);
  res.json(fichaCompleta(lead.id));
});

// Pular: a empresa sai do envio automático (dá para voltar na ficha)
app.post('/api/leads/:id/pular', (req, res) => {
  const lead = leads.update(req.params.id, { autoSkip: true });
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  previa.desaprovar(lead);
  if (lead.previa) previa.evento(lead, 'pulado', 'Fora do envio automático.');
  res.json(fichaCompleta(lead.id));
});

app.post('/api/leads/:id/previa/:acao(desativar|reativar|validar)', async (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  try {
    if (req.params.acao === 'desativar') previa.desativar(lead);
    else if (req.params.acao === 'reativar') previa.reativar(lead);
    else {
      if (!lead.previa) return res.status(404).json({ error: 'Esta empresa não tem site.' });
      const v = await previa.revalidar(lead);
      if (!v.ok) return res.status(502).json({ error: v.erro, ficha: fichaCompleta(lead.id) });
    }
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Padrão de qualidade da odontologia (src/site/padrao.js): o site desta empresa vira a referência da revisão dos
// próximos sites. O site é conferido e capturado de novo em segundo plano (a ficha acompanha).
app.post('/api/leads/:id/padrao', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  try {
    previa.marcarPadrao(lead).catch(e => console.error('[padrão]', lead.id, e.message));
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});
app.post('/api/leads/:id/padrao/tirar', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  try {
    previa.tirarPadrao(lead);
    res.json(fichaCompleta(lead.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// O site em modo oficial (.zip) para publicar no domínio definitivo da empresa. Site com as fotos reais sem nenhuma
// foto autorizada pela empresa: erro 409 com o código sem_fotos, até a sua confirmação (?semFotos=1)
app.get('/api/leads/:id/previa/exportar.zip', async (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  try {
    const r = await previa.exportar(lead, { semFotos: req.query.semFotos === '1' });
    res.set('Content-Type', 'application/zip');
    res.set('Content-Disposition', `attachment; filename="${r.nome}"`);
    res.send(r.zip);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message, ...(e.codigo ? { codigo: e.codigo } : {}) });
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
    res.json({ empresa: { id: lead.id || null, name: lead.name, ficticia: !lead.id }, ...r, gasto: ia.gasto() }); // montando: o site vai para Aprovar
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

// Dados da empresa: .zip com a ficha em texto e em JSON (as fotos do Google não vão: a regra do Google não permite)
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
  res.type('text/plain; charset=utf-8').send(kit.fichaTexto(lead));
});

// Você abriu o WhatsApp da empresa pelo sistema: ela sai do envio automático
app.post('/api/leads/:id/whatsapp-aberto', (req, res) => {
  const lead = leads.markWhatsappOpened(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json({ ok: true });
});

app.delete('/api/leads/:id', async (req, res) => {
  const lead = leads.find(req.params.id);
  if (lead && lead.oficial && lead.oficial.codigo) return res.status(409).json({ error: oficialTxt(lead).naoApagar });
  if (!leads.remove(req.params.id)) return res.status(404).json({ error: 'Empresa não encontrada.' });
  // As fotos autorizadas da empresa saem junto (arquivos e registros)
  await fotosReais.apagarDaEmpresa(req.params.id).catch(e => console.error('[fotos-reais] apagar com a empresa:', e.code || e.message));
  res.json({ ok: true });
});

app.get('/api/leads/:id/oficial', (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json(oficialDe(lead));
});

// Ativa: cria a conta (agenda fechada para clientes) e mostra a senha inicial do dono uma vez só.
// Consultório: { consultorio: { responsavel, cro, especialidades?, formacao?, texto? } } (o responsável técnico e o CRO são obrigatórios).
app.post('/api/leads/:id/oficial/ativar', async (req, res) => {
  const lead = leads.find(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  const T = oficialTxt(lead);
  if (lead.oficial && lead.oficial.codigo) return res.status(409).json({ error: T.jaAtivada });
  const motivos = motivosParaNaoAtivar(lead);
  if (motivos.length) return res.status(400).json({ error: motivos[0], motivos });
  let consultorio = null;
  if (ehConsultorio(lead)) {
    const x = agendaContas.dadosDoConsultorio(req.body && req.body.consultorio);
    if (!x.ok) return res.status(400).json({ error: x.erros[0], erros: x.erros, campos: x.campos });
    consultorio = x.dados;
  }
  try {
    const r = await storage.withLock(`ativar:${lead.id}`, async () => {
      if (lead.oficial && lead.oficial.codigo) return null;
      const x = await agendaContas.doLead(lead).ativar(lead, consultorio ? { consultorio } : {});
      lead.oficial = { codigo: x.conta.codigo, ativadaEm: x.conta.criadaEm };
      storage.save('leads');
      try { storage.flush(); } catch (e) { console.error(`${T.log} a ficha grava em seguida:`, e.message); }
      return x;
    });
    if (!r) return res.status(409).json({ error: T.jaAtivada });
    res.json({ ficha: fichaCompleta(lead.id), senha: r.senha });
  } catch (e) {
    console.error(`${T.log} ativação falhou:`, e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não foi possível ativar agora. Nada foi criado: tente de novo.', ...(e.campos ? { erros: e.erros, campos: e.campos } : {}) });
  }
});

/** A empresa com a versão oficial ativada e as contas dela (barbearias ou consultórios): { lead, k } ou null (já respondeu). */
function contaDoLead(req, res) {
  const lead = leads.find(req.params.id);
  if (!lead) { res.status(404).json({ error: 'Empresa não encontrada.' }); return null; }
  const k = agendaContas.doLead(lead);
  if (!lead.oficial || !lead.oficial.codigo || !k.conta(lead.oficial.codigo)) {
    if (lead.oficial && lead.oficial.codigo && k.danificada(lead.oficial.codigo) && req.params.acao === 'restaurar') return { lead, k };
    res.status(404).json({ error: oficialTxt(lead).naoAtivada });
    return null;
  }
  return { lead, k };
}
app.post('/api/leads/:id/oficial/:acao(senha|abrir|fechar|suspender|reativar|restaurar|visual)', async (req, res) => {
  const achou = contaDoLead(req, res);
  if (!achou) return;
  const { lead, k } = achou;
  const codigo = lead.oficial.codigo;
  try {
    const acao = req.params.acao;
    let senha;
    if (acao === 'senha') senha = await k.novaSenha(codigo);
    else if (acao === 'abrir' || acao === 'fechar') {
      const x = await k.abrirAgenda(codigo, acao === 'abrir', 'gbl');
      if (!x.ok) return res.status(422).json({ error: `Antes de abrir: ${x.erros.join(' ')}`, ficha: fichaCompleta(lead.id) });
    } else if (acao === 'suspender' || acao === 'reativar') await k.definirSituacao(codigo, acao === 'suspender' ? 'suspensa' : 'ativa');
    else if (acao === 'restaurar') {
      const x = await k.restaurar(codigo);
      if (!x.ok) return res.status(409).json({ error: x.erro, ficha: fichaCompleta(lead.id) });
    } else if (acao === 'visual') await k.atualizarVisual(codigo, lead);
    res.json({ ficha: fichaCompleta(lead.id), ...(senha ? { senha } : {}) });
  } catch (e) {
    console.error(OFICIAL_TXT[k.NICHO].log, req.params.acao, e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não foi possível salvar agora. Nada foi alterado: tente de novo.' });
  }
});
app.put('/api/leads/:id/oficial', async (req, res) => {
  const achou = contaDoLead(req, res);
  if (!achou) return;
  const { lead, k } = achou;
  try {
    const x = await k.definirSite(lead.oficial.codigo, req.body && req.body.siteUrl);
    if (!x.ok) return res.status(400).json({ error: x.erro });
    res.json({ ficha: fichaCompleta(lead.id) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não foi possível salvar agora. Nada foi alterado: tente de novo.' });
  }
});
// Consultório: responsável técnico, CRO e os textos opcionais (especialidades, formação, apresentação) depois de ativar
app.put('/api/leads/:id/oficial/consultorio', async (req, res) => {
  const achou = contaDoLead(req, res);
  if (!achou) return;
  const { lead, k } = achou;
  if (k.NICHO !== 'odontologia') return res.status(400).json({ error: 'Só consultórios de odontologia têm esses dados.' });
  try {
    const x = await k.definirConsultorio(lead.oficial.codigo, req.body && req.body.consultorio);
    if (!x.ok) return res.status(400).json({ error: x.erros[0], erros: x.erros, campos: x.campos });
    res.json({ ficha: fichaCompleta(lead.id) });
  } catch (e) {
    console.error('[consultorios] dados do consultório:', e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não foi possível salvar agora. Nada foi alterado: tente de novo.' });
  }
});

// Consultório: fotos autorizadas pelo consultório (retratos e fotos do consultório), só para o site oficial (.zip).
// A imagem vem pura no corpo (Content-Type image/jpeg ou image/png, até 12 MB); os dados, no endereço:
// tipo=retrato&quem=rt|p:<id> ou tipo=consultorio&local=recepcao|sala|equipamentos|fachada|ambiente, alt (opcional)
// e autorizado=1 (a GBL confirma a autorização do consultório e das pessoas da foto). Arquivos: src/agenda/fotos-consultorio.js.
const fotosConsultorio = require('./src/agenda/fotos-consultorio');
const corpoDaFoto = express.raw({ type: () => true, limit: fotosConsultorio.MAX_BYTES });
const SO_CONSULTORIO = 'Só consultórios de odontologia têm fotos autorizadas.';
/** Antes de receber a imagem: a conta, o nicho, a autorização e os dados da foto (nada é lido se algo faltar). */
function conferirEnvioDeFoto(req, res, next) {
  const achou = contaDoLead(req, res);
  if (!achou) return;
  if (achou.k.NICHO !== 'odontologia') return res.status(400).json({ error: SO_CONSULTORIO });
  if (String(req.query.autorizado || '') !== '1') {
    return res.status(400).json({ error: 'Marque a autorização: o consultório autorizou o uso da foto no site oficial, e as pessoas que aparecem nela também.' });
  }
  const q = (k) => String(req.query[k] || '');
  const dados = { tipo: q('tipo'), quem: q('quem'), local: q('local'), alt: q('alt') };
  const x = achou.k.dadosDaFoto(achou.lead.oficial.codigo, dados);
  if (!x.ok) return res.status(x.status || 400).json({ error: x.erro });
  res.locals.envio = { ...achou, dados };
  next();
}
function receberFoto(req, res, next) {
  corpoDaFoto(req, res, (e) => {
    if (e && e.type === 'entity.too.large') return res.status(413).json({ error: 'A foto passa de 12 MB. Envie uma versão menor.' });
    if (e) return res.status(400).json({ error: 'A foto não chegou inteira. Tente de novo.' });
    next();
  });
}
app.post('/api/leads/:id/oficial/fotos', conferirEnvioDeFoto, receberFoto, async (req, res) => {
  const { lead, k, dados } = res.locals.envio;
  const codigo = lead.oficial.codigo;
  let preparada = null;
  try {
    preparada = await fotosConsultorio.preparar(codigo, Buffer.isBuffer(req.body) ? req.body : null, req.get('content-type'));
    const r = await k.adicionarFoto(codigo, dados, preparada);
    if (!r.ok) {
      await fotosConsultorio.apagar(codigo, preparada.id);
      return res.status(r.status || 400).json({ error: r.erro, ficha: fichaCompleta(lead.id) });
    }
    for (const antiga of r.apagar) await fotosConsultorio.apagar(codigo, antiga);
    res.json({ ficha: fichaCompleta(lead.id), foto: { id: r.foto.id } });
  } catch (e) {
    if (preparada) await fotosConsultorio.apagar(codigo, preparada.id).catch(() => {});
    if (!e.status) console.error('[consultorios] foto não registrada:', e.code || e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não foi possível salvar a foto agora. Nada foi alterado: tente de novo.' });
  }
});
// Miniatura para a ficha (só com login; nunca em cache compartilhado)
app.get('/api/leads/:id/oficial/fotos/:foto/:w(480|800|1200)', (req, res) => {
  const achou = contaDoLead(req, res);
  if (!achou) return;
  const codigo = achou.lead.oficial.codigo;
  const c = achou.k.NICHO === 'odontologia' ? achou.k.conta(codigo) : null;
  const arq = c && (c.fotos || []).some(f => f.id === req.params.foto) ? fotosConsultorio.arquivo(codigo, req.params.foto, Number(req.params.w)) : '';
  if (!arq) return res.status(404).json({ error: 'Foto não encontrada.' });
  res.set('Cache-Control', 'private, no-store');
  res.type('image/jpeg').sendFile(arq);
});
// Remover: tira do site oficial e apaga os arquivos
app.delete('/api/leads/:id/oficial/fotos/:foto', async (req, res) => {
  const achou = contaDoLead(req, res);
  if (!achou) return;
  const { lead, k } = achou;
  if (k.NICHO !== 'odontologia') return res.status(400).json({ error: SO_CONSULTORIO });
  try {
    const r = await k.removerFoto(lead.oficial.codigo, String(req.params.foto));
    if (!r.ok) return res.status(r.status || 400).json({ error: r.erro, ficha: fichaCompleta(lead.id) });
    await fotosConsultorio.apagar(lead.oficial.codigo, r.foto.id);
    res.json({ ficha: fichaCompleta(lead.id) });
  } catch (e) {
    if (!e.status) console.error('[consultorios] foto não removida:', e.code || e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não foi possível remover agora. Nada foi alterado: tente de novo.' });
  }
});

// ─── Fotos autorizadas pela empresa (todos os nichos): a ficha da empresa ─────────────────────────────────────
// Você envia fotos que a empresa autorizou (a foto pura no corpo, até 20 MB; autorizado=1 e pessoas=1 no endereço),
// cria o link para o dono mandar as dele (ou importar do Perfil da Empresa), revisa a análise de cada foto (categoria,
// função na página, texto alternativo), aprova, recusa ou remove. Arquivos e regras: src/fotos-reais.js.
function empresaDasFotos(req, res) {
  const lead = leads.find(req.params.id);
  if (!lead) res.status(404).json({ error: 'Empresa não encontrada.' });
  return lead || null;
}
function fotosReaisDaFicha(lead) {
  const slug = lead.previa && lead.previa.slug;
  const link = fotosReais.linkAtual(lead);
  return {
    ...fotosReais.listar(lead),
    categorias: regrasFotos.CATEGORIAS,
    funcoes: Object.fromEntries(regrasFotos.funcoesDo(lead.segment).map(f => [f, regrasFotos.FUNCOES[f]])),
    autorizacao: { gbl: fotosReais.AUTORIZACAO.gbl, pessoas: fotosReais.AUTORIZACAO.pessoas },
    podeLink: Boolean(slug && previa.base()),
    link: link && slug && previa.base() ? { expira: link.expira, url: `${previa.base()}/p/${slug}/fotos?t=${link.token}` } : null,
    gbp: gbp.configurado(),
    // As fotos no site: quantas ele usa, as novas que ainda não usa e o robô que refaz com elas
    site: previa.infoFotos(lead)
  };
}
app.get('/api/leads/:id/fotos-reais', (req, res) => {
  const lead = empresaDasFotos(req, res);
  if (lead) res.json(fotosReaisDaFicha(lead));
});
app.post('/api/leads/:id/fotos-reais', (req, res, next) => {
  const lead = empresaDasFotos(req, res);
  if (!lead) return;
  if (String(req.query.autorizado || '') !== '1') return res.status(400).json({ error: 'Marque a autorização: a empresa autorizou o uso destas fotos no site.' });
  res.locals.lead = lead;
  next();
}, receberFotoReal, async (req, res) => {
  try {
    const foto = await fotosReais.adicionar(res.locals.lead, Buffer.isBuffer(req.body) ? req.body : null, req.get('content-type'),
      { origem: 'painel', autorizacao: { pessoas: req.query.pessoas === '1' } });
    res.json({ foto });
  } catch (e) { erroDaFoto(res, e, 'envio do painel'); }
});
app.get('/api/leads/:id/fotos-reais/:foto/:arquivo', (req, res) => {
  const arq = fotosReais.arquivo(String(req.params.id), String(req.params.foto), String(req.params.arquivo));
  if (!arq) return res.status(404).json({ error: 'Foto não encontrada.' });
  const ext = path.extname(arq).slice(1);
  res.set('Cache-Control', 'private, no-store');
  res.type(ext === 'jpg' ? 'image/jpeg' : `image/${ext}`).sendFile(arq);
});
app.put('/api/leads/:id/fotos-reais/:foto', (req, res) => {
  const lead = empresaDasFotos(req, res);
  if (!lead) return;
  const b = req.body || {};
  const m = {};
  for (const k of ['categoria', 'funcao', 'alt']) if (typeof b[k] === 'string') m[k] = b[k];
  if (typeof b.status === 'string') m.status = b.status;
  if (b.pessoas === true) m.pessoas = true;
  try {
    res.json({ foto: fotosReais.atualizar(lead, String(req.params.foto), m) });
  } catch (e) {
    if (!e.status) console.error('[fotos-reais] mudança:', e.code || e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não deu para salvar agora. Nada foi alterado.' });
  }
});
app.post('/api/leads/:id/fotos-reais/:foto/analisar', iaLimiter, (req, res) => {
  const lead = empresaDasFotos(req, res);
  if (!lead) return;
  try {
    res.json({ foto: fotosReais.analisarDeNovo(lead, String(req.params.foto)) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não deu para pedir a análise agora.' });
  }
});
app.delete('/api/leads/:id/fotos-reais/:foto', async (req, res) => {
  const lead = empresaDasFotos(req, res);
  if (!lead) return;
  try {
    await fotosReais.remover(lead, String(req.params.foto));
    res.json({ ok: true });
  } catch (e) {
    if (!e.status) console.error('[fotos-reais] remover:', e.code || e.message);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não deu para remover agora. Tente de novo.' });
  }
});
// O link para o dono mandar as fotos (o anterior deixa de valer) e o cancelamento
app.post('/api/leads/:id/fotos-link', (req, res) => {
  const lead = empresaDasFotos(req, res);
  if (!lead) return;
  if (!(lead.previa && lead.previa.slug)) return res.status(409).json({ error: 'A empresa ainda não tem o site de demonstração: o link do dono usa o endereço do site.' });
  if (!previa.base()) return res.status(409).json({ error: 'Falta o endereço público do sistema (PREVIA_URL ou o domínio da Railway): sem ele, o link não abre.' });
  fotosReais.criarLink(lead);
  res.json(fotosReaisDaFicha(lead));
});
app.delete('/api/leads/:id/fotos-link', (req, res) => {
  const lead = empresaDasFotos(req, res);
  if (!lead) return;
  fotosReais.cancelarLink(lead);
  res.json(fotosReaisDaFicha(lead));
});

app.post('/api/leads/:id/refresh', async (req, res) => {
  try {
    await google.refresh(req.params.id);
    res.json(leads.full(req.params.id));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ─── Fotos do Google da empresa, ao vivo (ficha da empresa: "Ver fotos do Google") ─────────────────────────────
// A lista vem do Google na hora (sem custo) e nada fica guardado; cada foto mostrada conta no limite do dia. A chave
// não vai para o navegador: ele recebe só o endereço da foto no Google.
app.get('/api/leads/:id/fotos-google', async (req, res) => {
  const lead = leads.full(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Empresa não encontrada.' });
  const limite = { porDia: fotosGoogle.fotosPorDia(), hoje: fotosGoogle.usoDoDia().fotos };
  if (!fotosGoogle.configurado()) return res.json({ configurado: false, fotos: [], limite });
  const lista = await fotosGoogle.vivo(lead.placeId);
  if (!lista) return res.status(502).json({ error: 'O Google não mandou a lista de fotos agora. Tente de novo em instantes.' });
  res.set('Cache-Control', 'no-store');
  res.json({
    configurado: true, limite,
    fotos: fotosVivo.daLista(lista, lead).map((f, j) => ({ ...f, autores: lista.fotos[j].autores, denunciar: lista.fotos[j].denunciar, maps: lista.fotos[j].maps }))
  });
});
app.get('/api/leads/:id/fotos-google/:j', async (req, res) => {
  const lead = leads.full(req.params.id);
  const j = Number(req.params.j);
  if (!lead || !Number.isInteger(j) || j < 0 || j >= fotosGoogle.MAX_FOTOS) return res.status(404).end();
  if (!fotosGoogle.dentroDoLimite()) return res.status(429).json({ error: 'O limite de fotos do Google de hoje acabou (Configurações).' });
  const r = await fotosGoogle.midia(lead.placeId, j, Number(req.query.w) || 800);
  if (!r.uri) return res.status(r.status === 429 ? 429 : 404).json({ error: r.erro || 'Foto indisponível.' });
  res.set('Cache-Control', `private, max-age=${fotosGoogle.CACHE_ENDERECO_S}`);
  res.set('Referrer-Policy', 'no-referrer');
  res.redirect(302, r.uri);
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
    ia: ia.gasto(),
    aprovar: contagemAprovar(),
    pronto: prontoParaEnviar()
  };
}
/** O que precisa estar certo antes do primeiro envio real (a lista "Pronto para enviar" do painel). */
function prontoParaEnviar() {
  const v = volume.atual();
  return {
    whatsapp: whatsapp.status().status === 'connected',
    nome: !messages.missingSenderName(storage.read('settings', {})),
    ia: ia.configurada(),
    endereco: previa.configurada(),
    siteNaMensagem: previa.ligada(),
    volume: v.persistente,
    volumeAviso: volume.aviso(v),
    volumePasta: v.pasta,
    railway: v.railway,
    navegador: qa.disponivel(),
    aprovarAntes: previa.aprovarAntes()
  };
}
function contagemAprovar() {
  const p = autosend.painelAprovar();
  return { aguardando: p.aguardando.length, aprovadas: p.aprovadas.length, montando: p.montando.length, falhas: p.falhas.length, separados: p.separados.length, freio: Boolean(p.freio),
    aprovarAntes: p.aprovarAntes, sitesHoje: p.sitesHoje, sitesPorDia: p.sitesPorDia };
}

app.get('/api/autosend', (req, res) => res.json(autosendPayload()));
app.put('/api/autosend', (req, res) => {
  const b = req.body || {};
  if (b.enabled === true) {
    const v = volume.atual();
    if (!v.persistente) return res.status(400).json({ error: volume.aviso(v) });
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
  app.post('/api/test/wa/logged-out', (req, res) => res.json(whatsapp.fake.logoutFromPhone()));
  app.post('/api/test/wa/typing', (req, res) => { whatsapp.fake.digitandoMs = Number(req.body.ms) || 0; res.json({ ok: true }); });
  app.get('/api/test/wa/typing', (req, res) => res.json({ phone: whatsapp.fake.digitando }));
}
if (process.env.NODE_ENV === 'test') {
  // Testes: as próximas n gravações da agenda oficial falham (para conferir que nada é confirmado)
  app.post('/api/test/agenda/falhar', (req, res) => { agendaContas.falharGravacoes(Number(req.body && req.body.n) || 0); res.json({ ok: true }); });
  app.post('/api/test/agenda/esquecer', (req, res) => { agendaContas.esquecer(req.body && req.body.codigo); res.json({ ok: true }); });
}

app.use((err, req, res, next) => {
  console.error('[erro]', err);
  res.status(500).json({ error: 'Erro interno.' });
});

/** Apaga as empresas dos nichos antigos que nunca tiveram contato (com cópia em backup/). */
function apagarNichosAntigos() {
  try {
    const r = leads.apagarNichosAntigos({ aoApagar: (l) => {
      if (l.previa && l.previa.slug) fotosSite.apagar(l.previa.slug);
      fotosReais.apagarDaEmpresa(l.id).catch(() => {});
    } });
    if (r.apagadas) console.log(`[empresas] ${r.apagadas} empresa${r.apagadas === 1 ? '' : 's'} de nicho antigo (sem contato) apagada${r.apagadas === 1 ? '' : 's'}; cópia em ${path.relative(storage.DATA_DIR, r.copia)}`);
  } catch (e) {
    console.error('[empresas] não deu para apagar as empresas dos nichos antigos (nada foi apagado):', e.message);
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🔎 Prospecção de Sites rodando na porta ${PORT}`);
  if (!process.env.ADMIN_PASSWORD) console.warn('⚠️  Defina ADMIN_PASSWORD para conseguir entrar.');
  if (!google.isConfigured()) console.warn('⚠️  Defina GOOGLE_PLACES_API_KEY para buscar empresas no Google.');
  if (!ia.configurada()) console.warn('⚠️  Defina ANTHROPIC_API_KEY: sem ela, a IA não monta os sites nem escreve as mensagens, e o envio automático não liga.');
  const v = volume.atual();
  if (!v.persistente) console.warn(`⚠️  ${volume.aviso(v)}`);
  if (v.railway && !previa.configurada()) console.warn('⚠️  Gere um domínio no Railway (Settings → Networking) ou defina PREVIA_URL: sem endereço público, as mensagens saem sem o link do site.');
  apagarNichosAntigos(); // nicho que saiu da busca: apaga as empresas dele que nunca tiveram contato
  previa.iniciar();      // prévias antigas ganham o visual novo; montagens interrompidas viram erro
  previa.padraoAutomatico(); // odontologia: a primeira marcação do padrão de qualidade, pelo nome (em segundo plano)
  whatsapp.autoStart();  // reconecta se já leu o QR antes
  autosend.start();      // motor de envio (só envia se estiver ligado na tela)
});
