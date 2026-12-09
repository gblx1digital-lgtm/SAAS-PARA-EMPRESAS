/**
 * A lista curta de direções criativas de cada empresa (o começo do passo 6): o sistema compara os dados reais da empresa
 * com as 14 direções do catálogo (familias.js) e fica com 3 ou 4 que fazem sentido para ela. Sem sorteio: os mesmos
 * dados e os mesmos sites recentes dão sempre a mesma lista. A IA escolhe uma delas (ou outra que também combine com os
 * dados) e justifica com fatos da empresa; sem IA, o motor monta a primeira.
 *
 * Os sinais: o nome, a categoria e os tipos do Google, o resumo da ficha, os serviços, a faixa de preço, os horários, o
 * público (crianças e famílias), as fotos reais (quantas, a luz e as cores médias) e a afinidade do nicho (só desempata).
 * As direções dos sites recentes perdem pontos, mais as do mesmo nicho e as mais novas (não são proibidas).
 */
const F = require('./familias');
const { funcionamentoDoGoogle } = require('../../agenda/exemplo');

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const IDS = Object.keys(F.DIRECOES);

// Tipos do Google que dizem algo do lugar (os do próprio nicho, como dentist e barber_shop, não dizem nada)
const TIPOS = {
  fine_dining_restaurant: { luxo: 3, editorial: 1 },
  italian_restaurant: { classica: 1.5, artesanal: 1 },
  bar: { urbana: 1, industrial: 1, imersiva: 1 },
  pub: { industrial: 1.5, urbana: 1 },
  wine_bar: { luxo: 1, editorial: 1 },
  night_club: { imersiva: 2, urbana: 1 },
  cafe: { editorial: 1, organica: 0.5 },
  coffee_shop: { editorial: 1, organica: 0.5 },
  meal_delivery: { urbana: 1, moderna: 1 },
  fast_food_restaurant: { urbana: 1.5, moderna: 1 },
  vegan_restaurant: { organica: 2 },
  vegetarian_restaurant: { organica: 1.5 },
  family_restaurant: { humanizada: 1.5, classica: 0.5 },
  spa: { organica: 1.5, luxo: 1 },
  beauty_salon: { luxo: 1, humanizada: 0.5 },
  hospital: { institucional: 2 },
  medical_lab: { institucional: 1.5, tecnologica: 1 },
  doctor: { institucional: 1 }
};
// Faixa de preço do Google
const PRECO = {
  '$$$$': { luxo: 4, minimalista: 1.5, imersiva: 1.5, editorial: 1, fotografica: 0.5 },
  '$$$': { luxo: 2.5, minimalista: 1.5, editorial: 1, imersiva: 1, fotografica: 0.5, institucional: 0.5 },
  '$$': { moderna: 0.5, humanizada: 0.5, classica: 0.5 },
  $: { urbana: 1, humanizada: 1, artesanal: 1, moderna: 0.5, luxo: -2 },
  'Grátis': { institucional: 1, humanizada: 1, luxo: -3 }
};
// Serviços marcados no Google (só os que dizem algo do clima do lugar)
const SERVICOS = {
  'Cerveja': { industrial: 1, urbana: 0.5 },
  'Vinho': { classica: 0.5, editorial: 0.5, luxo: 0.5 },
  'Drinks': { imersiva: 1, urbana: 0.5 },
  'Música ao vivo': { imersiva: 1, urbana: 1 },
  'Bom para ver jogos': { urbana: 1.5, industrial: 0.5 },
  'Cardápio infantil': { humanizada: 1.5 },
  'Bom para crianças': { humanizada: 2, luxo: -1 },
  'Bom para grupos': { humanizada: 0.5, urbana: 0.5 },
  'Mesas ao ar livre': { organica: 1 },
  'Opções vegetarianas': { organica: 1 },
  'Aceita cachorros': { organica: 0.5, humanizada: 0.5 },
  'Aceita reservas': { classica: 0.5, luxo: 0.5 },
  'Delivery': { moderna: 0.5, urbana: 0.5 }
};
// Palavras do público e do lugar (no nome, na categoria, no resumo e nos serviços)
const PUBLICO = [
  { re: /\b(kids?|crianc|infantil|odontopediat|baby|bebe|pediatr)/, pontos: { humanizada: 3, moderna: 1, luxo: -3, industrial: -3, urbana: -2, minimalista: -1 }, motivo: 'atende crianças' },
  { re: /\bfamili/, pontos: { humanizada: 2, classica: 1 }, motivo: 'fala com famílias' },
  { re: /\b(24 ?h|24 horas|urgenc|emergenc|plantao)/, pontos: { institucional: 2, tecnologica: 0.5 }, motivo: 'atende urgências' },
  { re: /\b(ortodon|implant|endodon|periodon|protese|cirurg|bucomaxilo)/, pontos: { tecnologica: 1, institucional: 1, minimalista: 0.5 }, motivo: 'é especializada' },
  { re: /\b(estetic|lentes|facetas|harmoniz|clareamento|botox)/, pontos: { luxo: 1.5, minimalista: 1 }, motivo: 'trabalha com estética' },
  { re: /\b(navalha|tradicional|classic|retro|vintage|old ?school)/, pontos: { classica: 2, artesanal: 0.5 }, motivo: 'tem pegada tradicional' },
  { re: /\b(lenha|napolitan|fermentac|artesan|caseir|forno)/, pontos: { artesanal: 2.5, classica: 0.5 }, motivo: 'faz à moda artesanal' },
  { re: /\b(rodizio)/, pontos: { humanizada: 1, classica: 1 }, motivo: 'tem rodízio' },
  { re: /\b(delivery|entrega|ifood)/, pontos: { urbana: 1, moderna: 1 }, motivo: 'trabalha com entrega' },
  { re: /\b(chopp|cervej|sinuca|games?|bilhar)/, pontos: { industrial: 1.5, urbana: 1 }, motivo: 'tem bar ou jogos' }
];

/** Um sinal no texto: começo de palavra; com até 3 letras, só a palavra inteira ("bar" não vale em "barbearia"). */
const ESCAPE = /[.*+?^${}()|[\]\\]/g;
const regras = new Map();
function regraDe(p) {
  if (!regras.has(p)) {
    const e = p.trim().replace(ESCAPE, '\\$&');
    regras.set(p, new RegExp(`(^|[^a-z0-9])${e}${p.trim().length <= 3 ? '(?![a-z0-9])' : ''}`));
  }
  return regras.get(p);
}
/** As palavras de cada direção num texto (cada uma conta uma vez; até 3 por direção). */
function palavras(texto, id) {
  return F.DIRECOES[id].sinais.filter(p => regraDe(p).test(texto)).slice(0, 3);
}

/** Horas por semana, se abre à noite (depois das 22 h), cedo (antes das 7 h) e no domingo. */
function horarios(lead) {
  const { funcionamento, exemplo } = funcionamentoDoGoogle(lead.hours);
  if (exemplo) return null;
  let minutos = 0; let noite = false; let cedo = false;
  for (const faixas of Object.values(funcionamento)) {
    for (const [ini, fim] of faixas) {
      minutos += fim - ini;
      if (fim > 22 * 60) noite = true;
      if (ini < 7 * 60) cedo = true;
    }
  }
  return { horas: Math.round(minutos / 60), noite, cedo, domingo: (funcionamento[0] || []).length > 0, dias: Object.values(funcionamento).filter(f => f.length).length };
}

/** Cor média das fotos (os 6 últimos dígitos da assinatura dh) em tom, saturação e luz. */
function corDaFoto(dh) {
  const hex = String(dh || '').slice(16, 22);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  const l = (max + min) / 2; const d = max - min;
  if (!d) return { hex: `#${hex.toUpperCase()}`, h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { hex: `#${hex.toUpperCase()}`, h, s, l };
}

/**
 * O que as fotos reais dizem: quantas há (e quantas são da própria empresa), a luz média e o clima das cores.
 * fotos: as fotos preparadas da prévia ({ daEmpresa, w, h, luz, dh }) ou os dados das fotos do Google ao vivo ({ daEmpresa,
 * w, h }: sem a luz e sem as cores, que não podem ser medidas; a luz fica null e o clima, "sem fotos").
 */
function leituraDasFotos(fotos = []) {
  const boas = fotos.filter(f => f && f.w >= 600 && f.h >= 400);
  const cores = boas.map(f => corDaFoto(f.dh)).filter(Boolean);
  const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const sat = media(cores.map(c => c.s));
  // O tom médio (pela média dos vetores, para 350° e 10° não virarem 180°)
  const x = media(cores.map(c => Math.cos(c.h * Math.PI / 180) * c.s));
  const y = media(cores.map(c => Math.sin(c.h * Math.PI / 180) * c.s));
  const tom = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  let clima = 'sem fotos';
  if (cores.length) {
    if (sat < 0.12) clima = 'neutro';
    else if (tom >= 70 && tom < 165) clima = 'verde';
    else if (tom >= 165 && tom < 260) clima = 'frio';
    else clima = 'quente';
  }
  return {
    total: boas.length,
    daEmpresa: boas.filter(f => f.daEmpresa).length,
    // Sem a luz de nenhuma foto (as fotos do Google não são analisadas: src/fotos-google.js), a luz fica desconhecida
    luz: boas.some(f => Number.isFinite(f.luz)) ? Math.round(media(boas.map(f => Number(f.luz) || 0)) * 1000) / 1000 : null,
    clima,
    cores: cores.slice(0, 6).map(c => c.hex)
  };
}

/** A pontuação de cada direção, com os motivos (fatos da empresa) que somaram pontos. */
function pontuar(lead, { fotos = [], nicho = lead.segment || '', recentes = [] } = {}) {
  const pontos = Object.fromEntries(IDS.map(id => [id, 0]));
  const motivos = Object.fromEntries(IDS.map(id => [id, []]));
  const somar = (tabela, motivo) => {
    for (const [id, p] of Object.entries(tabela)) {
      if (!(id in pontos) || !p) continue;
      pontos[id] += p;
      if (p > 0 && motivo && !motivos[id].includes(motivo)) motivos[id].push(motivo);
    }
  };
  const nome = semAcento(lead.name);
  const servicos = (lead.services || []).filter(s => s && s.value === true).map(s => s.label);
  const texto = ` ${[nome, semAcento(lead.category), semAcento(lead.summary), semAcento(servicos.join(' '))].join(' ')} `;

  // Palavras de cada direção no nome (vale mais) e no resto da ficha
  for (const id of IDS) {
    const noNome = palavras(` ${nome} `, id);
    const noResto = palavras(texto, id).filter(p => !noNome.includes(p));
    if (noNome.length) somar({ [id]: 2.5 * noNome.length }, `o nome tem "${noNome.join('", "').trim()}"`);
    if (noResto.length) somar({ [id]: 1 * noResto.length }, `a ficha fala em "${noResto.join('", "').trim()}"`);
  }
  // Público e jeito do lugar
  for (const p of PUBLICO) if (p.re.test(texto)) somar(p.pontos, p.motivo);
  // Tipos do Google
  for (const t of lead.types || []) if (TIPOS[t]) somar(TIPOS[t], `o Google classifica como ${t.replace(/_/g, ' ')}`);
  // Preço
  if (PRECO[lead.priceLevel]) somar(PRECO[lead.priceLevel], `faixa de preço ${lead.priceLevel}`);
  // Serviços
  for (const s of servicos) if (SERVICOS[s]) somar(SERVICOS[s], s.toLowerCase());
  // Nome de pessoa (Dr., Dra.): marca pessoal
  if (/(^|\s)(dra?|doutora?)\.?\s/.test(` ${nome} `)) somar({ humanizada: 1, minimalista: 1, editorial: 0.5 }, 'leva o nome do profissional');
  // Horários
  const h = horarios(lead);
  if (h) {
    if (h.noite) somar({ urbana: 1, imersiva: 1, industrial: 0.5 }, 'abre até tarde da noite');
    if (h.horas >= 70 || h.cedo) somar({ institucional: 1, moderna: 0.5 }, `funciona ${h.horas} horas por semana`);
    if (h.domingo) somar({ humanizada: 0.5 }, 'abre no domingo');
    if (h.dias <= 4) somar({ luxo: 0.5, artesanal: 0.5 }, 'abre poucos dias por semana');
  }
  // Fotos reais
  const f = leituraDasFotos(fotos);
  if (f.total >= 5) somar({ fotografica: 2.5, imersiva: 2, editorial: 1 }, `tem ${f.total} fotos boas`);
  else if (f.total >= 3) somar({ fotografica: 1, imersiva: 1, editorial: 0.5 }, `tem ${f.total} fotos boas`);
  else somar({ minimalista: 1, tecnologica: 0.5, institucional: 0.5, editorial: 0.5, fotografica: -4, imersiva: f.total ? -1 : -3 }, f.total ? 'funciona com poucas fotos (a empresa tem só ' + f.total + ')' : 'funciona sem fotos da empresa');
  if (f.total) {
    if (f.luz && f.luz < 0.22) somar({ imersiva: 1, luxo: 1, urbana: 0.5 }, 'as fotos são escuras');
    if (f.luz > 0.6) somar({ minimalista: 0.5, organica: 0.5, humanizada: 0.5 }, 'as fotos são claras');
    const porClima = {
      quente: [{ artesanal: 1, humanizada: 1, classica: 0.5 }, 'as fotos têm tons quentes'],
      frio: [{ tecnologica: 1, moderna: 1, institucional: 0.5 }, 'as fotos têm tons frios'],
      neutro: [{ minimalista: 1, industrial: 1, fotografica: 0.5 }, 'as fotos têm tons neutros'],
      verde: [{ organica: 2 }, 'as fotos têm verde']
    }[f.clima];
    if (porClima) somar(porClima[0], porClima[1]);
  }
  // Afinidade do nicho: só desempata
  for (const id of IDS) pontos[id] += 0.6 * ((F.DIRECOES[id].base || {})[nicho] || 0);
  // Sites recentes: do mais novo ao mais velho; o mesmo nicho pesa o dobro
  const usadas = Object.fromEntries(IDS.map(id => [id, 0]));
  recentes.slice(0, 20).forEach((r, i) => {
    if (!r || !(r.direcao in pontos)) return;
    const peso = 0.88 ** i * (r.nicho === nicho ? 1 : 0.5);
    pontos[r.direcao] -= 2.6 * peso;
    usadas[r.direcao]++;
  });
  return { pontos, motivos, usadas, fotos: f, horarios: h };
}

/** Desempate fixo pela empresa (a mesma empresa sempre na mesma ordem). */
function desempate(chave, id) {
  let h = 2166136261;
  for (const ch of `${chave}|${id}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h / 4294967296;
}

/**
 * A lista curta: 3 ou 4 direções, da que mais combina para a que menos combina. Fica a 4ª só quando ela não está longe
 * das outras (até 5 pontos da primeira). imersiva precisa de foto (real ou do banco) e fotografica, de 4 fotos reais.
 * opcoes.fotosDoBanco: o nicho tem banco de imagens ilustrativas (odontologia). opcoes.evitar: as direções que ficam de
 * fora (a segunda chance tira a direção da 1ª tentativa), só quando sobram 2 ou mais.
 * Devolve { lista: [{ id, nome, pontos, motivos }], permitidas, fotos, horarios }.
 */
function listaCurta(lead, { fotos = [], nicho = lead.segment || '', recentes = [], fotosDoBanco = false, coresMarca = [], evitar = [] } = {}) {
  const r = pontuar(lead, { fotos, nicho, recentes });
  const comporta = (id) => {
    if (id === 'fotografica') return r.fotos.total >= 4;
    if (id === 'imersiva') return r.fotos.total >= 1 || fotosDoBanco;
    return true;
  };
  // evitar (a segunda chance): as direções que saem da lista curta e das permitidas, quando sobram 2 ou mais
  const fora = new Set(evitar || []);
  const tirar = fora.size > 0 && IDS.filter(id => comporta(id) && !fora.has(id)).length >= 2;
  const cabe = (id) => comporta(id) && !(tirar && fora.has(id));
  const ordem = IDS.filter(cabe)
    .map(id => ({ id, pontos: Math.round(r.pontos[id] * 100) / 100, d: desempate(lead.id || lead.name || '', id) }))
    .sort((a, b) => b.pontos - a.pontos || a.d - b.d);
  const lista = ordem.slice(0, 3);
  if (ordem[3] && ordem[0].pontos - ordem[3].pontos <= 5) lista.push(ordem[3]);
  return {
    lista: lista.map(x => ({ id: x.id, nome: F.DIRECOES[x.id].nome, pontos: x.pontos, motivos: r.motivos[x.id].slice(0, 4), usadaRecentemente: r.usadas[x.id] })),
    // As direções que a empresa comporta (a IA pode escolher outra da lista curta, se os dados sustentarem)
    permitidas: IDS.filter(cabe),
    // As cores do logotipo (nos sites com as fotos reais) vão junto: a paleta parte delas (dna.paletaDaDirecao)
    fotos: coresMarca.length ? { ...r.fotos, marca: coresMarca.slice(0, 3) } : r.fotos,
    horarios: r.horarios
  };
}

/** A lista curta em texto, para o pedido da IA. */
function paraIA(curta) {
  return curta.lista.map((x, i) => {
    const d = F.DIRECOES[x.id];
    const porque = x.motivos.length ? `combina porque ${x.motivos.join('; ')}` : 'combina com o nicho';
    const usada = x.usadaRecentemente ? ` (já usada em ${x.usadaRecentemente} site${x.usadaRecentemente > 1 ? 's' : ''} recente${x.usadaRecentemente > 1 ? 's' : ''})` : '';
    return `${i + 1}. ${x.id} (${d.nome}): ${d.resumo}. ${porque}${usada}.`;
  }).join('\n');
}

module.exports = { listaCurta, pontuar, leituraDasFotos, corDaFoto, horarios, paraIA, desempate };
