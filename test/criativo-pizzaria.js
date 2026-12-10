/**
 * Testes da pizzaria no motor de direção criativa (src/site/criativo/pizzaria.js e plano.js), sem navegador, sem
 * internet e sem IA de verdade (a IA é um servidor falso aqui mesmo, que conta as chamadas; nada antes da parte 7 pode
 * chamá-la):
 * 1. Motor e variedade: 20 pizzarias fictícias montadas sem IA, uma depois da outra (cada uma entra nos sites recentes
 *    da seguinte): direções e primeiras dobras variadas, nenhuma combinação repetida, a direção é a primeira da lista
 *    curta, a página monta e a ordem das seções só nas regras que valem sempre (final por último, rodapé depois dele,
 *    cada seção com conteúdo uma vez e sem conteúdo fora), sem sorteio; o plano da IA conferido (outros nomes das
 *    seções, repetidas, desconhecidas ou sem conteúdo, desenhos que não cabem e o final fora do lugar);
 * 2. A lista curta (sinais.js) na pizzaria: sem sorteio, 3 ou 4 direções, sem banco de imagens (a fotográfica e a
 *    imersiva pedem fotos da própria pizzaria), o forno a lenha, o alto padrão, a pizzaria de família, a vegana e o bar;
 * 3. Contraste das paletas e a direção de hoje que acompanha o DNA (o .zip);
 * 4. O plano (plano.js): as trocas da conferência nas 8 pizzarias do acervo, a correção automática pelas medições no
 *    navegador (correcoes, com a faixa de pedido, e a estrutura com as restrições) e as diferenças do histórico;
 * 5. As fotos: as partes da página com foto (partesComFoto), o limite do trecho sem foto da conferência
 *    (previa.limitesSemBanco) e o tamanho das fotos da galeria;
 * 6. A página das 8 pizzarias do acervo (criativo-casos-pizzaria.js), na demonstração e no oficial: um h1, as
 *    etiquetas "exemplo", nenhum preço, nada sobre avaliações, as marcas da conferência, os convites levam ao
 *    formulário do pedido da própria página (e não ao WhatsApp), o formulário (entrega ou retirada; sem entrega quando a
 *    pizzaria não entrega), a reserva e o .zip oficial;
 * 7. A IA simulada: as instruções em cache (o texto comum e o guia da pizzaria), o pedido, a resposta normal e as
 *    respostas recusada, fora do formato e cortada (o site sai sem IA, com a primeira da lista curta, sem chamar a IA
 *    de novo).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
delete process.env.ANTHROPIC_BASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-pizzaria-'));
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
const sinais = require('../src/site/criativo/sinais');
const motor = require('../src/site/criativo/motor');
const pv3 = require('../src/site/criativo/prompt');
const A = require('../src/site/criativo/pizzaria');
const KP = require('../src/site/criativo/pagina');
const QO = require('../src/site/qa-odontologia');
const fx = require('./fixtures/sites');
const { CASOS, leadDe } = require('./fixtures/criativo-casos-pizzaria');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const lista = (xs, n = 6) => `${xs.slice(0, n).join(' | ')}${xs.length > n ? ` (+${xs.length - n})` : ''}`;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const AGORA = new Date('2026-12-06T15:00:00Z');

// ─── Leitura do HTML (as mesmas de test/criativo-barbearia.js) ─────────────────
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
const AVALIACAO = /avaliacoes|elogi|depoimento|estrelas|\b4[,.][5-9]\b|\b\d+ (avaliacoes|opinioes|clientes satisfeitos)/;
const falaDeAvaliacao = (html) => { const t = semAcento(pedacosDoHtml(html).join(' \n ')); const m = AVALIACAO.exec(t); return m ? t.slice(Math.max(0, m.index - 40), m.index + 40) : ''; };
const h1s = (html) => (html.match(/<h1[\s>]/g) || []).length;
const secoesDaPagina = (html) => [...html.matchAll(/<section [^>]*data-arte="([a-z_]+):/g)].map(m => m[1]);
/** Os endereços dos links de um pedaço do HTML (com &amp; desfeito). */
const linksDe = (trecho) => [...trecho.matchAll(/<a [^>]*href="([^"]*)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
/** O HTML de um elemento pelo id (ou ''). */
function blocoDe(html, id) {
  const { els } = arvore(html);
  const e = els.find(x => x.id === id);
  return e ? html.slice(e.ini, e.fim) : '';
}
/** O endereço do botão principal da primeira dobra (o primeiro botão cheio). */
const principalDe = (html) => (/<a class="btn btn-cor[^"]*"[^>]*href="([^"]+)"/.exec(blocoDe(html, 'inicio')) || [])[1] || '';
/** Os convites da página (os links com a marca data-agendar), com o endereço de cada um. */
const convitesDe = (trecho) => [...trecho.matchAll(/<a [^>]*>/g)].map(m => m[0]).filter(a => /\sdata-agendar[\s>]/.test(a)).map(a => ((/href="([^"]*)"/.exec(a) || [])[1] || ''));

/** As marcas que o script das páginas e a conferência no navegador procuram (componentes.js). */
function marcasQueFaltam(html) {
  const { els, aberto } = arvore(html);
  const falta = [];
  if (aberto.length) falta.push(`HTML sem fechar: ${aberto.join(' > ')}`);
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
  if (hero && !dentro(hero, e => comCls(e, 'acoes') && dentro(e, x => comCls(x, 'btn')))) falta.push('#inicio .acoes .btn');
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
  if (arte.includes('galeria') && !tem(e => comCls(e, 'c-gal-foto') && comAttr(e, 'data-full'))) falta.push('.c-gal-foto[data-full] (a ampliação das fotos)');
  // O pedido: com os pedidos online (a classe com-pedidos), o cardápio do pedido (outra página) e a seção do pedido
  // online; sem eles, o formulário da página (site.js). E a barra do celular, que a pizzaria sempre tem
  if (/<html[^>]*\bcom-pedidos\b/.test(html)) {
    if (!/href="\/p\/[^"]+\/cardapio"[^>]*\sdata-agendar/.test(html)) falta.push('a[href$="/cardapio"][data-agendar] (o convite do pedido online)');
    if (!tem(e => comCls(e, 'c-pz-acomp'))) falta.push('.c-pz-acomp (o acompanhamento do pedido online)');
  } else if (!tem(e => e.id === 'form-acao' && e.tag === 'form' && comAttr(e, 'data-acao') && comAttr(e, 'novalidate'))) falta.push('form#form-acao[data-acao][novalidate]');
  if (!tem(e => e.id === 'barra-agendar' && comCls(e, 'barra-agendar') && comCls(e, 'c-barra'))) falta.push('.barra-agendar.c-barra#barra-agendar');
  if (!tem(e => e.tag === 'footer' && comCls(e, 'rodape') && comCls(e, 'c-rodape'))) falta.push('footer.rodape.c-rodape');
  return falta;
}

/**
 * A ordem das seções, só no que vale sempre: o final por último no plano e o rodapé depois dele, cada seção uma vez, as
 * que a pizzaria tem dentro e as sem conteúdo fora (a faixa de pedido é opcional), sem a estrutura da odontologia (arte)
 * e a página mostra a ordem do plano.
 */
function problemasDaOrdem(rot, lead, html) {
  const p = [];
  const projeto = lead.previa.projeto;
  const dna = D.criativoDe(projeto);
  if (!dna) return [`${rot}: sem DNA`];
  if (projeto.arte) p.push(`${rot}: a pizzaria ficou com a estrutura da odontologia (arte)`);
  const plano = dna.plano.map(s => s.secao);
  const f = A.fatosDaDobra(A.fatos(lead), dna.primeira_dobra);
  const presentes = A.presentes(f);
  if (plano[plano.length - 1] !== 'rodape' || plano[plano.length - 2] !== 'final') p.push(`${rot}: o plano não termina em final > rodapé (${plano.join('>')})`);
  const repetidas = plano.filter((s, i) => plano.indexOf(s) !== i);
  if (repetidas.length) p.push(`${rot}: seção repetida (${repetidas.join(', ')})`);
  for (const s of presentes) if (!plano.includes(s)) p.push(`${rot}: ${s} tem conteúdo e ficou de fora`);
  for (const s of plano) if (s !== 'rodape' && s !== 'faixa_pedido' && !presentes.has(s)) p.push(`${rot}: ${s} entrou sem conteúdo`);
  const ruins = dna.plano.filter(s => s.secao !== 'rodape' && !A.cabeDesenho(s.secao, s.desenho, f));
  if (ruins.length) p.push(`${rot}: desenho que não cabe (${ruins.map(s => `${s.secao}:${s.desenho}`).join(', ')})`);
  if (html) {
    const naPagina = secoesDaPagina(html);
    const esperado = plano.filter(s => s !== 'rodape');
    if (naPagina.join('>') !== esperado.join('>')) p.push(`${rot}: a página (${naPagina.join('>')}) não mostra a ordem do plano (${esperado.join('>')})`);
    if (!/<footer[^>]*class="[^"]*\bc-rodape\b/.test(html.slice(html.lastIndexOf('id="final"')))) p.push(`${rot}: o rodapé não vem depois do final`);
  }
  return p;
}

// ─── As 20 pizzarias fictícias (sem IA) ───────────────────────────────────────
const SEMANA = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
const horas = (dias) => SEMANA.map((d, i) => `${d}: ${dias[i] || 'Fechado'}`);
const NOITE = horas(['', '18:00 – 23:30', '18:00 – 23:30', '18:00 – 23:30', '18:00 – 23:30', '18:00 – 23:59', '18:00 – 23:30']);
const JANTAR = horas(['', '18:00 – 22:00', '18:00 – 22:00', '18:00 – 22:00', '18:00 – 22:00', '18:00 – 22:00', '18:00 – 21:30']);
const ALMOCO = horas(['11:00 – 22:00', '11:00 – 22:00', '11:00 – 22:00', '11:00 – 22:00', '11:00 – 22:00', '11:00 – 22:00', '11:00 – 22:00']);
const FIM = horas(['', '', '', '18:00 – 22:00', '18:00 – 22:00', '18:00 – 22:00', '18:00 – 22:00']);
const POUCOS = horas(['', '', '', '', '19:00 – 22:00', '19:00 – 22:00', '19:00 – 22:00']);
const TODO_DIA = SEMANA.map(d => `${d}: Atendimento 24 horas`);
const sv = (...nomes) => nomes.map(label => ({ label, value: true }));
const nao = (...nomes) => nomes.map(label => ({ label, value: false }));
// A cor média das fotos (os 6 últimos dígitos da assinatura): quente, fria, verde, neutra e escura
const COR = { quente: 'c07840', frio: '3a6ea8', verde: '4a9a52', neutro: '8a8a8a', escuro: '2a2420' };
/** As fotos preparadas de mentira ('d' deitada, 'p' em pé), com assinaturas bem diferentes entre si. */
function fotos(nome, formatos, { luz = 0.5, clima = 'neutro' } = {}) {
  return [...formatos].map((fmt, k) => ({
    i: k, name: `places/x/photos/${k + 1}`, autor: `Cliente ${String.fromCharCode(65 + (k % 5))}.`, daEmpresa: k % 2 === 0,
    w: fmt === 'd' ? 1600 : 1200, h: fmt === 'd' ? 1067 : 1600, luz,
    dh: `${crypto.createHash('sha256').update(`${nome}-${k}`).digest('hex').slice(0, 16)}${COR[clima]}`
  }));
}
// services: o que muda em relação à pizzaria de exemplo (com Delivery, Retirada no local e Comer no local marcados)
const PIZZARIAS = [
  { nome: 'Forno a Lenha do Bairro', priceLevel: '$$', types: ['italian_restaurant'], summary: 'Pizza napolitana assada no forno a lenha.', hours: NOITE, fotos: ['dpdpd', { luz: 0.45, clima: 'quente' }] },
  { nome: 'Pizzaria Família Rossi', services: sv('Bom para crianças'), summary: 'Pizzaria de família, com rodízio no fim de semana.', hours: ALMOCO, fotos: ['dpd', { luz: 0.62, clima: 'quente' }] },
  { nome: 'Slice Bar', services: sv('Cerveja', 'Música ao vivo'), types: ['bar'], summary: 'Pizza em fatias, chopp e música ao vivo.', hours: NOITE, fotos: ['ppdpdp', { luz: 0.18, clima: 'escuro' }] },
  { nome: 'Pizza Express 24h', priceLevel: '$', summary: 'Delivery a noite toda.', hours: TODO_DIA, fotos: [''] },
  { nome: 'Trattoria Bella Napoli', priceLevel: '$$$', types: ['italian_restaurant'], summary: 'Pizza napolitana de fermentação natural.', hours: FIM, fotos: ['ddddd', { luz: 0.2, clima: 'escuro' }] },
  { nome: 'Pizzaria Verde Vida', services: sv('Opções vegetarianas'), types: ['vegan_restaurant'], summary: 'Pizzas veganas e vegetarianas de massa integral.', hours: JANTAR, fotos: ['dpdp', { luz: 0.66, clima: 'verde' }] },
  { nome: 'Pizza Box', priceLevel: '$', services: nao('Comer no local'), types: ['meal_delivery'], summary: 'Só delivery e retirada, com pedido pelo WhatsApp.', hours: JANTAR, fotos: ['p', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Cantina do Nonno', services: sv('Vinho', 'Aceita reservas'), types: ['italian_restaurant'], summary: 'Cantina italiana tradicional, com massas e pizzas.', hours: JANTAR, fotos: ['dpdpdpdd', { luz: 0.4, clima: 'quente' }] },
  { nome: 'Pizzaria do Bairro', summary: '', hours: JANTAR, fotos: ['d', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Maison Pizza Gourmet', priceLevel: '$$$$', types: ['fine_dining_restaurant'], summary: 'Pizzas autorais e carta de vinhos.', hours: POUCOS, fotos: ['ddpdd', { luz: 0.22, clima: 'escuro' }] },
  { nome: 'Pizza Kids Park', services: sv('Bom para crianças', 'Cardápio infantil'), summary: 'Rodízio de pizza com espaço para as crianças.', hours: ALMOCO, fotos: ['dpdp', { luz: 0.65, clima: 'quente' }] },
  { nome: 'Garagem Pizza & Chopp', services: sv('Cerveja', 'Bom para ver jogos'), types: ['pub'], summary: 'Pizza, chopp artesanal e sinuca num ambiente de oficina.', hours: NOITE, fotos: ['ddpd', { luz: 0.24, clima: 'neutro' }] },
  { nome: 'Pizzaria Essencial', priceLevel: '$$$', summary: 'Poucos sabores, feitos com calma.', hours: FIM, fotos: ['dd', { luz: 0.72, clima: 'neutro' }] },
  { nome: 'Pizza Arte Urbana', summary: 'Pizzaria com grafite nas paredes.', hours: NOITE, fotos: ['ddpdpdpdd', { luz: 0.4, clima: 'neutro' }] },
  { nome: 'Pizzaria Pão Quente', summary: 'Pizza caseira, do jeito da vó.', hours: ALMOCO, fotos: ['dpd', { luz: 0.55, clima: 'quente' }] },
  { nome: 'Pizza no Ponto', priceLevel: '$', services: nao('Comer no local'), types: ['fast_food_restaurant'], summary: 'Entrega rápida e preço justo.', hours: ALMOCO, fotos: ['p', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Pizzeria Nova York', summary: 'Fatias grandes ao estilo de Nova York.', hours: JANTAR, fotos: ['dpdpdd', { luz: 0.6, clima: 'neutro' }] },
  { nome: 'Pizzaria Jardim', services: sv('Mesas ao ar livre', 'Aceita cachorros'), summary: 'Mesas ao ar livre no jardim.', hours: FIM, fotos: ['dpdp', { luz: 0.64, clima: 'verde' }] },
  { nome: 'Pizzaria da Praça', summary: 'Na praça principal da cidade.', hours: JANTAR, fotos: ['ddp', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Pizzaria Salão Dom Pepe', services: [...nao('Delivery', 'Retirada no local'), ...sv('Aceita reservas')], summary: 'Só salão, com reserva de mesa.', hours: FIM, fotos: ['pd', { luz: 0.45, clima: 'frio' }] }
];
function novaPizzaria(k, i) {
  const lead = copia(fx.PIZZARIA);
  lead.id = `pzm-${String(i + 1).padStart(2, '0')}`;
  lead.name = k.nome;
  lead.summary = k.summary;
  lead.hours = k.hours;
  lead.types = k.types || [];
  // Os serviços de exemplo com as trocas desta pizzaria (marca, desmarca ou acrescenta)
  const trocas = new Map((k.services || []).map(s => [s.label, s.value]));
  lead.services = lead.services.map(s => (trocas.has(s.label) ? { ...s, value: trocas.get(s.label) } : s))
    .concat((k.services || []).filter(s => !fx.PIZZARIA.services.some(x => x.label === s.label)));
  if (k.priceLevel) lead.priceLevel = k.priceLevel;
  const fs_ = fotos(k.nome, k.fotos[0], k.fotos[1]);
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
 * A resposta normal da IA (os textos do projeto de exemplo com o nome da pizzaria) com a direção criativa dada. O
 * subtítulo sem o bairro, que o rótulo já diz (o bairro duas vezes na abertura é um aviso que pede a reescrita: src/ia.js).
 */
function respostaDaIA(lead, criativo, titulos = []) {
  const base = JSON.parse(JSON.stringify(fx.PROJETO_PIZZARIA).split('Pizzaria Dom Bastião').join(lead.name).split('Dom Bastião').join(lead.name));
  base.textos.abertura.subtitulo = 'Delivery, retirada ou salão. Monte o pedido aqui e mande direto pelo WhatsApp.';
  return { analise: base.analise, criativo, fotos: { capa: 0, foco: 'centro', itens: [] }, textos: base.textos, titulos_secoes: titulos };
}

(async () => {
  const inicio = Date.now();
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const URL_IA = `http://127.0.0.1:${servidor.address().port}`;

  // ─── 1. Motor e variedade ────────────────────────────────────────────────────
  console.log('\n1. Motor e variedade: 20 pizzarias fictícias sem IA, uma depois da outra');
  const pizzarias = [];
  for (const [i, k] of PIZZARIAS.entries()) {
    const lead = novaPizzaria(k, i);
    const padrao = pj.projetoPadrao(lead, { totalFotos: lead.previa.fotos.length });
    lead.previa.projeto = copia(padrao);
    const ctx = motor.contexto(lead, { fotos: lead.previa.fotos });
    const r = motor.criar(lead, lead.previa.projeto, { bruto: {}, ctx, origem: 'padrao' });
    // A mesma entrada de novo (cópias da pizzaria, do projeto e do contexto)
    const r2 = motor.criar(copia(lead), copia(padrao), { bruto: {}, ctx: copia(ctx), origem: 'padrao' });
    lead.previa.projeto = r.projeto;
    leads.all().push(lead);
    const dna = D.criativoDe(r.projeto);
    const html = dna ? pagina.pagina(lead, { base: '', agora: AGORA }) : '';
    pizzarias.push({ k, lead, ctx, r, r2, dna, html, padrao });
  }
  const semDna = pizzarias.filter(c => !(c.dna && c.dna.versao === 1 && c.dna.origem === 'padrao' && c.dna.nicho === 'pizzaria' && !c.r.projeto.arte && c.r.projeto.direcao.estilo && c.dna.plano.length >= 5));
  check('1. as 20 pizzarias saem com o DNA do motor novo (versão 1, origem padrão, nicho pizzaria), o plano, a direção de hoje e sem a estrutura da odontologia', !semDna.length, semDna.map(c => c.k.nome).join(', '));
  const comErro = pizzarias.filter(c => !(c.r.eventos.length === 2 && c.r.eventos.every(e => e[0] === 'estrutura') && /^Plano: /.test(c.r.eventos[1][1])));
  check('1. nenhum plano falhou (os registros são de estrutura, com o plano; nenhum de erro)', !comErro.length, lista(comErro.map(c => `${c.k.nome}: ${c.r.eventos.map(e => e.join(' ')).join(' / ')}`)));
  check('1. sem IA, o registro diz "Direção criativa (sem IA)" e mostra a lista curta', pizzarias.every(c => /^Direção criativa \(sem IA\): .*Lista curta: /.test(c.r.eventos[0][1])), pizzarias[0].r.eventos[0][1]);
  const foraDaPrimeira = pizzarias.filter(c => c.dna && c.dna.direcao !== c.ctx.curta.lista[0].id);
  check('1. sem IA, a direção é a primeira da lista curta', !foraDaPrimeira.length, lista(foraDaPrimeira.map(c => `${c.k.nome}: ${c.dna.direcao} (lista ${c.ctx.curta.lista.map(x => x.id).join(', ')})`)));
  check('1. o DNA guarda a lista curta, e a pizzaria não tem fotos do banco de imagens', pizzarias.every(c => c.dna && JSON.stringify(c.dna.lista) === JSON.stringify(c.ctx.curta.lista.map(x => x.id)) && !c.ctx.banco.length && !(c.dna.banco_recentes || []).length));
  const direcoes = new Set(pizzarias.map(c => c.dna && c.dna.direcao));
  const dobras = new Set(pizzarias.map(c => c.dna && c.dna.primeira_dobra));
  const cabecalhos = new Set(pizzarias.map(c => c.dna && c.dna.cabecalho));
  check(`1. variedade: pelo menos 8 direções diferentes nas 20 pizzarias (${direcoes.size})`, direcoes.size >= 8, [...direcoes].join(', '));
  check(`1. variedade: pelo menos 8 primeiras dobras (${dobras.size}) e 5 cabeçalhos (${cabecalhos.size}) diferentes`, dobras.size >= 8 && cabecalhos.size >= 5, `${[...dobras].join(', ')} | ${[...cabecalhos].join(', ')}`);
  const tuplas = pizzarias.map(c => (c.dna ? [c.dna.direcao, c.dna.primeira_dobra, c.dna.cabecalho, c.dna.plano.map(s => s.secao).join('>')].join('|') : c.k.nome));
  const iguais = tuplas.filter((t, i) => tuplas.indexOf(t) !== i);
  check('1. nenhuma pizzaria repete a direção, a primeira dobra, o cabeçalho e a ordem das seções de outra', !iguais.length, lista(iguais));
  const planos = pizzarias.map(c => c.dna.plano.map(s => `${s.secao}:${s.desenho}`).join('>'));
  const planosIguais = planos.filter((p, i) => planos.indexOf(p) !== i);
  check('1. nenhuma pizzaria repete o plano inteiro (a ordem e o desenho de cada seção) de outra', !planosIguais.length, lista(planosIguais));
  const ordens = new Set(pizzarias.map(c => c.dna.plano.map(s => s.secao).join('>')));
  const primeiras = new Set(pizzarias.map(c => c.dna.plano[0].secao));
  check(`1. a ordem das seções muda com a direção: pelo menos 12 ordens (${ordens.size}) e 4 primeiras seções diferentes (${primeiras.size}) nas 20`, ordens.size >= 12 && primeiras.size >= 4, [...primeiras].join(', '));
  const recentesErrados = pizzarias.filter((c, i) => c.ctx.recentes.length !== Math.min(i, 20) || c.ctx.recentes.some((d, j) => d !== pizzarias[i - 1 - j].lead.previa.projeto.criativo));
  check('1. cada pizzaria vê os DNAs das anteriores, do mais novo ao mais velho', !recentesErrados.length, recentesErrados.map(c => c.k.nome).join(', '));
  const malMontadas = pizzarias.filter(c => !(c.html && new RegExp(`<html lang="pt-BR" class="v3 [^"]*\\bnicho-pizzaria\\b[^"]*\\bd-${c.dna.direcao}\\b`).test(c.html) && h1s(c.html) === 1));
  check('1. a página das 20 pizzarias monta no motor novo (classes v3, nicho-pizzaria e da direção, um h1)', !malMontadas.length, malMontadas.map(c => c.k.nome).join(', '));
  const ordem20 = pizzarias.flatMap(c => problemasDaOrdem(c.k.nome, c.lead, c.html));
  check('1. ordem das seções (20 pizzarias): final por último, rodapé depois, cada seção uma vez, com conteúdo dentro, sem conteúdo fora e desenhos que cabem', !ordem20.length, lista(ordem20));
  const semFotoComFoto = pizzarias.filter(c => c.lead.previa.fotos.length === 0 && c.dna.primeira_dobra !== 'tipografica');
  check('1. pizzaria sem foto: a primeira dobra tipográfica (sem banco de imagens, nenhuma foto de outro lugar)', !semFotoComFoto.length && pizzarias.some(c => !c.lead.previa.fotos.length), semFotoComFoto.map(c => c.k.nome).join(', '));
  const instaveis = pizzarias.filter(c => JSON.stringify(c.r2.projeto) !== JSON.stringify(c.r.projeto) || JSON.stringify(c.r2.eventos) !== JSON.stringify(c.r.eventos));
  check('1. sem sorteio: a mesma pizzaria com o mesmo contexto dá o mesmo projeto (direção, plano e textos)', !instaveis.length, instaveis.map(c => c.k.nome).join(', '));
  check('1. sem sorteio: a mesma página duas vezes dá o mesmo HTML', pagina.pagina(pizzarias[8].lead, { base: '', agora: AGORA }) === pizzarias[8].html && pagina.pagina(pizzarias[13].lead, { base: '', agora: AGORA }) === pizzarias[13].html);
  const decisoes = ['src/site/criativo/pizzaria.js', 'src/site/criativo/plano.js', 'src/site/criativo/barbearia.js'];
  const comSorteio = decisoes.filter(f => /Math\.random/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')));
  check('1. nenhum módulo das decisões da pizzaria usa Math.random', !comSorteio.length, comSorteio.join(', '));
  // O projeto sem IA só com o que a ficha diz: sem entrega, nada de receber em casa; sem retirada, nada de retirar
  {
    const textoDe = (c) => semAcento(pedacosDoHtml(c.html).join(' \n '));
    const salao = pizzarias.find(c => c.k.nome === 'Pizzaria Salão Dom Pepe');
    const box = pizzarias.find(c => c.k.nome === 'Pizza Box');
    const tSalao = textoDe(salao);
    check('1. sem IA, a pizzaria só de salão (sem entrega e sem retirada) não promete entrega nem retirada (passos, vantagens e dúvidas)',
      !/receba|recebe em casa|retire|retirar|retirada no local|entrega ou retirada|endereco de entrega/.test(tSalao) && /nao fazemos entrega nem retirada/.test(tSalao),
      (tSalao.match(/.{0,40}(receb|retir|entrega).{0,40}/g) || []).slice(0, 4).join(' | '));
    // Os sites novos têm os pedidos online (a marca no DNA): o passo final e a finalização do pedido oferecem os dois
    const dbBox = require('../src/pedidos/exemplo').demonstracao(box.lead, { agora: AGORA });
    check('1. sem IA, a pizzaria com entrega e retirada continua com os dois (o passo "Entrega ou retirada" e a finalização do pedido online)',
      /entrega ou retirada/.test(textoDe(box)) && box.html.includes(`/p/${box.lead.previa.slug}/cardapio`) && dbBox.config.entrega.ativa && dbBox.config.retirada.ativa && !/id="f-endereco"/.test(box.html));
    // As páginas já feitas que completam as dúvidas com o projeto padrão (e as prévias antigas só de textos) ficam iguais
    const leg = pj.projetoPadrao(salao.lead, { legado: true }).textos;
    const novo = pj.projetoPadrao(salao.lead).textos;
    const entregaDe = (t) => (t.perguntas.itens.find(q => q.pergunta === 'Vocês fazem entrega?') || {}).resposta;
    check('1. o legado (páginas já feitas) mantém os textos de antes; só o projeto novo segue a ficha de entrega e retirada',
      leg.passos.itens[2].titulo === 'Receba ou retire' && entregaDe(leg) === 'No momento, não fazemos entrega. Peça pelo WhatsApp e retire no local.'
        && novo.passos.itens[2].titulo === 'Confirmamos o pedido' && entregaDe(novo) === 'No momento, não fazemos entrega nem retirada. Chame no WhatsApp para combinar.'
        && JSON.stringify(pj.projetoPadrao(box.lead, { legado: true })) === JSON.stringify(pj.projetoPadrao(box.lead)),
      JSON.stringify([leg.passos.itens[2], entregaDe(leg), novo.passos.itens[2], entregaDe(novo)]));
  }

  // O plano da IA conferido: outros nomes, repetidas, desconhecidas, sem conteúdo, desenhos que não cabem e o final fora do lugar
  {
    const zero = pizzarias.find(c => !c.lead.previa.fotos.length);
    const l = copia(zero.lead);
    l.previa.projeto = copia(zero.padrao);
    const bruto = {
      direcao: 'minimalista',
      plano: [{ secao: 'final', desenho: 'foto' }, { secao: 'menu', desenho: 'abas' }, { secao: 'formulario', desenho: 'cartao' }, { secao: 'galeria', desenho: 'mosaico' },
        { secao: 'blog', desenho: 'lista' }, { secao: 'cardapio', desenho: 'lista' }, { secao: 'sobre', desenho: 'colagem' }, { secao: 'passos', desenho: 'explosao' }, { secao: 'rodape', desenho: 'claro' }]
    };
    const r = motor.criar(l, l.previa.projeto, { bruto, ctx: zero.ctx, origem: 'ia' });
    const dna = D.criativoDe(r.projeto);
    const plano = dna ? dna.plano.map(s => `${s.secao}:${s.desenho}`) : [];
    const ev = r.trocas.join('; ');
    const temTroca = (re) => r.trocas.some(x => re.test(x));
    check('1. o plano da IA conferido: os outros nomes viram as seções da pizzaria ("menu" → cardápio, "formulario" → pedido, "passos" → como pedir) e a repetida sai',
      plano.filter(s => s.startsWith('cardapio:')).length === 1 && plano[0] === 'cardapio:abas' && plano[1] === 'pedido:cartao' && plano.some(s => s.startsWith('como:')), plano.join(' > '));
    check('1. o plano da IA conferido: seção desconhecida e galeria sem fotos saem (com a troca registrada); o final vai para o fim e o rodapé pedido fica',
      !plano.some(s => /^(blog|galeria):/.test(s)) && temTroca(/plano: galeria saiu \(a pizzaria não tem conteúdo para ela\)/) && plano[plano.length - 2].startsWith('final:') && plano[plano.length - 1] === 'rodape:claro', `${plano.join(' > ')} | ${ev}`);
    check('1. o plano da IA conferido: desenho que não cabe vira a reserva com o motivo (colagem sem foto, final com foto sem foto e desenho desconhecido)',
      !plano.includes('sobre:colagem') && temTroca(/plano: sobre colagem → \w+ \(sem foto para o Sobre\)/) && !plano.includes('final:foto') && temTroca(/plano: final foto → \w+ \(sem foto livre deitada\)/) && temTroca(/plano: como pedir explosao → \w+ \(desenho desconhecido\)/),
      `${plano.join(' > ')} | ${ev}`);
    check('1. o plano da IA conferido: as seções que a pizzaria tem e o plano não citou entram (localização, dúvidas)', plano.some(s => s.startsWith('localizacao:')) && plano.some(s => s.startsWith('duvidas:')), plano.join(' > '));
  }

  // As 8 pizzarias do acervo (criativo-casos-pizzaria.js): demonstração e oficial. Aqui, como os sites feitos antes dos
  // pedidos online (sem a marca no DNA): o pedido pelo formulário da própria página. Os pedidos online têm o teste deles
  // (test/pedidos.js)
  const casos = CASOS.map((caso) => {
    const { lead, trocas, slug } = leadDe(caso, { agora: AGORA });
    delete lead.previa.projeto.criativo.pedidos;
    return {
      caso, lead, trocas, slug, dna: D.criativoDe(lead.previa.projeto),
      demo: pagina.pagina(lead, { base: 'https://exemplo.com.br', agora: AGORA }),
      oficial: pagina.pagina(lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA })
    };
  });
  const ordem8 = casos.flatMap(c => problemasDaOrdem(c.caso.id, c.lead, c.demo));
  check('1. ordem das seções (8 pizzarias do acervo, com o plano da IA): as mesmas regras', !ordem8.length, lista(ordem8));

  // ─── 2. A lista curta ────────────────────────────────────────────────────────
  console.log('\n2. A lista curta (sinais.js) na pizzaria');
  const op = (lead, extra = {}) => ({ fotos: lead.previa.fotos, nicho: 'pizzaria', recentes: [], fotosDoBanco: false, ...extra });
  const pz = (nome) => pizzarias.find(c => c.k.nome === nome).lead;
  const lenha = pz('Forno a Lenha do Bairro');
  const c1 = sinais.listaCurta(lenha, op(lenha));
  check('2. sem sorteio: os mesmos dados dão a mesma lista (também numa cópia da pizzaria)', JSON.stringify(c1) === JSON.stringify(sinais.listaCurta(lenha, op(lenha))) && JSON.stringify(c1) === JSON.stringify(sinais.listaCurta(copia(lenha), op(lenha))));
  const malFormadas = pizzarias.filter(c => {
    const l = c.ctx.curta.lista;
    return !(l.length >= 3 && l.length <= 4 && l.every((x, i) => i === 0 || l[i - 1].pontos >= x.pontos) && l.every(x => c.ctx.curta.permitidas.includes(x.id))
      && (l.length < 4 || l[0].pontos - l[3].pontos <= 5) && l[0].motivos.length >= 1);
  });
  check('2. 3 ou 4 direções, da que mais combina para a que menos combina, todas permitidas, a 4ª só a até 5 pontos da 1ª e a 1ª com um fato da pizzaria', !malFormadas.length, lista(malFormadas.map(c => `${c.k.nome}: ${c.ctx.curta.lista.map(x => `${x.id} ${x.pontos}`).join(', ')}`)));
  const pt = sinais.pontuar(lenha, op(lenha));
  check('2. forno a lenha e napolitana: artesanal em primeiro na lista curta, à frente de tecnológica, com o motivo', c1.lista[0].id === 'artesanal' && pt.pontos.artesanal > pt.pontos.tecnologica && pt.motivos.artesanal.includes('faz à moda artesanal'),
    `${c1.lista.map(x => x.id).join(', ')} | artesanal ${pt.pontos.artesanal}, tecnológica ${pt.pontos.tecnologica}`);
  const luxo = pz('Maison Pizza Gourmet');
  const cl = sinais.listaCurta(luxo, op(luxo));
  check('2. alto padrão ($$$$, restaurante requintado, fotos escuras): luxo na lista curta, urbana e humanizada fora', cl.lista.some(x => x.id === 'luxo') && !cl.lista.some(x => ['urbana', 'humanizada'].includes(x.id)), cl.lista.map(x => x.id).join(', '));
  const kids = pz('Pizza Kids Park');
  const ck = sinais.listaCurta(kids, op(kids));
  check('2. pizzaria que atende crianças: humanizada na lista curta, luxo e industrial fora', ck.lista.some(x => x.id === 'humanizada') && !ck.lista.some(x => ['luxo', 'industrial'].includes(x.id)), ck.lista.map(x => x.id).join(', '));
  const verde = pz('Pizzaria Verde Vida');
  const cv = sinais.listaCurta(verde, op(verde));
  check('2. pizzaria vegana com fotos verdes: orgânica em primeiro na lista curta', cv.lista[0].id === 'organica', cv.lista.map(x => x.id).join(', '));
  const bar = pz('Slice Bar');
  const cb = sinais.listaCurta(bar, op(bar));
  check('2. bar de pizza com chopp e música ao vivo, aberto até tarde: urbana e imersiva na lista curta, humanizada e minimalista fora', ['urbana', 'imersiva'].every(id => cb.lista.some(x => x.id === id)) && !cb.lista.some(x => ['humanizada', 'minimalista'].includes(x.id)), cb.lista.map(x => x.id).join(', '));
  // Sem banco de imagens: a fotográfica pede 4 fotos boas da pizzaria e a imersiva, uma
  const perm = (lead, fts) => sinais.listaCurta(lead, op(lead, { fotos: fts })).permitidas;
  const pequenas = fotos('pequenas', 'ddddd').map(f => ({ ...f, w: 400, h: 300 }));
  check('2. sem foto: nem fotográfica nem imersiva (a pizzaria não tem banco de imagens)', !perm(lenha, []).includes('fotografica') && !perm(lenha, []).includes('imersiva'));
  check('2. com 1 a 3 fotos: imersiva sim, fotográfica não; com 4 fotos boas ou mais, as duas (fotos pequenas não contam)',
    perm(lenha, fotos('x', 'd')).includes('imersiva') && !perm(lenha, fotos('x', 'ddd')).includes('fotografica') && perm(lenha, fotos('x', 'dddd')).includes('fotografica') && !perm(lenha, pequenas).includes('fotografica') && !perm(lenha, pequenas).includes('imersiva'));
  const semCabe = pizzarias.filter(c => c.ctx.curta.lista.some(x => (x.id === 'fotografica' && c.lead.previa.fotos.length < 4) || (x.id === 'imersiva' && !c.lead.previa.fotos.length)));
  check('2. a lista curta das 20 pizzarias nunca traz direção que as fotos dela não comportam', !semCabe.length, semCabe.map(c => c.k.nome).join(', '));
  const usado = (direcao, nicho = 'pizzaria') => ({ versao: 1, nicho, direcao });
  const muitos = Array.from({ length: 8 }, () => usado('artesanal'));
  const cm = sinais.listaCurta(lenha, op(lenha, { recentes: muitos }));
  const pos = (c, id) => c.lista.findIndex(x => x.id === id);
  check('2. a direção muito usada nas pizzarias recentes desce na lista curta (ou sai dela), mas continua permitida', (pos(cm, 'artesanal') === -1 || pos(cm, 'artesanal') > pos(c1, 'artesanal')) && cm.permitidas.includes('artesanal'), `${c1.lista.map(x => x.id).join(', ')} → ${cm.lista.map(x => x.id).join(', ')}`);
  const cOutro = sinais.listaCurta(lenha, op(lenha, { recentes: Array.from({ length: 8 }, () => usado('artesanal', 'barbearia')) }));
  check('2. a mesma direção usada em outro nicho pesa menos que no mesmo nicho', sinais.pontuar(lenha, op(lenha, { recentes: Array.from({ length: 8 }, () => usado('artesanal', 'barbearia')) })).pontos.artesanal > sinais.pontuar(lenha, op(lenha, { recentes: muitos })).pontos.artesanal && pos(cOutro, 'artesanal') <= Math.max(pos(cm, 'artesanal'), 0) + 3);

  // ─── 3. Contraste e a direção de hoje ────────────────────────────────────────
  console.log('\n3. Contraste das paletas e a direção de hoje que acompanha o DNA');
  // tom: 'cor' (a seção na cor da marca), 'outros' (base, alternado e escuro) ou todos
  const paresRuins = (p, tom = '') => cores.paresDosTons(cores.tonsDe(p))
    .filter(([nome]) => !tom || (tom === 'cor') === nome.startsWith('cor:'))
    .filter(([, fg, bg, min]) => !(temas.contraste(fg, bg) >= min - 1e-9))
    .map(([nome, fg, bg, min]) => `${nome} ${fg} sobre ${bg}: ${temas.contraste(fg, bg).toFixed(2)} < ${min}`);
  const dnas = [...pizzarias.map(c => [c.k.nome, c.dna]), ...casos.map(c => [c.caso.id, c.dna])];
  const ruins = dnas.flatMap(([rot, dna]) => paresRuins(dna.paleta, 'outros').map(x => `${rot}: ${x}`));
  check(`3. as paletas das ${dnas.length} pizzarias passam no contraste prometido nos tons base, alternado e escuro`, !ruins.length, lista(ruins));
  const ruinsCor = dnas.flatMap(([rot, dna]) => paresRuins(dna.paleta, 'cor').map(x => `${rot}: ${x}`));
  check(`3. as paletas das ${dnas.length} pizzarias passam no contraste prometido na seção da cor da marca`, !ruinsCor.length, lista(ruinsCor));
  const modos = new Set(dnas.map(([, d]) => d.paleta.modo));
  check('3. claro e escuro aparecem nessas pizzarias', modos.has('claro') && modos.has('escuro'), [...modos].join(', '));
  const legadoRuim = [];
  for (const [rot, lead] of [...pizzarias.map(c => [c.k.nome, c.lead]), ...casos.map(c => [c.caso.id, c.lead])]) {
    const dna = D.criativoDe(lead.previa.projeto);
    for (const capa of [0, 1]) {
      const d = D.paraDirecao(dna, 'pizzaria', { capa, foco: 'centro', fotos: [], lead });
      const pal = temas.PALETAS[d.paleta];
      const prob = [];
      if (!d.estilo.startsWith(F.DIRECOES[dna.direcao].nome) || d.estilo.length > 140) prob.push(`estilo "${d.estilo}"`);
      if (!temas.PARES[d.fontes] || !temas.parDoNicho(d.fontes, 'pizzaria') || d.fontes !== fontes.parLegado(dna.tipografia, 'pizzaria')) prob.push(`fontes ${d.fontes}`);
      if (!pal || pal.base !== (dna.paleta.modo === 'escuro' ? 'escuro' : 'claro') || !temas.paletaDoNicho(d.paleta, 'pizzaria')) prob.push(`paleta ${d.paleta}`);
      if (d.corMarca !== dna.paleta.marca) prob.push('cor da marca');
      if (d.cantos !== (dna.secoes.cantos === 'retos' ? 'retos' : 'suaves')) prob.push(`cantos ${d.cantos}`);
      if (capa ? d.abertura !== (D.ABERTURA[dna.primeira_dobra] || 'dividida') : d.abertura !== 'tipografica' || d.capa !== 0) prob.push(`abertura ${d.abertura} (capa ${capa})`);
      if (prob.length) legadoRuim.push(`${rot}/capa ${capa}: ${prob.join(', ')}`);
    }
  }
  check('3. paraDirecao nos 28 DNAs: o estilo com o nome da direção, as fontes e a paleta de hoje da pizzaria (mesma base), a cor da marca, os cantos e a abertura', !legadoRuim.length, lista(legadoRuim));
  check('3. o projeto criado leva a direção de hoje (estilo, fontes, paleta e cor da marca do DNA)', pizzarias.every(c => {
    const d = c.r.projeto.direcao;
    return d.estilo === D.estiloLegado(c.dna.direcao, 'pizzaria', c.lead, c.dna.conceito.nome) && d.fontes === fontes.parLegado(c.dna.tipografia, 'pizzaria') && d.paleta === cores.paletaLegada(c.dna.paleta, 'pizzaria') && d.corMarca === c.dna.paleta.marca;
  }));
  check('3. com o DNA da pizzaria: a página e o CSS do motor novo; o mesmo DNA sem adaptador (outro nicho) fica na página de sempre', (() => {
    const outro = copia(pizzarias[0].lead);
    outro.previa.projeto.criativo.nicho = 'hamburgueria';
    return KP.dnaDe(pizzarias[0].lead) === pizzarias[0].dna && /html\.v3/.test(pagina.css(pizzarias[0].lead)) && D.criativoDe(outro.previa.projeto) && KP.dnaDe(outro) === null && !/<html[^>]*class="v3 /.test(pagina.pagina(outro, { base: '', agora: AGORA }));
  })());

  // ─── 4. O plano: a conferência, a correção automática e as diferenças ────────
  console.log('\n4. O plano (plano.js): a conferência, a correção automática pelas medições e as diferenças');
  const TROCAS_ESPERADAS = {
    'artesanal-dividida': [], 'urbana-letreiro': [], 'imersiva-ponta': ['plano: final foto → faixa_cor (sem foto livre deitada)'], 'minimalista-tipografica': [],
    'classica-moldura': ['plano: final foto → tipografico (sem foto livre deitada)'], 'moderna-colagem': [],
    'organica-arco': ['plano: final cartao → tipografico (sem foto livre deitada)'], 'editorial-revista': []
  };
  const trocasErradas = casos.filter(c => JSON.stringify(c.trocas.filter(t => t.startsWith('plano:'))) !== JSON.stringify(TROCAS_ESPERADAS[c.caso.id]));
  check('4. as 8 pizzarias do acervo: o plano da IA só troca o que não cabe nas fotos dela, com o motivo', !trocasErradas.length, lista(trocasErradas.map(c => `${c.caso.id}: ${c.trocas.join('; ')}`)));
  const caso = (id) => casos.find(c => c.caso.id === id);
  const dnaDe = (id) => caso(id).dna;
  const corr = (id, problemas, anteriores) => A.correcoes(dnaDe(id), problemas, anteriores);
  // Espaço vazio, laterais vazias e foto esticada: o desenho sai
  const rLat = corr('urbana-letreiro', [{ tipo: 'lateral', largura: 1440, valor: 900, limite: 600, secoes: ['cardapio:mosaico'] }]);
  check('4. correcoes: laterais vazias numa seção tiram o desenho dela, com o motivo', rLat && JSON.stringify(rLat.restricoes.evitar) === '["cardapio:mosaico"]' && rLat.motivos[0] === 'cardápio mosaico sai (laterais vazias de 900 px no computador)', JSON.stringify(rLat));
  const rVaz = corr('artesanal-dividida', [{ tipo: 'vazio', largura: 360, valor: 320, limite: 240, secoes: ['como:numerado'] }, { tipo: 'esticada', largura: 1440, valor: 0.6, limite: 0.75, secoes: ['galeria:grade'] }]);
  check('4. correcoes: espaço vazio e foto esticada tiram o desenho de cada seção', rVaz && JSON.stringify(rVaz.restricoes.evitar) === '["como:numerado","galeria:grade"]' && rVaz.motivos.length === 2 && rVaz.motivos[0] === 'como pedir numerado sai (espaço vazio de 320 px no celular)' && /foto esticada no computador/.test(rVaz.motivos[1]), JSON.stringify(rVaz));
  const rFaixa = corr('urbana-letreiro', [{ tipo: 'lateral', largura: 1440, valor: 700, limite: 600, secoes: ['faixa_pedido:convite', 'rodape:gigante', 'inventada:x'] }]);
  check('4. correcoes: a faixa de pedido, o rodapé e seção fora do plano não são trocados (nada a corrigir)', rFaixa === null, JSON.stringify(rFaixa));
  // Trecho sem foto: as seções do trecho medido (as que estão no plano)
  const rFoto = corr('artesanal-dividida', [{ tipo: 'sem_foto', largura: 360, valor: 5.22, limite: 5, secoes: ['cardapio:lista', 'como:numerado', 'sobre:lado', 'inventada:x'] }, { tipo: 'sem_foto', largura: 1440, valor: 2.8, limite: 2.4, secoes: ['como:numerado', 'pedido:destaque'] }]);
  check('4. correcoes: trecho sem foto põe uma seção com foto no meio do trecho medido (as seções das duas larguras), com um motivo só',
    rFoto && JSON.stringify(rFoto.restricoes.apertar.foto) === '["cardapio","como","sobre","pedido"]' && rFoto.motivos.length === 1 && rFoto.motivos[0] === 'trecho sem foto de 5,22 telas no celular: uma seção com foto no meio', JSON.stringify(rFoto));
  // Convites longe: primeiro a faixa de pedido; com ela, o pedido vai para o meio (os textos falam em pedir, não em agendar)
  const rConv = corr('editorial-revista', [{ tipo: 'convites', largura: 1440, valor: 2.9, limite: 2.3, secoes: ['galeria:tira', 'duvidas:indice', 'pedido:tipografico'] }]);
  check('4. correcoes: convites para pedir longe põem a faixa de pedido (com as seções do trecho), com o motivo em palavras da pizzaria', rConv && JSON.stringify(rConv.restricoes.faixa) === '["galeria","duvidas","pedido"]' && !rConv.restricoes.apertar.convite && rConv.motivos[0] === 'faixa de pedido entra (convites para pedir longe no computador)', JSON.stringify(rConv));
  const rConv2 = corr('editorial-revista', [{ tipo: 'convites', largura: 1440, valor: 2.5, limite: 2.3, secoes: ['galeria:tira', 'duvidas:indice'] }], rConv.restricoes);
  check('4. correcoes: com a faixa já posta e os convites ainda longe, o pedido vai para o meio', rConv2 && JSON.stringify(rConv2.restricoes.faixa) === JSON.stringify(rConv.restricoes.faixa) && JSON.stringify(rConv2.restricoes.apertar.convite) === '["galeria","duvidas"]' && rConv2.motivos[0] === 'convites para pedir longe no computador: o convite vai para o meio', JSON.stringify(rConv2));
  const rFaixaNoPlano = corr('urbana-letreiro', [{ tipo: 'convites', largura: 1440, valor: 2.5, limite: 2.3, secoes: ['galeria:tira', 'como:faixa'] }]);
  check('4. correcoes: com a faixa já no plano da IA, o pedido vai para o meio', rFaixaNoPlano && !rFaixaNoPlano.restricoes.faixa && JSON.stringify(rFaixaNoPlano.restricoes.apertar.convite) === '["galeria","como"]', JSON.stringify(rFaixaNoPlano));
  check('4. correcoes: os mesmos problemas com as restrições que já valem não mudam nada (null)', corr('artesanal-dividida', [{ tipo: 'sem_foto', largura: 360, valor: 5.22, limite: 5, secoes: ['cardapio:lista'] }], rFoto.restricoes) === null && corr('urbana-letreiro', [{ tipo: 'lateral', largura: 1440, valor: 900, limite: 600, secoes: ['cardapio:mosaico'] }], rLat.restricoes) === null && corr('editorial-revista', [{ tipo: 'convites', largura: 1440, valor: 2.5, limite: 2.3, secoes: ['duvidas:indice'] }], rConv2.restricoes) === null);
  check('4. correcoes: problemas que não são da estrutura (texto, contraste, botão na primeira dobra) não mudam nada (null)', corr('artesanal-dividida', [{ tipo: 'texto', largura: 360, valor: 1, limite: 0, secoes: ['cardapio:lista'] }, { tipo: 'contraste', largura: 1440, valor: 3, limite: 4.5, secoes: ['como:numerado'] }, { tipo: 'agendar_dobra', largura: 360, valor: 0, limite: 1 }]) === null && A.correcoes(null, [{ tipo: 'vazio', largura: 360, valor: 400, secoes: ['cardapio:lista'] }]) === null);
  // A estrutura com as restrições (a rodada 1 da correção automática; os problemas são os medidos no navegador)
  const est = (id, restricoes) => {
    const l = copia(caso(id).lead);
    const r = A.estrutura(l, { restricoes, fatosDaClinica: A.fatos(l) });
    return { r, ordem: r.criativo.plano.map(s => s.secao), plano: r.criativo.plano.map(s => `${s.secao}:${s.desenho}`), difs: A.diferencas(caso(id).dna, r.criativo) };
  };
  const eLat = est('urbana-letreiro', rLat.restricoes);
  check('4. estrutura: o desenho que deu laterais vazias sai e vira outro que cabe (o resto do plano fica)',
    !eLat.plano.includes('cardapio:mosaico') && eLat.plano.some(s => s.startsWith('cardapio:')) && eLat.r.trocas.some(t => /^plano: cardápio mosaico → \w+ \(a correção pelas medições tirou\)$/.test(t)) && eLat.difs.length === 1 && /^cardápio: mosaico → \w+$/.test(eLat.difs[0]),
    `${eLat.plano.join(' > ')} | ${eLat.r.trocas.join('; ')} | ${eLat.difs.join('; ')}`);
  const eFoto = est('artesanal-dividida', { evitar: [], faixa: false, apertar: { foto: ['pedido', 'duvidas'] } });
  check('4. estrutura: trecho sem foto (artesanal): a galeria vai para o meio do trecho medido, entre o pedido e as dúvidas',
    eFoto.ordem.join('>') === 'cardapio>como>sobre>pedido>galeria>duvidas>localizacao>final>rodape' && eFoto.r.trocas.filter(t => t.startsWith('plano:')).join('; ') === 'plano: galeria foi para o meio do trecho sem foto',
    `${eFoto.ordem.join('>')} | ${eFoto.r.trocas.join('; ')} | ${eFoto.difs.join('; ')}`);
  const eFoto2 = est('urbana-letreiro', { evitar: [], faixa: false, apertar: { foto: ['cardapio', 'faixa_pedido', 'como'] } });
  check('4. estrutura: trecho sem foto no começo (urbana): o final ganha foto e a galeria vai para o meio do trecho, entre o cardápio e a faixa de pedido',
    eFoto2.ordem.join('>') === 'cardapio>galeria>faixa_pedido>como>sobre>pedido>localizacao>duvidas>final>rodape' && eFoto2.r.trocas.includes('plano: galeria foi para o meio do trecho sem foto')
      && eFoto2.r.trocas.some(t => /^plano: final faixa_cor → \w+ \(trecho sem foto\)$/.test(t)) && !/faixa_cor/.test(eFoto2.plano.find(s => s.startsWith('final:'))),
    `${eFoto2.ordem.join('>')} | ${eFoto2.r.trocas.join('; ')} | ${eFoto2.difs.join('; ')}`);
  const eConv = est('editorial-revista', rConv.restricoes);
  check('4. estrutura: convites longe (editorial): a faixa de pedido entra no meio do trecho sem convite, entre a galeria e as dúvidas, com o motivo nas palavras da pizzaria',
    eConv.plano.includes('faixa_pedido:convite') && eConv.r.trocas.includes('plano: faixa de pedido entrou (convites para pedir longe)') && eConv.difs.join('; ') === 'faixa de pedido entrou'
      && eConv.ordem.join('>') === 'sobre>cardapio>como>galeria>faixa_pedido>duvidas>pedido>localizacao>final>rodape',
    `${eConv.ordem.join('>')} | ${eConv.r.trocas.join('; ')} | ${eConv.difs.join('; ')}`);
  // Um plano montado (como a IA faria) com a faixa já posta e o trecho sem convite entre a galeria e as dúvidas
  const P = (txt) => txt.split(' > ').map(x => { const [secao, desenho] = x.split(':'); return { secao, desenho, tom: '' }; });
  const estPlano = (id, plano, restricoes) => {
    const l = copia(caso(id).lead);
    l.previa.projeto.criativo.plano = P(plano);
    const r = A.estrutura(l, { restricoes, fatosDaClinica: A.fatos(l) });
    return { r, ordem: r.criativo.plano.map(s => s.secao), plano: r.criativo.plano.map(s => `${s.secao}:${s.desenho}`) };
  };
  const PLANO_CONV = 'cardapio:lista > faixa_pedido:convite > pedido:destaque > sobre:lado > galeria:grade > duvidas:acordeao > como:cartoes > localizacao:dividido > final:foto > rodape:colunas';
  const eConv2 = estPlano('artesanal-dividida', PLANO_CONV, { evitar: [], faixa: false, apertar: { convite: ['galeria', 'duvidas', 'como'] } });
  const eConv2Sem = estPlano('artesanal-dividida', PLANO_CONV, {});
  check('4. estrutura: com a faixa no plano e os convites ainda longe, o pedido vai para o meio do trecho sem convite (entre a galeria e as dúvidas)',
    eConv2Sem.plano.join(' > ') === PLANO_CONV && eConv2.plano.includes('faixa_pedido:convite') && eConv2.r.trocas.filter(t => t.startsWith('plano:')).join('; ') === 'plano: pedido foi para o meio do trecho sem convite'
      && eConv2.ordem.join('>') === 'cardapio>faixa_pedido>sobre>galeria>pedido>duvidas>como>localizacao>final>rodape',
    `${eConv2.ordem.join('>')} | ${eConv2.r.trocas.join('; ')}`);
  // O pedido já no meio do trecho (entre o como pedir em cartões e a galeria): nada muda e nada vai para o histórico
  const PLANO_NO_MEIO = 'cardapio:lista > faixa_pedido:convite > sobre:lado > como:cartoes > pedido:destaque > galeria:grade > duvidas:acordeao > localizacao:dividido > final:foto > rodape:colunas';
  const eNoMeio = estPlano('artesanal-dividida', PLANO_NO_MEIO, { evitar: [], faixa: false, apertar: { convite: ['galeria', 'duvidas'] } });
  check('4. estrutura: com o pedido já no meio do trecho, a ordem fica e o histórico não ganha troca à toa',
    eNoMeio.plano.join(' > ') === PLANO_NO_MEIO && !eNoMeio.r.trocas.some(t => t.startsWith('plano:')),
    `${eNoMeio.plano.join(' > ')} | ${eNoMeio.r.trocas.join('; ')}`);
  check('4. estrutura: sem restrições, o plano conferido fica como está (nada muda)', CASOS.every(cs => { const e = est(cs.id, {}); return JSON.stringify(e.r.criativo.plano) === JSON.stringify(caso(cs.id).dna.plano) && !e.difs.length; }));
  check('4. diferencas: troca de desenho, seção que entra e sai, a ordem e a primeira dobra (com os nomes da pizzaria)',
    JSON.stringify(A.diferencas({ primeira_dobra: 'dividida', plano: [{ secao: 'cardapio', desenho: 'lista' }, { secao: 'galeria', desenho: 'grade' }, { secao: 'final', desenho: 'foto' }, { secao: 'rodape', desenho: 'escuro' }] },
      { primeira_dobra: 'ponta', plano: [{ secao: 'galeria', desenho: 'grade' }, { secao: 'cardapio', desenho: 'tabela' }, { secao: 'faixa_pedido', desenho: 'convite' }, { secao: 'final', desenho: 'foto' }, { secao: 'rodape', desenho: 'claro' }] }))
    === JSON.stringify(['cardápio: lista → tabela', 'faixa de pedido entrou', 'rodapé: escuro → claro', 'ordem: galeria > cardápio > final', 'primeira dobra: dividida → ponta']) && A.diferencas(null, dnaDe('imersiva-ponta')).length === 0,
    JSON.stringify(A.diferencas({ primeira_dobra: 'dividida', plano: [{ secao: 'cardapio', desenho: 'lista' }] }, { primeira_dobra: 'dividida', plano: [] })));

  // ─── 5. As fotos ─────────────────────────────────────────────────────────────
  console.log('\n5. As fotos: as partes com foto, o limite do trecho sem foto e o tamanho das fotos da galeria');
  const previa = require('../src/previa');
  const PARTES = { 'artesanal-dividida': 4, 'urbana-letreiro': 4, 'imersiva-ponta': 3, 'minimalista-tipografica': 0, 'classica-moldura': 2, 'moderna-colagem': 4, 'organica-arco': 2, 'editorial-revista': 3 };
  const partes = casos.map(c => `${c.caso.id} ${A.partesComFoto(c.lead)}`);
  check('5. partesComFoto nas 8 pizzarias do acervo (a primeira dobra com a capa, o Sobre, a galeria e o final)', casos.every(c => A.partesComFoto(c.lead) === PARTES[c.caso.id]), partes.join(', '));
  check('5. partesComFoto sem o DNA do motor novo: 0', A.partesComFoto({ previa: { projeto: copia(fx.PROJETO_PIZZARIA) } }) === 0 && A.partesComFoto(null) === 0);
  const L = (id) => previa.limitesSemBanco(caso(id).lead).semFoto;
  const base = QO.LIMITES.semFoto;
  const vezes = (k) => ({ computador: Math.round(base.computador * k * 100) / 100, celular: Math.round(base.celular * k * 100) / 100 });
  check('5. o limite do trecho sem foto: o de sempre com 4 partes com foto, 1,4× com 3, 2× com 2 e solto (99×) com 1 ou nenhuma',
    JSON.stringify(L('artesanal-dividida')) === JSON.stringify(base) && JSON.stringify(L('imersiva-ponta')) === JSON.stringify(vezes(1.4)) && JSON.stringify(L('classica-moldura')) === JSON.stringify(vezes(2)) && JSON.stringify(L('minimalista-tipografica')) === JSON.stringify(vezes(99)),
    JSON.stringify(casos.map(c => [c.caso.id, L(c.caso.id)])));
  const resto = (x) => { const y = copia(x); delete y.semFoto; return JSON.stringify(y); };
  check('5. os outros limites da conferência não mudam (espaço vazio, laterais, convites e foto esticada), e o original fica intacto', casos.every(c => resto(previa.limitesSemBanco(c.lead)) === resto(QO.LIMITES)) && QO.LIMITES.semFoto.computador === 2.4 && QO.LIMITES.semFoto.celular === 5);
  const comSizes = casos.filter(c => /data-arte="galeria:/.test(c.demo));
  check('5. a galeria da página usa o tamanho de cada foto pela moldura (o mesmo cálculo da barbearia)', comSizes.length >= 4 && comSizes.every(c => {
    const gal = blocoDe(c.demo, 'fotos');
    const sizes = [...gal.matchAll(/<img [^>]*sizes="([^"]+)"/g)].map(m => m[1]);
    return sizes.length >= 3 && sizes.every(s => /^\(min-width: 960px\) \d+vw, \d+vw$/.test(s));
  }), comSizes.map(c => c.caso.id).join(', '));
  const fotosRepetidas = casos.filter(c => {
    const ks = [...c.demo.matchAll(/\/foto\/(\d+)\/\d+/g)].map(m => m[1]);
    const usadas = [...new Set(ks)];
    // Cada foto numa parte só: a mesma foto não aparece em duas seções (a galeria amplia as dela: data-full)
    const porSecao = arvore(c.demo).els.filter(e => e.tag === 'section' || e.id === 'inicio').map(e => new Set([...c.demo.slice(e.ini, e.fim).matchAll(/\/foto\/(\d+)\/\d+/g)].map(m => m[1])));
    return usadas.some(k => porSecao.filter(s => s.has(k)).length > 1);
  });
  check('5. cada foto aparece uma vez só na página (nenhuma foto em duas partes)', !fotosRepetidas.length, fotosRepetidas.map(c => c.caso.id).join(', '));

  // ─── 6. A página: 8 pizzarias, demonstração e oficial ────────────────────
  console.log('\n6. A página das 8 pizzarias do acervo: demonstração e oficial');
  const naoMontou = casos.filter(c => !(c.dna && c.dna.direcao === c.caso.bruto.direcao && [c.demo, c.oficial].every(h => new RegExp(`<html lang="pt-BR" class="v3 [^"]*\\bnicho-pizzaria\\b[^"]*\\bd-${c.dna.direcao}\\b`).test(h))));
  check('6. as 8 pizzarias montam no motor novo com a direção pedida (demonstração e oficial)', !naoMontou.length, naoMontou.map(c => c.caso.id).join(', '));
  const semUmH1 = casos.filter(c => h1s(c.demo) !== 1 || h1s(c.oficial) !== 1);
  check('6. exatamente um h1 em cada página', !semUmH1.length, semUmH1.map(c => `${c.caso.id}: ${h1s(c.demo)}/${h1s(c.oficial)}`).join(', '));
  const demoRuim = [];
  for (const c of casos) {
    const h = c.demo;
    const p = [];
    const itens = c.lead.previa.projeto.textos.catalogo.itens;
    if (!/\betq-ex\b/.test(h)) p.push('sem etiqueta "exemplo"');
    if (!/Os itens marcados como <strong>exemplo<\/strong> mostram como o cardápio vai ficar/.test(h)) p.push('sem a nota do cardápio de exemplo');
    if (!/noindex/.test(h)) p.push('sem noindex');
    if (!/\sdata-previa="/.test(h)) p.push('sem data-previa');
    if (!/Demonstração não oficial/.test(h)) p.push('sem o aviso de demonstração');
    if (/<html[^>]*\bcom-agenda\b/.test(h) || /\/agendar|\/painel/.test(h)) p.push('agendamento ou painel (a pizzaria não tem)');
    if (/wa\.me|api\.whatsapp/.test(h)) p.push('link do WhatsApp de verdade na demonstração');
    if (!/<dialog class="demo" id="demo"/.test(h) || !/id="demo-msg"/.test(h)) p.push('sem a janela da demonstração');
    if (!/Demonstração: ao enviar, você vê como a mensagem chega\. Nada é enviado\./.test(h)) p.push('sem a nota do pedido de demonstração');
    if (!itens.every(i => h.includes(`>${i.nome}<`) || h.includes(`>${i.nome} <`))) p.push('item do cardápio faltando');
    if ((blocoDe(h, 'catalogo').match(/\betq-ex\b/g) || []).length < itens.filter(i => i.origem === 'exemplo').length) p.push('item de exemplo sem a etiqueta');
    if (p.length) demoRuim.push(`${c.caso.id}: ${p.join(', ')}`);
  }
  check('6. demonstração: todos os sabores, os de exemplo com a etiqueta e a nota, o noindex, o aviso, a janela da demonstração e nenhum link de verdade para o WhatsApp, agendamento ou painel', !demoRuim.length, lista(demoRuim));
  const comPreco = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const t = pedacosDoHtml(h).join(' | '); const m = /R\$\s?\d|Valor a definir|\d+,\d{2}\b/.exec(t); if (m) comPreco.push(`${c.caso.id}/${modo}: …${t.slice(Math.max(0, m.index - 30), m.index + 30)}…`); }
  check('6. nenhum preço na página (o cardápio do site não mostra preço; nem "Valor a definir")', !comPreco.length, lista(comPreco));
  const ctaRuim = [];
  for (const c of casos) {
    for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) {
      const p = [];
      const principal = principalDe(h);
      const conv = convitesDe(blocoDe(h, 'conteudo'));
      const daBarra = convitesDe(blocoDe(h, 'barra-agendar'));
      if (principal !== '#pedido') p.push(`botão principal → ${principal || '(nenhum)'}`);
      if (!/<a class="btn btn-cor[^"]*"[^>]*\sdata-agendar[\s>]/.test(blocoDe(h, 'inicio'))) p.push('o botão principal sem a marca de convite');
      if (conv.length < 4) p.push(`só ${conv.length} convites na página`);
      if (conv.some(u => u !== '#pedido')) p.push(`convite para fora do pedido (${conv.filter(u => u !== '#pedido').join(', ')})`);
      if (JSON.stringify(daBarra) !== '["#pedido"]') p.push(`barra do celular → ${daBarra.join(', ') || '(nenhum)'}`);
      if (!/<section [^>]*id="pedido"[^>]*data-arte="pedido:/.test(h) || !blocoDe(h, 'pedido').includes('id="form-acao"')) p.push('o formulário fora da seção do pedido');
      if (!/<button class="btn btn-cor btn-lg btn-bloco c-form-btn" type="submit" data-agendar>/.test(h)) p.push('o botão de enviar sem a marca');
      if (p.length) ctaRuim.push(`${c.caso.id}/${modo}: ${p.join(', ')}`);
    }
  }
  check('6. o botão principal, os convites de cada seção e a barra do celular levam ao formulário do pedido da página (#pedido, com a marca de convite), não ao WhatsApp', !ctaRuim.length, lista(ctaRuim));
  const formRuim = [];
  for (const c of casos) {
    for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) {
      const form = blocoDe(h, 'form-acao');
      const p = [];
      if (!/data-acao="pedido"/.test(form)) p.push('sem data-acao="pedido"');
      if (!/<input id="f-nome" name="nome"[^>]*data-obrigatorio aria-describedby="e-nome"/.test(form) || !/<textarea id="f-pedido" name="pedido"[^>]*data-obrigatorio aria-describedby="e-pedido"/.test(form)) p.push('nome e pedido sem a marca de obrigatório');
      if (!/<p class="erro" id="e-nome" hidden>/.test(form) || !/<p class="erro" id="e-pedido" hidden>/.test(form)) p.push('sem as mensagens de erro');
      if (c.caso.semDelivery) {
        if (/id="f-entrega"|id="f-endereco"/.test(form) || !/<input type="hidden" name="entrega" value="Retirada">/.test(form)) p.push('pergunta a entrega numa pizzaria que não entrega');
      } else if (!/<select id="f-entrega" name="entrega"><option>Entrega<\/option><option>Retirada<\/option><\/select>/.test(form) || !/<div class="campo" id="campo-endereco">/.test(form)) p.push('sem a escolha de entrega ou retirada');
      if (!/id="form-ok"[^>]*hidden/.test(form) || !/id="form-link"/.test(form)) p.push('sem a confirmação do envio');
      const nota = modo === 'demo' ? /Nada é enviado/ : /Ao enviar, o WhatsApp abre com a mensagem pronta\./;
      if (!nota.test(form)) p.push('nota do envio errada');
      if (p.length) formRuim.push(`${c.caso.id}/${modo}: ${p.join(', ')}`);
    }
  }
  check('6. o formulário do pedido (o de sempre: site.js valida e monta a mensagem): nome e pedido obrigatórios, entrega ou retirada (só retirada quando a pizzaria não entrega) e a nota do envio', !formRuim.length, lista(formRuim));
  const semEntrega = casos.filter(c => c.caso.semDelivery).map(c => {
    const t = semAcento(pedacosDoHtml(c.demo).join(' \n '));
    const m = /delivery|entrega|recebe em casa|receba/.exec(t);
    return m ? `${c.caso.id}: …${t.slice(Math.max(0, m.index - 40), m.index + 40)}…` : '';
  }).filter(Boolean);
  check('6. pizzaria sem delivery: a página não fala em entrega (selos, faixa, vantagens, passos e formulário só com retirada e salão)', !semEntrega.length && casos.some(c => c.caso.semDelivery), lista(semEntrega));
  const comEntrega = casos.filter(c => !c.caso.semDelivery && /data-arte="faixa_pedido:/.test(c.demo));
  check('6. a faixa de pedido mostra como a pizzaria atende (delivery, retirada e salão) e o "Aberto agora" calculado pelo navegador',
    comEntrega.length >= 1 && comEntrega.every(c => { const f = blocoDe(c.demo, 'pedido-faixa'); return /<span>Delivery<\/span>/.test(f) && /<span>Retirada no local<\/span>/.test(f) && /<span>Para comer no local<\/span>/.test(f) && /<li class="od-aberto" hidden data-funcionamento="/.test(f) && convitesDe(f).join() === '#pedido'; }),
    comEntrega.map(c => c.caso.id).join(', '));
  const oficialRuim = [];
  for (const c of casos) {
    const h = c.oficial;
    const p = [];
    if (/noindex/.test(h)) p.push('noindex');
    if (/\sdata-previa="/.test(h)) p.push('data-previa');
    if (/Demonstração não oficial|mostram como o cardápio vai ficar|Nada é enviado|id="demo"/.test(h)) p.push('aviso ou janela da demonstração');
    if (!/<body[^>]*\sdata-wa="55\d{10,11}"/.test(h)) p.push('sem o WhatsApp da pizzaria no corpo (o pedido abre o WhatsApp)');
    if (!/Os itens marcados como <strong>exemplo<\/strong> podem não estar no cardápio do dia/.test(h)) p.push('sem a nota dos itens de exemplo do oficial');
    if (!/Site criado pela GBL\./.test(h)) p.push('sem o rodapé do oficial');
    if (/\/agendar|\/painel|\/p\//.test(h)) p.push('endereço do sistema da GBL');
    if (p.length) oficialRuim.push(`${c.caso.id}: ${p.join(', ')}`);
  }
  check('6. oficial: sem noindex, sem aviso nem janela de demonstração, com o WhatsApp da pizzaria para o pedido, a nota do oficial e o rodapé do oficial', !oficialRuim.length, lista(oficialRuim));
  const comAvaliacao = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const t = falaDeAvaliacao(h); if (t) comAvaliacao.push(`${c.caso.id}/${modo}: …${t}…`); }
  for (const c of pizzarias) { const t = falaDeAvaliacao(c.html); if (t) comAvaliacao.push(`${c.k.nome}: …${t}…`); }
  check('6. nenhuma página fala de avaliações, estrelas, depoimentos ou da nota do Google', !comAvaliacao.length, lista(comAvaliacao));
  const semMarcas = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const f = marcasQueFaltam(h); if (f.length) semMarcas.push(`${c.caso.id}/${modo}: ${f.join(', ')}`); }
  for (const c of pizzarias) { const f = marcasQueFaltam(c.html); if (f.length) semMarcas.push(`${c.k.nome}: ${f.join(', ')}`); }
  check('6. as marcas da conferência e do script das páginas estão em todas (topo, menu, dobra, botões, seções com data-arte e data-c, mapa, dúvidas, abas, carrossel, galeria, formulário, barra e rodapé)', !semMarcas.length, lista(semMarcas));
  const creditosRuins = casos.filter(c => {
    const autores = [...new Set([...c.demo.matchAll(/data-leg="Foto: ([^"·]+) · Google Maps"/g)].map(m => m[1].trim()))];
    const rod = (/<p>Fotos do Google Maps, publicadas por: ([^<]+)\.<\/p>/.exec(c.demo.slice(c.demo.lastIndexOf('<footer'))) || [])[1] || '';
    return autores.some(a => !rod.includes(a)) || (!c.lead.previa.fotos.length && rod);
  });
  check('6. os créditos do rodapé citam os autores das fotos que aparecem (e nenhum sem foto)', !creditosRuins.length, creditosRuins.map(c => c.caso.id).join(', '));
  // A pizzaria de salão: a IA escolhe a reserva (o formulário da reserva, os convites para #reserva)
  {
    const c = caso('classica-moldura');
    const l = copia(c.lead);
    l.previa.projeto.analise.acao = 'reserva';
    l.previa.projeto.textos.abertura.cta = 'Reservar mesa';
    const h = pagina.pagina(l, { base: '', agora: AGORA });
    const form = blocoDe(h, 'form-acao');
    const conv = convitesDe(blocoDe(h, 'conteudo'));
    check('6. reserva: o formulário da reserva (data, pessoas), os convites e a barra levam a #reserva e a faixa fala em reserva',
      /data-acao="reserva"/.test(form) && /id="f-data"/.test(form) && /id="f-pessoas"/.test(form) && !/id="f-pedido"/.test(form) && principalDe(h) === '#reserva' && conv.length >= 3 && conv.every(u => u === '#reserva')
        && convitesDe(blocoDe(h, 'barra-agendar')).join() === '#reserva' && /<section [^>]*id="reserva"[^>]*data-arte="pedido:/.test(h) && h1s(h) === 1 && !marcasQueFaltam(h).length,
      `${principalDe(h)} ${conv.join(',')} ${marcasQueFaltam(h).join(', ')}`);
  }
  check('6. sem sorteio: a mesma pizzaria dá a mesma página (demonstração e oficial)', casos.slice(0, 4).every(c => pagina.pagina(c.lead, { base: 'https://exemplo.com.br', agora: AGORA }) === c.demo && pagina.pagina(c.lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA }) === c.oficial));
  check('6. nada até aqui chamou a IA (o servidor falso não recebeu nenhum pedido)', IA.pedidos.length === 0, IA.pedidos.length);

  // ─── 6b. O .zip oficial de uma pizzaria do motor novo ─────────────────────────
  console.log('\n6b. O .zip oficial de duas pizzarias do motor novo');
  {
    const exportar = require('../src/site/exportar');
    const rotas = pagina.ROTAS_EXPORTACAO;
    const fotoFalsa = path.join(process.env.DATA_DIR, 'foto-falsa.jpg');
    fs.writeFileSync(fotoFalsa, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    for (const id of ['imersiva-ponta', 'minimalista-tipografica']) {
      const c = caso(id);
      const lead = copia(c.lead);
      const { arquivos, zip } = await exportar.exportar(lead, { agora: AGORA, baixar: async () => ({ file: fotoFalsa }) });
      const zs = zip.toString('utf8'); // o index.html vai sem compressão no .zip
      const html = zs.slice(zs.indexOf('<!doctype html>'), zs.indexOf('</html>') + 7);
      const tema = pagina.css(lead, { rotas });
      const dna = D.criativoDe(lead.previa.projeto);
      const daFonte = fontes.fontesDe(dna.tipografia, dna.detalhe, '').arquivos.map(a => `assets/${a}`);
      const fontesNoZip = arquivos.filter(a => /\.woff2?$/.test(a));
      check(`6b. ${id}: o .zip leva o estilo das páginas novas (criativo.css e o da pizzaria), o script das peças, o tema e o ícone, e não a base de sempre nem o da barbearia`,
        ['index.html', rotas.criativo, rotas.criativoPz, rotas.criativoJs, 'assets/site.js', 'assets/tema.css', 'assets/icone.svg', 'LEIA-ME.txt'].every(n => n && arquivos.includes(n)) &&
        !arquivos.includes('assets/site.css') && !arquivos.includes(rotas.criativoBb), arquivos.join(', '));
      check(`6b. ${id}: as fontes da direção (no máximo 2 famílias e 4 arquivos), nem uma a mais`,
        fontesNoZip.length >= 1 && fontesNoZip.length <= 4 && fontesNoZip.length === daFonte.length && daFonte.every(a => arquivos.includes(a)), `${fontesNoZip.join(', ')} × ${daFonte.join(', ')}`);
      const locais = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]).concat([...html.matchAll(/srcset="([^"]+)"/g)].flatMap(m => m[1].split(',').map(s => s.trim().split(/\s+/)[0])))
        .filter(u => !/^(?:https?:|mailto:|tel:|data:|\/\/)/.test(u)).map(u => u.replace(/&amp;/g, '&').split('?')[0]);
      const doTema = [...tema.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => m[1]).filter(u => !/^data:/.test(u)).map(u => `assets/${u.split('?')[0]}`);
      const faltam = [...new Set(locais.concat(doTema))].filter(u => !arquivos.includes(u));
      check(`6b. ${id}: tudo o que a página e o tema pedem está no .zip (nada do sistema da GBL, nenhum arquivo faltando)`,
        locais.length >= 4 && !faltam.length && !/\/p\/arquivos|"\/p\//.test(html), `faltam: ${faltam.join(', ')}`);
      check(`6b. ${id}: o oficial sem aviso de demonstração e sem noindex, com o formulário do pedido`, /<html lang="pt-BR" class="v3 [^"]*\bnicho-pizzaria\b/.test(html) && !/Demonstração não oficial|noindex|Valor a definir|\/agendar/.test(html) && /id="form-acao"/.test(html));
      const leia = exportar.leiaMe(lead, {});
      check(`6b. ${id}: o LEIA-ME cita o estilo da pizzaria e o script das peças`, /criativo\.css, criativo-pizzaria\.css e tema\.css/.test(leia) && /site\.js e criativo\.js/.test(leia), (/- assets\/:[^\n]*/.exec(leia) || [''])[0]);
    }
  }

  // ─── 7. A IA simulada ────────────────────────────────────────────────────────
  console.log('\n7. A IA simulada (prompt.js e ia.projetarSiteV3)');
  process.env.ANTHROPIC_API_KEY = 'sk-ant-teste-falsa-0000000000000000';
  process.env.ANTHROPIC_BASE_URL = URL_IA;
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const conferirAntes = qa.conferir;
  const assinaturasAntes = qa.assinaturas;
  const ligadoAntes = motor.LIGADOS.has('pizzaria');
  qa.conferir = async () => ({ disponivel: false, ok: true, erros: [], avisos: ['Sem conferência visual: o Chromium não está instalado no servidor.'], tetos: {}, medidas: {}, interacoes: {}, capturas: [] });
  qa.assinaturas = async (lst) => lst.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));
  const novaIA = (id, nome) => ({ ...copia(fx.PIZZARIA), id, name: nome, photos: [], status: 'novo' });
  try {
    // Resposta normal
    const lOk = novaIA('ia-pz-normal', 'Pizzaria Sol Nascente');
    lOk.previa = { versao: 2, slug: 'ia-pz-normal-teste', fotos: [], contato: { nome: 'Gabriel', wa: '5511900000000' }, criadaEm: '2026-12-06T10:00:00.000Z', expiraEm: '2026-12-30T12:00:00.000Z' };
    const ctxOk = motor.contexto(lOk, { fotos: [] });
    const escolhida = ctxOk.curta.lista[1].id;
    const criativoIA = {
      direcao: escolhida, conceito: 'Pizza do bairro', resumo: 'Uma pizzaria de bairro com pedido direto.', porque: 'Atende à noite, com delivery e salão.',
      personalidade: 'direta e calorosa', sensacao: 'fome', modo: '', cor_fundo: '', cor_texto: '', cor_marca: '', cor_destaque: '', cor_escura: '',
      tipografia: '', detalhe: '', elementos: [], primeira_dobra: '', cabecalho: '', barra_celular: '', titulos: '', botao_forma: '', botao_preenchimento: '', botao_caixa: '',
      separador: '', ritmo: '', respiro: '', grade: '', cantos: '', movimento: '', intensidade: '', foto_tratamento: '', foto_enquadramento: '', secundario: 'whatsapp',
      plano: [{ secao: 'cardapio', desenho: 'tabela', tom: '' }, { secao: 'faixa_pedido', desenho: 'convite', tom: '' }, { secao: 'pedido', desenho: 'cartao', tom: '' }, { secao: 'final', desenho: 'tipografico', tom: '' }], css: '.c-h2{letter-spacing:.02em}'
    };
    const TITULO_FAIXA = 'Seu pedido direto com a pizzaria';
    IA.respostas.push(() => ({ json: respostaDaIA(lOk, criativoIA, [{ secao: 'faixa_pedido', titulo: TITULO_FAIXA }, { secao: 'agende', titulo: 'Agende o seu horário' }]) }));
    const n0 = IA.pedidos.length;
    let rOk = null;
    let eOk = null;
    try { rOk = await ia.projetarSiteV3(lOk, { fotos: [], imagens: [], contexto: ctxOk, motivo: 'teste' }); } catch (e) { eOk = e; }
    check('7. resposta normal: uma chamada só', !eOk && IA.pedidos.length - n0 === 1 && rOk.tentativas === 1, eOk ? eOk.message : IA.pedidos.length - n0);
    const pedido = (IA.pedidos[n0] || {}).body || {};
    const sys = Array.isArray(pedido.system) ? pedido.system : [];
    check('7. as instruções vão em 2 blocos guardados em cache por 1 hora: o texto comum e o guia da pizzaria',
      sys.length === 2 && sys.every(b => b.type === 'text' && b.cache_control && b.cache_control.type === 'ephemeral' && b.cache_control.ttl === '1h')
      && sys[0].text === pv3.SISTEMA_V3 && sys[1].text === pv3.GUIAS_V3.pizzaria && pv3.GUIAS_V3.pizzaria !== pv3.GUIAS_V3.barbearia && pv3.GUIAS_V3.pizzaria !== pv3.GUIAS_V3.odontologia,
      JSON.stringify(sys.map(b => [b.type, b.cache_control, String(b.text).length])));
    const msgs = Array.isArray(pedido.messages) ? pedido.messages : [];
    const blocos = msgs[0] && Array.isArray(msgs[0].content) ? msgs[0].content : [];
    const textoPedido = blocos.length ? blocos[blocos.length - 1].text : '';
    const esperado = pv3.pedidoV3(lOk, { fotos: [], curta: ctxOk.curta, recentes: ctxOk.recentes });
    check('7. o pedido da pizzaria fica fora do cache: a ficha, a lista curta e os sites recentes',
      msgs.length === 1 && msgs[0].role === 'user' && !JSON.stringify(msgs).includes('cache_control') && textoPedido === esperado && textoPedido.includes('<ficha>') && textoPedido.includes(sinais.paraIA(ctxOk.curta)) && textoPedido.includes('Direções dos últimos sites'),
      textoPedido.slice(0, 160));
    const formato = pedido.output_config && pedido.output_config.format;
    check('7. o formato da resposta é o SCHEMA_V3, em streaming', formato && formato.type === 'json_schema' && JSON.stringify(formato.schema) === JSON.stringify(pv3.SCHEMA_V3) && pedido.stream === true, JSON.stringify({ tipo: formato && formato.type, stream: pedido.stream }));
    const G = pv3.GUIAS_V3.pizzaria;
    check('7. o guia da pizzaria fala do que ela tem (cardápio sem preço no site, o pedido online com o WhatsApp só para dúvidas, faixa de pedido, galeria) e não fala de avaliações, agendamento, seção de equipe nem tratamentos',
      /cardapio/.test(G) && /Sem preço/.test(G) && /pedido online/.test(G) && /WhatsApp fica só para dúvidas/.test(G) && /faixa_pedido/.test(G) && /galeria/.test(G) && !/avalia|agend|faixa_agenda|tratamento|\bequipe:|"equipe"/i.test(G) && !/\bCRO\b|\bCFO\b/.test(G));
    check('7. o guia da pizzaria não promete o que a ficha não diz (entrega só com delivery na ficha; nada de prazo, taxa, preço ou promoção; nada de forno a lenha inventado)',
      /só quando a ficha diz que a pizzaria entrega/.test(G) && /Não prometa tempo de entrega, taxa, frete grátis/.test(G) && /forno a lenha[^.]*só entram quando aparecem nelas/.test(G));
    if (rOk) {
      const rc = motor.criar(lOk, rOk.projeto, { bruto: rOk.bruto, ctx: ctxOk, origem: 'ia' });
      const dnaOk = D.criativoDe(rc.projeto);
      const planoOk = dnaOk ? dnaOk.plano.map(s => `${s.secao}:${s.desenho}`) : [];
      check('7. com a IA, a direção dela fica (a 2ª da lista curta), com origem ia, o conceito dela, o plano dela conferido e o estilo exclusivo, sem outra chamada',
        dnaOk && dnaOk.direcao === escolhida && dnaOk.origem === 'ia' && dnaOk.conceito.nome === 'Pizza do bairro' && planoOk.indexOf('cardapio:tabela') >= 0 && planoOk.indexOf('cardapio:tabela') < planoOk.indexOf('faixa_pedido:convite') && planoOk.indexOf('faixa_pedido:convite') < planoOk.indexOf('pedido:cartao') && planoOk[planoOk.length - 2] === 'final:tipografico' && planoOk.length >= 8 && /\.c-h2/.test(dnaOk.css) && /^Direção criativa: /.test(rc.eventos[0][1]) && IA.pedidos.length - n0 === 1,
        dnaOk ? `${dnaOk.direcao}/${escolhida} ${dnaOk.origem} "${dnaOk.css}" ${planoOk.join(' > ')}` : rc.eventos.map(e => e.join(' ')).join(' / '));
      const lPag = { ...lOk, previa: { ...lOk.previa, projeto: rc.projeto } };
      const hPag = dnaOk ? pagina.pagina(lPag, { base: '', agora: AGORA }) : '';
      check('7. o título da faixa de pedido que a IA escreveu entra na faixa (e o de uma seção que a pizzaria não tem fica de fora)',
        blocoDe(hPag, 'pedido-faixa').includes(TITULO_FAIXA) && !/Agende o seu horário/.test(hPag) && h1s(hPag) === 1, blocoDe(hPag, 'pedido-faixa').slice(0, 200));
    }
    // Recusada, fora do formato e cortada: a chamada falha como problema da empresa (não pausa o robô) e o site sai sem
    // IA, com a primeira direção da lista curta, sem chamar a IA de novo
    const RUINS = [
      ['recusada', () => ({ texto: '', stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } }), /recusou/],
      ['fora do formato', () => ({ texto: 'Desculpe, não consigo montar esse projeto agora.' }), /fora do formato/],
      ['cortada', () => ({ texto: '{"analise":{"argumento":"Uma pizzaria de bair', stop_reason: 'max_tokens' }), /cortada/]
    ];
    motor.ligar('pizzaria');
    for (const [i, [nome, resposta, motivo]] of RUINS.entries()) {
      const nomePz = ['Pizzaria Brisa', 'Pizzaria Vale', 'Pizzaria Lume'][i];
      const l1 = novaIA(`ia-pz-${i}-direto`, nomePz);
      const ctx1 = motor.contexto(l1, { fotos: [] });
      IA.respostas.push(resposta);
      const a = IA.pedidos.length;
      let e1 = null;
      try { await ia.projetarSiteV3(l1, { fotos: [], imagens: [], contexto: ctx1, motivo: 'teste' }); } catch (e) { e1 = e; }
      check(`7. resposta ${nome}: o pedido falha como problema da empresa (não pausa o robô), depois de uma chamada só`, e1 && e1.tipo === 'empresa' && motivo.test(e1.message) && IA.pedidos.length - a === 1, e1 ? `${e1.tipo}: ${e1.message} (${IA.pedidos.length - a} chamadas)` : 'não falhou');
      // O fluxo de verdade (src/previa.js): a montagem segue sem IA
      const l2 = novaIA(`ia-pz-${i}`, nomePz);
      leads.all().push(l2);
      const primeira = motor.contexto(l2, { fotos: [] }).curta.lista[0].id;
      IA.respostas.push(resposta);
      const b = IA.pedidos.length;
      let e2 = null;
      try { await previa.preparar(l2, { motivo: 'manual' }); } catch (e) { e2 = e; }
      const pv = l2.previa || {};
      const dna = D.criativoDe(pv.projeto);
      const hist = (pv.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
      check(`7. resposta ${nome} na montagem: uma chamada só, e o site sai sem IA com a primeira direção da lista curta e o plano`,
        !e2 && IA.pedidos.length - b === 1 && pv.origem === 'padrao' && dna && dna.origem === 'padrao' && dna.nicho === 'pizzaria' && dna.direcao === primeira && dna.plano.length >= 5 && !pv.projeto.arte && motivo.test(pv.aviso || '') && hist.some(x => /Direção criativa \(sem IA\)/.test(x)),
        `${e2 ? e2.message : ''} chamadas=${IA.pedidos.length - b} origem=${pv.origem} dna=${dna && dna.direcao}/${primeira} aviso=${pv.aviso}`);
      if (i === 0) {
        const html = dna ? pagina.pagina(l2, { base: '', agora: AGORA }) : '';
        check('7. a pizzaria montada sem IA abre no motor novo, com os pedidos online (o botão principal leva ao cardápio do pedido) e sem agenda', /<html lang="pt-BR" class="v3 [^"]*\bnicho-pizzaria\b[^"]*\bcom-pedidos\b/.test(html) && !/<html[^>]*\bcom-agenda\b/.test(html) && h1s(html) === 1 && !marcasQueFaltam(html).length && principalDe(html) === `/p/${l2.previa.slug}/cardapio`, marcasQueFaltam(html).join(', '));
      }
    }
  } finally {
    if (!ligadoAntes) motor.ligar('pizzaria', false);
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
