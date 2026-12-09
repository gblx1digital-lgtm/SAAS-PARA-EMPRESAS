/**
 * As páginas do motor de direção criativa: o site de cada nicho (pelo adaptador dele) e o CSS próprio de cada site.
 * Só para os projetos com projeto.criativo (o DNA): os outros seguem src/site/pagina.js como sempre.
 */
const D = require('./dna');
const tokens = require('./tokens');

// Os nichos que já têm o motor novo (o adaptador de cada um: o plano de navegação, a estrutura e a página)
const ADAPTADORES = { odontologia: () => require('./odontologia'), barbearia: () => require('./barbearia'), pizzaria: () => require('./pizzaria') };

/** O adaptador de um nicho, ou null. */
const adaptadorDe = (nicho) => (ADAPTADORES[nicho] ? ADAPTADORES[nicho]() : null);

/** O DNA do lead quando o nicho dele tem o motor novo; senão, null (a página de sempre). */
function dnaDe(lead) {
  const dna = D.criativoDe(lead && lead.previa && lead.previa.projeto);
  return dna && ADAPTADORES[dna.nicho] ? dna : null;
}

/** A página do site no motor novo (lead com projeto.criativo: confira antes com dnaDe). */
function pagina(lead, opts = {}) {
  return adaptadorDe(dnaDe(lead).nicho).pagina(lead, opts);
}

/**
 * O CSS próprio do site (/p/<código>/tema.css e o assets/tema.css do .zip): as fontes, as variáveis de sempre (as
 * páginas de agendamento e do painel usam as mesmas), os valores do DNA e o estilo exclusivo já conferido.
 * r: as rotas (onde ficam as fontes).
 */
function css(lead, { r } = {}) {
  const dna = dnaDe(lead);
  // As fotos do site: nos sites com as fotos reais, o ponto de foco de cada autorizada (tokens.focos)
  return tokens.css(dna, { r, nicho: dna.nicho, fotos: (lead.previa && lead.previa.fotos) || [] });
}

module.exports = { ADAPTADORES, adaptadorDe, dnaDe, pagina, css };
