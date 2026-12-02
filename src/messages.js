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

// ─── Áudio (voz do computador) ───────────────────────────────────────────────
// O que o áudio fala, por nicho: escrito para ser ouvido (frases curtas, sem emoji e sem link).
const AUDIO_FIM = 'Se tiver interesse, é só me responder aqui. E se não fizer sentido, me avisa que eu não mando mais mensagem, tá bom? Um abraço!';
const DEFAULT_AUDIO_TEMPLATES = {
  odontologia:
`{saudacao}! Tudo bem? Meu nome é {seunome}, sou da GBL, e eu crio sites para consultórios odontológicos. Encontrei {nome} no Google Maps e vi que vocês ainda não têm um site próprio. {elogio} Eu posso montar uma prévia de site para vocês, com fotos, horários e agendamento pelo WhatsApp, sem compromisso nenhum. ${AUDIO_FIM}`,
  pizzaria:
`{saudacao}! Tudo bem? Meu nome é {seunome}, sou da GBL, e eu crio sites para pizzarias. Encontrei {nome} no Google Maps e vi que vocês ainda não têm um site próprio. {elogio} Eu posso montar uma prévia de site para vocês, com o cardápio e o pedido direto no WhatsApp, sem pagar taxa de aplicativo. É sem compromisso nenhum. ${AUDIO_FIM}`,
  lanchonete:
`{saudacao}! Tudo bem? Meu nome é {seunome}, sou da GBL, e eu crio sites para lanchonetes e hamburguerias. Encontrei {nome} no Google Maps e vi que vocês ainda não têm um site próprio. {elogio} Eu posso montar uma prévia de site para vocês, com o cardápio e o pedido direto no WhatsApp, sem pagar taxa de aplicativo. É sem compromisso nenhum. ${AUDIO_FIM}`
};

// Texto curto que vai antes do áudio, no modo "Texto e depois áudio" (o mesmo para todos os nichos)
const DEFAULT_AUDIO_INTRO =
`{saudacao}! Tudo bem? Aqui é {seunome}, da GBL. Segue um áudio rapidinho sobre {nome} 👇

(${FOOTER_A})`;

const MAX_TEMPLATE = 2000;
const MAX_AUDIO_TEMPLATE = 1200; // o Google aceita até ~5.000 letras; áudio de prospecção deve ser curto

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

/** O que o áudio fala, por nicho (salvo por você ou o padrão). */
function audioTemplatesOf(settings = {}) {
  const saved = settings.audioTemplates || {};
  const out = {};
  for (const id of Object.keys(DEFAULT_AUDIO_TEMPLATES)) {
    out[id] = typeof saved[id] === 'string' && saved[id].trim() ? saved[id] : DEFAULT_AUDIO_TEMPLATES[id];
  }
  return out;
}

function audioIntroOf(settings = {}) {
  return typeof settings.audioIntro === 'string' && settings.audioIntro.trim() ? settings.audioIntro : DEFAULT_AUDIO_INTRO;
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

/**
 * Nome do jeito que a voz deve falar: sem slogan, sem emoji e, se estiver todo em MAIÚSCULAS,
 * com só a primeira letra maiúscula (o Google soletra palavras em maiúsculas, como siglas).
 */
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no']);
/** Nome sem slogan e, se estiver todo em MAIÚSCULAS, só com as iniciais maiúsculas (texto em caixa alta parece grito). */
function niceName(name) {
  let n = shortName(name);
  const letras = n.replace(/[^\p{L}]/gu, '');
  if (letras.length > 3 && letras === letras.toUpperCase()) {
    n = n.toLowerCase().split(/(\s+)/).map((w, i) => (i > 0 && MINUSCULAS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join('');
  }
  return n;
}
function spokenName(name) {
  return niceName(name).replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/&/g, ' e ').replace(/\s{2,}/g, ' ').trim();
}

/** Elogio só para quem tem nota alta: com nota baixa, a frase fica vazia. */
function praise(lead) {
  const rating = Number(lead.rating) || 0;
  const count = Number(lead.ratingCount) || 0;
  if (rating < 4.5 || count < 10) return '';
  return `Parabéns pela nota ${rating.toFixed(1).replace('.', ',')} no Google, com ${count.toLocaleString('pt-BR')} avaliações!`;
}

function render(tpl, lead, settings = {}, date = new Date(), { fala = false } = {}) {
  const out = String(tpl || '')
    .replace(/\{saudacao\}/g, greeting(date))
    .replace(/\{seunome\}/g, String(settings.senderName || '').trim())
    .replace(/\{nome\}/g, fala ? spokenName(lead.name) : niceName(lead.name))
    .replace(/\{cidade\}/g, lead.city || '')
    .replace(/\{elogio\}/g, praise(lead))
    // Arruma os espaços que sobram quando uma variável fica vazia
    .split('\n').map(line => line.replace(/[ \t]{2,}/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Para a voz: sem emoji e numa linha só
  return fala ? out.replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/\s+/g, ' ').trim() : out;
}

/** Monta a mensagem de uma empresa. `pick` escolhe a versão (0 a 1); padrão: sorteio. */
function build(lead, settings = {}, date = new Date(), pick = Math.random) {
  const templates = templatesOf(settings);
  const options = variants(templates[lead.segment] || templates.odontologia);
  const tpl = options[Math.min(options.length - 1, Math.floor(pick() * options.length))] || '';
  return render(tpl, lead, settings, date);
}

/** O que o áudio vai falar para uma empresa. */
function buildAudio(lead, settings = {}, date = new Date(), pick = Math.random) {
  const templates = audioTemplatesOf(settings);
  const options = variants(templates[lead.segment] || templates.odontologia);
  const tpl = options[Math.min(options.length - 1, Math.floor(pick() * options.length))] || '';
  return render(tpl, lead, settings, date, { fala: true });
}

/** Texto curto que vai antes do áudio. */
function buildAudioIntro(lead, settings = {}, date = new Date(), pick = Math.random) {
  const options = variants(audioIntroOf(settings));
  const tpl = options[Math.min(options.length - 1, Math.floor(pick() * options.length))] || '';
  return render(tpl, lead, settings, date);
}

/** Alguma mensagem (texto ou áudio) usa {seunome} mas o nome não foi preenchido? (o envio fica parado) */
function missingSenderName(settings = {}) {
  if (String(settings.senderName || '').trim()) return false;
  return [...Object.values(templatesOf(settings)), ...Object.values(audioTemplatesOf(settings)), audioIntroOf(settings)]
    .some(t => t.includes('{seunome}'));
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
  DEFAULT_AUDIO_TEMPLATES, DEFAULT_AUDIO_INTRO, MAX_AUDIO_TEMPLATE, audioTemplatesOf, audioIntroOf, niceName, spokenName, buildAudio, buildAudioIntro,
  DEFAULT_TEMPLATES, MAX_TEMPLATE, brt, greeting, templatesOf, variants, shortName, praise, render, build,
  missingSenderName, unknownVariables, isOptOut
};
