/**
 * As fotos dos sites novos (a marca fotos: 2 no DNA, src/site/criativo/dna.js): as fotos que a empresa autorizou
 * (src/fotos-reais.js: enviadas pela GBL, pelo dono ou importadas do Perfil da Empresa no Google), cada uma no papel
 * dela, e as fotos do Google ao vivo (src/site/fotos-vivo.js), escolhidas só pelos dados (a IA não vê essas fotos).
 *
 * - escolher: a lista do site, na ordem: as autorizadas primeiro (a capa, o Sobre, as do nicho, a galeria; a fachada e
 *   o logotipo no fim, fora da galeria), depois as do Google. Cada foto entra uma vez só; das quase iguais fica a de
 *   melhor nota. Com fotos importadas do Perfil da Empresa, as publicadas pela empresa no Google ficam de fora (são as
 *   mesmas). Na odontologia, do Google só as da própria clínica (as de clientes podem mostrar pacientes).
 * - A capa: a autorizada de melhor pontuação (pontuarCapa: a nota, o tamanho, deitada, a categoria que o nicho
 *   prefere e a função "Abertura"); sem nenhuma boa, a do Google pela regra fixa (publicada pela empresa, deitada e
 *   grande); sem nenhuma, a abertura fica tipográfica.
 * - naRegra: depois da IA, a capa e o lugar de cada foto pela escolha (a IA só pode preferir a abertura sem foto); o
 *   texto alternativo das autorizadas é o da foto (o seu ou o da análise); o das do Google, neutro.
 * - textoParaIA: o que a IA recebe sobre as fotos (das autorizadas, a imagem e o que se vê nela; das do Google, só os
 *   dados, com o aviso de que ela não vê essas fotos).
 *
 * O site guarda as autorizadas em previa.fotos como { real: <id>, papel, o, w, h, luz, dh, lc, fx, fy, serveCapa } (as
 * medidas e a análise da própria foto, que a GBL pode analisar: lc é o lado calmo para texto, fx e fy o ponto de foco
 * em %, serveCapa se ela pode ir para a abertura) e as do Google como sempre ({ i, o }). A página confere a cada
 * visita se a foto autorizada continua aprovada (src/site/fotos-vivo.js hidratar).
 */
const regras = require('../../ia-regras');
const R = require('../../fotos-reais-ia');
const fotosVivo = require('../fotos-vivo');
const { distancia, QUASE_IGUAIS } = require('../barbearia');

const MAX_REAIS = 12;
const MAX_TOTAL = 14;
const MAX_GOOGLE = 8;
// A capa: pelo menos 1000 px de largura e nota 6 (de 0 a 10) na análise
const CAPA_MIN = { largura: 1000, nota: 6 };

// As categorias que cada nicho prefere na abertura (somam na pontuação da capa)
const CAPA_POR_NICHO = {
  barbearia: { interno: 12, servicos: 10, equipe: 6, fachada: 4, produtos: 2, estrutura: 4 },
  pizzaria: { produtos: 14, interno: 10, servicos: 6, fachada: 4, externo: 4 },
  odontologia: { interno: 12, estrutura: 10, equipamentos: 6, fachada: 6, equipe: 4 },
  padrao: { interno: 10, fachada: 6, servicos: 6, produtos: 6, externo: 4, estrutura: 4 }
};
// O uso de cada função no projeto (projeto.direcao.fotos[].uso): o montador de cada nicho põe cada uso no lugar dele.
// A fachada (localização) e o logotipo (marca) ficam fora da galeria: só nos lugares deles.
const USO_DA_FUNCAO = {
  barbearia: { abertura: 'ambiente', sobre: 'sobre', servicos: 'corte', cardapio: 'galeria', equipe: 'sobre', estrutura: 'ambiente', galeria: 'galeria' },
  odontologia: { abertura: 'ambiente', sobre: 'sobre', servicos: 'galeria', cardapio: 'galeria', equipe: 'sobre', estrutura: 'ambiente', galeria: 'galeria' },
  padrao: { abertura: 'galeria', sobre: 'sobre', servicos: 'galeria', cardapio: 'galeria', equipe: 'sobre', estrutura: 'galeria', galeria: 'galeria' }
};
const FORA_DA_GALERIA = ['localizacao', 'marca'];
// A ordem dos papéis na lista do site (a capa vem antes de todas)
const ORDEM = ['abertura', 'sobre', 'servicos', 'cardapio', 'equipe', 'estrutura', 'galeria', 'localizacao', 'marca'];

const notaDe = (f) => Number((f && f.analise && f.analise.qualidade && f.analise.qualidade.nota) || 0);
// O lado calmo da foto para pôr texto por cima ('' quando não há: o texto nunca vai sobre ela)
const ladoCalmoDe = (f) => {
  const l = f && f.analise && f.analise.ladoCalmo;
  return l && l !== 'nenhum' && R.LADOS.includes(l) ? l : '';
};
// O ponto de foco em % (o corte da foto nunca tira esse ponto); sem a análise, o centro
const focoDe = (f) => {
  const fo = f && f.analise && f.analise.foco;
  const pc = (v) => Math.max(0, Math.min(100, Math.round(Number(v) * 100)));
  return fo && Number.isFinite(Number(fo.x)) && Number.isFinite(Number(fo.y)) ? { fx: pc(fo.x), fy: pc(fo.y) } : { fx: 50, fy: 50 };
};
const dhDe = (f) => (f && f.medidas && f.medidas.dh) || '';
const oDe = (w, h) => fotosVivo.orientacao(w, h);
const usoDe = (funcao, nicho) => (FORA_DA_GALERIA.includes(funcao) ? 'nao_usar' : ((USO_DA_FUNCAO[nicho] || USO_DA_FUNCAO.padrao)[funcao] || 'galeria'));

/**
 * A pontuação de uma foto autorizada para a abertura (ou -1: não serve). Pede pelo menos 1000 px de largura, nota 6,
 * deitada ou quase quadrada (em pé não serve no computador) e uma função que cabe na abertura.
 */
function pontuarCapa(f, nicho) {
  if (!f || ['nenhuma', 'marca', 'localizacao'].includes(f.funcao) || f.categoria === 'logotipo') return -1;
  const nota = notaDe(f);
  const o = oDe(f.w, f.h);
  if (!(f.w >= CAPA_MIN.largura) || nota < CAPA_MIN.nota || o === 'v') return -1;
  let p = nota * 10;
  p += f.w >= 1600 ? 12 : f.w >= 1200 ? 8 : 0;
  p += o === 'h' ? 10 : 2;
  p += (CAPA_POR_NICHO[nicho] || CAPA_POR_NICHO.padrao)[f.categoria] || 0;
  if (f.funcao === 'abertura') p += 40;
  p -= 12 * (f.problemas || []).length;
  return p;
}

/**
 * A lista de fotos de um site novo. reais: as fotos aprovadas da empresa (fotosReais.aprovadas); google: as escolhidas
 * da lista ao vivo ([{ j, w, h, o, daEmpresa }], previa.escolherFotos). Devolve:
 * { fotos (o que o site guarda), dados (para o motor e a IA: { o, w, h, daEmpresa, real, luz, dh, ... }), capa (1 a n ou
 * 0), itens ([{ n, uso, alt }]), reais (quantas autorizadas), google (quantas do Google) }.
 */
function escolher(lead, { reais = [], google = [] } = {}) {
  const nicho = lead && lead.segment;
  const nome = regras.nomeCurto(lead && lead.name);
  // 1. As autorizadas: sem "Não usar no site", sem as quase iguais (fica a de melhor nota)
  const candidatas = (Array.isArray(reais) ? reais : [])
    .filter(f => f && f.id && f.w > 0 && f.h > 0 && f.funcao !== 'nenhuma')
    .sort((a, b) => notaDe(b) - notaDe(a) || b.w - a.w);
  const unicas = [];
  for (const f of candidatas) {
    const dh = dhDe(f);
    if (dh && unicas.some(u => dhDe(u) && distancia(dhDe(u), dh) <= QUASE_IGUAIS)) continue;
    unicas.push(f);
  }
  // 2. A capa entre as autorizadas; a lista na ordem dos papéis (a capa primeiro)
  let capaReal = null;
  let melhor = -1;
  for (const f of unicas) {
    const p = pontuarCapa(f, nicho);
    if (p > melhor) { melhor = p; capaReal = f; }
  }
  const posicao = (f) => (f === capaReal ? -1 : ORDEM.indexOf(f.funcao) >= 0 ? ORDEM.indexOf(f.funcao) : ORDEM.indexOf('galeria'));
  const autorizadas = unicas.slice().sort((a, b) => posicao(a) - posicao(b) || notaDe(b) - notaDe(a)).slice(0, MAX_REAIS);
  // 3. As do Google: com fotos importadas do Perfil da Empresa, as publicadas pela empresa no Google ficam de fora
  const temPerfil = autorizadas.some(f => f.origem === 'gbp');
  const vagas = Math.max(0, Math.min(MAX_GOOGLE, MAX_TOTAL - autorizadas.length));
  const doGoogle = (Array.isArray(google) ? google : []).filter(g => g && !(temPerfil && g.daEmpresa)).slice(0, vagas);

  const fotos = [
    ...autorizadas.map(f => ({
      real: f.id, papel: f.funcao, o: oDe(f.w, f.h), w: f.w, h: f.h,
      luz: f.medidas && Number.isFinite(f.medidas.luz) ? f.medidas.luz : fotosVivo.LUZ_DESCONHECIDA,
      ...(dhDe(f) ? { dh: dhDe(f) } : {}),
      lc: ladoCalmoDe(f), ...focoDe(f),
      ...(pontuarCapa(f, nicho) >= 0 ? { serveCapa: true } : {})
    })),
    ...doGoogle.map(g => ({ i: g.j, o: g.o }))
  ];
  const dados = [
    ...autorizadas.map((f, k) => ({
      o: fotos[k].o, w: f.w, h: f.h, daEmpresa: true, real: true, luz: fotos[k].luz, ...(fotos[k].dh ? { dh: fotos[k].dh } : {}),
      categoria: f.categoria, funcao: f.funcao, alt: f.alt || '', ve: ((f.analise && f.analise.ve) || []).slice(0, 8),
      resumo: (f.analise && f.analise.resumo) || '', ladoCalmo: (f.analise && f.analise.ladoCalmo) || 'nenhum',
      pessoas: Boolean(f.analise && f.analise.pessoas && f.analise.pessoas.rostos > 0)
    })),
    ...doGoogle.map(g => ({ o: g.o, w: g.w, h: g.h, daEmpresa: Boolean(g.daEmpresa), real: false }))
  ];
  const nR = autorizadas.length;
  let capa = capaReal && autorizadas.includes(capaReal) ? autorizadas.indexOf(capaReal) + 1 : 0;
  if (!capa) {
    const k = fotosVivo.capaPelaRegra(dados.slice(nR));
    capa = k ? nR + k : 0;
  }
  const itens = fotos.map((f, k) => (f.real
    ? { n: k + 1, uso: usoDe(f.papel, nicho), alt: String(autorizadas[k].alt || '').slice(0, 125) }
    : { n: k + 1, uso: fotosVivo.pareceArte(dados[k]) ? 'nao_usar' : 'galeria', alt: fotosVivo.altNeutro(k + 1, nome) }));
  // A capa nunca fica fora da página (a fachada ou o logotipo não vão para a abertura: pontuarCapa já tira)
  if (capa && itens[capa - 1].uso === 'nao_usar') itens[capa - 1].uso = 'galeria';
  return { fotos, dados, capa, itens, reais: nR, google: doGoogle.length, coresMarca: coresDaMarca(candidatas) };
}

/**
 * Depois da IA: a capa e o lugar de cada foto pela escolha. A IA só pode preferir a abertura sem foto (capa 0); sem
 * capa, a abertura fica tipográfica. Devolve o projeto novo (o de entrada não muda).
 */
function naRegra(projeto, escolha) {
  if (!projeto || !projeto.direcao || !escolha) return projeto;
  const d = projeto.direcao;
  const capa = d.capa ? escolha.capa : 0;
  // O foco da capa: o da análise da foto autorizada (o ponto de foco, na classe mais próxima); a do Google, o centro
  // (a IA não vê essa foto)
  const direcao = { ...d, capa, foco: capa ? focoDaCapa(escolha.fotos[capa - 1]) : (d.foco || 'centro'), fotos: escolha.itens.map(i => ({ ...i })) };
  if (!capa && direcao.abertura && direcao.abertura !== 'tipografica') direcao.abertura = 'tipografica';
  return { ...projeto, direcao };
}

/** A classe de foco (centro, topo, baixo, esquerda ou direita) mais perto do ponto de foco da foto autorizada. */
function focoDaCapa(f) {
  if (!f || !f.real || !Number.isFinite(f.fx) || !Number.isFinite(f.fy)) return 'centro';
  const dx = f.fx - 50;
  const dy = f.fy - 50;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 15) return 'centro';
  return Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'topo' : 'baixo') : (dx < 0 ? 'esquerda' : 'direita');
}

/**
 * O que se vê em cada foto autorizada do site (a análise da foto: src/fotos-reais.js), na numeração do site, para o
 * avaliador e o corretor conferirem se o texto combina com a foto e se nada foi inventado a partir dela. Só as
 * aprovadas agora (a foto desaprovada sai da página). Devolve [{ n, papel, resumo, ve }].
 */
function oQueSeVe(lead) {
  const fotos = (lead && lead.previa && Array.isArray(lead.previa.fotos)) ? lead.previa.fotos : [];
  if (!fotos.some(f => f && f.real)) return [];
  const porId = new Map(require('../../fotos-reais').aprovadas(lead).map(f => [f.id, f]));
  const out = [];
  fotos.forEach((f, k) => {
    const a = f && f.real && porId.has(f.real) ? porId.get(f.real).analise || {} : null;
    if (a) out.push({ n: k + 1, papel: f.papel || 'galeria', resumo: String(a.resumo || ''), ve: (Array.isArray(a.ve) ? a.ve : []).slice(0, 8) });
  });
  return out;
}

/** O texto de oQueSeVe para os pedidos ('' sem nenhuma autorizada). */
function textoDoQueSeVe(lista) {
  return (lista || []).map(x => {
    const ve = x.ve.length ? ` O que se vê: ${x.ve.map(v => `${v.item}${v.confianca === 'baixa' ? ' (talvez)' : ''}`).join(', ')}.` : '';
    const resumo = x.resumo.trim().replace(/[.!?…;:,\s]+$/, '');
    return `- Foto ${x.n} (${FUNCAO_TXT(x.papel)})${resumo ? `: ${resumo}.` : ''}${ve}`;
  }).join('\n');
}

const ORIENTACAO_TXT = { h: 'deitada', v: 'em pé', q: 'quase quadrada' };
const FUNCAO_TXT = (f) => R.FUNCOES[f] || 'Galeria';

/**
 * O que a IA recebe sobre as fotos de um site novo (as autorizadas vão antes, como imagens numeradas). campos: os
 * nomes dos campos no pedido ({ capa, itens, abertura }).
 */
function textoParaIA(escolha, lead, { capa: campoCapa = 'fotos.capa', itens: campoItens = 'fotos.itens', abertura = 'a primeira dobra "tipografica"' } = {}) {
  const nome = regras.nomeCurto(lead && lead.name);
  const { dados, reais: nR } = escolha;
  if (!dados.length) {
    return `Nenhuma foto da empresa: ${campoCapa} 0 e ${campoItens} vazia. O site não usa imagens ilustrativas nem fotos de banco: escolha ${abertura}, e as seções ficam com tipografia, ícones e cor.`;
  }
  const partes = [];
  if (nR) {
    const linhas = dados.slice(0, nR).map((f, k) => {
      const ve = f.ve.length ? ` O que se vê: ${f.ve.map(v => `${v.item}${v.confianca === 'baixa' ? ' (talvez)' : ''}`).join(', ')}.` : '';
      return `- Foto ${k + 1} (${FUNCAO_TXT(f.funcao)}; ${R.CATEGORIAS[f.categoria] || 'outra'}; ${ORIENTACAO_TXT[f.o] || 'deitada'}, ${f.w}x${f.h} px)${f.resumo ? `: ${String(f.resumo).trim().replace(/[.!?…;:,\s]+$/, '')}.` : ''}${ve}`;
    });
    partes.push(`Fotos autorizadas pela empresa (${nR}), nas imagens numeradas antes deste texto:\n${linhas.join('\n')}`);
    partes.push('Estas você vê. O texto de uma seção com foto fala só do que se vê nela e dos fatos da ficha. Não invente serviços, características, equipamentos, prêmios ou benefícios a partir de uma foto, e não diga quem são as pessoas das fotos.');
  }
  const nG = dados.length - nR;
  if (nG) {
    const lista = dados.slice(nR).map((f, j) => `Foto ${nR + j + 1} (${f.daEmpresa ? 'publicada pela empresa' : 'publicada por cliente'}, ${ORIENTACAO_TXT[f.o] || 'deitada'}, ${f.w}x${f.h} px)`).join('; ');
    partes.push(`Fotos da empresa no Google (${nG}): ${lista}. Você não vê estas fotos: pela regra do Google, nenhuma IA pode analisar essas fotos. Elas aparecem no site ao vivo, com o crédito de quem publicou, e nunca com texto por cima. Não descreva essas fotos e não escreva nenhum texto a partir delas: o título e o texto da galeria falam só do que se vê nas autorizadas ou ficam neutros (por exemplo, "Fotos" ou "No Google Maps").`);
  }
  partes.push(escolha.capa
    ? `A capa é a Foto ${escolha.capa}${escolha.capa <= nR ? ' (autorizada)' : ' (do Google: a primeira dobra mostra a foto ao lado do texto, nunca com texto por cima)'}: o sistema escolhe a melhor. Use ${campoCapa} ${escolha.capa}, ou 0 se preferir ${abertura}.`
    : `Nenhuma foto serve de capa: use ${campoCapa} 0 e ${abertura}.`);
  partes.push(`Em ${campoItens}, para cada foto: o número, o uso e o texto alternativo. O sistema põe cada foto no lugar dela (o uso que você mandar é trocado pelo da escolha) e usa o texto alternativo de cada foto autorizada; para as do Google, "Foto N de ${nome}".`);
  if ((escolha.coresMarca || []).length) partes.push(`Cores do logotipo da empresa: ${escolha.coresMarca.join(', ')}. A paleta parte delas (a cor da marca vem do logotipo); o sistema confere o contraste.`);
  partes.push('O site não usa imagens ilustrativas nem fotos de banco: onde faltar foto, a seção fica com tipografia, ícones e cor.');
  return partes.join('\n');
}

/** As cores do logotipo (a análise da foto do logotipo), para a paleta partir delas: ['#rrggbb', ...] (até 3). */
function coresDaMarca(reais) {
  const logo = (Array.isArray(reais) ? reais : []).find(f => f && (f.funcao === 'marca' || f.categoria === 'logotipo') && f.analise && (f.analise.coresMarca || []).length);
  return logo ? logo.analise.coresMarca.filter(c => /^#[0-9a-f]{6}$/i.test(String(c))).slice(0, 3) : [];
}

module.exports = { escolher, naRegra, textoParaIA, pontuarCapa, coresDaMarca, usoDe, focoDaCapa, oQueSeVe, textoDoQueSeVe, MAX_REAIS, MAX_TOTAL, MAX_GOOGLE, CAPA_MIN, FORA_DA_GALERIA };
