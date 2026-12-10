/**
 * Ícones do site da prévia (SVG em linha, traço de 1,8 px, 24x24). Vários vêm do site da Lepper
 * (sites/dra-emili/src/icons.js); os de comida, entrega e barbearia foram desenhados para as prévias.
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
  fogo: '<path d="M12 21c-3.6 0-6-2.4-6-5.7 0-3.5 2.6-5.1 3.4-8.3 1.9 1.3 2.5 3.1 2.6 4.4 1-1 1.5-2.4 1.5-3.7 2.6 1.8 4.5 4.5 4.5 7.6 0 3.3-2.4 5.7-6 5.7z"/>',
  hamburguer: '<path d="M4.5 10.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6z"/><path d="M3.5 13.5h17"/><path d="M5 16.5h14a2 2 0 0 1-2 2.5H7a2 2 0 0 1-2-2.5z"/><path d="M9 7.6h.01M12 6.8h.01M15 7.6h.01"/>',
  moto: '<circle cx="6" cy="16.5" r="3"/><circle cx="18" cy="16.5" r="3"/><path d="M9 16.5h5.5l2-5h-4l-1.5-3H8.5"/><path d="M14.5 11.5L18 16.5M4.5 11.5h4.5l2 3"/>',
  garfo: '<path d="M7 3.5v6a2 2 0 0 0 2 2v9M11 3.5v6a2 2 0 0 1-2 2M9 3.5v5"/><path d="M17 20.5V3.5c-2 .8-3 3-3 6v3.5h3"/>',
  cafe: '<path d="M4.5 9.5h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.8"/><path d="M8.5 3.5c-.6.8-.6 1.7 0 2.5M12 3.5c-.6.8-.6 1.7 0 2.5"/>',
  pao: '<path d="M4 13.5c0-4.2 3.6-7.5 8-7.5s8 3.3 8 7.5c0 2.8-1.5 4-3.5 4h-9C5.5 17.5 4 16.3 4 13.5z"/><path d="M9 9.5l1.5 2.5M12.5 8.5l1.5 2.5M16 10l1 2"/>',
  sorvete: '<path d="M8 10.5l4 10 4-10"/><path d="M7.2 10.5a4.8 4.8 0 1 1 9.6 0z"/>',
  tesoura: '<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.6 8.4L20 17M8.6 15.6L20 7"/>',
  navalha: '<path d="M6.3 5.2h12.9a1.6 1.6 0 0 1 1.6 1.7c-.2 1.8-1.7 3.2-3.5 3.2H8.6z"/><rect x="5" y="12.1" width="14" height="2.8" rx="1.4" transform="rotate(42 12 13.5)"/>',
  pente: '<rect x="3.5" y="6" width="17" height="4.5" rx="1.2"/><path d="M6 10.5V18M9 10.5V18M12 10.5V18M15 10.5V18M18 10.5v4.5"/>',
  bigode: '<path d="M12 10.6c-1.1-1.7-3.4-2.3-5-1.2-1.1.8-1.5 2-2.7 2.3-.8.2-1.5-.1-1.8-.6.1 2.7 2.5 4.6 5.4 4.2 1.9-.3 3.3-1.5 4.1-2.9.8 1.4 2.2 2.6 4.1 2.9 2.9.4 5.3-1.5 5.4-4.2-.3.5-1 .8-1.8.6-1.2-.3-1.6-1.5-2.7-2.3-1.6-1.1-3.9-.5-5 1.2z"/>',
  chave: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L3.5 17.5v3h3l5.3-5.3a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  pincel: '<path d="M19.5 4.5l-8.8 8.8"/><path d="M10.7 13.3c-2.4-.5-4.2 1-4.2 3.2 0 1.6-1 2.6-2 3 3 1 7.5.2 7.6-3.3z"/><path d="M14 8l2 2"/>',
  haltere: '<path d="M7 8v8M17 8v8M4 10v4M20 10v4M7 12h10"/>',
  pata: '<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6.5" r="1.8"/><circle cx="13.5" cy="6.5" r="1.8"/><circle cx="17" cy="10" r="1.8"/><path d="M12 12c-2.6 0-5 3-5 5.2 0 1.5 1.2 2.3 2.6 2.3 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.4 0 2.6-.8 2.6-2.3 0-2.2-2.4-5.2-5-5.2z"/>',
  folha: '<path d="M19.5 4.5C10 4.5 4.5 9 4.5 15.5c0 1.6.4 3 1 4 1-.1 2.4-.5 4-1 6.5-1.9 10-7 10-14z"/><path d="M5.5 19.5c2.5-4 6-7 9-9"/>',
  casa: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5v10h12v-10"/><path d="M10 19.5v-5h4v5"/>',
  pessoas: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5"/><path d="M15.5 5.3a3 3 0 0 1 0 5.4M17 14.2c2 .6 3.5 2.7 3.5 5.3"/>',
  presente: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3.5 9h17v3.5h-17zM12 9v11"/><path d="M12 9c-1-3-5-4-5-1.5C7 9 12 9 12 9zM12 9c1-3 5-4 5-1.5C17 9 12 9 12 9z"/>',
  raio: '<path d="M13.5 3L5.5 13.5h6l-1 7.5 8-10.5h-6z"/>',
  gota: '<path d="M12 3.5s-6 6.7-6 10.8a6 6 0 0 0 12 0c0-4.1-6-10.8-6-10.8z"/>',
  mesa: '<path d="M4 9.5h16M6 9.5l-1.5 10M18 9.5l1.5 10M8 9.5V6.5h8v3"/>',
  anterior: '<path d="M15 5l-7 7 7 7"/>',
  proxima: '<path d="M9 5l7 7-7 7"/>',
  aspas: '<path d="M9.5 7.5C6.5 8.5 5 10.7 5 13.6V17h4.5v-4.5H7.3c.2-1.6 1.1-2.7 2.7-3.3zM18.5 7.5c-3 1-4.5 3.2-4.5 6.1V17h4.5v-4.5h-2.2c.2-1.6 1.1-2.7 2.7-3.3z"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5"/>',
  estetoscopio: '<path d="M6 3.5v5a4 4 0 0 0 8 0v-5"/><path d="M10 12.5v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="10.5" r="2"/>',
  olho: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  // Interface do agendamento e do painel do dono
  lixo: '<path d="M4.5 7h15M10 11v6M14 11v6"/><path d="M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7"/><path d="M9.5 7V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3V7"/>',
  editar: '<path d="M4 20h4L19.3 8.7a2.1 2.1 0 0 0 0-3l-1-1a2.1 2.1 0 0 0-3 0L4 16z"/><path d="M13.5 6.5l4 4"/>',
  bloqueio: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  grafico: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
  usuario: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  baixar: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M5 19.5h14"/>',
  alerta: '<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.2h.01"/>',
  ajustes: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  lista: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  refazer: '<path d="M4.5 12a7.5 7.5 0 0 1 12.9-5.2L19.5 9"/><path d="M19.5 4v5h-5"/><path d="M19.5 12a7.5 7.5 0 0 1-12.9 5.2L4.5 15"/><path d="M4.5 20v-5h5"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  // Pedidos online (pizzarias): carrinho, menos, recibo, cupom, dinheiro e Pix
  carrinho: '<path d="M3 4h2.2l2.1 11.2a1.6 1.6 0 0 0 1.6 1.3h8.4a1.6 1.6 0 0 0 1.6-1.2L20.5 8H6.1"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  menos: '<path d="M5 12h14"/>',
  recibo: '<path d="M6 3.5h12v17l-2.5-1.6-2 1.6-1.5-1.2-1.5 1.2-2-1.6L6 20.5z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  cupom: '<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M14.5 6v12" stroke-dasharray="1.6 2"/>',
  dinheiro: '<rect x="2.5" y="6.5" width="19" height="11" rx="1.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>',
  pix: '<path d="M12 3.2l3.4 3.4a2 2 0 0 0 1.4.6h.9L20.8 10.3a2.4 2.4 0 0 1 0 3.4l-3.1 3.1h-.9a2 2 0 0 0-1.4.6L12 20.8l-3.4-3.4a2 2 0 0 0-1.4-.6h-.9L3.2 13.7a2.4 2.4 0 0 1 0-3.4l3.1-3.1h.9a2 2 0 0 0 1.4-.6z"/><path d="M8.6 9.2l2.2 2.2a1.7 1.7 0 0 0 2.4 0l2.2-2.2M8.6 14.8l2.2-2.2a1.7 1.7 0 0 1 2.4 0l2.2 2.2"/>'
};

/** <svg> de um ícone (ou do ícone padrão, se o nome não existir). */
function icone(nome, cls = 'ico') {
  const corpo = ICONES[nome] || ICONES.check;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
}

// Ícones de interface (não servem para itens e benefícios)
const INTERFACE = new Set(['seta', 'menu', 'fechar', 'ampliar', 'anterior', 'proxima', 'aspas', 'mais', 'info', 'navegar', 'whatsapp', 'instagram',
  'lixo', 'editar', 'bloqueio', 'grafico', 'usuario', 'busca', 'baixar', 'alerta', 'ajustes', 'lista', 'refazer', 'copiar',
  // os dos pedidos online (o carrinho, a finalização e o painel)
  'carrinho', 'menos', 'recibo', 'cupom', 'dinheiro', 'pix']);
/** Ícones que a IA pode escolher para itens, benefícios e provas. */
const CONTEUDO = Object.keys(ICONES).filter(n => !INTERFACE.has(n));

module.exports = { icone, NOMES: Object.keys(ICONES), CONTEUDO };
