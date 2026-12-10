/**
 * Repertório de textos do site da odontologia que não vêm da IA (src/site/odontologia.js): a seção "Para cada momento"
 * (situações do paciente), o cartão de horários da abertura e os títulos de reserva. Várias versões por identidade,
 * escolhidas pela clínica (a mesma clínica vê sempre as mesmas; clínicas vizinhas, versões diferentes).
 *
 * São orientações, não afirmações sobre o consultório: nada de promessa, prazo, "sem dor", título ou especialidade,
 * e nenhuma frase atribuída ao dentista. Um teste passa cada frase pelas regras da odontologia (src/site/projeto.js).
 *
 * Aqui também fica o título da abertura do projeto padrão (sem a IA): um por clínica, com o bairro ou a cidade e,
 * quando o nome da empresa é o de um dentista, o nome dele.
 */
const { pontuacao } = require('./ilustrativas');

/** Uma das versões, pela clínica (determinística). */
function escolha(chave, papel, lista) {
  if (!lista.length) return null;
  let melhor = 0;
  for (let i = 1; i < lista.length; i++) if (pontuacao(chave, papel, String(i)) > pontuacao(chave, papel, String(melhor))) melhor = i;
  return lista[melhor];
}

// ─── "Para cada momento" ──────────────────────────────────────────────────────
const CABECAS = {
  geral: [
    { titulo: 'Cada pessoa chega por um motivo', texto: 'Dor, receio, dúvidas ou pouco tempo: veja como dar o primeiro passo, do seu jeito.' },
    { titulo: 'Você não precisa chegar sabendo tudo', texto: 'Conte o que está sentindo e tire suas dúvidas. O primeiro passo pode ser só uma conversa.' },
    { titulo: 'Do primeiro contato ao dia da consulta', texto: 'Algumas situações comuns e o jeito mais simples de começar em cada uma delas.' },
    { titulo: 'Um passo de cada vez', texto: 'Para quem sente receio, para quem tem pouco tempo e para quem só quer entender melhor.' }
  ],
  infantil: [
    { titulo: 'Para a primeira visita ser tranquila', texto: 'Ir ao dentista pode ser um passeio sem susto. Veja como preparar a visita das crianças.' },
    { titulo: 'Pensado para as crianças e para os pais', texto: 'Dúvidas, receio ou a primeira consulta: veja como começar com calma.' },
    { titulo: 'Cuidar dos dentes desde cedo', texto: 'Dúvidas dos pais, a primeira consulta ou um dente incomodando: veja por onde começar.' }
  ],
  refinada: [
    { titulo: 'Do seu jeito, no seu tempo', texto: 'Algumas situações comuns e como dar o primeiro passo em cada uma delas.' },
    { titulo: 'Cada pessoa chega por um motivo', texto: 'Dor, receio, dúvidas ou pouco tempo: o primeiro passo pode ser só uma conversa.' },
    { titulo: 'Antes de qualquer tratamento, uma conversa', texto: 'Para quem sente receio, tem dúvidas ou pouco tempo: veja como dar o primeiro passo.' }
  ]
};
function cabecaDaExperiencia(chave, idt) {
  const grupo = idt === 'infantil' ? 'infantil' : ['sofisticada', 'altopadrao'].includes(idt) ? 'refinada' : 'geral';
  return { rotulo: 'Para cada momento', ...escolha(chave, 'exp-cabeca', CABECAS[grupo]) };
}

/**
 * Situações (3 ou 4), pelo que o consultório oferece. alvo: o que o link abre ('urgencia', 'avaliacao', 'infantil':
 * o atendimento na agenda; 'catalogo': a vitrine; 'agenda': o agendamento).
 */
const SITUACOES = {
  dor: {
    icone: 'alerta', titulo: 'Está com dor ou incômodo?',
    texto: 'Conte o que está sentindo ao agendar. Se a dor for forte ou houver inchaço, fale com o consultório o quanto antes.'
  },
  receio: {
    icone: 'coracao', titulo: 'Sente receio de ir ao dentista?',
    texto: 'Muita gente sente o mesmo. Na primeira consulta, você conversa, tira dúvidas e entende cada etapa antes de qualquer procedimento.'
  },
  entender: {
    icone: 'info', titulo: 'Quer entender um tratamento?',
    texto: 'Veja o que é cada tratamento, quando procurar e como ele começa. Na avaliação, o dentista indica o que faz sentido para você.'
  },
  rotina: {
    icone: 'calendario', titulo: 'Rotina corrida?',
    texto: 'Escolha o atendimento, o dia e um horário livre aqui no site, na hora que for melhor para você. Depois, consulte o agendamento pelo código.'
  },
  crianca: {
    icone: 'crianca', titulo: 'Primeira consulta da criança?',
    texto: 'Uma consulta tranquila para a criança conhecer o consultório e o dentista, com os pais por perto.'
  }
};
/**
 * As situações da clínica, na ordem: { id, icone, titulo, texto }.
 * temVitrine: há tratamentos na página; agenda: agendamento online; criancas: atende crianças (identidade ou tratamento).
 */
function situacoes({ idt, temVitrine, agenda, criancas }) {
  const ids = ['dor', 'receio'];
  if (criancas) ids.splice(idt === 'infantil' ? 0 : 2, 0, 'crianca');
  if (temVitrine) ids.push('entender');
  if (agenda) ids.push('rotina');
  return ids.slice(0, 4).map(id => ({ id, ...SITUACOES[id] }));
}

// ─── Cartão de horários da abertura ───────────────────────────────────────────
const MINI = {
  titulo: 'Próximos horários',
  todos: 'Ver todos os horários',
  conviteTitulo: 'Agendamento online',
  conviteTexto: 'Escolha o atendimento, o dia e um horário livre.',
  conviteBotao: 'Ver horários livres'
};

// ─── Título da abertura sem a IA (projeto padrão) ─────────────────────────────
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// "na Vila Mariana", "no Jardim Europa", "nos Jardins": o artigo pela primeira palavra do bairro. Bairro de artigo
// desconhecido ("Funcionários" pede "no", "Moema" pede "em") dá lugar à cidade: "em", menos as que pedem artigo.
const BAIRRO_A = new Set(('vila praia barra ilha cidade lagoa serra chacara fazenda granja colonia estancia freguesia ponta varzea aldeia ' +
  'quinta asa mooca lapa penha liberdade aclimacao consolacao saude tijuca gavea urca gloria pampulha savassi').split(' '));
const BAIRRO_O = new Set(('jardim parque centro conjunto residencial recreio alto morro porto setor distrito condominio loteamento sitio ' +
  'campo bosque horto nucleo polo largo engenho bairro itaim brooklin ipiranga tatuape butanta cambuci belenzinho cambui leblon ' +
  'flamengo catete humaita meier batel bigorrilho cabral portao lago sudoeste noroeste guara cruzeiro plano grajau sumare ' +
  'pacaembu paraiso morumbi limao jabaquara tucuruvi mandaqui imirim').split(' '));
const CIDADE_O = /^(rio de janeiro|recife|crato)$/;
function noBairro(bairro) {
  const b = String(bairro || '').trim();
  const p = semAcento(b.split(/\s+/)[0]);
  const art = p === 'jardins' ? 'nos' : BAIRRO_A.has(p) ? 'na' : BAIRRO_O.has(p) ? 'no' : '';
  return b && art ? `${art} ${b}` : '';
}
/** Onde fica: "na Vila Mariana", "no Centro de Curitiba", "em Campinas" (vazio sem bairro nem cidade). */
function lugarDe(bairro, cidade) {
  const b = String(bairro || '').trim();
  const c = String(cidade || '').trim();
  if (/^centro$/i.test(b) && c) return `no Centro ${CIDADE_O.test(semAcento(c)) ? 'do' : 'de'} ${c}`;
  if (noBairro(b)) return noBairro(b);
  if (c) return `${CIDADE_O.test(semAcento(c)) ? 'no' : 'em'} ${c}`;
  return b ? `em ${b}` : '';
}
const TITULO_MAX = 50; // o mesmo teto da conferência do título (src/site/projeto.js)
/**
 * Os títulos possíveis da abertura para esta clínica, com os dados da ficha: nome do dentista (quando o nome da empresa
 * é o de um), bairro e cidade. Sem dado nenhum, dois convites gerais. Até 50 letras, com o destaque entre asteriscos.
 */
function titulosPadrao({ nome, bairro, cidade }) {
  const { pessoaDe } = require('./odontologia-tratamentos');
  const pessoa = pessoaDe(nome);
  const lugar = lugarDe(bairro, cidade);
  const lista = [];
  if (pessoa) {
    const art = pessoa.titulo === 'Dra.' ? 'a' : 'o';
    const curto = `${pessoa.titulo} ${pessoa.nome.split(' ')[0]}`;
    lista.push(`Sua avaliação com ${art} *${pessoa.completo}*`);
    if (lugar) lista.push(`Consulta com ${art} *${curto}*, ${lugar}`, `${pessoa.titulo === 'Dra.' ? 'Sua dentista' : 'Seu dentista'} *${lugar}*`);
  } else if (lugar) {
    lista.push(`Seu dentista *${lugar}*`, `Odontologia ${lugar}, *com hora marcada*`, `Saúde bucal *${lugar}*`);
  }
  const cabem = lista.filter(t => t.replace(/\*/g, '').length <= TITULO_MAX);
  return cabem.length >= 2 ? cabem : [...cabem, 'Tudo começa com *uma conversa*', 'Escolha o horário e *venha conversar*'];
}
/** O título da abertura do projeto padrão: um dos possíveis, pela clínica (chave: o id do lead). */
function tituloPadrao({ chave, nome, bairro, cidade }) {
  return escolha(String(chave || nome || ''), 'titulo-padrao', titulosPadrao({ nome, bairro, cidade }));
}

// ─── Faixa de agendamento (estrutura própria) ─────────────────────────────────
// A faixa estreita entre seções que leva ao agendamento online, quando os convites ficariam longe uns dos outros
const FAIXA = {
  rotulo: 'Agendamento online',
  titulos: ['Escolha um horário livre aqui no site', 'Veja os horários livres e agende online', 'Agende online, no horário que for melhor para você'],
  texto: 'Escolha o atendimento, o dia e um horário livre.'
};
/** O título da faixa de agendamento desta clínica (chave: o id do lead). */
const tituloDaFaixa = (chave) => escolha(String(chave || ''), 'faixa-agenda', FAIXA.titulos);

// ─── Peças 3: as frases fixas revistas pela avaliação de verdade ──────────────
/**
 * Nos sites com as peças 3 (src/site/criativo/tokens.js comPecas3), a página troca estas frases fixas pelas revistas
 * (src/site/criativo/comum.js revisarTextos). A avaliação de verdade apontou:
 * - o convite "Escolha o atendimento, o dia e um horário livre" em quatro lugares (a faixa, o agendamento, "Para cada
 *   momento" e o cartão da abertura): agora cada lugar diz uma coisa (os passos do agendamento já explicam a escolha);
 * - "são confirmados na hora; outros, depois que o consultório confirma" (confirmar repetido);
 * - "o dentista" como quem atende: numa clínica com uma dentista, o gênero trocava entre os blocos. As frases ficam sem
 *   gênero ("na avaliação", "quem vai atender"); "ir ao dentista", no geral, continua.
 * Os pares [de, para] vão na ordem: as frases longas antes das curtas que estão dentro delas. Os sites sem a marca
 * continuam com as frases de sempre.
 */
const REVISTAS = [
  // O agendamento (src/site/criativo/odontologia.js agende): os passos já dizem "Escolha o atendimento e o horário"
  ['Escolha o atendimento, o dia e um horário livre. Alguns atendimentos são confirmados na hora; outros, depois que o consultório confirma.',
    'Alguns horários ficam reservados na hora; outros aguardam o aceite do consultório.'],
  ['Escolha o atendimento, o dia e um horário livre. O consultório confirma o seu horário.', 'O consultório recebe o seu pedido e confirma o horário.'],
  ['Escolha o atendimento, o dia e um horário livre. A confirmação aparece na hora.', 'O horário fica reservado na hora, com um código para consultar depois.'],
  ['Na hora ou, em alguns atendimentos, depois que o consultório confirmar.', 'Na hora ou, em alguns atendimentos, depois do aceite do consultório.'],
  // "Para cada momento"
  ['Escolha o atendimento, o dia e um horário livre aqui no site, na hora que for melhor para você. Depois, consulte o agendamento pelo código.',
    'Marque pelo site, no horário que for melhor para você, e consulte o agendamento depois pelo código.'],
  ['Veja o que é cada tratamento, quando procurar e como ele começa. Na avaliação, o dentista indica o que faz sentido para você.',
    'Veja o que é cada tratamento, quando procurar e como ele começa. Na avaliação, você recebe a indicação do que faz sentido para o seu caso.'],
  ['Uma consulta tranquila para a criança conhecer o consultório e o dentista, com os pais por perto.',
    'Uma consulta tranquila para a criança conhecer o consultório e quem vai atendê-la, com os pais por perto.'],
  // Os tratamentos (src/site/odontologia-tratamentos.js: o destaque e a janela de cada um)
  ['Com uma consulta tranquila, para a criança conhecer o consultório e o dentista, com os pais por perto.',
    'Com uma consulta tranquila, para a criança conhecer o consultório e quem vai atendê-la, com os pais por perto.'],
  ['Com uma avaliação e, se o dentista pedir, exames de imagem para planejar cada etapa.', 'Com uma avaliação e, quando for preciso, exames de imagem para planejar cada etapa.'],
  ['Com uma avaliação e a documentação ortodôntica (fotos e exames) que o dentista pede para planejar o tratamento.',
    'Com uma avaliação e a documentação ortodôntica (fotos e exames), para planejar o tratamento.'],
  ['Quando você quer mudar a aparência do sorriso e o dentista avalia que as facetas são indicadas para o seu caso.',
    'Quando você quer mudar a aparência do sorriso e a avaliação mostra que as facetas são indicadas para o seu caso.'],
  ['Com uma avaliação e o planejamento do sorriso, em que o dentista mostra as possibilidades e os limites de cada opção.',
    'Com uma avaliação e o planejamento do sorriso, que mostra as possibilidades e os limites de cada opção.'],
  ['Procedimento estético para deixar os dentes mais claros, feito com produtos próprios e acompanhamento do dentista.',
    'Procedimento estético para deixar os dentes mais claros, feito com produtos próprios e acompanhamento profissional.'],
  ['Quando a cor dos dentes incomoda. Antes, o dentista confere se dentes e gengiva estão saudáveis para clarear.',
    'Quando a cor dos dentes incomoda. Antes, a avaliação confere se dentes e gengiva estão saudáveis para clarear.'],
  ['Com uma avaliação: o dentista indica se o clareamento é adequado para você e qual técnica faz sentido.',
    'Com uma avaliação, que mostra se o clareamento é adequado para você e qual técnica faz sentido.'],
  ['Procedimentos estéticos da face feitos pelo dentista habilitado, sempre com avaliação e planejamento individual.',
    'Procedimentos estéticos da face feitos por profissional habilitado, sempre com avaliação e planejamento individual.'],
  ['Com uma consulta de avaliação, em que o dentista explica o que é indicado, os cuidados e as contraindicações.',
    'Com uma consulta de avaliação, que explica o que é indicado, os cuidados e as contraindicações.'],
  ['Com uma avaliação e, se necessário, uma radiografia, para o dentista confirmar a indicação.', 'Com uma avaliação e, se necessário, uma radiografia, para confirmar a indicação.'],
  ['Com uma avaliação da gengiva, para o dentista indicar o cuidado e a frequência das consultas.', 'Com uma avaliação da gengiva, que indica o cuidado e a frequência das consultas.'],
  ['Quando o siso incomoda, nasce torto ou o dentista indica a remoção de um dente.', 'Quando o siso incomoda, nasce torto ou a avaliação indica a remoção de um dente.'],
  ['Com uma avaliação e, quando o dentista pedir, exames de imagem para planejar a cirurgia.', 'Com uma avaliação e, quando for preciso, exames de imagem para planejar a cirurgia.'],
  ['Recupera a forma e a função de um dente com cárie, fratura ou desgaste, com o material indicado pelo dentista.',
    'Recupera a forma e a função de um dente com cárie, fratura ou desgaste, com o material indicado para cada caso.'],
  ['Na rotina de prevenção, com a frequência que o dentista indicar, ou quando a gengiva sangra ao escovar.',
    'Na rotina de prevenção, com a frequência indicada na avaliação, ou quando a gengiva sangra ao escovar.'],
  ['Sempre: com consultas regulares, na frequência que o dentista indicar para você.', 'Sempre: com consultas regulares, na frequência indicada para você.'],
  ['Com uma avaliação, em que o dentista examina dentes e gengiva e explica o que encontrou.', 'Com uma avaliação dos dentes e da gengiva, com a explicação do que foi encontrado.'],
  ['Com uma avaliação, em que o dentista explica quais opções são indicadas para o seu caso e os limites de cada uma.',
    'Com uma avaliação, que mostra quais opções são indicadas para o seu caso e os limites de cada uma.'],
  ['A primeira conversa com o dentista: ele ouve o que você sente, examina dentes e gengiva e explica o que encontrou.',
    'A primeira consulta: uma conversa sobre o que você sente, o exame dos dentes e da gengiva e a explicação do que foi encontrado.'],
  ['Você escolhe o horário, conta o que está sentindo e o dentista explica as opções antes de qualquer procedimento.',
    'Você escolhe o horário, conta o que está sentindo e recebe a explicação das opções antes de qualquer procedimento.'],
  ['Com uma avaliação, em que o dentista explica as opções antes de qualquer procedimento.', 'Com uma avaliação, que explica as opções antes de qualquer procedimento.'],
  ['Informação geral, para você conhecer o tratamento. Só o dentista, na avaliação, indica o que é adequado para você.',
    'Informação geral, para você conhecer o tratamento. Só a avaliação profissional, no consultório, indica o que é adequado para você.'],
  // O texto do final quando o da IA falava em formulário ou WhatsApp (src/site/projeto.js finalTexto): começava como o
  // título do final que a IA costuma escrever ("Escolha o dia da sua avaliação")
  ['Escolha o dia e o horário que ficam melhor para você.', 'Os horários livres de cada dia ficam à vista, aqui no site.'],
  // A equipe de exemplo (src/agenda/exemplo.js): as duas descrições começavam com "Primeiras consultas"
  ['Primeiras consultas e acompanhamento dos tratamentos.', 'Acompanhamento dos tratamentos, do plano à revisão.'],
  // O cartão da abertura sem horários (curta: por último, depois das que a contêm)
  ['Escolha o atendimento, o dia e um horário livre.', 'Veja os horários livres e marque pelo site.']
];
/** A faixa de agendamento com as peças 3: outro rótulo e outra frase que os do agendamento (eram iguais). */
const FAIXA_REVISTA = {
  rotulo: 'Agenda aberta', texto: 'Marque a consulta pelo site, sem precisar ligar.',
  // Sem a lista de horários na faixa, o título não promete horários (a avaliação: "a faixa promete horários que não mostra")
  titulos: ['Sua consulta em poucos toques', 'O horário que for melhor para você', 'A agenda do consultório no site']
};
/** O título da faixa com as peças 3: o da IA, se ele não fala em horários; senão, um destes (chave: o id do lead). */
const tituloDaFaixaRevista = (chave, daIA) => (daIA && !/hor[aá]rio/i.test(daIA) ? daIA : escolha(String(chave || ''), 'faixa-agenda', FAIXA_REVISTA.titulos));

/** Todas as frases fixas deste repertório (para o teste passar cada uma pelas regras), com os títulos de exemplo. */
function todasAsFrases() {
  return [
    ...Object.values(CABECAS).flat().flatMap(c => [c.titulo, c.texto]), 'Para cada momento',
    ...Object.values(SITUACOES).flatMap(s => [s.titulo, s.texto]),
    ...Object.values(MINI),
    FAIXA.rotulo, ...FAIXA.titulos, FAIXA.texto,
    ...REVISTAS.map(([, para]) => para), FAIXA_REVISTA.rotulo, FAIXA_REVISTA.texto, ...FAIXA_REVISTA.titulos,
    ...[{ nome: 'Dra. Ana Lima', bairro: 'Vila Mariana', cidade: 'São Paulo' }, { nome: 'Dr. Paulo Reis', bairro: 'Centro', cidade: 'Curitiba' },
      { nome: 'Clínica Sorriso Leve', bairro: 'Jardim Europa', cidade: 'Campinas' }, { nome: 'Odonto Bem', bairro: '', cidade: '' }]
      .flatMap(titulosPadrao).map(t => t.replace(/\*/g, ''))
  ];
}

module.exports = { escolha, cabecaDaExperiencia, situacoes, SITUACOES, MINI, FAIXA, tituloDaFaixa, lugarDe, titulosPadrao, tituloPadrao, todasAsFrases, REVISTAS, FAIXA_REVISTA, tituloDaFaixaRevista };
