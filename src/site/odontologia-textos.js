/**
 * Repertório de textos do site da odontologia que não vêm da IA (src/site/odontologia.js): a seção "Para cada momento"
 * (situações do paciente), o cartão de horários da abertura e os títulos de reserva. Várias versões por identidade,
 * escolhidas pela clínica (a mesma clínica vê sempre as mesmas; clínicas vizinhas, versões diferentes).
 *
 * São orientações, não afirmações sobre o consultório: nada de promessa, prazo, "sem dor", título ou especialidade,
 * e nenhuma frase atribuída ao dentista. Um teste passa cada frase pelas regras da odontologia (src/site/projeto.js).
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
    { titulo: 'Pensado para as crianças e para os pais', texto: 'Dúvidas, receio ou a primeira consulta: veja como começar com calma.' }
  ],
  refinada: [
    { titulo: 'Do seu jeito, no seu tempo', texto: 'Algumas situações comuns e como dar o primeiro passo em cada uma delas.' },
    { titulo: 'Cada pessoa chega por um motivo', texto: 'Dor, receio, dúvidas ou pouco tempo: o primeiro passo pode ser só uma conversa.' }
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

/** Todas as frases fixas deste repertório (para o teste passar cada uma pelas regras). */
function todasAsFrases() {
  return [
    ...Object.values(CABECAS).flat().flatMap(c => [c.titulo, c.texto]), 'Para cada momento',
    ...Object.values(SITUACOES).flatMap(s => [s.titulo, s.texto]),
    ...Object.values(MINI)
  ];
}

module.exports = { escolha, cabecaDaExperiencia, situacoes, SITUACOES, MINI, todasAsFrases };
