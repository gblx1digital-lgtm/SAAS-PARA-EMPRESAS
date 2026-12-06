/**
 * Estrutura própria de cada site da odontologia (projeto.arte): a composição da abertura, o desenho (módulo) de cada
 * seção e a ordem delas. Quem escolhe é a IA (campo secoes do projeto, com os nomes do CATALOGO abaixo); aqui o
 * sistema confere e completa, nesta ordem:
 * 1. nomes válidos e as seções obrigatórias (tratamentos, clínica, agende, localização e final): final por último,
 *    localização perto do fim, dúvidas depois dos tratamentos e a clínica abrindo a página só com foto real;
 * 2. o conteúdo comporta cada módulo (abas: 5 tratamentos em 2 áreas; faixa: uma foto deitada...); se não comporta,
 *    entra o mais próximo da identidade;
 * 3. o padrão mínimo: nenhum trecho longo sem foto, nunca duas seções de cartões seguidas e a faixa de agendamento
 *    onde os convites para agendar ficariam longe (os fundos se alternam na página: src/site/odontologia.js);
 * 4. sem repetir a estrutura dos últimos sites de odontologia (iguais em 4 pontos ou mais: troca o que a análise
 *    menos justifica; sem troca possível, fica a mais diferente);
 * 5. sem pedido da IA (projeto padrão, ou uma seção que ela não citou), escolhe pelos dados da clínica.
 * Tudo determinístico: a mesma clínica com o mesmo projeto dá sempre a mesma estrutura. Os fatos da clínica (fotos,
 * tratamentos, identidade) vêm de src/site/odontologia.js (fatosDaClinica). Sem projeto.arte (prévias feitas antes
 * desta estrutura), a página continua a de sempre.
 */
const il = require('./ilustrativas');

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ─── Catálogo ─────────────────────────────────────────────────────────────────
// Seção → os desenhos possíveis. topo: a composição da abertura. faixa_agenda: a faixa de agendamento (no máximo uma).
const CATALOGO = {
  topo: ['dividida', 'arco', 'organica', 'editorial', 'mosaico', 'imersiva'],
  tratamentos: ['cartoes', 'lista', 'destaque', 'abas', 'carrossel'],
  clinica: ['lado', 'faixa', 'manifesto'],
  momentos: ['cartoes', 'lista'],
  equipe: ['placas'],
  estrutura: ['galeria'],
  agende: ['destaque'],
  faixa_agenda: ['faixa'],
  duvidas: ['acordeao'],
  localizacao: ['mapa'],
  final: ['foto', 'dividido', 'cartao']
};
// Seções da página (depois da abertura), na ordem de sempre
const CANONICA = ['tratamentos', 'clinica', 'momentos', 'equipe', 'estrutura', 'agende', 'faixa_agenda', 'duvidas', 'localizacao', 'final'];
const OBRIGATORIAS = ['tratamentos', 'clinica', 'agende', 'localizacao', 'final'];
// Nomes gerais do texto comum do projeto (e variações) → os da odontologia
const APELIDOS = {
  abertura: 'topo', hero: 'topo', catalogo: 'tratamentos', servicos: 'tratamentos', sobre: 'clinica', consultorio: 'clinica',
  experiencia: 'momentos', para_cada_momento: 'momentos', situacoes: 'momentos', profissionais: 'equipe', galeria: 'estrutura',
  fotos: 'estrutura', formulario: 'agende', agendamento: 'agende', primeira_consulta: 'agende', faixa: 'faixa_agenda',
  faixa_de_agendamento: 'faixa_agenda', faixa_agendamento: 'faixa_agenda', perguntas: 'duvidas', faq: 'duvidas',
  contato: 'localizacao', mapa: 'localizacao', chamada_final: 'final'
};
const APELIDOS_MODULO = {
  topo: { tela_cheia: 'imersiva', telacheia: 'imersiva', organico: 'organica', recorte_arco: 'arco', colagem: 'mosaico' },
  tratamentos: { grade: 'cartoes', cardapio: 'lista', editorial: 'lista', cartao: 'cartoes', aba: 'abas' },
  clinica: { citacao: 'manifesto', foto: 'faixa' },
  momentos: { cartao: 'cartoes' },
  final: { cor: 'foto', card: 'cartao' }
};
// O que a identidade prefere em cada seção (em ordem): o desenho de reserva quando o pedido não cabe, e a escolha
// sem pedido da IA
const PREFERENCIAS = {
  sofisticada: { topo: ['arco', 'editorial', 'imersiva', 'organica', 'dividida', 'mosaico'], tratamentos: ['lista', 'carrossel', 'destaque', 'abas', 'cartoes'], clinica: ['manifesto', 'lado', 'faixa'], momentos: ['lista', 'cartoes'], final: ['dividido', 'cartao', 'foto'] },
  moderna: { topo: ['dividida', 'imersiva', 'editorial', 'mosaico', 'arco', 'organica'], tratamentos: ['cartoes', 'carrossel', 'abas', 'destaque', 'lista'], clinica: ['faixa', 'lado', 'manifesto'], momentos: ['cartoes', 'lista'], final: ['foto', 'cartao', 'dividido'] },
  familiar: { topo: ['organica', 'dividida', 'arco', 'mosaico', 'editorial', 'imersiva'], tratamentos: ['cartoes', 'carrossel', 'abas', 'lista', 'destaque'], clinica: ['lado', 'faixa', 'manifesto'], momentos: ['cartoes', 'lista'], final: ['cartao', 'foto', 'dividido'] },
  especializada: { topo: ['editorial', 'dividida', 'imersiva', 'arco', 'mosaico', 'organica'], tratamentos: ['destaque', 'abas', 'lista', 'cartoes', 'carrossel'], clinica: ['lado', 'manifesto', 'faixa'], momentos: ['lista', 'cartoes'], final: ['dividido', 'foto', 'cartao'] },
  multidisciplinar: { topo: ['mosaico', 'editorial', 'dividida', 'imersiva', 'arco', 'organica'], tratamentos: ['abas', 'cartoes', 'carrossel', 'destaque', 'lista'], clinica: ['faixa', 'lado', 'manifesto'], momentos: ['cartoes', 'lista'], final: ['foto', 'cartao', 'dividido'] },
  altopadrao: { topo: ['imersiva', 'arco', 'editorial', 'dividida', 'mosaico', 'organica'], tratamentos: ['lista', 'destaque', 'carrossel', 'abas', 'cartoes'], clinica: ['manifesto', 'faixa', 'lado'], momentos: ['lista', 'cartoes'], final: ['cartao', 'foto', 'dividido'] },
  infantil: { topo: ['organica', 'dividida', 'mosaico', 'arco', 'editorial', 'imersiva'], tratamentos: ['carrossel', 'cartoes', 'abas', 'lista', 'destaque'], clinica: ['lado', 'faixa', 'manifesto'], momentos: ['cartoes', 'lista'], final: ['cartao', 'foto', 'dividido'] }
};
// Ordens de partida sem pedido da IA (a escolha da clínica é pelos dados e pela variação)
const ORDENS = {
  classica: ['tratamentos', 'clinica', 'momentos', 'equipe', 'estrutura', 'agende', 'duvidas', 'localizacao', 'final'],
  agendeCedo: ['tratamentos', 'clinica', 'agende', 'momentos', 'equipe', 'estrutura', 'duvidas', 'localizacao', 'final'],
  clinicaAbre: ['clinica', 'tratamentos', 'momentos', 'agende', 'equipe', 'estrutura', 'duvidas', 'localizacao', 'final'],
  momentosCedo: ['tratamentos', 'momentos', 'clinica', 'equipe', 'agende', 'estrutura', 'duvidas', 'localizacao', 'final'],
  criancas: ['momentos', 'tratamentos', 'clinica', 'agende', 'equipe', 'estrutura', 'duvidas', 'localizacao', 'final']
};
const NOMES = {
  topo: 'abertura', tratamentos: 'tratamentos', clinica: 'clínica', momentos: '"Para cada momento"', equipe: 'equipe', estrutura: 'estrutura',
  agende: 'agende', faixa_agenda: 'faixa de agendamento', duvidas: 'dúvidas', localizacao: 'localização', final: 'final'
};
const NOMES_MODULO = {
  dividida: 'dividida', arco: 'arco', organica: 'orgânica', editorial: 'editorial', mosaico: 'mosaico', imersiva: 'tela cheia', painel: 'painel',
  cartoes: 'cartões', lista: 'lista', destaque: 'destaque', abas: 'abas', carrossel: 'carrossel', lado: 'foto ao lado', faixa: 'faixa',
  manifesto: 'manifesto', placas: 'placas', galeria: 'galeria', acordeao: 'acordeão', mapa: 'mapa', foto: 'foto', dividido: 'dividido',
  cartao: 'cartão', cor: 'cor'
};
const nomeModulo = (m) => NOMES_MODULO[m] || m;
// Os pontos comparados entre sites (iguais em LIMITE_IGUAIS ou mais: parecidos demais)
const PONTOS = ['topo', 'tratamentos', 'clinica', 'momentos', 'final', 'ordem'];
const LIMITE_IGUAIS = 4;
const RECENTES = 8;

// ─── Medidas estimadas (computador, 1440 × 900) ───────────────────────────────
// Altura aproximada de cada módulo, para o padrão mínimo (trecho sem foto e distância entre convites para agendar).
// A conferência no navegador mede de verdade (src/site/qa-odontologia.js) e a montagem corrige o que passar.
const TELA = 900;
const SEM_FOTO_MAX = 1.65 * TELA; // trecho seguido de seções sem foto
const SEM_CONVITE_MAX = 1.8 * TELA; // trecho seguido de seções sem botão de agendar
const APERTO = 0.7; // a correção automática: o trecho que a conferência mediu longo pede um limite menor na estimativa
// O motor de direção criativa: o custo de cada posição que uma seção anda em relação ao plano (a ordem de hoje: 3)
const PESO_ORDEM_LIVRE = 25;
function alturaDe(s, f) {
  const n = f.nTrat || 0;
  switch (s.tipo) {
    case 'tratamentos':
      return { cartoes: 520 + Math.ceil(n / 3) * 540, lista: 520 + Math.ceil(n / 2) * 250, destaque: 520 + Math.max(760, (n - 1) * 240), abas: 1220, carrossel: 1180 }[s.modulo] || 1400;
    case 'clinica': return { lado: 1500, faixa: 1350, manifesto: 1350 }[s.modulo] || 1400;
    case 'momentos': return s.modulo === 'lista' ? 1050 : 1150;
    case 'equipe': return 850;
    case 'estrutura': return 950;
    case 'agende': return 900;
    case 'faixa_agenda': return 260;
    case 'duvidas': return 950;
    case 'localizacao': return 950;
    case 'final': return { foto: 700, cartao: 760, dividido: 820, cor: 560 }[s.modulo] || 700;
    default: return 900;
  }
}
/** A seção mostra foto (ou o mapa ilustrado, na localização)? O que a conferência mediu sem foto conta sem foto. */
function temFoto(s, f) {
  if (f.medidoSemFoto && f.medidoSemFoto.has(`${s.tipo}:${s.modulo}`)) return false;
  switch (s.tipo) {
    // A lista mostra miniaturas: no celular, pequenas demais para quebrar um trecho sem foto
    case 'tratamentos': return f.banco.tratamentos > 0 && s.modulo !== 'lista';
    case 'clinica':
      if (s.modulo === 'faixa') return true;
      return Boolean(f.google.sobre) || (!f.pessoa && f.banco.sobre);
    case 'momentos': return s.modulo === 'cartoes' && f.banco.experiencia;
    case 'estrutura': return true;
    case 'localizacao': return true; // o mapa ilustrado
    case 'final': return s.modulo !== 'cor';
    default: return false;
  }
}
/** A seção tem um convite para agendar (botão ou link do agendamento)? */
function temConvite(s, f) {
  if (!f.agenda) return ['tratamentos', 'agende', 'final'].includes(s.tipo);
  switch (s.tipo) {
    case 'clinica': return s.modulo !== 'lado' || f.pessoa;
    case 'estrutura': case 'duvidas': return false;
    default: return true;
  }
}
/** Seção de cartões (para não ficarem duas seguidas). */
const ehCartoes = (s) => (s.tipo === 'tratamentos' && ['cartoes', 'carrossel'].includes(s.modulo)) || (s.tipo === 'momentos' && s.modulo === 'cartoes') || s.tipo === 'equipe';

// ─── O conteúdo comporta? ─────────────────────────────────────────────────────
/** O módulo cabe nesta clínica? Devolve '' (cabe) ou o motivo. */
function motivoNaoCabe(tipo, modulo, f) {
  const n = f.nTrat || 0;
  if (tipo === 'topo') {
    if (f.google.capa) {
      // Com a foto do Google na abertura, a IA escolheu a abertura pela foto: muda só o recorte da dividida
      const fam = f.google.comp;
      if (fam === 'dividida') return ['dividida', 'arco', 'organica'].includes(modulo) ? '' : 'a foto do consultório pede a abertura dividida';
      return modulo === fam ? '' : `a foto do consultório pede a abertura ${nomeModulo(fam)}`;
    }
    return f.banco.topo[modulo] ? '' : 'sem imagem para essa composição';
  }
  if (tipo === 'tratamentos') {
    if (modulo === 'abas') return n >= 5 && f.grupos >= 2 && f.grupos <= 6 ? '' : 'pede 5 tratamentos em 2 áreas ou mais';
    if (modulo === 'carrossel') return n >= 4 ? '' : 'pede 4 tratamentos ou mais';
    if (modulo === 'destaque') return n >= 3 ? '' : 'pede 3 tratamentos ou mais';
    if (modulo === 'lista') return n >= 2 ? '' : 'pede 2 tratamentos ou mais';
    return '';
  }
  if (tipo === 'clinica' && modulo === 'faixa') {
    if (f.google.sobre) return f.google.sobre.deitada ? '' : 'a foto real do consultório é em pé';
    return !f.pessoa && f.banco.sobreDeitada ? '' : 'sem foto real do consultório';
  }
  if (tipo === 'final') {
    // A foto do Google da chamada final serve em qualquer desenho (a página a usa como vier)
    if (f.google.final) return '';
    if (modulo === 'dividido') return f.banco.finalQualquer ? '' : 'sem foto livre';
    return f.banco.final ? '' : 'sem foto livre deitada';
  }
  return '';
}
const cabe = (tipo, modulo, f, evitar) => !motivoNaoCabe(tipo, modulo, f) && !(evitar && evitar.has(`${tipo}:${modulo}`));

// ─── Escolha dos módulos ──────────────────────────────────────────────────────
// Pontos pelos dados da clínica (somados à preferência da identidade e a uma variação por clínica)
function pontosDosDados(tipo, modulo, f) {
  if (tipo === 'tratamentos') {
    // As abas organizam muita coisa: a escolha forte com 8 tratamentos ou mais em 3 áreas; com menos, uma opção entre
    // as outras (com 1 ou 2 tratamentos por área, as abas ficam vazias e com cara de sistema)
    if (modulo === 'abas') return f.grupos >= 3 && f.nTrat >= 8 ? 70 : f.grupos >= 3 && f.nTrat >= 6 ? 25 : f.grupos >= 2 && f.nTrat >= 5 ? 10 : 0;
    if (modulo === 'destaque') return f.destaque ? 60 : 0;
    if (modulo === 'carrossel') return f.criancas ? 25 : 0;
    if (modulo === 'cartoes') return f.nTrat <= 4 ? 20 : 0;
    return 0;
  }
  if (tipo === 'clinica') {
    if (modulo === 'faixa') return f.google.sobre && f.google.sobre.deitada ? 60 : 0;
    if (modulo === 'manifesto') return f.pessoa ? 55 : 0;
    if (modulo === 'lado') return f.google.sobre ? 20 : 0;
    return 0;
  }
  if (tipo === 'momentos') return modulo === 'cartoes' && f.criancas ? 45 : 0;
  if (tipo === 'final') return modulo === 'dividido' && f.agenda ? 15 : modulo === 'foto' && f.google.final ? 20 : 0;
  return 0;
}
const PESO_PREF = [100, 80, 60, 40, 20, 10];
/** O módulo da seção sem pedido (ou como reserva): preferência da identidade + dados + variação da clínica. */
function melhorModulo(tipo, f, { evitar, excluir = [] } = {}) {
  // O motor de direção criativa: os módulos mais próximos do desenho que o plano pediu, em ordem (o primeiro que cabe)
  const perto = f.preferencias && f.preferencias[tipo];
  if (perto) return perto.find(m => !excluir.includes(m) && cabe(tipo, m, f, evitar)) || null;
  const pref = (PREFERENCIAS[f.id] || PREFERENCIAS.moderna)[tipo] || CATALOGO[tipo];
  let melhor = null;
  let pontos = -Infinity;
  pref.forEach((m, i) => {
    if (excluir.includes(m) || !cabe(tipo, m, f, evitar)) return;
    const p = PESO_PREF[i] + pontosDosDados(tipo, m, f) + (il.pontuacao(f.chave, `arte-${tipo}`, m) % 81);
    if (p > pontos) { pontos = p; melhor = m; }
  });
  return melhor;
}
/** Reserva quando o pedido não cabe: o mais próximo na preferência da identidade (o primeiro que cabe). */
function reserva(tipo, f, evitar, excluir = []) {
  const pref = (f.preferencias && f.preferencias[tipo]) || (PREFERENCIAS[f.id] || PREFERENCIAS.moderna)[tipo] || CATALOGO[tipo];
  return pref.find(m => !excluir.includes(m) && cabe(tipo, m, f, evitar)) || null;
}

/** O pedido da IA (projeto.secoes), com os nomes da odontologia: [{ tipo, modulo }] sem repetir, na ordem dela. */
function pedidoDe(secoes) {
  const vistos = new Set();
  const lista = [];
  for (const s of Array.isArray(secoes) ? secoes : []) {
    let tipo = semAcento(s && s.tipo).replace(/[\s-]+/g, '_');
    if (Object.prototype.hasOwnProperty.call(APELIDOS, tipo)) tipo = APELIDOS[tipo];
    if (!tipo || !CATALOGO[tipo] || vistos.has(tipo)) continue;
    let modulo = semAcento(s && s.variante).replace(/[\s-]+/g, '_');
    modulo = (APELIDOS_MODULO[tipo] || {})[modulo] || modulo;
    vistos.add(tipo);
    lista.push({ tipo, modulo: CATALOGO[tipo].includes(modulo) ? modulo : '' });
  }
  return lista;
}

// ─── Ordem ────────────────────────────────────────────────────────────────────
/**
 * A melhor ordem das seções (o final fica de fora: é sempre o último), pela busca com poda:
 * - regras fixas: tratamentos entre as 3 primeiras, a clínica abre só com foto real (e nunca em faixa: seriam duas
 *   fotos grandes seguidas), dúvidas depois dos tratamentos e
 *   na segunda metade, equipe depois da clínica, localização entre as 2 últimas (depois dela, só o agende ou as
 *   dúvidas), o agende nunca abre nem fica logo antes do final, a faixa de agendamento nunca abre, nunca encosta no
 *   agende e nunca fica logo antes do final;
 * - custo: distância da ordem pedida, trechos longos sem foto, cartões seguidos e convites para agendar longe.
 * Desempate: a ordem pedida (a busca começa por ela). Devolve { ordem, custo, falhas }.
 * livre (o motor de direção criativa): valem só as regras dos convites e da clínica que abre, e cada posição que uma
 * seção anda custa PESO_ORDEM_LIVRE: a ordem é a do plano da direção, e só muda quando um trecho sem foto ou sem
 * convite pesa mais que a mudança (o resto a montagem resolve trocando o desenho, e a conferência mede no navegador).
 */
function melhorOrdem(secoes, pedida, f, { topoComFoto, finalSec, livre = false }) {
  const n = secoes.length;
  const pesoOrdem = livre ? PESO_ORDEM_LIVRE : 3;
  const posPedida = new Map(pedida.map((t, i) => [t, i]));
  const itens = [...secoes].sort((a, b) => posPedida.get(a.tipo) - posPedida.get(b.tipo));
  const alt = itens.map(s => alturaDe(s, f));
  const foto = itens.map(s => temFoto(s, f));
  const conv = itens.map(s => temConvite(s, f));
  const tipos = itens.map(s => s.tipo);
  const idx = (t) => tipos.indexOf(t);
  const iTrat = idx('tratamentos');
  const iClin = idx('clinica');
  const iLoc = idx('localizacao');
  const usado = new Array(n).fill(false);
  const ordem = [];
  let melhor = null;
  let melhorCusto = Infinity;
  let avaliadas = 0;
  // custo do trecho: corridas sem foto e sem convite, incluindo a abertura (antes) e o final (depois)
  const LIM_FOTO = f.semFotoMax || SEM_FOTO_MAX;
  const LIM_CONV = f.semConviteMax || SEM_CONVITE_MAX;
  function custoTrechos(seq) {
    let custo = 0;
    let semFoto = topoComFoto ? 0 : 500;
    let semConv = 0;
    const fechar = () => {
      if (semFoto > LIM_FOTO) custo += 40 + Math.round((semFoto - LIM_FOTO) / 50);
      if (semConv > LIM_CONV) custo += 30 + Math.round((semConv - LIM_CONV) / 50);
    };
    for (const i of seq) {
      if (foto[i]) { if (semFoto > LIM_FOTO) custo += 40 + Math.round((semFoto - LIM_FOTO) / 50); semFoto = 0; } else semFoto += alt[i];
      if (conv[i]) { if (semConv > LIM_CONV) custo += 30 + Math.round((semConv - LIM_CONV) / 50); semConv = 0; } else semConv += alt[i];
    }
    const finalFoto = finalSec && temFoto(finalSec, f);
    if (!finalFoto) semFoto += alturaDe(finalSec, f);
    fechar();
    return custo;
  }
  function pode(i, k) {
    const t = tipos[i];
    // O motor de direção criativa (livre): a ordem é a do plano; valem só as regras dos convites e da clínica que abre
    if (livre) return podeLivre(i, k, t);
    if (t === 'tratamentos' && k > 2) return false;
    if (k === 0 && (t === 'agende' || t === 'faixa_agenda' || (t === 'clinica' && (!f.clinicaAbre || itens[i].modulo === 'faixa')) || t === 'localizacao' || t === 'duvidas')) return false;
    if (t === 'duvidas' && iTrat >= 0 && !usado[iTrat]) return false;
    if (t === 'equipe' && iClin >= 0 && !usado[iClin]) return false;
    if (t === 'localizacao' && k < n - 2) return false;
    // depois da localização, só o agende ou as dúvidas; o agende nunca fica colado na chamada final (dois convites
    // grandes seguidos); as dúvidas ficam na segunda metade da página
    if (iLoc >= 0 && usado[iLoc] && t !== 'agende' && t !== 'duvidas') return false;
    if (t === 'agende' && k === n - 1 && n > 3) return false;
    if (t === 'duvidas' && k < Math.floor(n / 2)) return false;
    if (t === 'faixa_agenda' && k === n - 1) return false;
    if (k > 0) {
      const ant = tipos[ordem[k - 1]];
      if ((t === 'faixa_agenda' && ant === 'agende') || (t === 'agende' && ant === 'faixa_agenda')) return false;
    }
    // sobrou espaço para a localização e para os tratamentos?
    if (iLoc >= 0 && !usado[iLoc] && t !== 'localizacao' && k >= n - 1) return false;
    if (iTrat >= 0 && !usado[iTrat] && t !== 'tratamentos' && k >= 2) return false;
    return true;
  }
  function podeLivre(i, k, t) {
    if (k === 0 && (t === 'agende' || t === 'faixa_agenda' || (t === 'clinica' && (!f.clinicaAbre || itens[i].modulo === 'faixa')))) return false;
    if (t === 'agende' && k === n - 1 && n > 3) return false;
    if (t === 'faixa_agenda' && k === n - 1) return false;
    if (k > 0) {
      const ant = tipos[ordem[k - 1]];
      if ((t === 'faixa_agenda' && ant === 'agende') || (t === 'agende' && ant === 'faixa_agenda')) return false;
    }
    return true;
  }
  function buscar(k, custoAte) {
    if (custoAte >= melhorCusto || avaliadas > 400000) return;
    if (k === n) {
      avaliadas++;
      const total = custoAte + custoTrechos(ordem);
      if (total < melhorCusto) { melhorCusto = total; melhor = [...ordem]; }
      return;
    }
    for (let i = 0; i < n; i++) {
      if (usado[i] || !pode(i, k)) continue;
      usado[i] = true;
      ordem.push(i);
      let c = Math.abs(k - i) * pesoOrdem;
      if (k > 0 && ehCartoes(itens[i]) && ehCartoes(itens[ordem[k - 1]])) c += 30;
      buscar(k + 1, custoAte + c);
      ordem.pop();
      usado[i] = false;
    }
  }
  buscar(0, 0);
  if (!melhor) melhor = itens.map((_, i) => i); // sem ordem possível (não deveria acontecer): a pedida
  const seq = melhor.map(i => itens[i]);
  return { ordem: seq, custo: melhorCusto === Infinity ? 0 : melhorCusto };
}

/** Os trechos que continuam sem foto ou sem convite (para o registro): [{ tipo: 'foto'|'convite', de, ate }]. */
function trechosLongos(seq, f, { topoComFoto }) {
  const LIM_FOTO = f.semFotoMax || SEM_FOTO_MAX;
  const LIM_CONV = f.semConviteMax || SEM_CONVITE_MAX;
  const falhas = [];
  let semFoto = topoComFoto ? 0 : 500;
  let iniFoto = 0;
  let semConv = 0;
  let iniConv = 0;
  seq.forEach((s, k) => {
    if (temFoto(s, f)) { if (semFoto > LIM_FOTO) falhas.push({ tipo: 'foto', de: iniFoto, ate: k - 1 }); semFoto = 0; iniFoto = k + 1; } else semFoto += alturaDe(s, f);
    if (temConvite(s, f)) { if (semConv > LIM_CONV) falhas.push({ tipo: 'convite', de: iniConv, ate: k - 1 }); semConv = 0; iniConv = k + 1; } else semConv += alturaDe(s, f);
  });
  if (semFoto > LIM_FOTO) falhas.push({ tipo: 'foto', de: iniFoto, ate: seq.length - 1 });
  if (semConv > LIM_CONV) falhas.push({ tipo: 'convite', de: iniConv, ate: seq.length - 1 });
  return falhas;
}

// ─── Assinatura (para não repetir) ────────────────────────────────────────────
const NUCLEO = ['tratamentos', 'clinica', 'momentos', 'agende', 'faixa_agenda'];
/** Os pontos comparados de uma estrutura: { topo, tratamentos, clinica, momentos, final, ordem }. */
function assinatura(arte) {
  if (!arte || !Array.isArray(arte.secoes)) return null;
  const mod = (t) => (arte.secoes.find(s => s.tipo === t) || {}).modulo || '';
  return {
    topo: arte.topo || '', tratamentos: mod('tratamentos'), clinica: mod('clinica'), momentos: mod('momentos'), final: mod('final'),
    ordem: arte.secoes.map(s => s.tipo).filter(t => NUCLEO.includes(t)).join('>')
  };
}
const iguais = (a, b) => PONTOS.filter(p => a[p] && a[p] === b[p]).length;

// ─── Montagem ─────────────────────────────────────────────────────────────────
/**
 * Monta projeto.arte a partir do projeto (secoes: o pedido da IA) e dos fatos da clínica (odontologia.fatosDaClinica).
 * recentes: as estruturas (arte) dos últimos sites de odontologia, do mais novo para o mais velho.
 * restricoes: { evitar: ['clinica:manifesto', ...], faixa: true } (a correção automática da montagem: módulos que
 * mediram mal e a faixa de agendamento obrigatória); o motor de direção criativa manda também preferencias
 * ({ tratamentos: ['lista', 'destaque', ...] }: os módulos mais próximos do desenho do plano, para as reservas e as trocas
 * por foto) e topoPainel.
 * Devolve { versao: 1, topo, secoes: [{ tipo, modulo }], registro: { pedido, trocas } }.
 */
function montar(projeto, f, { recentes = [], restricoes = {}, livre = false } = {}) {
  const trocas = [];
  const evitar = new Set(restricoes.evitar || []);
  // A correção automática: as seções que a conferência mediu sem foto e o padrão mínimo mais exigente
  if ((restricoes.semFoto || []).length || restricoes.apertar) {
    f = {
      ...f,
      ...((restricoes.semFoto || []).length ? { medidoSemFoto: new Set(restricoes.semFoto) } : {}),
      ...(restricoes.apertar && restricoes.apertar.foto ? { semFotoMax: Math.round(SEM_FOTO_MAX * APERTO) } : {}),
      ...(restricoes.apertar && restricoes.apertar.convite ? { semConviteMax: Math.round(SEM_CONVITE_MAX * APERTO) } : {})
    };
  }
  if (restricoes.preferencias) f = { ...f, preferencias: restricoes.preferencias };
  const pedido = pedidoDe(projeto && projeto.secoes);
  const pediu = new Map(pedido.map(s => [s.tipo, s.modulo]));
  const doPedido = new Set();
  const escolha = {};
  // Módulo de cada seção: o pedido, se cabe; senão, o mais próximo da identidade; sem pedido, pelos dados
  for (const tipo of ['topo', 'tratamentos', 'clinica', 'momentos', 'final']) {
    const quer = pediu.get(tipo);
    if (tipo === 'topo' && !f.google.capa && !Object.values(f.banco.topo).some(Boolean)) { escolha.topo = 'painel'; continue; }
    // O motor de direção criativa pediu a primeira dobra tipográfica (sem foto)
    if (tipo === 'topo' && restricoes.topoPainel) { escolha.topo = 'painel'; continue; }
    if (tipo === 'tratamentos' && !f.nTrat) continue;
    if (quer && cabe(tipo, quer, f, evitar)) { escolha[tipo] = quer; doPedido.add(tipo); continue; }
    let m = quer ? reserva(tipo, f, evitar) : melhorModulo(tipo, f, { evitar });
    if (tipo === 'topo' && quer && !m) m = null;
    if (!m && tipo === 'final') m = 'cor';
    if (!m && tipo === 'topo') m = f.google.capa ? f.google.comp : 'painel';
    if (!m) m = CATALOGO[tipo][0];
    if (quer) trocas.push(`${NOMES[tipo]}: ${nomeModulo(quer)} → ${nomeModulo(m)} (${motivoNaoCabe(tipo, quer, f) || 'mediu mal na conferência'})`);
    escolha[tipo] = m;
  }
  // Seções presentes: as obrigatórias, "Para cada momento" e as que dependem dos dados (equipe, estrutura, dúvidas)
  const presentes = new Set(['clinica', 'momentos', 'agende', 'localizacao']);
  if (f.nTrat) presentes.add('tratamentos');
  if (f.equipe) presentes.add('equipe');
  if (f.estrutura) presentes.add('estrutura');
  if (f.duvidas) presentes.add('duvidas');
  const pediuFaixa = pediu.has('faixa_agenda') && f.agenda;
  if ((pediuFaixa || restricoes.faixa) && f.agenda) presentes.add('faixa_agenda');
  // Ordem de partida: a da IA (as que ela não citou entram na posição de sempre); sem pedido, uma das ordens da clínica
  let partida;
  const citadas = pedido.map(s => s.tipo).filter(t => t !== 'topo' && t !== 'final' && presentes.has(t));
  if (citadas.length >= 2) {
    partida = [...citadas];
    for (const t of CANONICA) {
      if (!presentes.has(t) || partida.includes(t) || t === 'final') continue;
      const antes = CANONICA.slice(0, CANONICA.indexOf(t)).reverse().find(x => partida.includes(x));
      partida.splice(antes ? partida.indexOf(antes) + 1 : 0, 0, t);
    }
  } else {
    partida = ORDENS[ordemPadrao(f)].filter(t => presentes.has(t));
    if (presentes.has('faixa_agenda')) partida.splice(Math.max(1, partida.indexOf('agende') - 1), 0, 'faixa_agenda');
  }
  const modulo = (t) => escolha[t] || CATALOGO[t][0];
  const finalSec = { tipo: 'final', modulo: modulo('final') };
  const topoComFoto = escolha.topo !== 'painel';
  const arrumar = (lista) => {
    const secoes = lista.map(t => ({ tipo: t, modulo: modulo(t) }));
    return melhorOrdem(secoes, lista, f, { topoComFoto, finalSec, livre });
  };
  let { ordem, custo } = arrumar(partida);
  let lista = partida;
  // A faixa de agendamento: entra se os convites ficaram longe (e melhora a página)
  if (f.agenda && !presentes.has('faixa_agenda') && trechosLongos(ordem, f, { topoComFoto }).some(x => x.tipo === 'convite')) {
    const comFaixa = [...partida];
    comFaixa.splice(Math.max(1, Math.ceil(comFaixa.length / 2)), 0, 'faixa_agenda');
    const r = arrumar(comFaixa);
    if (r.custo + 10 < custo) { ({ ordem, custo } = r); lista = comFaixa; trocas.push('faixa de agendamento: entrou (os convites para agendar ficavam longe)'); }
  }
  // Padrão mínimo das fotos: o trecho longo sem foto que a ordem não resolveu troca um desenho só de texto (lista,
  // manifesto) pelo melhor com foto que a clínica comporta, se isso melhora a página
  for (const t of ['momentos', 'clinica', 'tratamentos']) {
    if (!trechosLongos(ordem, f, { topoComFoto }).some(x => x.tipo === 'foto')) break;
    const atual = escolha[t];
    if (!atual || !SO_TEXTO.has(`${t}:${atual}`) || !lista.includes(t)) continue;
    const alt = melhorModulo(t, f, { evitar: new Set([...evitar, `${t}:${atual}`]) });
    if (!alt || !temFoto({ tipo: t, modulo: alt }, f)) continue;
    escolha[t] = alt;
    const r = arrumar(lista);
    if (r.custo + 10 < custo) {
      ({ ordem, custo } = r);
      doPedido.delete(t);
      trocas.push(`${NOMES[t]}: ${nomeModulo(atual)} → ${nomeModulo(alt)} (um trecho longo ficava sem foto)`);
    } else escolha[t] = atual;
  }
  const pedidaTxt = partida.join('>');
  const ficouTxt = ordem.map(s => s.tipo).join('>');
  if (citadas.length >= 2 && pedidaTxt !== ficouTxt) trocas.push(`ordem: ${pedidaTxt.replace(/>/g, ' > ')} → ${ficouTxt.replace(/>/g, ' > ')} (padrão mínimo)`);
  let arte = { versao: 1, topo: escolha.topo, secoes: [...ordem, finalSec] };

  // Sem repetir: comparo com os últimos sites; parecido demais com algum, troco o ponto que a IA não pediu
  const anteriores = (recentes || []).slice(0, RECENTES).map(assinatura).filter(Boolean);
  const pior = (a) => anteriores.reduce((m, b) => Math.max(m, iguais(assinatura(a), b)), 0);
  // A troca para não repetir não pode criar um trecho longo sem foto (o padrão mínimo vale mais que a variação)
  const semFotoLongos = (a) => trechosLongos(a.secoes.filter(s => s.tipo !== 'final'), f, { topoComFoto: a.topo !== 'painel' }).filter(x => x.tipo === 'foto').length;
  if (anteriores.length && pior(arte) >= LIMITE_IGUAIS) {
    const antes = pior(arte);
    const pontos = ['final', 'momentos', 'topo', 'clinica', 'tratamentos'].sort((a, b) => Number(doPedido.has(a)) - Number(doPedido.has(b)));
    let melhorArte = arte;
    let melhorPior = antes;
    for (const p of pontos) {
      if (melhorPior < LIMITE_IGUAIS) break;
      if (p === 'tratamentos' && !f.nTrat) continue;
      if (p === 'topo' && escolha.topo === 'painel') continue;
      const atual = p === 'topo' ? melhorArte.topo : (melhorArte.secoes.find(s => s.tipo === p) || {}).modulo;
      const alternativas = ((PREFERENCIAS[f.id] || PREFERENCIAS.moderna)[p] || []).filter(m => m !== atual && cabe(p, m, f, evitar));
      for (const m of alternativas) {
        const cand = p === 'topo' ? { ...melhorArte, topo: m } : { ...melhorArte, secoes: melhorArte.secoes.map(s => (s.tipo === p ? { ...s, modulo: m } : s)) };
        // um módulo novo muda o padrão mínimo: a ordem é refeita com ele
        if (p !== 'topo') {
          const meio = cand.secoes.filter(s => s.tipo !== 'final');
          const fin = cand.secoes.find(s => s.tipo === 'final');
          const r = melhorOrdem(meio, meio.map(s => s.tipo), f, { topoComFoto, finalSec: fin });
          cand.secoes = [...r.ordem, fin];
        }
        const v = pior(cand);
        if (v < melhorPior && semFotoLongos(cand) <= semFotoLongos(melhorArte)) {
          melhorPior = v;
          melhorArte = cand;
          trocas.push(`sem repetir: ${NOMES[p]} ${nomeModulo(atual)} → ${nomeModulo(m)} (parecida com um site recente em ${antes} pontos)`);
          break;
        }
      }
    }
    // A ordem também conta: troca a clínica com "Para cada momento" (ou com os tratamentos), se as regras deixam
    if (melhorPior >= LIMITE_IGUAIS) {
      const meio = melhorArte.secoes.filter(s => s.tipo !== 'final');
      const fin = melhorArte.secoes.find(s => s.tipo === 'final');
      const tiposMeio = meio.map(s => s.tipo);
      for (const [a, b] of [['clinica', 'momentos'], ['tratamentos', 'clinica'], ['agende', 'momentos'], ['tratamentos', 'momentos']]) {
        const ia = tiposMeio.indexOf(a);
        const ib = tiposMeio.indexOf(b);
        if (ia < 0 || ib < 0) continue;
        const pedida = [...tiposMeio];
        [pedida[ia], pedida[ib]] = [pedida[ib], pedida[ia]];
        const r = melhorOrdem(meio, pedida, f, { topoComFoto, finalSec: fin });
        const cand = { ...melhorArte, secoes: [...r.ordem, fin] };
        const v = pior(cand);
        if (v < melhorPior && semFotoLongos(cand) <= semFotoLongos(melhorArte)) {
          melhorPior = v;
          melhorArte = cand;
          trocas.push(`sem repetir: ordem com ${NOMES[a]} e ${NOMES[b]} trocadas (parecida com um site recente)`);
          break;
        }
      }
    }
    arte = melhorArte;
  }

  const falhas = trechosLongos(arte.secoes.filter(s => s.tipo !== 'final'), f, { topoComFoto });
  for (const x of falhas) trocas.push(x.tipo === 'foto' ? 'aviso: um trecho sem foto continua (faltam fotos para intercalar)' : 'aviso: um trecho sem convite para agendar continua');
  arte.registro = {
    pedido: pedido.map(s => `${s.tipo}${s.modulo ? `:${s.modulo}` : ''}`).join(' > ') || 'nenhum (projeto padrão)',
    trocas: trocas.slice(0, 12)
  };
  return arte;
}

/** Ordem de partida sem pedido da IA, pelos dados e pela variação da clínica. */
function ordemPadrao(f) {
  if (f.id === 'infantil' || (f.criancas && f.id === 'familiar')) return 'criancas';
  const opcoes = ['classica', 'agendeCedo', 'momentosCedo'];
  if (f.clinicaAbre) opcoes.push('clinicaAbre');
  return opcoes.reduce((a, o) => (il.pontuacao(f.chave, 'arte-ordem', o) > il.pontuacao(f.chave, 'arte-ordem', a) ? o : a), opcoes[0]);
}

// ─── Correção automática (pelas medições da conferência) ──────────────────────
// Módulos só de texto (ou com foto pequena no celular): num trecho longo sem foto, são eles que saem
const SO_TEXTO = new Set(['tratamentos:lista', 'clinica:manifesto', 'momentos:lista']);
/**
 * A correção automática da estrutura, sem IA (src/previa.js: depois da primeira conferência e antes da revisão). Os
 * problemas medidos no navegador (src/site/qa-odontologia.js), com as seções no formato da página ('clinica:manifesto'),
 * viram restrições para o montador:
 * - espaço vazio ou laterais vazias → o módulo da seção onde acontece sai (entra o próximo que o conteúdo comporta);
 * - trecho sem foto → os módulos só de texto do trecho saem, as seções dele contam como sem foto e o padrão mínimo
 *   fica mais exigente (uma seção com foto passa para o meio do trecho);
 * - convites para agendar longe → a faixa de agendamento entra (se já está, o padrão mínimo dos convites aperta);
 * - foto esticada → o módulo da seção (na abertura, a composição) sai.
 * O que não é de estrutura (acessibilidade, botão fora da primeira dobra) fica para a revisão.
 * anteriores: as restrições já em uso (somam). Devolve { restricoes: { evitar, faixa, semFoto, apertar }, motivos }
 * ou null (nada novo a tentar).
 */
function correcoes(arte, problemas, anteriores = {}) {
  if (!arte || !Array.isArray(arte.secoes)) return null;
  const evitar = new Set(anteriores.evitar || []);
  const semFoto = new Set(anteriores.semFoto || []);
  const apertar = { ...(anteriores.apertar || {}) };
  let faixa = Boolean(anteriores.faixa);
  const antes = JSON.stringify({ e: [...evitar].sort(), s: [...semFoto].sort(), a: apertar, faixa });
  const motivos = [];
  const atual = new Map([['topo', arte.topo], ...arte.secoes.map(s => [s.tipo, s.modulo])]);
  // A seção da página que a estrutura pode trocar (o rótulo 'tipo:modulo' de uma seção com outro desenho possível)
  const trocavel = (rotulo) => {
    const [tipo, modulo] = String(rotulo || '').split(':');
    if (!tipo || !modulo || !CATALOGO[tipo] || CATALOGO[tipo].length < 2 || atual.get(tipo) !== modulo) return null;
    return { tipo, modulo, chave: `${tipo}:${modulo}` };
  };
  const tirar = (s, motivo) => {
    if (!s || evitar.has(s.chave)) return;
    evitar.add(s.chave);
    motivos.push(`${NOMES[s.tipo]} ${nomeModulo(s.modulo)} sai (${motivo})`);
  };
  for (const p of problemas || []) {
    const onde = p.largura < 700 ? 'no celular' : 'no computador';
    const secoes = (p.secoes && p.secoes.length ? p.secoes : [p.secao]).filter(Boolean);
    if (p.tipo === 'vazio' || p.tipo === 'lateral') {
      tirar(secoes.map(trocavel).find(Boolean), `${p.tipo === 'vazio' ? 'espaço vazio' : 'laterais vazias'} de ${p.valor} px ${onde}`);
    } else if (p.tipo === 'sem_foto') {
      // as seções que ficam todas no trecho contam como sem foto na estimativa; as só de texto saem
      for (const r of p.inteiras || []) if (CATALOGO[String(r).split(':')[0]] && !String(r).startsWith('topo:')) semFoto.add(r);
      for (const r of secoes) if (SO_TEXTO.has(r)) tirar(trocavel(r), `trecho sem foto ${onde}`);
      if (!apertar.foto) { apertar.foto = true; motivos.push(`trecho sem foto de ${String(p.valor).replace('.', ',')} telas ${onde}: uma seção com foto no meio`); }
    } else if (p.tipo === 'convites') {
      if (!faixa && !atual.has('faixa_agenda')) { faixa = true; motivos.push(`faixa de agendamento entra (convites para agendar longe ${onde})`); }
      else if (!apertar.convite) { apertar.convite = true; motivos.push(`convites para agendar longe ${onde}: um convite no meio`); }
    } else if (p.tipo === 'esticada') {
      tirar(trocavel(secoes[0]), `foto esticada ${onde}`);
    }
  }
  const depois = JSON.stringify({ e: [...evitar].sort(), s: [...semFoto].sort(), a: apertar, faixa });
  if (depois === antes) return null;
  return { restricoes: { evitar: [...evitar], faixa, semFoto: [...semFoto], apertar }, motivos };
}

/** O que mudou de uma estrutura para a outra (o histórico da correção automática). */
function diferencas(a, b) {
  if (!a || !b) return [];
  const mod = (arte, t) => (t === 'topo' ? arte.topo : (arte.secoes.find(s => s.tipo === t) || {}).modulo || '');
  const lista = [];
  for (const t of ['topo', 'tratamentos', 'clinica', 'momentos', 'final']) {
    const x = mod(a, t);
    const y = mod(b, t);
    if (x && y && x !== y) lista.push(`${NOMES[t]}: ${nomeModulo(x)} → ${nomeModulo(y)}`);
  }
  const temFaixa = (arte) => arte.secoes.some(s => s.tipo === 'faixa_agenda');
  if (!temFaixa(a) && temFaixa(b)) lista.push('faixa de agendamento entrou');
  if (temFaixa(a) && !temFaixa(b)) lista.push('faixa de agendamento saiu');
  const ordem = (arte) => arte.secoes.map(s => s.tipo).filter(t => t !== 'faixa_agenda');
  if (ordem(a).join('>') !== ordem(b).join('>')) lista.push(`ordem: ${b.secoes.map(s => NOMES[s.tipo].replace(/"/g, '')).join(' > ')}`);
  return lista;
}

/** A estrutura em uma linha (histórico e combinação): "abertura arco · tratamentos abas · ... · ordem a > b". */
function resumo(arte) {
  if (!arte || !Array.isArray(arte.secoes)) return '';
  const mod = (t) => (arte.secoes.find(s => s.tipo === t) || {}).modulo;
  const partes = [`abertura ${nomeModulo(arte.topo)}`];
  for (const t of ['tratamentos', 'clinica', 'momentos', 'final']) if (mod(t)) partes.push(`${NOMES[t].replace(/"/g, '')} ${nomeModulo(mod(t))}`);
  partes.push(`ordem ${arte.secoes.map(s => NOMES[s.tipo].replace(/"/g, '')).join(' > ')}`);
  return partes.join(' · ');
}

/** O catálogo para o guia da IA (src/site/projeto.js). */
function catalogoParaIA() {
  return CATALOGO;
}

module.exports = {
  CATALOGO, CANONICA, OBRIGATORIAS, PREFERENCIAS, PONTOS, LIMITE_IGUAIS, RECENTES, SEM_FOTO_MAX, SEM_CONVITE_MAX,
  montar, pedidoDe, motivoNaoCabe, cabe, melhorModulo, assinatura, iguais, resumo, temFoto, temConvite, alturaDe, trechosLongos, catalogoParaIA, nomeModulo,
  correcoes, diferencas
};
