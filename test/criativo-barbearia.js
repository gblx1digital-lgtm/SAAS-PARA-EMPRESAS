/**
 * Testes da barbearia no motor de direção criativa (src/site/criativo/barbearia.js e plano.js), sem navegador, sem
 * internet e sem IA de verdade (a IA é um servidor falso aqui mesmo, que conta as chamadas; nada antes da parte 7 pode
 * chamá-la):
 * 1. Motor e variedade: 20 barbearias fictícias montadas sem IA, uma depois da outra (cada uma entra nos sites recentes
 *    da seguinte): direções e primeiras dobras variadas, nenhuma combinação repetida, a direção é a primeira da lista
 *    curta, a página monta e a ordem das seções só nas regras que valem sempre (final por último, rodapé depois dele,
 *    cada seção com conteúdo uma vez e sem conteúdo fora), sem sorteio; o plano da IA conferido (outros nomes das
 *    seções, repetidas, desconhecidas ou sem conteúdo, desenhos que não cabem e o final fora do lugar);
 * 2. A lista curta (sinais.js) na barbearia: sem sorteio, 3 ou 4 direções, sem banco de imagens (a fotográfica e a
 *    imersiva pedem fotos da própria barbearia), a pegada tradicional e o alto padrão;
 * 3. Contraste das paletas e a direção de hoje que acompanha o DNA (as páginas de agendamento, do painel e o .zip);
 * 4. O plano (plano.js): as trocas da conferência nas 8 barbearias do acervo, a correção automática pelas medições
 *    no navegador (correcoes e a estrutura com as restrições) e as diferenças que vão para o histórico;
 * 5. As fotos: as partes da página com foto (partesComFoto), o limite do trecho sem foto da conferência
 *    (previa.limitesSemBanco: a odontologia segue com os limites de sempre) e o tamanho das fotos da galeria;
 * 6. A página das 8 barbearias do acervo (criativo-casos-barbearia.js): na demonstração, no oficial sem agendamento
 *    online e no oficial com a agenda de verdade (os preços cadastrados); um h1, as etiquetas "exemplo", nada sobre
 *    avaliações, as marcas da conferência, o botão principal leva ao agendamento (e não ao WhatsApp), a equipe e os
 *    próximos horários; e o .zip oficial;
 * 7. A IA simulada: as instruções em cache (o texto comum e o guia da barbearia), o pedido, a resposta normal e as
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
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-barbearia-'));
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
const A = require('../src/site/criativo/barbearia');
const KP = require('../src/site/criativo/pagina');
const QO = require('../src/site/qa-odontologia');
const exemplo = require('../src/agenda/exemplo');
const fx = require('./fixtures/sites');
const { CASOS, leadDe } = require('./fixtures/criativo-casos-barbearia');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const lista = (xs, n = 6) => `${xs.slice(0, n).join(' | ')}${xs.length > n ? ` (+${xs.length - n})` : ''}`;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const AGORA = new Date('2026-12-06T15:00:00Z');

// ─── Leitura do HTML (as mesmas de test/criativo-motor.js) ─────────────────────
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
const AVALIACAO = /avaliacoes|elogi|depoimento|estrelas|\b4[,.]9\b|\b\d+ (avaliacoes|opinioes|clientes satisfeitos)/;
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
  if (/<html[^>]*class="[^"]*\bcom-agenda\b/.test(html) && !tem(e => e.id === 'barra-agendar' && comCls(e, 'barra-agendar') && comCls(e, 'c-barra'))) falta.push('.barra-agendar.c-barra#barra-agendar');
  if (!tem(e => e.tag === 'footer' && comCls(e, 'rodape') && comCls(e, 'c-rodape'))) falta.push('footer.rodape.c-rodape');
  return falta;
}

/**
 * A ordem das seções, só no que vale sempre: o final por último no plano e o rodapé depois dele, cada seção uma vez, as
 * que a barbearia tem dentro e as sem conteúdo fora (a faixa de agendamento só com a agenda), sem a estrutura de hoje
 * (arte) e a página mostra a ordem do plano.
 */
function problemasDaOrdem(rot, lead, html) {
  const p = [];
  const projeto = lead.previa.projeto;
  const dna = D.criativoDe(projeto);
  if (!dna) return [`${rot}: sem DNA`];
  if (projeto.arte) p.push(`${rot}: a barbearia ficou com a estrutura de hoje (arte)`);
  const plano = dna.plano.map(s => s.secao);
  const f = A.fatosDaDobra(A.fatos(lead), dna.primeira_dobra);
  const presentes = A.presentes(f);
  if (plano[plano.length - 1] !== 'rodape' || plano[plano.length - 2] !== 'final') p.push(`${rot}: o plano não termina em final > rodapé (${plano.join('>')})`);
  const repetidas = plano.filter((s, i) => plano.indexOf(s) !== i);
  if (repetidas.length) p.push(`${rot}: seção repetida (${repetidas.join(', ')})`);
  for (const s of presentes) if (!plano.includes(s)) p.push(`${rot}: ${s} tem conteúdo e ficou de fora`);
  for (const s of plano) if (s !== 'rodape' && !presentes.has(s) && !(s === 'faixa_agenda' && f.agenda)) p.push(`${rot}: ${s} entrou sem conteúdo`);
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

// ─── As 20 barbearias fictícias (sem IA) ──────────────────────────────────────
const SEMANA = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
const horas = (dias) => SEMANA.map((d, i) => `${d}: ${dias[i] || 'Fechado'}`);
const TER_SAB = horas(['', '09:00 – 19:00', '09:00 – 19:00', '09:00 – 19:00', '09:00 – 19:00', '09:00 – 19:00']);
const SEG_SAB = horas(['09:00 – 20:00', '09:00 – 20:00', '09:00 – 20:00', '09:00 – 20:00', '09:00 – 20:00', '08:00 – 18:00']);
const NOITE = horas(['', '14:00 – 23:00', '14:00 – 23:00', '14:00 – 23:00', '14:00 – 23:00', '12:00 – 23:00']);
const CEDO = horas(['06:30 – 20:00', '06:30 – 20:00', '06:30 – 20:00', '06:30 – 20:00', '06:30 – 20:00', '07:00 – 14:00']);
const POUCOS = horas(['', '', '10:00 – 20:00', '10:00 – 20:00', '10:00 – 20:00', '09:00 – 17:00']);
const DOMINGO = horas(['09:00 – 19:00', '09:00 – 19:00', '09:00 – 19:00', '09:00 – 19:00', '09:00 – 19:00', '08:00 – 18:00', '09:00 – 13:00']);
const TODO_DIA = SEMANA.map(d => `${d}: Atendimento 24 horas`);
const sv = (...nomes) => nomes.map(label => ({ label, value: true }));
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
const BARBEARIAS = [
  { nome: 'Navalha de Ouro', priceLevel: '$$$$', summary: 'Barba na navalha com toalha quente e hora marcada.', hours: POUCOS, fotos: ['dddpd', { luz: 0.16, clima: 'escuro' }] },
  { nome: 'Barbearia Tradição 1975', summary: 'Barbearia tradicional de bairro: corte clássico e barba na navalha.', hours: TER_SAB, fotos: ['dpdp', { luz: 0.5, clima: 'quente' }] },
  { nome: 'Studio Fade Zona Sul', priceLevel: '$$', summary: 'Degradê, freestyle e pigmentação.', hours: NOITE, fotos: ['pppdpd', { luz: 0.3, clima: 'frio' }] },
  { nome: 'Corte Rápido', priceLevel: '$', summary: 'Corte rápido, sem complicação.', hours: CEDO, fotos: [''] },
  { nome: 'Barbearia Kids e Pais', services: sv('Bom para crianças'), summary: 'Corte infantil e para a família toda.', hours: SEG_SAB, fotos: ['dpd', { luz: 0.65, clima: 'quente' }] },
  { nome: 'Old School Barber', summary: 'Barbearia old school com sinuca e chopp.', hours: NOITE, fotos: ['ddpdpdpd', { luz: 0.2, clima: 'neutro' }] },
  { nome: 'Barbearia Folha Verde', summary: 'Produtos naturais e veganos na barba e no cabelo.', hours: TER_SAB, fotos: ['dpdpd', { luz: 0.66, clima: 'verde' }] },
  { nome: 'Barber Lab', summary: 'Agendamento pelo aplicativo e atendimento pontual.', hours: SEG_SAB, fotos: ['pd', { luz: 0.45, clima: 'frio' }] },
  { nome: 'Barbearia do Zé', summary: '', hours: TER_SAB, fotos: ['d', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Maison Lounge Barber', priceLevel: '$$$', summary: 'Experiência premium com lounge e bebida.', hours: POUCOS, fotos: ['ddddd', { luz: 0.24, clima: 'escuro' }] },
  { nome: 'Barbearia Centro 24h', summary: 'Aberta 24 horas no centro.', hours: TODO_DIA, fotos: ['dpdp', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Ateliê do Corte', summary: 'Cortes feitos à mão, na tesoura.', hours: POUCOS, fotos: ['pdpdpd', { luz: 0.58, clima: 'quente' }] },
  { nome: 'Barbearia Essencial', priceLevel: '$$$', summary: 'Corte e barba, simples e bem feitos.', hours: SEG_SAB, fotos: ['dd', { luz: 0.72, clima: 'neutro' }] },
  { nome: 'Galeria Barber Club', priceLevel: '$$', summary: 'Barbearia com arte urbana nas paredes.', hours: NOITE, fotos: ['ddpdpdpdd', { luz: 0.4, clima: 'neutro' }] },
  { nome: 'Barbearia Família Souza', summary: 'Pais e filhos há três gerações.', hours: DOMINGO, fotos: ['dpd', { luz: 0.55, clima: 'quente' }] },
  { nome: 'Garagem Barbearia', summary: 'Ambiente de oficina, cerveja artesanal e games.', hours: NOITE, fotos: ['ddpd', { luz: 0.22, clima: 'neutro' }] },
  { nome: 'Navalha Express', priceLevel: '$', summary: 'Corte rápido e preço justo.', hours: CEDO, fotos: ['p', { luz: 0.5, clima: 'neutro' }] },
  { nome: 'Barbearia Revista Masculina', summary: 'Estilo masculino, cortes e tendências.', hours: SEG_SAB, fotos: ['dpdpdd', { luz: 0.6, clima: 'neutro' }] },
  { nome: 'Barbearia Bem-Estar', summary: 'Barba, sobrancelha e massagem relaxante.', hours: TER_SAB, fotos: ['dpdp', { luz: 0.64, clima: 'verde' }] },
  { nome: 'Barbearia da Praça', summary: 'Barbearia na praça principal da cidade.', hours: SEG_SAB, fotos: ['ddp', { luz: 0.5, clima: 'neutro' }] }
];
function novaBarbearia(k, i) {
  const lead = copia(fx.BARBEARIA);
  lead.id = `bbm-${String(i + 1).padStart(2, '0')}`;
  lead.name = k.nome;
  lead.summary = k.summary;
  lead.hours = k.hours;
  lead.services = k.services || [];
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
 * A resposta normal da IA (os textos do projeto de exemplo com o nome da barbearia) com a direção criativa dada. Sem as
 * repetições do projeto de exemplo (o subtítulo com as palavras do título, o benefício que repete o título e o bairro
 * duas vezes no Sobre), que pedem uma reescrita (src/ia.js); repetida: com elas.
 */
function respostaDaIA(lead, criativo, { repetida = false } = {}) {
  const base = JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name));
  if (!repetida) {
    base.textos.abertura.subtitulo = 'Na Avenida Higienópolis, em Londrina. Escolha o serviço e agende pelo site em poucos toques.';
    base.textos.sobre.texto = `A ${lead.name} fica na Avenida Higienópolis e atende com hora marcada.`;
    base.textos.beneficios.itens[0] = { ...base.textos.beneficios.itens[0], texto: 'Cada atendimento tem o tempo reservado na agenda, sem fila na porta.' };
  }
  return { analise: base.analise, criativo, fotos: { capa: 0, foco: 'centro', itens: [] }, textos: base.textos, titulos_secoes: [] };
}

(async () => {
  const inicio = Date.now();
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const URL_IA = `http://127.0.0.1:${servidor.address().port}`;

  // ─── 1. Motor e variedade ────────────────────────────────────────────────────
  console.log('\n1. Motor e variedade: 20 barbearias fictícias sem IA, uma depois da outra');
  const barbearias = [];
  for (const [i, k] of BARBEARIAS.entries()) {
    const lead = novaBarbearia(k, i);
    const padrao = pj.projetoPadrao(lead, { totalFotos: lead.previa.fotos.length });
    lead.previa.projeto = copia(padrao);
    const ctx = motor.contexto(lead, { fotos: lead.previa.fotos });
    const r = motor.criar(lead, lead.previa.projeto, { bruto: {}, ctx, origem: 'padrao' });
    // A mesma entrada de novo (cópias da barbearia, do projeto e do contexto)
    const r2 = motor.criar(copia(lead), copia(padrao), { bruto: {}, ctx: copia(ctx), origem: 'padrao' });
    lead.previa.projeto = r.projeto;
    leads.all().push(lead);
    const dna = D.criativoDe(r.projeto);
    const html = dna ? pagina.pagina(lead, { base: '', agora: AGORA }) : '';
    barbearias.push({ k, lead, ctx, r, r2, dna, html, padrao });
  }
  const semDna = barbearias.filter(c => !(c.dna && c.dna.versao === 1 && c.dna.origem === 'padrao' && c.dna.nicho === 'barbearia' && !c.r.projeto.arte && c.r.projeto.direcao.estilo && c.dna.plano.length >= 5));
  check('1. as 20 barbearias saem com o DNA do motor novo (versão 1, origem padrão, nicho barbearia), o plano, a direção de hoje e sem a estrutura da odontologia', !semDna.length, semDna.map(c => c.k.nome).join(', '));
  const comErro = barbearias.filter(c => !(c.r.eventos.length === 2 && c.r.eventos.every(e => e[0] === 'estrutura') && /^Plano: /.test(c.r.eventos[1][1])));
  check('1. nenhum plano falhou (os registros são de estrutura, com o plano; nenhum de erro)', !comErro.length, lista(comErro.map(c => `${c.k.nome}: ${c.r.eventos.map(e => e.join(' ')).join(' / ')}`)));
  check('1. sem IA, o registro diz "Direção criativa (sem IA)" e mostra a lista curta', barbearias.every(c => /^Direção criativa \(sem IA\): .*Lista curta: /.test(c.r.eventos[0][1])), barbearias[0].r.eventos[0][1]);
  const foraDaPrimeira = barbearias.filter(c => c.dna && c.dna.direcao !== c.ctx.curta.lista[0].id);
  check('1. sem IA, a direção é a primeira da lista curta', !foraDaPrimeira.length, lista(foraDaPrimeira.map(c => `${c.k.nome}: ${c.dna.direcao} (lista ${c.ctx.curta.lista.map(x => x.id).join(', ')})`)));
  check('1. o DNA guarda a lista curta, e a barbearia não tem fotos do banco de imagens', barbearias.every(c => c.dna && JSON.stringify(c.dna.lista) === JSON.stringify(c.ctx.curta.lista.map(x => x.id)) && !c.ctx.banco.length && !(c.dna.banco_recentes || []).length));
  const direcoes = new Set(barbearias.map(c => c.dna && c.dna.direcao));
  const dobras = new Set(barbearias.map(c => c.dna && c.dna.primeira_dobra));
  const cabecalhos = new Set(barbearias.map(c => c.dna && c.dna.cabecalho));
  check(`1. variedade: pelo menos 6 direções diferentes nas 20 barbearias (${direcoes.size})`, direcoes.size >= 6, [...direcoes].join(', '));
  check(`1. variedade: pelo menos 6 primeiras dobras (${dobras.size}) e 4 cabeçalhos (${cabecalhos.size}) diferentes`, dobras.size >= 6 && cabecalhos.size >= 4, `${[...dobras].join(', ')} | ${[...cabecalhos].join(', ')}`);
  const tuplas = barbearias.map(c => (c.dna ? [c.dna.direcao, c.dna.primeira_dobra, c.dna.cabecalho, c.dna.plano.map(s => s.secao).join('>')].join('|') : c.k.nome));
  const iguais = tuplas.filter((t, i) => tuplas.indexOf(t) !== i);
  check('1. nenhuma barbearia repete a direção, a primeira dobra, o cabeçalho e a ordem das seções de outra', !iguais.length, lista(iguais));
  const planos = barbearias.map(c => c.dna.plano.map(s => `${s.secao}:${s.desenho}`).join('>'));
  const planosIguais = planos.filter((p, i) => planos.indexOf(p) !== i);
  check('1. nenhuma barbearia repete o plano inteiro (a ordem e o desenho de cada seção) de outra', !planosIguais.length, lista(planosIguais));
  const recentesErrados = barbearias.filter((c, i) => c.ctx.recentes.length !== Math.min(i, 20) || c.ctx.recentes.some((d, j) => d !== barbearias[i - 1 - j].lead.previa.projeto.criativo));
  check('1. cada barbearia vê os DNAs das anteriores, do mais novo ao mais velho', !recentesErrados.length, recentesErrados.map(c => c.k.nome).join(', '));
  const malMontadas = barbearias.filter(c => !(c.html && new RegExp(`<html lang="pt-BR" class="v3 [^"]*\\bnicho-barbearia\\b[^"]*\\bd-${c.dna.direcao}\\b`).test(c.html) && h1s(c.html) === 1));
  check('1. a página das 20 barbearias monta no motor novo (classes v3, nicho-barbearia e da direção, um h1)', !malMontadas.length, malMontadas.map(c => c.k.nome).join(', '));
  const ordem20 = barbearias.flatMap(c => problemasDaOrdem(c.k.nome, c.lead, c.html));
  check('1. ordem das seções (20 barbearias): final por último, rodapé depois, cada seção uma vez, com conteúdo dentro, sem conteúdo fora e desenhos que cabem', !ordem20.length, lista(ordem20));
  const semFotoComFoto = barbearias.filter(c => c.lead.previa.fotos.length === 0 && c.dna.primeira_dobra !== 'tipografica');
  check('1. barbearia sem foto: a primeira dobra tipográfica (sem banco de imagens, nenhuma foto de outro lugar)', !semFotoComFoto.length && barbearias.some(c => !c.lead.previa.fotos.length), semFotoComFoto.map(c => c.k.nome).join(', '));
  const instaveis = barbearias.filter(c => JSON.stringify(c.r2.projeto) !== JSON.stringify(c.r.projeto) || JSON.stringify(c.r2.eventos) !== JSON.stringify(c.r.eventos));
  check('1. sem sorteio: a mesma barbearia com o mesmo contexto dá o mesmo projeto (direção, plano e textos)', !instaveis.length, instaveis.map(c => c.k.nome).join(', '));
  check('1. sem sorteio: a mesma página duas vezes dá o mesmo HTML', pagina.pagina(barbearias[8].lead, { base: '', agora: AGORA }) === barbearias[8].html && pagina.pagina(barbearias[13].lead, { base: '', agora: AGORA }) === barbearias[13].html);
  const decisoes = ['src/site/criativo/barbearia.js', 'src/site/criativo/plano.js', 'src/site/barbearia.js'];
  const comSorteio = decisoes.filter(f => /Math\.random/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')));
  check('1. nenhum módulo das decisões da barbearia usa Math.random', !comSorteio.length, comSorteio.join(', '));

  // O plano da IA conferido: outros nomes, repetidas, desconhecidas, sem conteúdo, desenhos que não cabem e o final fora do lugar
  {
    const zero = barbearias.find(c => !c.lead.previa.fotos.length);
    const l = copia(zero.lead);
    l.previa.projeto = copia(zero.padrao);
    const bruto = {
      direcao: 'minimalista',
      plano: [{ secao: 'final', desenho: 'foto' }, { secao: 'cortes', desenho: 'abas' }, { secao: 'barbeiros', desenho: 'retratos' }, { secao: 'galeria', desenho: 'mosaico' },
        { secao: 'blog', desenho: 'lista' }, { secao: 'servicos', desenho: 'lista' }, { secao: 'sobre', desenho: 'colagem' }, { secao: 'agende', desenho: 'explosao' }, { secao: 'rodape', desenho: 'claro' }]
    };
    const r = motor.criar(l, l.previa.projeto, { bruto, ctx: zero.ctx, origem: 'ia' });
    const dna = D.criativoDe(r.projeto);
    const plano = dna ? dna.plano.map(s => `${s.secao}:${s.desenho}`) : [];
    const ev = r.trocas.join('; ');
    const f = A.fatosDaDobra(A.fatos(l), dna.primeira_dobra);
    const temTroca = (re) => r.trocas.some(x => re.test(x));
    check('1. o plano da IA conferido: os outros nomes viram as seções da barbearia ("cortes" → serviços, "barbeiros" → equipe) e a repetida sai',
      plano.filter(s => s.startsWith('servicos:')).length === 1 && plano.some(s => s.startsWith('equipe:')) && plano.indexOf('equipe:retratos') > plano.findIndex(s => s.startsWith('servicos:')), plano.join(' > '));
    check('1. o plano da IA conferido: seção desconhecida e galeria sem fotos saem (com a troca registrada); o final vai para o fim e o rodapé pedido fica',
      !plano.some(s => /^(blog|galeria):/.test(s)) && temTroca(/plano: galeria saiu \(a barbearia não tem conteúdo para ela\)/) && plano[plano.length - 2].startsWith('final:') && plano[plano.length - 1] === 'rodape:claro', `${plano.join(' > ')} | ${ev}`);
    check('1. o plano da IA conferido: desenho que não cabe vira a reserva com o motivo (abas com 6 serviços em 3 categorias cabem; colagem sem foto e final com foto sem foto não; desenho desconhecido)',
      plano.includes('servicos:abas') === A.cabeDesenho('servicos', 'abas', f) && !plano.includes('sobre:colagem') && temTroca(/plano: sobre colagem → \w+ \(sem foto para o Sobre\)/) && !plano.includes('final:foto') && temTroca(/plano: final foto → \w+ \(sem foto livre deitada\)/) && temTroca(/plano: agendamento explosao → \w+ \(desenho desconhecido\)/),
      `${plano.join(' > ')} | ${ev}`);
    check('1. o plano da IA conferido: as seções que a barbearia tem e o plano não citou entram (localização, dúvidas)', plano.some(s => s.startsWith('localizacao:')) && plano.some(s => s.startsWith('duvidas:')), plano.join(' > '));
  }

  // As 8 barbearias do acervo (criativo-casos-barbearia.js): demonstração e oficial (sem agendamento online)
  const casos = CASOS.map((caso) => {
    const { lead, trocas, slug } = leadDe(caso, { agora: AGORA });
    return {
      caso, lead, trocas, slug, dna: D.criativoDe(lead.previa.projeto),
      demo: pagina.pagina(lead, { base: 'https://exemplo.com.br', agora: AGORA }),
      oficial: pagina.pagina(lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA })
    };
  });
  const ordem8 = casos.flatMap(c => problemasDaOrdem(c.caso.id, c.lead, c.demo));
  check('1. ordem das seções (8 barbearias do acervo, com o plano da IA): as mesmas regras', !ordem8.length, lista(ordem8));

  // ─── 2. A lista curta ────────────────────────────────────────────────────────
  console.log('\n2. A lista curta (sinais.js) na barbearia');
  const op = (lead, extra = {}) => ({ fotos: lead.previa.fotos, nicho: 'barbearia', recentes: [], fotosDoBanco: false, ...extra });
  const trad = barbearias[1].lead;
  const luxo = barbearias[0].lead;
  const c1 = sinais.listaCurta(trad, op(trad));
  check('2. sem sorteio: os mesmos dados dão a mesma lista (também numa cópia da barbearia)', JSON.stringify(c1) === JSON.stringify(sinais.listaCurta(trad, op(trad))) && JSON.stringify(c1) === JSON.stringify(sinais.listaCurta(copia(trad), op(trad))));
  const malFormadas = barbearias.filter(c => {
    const l = c.ctx.curta.lista;
    return !(l.length >= 3 && l.length <= 4 && l.every((x, i) => i === 0 || l[i - 1].pontos >= x.pontos) && l.every(x => c.ctx.curta.permitidas.includes(x.id))
      && (l.length < 4 || l[0].pontos - l[3].pontos <= 5) && l[0].motivos.length >= 1);
  });
  check('2. 3 ou 4 direções, da que mais combina para a que menos combina, todas permitidas, a 4ª só a até 5 pontos da 1ª e a 1ª com um fato da barbearia', !malFormadas.length, lista(malFormadas.map(c => `${c.k.nome}: ${c.ctx.curta.lista.map(x => `${x.id} ${x.pontos}`).join(', ')}`)));
  const pt = sinais.pontuar(trad, op(trad));
  check('2. pegada tradicional ("tradicional", "navalha", "clássico"): clássica na lista curta, à frente de tecnológica', c1.lista.some(x => x.id === 'classica') && pt.pontos.classica > pt.pontos.tecnologica && pt.motivos.classica.includes('tem pegada tradicional'),
    `${c1.lista.map(x => x.id).join(', ')} | clássica ${pt.pontos.classica}, tecnológica ${pt.pontos.tecnologica}`);
  const cl = sinais.listaCurta(luxo, op(luxo));
  check('2. alto padrão ($$$$, fotos escuras): luxo na lista curta, urbana e humanizada fora', cl.lista.some(x => x.id === 'luxo') && !cl.lista.some(x => ['urbana', 'humanizada'].includes(x.id)), cl.lista.map(x => x.id).join(', '));
  const kids = barbearias[4].lead;
  const ck = sinais.listaCurta(kids, op(kids));
  check('2. barbearia que atende crianças: humanizada na lista curta, luxo fora', ck.lista.some(x => x.id === 'humanizada') && !ck.lista.some(x => x.id === 'luxo'), ck.lista.map(x => x.id).join(', '));
  // Sem banco de imagens: a fotográfica pede 4 fotos boas da barbearia e a imersiva, uma
  const perm = (lead, fts) => sinais.listaCurta(lead, op(lead, { fotos: fts })).permitidas;
  const pequenas = fotos('pequenas', 'ddddd').map(f => ({ ...f, w: 400, h: 300 }));
  check('2. sem foto: nem fotográfica nem imersiva (a barbearia não tem banco de imagens)', !perm(trad, []).includes('fotografica') && !perm(trad, []).includes('imersiva'));
  check('2. com 1 a 3 fotos: imersiva sim, fotográfica não; com 4 fotos boas ou mais, as duas (fotos pequenas não contam)',
    perm(trad, fotos('x', 'd')).includes('imersiva') && !perm(trad, fotos('x', 'ddd')).includes('fotografica') && perm(trad, fotos('x', 'dddd')).includes('fotografica') && !perm(trad, pequenas).includes('fotografica') && !perm(trad, pequenas).includes('imersiva'));
  const semCabe = barbearias.filter(c => c.ctx.curta.lista.some(x => (x.id === 'fotografica' && c.lead.previa.fotos.length < 4) || (x.id === 'imersiva' && !c.lead.previa.fotos.length)));
  check('2. a lista curta das 20 barbearias nunca traz direção que as fotos dela não comportam', !semCabe.length, semCabe.map(c => c.k.nome).join(', '));
  const usado = (direcao, nicho = 'barbearia') => ({ versao: 1, nicho, direcao });
  const muitos = Array.from({ length: 8 }, () => usado('classica'));
  const cm = sinais.listaCurta(trad, op(trad, { recentes: muitos }));
  const pos = (c, id) => c.lista.findIndex(x => x.id === id);
  check('2. a direção muito usada nas barbearias recentes desce na lista curta (ou sai dela), mas continua permitida', (pos(cm, 'classica') === -1 || pos(cm, 'classica') > pos(c1, 'classica')) && cm.permitidas.includes('classica'), `${c1.lista.map(x => x.id).join(', ')} → ${cm.lista.map(x => x.id).join(', ')}`);

  // ─── 3. Contraste e a direção de hoje ────────────────────────────────────────
  console.log('\n3. Contraste das paletas e a direção de hoje que acompanha o DNA');
  // tom: 'cor' (a seção na cor da marca), 'outros' (base, alternado e escuro) ou todos
  const paresRuins = (p, tom = '') => cores.paresDosTons(cores.tonsDe(p))
    .filter(([nome]) => !tom || (tom === 'cor') === nome.startsWith('cor:'))
    .filter(([, fg, bg, min]) => !(temas.contraste(fg, bg) >= min - 1e-9))
    .map(([nome, fg, bg, min]) => `${nome} ${fg} sobre ${bg}: ${temas.contraste(fg, bg).toFixed(2)} < ${min}`);
  const dnas = [...barbearias.map(c => [c.k.nome, c.dna]), ...casos.map(c => [c.caso.id, c.dna])];
  const ruins = dnas.flatMap(([rot, dna]) => paresRuins(dna.paleta, 'outros').map(x => `${rot}: ${x}`));
  check(`3. as paletas das ${dnas.length} barbearias passam no contraste prometido nos tons base, alternado e escuro`, !ruins.length, lista(ruins));
  const ruinsCor = dnas.flatMap(([rot, dna]) => paresRuins(dna.paleta, 'cor').map(x => `${rot}: ${x}`));
  check(`3. as paletas das ${dnas.length} barbearias passam no contraste prometido na seção da cor da marca`, !ruinsCor.length, lista(ruinsCor));
  const modos = new Set(dnas.map(([, d]) => d.paleta.modo));
  check('3. claro e escuro aparecem nessas barbearias', modos.has('claro') && modos.has('escuro'), [...modos].join(', '));
  const legadoRuim = [];
  for (const [rot, lead] of [...barbearias.map(c => [c.k.nome, c.lead]), ...casos.map(c => [c.caso.id, c.lead])]) {
    const dna = D.criativoDe(lead.previa.projeto);
    for (const capa of [0, 1]) {
      const d = D.paraDirecao(dna, 'barbearia', { capa, foco: 'centro', fotos: [], lead });
      const pal = temas.PALETAS[d.paleta];
      const prob = [];
      if (!d.estilo.startsWith(F.DIRECOES[dna.direcao].nome) || d.estilo.length > 140) prob.push(`estilo "${d.estilo}"`);
      if (!temas.PARES[d.fontes] || !temas.parDoNicho(d.fontes, 'barbearia') || d.fontes !== fontes.parLegado(dna.tipografia, 'barbearia')) prob.push(`fontes ${d.fontes}`);
      if (!pal || pal.base !== (dna.paleta.modo === 'escuro' ? 'escuro' : 'claro') || !temas.paletaDoNicho(d.paleta, 'barbearia')) prob.push(`paleta ${d.paleta}`);
      if (d.corMarca !== dna.paleta.marca) prob.push('cor da marca');
      if (d.cantos !== (dna.secoes.cantos === 'retos' ? 'retos' : 'suaves')) prob.push(`cantos ${d.cantos}`);
      if (capa ? d.abertura !== (D.ABERTURA[dna.primeira_dobra] || 'dividida') : d.abertura !== 'tipografica' || d.capa !== 0) prob.push(`abertura ${d.abertura} (capa ${capa})`);
      if (prob.length) legadoRuim.push(`${rot}/capa ${capa}: ${prob.join(', ')}`);
    }
  }
  check('3. paraDirecao nos 28 DNAs: o estilo com o nome da direção, as fontes e a paleta de hoje da barbearia (mesma base), a cor da marca, os cantos e a abertura', !legadoRuim.length, lista(legadoRuim));
  check('3. o projeto criado leva a direção de hoje (estilo, fontes, paleta e cor da marca do DNA)', barbearias.every(c => {
    const d = c.r.projeto.direcao;
    return d.estilo === D.estiloLegado(c.dna.direcao, 'barbearia', c.lead, c.dna.conceito.nome) && d.fontes === fontes.parLegado(c.dna.tipografia, 'barbearia') && d.paleta === cores.paletaLegada(c.dna.paleta, 'barbearia') && d.corMarca === c.dna.paleta.marca;
  }));
  check('3. com o DNA da barbearia: a página e o CSS do motor novo; o mesmo DNA sem adaptador (outro nicho) fica na página de sempre', (() => {
    const outro = copia(barbearias[0].lead);
    outro.previa.projeto.criativo.nicho = 'hamburgueria';
    return KP.dnaDe(barbearias[0].lead) === barbearias[0].dna && /html\.v3/.test(pagina.css(barbearias[0].lead)) && D.criativoDe(outro.previa.projeto) && KP.dnaDe(outro) === null && !/<html[^>]*class="v3 /.test(pagina.pagina(outro, { base: '', agora: AGORA }));
  })());

  // ─── 4. O plano: a conferência, a correção automática e as diferenças ────────
  console.log('\n4. O plano (plano.js): a conferência, a correção automática pelas medições e as diferenças');
  const TROCAS_ESPERADAS = {
    'classica-dividida': [], 'urbana-colagem': [], 'luxo-ponta': ['plano: final cartao → tipografico (sem foto livre deitada)'], 'minimalista-tipografica': [],
    'industrial-panoramica': [], 'artesanal-moldura': ['plano: sobre colagem → manifesto (sem foto para o Sobre)', 'plano: final foto → tipografico (sem foto livre deitada)'],
    'moderna-assimetrica': ['plano: final dividido → faixa_cor (sem foto livre)'], 'imersiva-cartao': ['plano: final foto → faixa_cor (sem foto livre deitada)']
  };
  const trocasErradas = casos.filter(c => JSON.stringify(c.trocas.filter(t => t.startsWith('plano:'))) !== JSON.stringify(TROCAS_ESPERADAS[c.caso.id]));
  check('4. as 8 barbearias do acervo: o plano da IA só troca o que não cabe nas fotos dela, com o motivo', !trocasErradas.length, lista(trocasErradas.map(c => `${c.caso.id}: ${c.trocas.join('; ')}`)));
  const caso = (id) => casos.find(c => c.caso.id === id);
  const dnaDe = (id) => caso(id).dna;
  const corr = (id, problemas, anteriores) => A.correcoes(dnaDe(id), problemas, anteriores);
  // Espaço vazio, laterais vazias e foto esticada: o desenho sai
  const rLat = corr('industrial-panoramica', [{ tipo: 'lateral', largura: 1440, valor: 900, limite: 600, secoes: ['servicos:destaque'] }]);
  check('4. correcoes: laterais vazias numa seção tiram o desenho dela, com o motivo', rLat && JSON.stringify(rLat.restricoes.evitar) === '["servicos:destaque"]' && rLat.motivos[0] === 'serviços destaque sai (laterais vazias de 900 px no computador)', JSON.stringify(rLat));
  const rVaz = corr('classica-dividida', [{ tipo: 'vazio', largura: 360, valor: 320, limite: 240, secoes: ['equipe:placas'] }, { tipo: 'esticada', largura: 1440, valor: 0.6, limite: 0.75, secoes: ['galeria:grade'] }]);
  check('4. correcoes: espaço vazio e foto esticada tiram o desenho de cada seção', rVaz && JSON.stringify(rVaz.restricoes.evitar) === '["equipe:placas","galeria:grade"]' && rVaz.motivos.length === 2 && /no celular/.test(rVaz.motivos[0]) && /foto esticada no computador/.test(rVaz.motivos[1]), JSON.stringify(rVaz));
  const rFaixa = corr('classica-dividida', [{ tipo: 'lateral', largura: 1440, valor: 700, limite: 600, secoes: ['faixa_agenda:convite', 'rodape:colunas', 'inventada:x'] }]);
  check('4. correcoes: a faixa de agendamento, o rodapé e seção fora do plano não são trocados (nada a corrigir)', rFaixa === null, JSON.stringify(rFaixa));
  // Trecho sem foto: as seções do trecho medido (as que estão no plano)
  const rFoto = corr('classica-dividida', [{ tipo: 'sem_foto', largura: 360, valor: 5.22, limite: 5, secoes: ['servicos:lista', 'equipe:placas', 'sobre:valores', 'inventada:x'] }, { tipo: 'sem_foto', largura: 1440, valor: 2.8, limite: 2.4, secoes: ['equipe:placas', 'agende:destaque'] }]);
  check('4. correcoes: trecho sem foto põe uma seção com foto no meio do trecho medido (as seções das duas larguras), com um motivo só',
    rFoto && JSON.stringify(rFoto.restricoes.apertar.foto) === '["servicos","equipe","sobre","agende"]' && rFoto.motivos.length === 1 && rFoto.motivos[0] === 'trecho sem foto de 5,22 telas no celular: uma seção com foto no meio', JSON.stringify(rFoto));
  // Convites longe: primeiro a faixa de agendamento; com ela, o convite vai para o meio
  const rConv = corr('artesanal-moldura', [{ tipo: 'convites', largura: 1440, valor: 2.9, limite: 2.3, secoes: ['galeria:tira', 'localizacao:cartao', 'duvidas:acordeao', 'equipe:placas'] }]);
  check('4. correcoes: convites para agendar longe põem a faixa de agendamento (com as seções do trecho)', rConv && JSON.stringify(rConv.restricoes.faixa) === '["galeria","localizacao","duvidas","equipe"]' && !rConv.restricoes.apertar.convite && rConv.motivos[0] === 'faixa de agendamento entra (convites para agendar longe no computador)', JSON.stringify(rConv));
  const rConv2 = corr('artesanal-moldura', [{ tipo: 'convites', largura: 1440, valor: 2.5, limite: 2.3, secoes: ['duvidas:acordeao', 'localizacao:cartao'] }], rConv.restricoes);
  check('4. correcoes: com a faixa já posta e os convites ainda longe, o convite principal vai para o meio', rConv2 && JSON.stringify(rConv2.restricoes.faixa) === JSON.stringify(rConv.restricoes.faixa) && JSON.stringify(rConv2.restricoes.apertar.convite) === '["duvidas","localizacao"]' && rConv2.motivos[0] === 'convites para agendar longe no computador: o convite vai para o meio', JSON.stringify(rConv2));
  const rFaixaNoPlano = corr('moderna-assimetrica', [{ tipo: 'convites', largura: 1440, valor: 2.5, limite: 2.3, secoes: ['galeria:carrossel', 'duvidas:acordeao'] }]);
  check('4. correcoes: com a faixa já no plano da IA, o convite principal vai para o meio', rFaixaNoPlano && !rFaixaNoPlano.restricoes.faixa && JSON.stringify(rFaixaNoPlano.restricoes.apertar.convite) === '["galeria","duvidas"]', JSON.stringify(rFaixaNoPlano));
  check('4. correcoes: os mesmos problemas com as restrições que já valem não mudam nada (null)', corr('classica-dividida', [{ tipo: 'sem_foto', largura: 360, valor: 5.22, limite: 5, secoes: ['servicos:lista'] }], rFoto.restricoes) === null && corr('industrial-panoramica', [{ tipo: 'lateral', largura: 1440, valor: 900, limite: 600, secoes: ['servicos:destaque'] }], rLat.restricoes) === null && corr('artesanal-moldura', [{ tipo: 'convites', largura: 1440, valor: 2.5, limite: 2.3, secoes: ['galeria:tira'] }], rConv2.restricoes) === null);
  check('4. correcoes: problemas que não são da estrutura (texto, contraste, botão de agendar) não mudam nada (null)', corr('classica-dividida', [{ tipo: 'texto', largura: 360, valor: 1, limite: 0, secoes: ['servicos:lista'] }, { tipo: 'contraste', largura: 1440, valor: 3, limite: 4.5, secoes: ['equipe:placas'] }, { tipo: 'agendar_dobra', largura: 360, valor: 0, limite: 1 }]) === null && A.correcoes(null, [{ tipo: 'vazio', largura: 360, valor: 400, secoes: ['servicos:lista'] }]) === null);
  // A estrutura com as restrições (a rodada 1 da correção automática; os problemas são os medidos no navegador)
  const est = (id, restricoes) => {
    const l = copia(caso(id).lead);
    const r = A.estrutura(l, { restricoes, fatosDaClinica: A.fatos(l) });
    return { r, ordem: r.criativo.plano.map(s => s.secao), plano: r.criativo.plano.map(s => `${s.secao}:${s.desenho}`), difs: A.diferencas(caso(id).dna, r.criativo) };
  };
  const eLat = est('industrial-panoramica', rLat.restricoes);
  check('4. estrutura: o desenho que deu laterais vazias sai e vira outro que cabe (o resto do plano fica)',
    !eLat.plano.includes('servicos:destaque') && eLat.plano.some(s => s.startsWith('servicos:')) && eLat.r.trocas.some(t => /^plano: serviços destaque → \w+ \(a correção pelas medições tirou\)$/.test(t)) && eLat.difs.length === 1 && /^serviços: destaque → \w+$/.test(eLat.difs[0]),
    `${eLat.plano.join(' > ')} | ${eLat.r.trocas.join('; ')} | ${eLat.difs.join('; ')}`);
  const eFoto = est('classica-dividida', { evitar: [], faixa: false, apertar: { foto: ['servicos', 'equipe', 'sobre'] } });
  check('4. estrutura: trecho sem foto (clássica): a galeria vai para o meio do trecho medido, entre os serviços e a equipe',
    eFoto.ordem.join('>') === 'servicos>galeria>equipe>sobre>agende>duvidas>localizacao>final>rodape' && eFoto.r.trocas.includes('plano: galeria foi para o meio do trecho sem foto') && eFoto.difs.join('; ') === 'ordem: serviços > galeria > equipe > sobre > agendamento > dúvidas > localização > final',
    `${eFoto.ordem.join('>')} | ${eFoto.difs.join('; ')}`);
  const eUrb = est('urbana-colagem', { evitar: [], faixa: false, apertar: { foto: ['servicos', 'agende', 'galeria'] } });
  check('4. estrutura: trecho sem foto com o final sem foto (urbana): o final ganha foto e a galeria vai para depois dos serviços',
    eUrb.plano.includes('final:foto') && eUrb.ordem.indexOf('galeria') === eUrb.ordem.indexOf('servicos') + 1 && eUrb.r.trocas.includes('plano: final faixa_cor → foto (trecho sem foto)') && eUrb.difs.includes('final: faixa_cor → foto'),
    `${eUrb.plano.join(' > ')} | ${eUrb.difs.join('; ')}`);
  const eConv = est('artesanal-moldura', rConv.restricoes);
  check('4. estrutura: convites longe (artesanal): a faixa de agendamento entra no meio do trecho medido, entre a galeria e as dúvidas',
    eConv.plano.includes('faixa_agenda:convite') && eConv.ordem.indexOf('faixa_agenda') === eConv.ordem.indexOf('galeria') + 1 && eConv.ordem.indexOf('duvidas') === eConv.ordem.indexOf('faixa_agenda') + 1 && eConv.difs.join('; ') === 'faixa de agendamento entrou',
    `${eConv.ordem.join('>')} | ${eConv.difs.join('; ')}`);
  // Um plano montado (como a IA faria) com a faixa já posta e o trecho sem convite entre a galeria e as dúvidas
  const P = (txt) => txt.split(' > ').map(x => { const [secao, desenho] = x.split(':'); return { secao, desenho, tom: '' }; });
  const estPlano = (id, plano, restricoes, mexe) => {
    const l = copia(caso(id).lead);
    l.previa.projeto.criativo.plano = P(plano);
    const f = A.fatos(l);
    const r = A.estrutura(l, { restricoes, fatosDaClinica: mexe ? mexe(f) : f });
    return { r, ordem: r.criativo.plano.map(s => s.secao), plano: r.criativo.plano.map(s => `${s.secao}:${s.desenho}`) };
  };
  const PLANO_CONV = 'servicos:abas > equipe:placas > faixa_agenda:convite > sobre:lado > agende:destaque > galeria:carrossel > duvidas:acordeao > localizacao:cartao > final:faixa_cor > rodape:colunas';
  const eConv2 = estPlano('classica-dividida', PLANO_CONV, { evitar: [], faixa: false, apertar: { convite: ['galeria', 'duvidas'] } });
  const eConv2Sem = estPlano('classica-dividida', PLANO_CONV, {});
  check('4. estrutura: com a faixa no plano e os convites ainda longe, o convite principal vai para o meio do trecho medido (entre a galeria e as dúvidas)',
    eConv2Sem.plano.join(' > ') === PLANO_CONV && eConv2.plano.includes('faixa_agenda:convite') && eConv2.r.trocas.join('; ') === 'plano: agendamento foi para o meio do trecho sem convite'
      && eConv2.ordem.join('>') === 'servicos>equipe>faixa_agenda>sobre>galeria>agende>duvidas>localizacao>final>rodape',
    `${eConv2.ordem.join('>')} | ${eConv2.r.trocas.join('; ')}`);
  // Sem galeria, o Sobre com foto leva a foto para o meio do trecho
  const eSobre = est('moderna-assimetrica', { evitar: ['galeria:carrossel', 'galeria:mosaico', 'galeria:tira', 'galeria:grade'], faixa: false, apertar: { foto: ['servicos', 'faixa_agenda', 'agende'] } });
  const PLANO_SEM_GAL = 'servicos:lista > agende:destaque > equipe:placas > duvidas:acordeao > sobre:lado > localizacao:dividido > final:foto > rodape:colunas';
  // Sem galeria (as fotos de cada primeira dobra também: o plano usa as da dobra escolhida)
  const tiraGaleria = (f) => ({ ...f, nGaleria: 0, galeria: [], fotos: Object.fromEntries(Object.entries(f.fotos || {}).map(([k, v]) => [k, { ...v, nGaleria: 0 }])) });
  const semGaleria = estPlano('classica-dividida', PLANO_SEM_GAL, { evitar: [], faixa: false, apertar: { foto: ['agende', 'equipe', 'duvidas'] } }, tiraGaleria);
  const semGaleriaSem = estPlano('classica-dividida', PLANO_SEM_GAL, {}, tiraGaleria);
  check('4. estrutura: sem galeria, o Sobre com foto vai para o meio do trecho sem foto',
    semGaleriaSem.plano.join(' > ') === PLANO_SEM_GAL && semGaleria.r.trocas.join('; ') === 'plano: sobre foi para o meio do trecho sem foto'
      && semGaleria.ordem.join('>') === 'servicos>agende>sobre>equipe>duvidas>localizacao>final>rodape',
    `${semGaleria.ordem.join('>')} | ${semGaleria.r.trocas.join('; ')}`);
  check('4. estrutura: sem restrições, o plano conferido fica como está (nada muda)', CASOS.every(cs => { const e = est(cs.id, {}); return JSON.stringify(e.r.criativo.plano) === JSON.stringify(caso(cs.id).dna.plano) && !e.difs.length; }), eSobre.plano.join(' > '));
  check('4. diferencas: troca de desenho, seção que entra e sai, a ordem e a primeira dobra',
    JSON.stringify(A.diferencas({ primeira_dobra: 'dividida', plano: [{ secao: 'servicos', desenho: 'lista' }, { secao: 'galeria', desenho: 'grade' }, { secao: 'final', desenho: 'foto' }, { secao: 'rodape', desenho: 'escuro' }] },
      { primeira_dobra: 'ponta', plano: [{ secao: 'galeria', desenho: 'grade' }, { secao: 'servicos', desenho: 'tabela' }, { secao: 'faixa_agenda', desenho: 'convite' }, { secao: 'final', desenho: 'foto' }, { secao: 'rodape', desenho: 'claro' }] }))
    === JSON.stringify(['serviços: lista → tabela', 'faixa de agendamento entrou', 'rodapé: escuro → claro', 'ordem: galeria > serviços > final', 'primeira dobra: dividida → ponta']) && A.diferencas(null, dnaDe('luxo-ponta')).length === 0,
    JSON.stringify(A.diferencas({ primeira_dobra: 'dividida', plano: [{ secao: 'servicos', desenho: 'lista' }] }, { primeira_dobra: 'dividida', plano: [] })));

  // ─── 5. As fotos ─────────────────────────────────────────────────────────────
  console.log('\n5. As fotos: as partes com foto, o limite do trecho sem foto e o tamanho das fotos da galeria');
  const previa = require('../src/previa');
  const PARTES = { 'classica-dividida': 4, 'urbana-colagem': 4, 'luxo-ponta': 3, 'minimalista-tipografica': 0, 'industrial-panoramica': 4, 'artesanal-moldura': 2, 'moderna-assimetrica': 3, 'imersiva-cartao': 3 };
  const partes = casos.map(c => `${c.caso.id} ${A.partesComFoto(c.lead)}`);
  check('5. partesComFoto nas 8 barbearias do acervo (a primeira dobra com a capa, o Sobre, a galeria e o final)', casos.every(c => A.partesComFoto(c.lead) === PARTES[c.caso.id]), partes.join(', '));
  check('5. partesComFoto sem o DNA do motor novo: 0', A.partesComFoto({ previa: { projeto: copia(fx.PROJETO_BARBEARIA) } }) === 0 && A.partesComFoto(null) === 0);
  const L = (id) => previa.limitesSemBanco(caso(id).lead).semFoto;
  const base = QO.LIMITES.semFoto;
  const vezes = (k) => ({ computador: Math.round(base.computador * k * 100) / 100, celular: Math.round(base.celular * k * 100) / 100 });
  check('5. o limite do trecho sem foto: o de sempre com 4 partes com foto, 1,4× com 3, 2× com 2 e solto (99×) com 1 ou nenhuma',
    JSON.stringify(L('classica-dividida')) === JSON.stringify(base) && JSON.stringify(L('luxo-ponta')) === JSON.stringify(vezes(1.4)) && JSON.stringify(L('artesanal-moldura')) === JSON.stringify(vezes(2)) && JSON.stringify(L('minimalista-tipografica')) === JSON.stringify(vezes(99)),
    JSON.stringify(casos.map(c => [c.caso.id, L(c.caso.id)])));
  const resto = (x) => { const y = copia(x); delete y.semFoto; return JSON.stringify(y); };
  check('5. os outros limites da conferência não mudam (espaço vazio, laterais, convites e foto esticada), e o original fica intacto', casos.every(c => resto(previa.limitesSemBanco(c.lead)) === resto(QO.LIMITES)) && QO.LIMITES.semFoto.computador === 2.4 && QO.LIMITES.semFoto.celular === 5);
  const clinica = copia(fx.CLINICA);
  clinica.previa = { versao: 2, slug: 'od-teste', fotos: [], projeto: copia(fx.PROJETO_CLINICA) };
  check('5. a odontologia (com banco de imagens) segue com os limites de sempre', JSON.stringify(previa.limitesSemBanco(clinica)) === JSON.stringify(QO.LIMITES));
  const em = { w: 1200, h: 1600 };
  const deit = { w: 1600, h: 1067 };
  const SIZES = [
    [['tira', 0, 3, em], '(min-width: 960px) 34vw, 72vw'],
    [['tira', 1, 6, em], '(min-width: 960px) 24vw, 72vw'],
    [['tira', 0, 3, deit], '(min-width: 960px) 68vw, 144vw'],
    [['carrossel', 0, 6, deit], '(min-width: 960px) 52vw, 97vw'],
    [['carrossel', 2, 6, em], '(min-width: 960px) 46vw, 86vw'],
    [['mosaico', 0, 6, deit], '(min-width: 960px) 48vw, 150vw'],
    [['mosaico', 0, 3, deit], '(min-width: 960px) 46vw, 150vw'],
    [['mosaico', 1, 6, deit], '(min-width: 960px) 24vw, 75vw'],
    [['mosaico', 3, 6, deit], '(min-width: 960px) 46vw, 75vw'],
    [['mosaico', 5, 6, em], '(min-width: 960px) 46vw, 100vw'],
    [['grade', 0, 9, deit], '(min-width: 960px) 38vw, 57vw'],
    [['grade', 0, 9, em], '(min-width: 960px) 33vw, 50vw'],
    [['grade', 0, 9, null], '(min-width: 960px) 38vw, 57vw'],
    [['tira', 0, 3, { w: 6000, h: 400 }], '(min-width: 960px) 300vw, 300vw']
  ];
  const sizesErrados = SIZES.filter(([a, esperado]) => A.sizesDaGaleria(...a) !== esperado).map(([a, esperado]) => `${a.slice(0, 3).join('/')}: ${A.sizesDaGaleria(...a)} (esperado ${esperado})`);
  check('5. o tamanho das fotos da galeria segue a moldura de cada desenho, maior quando a foto é mais deitada que a moldura (no máximo 300vw)', !sizesErrados.length, lista(sizesErrados));
  const comSizes = casos.filter(c => /data-arte="galeria:/.test(c.demo)).every(c => {
    const gal = blocoDe(c.demo, 'fotos');
    const sizes = [...gal.matchAll(/<img [^>]*sizes="([^"]+)"/g)].map(m => m[1]);
    return sizes.length >= 3 && sizes.every(s => /^\(min-width: 960px\) \d+vw, \d+vw$/.test(s));
  });
  check('5. a galeria da página usa esse tamanho em cada foto', comSizes);

  // ─── 6. A página: 8 barbearias, demonstração e oficial ────────────────────
  console.log('\n6. A página das 8 barbearias do acervo: demonstração, oficial sem agendamento online e oficial com a agenda');
  const naoMontou = casos.filter(c => !(c.dna && c.dna.direcao === c.caso.bruto.direcao && [c.demo, c.oficial].every(h => new RegExp(`<html lang="pt-BR" class="v3 [^"]*\\bnicho-barbearia\\b[^"]*\\bd-${c.dna.direcao}\\b`).test(h))));
  check('6. as 8 barbearias montam no motor novo com a direção pedida (demonstração e oficial)', !naoMontou.length, naoMontou.map(c => c.caso.id).join(', '));
  const semUmH1 = casos.filter(c => h1s(c.demo) !== 1 || h1s(c.oficial) !== 1);
  check('6. exatamente um h1 em cada página', !semUmH1.length, semUmH1.map(c => `${c.caso.id}: ${h1s(c.demo)}/${h1s(c.oficial)}`).join(', '));
  const demoRuim = [];
  for (const c of casos) {
    const h = c.demo;
    const p = [];
    if (!/\betq-ex\b/.test(h)) p.push('sem etiqueta "exemplo"');
    if ((h.match(/Valor a definir/g) || []).length !== c.lead.previa.projeto.textos.catalogo.itens.length) p.push('"Valor a definir" fora de algum serviço');
    if (!/noindex/.test(h)) p.push('sem noindex');
    if (!/\sdata-previa="/.test(h)) p.push('sem data-previa');
    if (!/Demonstração não oficial/.test(h)) p.push('sem o aviso de demonstração');
    if (!/<html[^>]*\bcom-agenda\b/.test(h)) p.push('sem a agenda');
    if (/data-arte="agende:/.test(h) && !/Horários de exemplo/.test(h)) p.push('sem o aviso dos horários de exemplo');
    if (!/Demonstração: as durações são estimadas e os valores ficam a definir pela barbearia/.test(h)) p.push('sem a nota dos serviços');
    if (!/Profissionais de exemplo, só para a demonstração/.test(h)) p.push('sem a nota da equipe de exemplo');
    if (p.length) demoRuim.push(`${c.caso.id}: ${p.join(', ')}`);
  }
  check('6. demonstração: as etiquetas "exemplo", "Valor a definir" em cada serviço, as notas da demonstração, a agenda, o noindex e o aviso de demonstração', !demoRuim.length, lista(demoRuim));
  const exemploNaDemo = casos.filter(c => {
    const itens = c.lead.previa.projeto.textos.catalogo.itens;
    const nEx = itens.filter(i => i.origem === 'exemplo').length;
    return !(itens.every(i => c.demo.includes(`>${i.nome}<`) || c.demo.includes(`>${i.nome} <`)) && (blocoDe(c.demo, 'catalogo').match(/\betq-ex\b/g) || []).length >= nEx);
  });
  check('6. demonstração: todos os serviços aparecem, os de exemplo com a etiqueta', !exemploNaDemo.length, exemploNaDemo.map(c => c.caso.id).join(', '));
  const ctaRuim = [];
  for (const c of casos) {
    const hero = blocoDe(c.demo, 'inicio');
    const principal = (/<a class="btn btn-cor[^"]*"[^>]*href="([^"]+)"/.exec(hero) || [])[1] || '';
    const equipe = blocoDe(c.demo, 'equipe');
    const profs = linksDe(equipe).filter(u => /\/agendar\?profissional=/.test(u));
    const servicos = linksDe(blocoDe(c.demo, 'catalogo')).filter(u => /\/agendar\?servico=s\d+$/.test(u));
    const p = [];
    if (principal !== `/p/${c.slug}/agendar`) p.push(`botão principal → ${principal || '(nenhum)'}`);
    if (/wa\.me|whatsapp/i.test(principal)) p.push('botão principal no WhatsApp');
    if (equipe && profs.length < 3) p.push(`equipe com ${profs.length} botões de agendar`);
    if (!equipe) p.push('sem a equipe');
    if (servicos.length !== c.lead.previa.projeto.textos.catalogo.itens.length) p.push(`serviços com ${servicos.length} botões de agendar`);
    if (p.length) ctaRuim.push(`${c.caso.id}: ${p.join(', ')}`);
  }
  check('6. demonstração: o botão principal leva ao agendamento (não ao WhatsApp), cada profissional e cada serviço com o "Agendar" dele', !ctaRuim.length, lista(ctaRuim));
  const proximos = casos.filter(c => !/agendar\?servico=s\d+&amp;data=\d{4}-\d{2}-\d{2}&amp;hora=\d{2}:\d{2}"/.test(c.demo));
  check('6. demonstração: os próximos horários livres levam ao agendamento com o serviço, o dia e a hora', !proximos.length, proximos.map(c => c.caso.id).join(', '));
  const oficialRuim = [];
  for (const c of casos) {
    const h = c.oficial;
    const p = [];
    if (/noindex/.test(h)) p.push('noindex');
    if (/\sdata-previa="/.test(h)) p.push('data-previa');
    if (/Demonstração não oficial|Horários de exemplo|Valor a definir|Profissionais de exemplo/.test(h)) p.push('aviso da demonstração');
    if (/<html[^>]*\bcom-agenda\b/.test(h) || /\/agendar/.test(h)) p.push('agendamento sem a versão oficial');
    if (/id="equipe"|data-arte="faixa_agenda:/.test(h)) p.push('a equipe de exemplo ou a faixa de agendamento');
    const principal = (/<a class="btn btn-cor[^"]*"[^>]*href="([^"]+)"/.exec(blocoDe(h, 'inicio')) || [])[1] || '';
    if (principal !== '#contato') p.push(`botão principal → ${principal}`);
    if (!/Site criado pela GBL\./.test(h)) p.push('sem o rodapé do oficial');
    if (p.length) oficialRuim.push(`${c.caso.id}: ${p.join(', ')}`);
  }
  check('6. oficial sem agendamento online: sem noindex, sem aviso de demonstração, sem agenda, sem a equipe de exemplo e o botão principal leva ao contato', !oficialRuim.length, lista(oficialRuim));
  // Oficial com a agenda de verdade: os serviços ativos e revisados, com o preço cadastrado
  {
    const c = caso('classica-dividida');
    const db = exemplo.demonstracao(c.lead, { agora: AGORA });
    db.servicos[0].preco = 45;
    db.servicos[1].preco = null;
    db.servicos[2].revisar = true;
    db.servicos[3].ativo = false;
    for (const p of db.profissionais) delete p.exemplo;
    const url = 'https://exemplo.com.br/s/ABC123/agendar';
    const h = pagina.pagina(c.lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA, agendaOficial: { urlAgendar: url, db, horario: [] } });
    const cat = blocoDe(h, 'catalogo');
    const principal = (/<a class="btn btn-cor[^"]*"[^>]*href="([^"]+)"/.exec(blocoDe(h, 'inicio')) || [])[1] || '';
    const servLinks = linksDe(cat).filter(u => u.startsWith(`${url}?servico=`));
    const ativos = db.servicos.filter(s => s.ativo !== false && !s.revisar);
    check('6. oficial com a agenda: os serviços ativos e revisados (nem o desativado nem o a revisar), com o preço cadastrado ou "Consulte"',
      ativos.every(s => cat.includes(`>${s.nome}<`)) && !cat.includes(`>${db.servicos[2].nome}<`) && !cat.includes(`>${db.servicos[3].nome}<`) && /R\$\s?45,00/.test(cat) && /Consulte/.test(cat) && !/Valor a definir/.test(h) && servLinks.length === ativos.length,
      `${servLinks.length}/${ativos.length} ${cat.slice(0, 200)}`);
    check('6. oficial com a agenda: o botão principal e a equipe levam ao agendamento de verdade, sem os próximos horários e sem as notas da demonstração',
      principal === url && linksDe(blocoDe(h, 'equipe')).filter(u => u.startsWith(`${url}?profissional=`)).length === db.profissionais.length && !/&amp;data=\d{4}/.test(h) && !/Horários de exemplo|Profissionais de exemplo|Demonstração/.test(h) && /<html[^>]*\bcom-agenda\b/.test(h) && !/noindex/.test(h),
      `${principal} ${linksDe(blocoDe(h, 'equipe')).join(' ')}`);
  }
  const comAvaliacao = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const t = falaDeAvaliacao(h); if (t) comAvaliacao.push(`${c.caso.id}/${modo}: …${t}…`); }
  for (const c of barbearias) { const t = falaDeAvaliacao(c.html); if (t) comAvaliacao.push(`${c.k.nome}: …${t}…`); }
  check('6. nenhuma página fala de avaliações, estrelas, depoimentos ou da nota do Google', !comAvaliacao.length, lista(comAvaliacao));
  const semMarcas = [];
  for (const c of casos) for (const [modo, h] of [['demo', c.demo], ['oficial', c.oficial]]) { const f = marcasQueFaltam(h); if (f.length) semMarcas.push(`${c.caso.id}/${modo}: ${f.join(', ')}`); }
  for (const c of barbearias) { const f = marcasQueFaltam(c.html); if (f.length) semMarcas.push(`${c.k.nome}: ${f.join(', ')}`); }
  check('6. as marcas da conferência e do script das páginas estão em todas (topo, menu, dobra, botões, seções com data-arte e data-c, mapa, dúvidas, abas, carrossel, galeria, barra e rodapé)', !semMarcas.length, lista(semMarcas));
  const creditosRuins = casos.filter(c => {
    const autores = [...new Set([...c.demo.matchAll(/data-leg="Foto: ([^"·]+) · Google Maps"/g)].map(m => m[1].trim()))];
    const rod = (/<p>Fotos do Google Maps, publicadas por: ([^<]+)\.<\/p>/.exec(c.demo.slice(c.demo.lastIndexOf('<footer'))) || [])[1] || '';
    return autores.some(a => !rod.includes(a)) || (!c.lead.previa.fotos.length && rod);
  });
  check('6. os créditos do rodapé citam os autores das fotos que aparecem (e nenhum sem foto)', !creditosRuins.length, creditosRuins.map(c => c.caso.id).join(', '));
  check('6. sem sorteio: a mesma barbearia dá a mesma página (demonstração e oficial)', casos.slice(0, 4).every(c => pagina.pagina(c.lead, { base: 'https://exemplo.com.br', agora: AGORA }) === c.demo && pagina.pagina(c.lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA }) === c.oficial));
  check('6. nada até aqui chamou a IA (o servidor falso não recebeu nenhum pedido)', IA.pedidos.length === 0, IA.pedidos.length);

  // ─── 6b. O .zip oficial de uma barbearia do motor novo ────────────────────────
  console.log('\n6b. O .zip oficial de duas barbearias do motor novo');
  {
    const exportar = require('../src/site/exportar');
    const rotas = pagina.ROTAS_EXPORTACAO;
    const fotoFalsa = path.join(process.env.DATA_DIR, 'foto-falsa.jpg');
    fs.writeFileSync(fotoFalsa, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    for (const id of ['luxo-ponta', 'minimalista-tipografica']) {
      const c = caso(id);
      const lead = copia(c.lead);
      const { arquivos, zip } = await exportar.exportar(lead, { agora: AGORA, baixar: async () => ({ file: fotoFalsa }) });
      const zs = zip.toString('utf8'); // o index.html vai sem compressão no .zip
      const html = zs.slice(zs.indexOf('<!doctype html>'), zs.indexOf('</html>') + 7);
      const tema = pagina.css(lead, { rotas });
      const dna = D.criativoDe(lead.previa.projeto);
      const daFonte = fontes.fontesDe(dna.tipografia, dna.detalhe, '').arquivos.map(a => `assets/${a}`);
      const fontesNoZip = arquivos.filter(a => /\.woff2?$/.test(a));
      check(`6b. ${id}: o .zip leva o estilo das páginas novas (criativo.css e o da barbearia), o script, o tema e o ícone, e não a base de sempre (site.css, barbearia.css)`,
        ['index.html', rotas.criativo, rotas.criativoBb, 'assets/site.js', 'assets/tema.css', 'assets/icone.svg', 'LEIA-ME.txt'].every(n => n && arquivos.includes(n)) &&
        !arquivos.includes('assets/site.css') && !arquivos.includes('assets/barbearia.css'), arquivos.join(', '));
      check(`6b. ${id}: as fontes da direção (no máximo 2 famílias e 4 arquivos), nem uma a mais`,
        fontesNoZip.length >= 1 && fontesNoZip.length <= 4 && fontesNoZip.length === daFonte.length && daFonte.every(a => arquivos.includes(a)), `${fontesNoZip.join(', ')} × ${daFonte.join(', ')}`);
      const locais = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]).concat([...html.matchAll(/srcset="([^"]+)"/g)].flatMap(m => m[1].split(',').map(s => s.trim().split(/\s+/)[0])))
        .filter(u => !/^(?:https?:|mailto:|tel:|data:|\/\/)/.test(u)).map(u => u.replace(/&amp;/g, '&').split('?')[0]);
      const doTema = [...tema.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => m[1]).filter(u => !/^data:/.test(u)).map(u => `assets/${u.split('?')[0]}`);
      const faltam = [...new Set(locais.concat(doTema))].filter(u => !arquivos.includes(u));
      check(`6b. ${id}: tudo o que a página e o tema pedem está no .zip (nada do sistema da GBL, nenhum arquivo faltando)`,
        locais.length >= 4 && !faltam.length && !/\/p\/arquivos|"\/p\//.test(html), `faltam: ${faltam.join(', ')}`);
      check(`6b. ${id}: o oficial sem aviso de demonstração, sem noindex e sem a agenda de exemplo`, /<html lang="pt-BR" class="v3 [^"]*\bnicho-barbearia\b/.test(html) && !/Demonstração não oficial|noindex|Valor a definir|\/agendar/.test(html));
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
  const ligadoAntes = motor.LIGADOS.has('barbearia');
  qa.conferir = async () => ({ disponivel: false, ok: true, erros: [], avisos: ['Sem conferência visual: o Chromium não está instalado no servidor.'], tetos: {}, medidas: {}, interacoes: {}, capturas: [] });
  qa.assinaturas = async (lst) => lst.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));
  const novaIA = (id, nome) => ({ ...copia(fx.BARBEARIA), id, name: nome, photos: [], status: 'novo' });
  try {
    // Resposta normal
    const lOk = novaIA('ia-bb-normal', 'Barbearia Sol Nascente');
    lOk.previa = { versao: 2, slug: 'ia-bb-normal-teste', fotos: [], contato: { nome: 'Gabriel', wa: '5511900000000' }, criadaEm: '2026-12-06T10:00:00.000Z', expiraEm: '2026-12-30T12:00:00.000Z' };
    const ctxOk = motor.contexto(lOk, { fotos: [] });
    const escolhida = ctxOk.curta.lista[1].id;
    const criativoIA = {
      direcao: escolhida, conceito: 'Corte de bairro', resumo: 'Uma barbearia de bairro com hora marcada.', porque: 'Atende de terça a sábado no centro.',
      personalidade: 'direta e gentil', sensacao: 'confiança', modo: '', cor_fundo: '', cor_texto: '', cor_marca: '', cor_destaque: '', cor_escura: '',
      tipografia: '', detalhe: '', elementos: [], primeira_dobra: '', cabecalho: '', barra_celular: '', titulos: '', botao_forma: '', botao_preenchimento: '', botao_caixa: '',
      separador: '', ritmo: '', respiro: '', grade: '', cantos: '', movimento: '', intensidade: '', foto_tratamento: '', foto_enquadramento: '', secundario: 'whatsapp',
      plano: [{ secao: 'servicos', desenho: 'tabela', tom: '' }, { secao: 'equipe', desenho: 'lista', tom: '' }, { secao: 'final', desenho: 'tipografico', tom: '' }], css: '.c-h2{letter-spacing:.02em}'
    };
    IA.respostas.push(() => ({ json: respostaDaIA(lOk, criativoIA) }));
    const n0 = IA.pedidos.length;
    let rOk = null;
    let eOk = null;
    try { rOk = await ia.projetarSiteV3(lOk, { fotos: [], imagens: [], contexto: ctxOk, motivo: 'teste' }); } catch (e) { eOk = e; }
    check('7. resposta normal: uma chamada só', !eOk && IA.pedidos.length - n0 === 1 && rOk.tentativas === 1, eOk ? eOk.message : IA.pedidos.length - n0);
    const pedido = (IA.pedidos[n0] || {}).body || {};
    const sys = Array.isArray(pedido.system) ? pedido.system : [];
    check('7. as instruções vão em 2 blocos guardados em cache por 1 hora: o texto comum e o guia da barbearia',
      sys.length === 2 && sys.every(b => b.type === 'text' && b.cache_control && b.cache_control.type === 'ephemeral' && b.cache_control.ttl === '1h')
      && sys[0].text === pv3.SISTEMA_V3 && sys[1].text === pv3.GUIAS_V3.barbearia && pv3.GUIAS_V3.barbearia !== pv3.GUIAS_V3.odontologia,
      JSON.stringify(sys.map(b => [b.type, b.cache_control, String(b.text).length])));
    const msgs = Array.isArray(pedido.messages) ? pedido.messages : [];
    const blocos = msgs[0] && Array.isArray(msgs[0].content) ? msgs[0].content : [];
    const textoPedido = blocos.length ? blocos[blocos.length - 1].text : '';
    const esperado = pv3.pedidoV3(lOk, { fotos: [], curta: ctxOk.curta, recentes: ctxOk.recentes });
    check('7. o pedido da barbearia fica fora do cache: a ficha, a lista curta e os sites recentes',
      msgs.length === 1 && msgs[0].role === 'user' && !JSON.stringify(msgs).includes('cache_control') && textoPedido === esperado && textoPedido.includes('<ficha>') && textoPedido.includes(sinais.paraIA(ctxOk.curta)) && textoPedido.includes('Direções dos últimos sites'),
      textoPedido.slice(0, 160));
    const formato = pedido.output_config && pedido.output_config.format;
    check('7. o formato da resposta é o SCHEMA_V3, em streaming', formato && formato.type === 'json_schema' && JSON.stringify(formato.schema) === JSON.stringify(pv3.SCHEMA_V3) && pedido.stream === true, JSON.stringify({ tipo: formato && formato.type, stream: pedido.stream }));
    check('7. o guia da barbearia fala do que ela tem (serviços, equipe, galeria, agendamento) e não fala de avaliações nem de tratamentos', /servicos/.test(pv3.GUIAS_V3.barbearia) && /equipe/.test(pv3.GUIAS_V3.barbearia) && /galeria/.test(pv3.GUIAS_V3.barbearia) && /faixa_agenda/.test(pv3.GUIAS_V3.barbearia) && !/tratamentos"|CRO|CFO/.test(pv3.GUIAS_V3.barbearia));
    if (rOk) {
      const rc = motor.criar(lOk, rOk.projeto, { bruto: rOk.bruto, ctx: ctxOk, origem: 'ia' });
      const dnaOk = D.criativoDe(rc.projeto);
      const planoOk = dnaOk ? dnaOk.plano.map(s => `${s.secao}:${s.desenho}`) : [];
      check('7. com a IA, a direção dela fica (a 2ª da lista curta), com origem ia, o conceito dela, o plano dela conferido e o estilo exclusivo, sem outra chamada',
        dnaOk && dnaOk.direcao === escolhida && dnaOk.origem === 'ia' && dnaOk.conceito.nome === 'Corte de bairro' && planoOk.includes('servicos:tabela') && planoOk.includes('equipe:lista') && planoOk.indexOf('servicos:tabela') < planoOk.indexOf('equipe:lista') && planoOk[planoOk.length - 2] === 'final:tipografico' && planoOk.length >= 8 && /\.c-h2/.test(dnaOk.css) && /^Direção criativa: /.test(rc.eventos[0][1]) && IA.pedidos.length - n0 === 1,
        dnaOk ? `${dnaOk.direcao}/${escolhida} ${dnaOk.origem} "${dnaOk.css}" ${planoOk.join(' > ')}` : rc.eventos.map(e => e.join(' ')).join(' / '));
    }
    // A repetição entre linhas vizinhas (o subtítulo com as palavras do título): uma reescrita com o aviso; repetida de
    // novo, o site sai assim mesmo (o aviso não barra, como os problemas)
    {
      const lRep = novaIA('ia-bb-repetida', 'Barbearia Pedra Fictícia');
      lRep.previa = { ...lOk.previa, slug: 'ia-bb-repetida-teste' };
      const ctxRep = motor.contexto(lRep, { fotos: [] });
      IA.respostas.push(() => ({ json: respostaDaIA(lRep, criativoIA, { repetida: true }) }));
      IA.respostas.push(() => ({ json: respostaDaIA(lRep, criativoIA, { repetida: true }) }));
      const n1 = IA.pedidos.length;
      let rRep = null;
      let eRep = null;
      try { rRep = await ia.projetarSiteV3(lRep, { fotos: [], imagens: [], contexto: ctxRep, motivo: 'teste' }); } catch (e) { eRep = e; }
      const segundo = JSON.stringify(((IA.pedidos[n1 + 1] || {}).body || {}).messages || '');
      check('7. o subtítulo que repete o título: uma reescrita pedida com o aviso, e com a repetição de novo o site sai assim mesmo (o aviso não barra)',
        !eRep && IA.pedidos.length - n1 === 2 && rRep.tentativas === 2 && segundo.includes('O subtítulo da abertura repete as palavras do título') && segundo.includes('Atendimento no horário'),
        eRep ? eRep.message : `${IA.pedidos.length - n1} chamadas, ${rRep && rRep.tentativas} tentativas`);
    }
    // Recusada, fora do formato e cortada: a chamada falha como problema da empresa (não pausa o robô) e o site sai sem
    // IA, com a primeira direção da lista curta, sem chamar a IA de novo
    const RUINS = [
      ['recusada', () => ({ texto: '', stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } }), /recusou/],
      ['fora do formato', () => ({ texto: 'Desculpe, não consigo montar esse projeto agora.' }), /fora do formato/],
      ['cortada', () => ({ texto: '{"analise":{"argumento":"Uma barbearia de bair', stop_reason: 'max_tokens' }), /cortada/]
    ];
    motor.ligar('barbearia');
    for (const [i, [nome, resposta, motivo]] of RUINS.entries()) {
      const nomeBb = ['Barbearia Brisa', 'Barbearia Vale', 'Barbearia Lume'][i];
      const l1 = novaIA(`ia-bb-${i}-direto`, nomeBb);
      const ctx1 = motor.contexto(l1, { fotos: [] });
      IA.respostas.push(resposta);
      const a = IA.pedidos.length;
      let e1 = null;
      try { await ia.projetarSiteV3(l1, { fotos: [], imagens: [], contexto: ctx1, motivo: 'teste' }); } catch (e) { e1 = e; }
      check(`7. resposta ${nome}: o pedido falha como problema da empresa (não pausa o robô), depois de uma chamada só`, e1 && e1.tipo === 'empresa' && motivo.test(e1.message) && IA.pedidos.length - a === 1, e1 ? `${e1.tipo}: ${e1.message} (${IA.pedidos.length - a} chamadas)` : 'não falhou');
      // O fluxo de verdade (src/previa.js): a montagem segue sem IA
      const l2 = novaIA(`ia-bb-${i}`, nomeBb);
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
        !e2 && IA.pedidos.length - b === 1 && pv.origem === 'padrao' && dna && dna.origem === 'padrao' && dna.nicho === 'barbearia' && dna.direcao === primeira && dna.plano.length >= 5 && !pv.projeto.arte && motivo.test(pv.aviso || '') && hist.some(x => /Direção criativa \(sem IA\)/.test(x)),
        `${e2 ? e2.message : ''} chamadas=${IA.pedidos.length - b} origem=${pv.origem} dna=${dna && dna.direcao}/${primeira} aviso=${pv.aviso}`);
      if (i === 0) {
        const html = dna ? pagina.pagina(l2, { base: '', agora: AGORA }) : '';
        check('7. a barbearia montada sem IA abre no motor novo, com a agenda de exemplo e os dois links (site e painel)', /<html lang="pt-BR" class="v3 [^"]*\bnicho-barbearia\b/.test(html) && /<html[^>]*\bcom-agenda\b/.test(html) && h1s(html) === 1 && !marcasQueFaltam(html).length, marcasQueFaltam(html).join(', '));
      }
    }
  } finally {
    if (!ligadoAntes) motor.ligar('barbearia', false);
    qa.conferir = conferirAntes;
    qa.assinaturas = assinaturasAntes;
    process.env.ANTHROPIC_API_KEY = '';
    delete process.env.ANTHROPIC_BASE_URL;
  }
  check('7. ao todo, 9 chamadas à IA simulada (1 normal, 2 com a repetição e 2 para cada resposta ruim) e nenhuma resposta programada sobrando', IA.pedidos.length === 9 && !IA.respostas.length, `${IA.pedidos.length} chamadas, ${IA.respostas.length} sobrando`);

  servidor.close();
  console.log(`\nTempo: ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  console.log(`${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
