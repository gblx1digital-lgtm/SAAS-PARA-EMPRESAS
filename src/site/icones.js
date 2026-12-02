/**
 * Ícones do site da prévia (SVG em linha, traço de 1,8 px, 24x24). Vários vêm do site da Lepper
 * (sites/dra-emili/src/icons.js); os de comida e entrega foram desenhados para as prévias.
 */
const TOOTH = 'M7.2 3.6c-2.3 0-3.9 1.9-3.9 4.4 0 2 .8 3.1 1.3 4.7.5 1.7.7 7.6 2.5 7.6 1.6 0 1.4-4.8 4.4-4.8s2.8 4.8 4.4 4.8c1.8 0 2-5.9 2.5-7.6.5-1.6 1.3-2.7 1.3-4.7 0-2.5-1.6-4.4-3.9-4.4-1.6 0-2.6.9-4.3.9S8.8 3.6 7.2 3.6z';

const ICONES = {
  whatsapp: '<path d="M3.5 20.5l1.2-4.3A8.5 8.5 0 1 1 8 19.4l-4.5 1.1z"/><path d="M9 8.6c.2-.5.5-.6.8-.6h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .5-.1.7l-.5.6c-.1.2-.1.4 0 .5.6 1 1.4 1.8 2.4 2.4.2.1.4.1.5 0l.6-.5c.2-.2.5-.2.7-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3-.2.6-.6.8-.7.4-1.6.5-2.5.1a9.7 9.7 0 0 1-4.9-4.9c-.4-.9-.3-1.8.1-2.5z"/>',
  local: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  telefone: '<path d="M6.6 3.5h2.6l1.4 4-1.9 1.3a10.6 10.6 0 0 0 6.5 6.5l1.3-1.9 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>',
  estrela: '<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8.5 13.5l2.2 2.2 4.8-4.6"/>',
  conversa: '<path d="M4.5 5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4.5 3.5V16h-1a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 9.5h8M8 12.5h5"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  mapa: '<path d="M9 4.5l-5 2v13l5-2 6 2 5-2v-13l-5 2-6-2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  navegar: '<path d="M12 3.5l7 17-7-4-7 4z"/>',
  ampliar: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4M11 8.5v5M8.5 11h5"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
  escudo: '<path d="M12 3l7 3v5.5c0 4.4-3 8.1-7 9.5-4-1.4-7-5.1-7-9.5V6z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.4"/>',
  coracao: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  cartao: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 9.5h18M7 15h3"/>',
  acessivel: '<circle cx="12" cy="4.6" r="1.6"/><path d="M6 8.5l6 1 6-1M12 9.5v4.5l-3 6M12 14l3 6"/>',
  carro: '<path d="M5 16.5V12l1.8-4.5h10.4L19 12v4.5"/><path d="M3.5 12h17v4.5h-17z"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/>',
  dente: `<path d="${TOOTH}"/>`,
  sorriso: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 13.6c1 1.3 2.3 2 3.8 2s2.8-.7 3.8-2"/><path d="M9 9.5h.01M15 9.5h.01"/>',
  brilho: '<path d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z"/><path d="M19 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  aparelho: '<path d="M3.5 9.5c2.5 2 5.3 3 8.5 3s6-1 8.5-3"/><rect x="5.5" y="9" width="3" height="3" rx=".6"/><rect x="10.5" y="10.5" width="3" height="3" rx=".6"/><rect x="15.5" y="9" width="3" height="3" rx=".6"/>',
  implante: '<path d="M7.5 3.5h9c0 2.7-1.6 4.5-4.5 4.5S7.5 6.2 7.5 3.5z"/><path d="M9 10h6M9.5 13h5M10 16h4M10.5 19h3M10 8l.5 12.5h3L14 8"/>',
  crianca: '<circle cx="12" cy="7" r="3"/><path d="M6.5 20.5c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6"/><path d="M9.6 6.4h.01M14.4 6.4h.01"/>',
  pizza: '<path d="M12 21L3.8 7.2A15.5 15.5 0 0 1 20.2 7.2z"/><path d="M5.4 9.9a12.4 12.4 0 0 1 13.2 0"/><circle cx="10" cy="12" r="1.1"/><circle cx="13.6" cy="14.6" r="1.1"/><circle cx="12.6" cy="10.4" r=".7"/>',
  lanche: '<path d="M4 10.5a8 6 0 0 1 16 0z"/><path d="M3.5 13.5h17"/><path d="M4.5 16.5h15a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M9 7.5h.01M12 6.5h.01M15 7.5h.01"/>',
  bebida: '<path d="M7 7.5h10l-1.2 12.5H8.2z"/><path d="M6.5 7.5h11M12 7.5V3.5l3-.5"/>',
  doce: '<path d="M5 13a7 7 0 0 1 14 0z"/><path d="M4 13h16l-1.5 6.5h-13z"/><path d="M12 4.5v1.5"/>',
  entrega: '<circle cx="6.5" cy="17" r="2.5"/><circle cx="17.5" cy="17" r="2.5"/><path d="M9 17h6M14.5 7.5h3l2 5.5"/><path d="M3.5 13.5l2-4h6l1.5 4"/><path d="M15 12.5h-3.5"/>',
  sacola: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  fogo: '<path d="M12 21c-3.6 0-6-2.4-6-5.7 0-3.5 2.6-5.1 3.4-8.3 1.9 1.3 2.5 3.1 2.6 4.4 1-1 1.5-2.4 1.5-3.7 2.6 1.8 4.5 4.5 4.5 7.6 0 3.3-2.4 5.7-6 5.7z"/>'
};

/** <svg> de um ícone (ou do ícone padrão, se o nome não existir). */
function icone(nome, cls = 'ico') {
  const corpo = ICONES[nome] || ICONES.check;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
}

module.exports = { icone, NOMES: Object.keys(ICONES) };
