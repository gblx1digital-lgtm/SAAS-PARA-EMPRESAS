/**
 * Pizzarias fictícias no motor novo, uma por direção (a conferência visual, a trava das páginas e os testes): o lead
 * de exemplo de test/fixtures/sites.js com o nome trocado, fotos de mentira (deitadas e em pé, com assinaturas bem
 * diferentes) e um DNA escolhido à mão, de perfis bem diferentes (de nenhuma foto a 9 fotos, com e sem delivery). O
 * plano de cada uma é o que a IA pediria; a conferência do plano troca o que não cabe nas fotos dela (está nos testes).
 * leadDe(caso, { agora }): o lead pronto (projeto.criativo e a direção de hoje preenchida), com o slug próprio.
 */
const crypto = require('crypto');
const D = require('../../src/site/criativo/dna');
const A = require('../../src/site/criativo/pizzaria');
const pj = require('../../src/site/projeto');
const fx = require('./sites');
const copia = (o) => JSON.parse(JSON.stringify(o));

const P = (lista) => lista.map(([secao, desenho, tom]) => ({ secao, desenho, tom: tom || '' }));
// fotos: o formato de cada foto ('d' deitada, 'p' em pé); usos: o uso que a IA daria a cada uma; semDelivery: a
// pizzaria só tem retirada e salão (o pedido não pergunta o endereço)
const CASOS = [
  { id: 'artesanal-dividida', nome: 'Forno da Nonna', fotos: 'dpdpdpd', usos: ['galeria', 'galeria', 'sobre', 'galeria', 'galeria', 'galeria', 'galeria'],
    bruto: { direcao: 'artesanal', primeira_dobra: 'dividida', cabecalho: 'centralizado', barra_celular: 'dupla', titulos: 'sublinhado', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'onda', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'suaves', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'quente', foto_enquadramento: 'detalhe',
      elementos: ['textura', 'sublinhado'], modo: 'claro',
      plano: P([['cardapio', 'lista'], ['como', 'numerado'], ['sobre', 'lado'], ['galeria', 'grade'], ['pedido', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'dividido'], ['final', 'foto'], ['rodape', 'colunas']]) } },
  { id: 'urbana-letreiro', nome: 'Fatia Norte Pizza Bar', fotos: 'pdpdpd', usos: ['galeria', 'galeria', 'galeria', 'sobre', 'galeria', 'galeria'],
    bruto: { direcao: 'urbana', primeira_dobra: 'letreiro', cabecalho: 'barra', barra_celular: 'pilula', titulos: 'gigante', botao_forma: 'reto', botao_preenchimento: 'solido', botao_caixa: 'alta',
      separador: 'diagonal', ritmo: 'contraste', respiro: 'medio', grade: 'larga', cantos: 'retos', movimento: 'deslizar', intensidade: 'media', foto_tratamento: 'contraste', foto_enquadramento: 'fechado',
      elementos: ['diagonais', 'numerais'], modo: 'escuro',
      plano: P([['cardapio', 'mosaico'], ['faixa_pedido', 'convite'], ['galeria', 'tira'], ['como', 'faixa'], ['sobre', 'tipografico'], ['pedido', 'tipografico'], ['localizacao', 'ponta'], ['duvidas', 'cartoes'], ['final', 'faixa_cor'], ['rodape', 'gigante']]) } },
  { id: 'imersiva-ponta', nome: 'Brasa Viva Pizzeria', fotos: 'ddpdpddp', usos: ['galeria', 'galeria', 'galeria', 'sobre', 'galeria', 'galeria', 'galeria', 'galeria'],
    bruto: { direcao: 'imersiva', primeira_dobra: 'ponta', cabecalho: 'transparente', barra_celular: 'dupla', titulos: 'centralizado', botao_forma: 'reto', botao_preenchimento: 'contorno', botao_caixa: 'alta',
      separador: 'nenhum', ritmo: 'contraste', respiro: 'amplo', grade: 'larga', cantos: 'retos', movimento: 'revelar', intensidade: 'media', foto_tratamento: 'quente', foto_enquadramento: 'amplo',
      elementos: ['linhas', 'molduras'], modo: 'escuro',
      plano: P([['sobre', 'faixa'], ['cardapio', 'carrossel'], ['galeria', 'mosaico'], ['pedido', 'dividido'], ['como', 'cartoes'], ['localizacao', 'cartao'], ['duvidas', 'acordeao'], ['final', 'foto'], ['rodape', 'escuro']]) } },
  { id: 'minimalista-tipografica', nome: 'Pizza & Massa', fotos: '', usos: [], semDelivery: true,
    bruto: { direcao: 'minimalista', primeira_dobra: 'tipografica', cabecalho: 'minimo', barra_celular: 'botao', titulos: 'simples', botao_forma: 'reto', botao_preenchimento: 'sublinhado', botao_caixa: 'normal',
      separador: 'nenhum', ritmo: 'continuo', respiro: 'amplo', grade: 'centrada', cantos: 'retos', movimento: 'nenhum', intensidade: 'baixa', foto_tratamento: 'natural', foto_enquadramento: 'amplo',
      elementos: ['linhas'], modo: 'claro',
      plano: P([['cardapio', 'tabela'], ['pedido', 'cartao'], ['como', 'linha_tempo'], ['sobre', 'tipografico'], ['duvidas', 'colunas'], ['localizacao', 'compacta'], ['final', 'tipografico'], ['rodape', 'claro']]) } },
  { id: 'classica-moldura', nome: 'Cantina São Gennaro', fotos: 'pdpd', usos: ['galeria', 'sobre', 'galeria', 'galeria'],
    bruto: { direcao: 'classica', primeira_dobra: 'moldura', cabecalho: 'faixa_info', barra_celular: 'icones', titulos: 'centralizado', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'suaves', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'quente', foto_enquadramento: 'retrato',
      elementos: ['molduras', 'selos'], modo: 'claro',
      plano: P([['cardapio', 'abas'], ['sobre', 'valores'], ['como', 'numerado'], ['pedido', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'foto'], ['rodape', 'colunas']]) } },
  { id: 'moderna-colagem', nome: 'Pizzaria Giro Rápido', fotos: 'pdpdpdpdd', usos: ['galeria', 'galeria', 'galeria', 'galeria', 'sobre', 'galeria', 'galeria', 'galeria', 'galeria'],
    bruto: { direcao: 'moderna', primeira_dobra: 'colagem', cabecalho: 'flutuante', barra_celular: 'dupla', titulos: 'numerado', botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'curva', ritmo: 'blocos', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos', movimento: 'escala', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado',
      elementos: ['geometricas', 'selos'], modo: 'colorido',
      plano: P([['cardapio', 'cartoes'], ['como', 'cartoes'], ['pedido', 'dividido'], ['galeria', 'carrossel'], ['sobre', 'colagem'], ['duvidas', 'cartoes'], ['localizacao', 'dividido'], ['final', 'dividido'], ['rodape', 'escuro']]) } },
  { id: 'organica-arco', nome: 'Raízes Pizza de Fermentação Natural', fotos: 'dpdp', usos: ['galeria', 'galeria', 'sobre', 'galeria'], semDelivery: true,
    bruto: { direcao: 'organica', primeira_dobra: 'arco', cabecalho: 'barra', barra_celular: 'pilula', titulos: 'lateral', botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'onda', ritmo: 'alternado', respiro: 'amplo', grade: 'assimetrica', cantos: 'redondos', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'suave', foto_enquadramento: 'detalhe',
      elementos: ['organicas', 'textura'], modo: 'claro',
      plano: P([['sobre', 'manifesto'], ['como', 'linha_tempo'], ['cardapio', 'destaque'], ['pedido', 'cartao'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'cartao'], ['rodape', 'claro']]) } },
  { id: 'editorial-revista', nome: 'Il Forno di Quartiere', fotos: 'ddpdp', usos: ['galeria', 'galeria', 'galeria', 'sobre', 'galeria'],
    bruto: { direcao: 'editorial', primeira_dobra: 'revista', cabecalho: 'transparente', barra_celular: 'botao', titulos: 'lateral', botao_forma: 'reto', botao_preenchimento: 'sublinhado', botao_caixa: 'alta',
      separador: 'linha', ritmo: 'continuo', respiro: 'amplo', grade: 'assimetrica', cantos: 'retos', movimento: 'revelar', intensidade: 'baixa', foto_tratamento: 'pb', foto_enquadramento: 'amplo',
      elementos: ['linhas', 'numerais'], modo: 'claro',
      plano: P([['sobre', 'manifesto'], ['cardapio', 'indice'], ['como', 'numerado'], ['galeria', 'tira'], ['duvidas', 'indice'], ['pedido', 'tipografico'], ['localizacao', 'dividido'], ['final', 'tipografico'], ['rodape', 'gigante']]) } }
];

/** As fotos preparadas de mentira de um caso (assinaturas bem diferentes; luz variada; metade da própria empresa). */
function fotosDe(caso) {
  return [...caso.fotos].map((fmt, k) => {
    const dh = crypto.createHash('sha256').update(`${caso.id}-pz-${k}`).digest('hex').slice(0, 16);
    return { i: k, name: `places/x/photos/pz-${caso.id}-${k + 1}`, autor: `Cliente ${String.fromCharCode(65 + (k % 4))}.`, daEmpresa: k % 2 === 0, w: fmt === 'd' ? 1600 : 1200, h: fmt === 'd' ? 1067 : 1600, luz: [0.25, 0.55, 0.8][k % 3], dh };
  });
}

/** O lead de um caso, pronto (projeto.criativo e a direção de hoje preenchida), com o slug próprio. */
function leadDe(caso, { agora = new Date() } = {}) {
  const lead = copia(fx.PIZZARIA);
  lead.id = `pz3-${caso.id}`;
  lead.name = caso.nome;
  if (caso.semDelivery) lead.services = lead.services.map(s => (s.label === 'Delivery' ? { ...s, value: false } : s));
  const fotos = fotosDe(caso);
  lead.photos = fotos.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  const slug = `${caso.id}-pz3teste`;
  const projeto = copia(fx.PROJETO_PIZZARIA);
  projeto.textos = JSON.parse(JSON.stringify(projeto.textos).split('Pizzaria Dom Bastião').join(caso.nome).split('Dom Bastião').join(caso.nome));
  if (caso.semDelivery) {
    projeto.textos.abertura.subtitulo = 'Retirada no balcão ou salão na Vila Mariana. Monte o pedido aqui e mande direto pelo WhatsApp.';
    projeto.textos.beneficios.itens = projeto.textos.beneficios.itens.map(b => (b.icone === 'moto' ? { icone: 'sacola', titulo: 'Retirada no balcão', texto: 'Peça antes e passe para retirar no balcão.' } : b));
    projeto.textos.passos.itens[2] = { titulo: 'Retire no balcão', texto: 'A pizzaria confirma e você passa para retirar no balcão.' };
    projeto.textos.perguntas.itens[0] = { pergunta: 'Dá para retirar no balcão?', resposta: 'Sim. Faça o pedido aqui no site ou pelo WhatsApp e passe para retirar no balcão.' };
    projeto.textos.seo.descricao = 'Pizza de massa fininha no forno a lenha, na Vila Mariana. Veja o cardápio e peça pelo WhatsApp para retirar no balcão.';
    projeto.textos.sobre.texto = `A ${caso.nome} fica na Vila Mariana, com salão e forno a lenha à vista. Dá para retirar no balcão ou comer no salão, ao lado do forno.`;
    projeto.textos.formulario.texto = 'Escreva os sabores e passe para retirar no balcão. A mensagem vai pronta para o WhatsApp.';
  }
  projeto.direcao.abertura = fotos.length ? 'dividida' : 'tipografica';
  projeto.direcao.capa = fotos.length ? 1 : 0;
  projeto.direcao.fotos = fotos.map((f, k) => ({ n: k + 1, uso: caso.usos[k] || 'galeria', alt: `Foto ${k + 1} da ${caso.nome}` }));
  const p = pj.conferir(projeto, lead, { totalFotos: fotos.length }).projeto;
  const dia = 86400000;
  lead.previa = { versao: 2, slug, projeto: p, fotos, criadaEm: new Date(agora.getTime() - dia).toISOString(), expiraEm: new Date(agora.getTime() + 20 * dia).toISOString() };
  const fatos = A.fatos(lead);
  const { dna, trocas } = D.normalizar(copia(caso.bruto), { nicho: 'pizzaria', adaptador: A, fatos, chave: slug, origem: 'teste' });
  p.criativo = dna;
  const d = p.direcao;
  Object.assign(p.direcao, D.paraDirecao(dna, 'pizzaria', { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }));
  const r = A.estrutura(lead, { fatosDaClinica: fatos });
  p.criativo = r.criativo;
  return { lead, trocas: [...trocas, ...r.trocas], slug, fatos };
}

module.exports = { CASOS, leadDe, fotosDe };
