/**
 * Mensagem de apresentação de cada empresa (envio automático) e leitura das respostas.
 *
 * Variáveis das mensagens:
 *   {saudacao}  Bom dia / Boa tarde / Boa noite, conforme a hora de Brasília
 *   {seunome}   seu nome (aba WhatsApp automático → Mensagens)
 *   {nome}      nome da empresa (sem o "slogan" que algumas colocam no nome do Google)
 *   {cidade}    cidade da empresa
 *   {elogio}    "Parabéns pela nota 4,9 no Google, com 87 avaliações!" quando a nota é 4,5 ou mais
 *               (com pelo menos 10 avaliações); fica vazio nos outros casos
 * Para variar o texto, escreva versões separadas por uma linha com ---: cada envio sorteia uma.
 */
const FOOTER_A = 'Se não tiver interesse, é só me avisar que eu não mando mais mensagens.';
const FOOTER_B = 'Se não fizer sentido agora, me avise que eu não mando mais mensagens.';

const DEFAULT_TEMPLATES = {
  odontologia:
`{saudacao}! Tudo bem? Aqui é {seunome}, da GBL. Eu crio sites para consultórios odontológicos.

Encontrei {nome} no Google Maps e vi que vocês ainda não têm um site próprio. {elogio}

Posso montar uma prévia de site para vocês, com fotos, horários, localização e pedido de horário pelo WhatsApp? É sem compromisso.

${FOOTER_A}
---
{saudacao}! Aqui é {seunome}, da GBL. Trabalho com sites para dentistas.

Vi o perfil de {nome} no Google e não encontrei um site de vocês. {elogio} Um site ajuda o paciente a conhecer o consultório antes de marcar e a pedir horário direto no WhatsApp.

Posso preparar uma prévia sem custo para vocês verem?

${FOOTER_B}`,
  pizzaria:
`{saudacao}! Tudo bem? Aqui é {seunome}, da GBL. Eu crio sites para pizzarias.

Encontrei {nome} no Google Maps e vi que vocês ainda não têm um site próprio. {elogio}

Posso montar uma prévia de site para vocês, com cardápio, fotos, horários e pedido direto no WhatsApp, sem taxa de aplicativo? É sem compromisso.

${FOOTER_A}
---
{saudacao}! Aqui é {seunome}, da GBL. Trabalho com sites para pizzarias.

Vi {nome} no Google e não encontrei um site de vocês. {elogio} Com um site, o cliente vê o cardápio e faz o pedido direto no WhatsApp, e vocês não pagam comissão para aplicativo.

Posso preparar uma prévia sem custo para vocês verem?

${FOOTER_B}`,
  lanchonete:
`{saudacao}! Tudo bem? Aqui é {seunome}, da GBL. Eu crio sites para lanchonetes e hamburguerias.

Encontrei {nome} no Google Maps e vi que vocês ainda não têm um site próprio. {elogio}

Posso montar uma prévia de site para vocês, com cardápio, fotos, horários e pedido direto no WhatsApp, sem taxa de aplicativo? É sem compromisso.

${FOOTER_A}
---
{saudacao}! Aqui é {seunome}, da GBL. Trabalho com sites para lanchonetes.

Vi {nome} no Google e não encontrei um site de vocês. {elogio} Com um site, o cliente vê o cardápio e faz o pedido direto no WhatsApp, e vocês não pagam comissão para aplicativo.

Posso preparar uma prévia sem custo para vocês verem?

${FOOTER_B}`
};

const MAX_TEMPLATE = 2000;

/** Hora de Brasília (o Brasil não tem mais horário de verão). */
function brt(date = new Date()) {
  return new Date(date.getTime() - 3 * 3600000);
}

function greeting(date = new Date()) {
  const h = brt(date).getUTCHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Mensagens salvas por você; o que estiver vazio usa o texto padrão. */
function templatesOf(settings = {}) {
  const saved = settings.templates || {};
  const out = {};
  for (const id of Object.keys(DEFAULT_TEMPLATES)) {
    out[id] = typeof saved[id] === 'string' && saved[id].trim() ? saved[id] : DEFAULT_TEMPLATES[id];
  }
  return out;
}

/** Várias versões separadas por uma linha com --- : escolhe uma ao acaso (as mensagens não ficam idênticas). */
function variants(tpl) {
  return String(tpl || '').split(/\n\s*-{3,}\s*\n/).map(s => s.trim()).filter(Boolean);
}

/** "Pizzaria do Zé - Delivery e Rodízio" -> "Pizzaria do Zé" (tira o slogan que alguns põem no nome). */
function shortName(name) {
  const full = String(name || '').trim();
  const first = full.split(/\s+[-–—|•]\s+/)[0].trim();
  return first.length >= 3 ? first : full;
}

/** Elogio só para quem tem nota alta: com nota baixa, a frase fica vazia. */
function praise(lead) {
  const rating = Number(lead.rating) || 0;
  const count = Number(lead.ratingCount) || 0;
  if (rating < 4.5 || count < 10) return '';
  return `Parabéns pela nota ${rating.toFixed(1).replace('.', ',')} no Google, com ${count.toLocaleString('pt-BR')} avaliações!`;
}

function render(tpl, lead, settings = {}, date = new Date()) {
  return String(tpl || '')
    .replace(/\{saudacao\}/g, greeting(date))
    .replace(/\{seunome\}/g, String(settings.senderName || '').trim())
    .replace(/\{nome\}/g, shortName(lead.name))
    .replace(/\{cidade\}/g, lead.city || '')
    .replace(/\{elogio\}/g, praise(lead))
    // Arruma os espaços que sobram quando uma variável fica vazia
    .split('\n').map(line => line.replace(/[ \t]{2,}/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Monta a mensagem de uma empresa. `pick` escolhe a versão (0 a 1); padrão: sorteio. */
function build(lead, settings = {}, date = new Date(), pick = Math.random) {
  const templates = templatesOf(settings);
  const options = variants(templates[lead.segment] || templates.odontologia);
  const tpl = options[Math.min(options.length - 1, Math.floor(pick() * options.length))] || '';
  return render(tpl, lead, settings, date);
}

/** A mensagem usa {seunome} mas o nome não foi preenchido? (o envio fica parado até preencher) */
function missingSenderName(settings = {}) {
  if (String(settings.senderName || '').trim()) return false;
  return Object.values(templatesOf(settings)).some(t => t.includes('{seunome}'));
}

/** Variável escrita errado, como {nomee} ou {Nome}: o texto sairia com chaves para o cliente. */
const KNOWN = new Set(['saudacao', 'seunome', 'nome', 'cidade', 'elogio']);
function unknownVariables(tpl) {
  return [...String(tpl || '').matchAll(/\{([^{}\s]{1,30})\}/g)].map(m => m[1]).filter(v => !KNOWN.has(v));
}

// Pedidos para parar e recusas: o contato vira "Não quer contato" e nunca mais recebe mensagem.
// Frases específicas: "para" sozinho NÃO conta (ex.: "pode mandar para mim" é interesse, não recusa).
const OPT_OUT = new RegExp('(^|[^\\p{L}])(' + [
  'pare', 'parar', 'para de', 'pode parar', 'sair da lista', 'me tir[ae]', 'remov[ae]r?', 'descadastr\\p{L}*', 'stop',
  'sem interesse', 'n[aã]o (tenho|temos|tem) interesse', 'n[aã]o (estou|estamos|t[oô]) interessad\\p{L}*',
  'n[aã]o (quero|queremos)', 'n[aã]o (me )?(envi|mand)\\p{L}*', 'n[aã]o (precis[ao]|precisamos)',
  'bloque(ar|ado|io|ei)', 'denunci\\p{L}*', 'spam',
  'j[aá] (tenho|temos|possuo|possu[ií]mos) (um )?site', 'obrigad[oa],? mas n[aã]o', 'n[aã]o,? obrigad[oa]'
].join('|') + ')(?![\\p{L}])', 'iu');

function isOptOut(text) {
  return OPT_OUT.test(String(text || '').normalize('NFC'));
}

module.exports = {
  DEFAULT_TEMPLATES, MAX_TEMPLATE, brt, greeting, templatesOf, variants, shortName, praise, render, build,
  missingSenderName, unknownVariables, isOptOut
};
