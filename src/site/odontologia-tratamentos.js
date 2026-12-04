/**
 * Biblioteca de tratamentos da odontologia (só o site deste nicho, src/site/odontologia.js).
 *
 * A IA escreve só o nome e a descrição curta de cada tratamento. O texto educativo da janela "Saiba mais"
 * (o que é, quando procurar e como começa) vem daqui, escrito e revisado uma vez: informação geral, sem
 * promessa de resultado, sem prazo, sem preço e sem "sem dor". O tratamento é reconhecido pelo nome
 * (também nos projetos antigos); o que não for reconhecido recebe um texto geral, que manda para a avaliação.
 *
 * Também ficam aqui os ícones próprios da odontologia (traço de 1,8 px, 24x24, como os de src/site/icones.js),
 * para não mudar a lista de ícones que a IA recebe nos outros nichos.
 */
const { icone: iconeBase } = require('./icones');

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ─── Ícones próprios ──────────────────────────────────────────────────────────
const DENTE = 'M7.2 3.6c-2.3 0-3.9 1.9-3.9 4.4 0 2 .8 3.1 1.3 4.7.5 1.7.7 7.6 2.5 7.6 1.6 0 1.4-4.8 4.4-4.8s2.8 4.8 4.4 4.8c1.8 0 2-5.9 2.5-7.6.5-1.6 1.3-2.7 1.3-4.7 0-2.5-1.6-4.4-3.9-4.4-1.6 0-2.6.9-4.3.9S8.8 3.6 7.2 3.6z';
const ICONES_OD = {
  prancheta: '<rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5V3.2h6v1.3"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
  escova: '<g transform="rotate(-45 12 12)"><path d="M.8 14.2h9.6"/><rect x="10.4" y="11.4" width="11.6" height="5.6" rx="1.8"/><path d="M13 11.4V7.4M16.2 11.4V7.4M19.4 11.4V7.4"/></g>',
  // Aparelho: dois dentes com os bráquetes e o fio (o da biblioteca comum fica pequeno nos cartões)
  aparelho: '<rect x="3.2" y="4.5" width="8.2" height="15" rx="3.6"/><rect x="12.6" y="4.5" width="8.2" height="15" rx="3.6"/><path d="M1.5 12h21"/><rect x="5.6" y="10.1" width="3.4" height="3.8" rx=".7"/><rect x="15" y="10.1" width="3.4" height="3.8" rx=".7"/>',
  canal: `<path d="${DENTE}"/><path d="M10.2 8.2v3.6l-.7 3.4M13.8 8.2v3.6l.7 3.4"/>`,
  gengiva: `<path d="${DENTE}"/><path d="M3 12.6c1.5.9 3 .9 4.5 0s3-.9 4.5 0 3 .9 4.5 0 3-.9 4.5 0"/>`,
  placa: '<path d="M4.5 7.5c0 7 3.3 11 7.5 11s7.5-4 7.5-11"/><path d="M8 7.5c0 4.6 1.7 7.5 4 7.5s4-2.9 4-7.5"/><path d="M4.5 7.5H8M16 7.5h3.5"/>',
  protese: '<path d="M4.3 6.2c-1.4 0-2.3 1.1-2.3 2.6 0 1.2.5 1.8.8 2.8.3 1 .4 4.5 1.5 4.5 1 0 .8-2.9 2.6-2.9s1.7 2.9 2.6 2.9c1.1 0 1.2-3.5 1.5-4.5.3-1 .8-1.6.8-2.8 0-1.5-1-2.6-2.3-2.6-1 0-1.6.5-2.6.5s-1.6-.5-2.6-.5z"/><path d="M14.7 6.2c-1.4 0-2.3 1.1-2.3 2.6 0 1.2.5 1.8.8 2.8.3 1 .4 4.5 1.5 4.5 1 0 .8-2.9 2.6-2.9s1.7 2.9 2.6 2.9c1.1 0 1.2-3.5 1.5-4.5.3-1 .8-1.6.8-2.8 0-1.5-1-2.6-2.3-2.6-1 0-1.6.5-2.6.5s-1.6-.5-2.6-.5z"/><path d="M4 19.5h16"/>',
  siso: `<path d="${DENTE}" transform="rotate(18 12 12)"/>`,
  faceta: `<path d="${DENTE}"/><path d="M7.5 6.6c2.9 1.3 6.1 1.3 9 0"/>`,
  harmonia: '<path d="M12 3.5c4.4 0 7 3.4 7 7.6 0 5-3.4 9.4-7 9.4s-7-4.4-7-9.4c0-4.2 2.6-7.6 7-7.6z"/><path d="M9.2 14.6c.8.9 1.7 1.3 2.8 1.3s2-.4 2.8-1.3"/><path d="M9.5 10.2h.01M14.5 10.2h.01"/>'
};
/** <svg> de um ícone: os próprios da odontologia ou os comuns (src/site/icones.js). */
function icone(nome, cls = 'ico') {
  if (!ICONES_OD[nome]) return iconeBase(nome, cls);
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES_OD[nome]}</svg>`;
}

// ─── Tratamentos ──────────────────────────────────────────────────────────────
// re: reconhece pelo nome (sem acento, minúsculo); a ordem importa (o mais específico primeiro).
// confirmacao: como o agendamento da demonstração trata a avaliação deste tratamento ('automatica' ou 'consultorio').
// foto: tema da foto ilustrativa (banco src/site/ilustrativas/odontologia; estética só com a escala de cor, nunca
// com pessoas, para a foto não parecer resultado). grupo: a categoria clicável da vitrine (GRUPOS).
const GRUPOS = {
  prevencao: 'Prevenção e rotina', estetica: 'Estética', restauracao: 'Restauração e canal', reabilitacao: 'Reabilitação',
  ortodontia: 'Ortodontia', criancas: 'Crianças', gengiva: 'Gengiva e cirurgia', urgencia: 'Urgência', outros: 'Outros cuidados'
};
const TRATAMENTOS = [
  {
    id: 'urgencia', re: /urgenc|emergenc|pronto[- ]atend|plantao/, icone: 'alerta', foto: 'sala', grupo: 'urgencia', confirmacao: 'consultorio',
    oQueE: 'Atendimento para situações que não podem esperar, como dor de dente forte, inchaço ou um dente quebrado.',
    quando: 'Quando a dor é forte, há inchaço no rosto ou na gengiva, sangramento que não para ou um dente quebrou.',
    comeca: 'Entre em contato com o consultório: ele confere a disponibilidade de horário e orienta o que fazer até a consulta.'
  },
  {
    id: 'infantil', re: /infantil|crianc|kids|odontopediat|bebe|pediatr|odontobebe/, icone: 'crianca', foto: 'escova', grupo: 'criancas', confirmacao: 'automatica',
    oQueE: 'Atendimento para bebês, crianças e adolescentes: prevenção, orientação aos pais e tratamento quando for preciso.',
    quando: 'Desde os primeiros dentes, para acompanhar o crescimento e criar na criança o hábito de ir ao dentista.',
    comeca: 'Com uma consulta tranquila, para a criança conhecer o consultório e o dentista, com os pais por perto.'
  },
  {
    id: 'implantes', re: /implant|protocolo|carga imediata/, icone: 'implante', foto: 'modelo', grupo: 'reabilitacao', confirmacao: 'automatica',
    oQueE: 'Reposição de um dente perdido com um pino fixado no osso, que depois recebe uma coroa no lugar do dente.',
    quando: 'Quando falta um ou mais dentes e você quer conversar sobre as formas de repor.',
    comeca: 'Com uma avaliação e, se o dentista pedir, exames de imagem para planejar cada etapa.'
  },
  {
    id: 'ortodontia', re: /ortodon|aparelho|alinhador|invisalign|ortopedia funcional|mordida/, icone: 'aparelho', foto: 'alinhador', grupo: 'ortodontia', confirmacao: 'automatica',
    oQueE: 'Tratamento para alinhar os dentes e ajustar a mordida, com aparelho fixo ou alinhadores, conforme a indicação.',
    quando: 'Quando os dentes estão tortos, apinhados ou separados, ou quando a mordida não encaixa bem.',
    comeca: 'Com uma avaliação e a documentação ortodôntica (fotos e exames) que o dentista pede para planejar o tratamento.'
  },
  {
    id: 'facetas', re: /lente|faceta|laminad/, icone: 'faceta', foto: 'escala', grupo: 'estetica', confirmacao: 'automatica',
    oQueE: 'Lâminas finas, de porcelana ou de resina, coladas na frente dos dentes para mudar a forma, a cor ou o tamanho.',
    quando: 'Quando você quer mudar a aparência do sorriso e o dentista avalia que as facetas são indicadas para o seu caso.',
    comeca: 'Com uma avaliação e o planejamento do sorriso, em que o dentista mostra as possibilidades e os limites de cada opção.'
  },
  {
    id: 'clareamento', re: /clarea|branqueam/, icone: 'brilho', foto: 'escala', grupo: 'estetica', confirmacao: 'automatica',
    oQueE: 'Procedimento estético para deixar os dentes mais claros, feito com produtos próprios e acompanhamento do dentista.',
    quando: 'Quando a cor dos dentes incomoda. Antes, o dentista confere se dentes e gengiva estão saudáveis para clarear.',
    comeca: 'Com uma avaliação: o dentista indica se o clareamento é adequado para você e qual técnica faz sentido.'
  },
  {
    id: 'harmonizacao', re: /harmoniz|botox|toxina|preenchim|bichectom/, icone: 'harmonia', foto: 'sala', grupo: 'estetica', confirmacao: 'consultorio',
    oQueE: 'Procedimentos estéticos da face feitos pelo dentista habilitado, sempre com avaliação e planejamento individual.',
    quando: 'Quando você quer conversar sobre a estética do rosto e do sorriso com um profissional.',
    comeca: 'Com uma consulta de avaliação, em que o dentista explica o que é indicado, os cuidados e as contraindicações.'
  },
  {
    id: 'canal', re: /canal|endodon|pulp/, icone: 'canal', foto: 'instrumentos', grupo: 'restauracao', confirmacao: 'consultorio',
    oQueE: 'Tratamento da parte interna do dente quando o nervo está inflamado ou infeccionado, para tentar preservar o dente.',
    quando: 'Quando há dor forte, sensibilidade ao frio ou ao calor que demora a passar, ou inchaço perto de um dente.',
    comeca: 'Com uma avaliação e, se necessário, uma radiografia, para o dentista confirmar a indicação.'
  },
  {
    id: 'gengiva', re: /gengiv|periodon|raspagem/, icone: 'gengiva', foto: 'instrumentos', grupo: 'gengiva', confirmacao: 'automatica',
    oQueE: 'Cuidado da gengiva e das estruturas que sustentam os dentes, da limpeza mais profunda ao acompanhamento.',
    quando: 'Quando a gengiva sangra ao escovar, fica inchada ou retraída, ou há mau hálito frequente.',
    comeca: 'Com uma avaliação da gengiva, para o dentista indicar o cuidado e a frequência das consultas.'
  },
  {
    id: 'cirurgia', re: /siso|extra[cç]|cirurg|exodont/, icone: 'siso', foto: 'instrumentos', grupo: 'gengiva', confirmacao: 'consultorio',
    oQueE: 'Remoção de dentes que não podem ser mantidos ou que estão mal posicionados, como os do siso, com planejamento.',
    quando: 'Quando o siso incomoda, nasce torto ou o dentista indica a remoção de um dente.',
    comeca: 'Com uma avaliação e, quando o dentista pedir, exames de imagem para planejar a cirurgia.'
  },
  {
    id: 'protese', re: /protese|dentadura|coroa|ponte fixa|\bponte\b|onlay|inlay/, icone: 'protese', foto: 'modelo', grupo: 'reabilitacao', confirmacao: 'automatica',
    oQueE: 'Substituição de dentes perdidos ou muito danificados por peças fixas ou removíveis, feitas sob medida.',
    quando: 'Quando faltam dentes, um dente está muito desgastado ou uma prótese antiga não está mais adaptada.',
    comeca: 'Com uma avaliação para indicar o tipo de prótese e explicar as etapas.'
  },
  {
    id: 'restauracao', re: /restaura|obtura|carie|resina/, icone: 'dente', foto: 'instrumentos', grupo: 'restauracao', confirmacao: 'automatica',
    oQueE: 'Recupera a forma e a função de um dente com cárie, fratura ou desgaste, com o material indicado pelo dentista.',
    quando: 'Quando um dente tem cárie, lascou, ficou sensível ou uma restauração antiga quebrou.',
    comeca: 'Com uma avaliação para ver o tamanho do problema e o material mais adequado.'
  },
  {
    id: 'bruxismo', re: /bruxism|\bplaca\b|\batm\b|\bdtm\b|mandibul|apertamento|ranger/, icone: 'placa', foto: 'modelo', grupo: 'outros', confirmacao: 'automatica',
    oQueE: 'Acompanhamento de quem range ou aperta os dentes, com orientação e, quando indicado, uma placa para usar ao dormir.',
    quando: 'Quando você acorda com dor na mandíbula ou de cabeça, ou percebe desgaste nos dentes.',
    comeca: 'Com uma avaliação para entender os sinais e indicar o cuidado.'
  },
  {
    id: 'limpeza', re: /limpeza|profilax|tartaro/, icone: 'escova', foto: 'escova', grupo: 'prevencao', confirmacao: 'automatica',
    oQueE: 'Remoção da placa bacteriana e do tártaro que a escovação do dia a dia não alcança, com orientação para o cuidado em casa.',
    quando: 'Na rotina de prevenção, com a frequência que o dentista indicar, ou quando a gengiva sangra ao escovar.',
    comeca: 'Com uma avaliação, que mostra o que precisa ser feito e com que frequência voltar.'
  },
  {
    id: 'prevencao', re: /preven|fluor|selante/, icone: 'escudo', foto: 'escova', grupo: 'prevencao', confirmacao: 'automatica',
    oQueE: 'Cuidados para evitar cáries e problemas na gengiva: consultas de rotina, limpeza, flúor e orientação de higiene.',
    quando: 'Sempre: com consultas regulares, na frequência que o dentista indicar para você.',
    comeca: 'Com uma avaliação, que mostra o que está bem e o que precisa de atenção.'
  },
  {
    id: 'clinica', re: /clinic[oa] geral|odontologia geral|dentista geral|dentistica/, icone: 'dente', foto: 'sala', grupo: 'prevencao', confirmacao: 'automatica',
    oQueE: 'Os cuidados do dia a dia com os dentes: consultas, limpeza, restaurações, prevenção e orientação.',
    quando: 'Para manter a saúde da boca em dia ou quando algo incomoda.',
    comeca: 'Com uma avaliação, em que o dentista examina dentes e gengiva e explica o que encontrou.'
  },
  {
    id: 'estetica', re: /estetic|sorriso/, icone: 'sorriso', foto: 'escala', grupo: 'estetica', confirmacao: 'automatica',
    oQueE: 'Tratamentos para melhorar a aparência do sorriso, como clareamento, facetas e restaurações estéticas.',
    quando: 'Quando algo na aparência do sorriso incomoda você.',
    comeca: 'Com uma avaliação, em que o dentista explica quais opções são indicadas para o seu caso e os limites de cada uma.'
  },
  {
    id: 'avaliacao', re: /avalia|consulta|primeira|check[- ]?up|revisao|diagnost|exame/, icone: 'prancheta', foto: 'sala', grupo: 'prevencao', confirmacao: 'automatica',
    oQueE: 'A primeira conversa com o dentista: ele ouve o que você sente, examina dentes e gengiva e explica o que encontrou.',
    quando: 'Quando faz tempo desde a última consulta, quando algo incomoda ou antes de começar qualquer tratamento.',
    comeca: 'Você escolhe o horário, conta o que está sentindo e o dentista explica as opções antes de qualquer procedimento.'
  }
];
const PADRAO = {
  id: 'geral', icone: 'dente', foto: 'sala', grupo: 'outros', confirmacao: 'automatica',
  oQueE: '',
  quando: 'Converse com o consultório para saber se este tratamento é indicado para você.',
  comeca: 'Com uma avaliação, em que o dentista explica as opções antes de qualquer procedimento.'
};
// Aviso que acompanha todo texto educativo
const AVISO = 'Informação geral, para você conhecer o tratamento. Só o dentista, na avaliação, indica o que é adequado para você.';

/** O tratamento da biblioteca que corresponde ao nome (ou null). */
function tratamentoDe(nome) {
  const s = semAcento(nome);
  return TRATAMENTOS.find(t => t.re.test(s)) || null;
}

/** Informações do "Saiba mais" de um item do catálogo: as da biblioteca ou as gerais (com a descrição da IA). */
function informacoesDe(item) {
  const t = tratamentoDe(item && item.nome);
  if (t) return { ...t, reconhecido: true };
  return { ...PADRAO, oQueE: String((item && item.descricao) || '').trim(), reconhecido: false };
}

// ─── O profissional pelo nome da empresa ─────────────────────────────────────
// Palavras que encerram o nome da pessoa ("Dra. Ana Lima Odontologia" → "Ana Lima")
const FIM_DO_NOME = new Set(('odontologia odontologica odontologico odonto clinica clinicas consultorio dentista dentistas cirurgia cirurgiao ' +
  'dental dente dentes estetica implantes implante ortodontia sorriso sorrisos saude bucal oral harmonizacao especializada integrada ' +
  'odontopediatria kids centro instituto espaco studio estudio ltda me eireli e & and').split(' '));
const TITULOS = { dra: 'Dra.', dr: 'Dr.', doutora: 'Dra.', doutor: 'Dr.' };
const tituloDe = (p) => TITULOS[semAcento(p).replace(/\.$/, '')];
const LIGACAO = /^(d[aeo]s?|di|van|von|de la)$/;
/** "SIQUEIRA" → "Siqueira" (nomes todos em maiúsculas no Google). */
const capitular = (p) => (/^[\p{Lu}]{3,}$/u.test(p) ? p.charAt(0) + p.slice(1).toLowerCase() : p);

/**
 * A empresa tem o nome de um dentista? "Dra. Tatiani Siqueira" → { titulo: 'Dra.', nome: 'Tatiani Siqueira', completo, iniciais: 'TS' }.
 * Só com Dr./Dra. (ou Doutor/Doutora) seguido de um nome próprio; com dois títulos (dois profissionais) ou sem nome, null.
 */
function pessoaDe(nomeEmpresa) {
  const partes = String(nomeEmpresa || '').split(/\s+/).filter(Boolean);
  const comTitulo = partes.map((p, i) => (tituloDe(p.replace(/[,;:]$/, '')) ? i : -1)).filter(i => i >= 0);
  if (comTitulo.length !== 1) return null;
  const i = comTitulo[0];
  const nomes = [];
  for (const bruto of partes.slice(i + 1)) {
    const fim = /[,;:)|]$/.test(bruto);
    const p = bruto.replace(/[,;:()|]/g, '');
    const s = semAcento(p).replace(/\./g, '');
    if (!p || FIM_DO_NOME.has(s)) break;
    if (LIGACAO.test(s) && nomes.length) nomes.push(s);
    else if (/^\p{Lu}[\p{L}'’-]*$/u.test(p)) nomes.push(capitular(p));
    else break;
    if (fim || nomes.length >= 4) break;
  }
  while (nomes.length && LIGACAO.test(nomes[nomes.length - 1])) nomes.pop();
  if (!nomes.length) return null;
  const titulo = tituloDe(partes[i].replace(/[,;:]$/, ''));
  const proprios = nomes.filter(n => !LIGACAO.test(n));
  const iniciais = (proprios.length > 1 ? proprios[0].charAt(0) + proprios[proprios.length - 1].charAt(0) : proprios[0].charAt(0)).toUpperCase();
  return { titulo, nome: nomes.join(' '), completo: `${titulo} ${nomes.join(' ')}`, iniciais };
}

module.exports = { TRATAMENTOS, GRUPOS, PADRAO, AVISO, ICONES_OD, icone, tratamentoDe, informacoesDe, pessoaDe };
