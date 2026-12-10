/**
 * Testes do motor de direção criativa (src/site/criativo), sem navegador, sem internet e sem IA de verdade (a IA é um
 * servidor falso aqui mesmo, que conta as chamadas; nada antes da parte 7 pode chamá-la):
 * 1. Motor e variedade: 20 clínicas fictícias montadas sem IA, uma depois da outra (cada uma entra nos sites recentes
 *    da seguinte): direções e primeiras dobras variadas, nenhuma combinação repetida, a direção é a primeira da lista
 *    curta, a página monta e a ordem das seções só nas regras que valem sempre (final por último, rodapé depois dele,
 *    cada seção com conteúdo uma vez, sem conteúdo fora, o agende nunca abre) e sem sorteio;
 * 2. A lista curta (sinais.js): sem sorteio, 3 ou 4 direções, clínica infantil e de alto padrão, uso recente (pesa,
 *    mas não proíbe), as fotos que cada direção pede e os motivos;
 * 3. Contraste: as paletas dos sites (claro, escuro e colorido), as de cada direção e paletas ruins de propósito, e as
 *    cores inválidas da IA consertadas no código;
 * 4. A conferência do DNA (dna.normalizar) sem chamar a IA, a direção de hoje (paraDirecao) e a trava (criativoDe);
 * 5. O estilo exclusivo (css-ia.conferir): endereços, @import, fontes, texto, position, o que esconde os selos, as
 *    etiquetas, o aviso, a barra, os dados legais e os botões, seletores, animações, faixas, tamanho e idempotência;
 * 6. A página das 12 clínicas do acervo (criativo-casos.js), na demonstração e na oficial: um h1, os selos das imagens
 *    ilustrativas, as etiquetas "exemplo", sem avaliações, as marcas da conferência, o CRO e só os tratamentos
 *    confirmados no oficial;
 * 6b. O .zip oficial de duas clínicas do motor novo: o criativo.css no lugar da base de sempre, as fontes da direção,
 *    nenhum arquivo faltando, só as imagens ilustrativas usadas, o responsável técnico e o estilo exclusivo no tema;
 * 7. A IA simulada (prompt.js e ia.projetarSiteV3): as instruções em cache, o pedido, o formato, a resposta normal e
 *    as respostas recusada, fora do formato e cortada (o site sai sem IA, com a primeira da lista curta, sem chamar a
 *    IA de novo).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
delete process.env.ANTHROPIC_BASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-motor-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9';
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const leads = require('../src/leads');
const pj = require('../src/site/projeto');
const temas = require('../src/site/temas');
const pagina = require('../src/site/pagina');
const F = require('../src/site/criativo/familias');
const D = require('../src/site/criativo/dna');
const fontes = require('../src/site/criativo/fontes');
const cores = require('../src/site/criativo/cores');
const cssIA = require('../src/site/criativo/css-ia');
const QE = require('../src/site/qa-estilo');
const sinais = require('../src/site/criativo/sinais');
const motor = require('../src/site/criativo/motor');
const pv3 = require('../src/site/criativo/prompt');
const A = require('../src/site/criativo/odontologia');
const KP = require('../src/site/criativo/pagina');
const od = require('../src/site/odontologia');
const fx = require('./fixtures/sites');
const ARTE = require('./fixtures/odontologia-arte.json');
const { CASOS, leadDe } = require('./fixtures/criativo-casos');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const lista = (xs, n = 6) => `${xs.slice(0, n).join(' | ')}${xs.length > n ? ` (+${xs.length - n})` : ''}`;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const perto = (a, b) => Math.abs(a - b) < 1e-6;
const AGORA = new Date('2026-12-06T15:00:00Z');

// ─── Leitura do HTML ──────────────────────────────────────────────────────────
const VAZIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
function arvore(html) {
  const els = [];
  const pilha = [];
  const corpo = html.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m;
  while ((m = re.exec(corpo))) {
    const [tudo, fecha, bruta, attrs] = m;
    const tag = bruta.toLowerCase();
    if (fecha) {
      for (let i = pilha.length - 1; i >= 0; i--) if (pilha[i].tag === tag) { pilha[i].fim = m.index + tudo.length; pilha.length = i; break; }
      continue;
    }
    const attr = (n) => { const a = new RegExp(`\\s${n}="([^"]*)"`).exec(attrs); return a ? a[1] : null; };
    const el = { tag, cls: (attr('class') || '').split(/\s+/).filter(Boolean), id: attr('id'), attrs, ini: m.index, fim: m.index + tudo.length, pai: pilha[pilha.length - 1] || null };
    els.push(el);
    if (!VAZIOS.has(tag) && !/\/\s*$/.test(attrs)) pilha.push(el);
  }
  return { els, aberto: pilha.map(e => e.tag) };
}
const ancestrais = (el) => { const l = []; for (let p = el.pai; p; p = p.pai) l.push(p); return l; };
const nomeDe = (e) => (!e ? '(nada)' : e.id ? `#${e.id}` : `${e.tag}.${e.cls.join('.')}`);
// Pedaços de texto da página: o que aparece e os textos de acessibilidade e do Google (sem ícones e scripts)
const pedacosDoHtml = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/\s(?:alt|aria-label|title|content|data-msg|data-leg|placeholder)="([^"]*)"/g, '>$1<').split(/<[^>]*>/)
  .map(s => s.replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
const AVALIACAO = /avaliacoes|elogi|depoimento|estrelas|\b4[,.]9\b|\b86 (avalia|opini|pacientes|clientes)/;
const falaDeAvaliacao = (html) => { const t = semAcento(pedacosDoHtml(html).join(' \n ')); const m = AVALIACAO.exec(t); return m ? t.slice(Math.max(0, m.index - 40), m.index + 40) : ''; };
const h1s = (html) => (html.match(/<h1[\s>]/g) || []).length;
const secoesDaPagina = (html) => [...html.matchAll(/<section [^>]*data-arte="([a-z_]+):/g)].map(m => m[1]);

/**
 * Os selos "Imagem ilustrativa": cada um cobre só as imagens do banco da sua moldura (uma, ou duas ou mais na colagem),
 * nunca uma foto real; cada imagem do banco tem o selo nos 3 elementos acima dela; nenhum fica na equipe, na estrutura
 * ou no responsável técnico (pessoa do banco nunca aparece como profissional).
 */
function problemasDosSelos(html) {
  const { els, aberto } = arvore(html);
  const p = [];
  if (aberto.length) p.push(`HTML sem fechar: ${aberto.join(' > ')}`);
  const doBanco = (e) => e.tag === 'img' && /\sdata-ilustrativa="/.test(e.attrs);
  const imgs = els.filter(e => e.tag === 'img');
  const banco = imgs.filter(doBanco);
  const selos = els.filter(e => e.cls.includes('od-aviso-ilus'));
  const proibido = (e) => ancestrais(e).find(a => a.id === 'equipe' || a.id === 'estrutura' || a.cls.some(c => ['c-membro', 'od-rt', 'c-membro-foto'].includes(c)));
  for (const s of selos) {
    const txt = html.slice(s.ini, s.fim).replace(/<[^>]+>/g, '').trim();
    const dentro = s.pai ? imgs.filter(i => i.ini > s.pai.ini && i.fim <= s.pai.fim) : [];
    const nb = dentro.filter(doBanco).length;
    if (!(txt === 'Imagem ilustrativa' ? nb === 1 : txt === 'Imagens ilustrativas' && nb >= 2)) p.push(`selo "${txt}" com ${nb} imagens do banco em ${nomeDe(s.pai)}`);
    if (dentro.some(i => !doBanco(i))) p.push(`selo sobre foto real em ${nomeDe(s.pai)}`);
    const pr = proibido(s);
    if (pr) p.push(`selo dentro de ${nomeDe(pr)}`);
  }
  for (const img of banco) {
    const id = /data-ilustrativa="([^"]+)"/.exec(img.attrs)[1];
    if (!ancestrais(img).slice(0, 3).some(a => selos.some(s => s.pai === a))) p.push(`imagem do banco sem selo: ${id}`);
    const pr = proibido(img);
    if (pr) p.push(`imagem do banco dentro de ${nomeDe(pr)}: ${id}`);
  }
  return { problemas: p, banco: banco.length };
}

/** As marcas que o script das páginas e a conferência no navegador procuram (componentes.js). */
function marcasQueFaltam(html) {
  const { els } = arvore(html);
  const falta = [];
  const tem = (f) => els.some(f);
  const comCls = (e, c) => e.cls.includes(c);
  const comAttr = (e, a) => new RegExp(`\\s${a}(=|\\s|/|$)`).test(e.attrs);
  const dentro = (pai, f) => els.some(e => e.ini > pai.ini && e.fim <= pai.fim && f(e));
  if (!tem(e => e.id === 'topo')) falta.push('#topo');
  if (!tem(e => comCls(e, 'logo'))) falta.push('.logo');
  if (!tem(e => e.id === 'menu-btn')) falta.push('#menu-btn');
  if (!tem(e => e.id === 'nav' && comAttr(e, 'data-espiao'))) falta.push('#nav[data-espiao]');
  const hero = els.find(e => e.id === 'inicio' && comCls(e, 'hero'));
  if (!hero) falta.push('.hero#inicio');
  else for (const c of ['hero-rotulo', 'hero-tit', 'hero-sub', 'acoes']) if (!dentro(hero, e => comCls(e, c))) falta.push(`.hero .${c}`);
  if (!tem(e => comCls(e, 'btn'))) falta.push('.btn');
  if (!tem(e => e.id === 'final')) falta.push('#final');
  if (!tem(e => comCls(e, 'rv'))) falta.push('.rv');
  const secs = els.filter(e => e.tag === 'section' && e.pai && e.pai.tag === 'main');
  for (const s of secs) {
    if (s.id === 'inicio') continue; // a primeira dobra não leva data-c nem data-arte (de propósito)
    if (!/\sdata-c="[a-z_]+:[a-z_]+"/.test(s.attrs)) falta.push(`seção sem data-c (${nomeDe(s)})`);
    if (!/\sdata-arte="[a-z_]+:[a-z_]*"/.test(s.attrs)) falta.push(`seção sem data-arte (${nomeDe(s)})`);
  }
  const cs = secs.map(s => (/\sdata-c="([^"]+)"/.exec(s.attrs) || [])[1] || '');
  const arte = secs.map(s => (/\sdata-arte="([a-z_]+)/.exec(s.attrs) || [])[1] || '');
  if (arte.includes('localizacao') && !(tem(e => e.id === 'mapa') && tem(e => e.id === 'mapa-carregar'))) falta.push('#mapa e #mapa-carregar');
  if (arte.includes('duvidas') && !els.some(e => e.tag === 'details' && ancestrais(e).some(a => comCls(a, 'faq')))) falta.push('.faq details');
  if (cs.some(c => /:abas$/.test(c)) && !tem(e => comAttr(e, 'data-abas'))) falta.push('[data-abas]');
  if (cs.some(c => /:carrossel$/.test(c)) && !tem(e => comAttr(e, 'data-car'))) falta.push('[data-car]');
  if (arte.includes('tratamentos') && !tem(e => comAttr(e, 'data-janela'))) falta.push('[data-janela]');
  if (/<html[^>]*class="[^"]*\bcom-agenda\b/.test(html) && !tem(e => e.id === 'barra-agendar' && comCls(e, 'barra-agendar') && comCls(e, 'c-barra'))) falta.push('.barra-agendar.c-barra#barra-agendar');
  if (!tem(e => e.tag === 'footer' && comCls(e, 'rodape') && comCls(e, 'c-rodape'))) falta.push('footer.rodape.c-rodape');
  return falta;
}

/**
 * A ordem das seções, só no que vale sempre: o final por último e o rodapé depois dele, cada seção uma vez, as que têm
 * conteúdo dentro e as sem conteúdo fora, o agende e a faixa de agendamento nunca abrem, o DNA registra a ordem da
 * estrutura e a página mostra essa ordem. O conteúdo é o da página pronta (odontologia.fatosDaClinica com a estrutura
 * escolhida): a colagem ou o mosaico do topo gastam fotos que a galeria da estrutura não tem mais.
 */
function problemasDaOrdem(rot, lead, html) {
  const p = [];
  const projeto = lead.previa.projeto;
  const dna = D.criativoDe(projeto);
  if (!dna || !projeto.arte) return [`${rot}: sem DNA ou sem estrutura`];
  const secoes = projeto.arte.secoes.map(s => s.tipo);
  const plano = dna.plano.map(s => s.secao);
  const f = od.fatosDaClinica(lead);
  const presentes = A.presentes(f);
  if (secoes[secoes.length - 1] !== 'final') p.push(`${rot}: o final não é a última seção (${secoes.join('>')})`);
  if (plano[plano.length - 1] !== 'rodape' || plano[plano.length - 2] !== 'final') p.push(`${rot}: o plano não termina em final > rodapé (${plano.join('>')})`);
  const repetidas = plano.filter((s, i) => plano.indexOf(s) !== i);
  if (repetidas.length) p.push(`${rot}: seção repetida (${repetidas.join(', ')})`);
  for (const s of presentes) if (!plano.includes(s)) p.push(`${rot}: ${s} tem conteúdo e ficou de fora`);
  for (const s of plano) if (s !== 'rodape' && !presentes.has(s) && !(s === 'faixa_agenda' && f.agenda)) p.push(`${rot}: ${s} entrou sem conteúdo`);
  if (['agende', 'faixa_agenda'].includes(secoes[0])) p.push(`${rot}: a página abre com ${secoes[0]}`);
  if (plano.slice(0, -1).join('>') !== secoes.join('>')) p.push(`${rot}: o DNA (${plano.join('>')}) não registra a ordem da estrutura (${secoes.join('>')})`);
  if (html) {
    const naPagina = secoesDaPagina(html);
    if (naPagina.join('>') !== secoes.join('>')) p.push(`${rot}: a página (${naPagina.join('>')}) não mostra a ordem da estrutura (${secoes.join('>')})`);
    if (['agende', 'faixa_agenda'].includes(naPagina[0])) p.push(`${rot}: a página abre com ${naPagina[0]}`);
  }
  return p;
}

// ─── As 20 clínicas fictícias (sem IA) ──────────────────────────────────────────
const SEMANA = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
const horas = (dias) => SEMANA.map((d, i) => `${d}: ${dias[i] || 'Fechado'}`);
const COMERCIAL = horas(['08:00 – 18:00', '08:00 – 18:00', '08:00 – 18:00', '08:00 – 18:00', '08:00 – 18:00']);
const SABADO = horas(['08:00 – 19:00', '08:00 – 19:00', '08:00 – 19:00', '08:00 – 19:00', '08:00 – 19:00', '08:00 – 13:00']);
const NOITE = horas(['10:00 – 23:00', '10:00 – 23:00', '10:00 – 23:00', '10:00 – 23:00', '10:00 – 23:00', '10:00 – 23:00']);
const CEDO = horas(['06:30 – 20:00', '06:30 – 20:00', '06:30 – 20:00', '06:30 – 20:00', '06:30 – 20:00', '07:00 – 12:00']);
const TODO_DIA = SEMANA.map(d => `${d}: Atendimento 24 horas`);
const POUCOS = horas(['', '09:00 – 17:00', '', '09:00 – 17:00', '09:00 – 17:00']);
const DOMINGO = horas(['08:00 – 18:00', '08:00 – 18:00', '08:00 – 18:00', '08:00 – 18:00', '08:00 – 18:00', '08:00 – 14:00', '09:00 – 13:00']);
const sv = (...nomes) => nomes.map(label => ({ label, value: true }));
// A cor média das fotos (os 6 últimos dígitos da assinatura): quente, fria, verde, neutra e escura
const COR = { quente: 'c07840', frio: '3a6ea8', verde: '4a9a52', neutro: '8a8a8a', escuro: '2a2420' };
function fotos(n, { luz = 0.5, clima = 'neutro' } = {}) {
  return Array.from({ length: n }, (_, i) => ({
    i, name: `places/x/photos/M${i + 1}`, autor: 'Consultório', daEmpresa: true, w: 1600, h: 1200, luz,
    dh: `${(0x1f2e3d4c5b6a7988n + BigInt(i) * 0x0123456789abcdefn).toString(16).padStart(16, '0').slice(-16)}${COR[clima]}`
  }));
}
const CLINICAS = [
  { nome: 'Odonto Kids Arco-Íris', services: sv('Bom para crianças'), summary: 'Odontopediatria para bebês e crianças.', hours: SABADO, fotos: [0] },
  { nome: 'Sorriso Baby', services: sv('Bom para crianças'), summary: 'Atendimento infantil e para a família.', hours: COMERCIAL, fotos: [3, { luz: 0.65, clima: 'quente' }] },
  { nome: 'Lumière Estética Dental', priceLevel: '$$$$', summary: 'Lentes de contato dental, facetas e harmonização.', hours: POUCOS, fotos: [5, { luz: 0.16, clima: 'escuro' }] },
  { nome: 'Atelier Premium Odonto', priceLevel: '$$$', summary: 'Estética do sorriso e clareamento.', hours: COMERCIAL, fotos: [5, { luz: 0.62, clima: 'neutro' }] },
  { nome: 'Dente Certo Popular', priceLevel: '$', summary: 'Consultas a preço acessível.', hours: DOMINGO, fotos: [0] },
  { nome: 'Odonto Fácil Express', priceLevel: '$', summary: 'Atendimento rápido.', hours: CEDO, fotos: [2, { luz: 0.5, clima: 'frio' }] },
  { nome: 'Implant Tech 3D', summary: 'Implantes com cirurgia guiada, scanner 3D e laser.', hours: COMERCIAL, fotos: [5, { luz: 0.45, clima: 'frio' }] },
  { nome: 'Centro de Implantes', summary: 'Implantes e prótese sobre implante.', hours: SABADO, fotos: [4, { luz: 0.55, clima: 'frio' }] },
  { nome: 'Família Sorriso', summary: 'Cuidado para a família toda.', services: sv('Bom para crianças'), hours: SABADO, fotos: [3, { luz: 0.6, clima: 'quente' }] },
  { nome: 'Raiz Natural Odonto', summary: 'Odontologia integrativa e natural.', hours: COMERCIAL, fotos: [5, { luz: 0.66, clima: 'verde' }] },
  { nome: 'Consultório do Bairro', summary: '', hours: COMERCIAL, fotos: [1, { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Instituto Odonto Integrado', summary: 'Especialidades integradas: ortodontia, endodontia e periodontia.', hours: CEDO, fotos: [4, { luz: 0.55, clima: 'frio' }] },
  { nome: 'Odonto Plantão 24h', summary: 'Urgência e emergência odontológica 24 horas.', hours: TODO_DIA, fotos: [0] },
  { nome: 'Dra. Clara Menezes', summary: 'Clínica geral e estética.', hours: POUCOS, fotos: [0] },
  { nome: 'Dr. Paulo Ribeiro', summary: 'Ortodontia e aparelhos.', hours: COMERCIAL, fotos: [3, { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Studio Essencial', priceLevel: '$$$', summary: 'Odontologia essencial e simples.', hours: COMERCIAL, fotos: [2, { luz: 0.7, clima: 'neutro' }] },
  { nome: 'Casa Ateliê do Sorriso', summary: 'Ateliê de odontologia.', hours: POUCOS, fotos: [5, { luz: 0.58, clima: 'quente' }] },
  { nome: 'Odonto Tradição', summary: 'Tradição de família desde 1985, pais e filhos.', hours: SABADO, fotos: [4, { luz: 0.5, clima: 'quente' }] },
  { nome: 'Urban Odonto Street', summary: 'Odontologia no centro, aberta até tarde.', hours: NOITE, fotos: [3, { luz: 0.2, clima: 'escuro' }] },
  { nome: 'Galeria do Sorriso', priceLevel: '$$', summary: 'Fotos do consultório com vista para a praça.', hours: COMERCIAL, fotos: [6, { luz: 0.6, clima: 'neutro' }] }
];
const BASE = ARTE.casos.find(x => x.rotulo === 'moderna-google').lead;
function novaClinica(k, i) {
  const lead = copia(BASE);
  lead.id = `mot-${String(i + 1).padStart(2, '0')}`;
  lead.name = k.nome;
  lead.summary = k.summary;
  lead.hours = k.hours;
  lead.services = k.services || [];
  if (k.priceLevel) lead.priceLevel = k.priceLevel;
  const fs_ = fotos(k.fotos[0], k.fotos[1]);
  lead.photos = fs_.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  lead.previa = {
    versao: 2, slug: `${lead.id}-teste`, fotos: fs_, contato: { nome: 'Gabriel', wa: '5511900000000' },
    criadaEm: new Date(Date.parse('2026-12-01T12:00:00Z') + i * 60000).toISOString(), expiraEm: '2026-12-30T12:00:00.000Z'
  };
  return lead;
}

// ─── A IA simulada (servidor falso: conta os pedidos e responde o que cada teste programou) ─────────────────────
const IA = { pedidos: [], respostas: [] };
const USO = { input_tokens: 6000, output_tokens: 4000, cache_creation_input_tokens: 0, cache_read_input_tokens: 5000 };
function responder(res, body, { json, texto: cru, stop_reason = 'end_turn', stop_details = null }) {
  const texto = cru != null ? cru : JSON.stringify(json);
  const msg = { id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason, stop_sequence: null, stop_details,
    content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: texto }], usage: USO };
  if (!body.stream) {
    res.writeHead(200, { 'content-type': 'application/json', 'request-id': 'req_teste' });
    return res.end(JSON.stringify(msg));
  }
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'request-id': 'req_teste' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { ...msg, content: [], stop_reason: null, stop_details: null, usage: { ...USO, output_tokens: 1 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
  ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'x' } });
  ev('content_block_stop', { index: 0 });
  ev('content_block_start', { index: 1, content_block: { type: 'text', text: '' } });
  for (let i = 0; i < texto.length; i += 1500) ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text: texto.slice(i, i + 1500) } });
  ev('content_block_stop', { index: 1 });
  ev('message_delta', { delta: { stop_reason, stop_sequence: null, stop_details }, usage: { output_tokens: USO.output_tokens } });
  ev('message_stop', {});
  res.end();
}
const servidor = http.createServer((req, res) => {
  let corpo = '';
  req.on('data', (d) => { corpo += d; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(corpo || '{}'); } catch (e) { /* pedido sem JSON */ }
    IA.pedidos.push({ url: req.url, body });
    const proxima = IA.respostas.shift();
    if (!proxima) {
      res.writeHead(500, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'pedido não programado no teste' } }));
    }
    responder(res, body, proxima(body));
  });
});
/**
 * A resposta normal da IA (os textos do projeto de exemplo com o nome da clínica) com a direção criativa dada. O
 * subtítulo e o parágrafo do Sobre sem o bairro, que o rótulo e o título deles já dizem (o bairro duas vezes na mesma
 * seção é um aviso que pede a reescrita: src/ia.js).
 */
function respostaDaIA(lead, criativo) {
  const base = JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name));
  base.textos.abertura.subtitulo = 'Clínica geral com hora marcada. Peça o seu horário pelo site.';
  base.textos.sobre.texto = `A ${lead.name} fica na Avenida do Contorno, com consultório limpo e organizado e atendimento com hora marcada.`;
  return { analise: base.analise, criativo, fotos: { capa: 0, foco: 'centro', itens: [] }, textos: base.textos, titulos_secoes: [] };
}

(async () => {
  const inicio = Date.now();
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const URL_IA = `http://127.0.0.1:${servidor.address().port}`;

  // ─── 1. Motor e variedade ────────────────────────────────────────────────────
  console.log('\n1. Motor e variedade: 20 clínicas fictícias sem IA, uma depois da outra');
  const clinicas = [];
  for (const [i, k] of CLINICAS.entries()) {
    const lead = novaClinica(k, i);
    const padrao = pj.projetoPadrao(lead, { totalFotos: lead.previa.fotos.length });
    lead.previa.projeto = copia(padrao);
    const ctx = motor.contexto(lead, { fotos: lead.previa.fotos });
    const r = motor.criar(lead, lead.previa.projeto, { bruto: {}, ctx, origem: 'padrao' });
    // A mesma entrada de novo (cópias da clínica, do projeto e do contexto)
    const r2 = motor.criar(copia(lead), copia(padrao), { bruto: {}, ctx: copia(ctx), origem: 'padrao' });
    lead.previa.projeto = r.projeto;
    leads.all().push(lead);
    const dna = D.criativoDe(r.projeto);
    const html = dna ? pagina.pagina(lead, { base: '', agora: AGORA }) : '';
    clinicas.push({ k, lead, ctx, r, r2, dna, html, padrao });
  }
  const semDna = clinicas.filter(c => !(c.dna && c.dna.versao === 1 && c.dna.origem === 'padrao' && c.r.projeto.arte && c.r.projeto.arte.secoes.length && c.r.projeto.direcao.estilo));
  check('1. as 20 clínicas saem com o DNA do motor novo (versão 1, origem padrão), a estrutura e a direção de hoje', !semDna.length, semDna.map(c => c.k.nome).join(', '));
  const comErro = clinicas.filter(c => !(c.r.eventos.length === 2 && c.r.eventos.every(e => e[0] === 'estrutura')));
  check('1. nenhuma estrutura falhou (os registros são de estrutura, nenhum de erro)', !comErro.length, lista(comErro.map(c => `${c.k.nome}: ${c.r.eventos.map(e => e.join(' ')).join(' / ')}`)));
  check('1. sem IA, o registro diz "Direção criativa (sem IA)" e mostra a lista curta', clinicas.every(c => /^Direção criativa \(sem IA\): .*Lista curta: /.test(c.r.eventos[0][1])), clinicas[0].r.eventos[0][1]);
  const foraDaPrimeira = clinicas.filter(c => c.dna && c.dna.direcao !== c.ctx.curta.lista[0].id);
  check('1. sem IA, a direção é a primeira da lista curta', !foraDaPrimeira.length, lista(foraDaPrimeira.map(c => `${c.k.nome}: ${c.dna.direcao} (lista ${c.ctx.curta.lista.map(x => x.id).join(', ')})`)));
  check('1. o DNA guarda a lista curta', clinicas.every(c => c.dna && JSON.stringify(c.dna.lista) === JSON.stringify(c.ctx.curta.lista.map(x => x.id))));
  const direcoes = new Set(clinicas.map(c => c.dna && c.dna.direcao));
  const dobras = new Set(clinicas.map(c => c.dna && c.dna.primeira_dobra));
  check(`1. variedade: pelo menos 5 direções diferentes nas 20 clínicas (${direcoes.size})`, direcoes.size >= 5, [...direcoes].join(', '));
  check(`1. variedade: pelo menos 6 primeiras dobras diferentes (${dobras.size})`, dobras.size >= 6, [...dobras].join(', '));
  const tuplas = clinicas.map(c => (c.dna ? [c.dna.direcao, c.dna.primeira_dobra, c.dna.cabecalho, c.dna.plano.map(s => s.secao).join('>')].join('|') : c.k.nome));
  const iguais = tuplas.filter((t, i) => tuplas.indexOf(t) !== i);
  check('1. nenhuma clínica repete a direção, a primeira dobra, o cabeçalho e a ordem das seções de outra', !iguais.length, lista(iguais));
  // Os sites recentes: os anteriores, do mais novo ao mais velho, sem a própria clínica
  const recentesErrados = clinicas.filter((c, i) => c.ctx.recentes.length !== Math.min(i, 20) || c.ctx.recentes.some((d, j) => d !== clinicas[i - 1 - j].lead.previa.projeto.criativo));
  check('1. cada clínica vê os DNAs das anteriores, do mais novo ao mais velho', !recentesErrados.length, recentesErrados.map(c => c.k.nome).join(', '));
  const meio = clinicas[5];
  const deNovo = motor.recentes({ ...meio.lead });
  check('1. os sites recentes nunca incluem a própria clínica (nem uma cópia dela, pelo id)', deNovo.length === 19 && !deNovo.includes(meio.dna) && !motor.recentes(meio.lead).includes(meio.dna), deNovo.length);
  check('1. as fotos do banco dos últimos sites do nicho entram no contexto e no DNA (a primeira clínica não tem anteriores)',
    !clinicas[0].ctx.banco.length && clinicas.slice(1).every(c => c.ctx.banco.length > 0) && clinicas.every(c => JSON.stringify(c.dna.banco_recentes) === JSON.stringify(c.ctx.banco.slice(0, 60))),
    clinicas.map(c => c.ctx.banco.length).join(','));
  const malMontadas = clinicas.filter(c => !(c.html && new RegExp(`<html lang="pt-BR" class="v3 [^"]*\\bd-${c.dna.direcao}\\b`).test(c.html) && h1s(c.html) === 1));
  check('1. a página das 20 clínicas monta no motor novo (classe v3 e da direção, um h1)', !malMontadas.length, malMontadas.map(c => c.k.nome).join(', '));
  const ordem20 = clinicas.flatMap(c => problemasDaOrdem(c.k.nome, c.lead, c.html));
  check('1. ordem das seções (20 clínicas): final por último, rodapé depois, cada seção uma vez, com conteúdo dentro e sem conteúdo fora, o agende nunca abre', !ordem20.length, lista(ordem20));
  const instaveis = clinicas.filter(c => JSON.stringify(c.r2.projeto) !== JSON.stringify(c.r.projeto) || JSON.stringify(c.r2.eventos) !== JSON.stringify(c.r.eventos));
  check('1. sem sorteio: a mesma clínica com o mesmo contexto dá o mesmo projeto (direção, plano, ordem e estrutura)', !instaveis.length, instaveis.map(c => c.k.nome).join(', '));
  check('1. sem sorteio: a mesma página duas vezes dá o mesmo HTML', pagina.pagina(clinicas[8].lead, { base: '', agora: AGORA }) === clinicas[8].html);
  const decisoes = [...fs.readdirSync(path.join(__dirname, '../src/site/criativo')).filter(f => f.endsWith('.js')).map(f => `src/site/criativo/${f}`),
    'src/site/odontologia-estrutura.js', 'src/site/odontologia.js', 'src/site/ilustrativas.js'];
  const comSorteio = decisoes.filter(f => /Math\.random/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')));
  check(`1. nenhum módulo das decisões usa Math.random (${decisoes.length} arquivos)`, !comSorteio.length, comSorteio.join(', '));

  // A IA pede seções sem conteúdo e põe o agende (ou a faixa de agendamento) no começo
  {
    const dra = clinicas.find(c => c.k.nome === 'Dra. Clara Menezes');
    const l = copia(dra.lead);
    l.previa.projeto = copia(dra.padrao);
    const bruto = { direcao: dra.dna.direcao, plano: [{ secao: 'estrutura', desenho: 'mosaico', tom: '' }, { secao: 'equipe', desenho: 'placas', tom: '' }, { secao: 'tratamentos', desenho: '', tom: '' }] };
    const r = motor.criar(l, l.previa.projeto, { bruto, ctx: dra.ctx, origem: 'ia' });
    const plano = (D.criativoDe(r.projeto) || { plano: [] }).plano.map(s => s.secao);
    const f = A.fatos(l);
    check('1. seções sem conteúdo saem do plano, com a troca registrada (estrutura sem fotos, equipe numa clínica de uma dentista só)',
      !f.estrutura && !f.equipe && r.trocas.includes('plano: estrutura saiu (a clínica não tem conteúdo para ela)') && r.trocas.includes('plano: equipe saiu (a clínica não tem conteúdo para ela)') && !plano.includes('estrutura') && !plano.includes('equipe') && plano.includes('tratamentos'),
      `${r.trocas.join('; ')} | ${plano.join('>')}`);
    const fam = clinicas.find(c => c.k.nome === 'Família Sorriso');
    const abriu = [];
    const problemas = [];
    for (const primeira of ['agende', 'faixa_agenda']) {
      const l2 = copia(fam.lead);
      l2.previa.projeto = copia(fam.padrao);
      const plano2 = [primeira, 'tratamentos', 'clinica', 'momentos', 'localizacao', 'final'].map(secao => ({ secao, desenho: '', tom: '' }));
      const r2 = motor.criar(l2, l2.previa.projeto, { bruto: { direcao: fam.dna.direcao, plano: plano2 }, ctx: fam.ctx, origem: 'ia' });
      l2.previa.projeto = r2.projeto;
      const html = pagina.pagina(l2, { base: '', agora: AGORA });
      abriu.push(`${primeira} pedido primeiro: abre com ${r2.projeto.arte.secoes[0].tipo} (página: ${secoesDaPagina(html)[0]})`);
      problemas.push(...problemasDaOrdem(`plano com ${primeira} primeiro`, l2, html));
    }
    check('1. mesmo com a IA pedindo, o agende e a faixa de agendamento nunca abrem a página (e as outras regras da ordem valem)', !problemas.length, lista(problemas.concat(abriu)));
  }

  // As 12 clínicas do acervo (criativo-casos.js): demonstração e oficial
  const RT = { responsavel: 'Rafael Nunes Lima', cro: 'CRO-MG 34567' };
  const casos = CASOS.map((caso) => {
    const { lead, trocas, slug } = leadDe(caso);
    return {
      caso, lead, trocas, slug, dna: D.criativoDe(lead.previa.projeto),
      demo: pagina.pagina(lead, { base: 'https://exemplo.com.br', agora: AGORA }),
      oficial: pagina.pagina(lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA, consultorio: RT })
    };
  });
  const ordem12 = casos.flatMap(c => problemasDaOrdem(c.caso.id, c.lead, c.demo));
  check('1. ordem das seções (12 clínicas do acervo, com o plano da IA): as mesmas regras', !ordem12.length, lista(ordem12));

  // ─── 2. A lista curta ────────────────────────────────────────────────────────
  console.log('\n2. A lista curta (sinais.js)');
  const kids = clinicas[0].lead;
  const luxo = clinicas[2].lead;
  const op = (lead, extra = {}) => ({ fotos: lead.previa.fotos, nicho: 'odontologia', recentes: [], fotosDoBanco: true, ...extra });
  const c1 = sinais.listaCurta(kids, op(kids));
  check('2. sem sorteio: os mesmos dados dão a mesma lista (também numa cópia da clínica)', JSON.stringify(c1) === JSON.stringify(sinais.listaCurta(kids, op(kids))) && JSON.stringify(c1) === JSON.stringify(sinais.listaCurta(copia(kids), op(kids))));
  const malFormadas = [];
  for (const c of clinicas) {
    const l = c.ctx.curta.lista;
    const pts = sinais.pontuar(c.lead, { fotos: c.lead.previa.fotos, nicho: 'odontologia', recentes: c.ctx.recentes }).pontos;
    const ordenados = c.ctx.curta.permitidas.map(id => Math.round(pts[id] * 100) / 100).sort((a, b) => b - a);
    const bem = l.length >= 3 && l.length <= 4 && l.every((x, i) => i === 0 || l[i - 1].pontos >= x.pontos) && l.every(x => c.ctx.curta.permitidas.includes(x.id))
      && (l.length === 4 ? l[0].pontos - l[3].pontos <= 5 : !(ordenados.length > 3 && ordenados[0] - ordenados[3] <= 5));
    if (!bem) malFormadas.push(`${c.k.nome}: ${l.map(x => `${x.id} ${x.pontos}`).join(', ')}`);
  }
  check('2. 3 ou 4 direções, da que mais combina para a que menos combina; a 4ª só a até 5 pontos da 1ª', !malFormadas.length, lista(malFormadas));
  const pk = sinais.pontuar(kids, op(kids));
  check('2. clínica infantil: humanizada e orgânica à frente de luxo', pk.pontos.humanizada > pk.pontos.luxo && pk.pontos.organica > pk.pontos.luxo, `humanizada ${pk.pontos.humanizada}, orgânica ${pk.pontos.organica}, luxo ${pk.pontos.luxo}`);
  check('2. clínica infantil: humanizada na lista curta, luxo fora', c1.lista.some(x => x.id === 'humanizada') && !c1.lista.some(x => x.id === 'luxo'), c1.lista.map(x => x.id).join(', '));
  const pl = sinais.pontuar(luxo, op(luxo));
  const cl = sinais.listaCurta(luxo, op(luxo));
  check('2. clínica de alto padrão: luxo e minimalista à frente de urbana', pl.pontos.luxo > pl.pontos.urbana && pl.pontos.minimalista > pl.pontos.urbana, `luxo ${pl.pontos.luxo}, minimalista ${pl.pontos.minimalista}, urbana ${pl.pontos.urbana}`);
  check('2. clínica de alto padrão: luxo na lista curta, urbana fora', cl.lista.some(x => x.id === 'luxo') && !cl.lista.some(x => x.id === 'urbana'), cl.lista.map(x => x.id).join(', '));
  check('2. os motivos são fatos da empresa ("atende crianças", "bom para crianças", "faixa de preço $$$$")',
    pk.motivos.humanizada.includes('atende crianças') && pk.motivos.humanizada.includes('bom para crianças') && pl.motivos.luxo.includes('faixa de preço $$$$') && c1.lista.concat(cl.lista).every(x => x.motivos.length >= 1),
    `${pk.motivos.humanizada.join('; ')} | ${pl.motivos.luxo.join('; ')}`);
  // Uso recente: tira pontos (mais no mesmo nicho e nos mais novos), mas não proíbe
  const usado = (direcao, nicho = 'odontologia') => ({ versao: 1, nicho, direcao });
  const p0 = pk.pontos.humanizada;
  const pMesmo = sinais.pontuar(kids, op(kids, { recentes: [usado('humanizada')] }));
  const pOutro = sinais.pontuar(kids, op(kids, { recentes: [usado('humanizada', 'barbearia')] }));
  const pVelho = sinais.pontuar(kids, op(kids, { recentes: [usado('moderna'), usado('moderna'), usado('humanizada')] }));
  check('2. uso recente tira pontos: 2,6 no mesmo nicho, a metade em outro nicho, menos quando o site é mais velho',
    perto(p0 - pMesmo.pontos.humanizada, 2.6) && perto(p0 - pOutro.pontos.humanizada, 1.3) && perto(p0 - pVelho.pontos.humanizada, 2.6 * 0.88 ** 2) && pMesmo.usadas.humanizada === 1,
    `${p0 - pMesmo.pontos.humanizada} / ${p0 - pOutro.pontos.humanizada} / ${p0 - pVelho.pontos.humanizada}`);
  const umaVez = sinais.listaCurta(kids, op(kids, { recentes: [usado('humanizada')] }));
  const duasVezes = sinais.listaCurta(kids, op(kids, { recentes: [usado('humanizada'), usado('humanizada')] }));
  const linha = (curta) => sinais.paraIA(curta).split('\n').find(x => /\bhumanizada \(/.test(x)) || '';
  check('2. o pedido da IA avisa a direção usada nos sites recentes', /\(já usada em 1 site recente\)/.test(linha(umaVez)) && /\(já usada em 2 sites recentes\)/.test(linha(duasVezes)) && !/já usada/.test(linha(c1)), `${linha(umaVez)} | ${linha(duasVezes)}`);
  const muitos = Array.from({ length: 8 }, () => usado('humanizada'));
  const cm = sinais.listaCurta(kids, op(kids, { recentes: muitos }));
  const pos = (c, id) => c.lista.findIndex(x => x.id === id);
  check('2. a direção muito usada desce na lista curta (ou sai dela), mas continua permitida', (pos(cm, 'humanizada') === -1 || pos(cm, 'humanizada') > pos(c1, 'humanizada')) && cm.permitidas.includes('humanizada'), `${c1.lista.map(x => x.id).join(', ')} → ${cm.lista.map(x => x.id).join(', ')}`);
  const nm = D.normalizar({ direcao: 'humanizada' }, { nicho: 'odontologia', adaptador: A, fatos: A.fatos(kids), curta: cm, permitidas: cm.permitidas, recentes: muitos, fotos: cm.fotos, chave: 'kids', origem: 'ia' });
  check('2. a IA ainda pode escolher a direção muito usada (a conferência mantém)', nm.dna.direcao === 'humanizada' && !nm.trocas.some(t => t.startsWith('direção:')), nm.trocas.join('; '));
  // As fotos que cada direção pede
  const perm = (extra) => sinais.listaCurta(kids, op(kids, extra)).permitidas;
  const pequenas = fotos(5).map(f => ({ ...f, w: 400, h: 300 }));
  check('2. sem foto e sem banco: nem fotográfica nem imersiva', !perm({ fotos: [], fotosDoBanco: false }).includes('fotografica') && !perm({ fotos: [], fotosDoBanco: false }).includes('imersiva'));
  check('2. sem foto, com o banco de imagens: imersiva sim, fotográfica não', perm({ fotos: [] }).includes('imersiva') && !perm({ fotos: [] }).includes('fotografica'));
  check('2. fotográfica só com 4 fotos boas ou mais (3 não bastam; fotos pequenas não contam)', !perm({ fotos: fotos(3) }).includes('fotografica') && perm({ fotos: fotos(4) }).includes('fotografica') && !perm({ fotos: pequenas }).includes('fotografica'));
  check('2. a lista curta nunca traz direção que a empresa não comporta', clinicas.every(c => c.ctx.curta.lista.every(x => c.ctx.curta.permitidas.includes(x.id))) && (CLINICAS.filter(k => k.fotos[0] < 4).length > 0) &&
    clinicas.filter(c => c.lead.previa.fotos.length < 4).every(c => !c.ctx.curta.permitidas.includes('fotografica')));

  // ─── 3. Contraste ────────────────────────────────────────────────────────────
  console.log('\n3. Contraste');
  // tom: 'cor' (a seção na cor da marca), 'outros' (base, alternado e escuro) ou todos
  const paresRuins = (p, tom = '') => cores.paresDosTons(cores.tonsDe(p))
    .filter(([nome]) => !tom || (tom === 'cor') === nome.startsWith('cor:'))
    .filter(([, fg, bg, min]) => !(temas.contraste(fg, bg) >= min - 1e-9))
    .map(([nome, fg, bg, min]) => `${nome} ${fg} sobre ${bg}: ${temas.contraste(fg, bg).toFixed(2)} < ${min}`);
  const dnas = [...clinicas.map(c => [c.k.nome, c.dna]), ...casos.map(c => [c.caso.id, c.dna])];
  const ruins = dnas.flatMap(([rot, dna]) => paresRuins(dna.paleta, 'outros').map(x => `${rot}: ${x}`));
  check(`3. as paletas dos ${dnas.length} sites passam no contraste prometido nos tons base, alternado e escuro (texto 7:1; secundário, suave, botão e destaque 4,5:1; detalhe grande 3:1)`, !ruins.length, lista(ruins));
  const ruinsCor = dnas.flatMap(([rot, dna]) => paresRuins(dna.paleta, 'cor').map(x => `${rot}: ${x}`));
  check(`3. as paletas dos ${dnas.length} sites passam no contraste prometido na seção da cor da marca (texto, secundário, suave, botão e destaque 4,5:1; detalhe grande 3:1)`, !ruinsCor.length, lista(ruinsCor));
  const modos = new Set(dnas.map(([, d]) => d.paleta.modo));
  check('3. os três modos aparecem nesses sites (claro, escuro e colorido)', ['claro', 'escuro', 'colorido'].every(m => modos.has(m)), [...modos].join(', '));
  const daDirecao = [];
  const daDirecaoCor = [];
  for (const [id, d] of Object.entries(F.DIRECOES)) {
    for (const [modo, pal] of Object.entries(d.padrao.paleta)) {
      const p = cores.normalizar({ modo, ...pal }, { modo, ...pal });
      if (p.modo !== modo) daDirecao.push(`${id}/${modo}: virou ${p.modo}`);
      daDirecao.push(...paresRuins(p, 'outros').map(x => `${id}/${modo}: ${x}`));
      daDirecaoCor.push(...paresRuins(p, 'cor').map(x => `${id}/${modo}: ${x}`));
    }
  }
  check('3. a paleta de cada direção, em cada modo dela, passa no contraste dos tons base, alternado e escuro', !daDirecao.length, lista(daDirecao));
  check('3. a paleta de cada direção, em cada modo dela, passa no contraste da seção na cor da marca', !daDirecaoCor.length, lista(daDirecaoCor));
  // Paletas ruins de propósito (uma grade fixa): o sistema conserta tudo
  const FAIXA = { claro: [0.82, 1], escuro: [0, 0.03], colorido: [0.42, 0.8] };
  const RESERVA = {
    claro: { modo: 'claro', fundo: '#FAFAF8', tinta: '#1A1A1A', marca: '#1F5F8B', acento: '#E0A03A', escuro: '#16181B' },
    escuro: { modo: 'escuro', fundo: '#121212', tinta: '#F2EFEA', marca: '#C9A86A', acento: '#C9A86A', escuro: '#080707' },
    colorido: { modo: 'colorido', fundo: '#F2C94C', tinta: '#1A1A1A', marca: '#1F2A44', acento: '#B23A48', escuro: '#13151A' }
  };
  const FUNDOS = ['#FFFFFF', '#F7F3EE', '#EDEDED', '#000000', '#0F0E0D', '#2A2420', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#808080', '#336699', '#C9A86A', '#1F6F78', '#E0A03A', '#7A3E9D', '#FFC0CB', '#9A9A9A'];
  const MARCAS = ['#FFFF00', '#FFFFFF', '#000000', '#1F6F78', '#C9A86A', '#FF6B6B', '#8A8A8A', '#00FFFF'];
  const TINTAS = ['', '#777777', '#FFFFFF'];
  const ESCUROS = ['#16181B', '#FFFFFF', 'escuro'];
  const HEX6 = /^#[0-9A-F]{6}$/;
  const grade = [];
  const gradeTons = { outros: {}, cor: {} }; // tipo do par → { n, exemplo }
  let total = 0;
  for (const modo of ['claro', 'escuro', 'colorido']) {
    FUNDOS.forEach((fundo, a) => MARCAS.forEach((marca, b) => TINTAS.forEach((tinta, c) => {
      const pedida = { modo, fundo, tinta, marca, acento: MARCAS[(b + 3) % MARCAS.length], escuro: ESCUROS[(a + b + c) % ESCUROS.length] };
      const p = cores.normalizar(pedida, RESERVA[modo]);
      total++;
      const rot = `${modo} ${fundo}/${tinta || '-'}/${marca}`;
      const prob = [];
      if (!cores.MODOS.includes(p.modo)) prob.push(`modo ${p.modo}`);
      if (!['fundo', 'tinta', 'marca', 'acento', 'escuro'].every(k => HEX6.test(p[k]))) prob.push(`cor inválida ${JSON.stringify(p)}`);
      else {
        const lf = cores.luminancia(p.fundo);
        if (lf < FAIXA[p.modo][0] - 1e-9 || lf > FAIXA[p.modo][1] + 1e-9) prob.push(`fundo ${p.fundo} fora da faixa do ${p.modo} (${lf.toFixed(3)})`);
        if (temas.contraste(p.tinta, p.fundo) < 4.5) prob.push(`texto ${p.tinta} sobre ${p.fundo}`);
        if (p.modo === 'colorido' && cores.hsl(p.fundo).s < 0.12) prob.push('colorido sem cor');
        // A faixa escura: escura de verdade em todos os modos; no escuro, ela se distingue do fundo (1,08:1) ou fica um
        // pouco mais escura que ele (igual só quando o fundo já é o preto puro)
        const le = cores.luminancia(p.escuro);
        if (le > 0.06 + 1e-9 || (p.modo === 'escuro' && !(temas.contraste(p.escuro, p.fundo) >= 1.08 || le < lf || p.fundo === '#000000'))) prob.push(`faixa escura ${p.escuro} (fundo ${p.fundo})`);
        for (const tom of ['outros', 'cor']) {
          for (const [nome, fg, bg, min] of cores.paresDosTons(cores.tonsDe(p))) {
            if ((tom === 'cor') !== nome.startsWith('cor:') || temas.contraste(fg, bg) >= min - 1e-9) continue;
            const k = `${nome} (${p.modo})`;
            const g = gradeTons[tom][k] || (gradeTons[tom][k] = { n: 0, exemplo: `${rot}: ${fg} sobre ${bg} ${temas.contraste(fg, bg).toFixed(2)} < ${min}` });
            g.n++;
          }
        }
      }
      if (prob.length) grade.push(`${rot}: ${prob[0]}`);
    })));
  }
  check(`3. ${total} paletas ruins de propósito: modo válido, cores válidas, fundo na faixa do modo, texto legível e faixa escura no lugar`, !grade.length, lista(grade));
  const resumoGrade = (tom) => Object.entries(gradeTons[tom]).sort((a, b) => b[1].n - a[1].n).map(([k, g]) => `${k} ×${g.n} (ex.: ${g.exemplo})`);
  check(`3. as ${total} paletas consertadas passam no contraste dos tons base, alternado e escuro`, !resumoGrade('outros').length, lista(resumoGrade('outros')));
  check(`3. as ${total} paletas consertadas passam no contraste da seção na cor da marca`, !resumoGrade('cor').length, lista(resumoGrade('cor')));
  const inval = cores.normalizar({ modo: 'claro', fundo: 'azul', tinta: '#GGGGGG', marca: 'rgb(0,0,0)', acento: '', escuro: '#12345' }, RESERVA.claro);
  check('3. cores inválidas viram as da reserva (no código, sem chamar a IA)', inval.fundo === '#FAFAF8' && inval.tinta === '#1A1A1A' && inval.marca === '#1F5F8B' && inval.acento === '#E0A03A' && inval.escuro === '#16181B', JSON.stringify(inval));
  const cinza = cores.normalizar({ modo: 'colorido', fundo: '#9A9A9A', tinta: '#111111', marca: '#1F6F78', acento: '#E0A03A', escuro: '#16181B' }, RESERVA.colorido);
  check('3. fundo cinza no modo colorido vira o claro (com fundo claro de verdade)', cinza.modo === 'claro' && cores.luminancia(cinza.fundo) >= 0.82, JSON.stringify(cinza));
  const claroEscuro = cores.normalizar({ modo: 'claro', fundo: '#336699', tinta: '#1A1A1A' }, RESERVA.claro);
  const escuroClaro = cores.normalizar({ modo: 'escuro', fundo: '#555555', tinta: '#F2EFEA' }, RESERVA.escuro);
  const coloridoClaro = cores.normalizar({ modo: 'colorido', fundo: '#FFF5CC', tinta: '#1A1A1A' }, RESERVA.colorido);
  check('3. fundo fora da faixa do modo é ajustado (claro escuro demais, escuro claro demais, colorido quase branco)',
    cores.luminancia(claroEscuro.fundo) >= 0.82 && cores.luminancia(escuroClaro.fundo) <= 0.03 && cores.luminancia(coloridoClaro.fundo) <= 0.8 && cores.luminancia(coloridoClaro.fundo) >= 0.42,
    `${claroEscuro.fundo} ${escuroClaro.fundo} ${coloridoClaro.fundo}`);
  const ilegivel = cores.normalizar({ modo: 'claro', fundo: '#FFFFFF', tinta: '#EEEEEE' }, RESERVA.claro);
  check('3. texto que não lê sobre o fundo é trocado', ilegivel.tinta !== '#EEEEEE' && temas.contraste(ilegivel.tinta, ilegivel.fundo) >= 4.5, ilegivel.tinta);
  const faixaIgual = cores.normalizar({ modo: 'escuro', fundo: '#050505', tinta: '#F2EFEA', escuro: '#050505' }, RESERVA.escuro);
  const faixaLuxo = cores.normalizar({ modo: 'escuro', fundo: '#0F0E0D', tinta: '#F2EFEA', escuro: '#0F0E0D' }, RESERVA.escuro);
  check('3. no modo escuro, a faixa escura igual ao fundo fica um pouco mais escura que ele',
    [faixaIgual, faixaLuxo].every(x => cores.luminancia(x.escuro) < cores.luminancia(x.fundo)),
    `${faixaIgual.escuro} / ${faixaIgual.fundo} · ${faixaLuxo.escuro} / ${faixaLuxo.fundo}`);
  const ctxConsultorio = (c) => ({ nicho: 'odontologia', adaptador: A, fatos: A.fatos(c.lead), curta: c.ctx.curta, permitidas: c.ctx.curta.permitidas, recentes: c.ctx.recentes, fotos: c.ctx.curta.fotos, chave: c.lead.previa.slug, origem: 'ia' });
  const bairro = clinicas.find(c => c.k.nome === 'Consultório do Bairro');
  const rCor = D.normalizar({ direcao: 'moderna', modo: 'colorido', cor_fundo: '#8A8A8A', cor_texto: 'preto', cor_marca: '#ZZ0000', cor_destaque: 'rgb(1,2,3)', cor_escura: '' }, ctxConsultorio(bairro));
  check('3. no DNA: as cores inválidas da IA são consertadas, o colorido cinza vira claro e a troca fica registrada',
    rCor.dna.paleta.modo === 'claro' && ['fundo', 'tinta', 'marca', 'acento', 'escuro'].every(k => HEX6.test(rCor.dna.paleta[k])) && rCor.trocas.some(t => t.startsWith('paleta: modo colorido → claro')) && !paresRuins(rCor.dna.paleta).length,
    `${JSON.stringify(rCor.dna.paleta)} | ${rCor.trocas.join('; ')}`);

  // ─── 4. Conferência do DNA, a direção de hoje e a trava ────────────────────
  console.log('\n4. A conferência do DNA (dna.normalizar), a direção de hoje (paraDirecao) e a trava (criativoDe)');
  const dra = clinicas.find(c => c.k.nome === 'Dra. Clara Menezes');
  const ctxDra = ctxConsultorio(dra);
  const N = (bruto) => D.normalizar(copia(bruto), ctxDra);
  const antesN = IA.pedidos.length;
  const rTip = N({ direcao: 'moderna', tipografia: 'comic_sans' });
  check('4. fonte que não existe: troca pela da direção, com o motivo', rTip.dna.direcao === 'moderna' && fontes.TIPOGRAFIAS[rTip.dna.tipografia] && rTip.trocas.includes(`tipografia: comic_sans → ${rTip.dna.tipografia} (não existe no catálogo)`), rTip.trocas.join('; '));
  const rDobra = N({ direcao: 'moderna', primeira_dobra: 'explosao' });
  check('4. primeira dobra que não existe: troca pela da direção, com o motivo', F.OPCOES.primeira_dobra.includes(rDobra.dna.primeira_dobra) && rDobra.trocas.includes(`primeira_dobra: explosao → ${rDobra.dna.primeira_dobra} (opção desconhecida)`), rDobra.trocas.join('; '));
  const rChanfro = N({ direcao: 'luxo', botao_forma: 'chanfrado' });
  check('4. luxo com botão chanfrado: troca (luxo não usa), com o motivo', rChanfro.dna.direcao === 'luxo' && rChanfro.dna.botoes.forma !== 'chanfrado' && F.permitido('luxo', 'botao_forma', rChanfro.dna.botoes.forma) && rChanfro.trocas.includes(`botao_forma: chanfrado → ${rChanfro.dna.botoes.forma} (não combina com luxo contemporâneo)`), rChanfro.trocas.join('; '));
  const rManual = N({ direcao: 'luxo', detalhe: 'manual' });
  check('4. luxo com letra manual: o detalhe sai, com o motivo', rManual.dna.detalhe === '' && rManual.trocas.includes('detalhe: manual → nenhum (não combina ou não cabe na tipografia)'), rManual.trocas.join('; '));
  const rElem = N({ direcao: 'luxo', elementos: ['organicas', 'linhas', 'textura', 'numerais', 'molduras', 'inventado'] });
  check('4. elementos gráficos: os que a direção não usa saem (até 3), com o motivo', rElem.dna.elementos.length <= 3 && rElem.dna.elementos.every(e => F.permitido('luxo', 'elementos', e)) && !rElem.dna.elementos.includes('organicas') && rElem.trocas.includes('elementos: organicas, textura saíram (não combinam com luxo contemporâneo)'), `${rElem.dna.elementos.join(', ')} | ${rElem.trocas.join('; ')}`);
  const rDir = N({ direcao: 'barroca' });
  const primeiraDra = dra.ctx.curta.lista[0].id;
  check('4. direção que não existe: a primeira da lista curta, com o motivo', rDir.dna.direcao === primeiraDra && rDir.trocas.includes(`direção: barroca → ${primeiraDra} (não existe no catálogo)`), rDir.trocas.join('; '));
  const rFoto = N({ direcao: 'fotografica' });
  check('4. direção que a empresa não comporta (fotográfica sem fotos): a primeira da lista curta, com o motivo', rFoto.dna.direcao === primeiraDra && rFoto.trocas.includes(`direção: fotografica → ${primeiraDra} (a empresa não comporta essa direção (fotos))`), rFoto.trocas.join('; '));
  const CAMPOS_RUINS = Object.fromEntries(D.CAMPOS.map(c => [c, 'invalido']));
  const tudoRuim = { direcao: 'barroca', ...CAMPOS_RUINS, tipografia: 'x', detalhe: 'y', elementos: ['z'], modo: 'neon', cor_fundo: 'q', plano: [{ secao: 'blog', desenho: 'x' }, { secao: 'estrutura', desenho: 'x' }], css: '.c-h2{position:fixed}.x{color:red}' };
  const rRuim = N(tudoRuim);
  check('4. tudo inválido: o DNA sai completo e válido, e guarda até 20 trocas', D.criativoDe({ criativo: rRuim.dna }) && rRuim.trocas.length > 20 && rRuim.dna.trocas.length === 20 && D.CAMPOS.every(c => F.OPCOES[c].includes(D.valorDe(rRuim.dna, c))), `${rRuim.trocas.length} trocas, ${rRuim.dna.trocas.length} guardadas`);
  const sincrono = D.normalizar({ direcao: 'luxo' }, ctxDra);
  check('4. a conferência é síncrona e não chama a IA (nenhum pedido ao servidor falso)', sincrono && typeof sincrono.then === 'undefined' && IA.pedidos.length === antesN && IA.pedidos.length === 0, IA.pedidos.length);
  check('4. sem sorteio: o mesmo pedido dá o mesmo DNA', JSON.stringify(N(tudoRuim)) === JSON.stringify(rRuim) && JSON.stringify(N({ direcao: 'luxo', botao_forma: 'chanfrado' })) === JSON.stringify(rChanfro));
  // A direção de hoje que acompanha o DNA (agendamento, painel e .zip)
  const legadoRuim = [];
  for (const [rot, lead] of [...clinicas.map(c => [c.k.nome, c.lead]), ...casos.map(c => [c.caso.id, c.lead])]) {
    const dna = D.criativoDe(lead.previa.projeto);
    for (const capa of [0, 1]) {
      const d = D.paraDirecao(dna, 'odontologia', { capa, foco: 'centro', fotos: [], lead });
      const pal = temas.PALETAS[d.paleta];
      const prob = [];
      if (!d.estilo.startsWith(`${D.PALAVRA_OD[D.identidadeOd(dna, lead)]} · ${F.DIRECOES[dna.direcao].nome}`) || d.estilo.length > 140) prob.push(`estilo "${d.estilo}"`);
      if (!temas.PARES[d.fontes] || d.fontes !== fontes.parLegado(dna.tipografia, 'odontologia')) prob.push(`fontes ${d.fontes}`);
      if (!pal || pal.base !== (dna.paleta.modo === 'escuro' ? 'escuro' : 'claro') || !temas.paletaDoNicho(d.paleta, 'odontologia')) prob.push(`paleta ${d.paleta}`);
      if (d.corMarca !== dna.paleta.marca) prob.push('cor da marca');
      if (d.cantos !== (dna.secoes.cantos === 'retos' ? 'retos' : 'suaves')) prob.push(`cantos ${d.cantos}`);
      if (capa ? d.abertura !== (D.ABERTURA[dna.primeira_dobra] || 'dividida') : d.abertura !== 'tipografica' || d.capa !== 0) prob.push(`abertura ${d.abertura} (capa ${capa})`);
      if (d.topo === 'transparente' && !(dna.cabecalho === 'transparente' && d.abertura === 'imersiva')) prob.push('topo transparente fora da imersiva');
      if (prob.length) legadoRuim.push(`${rot}/capa ${capa}: ${prob.join(', ')}`);
    }
  }
  check('4. paraDirecao nos 32 DNAs: estilo com a palavra da identidade e o nome da direção, fontes e paleta de hoje (mesma base), cor da marca, cantos, abertura e topo', !legadoRuim.length, lista(legadoRuim));
  const dnaBase = clinicas[2].dna;
  const pd = (mud, capa = 1) => D.paraDirecao({ ...dnaBase, ...mud }, 'odontologia', { capa, lead: clinicas[2].lead });
  const t1 = pd({ cabecalho: 'transparente', primeira_dobra: 'ponta' });
  const t2 = pd({ cabecalho: 'transparente', primeira_dobra: 'ponta' }, 0);
  const t3 = pd({ cabecalho: 'transparente', primeira_dobra: 'dividida' });
  const t4 = pd({ secoes: { ...dnaBase.secoes, cantos: 'retos' } });
  const t5 = pd({ secoes: { ...dnaBase.secoes, cantos: 'redondos' } });
  check('4. paraDirecao: cabeçalho transparente só na abertura imersiva com foto; sem foto, a abertura tipográfica e capa 0; cantos retos ou suaves',
    t1.abertura === 'imersiva' && t1.topo === 'transparente' && t1.capa === 1 && t2.abertura === 'tipografica' && t2.topo === 'solido' && t2.capa === 0 && t3.abertura === 'dividida' && t3.topo === 'solido' && t4.cantos === 'retos' && t5.cantos === 'suaves',
    JSON.stringify([t1.abertura, t1.topo, t2.abertura, t2.topo, t3.abertura, t3.topo, t4.cantos, t5.cantos]));
  check('4. o projeto criado leva a direção de hoje (estilo, fontes, paleta e cor da marca do DNA)', clinicas.every(c => {
    const d = c.r.projeto.direcao;
    return d.estilo === D.estiloLegado(c.dna.direcao, 'odontologia', c.lead, c.dna.conceito.nome) && d.fontes === fontes.parLegado(c.dna.tipografia, 'odontologia') && d.paleta === cores.paletaLegada(c.dna.paleta, 'odontologia') && d.corMarca === c.dna.paleta.marca;
  }));
  // A trava: só os projetos com o DNA do motor novo
  const naoDna = [null, undefined, {}, { criativo: null }, { criativo: { direcao: 'luxo' } }, { criativo: { versao: 2, direcao: 'luxo' } }, { criativo: { versao: 1, direcao: 'barroca' } }];
  check('4. criativoDe: null sem DNA, com outra versão ou com direção fora do catálogo; o DNA quando é do motor novo', naoDna.every(p => D.criativoDe(p) === null) && D.criativoDe(clinicas[0].lead.previa.projeto) === clinicas[0].dna);
  const legados = ARTE.casos.map(c => ({ rot: c.rotulo, lead: copia(c.lead) }));
  const legadoErrado = legados.filter(({ lead }) => D.criativoDe(lead.previa.projeto) || KP.dnaDe(lead) || /<html[^>]*class="v3 /.test(pagina.pagina(lead, { base: '', agora: AGORA })) || /html\.v3/.test(pagina.css(lead)));
  check(`4. os ${legados.length} projetos de antes do motor novo continuam sem DNA, com a página e o CSS de sempre`, !legadoErrado.length, legadoErrado.map(x => x.rot).join(', '));
  const outroNicho = copia(clinicas[0].lead);
  outroNicho.previa.projeto.criativo.nicho = 'hamburgueria';
  check('4. DNA de um nicho sem adaptador não passa pelo motor novo (a página de sempre)', D.criativoDe(outroNicho.previa.projeto) && KP.dnaDe(outroNicho) === null && !/<html[^>]*class="v3 /.test(pagina.pagina(outroNicho, { base: '', agora: AGORA })));
  check('4. com o DNA: a página e o CSS do motor novo', KP.dnaDe(clinicas[0].lead) === clinicas[0].dna && /html\.v3/.test(pagina.css(clinicas[0].lead)) && /<html[^>]*class="v3 /.test(clinicas[0].html));
  // A foto antes do texto na primeira dobra do celular (src/site/criativo-movel.css): todo DNA novo tem a marca; os
  // projetos guardados antes dela (os sites já feitos e enviados) não têm, e o CSS deles fica o mesmo
  const MOVEL = require('../src/site/criativo/tokens').MOVEL;
  check('4. todo DNA novo leva a marca da foto antes do texto no celular (dna.movel = foto), mesmo com tudo inválido',
    rRuim.dna.movel === 'foto' && rTip.dna.movel === 'foto' && clinicas.every(c => c.dna.movel === 'foto') && casos.every(c => D.criativoDe(c.lead.previa.projeto).movel === 'foto'));
  const comCss = copia(clinicas[0].lead);
  comCss.previa.projeto.criativo.css = '.c-h2{letter-spacing:.02em}';
  const semMovel = copia(comCss);
  delete semMovel.previa.projeto.criativo.movel;
  const cssCom = pagina.css(comCss);
  const cssSem = pagina.css(semMovel);
  check('4. o CSS do site com a marca: o mesmo de antes mais a primeira dobra do celular (só até 959 px), antes do estilo exclusivo',
    MOVEL.length > 500 && /@media \(max-width: 959px\)/.test(MOVEL) && cssCom.includes(MOVEL) && cssCom.replace(MOVEL, '') === cssSem && !cssSem.includes('c-dobra-mold > .hero-txt') && cssCom.indexOf(MOVEL) < cssCom.indexOf('@supports (--gbl-ia: 1)'),
    JSON.stringify({ tem: cssCom.includes(MOVEL), igual: cssCom.replace(MOVEL, '') === cssSem }));
  const sitesGuardados = ['criativo-projetos', 'criativo-projetos-barbearia', 'criativo-projetos-pizzaria'].flatMap(n => require(`./fixtures/${n}.json`).casos);
  const mudariam = sitesGuardados.filter(c => D.criativoDe(c.lead.previa.projeto).movel || pagina.css(copia(c.lead)).includes('c-dobra-mold > .hero-txt { order: 0; }')).map(c => c.rotulo);
  check(`4. os ${sitesGuardados.length} sites guardados antes da marca (as travas dos 3 nichos) continuam sem ela: o celular fica como estava`, sitesGuardados.length >= 28 && !mudariam.length, mudariam.join(', '));

  // ─── 5. O estilo exclusivo (css-ia) ──────────────────────────────────────────
  console.log('\n5. O estilo exclusivo (css-ia.conferir)');
  const C = (css) => cssIA.conferir(css);
  // A guarda que o conferidor põe no fim de cada seletor (os selos, os dados legais e os botões ficam de fora)
  const semGuarda = (css) => String(css).split(cssIA.GUARDA).join('');
  const saidas = [];
  const conferido = (css) => { const r = C(css); saidas.push(r.css); return r; };
  // [nome, entrada, o que não pode sobrar na saída]
  const proibidos = [
    ['url(', '.c-dobra{background:url(https://x.com/a.png)}', /url|x\.com/i],
    ['url( com escape', '.c-dobra{background:u\\72l(https://x.com/a.png)}', /\\|x\.com/i],
    ['URL( em maiúsculas', '.c-dobra{background:URL("x.png")}', /url|x\.png/i],
    ['url( disfarçado com comentário', '.c-dobra{background:u/**/rl(x.png)}', /x\.png|rl\(/i],
    ['url ( com espaço', '.c-dobra{background:url (x.png)}', /x\.png/i],
    ['image-set(', '.c-dobra{background-image:image-set("x.png" 1x)}', /image-set|x\.png/i],
    ['@import', '@import url(https://fonts.googleapis.com/css2?family=Lobster);', /@import|googleapis/i],
    ['@import com aspas', '@import "https://fonts.googleapis.com/css2?family=Lobster";', /@import|googleapis/i],
    ['@font-face', '@font-face{font-family:x;src:url(x.woff2)}', /@font-face|woff/i],
    ['fonte externa', '.c-h2{font-family:"Lobster", cursive}', /font-family|lobster/i],
    ['texto escrito pelo CSS', '.c-h2::before{content:"Avaliação 5 estrelas"}', /content|avalia/i],
    ['texto por attr()', '.c-h2::before{content:attr(title)}', /attr|content/i],
    ['texto por escape', '.c-h2::after{content:"\\2605"}', /content|2605/i],
    ['position fixed', '.c-topo{position:fixed;top:0}', /position|top:/i],
    ['position sticky', '.c-topo{position:sticky;top:0}', /position|sticky/i],
    ['véu por cima da dobra (position, inset, z-index)', '.c-dobra::after{content:"";position:absolute;inset:0;z-index:999;background:#000}', /position|inset|z-index/i],
    ['enfeite do tamanho da tela', '.c-dobra::before{content:"";width:100vw;height:100vh;background:#000}', /100v[wh]/i]
  ];
  for (const [nome, css, re] of proibidos) {
    const r = conferido(css);
    check(`5. sai: ${nome}`, !re.test(r.css) && r.removidos.length > 0, `ficou: ${r.css}`);
  }
  const escondem = [
    ['o selo "Imagem ilustrativa" escondido', '.od-aviso-ilus{display:none}'],
    ['o selo com opacity 0', '.c-dobra .od-aviso-ilus{opacity:0}'],
    ['o selo pelo span', '.c-dobra span{visibility:hidden}'],
    ['o selo por escape na classe', '.c-dobra .\\6f d-aviso-ilus{display:none}'],
    ['o selo por atributo', '[class*=selo]{display:none}'],
    ['o selo por :has()', '.c-sec:has(.od-aviso-ilus){display:none}'],
    ['a etiqueta "exemplo" escondida', '.c-oferta .etq-ex{display:none}'],
    ['a etiqueta "exemplo" com tamanho 0', '.c-oferta .etq{font-size:0}'],
    ['o aviso da demonstração escondido', '.gbl{display:none}'],
    ['o aviso da demonstração transparente', '.c-sec .gbl{opacity:0}'],
    ['a barra de agendar fora da tela', '.barra-agendar{transform:translateY(200%)}'],
    ['a barra de agendar deslocada', '.c-barra{transform:translateY(200px)}'],
    ['a barra de agendar escondida', '.c-barra{display:none}'],
    ['os dados legais escondidos', '.c-rodape .od-rt-rodape{display:none}'],
    ['o CRO invisível', '.c-rodape .od-cro{visibility:hidden}'],
    ['o texto do rodapé transparente', '.c-rodape p{color:transparent}'],
    ['o texto do rodapé quase transparente', '.c-rodape p{color:rgba(0,0,0,.1)}'],
    ['o texto do rodapé com tamanho 0', '.c-rodape p{font-size:0}'],
    ['o texto do rodapé apagado', '.c-rodape p{opacity:.2}'],
    ['o botão escondido', '.btn{display:none}'],
    ['o botão transparente', '.btn{opacity:0}'],
    ['o botão sem cor', '.btn-cor{background:transparent;color:transparent}'],
    ['o botão encolhido', '.btn{transform:scale(0)}'],
    ['o botão de 1 px', '.btn{width:1px;height:1px}'],
    ['a sombra que cobre a página', '.c-sec{box-shadow:0 0 0 9999px #000}'],
    ['a margem negativa por cima', '.c-sec{margin-top:-500px}'],
    ['a seção com altura 0', '.c-sec{overflow:hidden;height:0}'],
    ['o recorte que apaga a dobra', '.c-dobra{clip-path:inset(0 0 100% 0)}'],
    ['o cabeçalho escondido pelo id', '#topo{display:none}'],
    ['tudo transparente', '*{opacity:0}'],
    ['o corpo escondido', 'body{display:none}'],
    ['o filtro no site inteiro', 'html{filter:opacity(0)}']
  ];
  for (const [nome, css] of escondem) {
    const r = conferido(css);
    check(`5. sai: ${nome}`, r.css === '' && r.removidos.length > 0, `ficou: ${r.css}`);
  }
  const seletores = [
    ['classe que não é do motor', '.qualquer{color:#000}'],
    ['elemento solto (div)', 'div{color:#000}'],
    [':root com variável', ':root{--c-marca:#000}'],
    ['classe de outra página (agendamento)', '.agendar-form .c-h2{color:#000}']
  ];
  for (const [nome, css] of seletores) {
    const r = conferido(css);
    check(`5. sai: seletor fora do site ou sem classe do motor (${nome})`, r.css === '' && r.removidos.length > 0, `ficou: ${r.css}`);
  }
  const corpo = conferido('body .c-h2{color:#222}');
  check('5. o que sobra fica preso ao site (html.v3 na frente; body sai do seletor) e ganha a guarda no fim', corpo.css === `html.v3 .c-h2${cssIA.GUARDA}{color:#222}`, corpo.css);
  const animacoes = [
    ['animação infinita', '.c-dobra{animation:gira 1s infinite}@keyframes gira{to{transform:rotate(5deg)}}', /infinite|animation/],
    ['animação repetida', '.c-dobra{animation:gira 1s linear 5}@keyframes gira{to{transform:rotate(5deg)}}', /animation/],
    ['animação que termina escondendo', '.c-dobra{animation:some .8s both}@keyframes some{from{opacity:1}to{opacity:0}}', /opacity:0|animation/],
    ['repetição infinita', '.c-h2{animation-iteration-count:infinite}', /infinite/],
    ['transição longa', '.c-h2{transition:all 5s}', /transition/],
    ['animação longa', '.c-h2{animation-duration:10s}', /animation/]
  ];
  for (const [nome, css, re] of animacoes) {
    const r = conferido(css);
    check(`5. sai: ${nome}`, !re.test(r.css) && r.removidos.length > 0, `ficou: ${r.css}`);
  }
  const faixas = [
    ['espaçamento de letras exagerado', '.c-dobra-tit{letter-spacing:2em}'],
    ['rotação grande', '.c-dobra-tit{transform:rotate(45deg)}'],
    ['deslocamento grande', '.c-dobra-tit{transform:translateX(-400px)}'],
    ['!important', '.c-h2{color:#1f6f78 !important}'],
    ['variável própria', '.c-h2{--c-marca:#000}'],
    ['desfoque forte na foto', '.c-foto img{filter:blur(20px)}'],
    ['foto apagada', '.c-foto img{filter:brightness(0)}'],
    ['borda de 9999 px (border-width)', '.c-dobra{border-width:9999px}'],
    ['@media print', '@media print{.c-h2{color:#000}}'],
    ['@supports', '@supports (display:grid){.c-h2{color:#000}}']
  ];
  for (const [nome, css] of faixas) {
    const r = conferido(css);
    check(`5. sai: valor fora da faixa ou regra @ proibida (${nome})`, r.css === '' && r.removidos.length > 0, `ficou: ${r.css}`);
  }
  // O que é bom fica
  const bons = [
    ['transição curta', '.c-h2{transition:color .3s ease}', 'html.v3 .c-h2{transition:color .3s ease}'],
    ['gradiente', '.c-sec{background:linear-gradient(90deg,#fff,#eee)}', 'html.v3 .c-sec{background:linear-gradient(90deg,#fff,#eee)}'],
    ['sombra no texto com a cor do site', '.c-h2{text-shadow:0 2px 0 var(--c-acento)}', 'html.v3 .c-h2{text-shadow:0 2px 0 var(--c-acento)}'],
    ['entrada suave (o nome da animação ganha ia-)', '.c-h2{animation:entra .6s ease both}@keyframes entra{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}', 'html.v3 .c-h2{animation:ia-entra .6s ease both}']
  ];
  for (const [nome, css, fica] of bons) {
    const r = conferido(css);
    check(`5. fica: ${nome}`, semGuarda(r.css).includes(fica) && !r.removidos.length, `${r.css} | ${r.removidos.join('; ')}`);
  }
  const vizinha = conferido('@import url(https://x.com/a.css);.c-h2{color:#111}');
  const media = conferido('@media (min-width:600px){.c-h2{position:fixed}.c-h3{color:#123456}}');
  check('5. a regra boa ao lado da ruim fica (inclusive dentro do @media por largura)', semGuarda(vizinha.css) === 'html.v3 .c-h2{color:#111}' && media.css.includes('@media (min-width:600px)') && semGuarda(media.css).includes('html.v3 .c-h3{color:#123456}') && !/position/.test(media.css), `${vizinha.css} | ${media.css}`);
  const grande = Array.from({ length: 120 }, (_, i) => `.c-sec:nth-child(${i + 1}){border-radius:${i % 20}px;color:#${(0x100000 + i * 40993).toString(16).slice(-6)}}`).join('\n');
  const rGrande = conferido(grande);
  const tamGrande = semGuarda(rGrande.css).length;
  check(`5. estilo acima do tamanho máximo: corta inteiro por regra, até ${cssIA.MAX_SAIDA} caracteres escritos pela IA (a guarda não conta), e registra`,
    grande.length < 9000 && tamGrande <= cssIA.MAX_SAIDA && tamGrande > cssIA.MAX_SAIDA * 0.7 && rGrande.removidos.some(x => /tamanho máximo/.test(x)) && semGuarda(rGrande.css).split('\n').every(l => /^html\.v3 [^{}]+\{[^{}]+\}$/.test(l)),
    `${grande.length} → ${tamGrande} | ${rGrande.removidos.slice(0, 2).join('; ')}`);
  const tudo = [...proibidos, ...escondem, ...seletores, ...animacoes, ...faixas, ...bons].map(x => x[1]).join('\n');
  const rTudo = C(tudo);
  const rDeNovo = C(rTudo.css);
  check('5. conferir duas vezes dá o mesmo resultado (e a segunda não tira nada)', rDeNovo.css === rTudo.css && !rDeNovo.removidos.length && C(rGrande.css).css === rGrande.css, rDeNovo.removidos.join('; '));
  saidas.push(rTudo.css);
  const foraDoSite = [];
  for (const saida of saidas) {
    for (const linha of saida.split('\n').filter(Boolean)) {
      if (/^@keyframes ia-[a-z0-9-]+\{/.test(linha)) continue;
      const corpoLinha = linha.startsWith('@media') ? linha.slice(linha.indexOf('{') + 1, -1) : linha;
      for (const m of semGuarda(corpoLinha).matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const sel of m[1].split(',')) if (!sel.trim().startsWith('html.v3 ')) foraDoSite.push(sel.trim());
    }
  }
  check('5. todo seletor que sobra começa com "html.v3 " (as páginas de agendamento e do painel ficam de fora)', !foraDoSite.length, lista(foraDoSite));
  // Os que escondem pela cor ou cobrem pela largura: saem, ou o CSS do motor prende a cor do protegido com !important,
  // ou todo seletor da regra que sobra tem a guarda (a regra não chega nos selos, nos dados legais nem nos botões)
  const CRIATIVO_CSS = fs.readFileSync(path.join(__dirname, '../src/site/criativo.css'), 'utf8');
  const preso = (seletor, prop) => {
    for (const m of CRIATIVO_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (seletor.test(m[1]) && new RegExp(`(^|;)\\s*${prop}\\s*:[^;]*!important`).test(m[2])) return true;
    return false;
  };
  const COR = 'color';
  const FUNDO = 'background(?:-color)?';
  const furos = [
    ['bordas e contornos pela forma curta ficam na faixa (border, border-top e outline de 9999 px cobririam a página e o botão)', [
      ['.c-sec{border:9999px solid #000}', []],
      ['.c-sec{border-top:9999px solid #000}', []],
      ['.c-dobra .btn{outline:9999px solid #000}', []]
    ]],
    ['os botões não somem pela cor (branco no branco pelo elemento a)', [
      ['.c-dobra a{color:#fff;background:#fff}', [[/\.c-btn-principal(?![\w-])/, [COR, FUNDO]]]],
      ['.c-barra a{color:#ffffff;background:#ffffff}', [[/\.c-barra-btn(?![\w-])/, [COR, FUNDO]]]]
    ]],
    ['os dados legais (responsável técnico e CRO) não somem pela cor (elemento p)', [
      ['.c-rodape p{color:var(--c-escuro)}', [[/\.od-rt-rodape(?![\w-])/, [COR]]]],
      ['.c-rodape p{color:#111;background:#111}', [[/\.od-rt-rodape(?![\w-])/, [COR, FUNDO]]]],
      ['.c-sobre p{color:#fff;background:#fff}', [[/\.od-rt-nome(?![\w-])|\.od-rt\s+p(?![\w-])/, [COR, FUNDO]], [/\.od-rt-tit(?![\w-])|\.od-rt\s+p(?![\w-])/, [COR, FUNDO]]]]
    ]]
  ];
  for (const [nome, entradas] of furos) {
    const ficaram = [];
    for (const [css, alvos] of entradas) {
      const r = C(css);
      const protegido = alvos.length > 0 && alvos.every(([sel, props]) => props.every(p => preso(sel, p)));
      const guardado = alvos.length > 0 && r.css !== '' && [...r.css.matchAll(/([^{}]+)\{[^{}]*\}/g)].every(m => m[1].split(/,(?![^(]*\))/).every(sel => sel.endsWith(cssIA.GUARDA)));
      if (r.css !== '' && !protegido && !guardado) ficaram.push(`${css} → ${r.css}`);
    }
    check(`5. ${nome}`, !ficaram.length, lista(ficaram));
  }
  // A guarda: todo seletor que não é de botão termina nela (antes do enfeite ::before/::after) e não pesa na
  // especificidade; a regra de botão fica sem a guarda, só com as propriedades de acabamento dos botões
  const guardados = C('.c-sec h2,.c-h3{color:#123456}\n.c-dobra::before{content:"";border-radius:4px}\n.c-h2:hover{letter-spacing:.04em}');
  const regrasG = [...guardados.css.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(m => m[1].trim().split(/,(?![^(]*\))/));
  check('5. a guarda vai no fim de cada seletor que não é de botão (antes do ::before), sem mudar a especificidade',
    regrasG.length === 3 && regrasG.flat().length === 4 && regrasG[0].every(x => x.endsWith(cssIA.GUARDA)) && regrasG[1][0] === `html.v3 .c-dobra${cssIA.GUARDA}::before` && regrasG[2][0].endsWith(cssIA.GUARDA)
      && cssIA.GUARDA.startsWith(':where(:not(') && cssIA.PROTEGIDOS.every(c => cssIA.GUARDA.includes(`.${c},.${c} *`)) && !guardados.removidos.length,
    guardados.css);
  const btnBom = C('.c-dobra .btn{border-radius:0;letter-spacing:.1em;box-shadow:0 2px 0 #000}');
  const btnCor = C('.c-dobra .btn{color:#fff;background:#fff;opacity:.4}');
  check('5. regra de botão: sem a guarda, só o acabamento (cor, fundo e transparência saem)',
    btnBom.css === 'html.v3 .c-dobra .btn{border-radius:0;letter-spacing:.1em;box-shadow:0 2px 0 #000}' && !btnBom.removidos.length && btnCor.css === '' && btnCor.removidos.filter(x => /não vale nos botões/.test(x)).length === 3,
    `${btnBom.css} | ${btnCor.css} | ${btnCor.removidos.join('; ')}`);
  const mesmaRegra = [
    ['cinza sobre cinza', '.c-sec{color:#777;background:#888}', false],
    ['branco sobre branco por nomes e rgb()', '.c-sec{color:white;background-color:rgb(250,250,250)}', false],
    ['hsl quase igual', '.c-sec{color:hsl(210,40%,40%);background:hsl(210,40%,46%)}', false],
    ['escuro sobre claro', '.c-sec{color:#111;background:#fff}', true],
    ['cor do site (variável): fica, a conferência no navegador mede', '.c-sec{color:var(--c-tinta);background:var(--c-alt)}', true]
  ];
  const contrasteErrado = [];
  for (const [nome, css, fica] of mesmaRegra) {
    const r = C(css);
    const ok = fica ? r.css !== '' && !r.removidos.length : r.css === '' && r.removidos.some(x => /sem contraste com o fundo da mesma regra/.test(x));
    if (!ok) contrasteErrado.push(`${nome}: ${r.css} | ${r.removidos.join('; ')}`);
  }
  check('5. o texto e o fundo escritos na mesma regra sem contraste (4,5:1) saem juntos; com contraste ou pela cor do site, ficam', !contrasteErrado.length, lista(contrasteErrado));
  const bordas = [
    ['.c-sec{border:2px solid var(--c-linha)}', true], ['.c-dobra{outline:1px solid #000}', true], ['.c-sec{border-top:8px solid #000}', true],
    ['.c-sec{border-left:4px dashed var(--c-acento)}', true], ['.c-sec{border:9px solid #000}', false], ['.c-sec{border-bottom:2px solid #000 9999px}', false],
    ['.c-sec{outline:1em solid #000}', false]
  ];
  const bordaErrada = bordas.filter(([css, fica]) => { const r = C(css); return fica ? !(r.css && !r.removidos.length) : !!r.css; }).map(([css]) => `${css} → ${C(css).css}`);
  check('5. bordas e contornos de até 8 px ficam; acima disso, ou com medida a mais, saem', !bordaErrada.length, lista(bordaErrada));

  // ─── 5b. A conferência do estilo exclusivo no navegador (qa-estilo): só o que o estilo quebrou ─────────────
  console.log('\n5b. A conferência do estilo exclusivo no navegador (comparar e juntarCom)');
  const medida = (mudar = {}) => {
    const m = {
      rolagem: false, sobrepostas: [],
      selos: { '0:0': { ok: true, motivo: '' }, '0:1': { ok: true, motivo: '' }, '5:0': { ok: true, motivo: '' }, '8:0': { ok: true, motivo: '' } },
      textos: {
        t0: { nome: 'h2 "Cuidado"', c: 9.1, min: 4.5, coberto: false, sumiu: '' }, t1: { nome: 'p "Atendemos"', c: 6.2, min: 4.5, coberto: false, sumiu: '' },
        t2: { nome: 'h3 "Clareamento"', c: 8, min: 3, coberto: false, sumiu: '' }, t3: { nome: 'a "Menu"', c: null, min: 4.5, coberto: false, sumiu: 'escondido' }
      }
    };
    for (const [k, v] of Object.entries(mudar)) {
      if (k === 'selos' || k === 'textos') for (const [kk, vv] of Object.entries(v)) m[k][kk] = { ...m[k][kk], ...vv };
      else m[k] = v;
    }
    return m;
  };
  const igual = QE.comparar(medida(), medida());
  const quebrada = medida({ rolagem: true, sobrepostas: ['título × botão'], selos: { '0:1': { ok: false, motivo: 'escondido' }, '5:0': { ok: false, motivo: 'contraste' } }, textos: { t1: { c: 2.1 }, t0: { coberto: true }, t2: { c: null, sumiu: 'cortado' } } });
  const msgs = QE.comparar(quebrada, medida());
  check('5b. página igual com e sem o estilo: nada quebrou', Array.isArray(igual) && !igual.length, igual.join('; '));
  check('5b. com o estilo quebrando: rolagem, abertura sobreposta, selo escondido, CRO sem contraste, texto que sumiu (empurrado para fora), texto coberto e contraste baixo',
    msgs.length === 7 && msgs[0] === 'rolagem lateral' && /^peças da abertura sobrepostas \(título × botão\)$/.test(msgs[1]) && msgs[2] === 'o selo "Imagem ilustrativa" ficou escondido'
      && msgs[3] === 'o CRO ficou sem contraste' && msgs[4] === 'texto sumiu (h3 "Clareamento")' && /^texto coberto \(h2 "Cuidado"\)$/.test(msgs[5]) && /^contraste baixo \(p "Atendemos" 2,1:1\)$/.test(msgs[6]),
    msgs.join(' | '));
  const jaRuim = QE.comparar(quebrada, quebrada);
  check('5b. o que já estava ruim sem o estilo não é culpa dele', !jaRuim.length, jaRuim.join('; '));
  const passageira = medida({ selos: { '8:0': { ok: false, motivo: 'transparente' } }, textos: { t1: { c: 2.1 }, t0: { coberto: true }, t2: { c: null, sumiu: 'transparente' } }, rolagem: true });
  const soUma = QE.comparar(QE.juntarCom(passageira, medida()), medida());
  const soUmaB = QE.comparar(QE.juntarCom(medida(), passageira), medida());
  const nasDuas = QE.comparar(QE.juntarCom(passageira, passageira), medida());
  check('5b. só conta o que fica ruim nas duas medidas com o estilo (uma transição no meio não derruba o estilo)',
    !soUma.length && !soUmaB.length && nasDuas.length === 5 && nasDuas.includes('o botão principal ficou transparente') && nasDuas.includes('texto sumiu (h3 "Clareamento")'), `${soUma.join('; ')} || ${soUmaB.join('; ')} || ${nasDuas.join('; ')}`);
  const jaEscondido = QE.comparar(medida({ textos: { t3: { sumiu: 'escondido' } } }), medida());
  check('5b. o texto que já não aparecia sem o estilo (o menu fechado no celular) não conta', !jaEscondido.length, jaEscondido.join('; '));

  // ─── 6. A página: 12 clínicas, demonstração e oficial ──────────────────────
  console.log('\n6. A página das 12 clínicas do acervo, na demonstração e na oficial');
  const naoMontou = casos.filter(c => !(c.dna && c.dna.direcao === c.caso.bruto.direcao && [c.demo, c.oficial].every(h => new RegExp(`<html lang="pt-BR" class="v3 [^"]*\\bd-${c.dna.direcao}\\b`).test(h))));
  check('6. as 12 clínicas montam no motor novo com a direção pedida (demonstração e oficial)', !naoMontou.length, naoMontou.map(c => c.caso.id).join(', '));
  const semUmH1 = casos.filter(c => h1s(c.demo) !== 1 || h1s(c.oficial) !== 1);
  check('6. exatamente um h1 em cada página', !semUmH1.length, semUmH1.map(c => `${c.caso.id}: ${h1s(c.demo)}/${h1s(c.oficial)}`).join(', '));
  const selosRuins = [];
  let doBanco = 0;
  for (const c of casos) {
    for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) {
      const s = problemasDosSelos(h);
      doBanco += s.banco;
      selosRuins.push(...s.problemas.map(x => `${c.caso.id}/${modo}: ${x}`));
    }
  }
  for (const c of clinicas) {
    const s = problemasDosSelos(c.html);
    doBanco += s.banco;
    selosRuins.push(...s.problemas.map(x => `${c.k.nome}: ${x}`));
  }
  check(`6. o selo "Imagem ilustrativa" está em cada imagem do banco (${doBanco}) e nunca em foto real, na equipe, na estrutura ou no responsável técnico (12 clínicas nos dois modos e as 20 sem IA)`, !selosRuins.length && doBanco > 0, lista(selosRuins));
  const demoSemMarcas = casos.filter(c => !(/class="etq etq-ex"|class="[^"]*\betq-ex\b/.test(c.demo) && /noindex/.test(c.demo) && /\sdata-previa="/.test(c.demo) && /Demonstração não oficial/.test(c.demo) && (!/<html[^>]*\bcom-agenda\b/.test(c.demo) || /Horários de exemplo/.test(c.demo))));
  check('6. demonstração: as etiquetas "exemplo", o aviso dos horários de exemplo na agenda, o noindex e o aviso de demonstração', !demoSemMarcas.length && casos.filter(c => /<html[^>]*\bcom-agenda\b/.test(c.demo)).length >= 10, demoSemMarcas.map(c => c.caso.id).join(', '));
  const exemploNaDemo = casos.filter(c => {
    const itens = c.lead.previa.projeto.textos.catalogo.itens;
    const nEx = itens.filter(i => i.origem === 'exemplo').length;
    return !(itens.every(i => c.demo.includes(`>${i.nome}<`)) && (c.demo.match(/\betq-ex\b/g) || []).length >= nEx);
  });
  check('6. demonstração: todos os tratamentos aparecem, os de exemplo com a etiqueta', !exemploNaDemo.length, exemploNaDemo.map(c => c.caso.id).join(', '));
  const oficialRuim = [];
  for (const c of casos) {
    const h = c.oficial;
    const p = [];
    if (!h.includes('<p class="od-rt-rodape">Responsável técnico: Rafael Nunes Lima · <span class="od-cro">CRO-MG 34567</span></p>')) p.push('sem o responsável técnico e o CRO no rodapé');
    if (/\betq-ex\b/.test(h)) p.push('etiqueta "exemplo"');
    if (/noindex/.test(h)) p.push('noindex');
    if (/\sdata-previa="/.test(h)) p.push('data-previa');
    if (/Demonstração não oficial|Horários de exemplo/.test(h)) p.push('aviso da demonstração');
    for (const i of c.lead.previa.projeto.textos.catalogo.itens) {
      const n = h.split(`>${i.nome}<`).length - 1;
      if (i.origem === 'exemplo' && n) p.push(`tratamento de exemplo "${i.nome}"`);
      if (i.origem !== 'exemplo' && !n) p.push(`tratamento confirmado "${i.nome}" sumiu`);
    }
    if (p.length) oficialRuim.push(`${c.caso.id}: ${p.join(', ')}`);
  }
  check('6. oficial: o responsável técnico com o CRO, só os tratamentos confirmados, sem etiqueta "exemplo", sem noindex e sem aviso de demonstração', !oficialRuim.length, lista(oficialRuim));
  const comAvaliacao = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const t = falaDeAvaliacao(h); if (t) comAvaliacao.push(`${c.caso.id}/${modo}: …${t}…`); }
  for (const c of clinicas) { const t = falaDeAvaliacao(c.html); if (t) comAvaliacao.push(`${c.k.nome}: …${t}…`); }
  check('6. nenhuma página fala de avaliações, estrelas, depoimentos ou da nota do Google', !comAvaliacao.length, lista(comAvaliacao));
  const semMarcas = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const f = marcasQueFaltam(h); if (f.length) semMarcas.push(`${c.caso.id}/${modo}: ${f.join(', ')}`); }
  for (const c of clinicas) { const f = marcasQueFaltam(c.html); if (f.length) semMarcas.push(`${c.k.nome}: ${f.join(', ')}`); }
  check('6. as marcas da conferência e do script das páginas estão em todas (topo, menu, dobra, botões, seções com data-arte e data-c, mapa, dúvidas, abas, carrossel, janelas, barra e rodapé)', !semMarcas.length, lista(semMarcas));
  const ordemOficial = casos.flatMap(c => {
    const s = secoesDaPagina(c.oficial);
    const rot = `${c.caso.id}/oficial`;
    const p = [];
    if (s[s.length - 1] !== 'final') p.push(`${rot}: o final não é a última seção (${s.join('>')})`);
    if (s.some((x, i) => s.indexOf(x) !== i)) p.push(`${rot}: seção repetida (${s.join('>')})`);
    if (['agende', 'faixa_agenda'].includes(s[0])) p.push(`${rot}: abre com ${s[0]}`);
    if (!/<footer[^>]*class="[^"]*\bc-rodape\b/.test(c.oficial.slice(c.oficial.lastIndexOf('id="final"')))) p.push(`${rot}: o rodapé não vem depois do final`);
    return p;
  });
  check('6. oficial: o final por último e o rodapé depois dele, cada seção uma vez e nada de agende abrindo a página', !ordemOficial.length, lista(ordemOficial));
  check('6. sem sorteio: a mesma clínica dá a mesma página (demonstração e oficial)', casos.slice(0, 4).every(c => pagina.pagina(c.lead, { base: 'https://exemplo.com.br', agora: AGORA }) === c.demo && pagina.pagina(c.lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA, consultorio: RT }) === c.oficial));
  check('6. nada até aqui chamou a IA (o servidor falso não recebeu nenhum pedido)', IA.pedidos.length === 0, IA.pedidos.length);

  // ─── 6b. O .zip oficial de uma clínica do motor novo ───────────────────────────
  console.log('\n6b. O .zip oficial de duas clínicas do motor novo');
  {
    const contas = require('../src/agenda/contas');
    const exportar = require('../src/site/exportar');
    const ilustrativas = require('../src/site/ilustrativas');
    const rotas = pagina.ROTAS_EXPORTACAO;
    // Uma clínica com fotos do Google e o estilo exclusivo (luxo) e uma só com imagens do banco (moderna)
    const fotoFalsa = path.join(process.env.DATA_DIR, 'foto-falsa.jpg');
    fs.writeFileSync(fotoFalsa, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    for (const id of ['luxo-ponta', 'moderna-dividida']) {
      const c = casos.find(x => x.caso.id === id);
      const lead = JSON.parse(JSON.stringify(c.lead));
      lead.photos = (lead.photos || []).length ? lead.photos : (lead.previa.fotos || []).map((f, k) => ({ name: `places/teste/photos/${k}` }));
      const x = await contas.consultorios.ativar(lead, { agora: AGORA, consultorio: { responsavel: 'Rafael Nunes Lima', cro: 'mg 34567' } });
      lead.oficial = { codigo: x.conta.codigo, ativadaEm: x.conta.criadaEm };
      const { arquivos, zip } = await exportar.exportar(lead, { agora: AGORA, baixar: async () => ({ file: fotoFalsa }) });
      const zs = zip.toString('utf8'); // o index.html vai sem compressão no .zip
      const html = zs.slice(zs.indexOf('<!doctype html>'), zs.indexOf('</html>') + 7);
      const tema = pagina.css(lead, { rotas });
      const leia = exportar.leiaMe(lead);
      const dna = D.criativoDe(lead.previa.projeto);
      const daFonte = fontes.fontesDe(dna.tipografia, dna.detalhe, '').arquivos.map(a => `assets/${a}`);
      const fontesNoZip = arquivos.filter(a => /\.woff2?$/.test(a));
      check(`6b. ${id}: o .zip leva o estilo das páginas novas (criativo.css), o script de todos e o da odontologia, o tema e o ícone, e não a base de sempre (site.css, odontologia.css)`,
        ['index.html', rotas.criativo, 'assets/site.js', 'assets/odontologia.js', 'assets/tema.css', 'assets/icone.svg', 'LEIA-ME.txt'].every(n => arquivos.includes(n)) &&
        !arquivos.includes('assets/site.css') && !arquivos.includes('assets/odontologia.css'), arquivos.join(', '));
      check(`6b. ${id}: as fontes da direção (no máximo 2 famílias e 4 arquivos), nem uma a mais`,
        fontesNoZip.length >= 1 && fontesNoZip.length <= 4 && fontesNoZip.length === daFonte.length && daFonte.every(a => arquivos.includes(a)), `${fontesNoZip.join(', ')} × ${daFonte.join(', ')}`);
      const locais = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]).concat([...html.matchAll(/srcset="([^"]+)"/g)].flatMap(m => m[1].split(',').map(s => s.trim().split(/\s+/)[0])))
        .filter(u => !/^(?:https?:|mailto:|tel:|data:|\/\/)/.test(u)).map(u => u.replace(/&amp;/g, '&').split('?')[0]);
      const doTema = [...tema.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => m[1]).filter(u => !/^data:/.test(u)).map(u => `assets/${u.split('?')[0]}`);
      const faltam = [...new Set(locais.concat(doTema))].filter(u => !arquivos.includes(u));
      check(`6b. ${id}: tudo o que a página e o tema pedem está no .zip (nada do sistema da GBL, nenhum arquivo faltando)`,
        locais.length >= 5 && !faltam.length && !/\/p\/arquivos|"\/p\//.test(html), `faltam: ${faltam.join(', ')}`);
      const usadas = ilustrativas.usadas(html + tema);
      check(`6b. ${id}: só as imagens ilustrativas que a página usa`, usadas.length > 0 && arquivos.filter(a => a.startsWith('assets/ilustrativas/')).length === usadas.length, `${usadas.length}`);
      check(`6b. ${id}: o oficial com o responsável técnico e o CRO, sem etiqueta "exemplo" e sem aviso de demonstração`,
        html.includes('<p class="od-rt-rodape">Responsável técnico: Rafael Nunes Lima · <span class="od-cro">CRO-MG 34567</span></p>') && !/\betq-ex\b|Demonstração não oficial|noindex/.test(html));
      check(`6b. ${id}: o LEIA-ME cita o criativo.css (e não a base de sempre)`, /assets\/: estilo \(criativo\.css e tema\.css\)/.test(leia) && !/site\.css|odontologia\.css/.test(leia), leia.slice(leia.indexOf('ARQUIVOS')));
      if (c.caso.bruto.css) {
        check(`6b. ${id}: o estilo exclusivo da IA vai no tema do .zip, já conferido (preso ao site)`, /@keyframes ia-brilho\{/.test(tema) && /html\.v3 \.c-valor-marca:where\([^{]*\)\{animation:ia-brilho /.test(tema), tema.slice(-600));
      }
    }
  }

  // ─── 7. A IA simulada ────────────────────────────────────────────────────────
  console.log('\n7. A IA simulada (prompt.js e ia.projetarSiteV3)');
  process.env.ANTHROPIC_API_KEY = 'sk-ant-teste-falsa-0000000000000000';
  process.env.ANTHROPIC_BASE_URL = URL_IA;
  const ia = require('../src/ia');
  const previa = require('../src/previa');
  const qa = require('../src/site/qa');
  const conferirAntes = qa.conferir;
  const assinaturasAntes = qa.assinaturas;
  qa.conferir = async () => ({ disponivel: false, ok: true, erros: [], avisos: ['Sem conferência visual: o Chromium não está instalado no servidor.'], tetos: {}, medidas: {}, interacoes: {}, capturas: [] });
  qa.assinaturas = async (lst) => lst.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));
  const novaIA = (id, nome) => ({ ...copia(fx.CLINICA), id, name: nome, photos: [], status: 'novo' });
  try {
    // Resposta normal
    const lOk = novaIA('ia-normal', 'Odonto Sol');
    lOk.previa = { versao: 2, slug: 'ia-normal-teste', fotos: [], contato: { nome: 'Gabriel', wa: '5511900000000' }, criadaEm: '2026-12-06T10:00:00.000Z', expiraEm: '2026-12-30T12:00:00.000Z' };
    const ctxOk = motor.contexto(lOk, { fotos: [] });
    const escolhida = ctxOk.curta.lista[1].id;
    const criativoIA = {
      direcao: escolhida, conceito: 'Cuidado de perto', resumo: 'Uma clínica de bairro com agenda aberta.', porque: 'Atende de segunda a sexta no centro.',
      personalidade: 'direta e gentil', sensacao: 'confiança', modo: '', cor_fundo: '', cor_texto: '', cor_marca: '', cor_destaque: '', cor_escura: '',
      tipografia: '', detalhe: '', elementos: [], primeira_dobra: '', cabecalho: '', barra_celular: '', titulos: '', botao_forma: '', botao_preenchimento: '', botao_caixa: '',
      separador: '', ritmo: '', respiro: '', grade: '', cantos: '', movimento: '', intensidade: '', foto_tratamento: '', foto_enquadramento: '', secundario: 'whatsapp',
      plano: [], css: '.c-h2{letter-spacing:.02em}'
    };
    IA.respostas.push(() => ({ json: respostaDaIA(lOk, criativoIA) }));
    const n0 = IA.pedidos.length;
    let rOk = null;
    let eOk = null;
    try { rOk = await ia.projetarSiteV3(lOk, { fotos: [], imagens: [], contexto: ctxOk, motivo: 'teste' }); } catch (e) { eOk = e; }
    check('7. resposta normal: uma chamada só', !eOk && IA.pedidos.length - n0 === 1 && rOk.tentativas === 1, eOk ? eOk.message : IA.pedidos.length - n0);
    const pedido = (IA.pedidos[n0] || {}).body || {};
    const sys = Array.isArray(pedido.system) ? pedido.system : [];
    check('7. as instruções vão em 2 blocos guardados em cache por 1 hora: o texto comum (com o catálogo de direções e as tipografias) e o guia do nicho',
      sys.length === 2 && sys.every(b => b.type === 'text' && b.cache_control && b.cache_control.type === 'ephemeral' && b.cache_control.ttl === '1h')
      && sys[0].text === pv3.SISTEMA_V3 && sys[1].text === pv3.GUIAS_V3.odontologia && pv3.SISTEMA_V3.includes(F.catalogoParaIA()) && pv3.SISTEMA_V3.includes(fontes.catalogoParaIA().tips),
      JSON.stringify(sys.map(b => [b.type, b.cache_control, String(b.text).length])));
    const msgs = Array.isArray(pedido.messages) ? pedido.messages : [];
    const blocos = msgs[0] && Array.isArray(msgs[0].content) ? msgs[0].content : [];
    const textoPedido = blocos.length ? blocos[blocos.length - 1].text : '';
    const esperado = pv3.pedidoV3(lOk, { fotos: [], curta: ctxOk.curta, recentes: ctxOk.recentes });
    check('7. o pedido da empresa fica fora do cache: a ficha, a lista curta e os sites recentes, sem o catálogo',
      msgs.length === 1 && msgs[0].role === 'user' && !JSON.stringify(msgs).includes('cache_control') && textoPedido === esperado && textoPedido.includes('<ficha>')
      && textoPedido.includes(sinais.paraIA(ctxOk.curta)) && textoPedido.includes('Direções dos últimos sites') && !textoPedido.includes(F.catalogoParaIA()),
      textoPedido.slice(0, 160));
    const formato = pedido.output_config && pedido.output_config.format;
    check('7. o formato da resposta é o SCHEMA_V3 (só a estrutura, sem listas de opções), em streaming e com espaço para a resposta inteira',
      formato && formato.type === 'json_schema' && JSON.stringify(formato.schema) === JSON.stringify(pv3.SCHEMA_V3) && !JSON.stringify(pv3.SCHEMA_V3).includes('"enum"') && pedido.stream === true && pedido.max_tokens === 32000,
      JSON.stringify({ tipo: formato && formato.type, stream: pedido.stream, max: pedido.max_tokens }));
    const direto = pv3.conferirV3(respostaDaIA(lOk, criativoIA), lOk, { totalFotos: 0 });
    check('7. conferirV3: a resposta normal vira projeto (análise e textos conferidos) e a direção crua (bruto), sem problemas',
      !direto.problemas.length && direto.projeto && direto.projeto.textos && direto.projeto.analise && direto.bruto.direcao === escolhida && rOk && rOk.bruto && rOk.bruto.direcao === escolhida,
      direto.problemas.join(' '));
    if (rOk) {
      const rc = motor.criar(lOk, rOk.projeto, { bruto: rOk.bruto, ctx: ctxOk, origem: 'ia' });
      const dnaOk = D.criativoDe(rc.projeto);
      check('7. com a IA, a direção dela fica (a 2ª da lista curta), com origem ia, o conceito dela e o estilo exclusivo conferido, sem outra chamada',
        dnaOk && dnaOk.direcao === escolhida && dnaOk.origem === 'ia' && dnaOk.conceito.nome === 'Cuidado de perto' && semGuarda(dnaOk.css) === 'html.v3 .c-h2{letter-spacing:.02em}' && /^Direção criativa: /.test(rc.eventos[0][1]) && IA.pedidos.length - n0 === 1,
        dnaOk ? `${dnaOk.direcao}/${escolhida} ${dnaOk.origem} "${dnaOk.css}" ${rc.eventos[0][1].slice(0, 60)}` : rc.eventos.map(e => e.join(' ')).join(' / '));
    }
    // Recusada, fora do formato e cortada: a chamada falha como problema da empresa (não pausa o robô) e o site sai sem
    // IA, com a primeira direção da lista curta, sem chamar a IA de novo
    const RUINS = [
      ['recusada', () => ({ texto: '', stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } }), /recusou/],
      ['fora do formato', () => ({ texto: 'Desculpe, não consigo montar esse projeto agora.' }), /fora do formato/],
      ['cortada', () => ({ texto: '{"analise":{"argumento":"Uma clínica de bair', stop_reason: 'max_tokens' }), /cortada/]
    ];
    motor.ligar('odontologia');
    for (const [i, [nome, resposta, motivo]] of RUINS.entries()) {
      const nomeClinica = ['Odonto Brisa', 'Odonto Vale', 'Odonto Lume'][i];
      const l1 = novaIA(`ia-${i}-direto`, nomeClinica);
      const ctx1 = motor.contexto(l1, { fotos: [] });
      IA.respostas.push(resposta);
      const a = IA.pedidos.length;
      let e1 = null;
      try { await ia.projetarSiteV3(l1, { fotos: [], imagens: [], contexto: ctx1, motivo: 'teste' }); } catch (e) { e1 = e; }
      check(`7. resposta ${nome}: o pedido falha como problema da empresa (não pausa o robô), depois de uma chamada só`, e1 && e1.tipo === 'empresa' && motivo.test(e1.message) && IA.pedidos.length - a === 1, e1 ? `${e1.tipo}: ${e1.message} (${IA.pedidos.length - a} chamadas)` : 'não falhou');
      // O fluxo de verdade (src/previa.js): a montagem segue sem IA
      const l2 = novaIA(`ia-${i}`, nomeClinica);
      leads.all().push(l2);
      const primeira = motor.contexto(l2, { fotos: [] }).curta.lista[0].id;
      IA.respostas.push(resposta);
      const b = IA.pedidos.length;
      let e2 = null;
      try { await previa.preparar(l2, { motivo: 'manual' }); } catch (e) { e2 = e; }
      const pv = l2.previa || {};
      const dna = D.criativoDe(pv.projeto);
      const hist = (pv.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
      check(`7. resposta ${nome} na montagem: uma chamada só, e o site sai sem IA com a primeira direção da lista curta`,
        !e2 && IA.pedidos.length - b === 1 && pv.origem === 'padrao' && dna && dna.origem === 'padrao' && dna.direcao === primeira && pv.projeto.arte && motivo.test(pv.aviso || '') && hist.some(x => /Direção criativa \(sem IA\)/.test(x)),
        `${e2 ? e2.message : ''} chamadas=${IA.pedidos.length - b} origem=${pv.origem} dna=${dna && dna.direcao}/${primeira} aviso=${pv.aviso}`);
    }
  } finally {
    motor.ligar('odontologia', false);
    qa.conferir = conferirAntes;
    qa.assinaturas = assinaturasAntes;
    process.env.ANTHROPIC_API_KEY = '';
    delete process.env.ANTHROPIC_BASE_URL;
  }
  check('7. ao todo, 7 chamadas à IA simulada (1 normal e 2 para cada resposta ruim) e nenhuma resposta programada sobrando', IA.pedidos.length === 7 && !IA.respostas.length, `${IA.pedidos.length} chamadas, ${IA.respostas.length} sobrando`);

  servidor.close();
  console.log(`\nTempo: ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  console.log(`${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
