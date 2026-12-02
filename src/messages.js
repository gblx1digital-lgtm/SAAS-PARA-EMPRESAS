/**
 * Saudação pela hora de Brasília, nome curto da empresa e leitura das respostas (recusas).
 * As mensagens de prospecção são escritas pela IA, uma para cada empresa (src/ia.js).
 */

/** Hora de Brasília (o Brasil não tem mais horário de verão). */
function brt(date = new Date()) {
  return new Date(date.getTime() - 3 * 3600000);
}

function greeting(date = new Date()) {
  const h = brt(date).getUTCHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** "Pizzaria do Zé - Delivery e Rodízio" -> "Pizzaria do Zé" (tira o slogan que alguns põem no nome). */
function shortName(name) {
  const full = String(name || '').trim();
  const first = full.split(/\s+[-–—|•]\s+/)[0].trim();
  return first.length >= 3 ? first : full;
}

/** Falta o seu nome? A IA precisa dele para se apresentar (o envio fica parado até preencher). */
function missingSenderName(settings = {}) {
  return !String(settings.senderName || '').trim();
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

module.exports = { brt, greeting, shortName, missingSenderName, isOptOut };
