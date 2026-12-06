/**
 * Barbearias fictícias no motor novo, uma por direção (a conferência visual, a trava das páginas e os testes): o lead
 * de exemplo de test/fixtures/sites.js com o nome trocado, fotos de mentira (deitadas e em pé, com assinaturas bem
 * diferentes) e um DNA escolhido à mão, de perfis bem diferentes (de nenhuma foto a 9 fotos). O plano de cada uma é o
 * que a IA pediria; a conferência do plano troca o que não cabe nas fotos dela (está nos testes).
 * leadDe(caso, { agora }): o lead pronto (projeto.criativo e a direção de hoje preenchida), com o slug próprio.
 */
const crypto = require('crypto');
const D = require('../../src/site/criativo/dna');
const A = require('../../src/site/criativo/barbearia');
const pj = require('../../src/site/projeto');
const fx = require('./sites');
const copia = (o) => JSON.parse(JSON.stringify(o));

const P = (lista) => lista.map(([secao, desenho, tom]) => ({ secao, desenho, tom: tom || '' }));
// fotos: o formato de cada foto ('d' deitada, 'p' em pé); usos: o uso que a IA daria a cada uma
const CASOS = [
  { id: 'classica-dividida', nome: 'Barbearia Dom Afonso', fotos: 'dpdpdpd', usos: ['ambiente', 'corte', 'sobre', 'corte', 'ambiente', 'corte', 'ambiente'],
    bruto: { direcao: 'classica', primeira_dobra: 'dividida', cabecalho: 'faixa_info', barra_celular: 'dupla', titulos: 'centralizado', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'suaves', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'quente', foto_enquadramento: 'retrato',
      elementos: ['molduras', 'numerais'], modo: 'claro',
      plano: P([['servicos', 'lista'], ['equipe', 'placas'], ['sobre', 'valores'], ['galeria', 'grade'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'dividido'], ['final', 'foto'], ['rodape', 'colunas']]) } },
  { id: 'urbana-colagem', nome: 'Navalha Norte', fotos: 'ppdpdpdpd', usos: ['corte', 'corte', 'ambiente', 'corte', 'ambiente', 'sobre', 'corte', 'ambiente', 'corte'],
    bruto: { direcao: 'urbana', primeira_dobra: 'colagem', cabecalho: 'barra', barra_celular: 'pilula', titulos: 'gigante', botao_forma: 'reto', botao_preenchimento: 'solido', botao_caixa: 'alta',
      separador: 'diagonal', ritmo: 'contraste', respiro: 'medio', grade: 'larga', cantos: 'retos', movimento: 'deslizar', intensidade: 'media', foto_tratamento: 'contraste', foto_enquadramento: 'fechado',
      elementos: ['diagonais', 'textura'], modo: 'escuro',
      plano: P([['servicos', 'mosaico'], ['agende', 'tipografico'], ['galeria', 'tira'], ['sobre', 'colagem'], ['equipe', 'retratos'], ['localizacao', 'ponta'], ['duvidas', 'cartoes'], ['final', 'faixa_cor'], ['rodape', 'gigante']]) } },
  { id: 'luxo-ponta', nome: 'Maison Barbier', fotos: 'ddpdpdpd', usos: ['ambiente', 'ambiente', 'corte', 'sobre', 'corte', 'ambiente', 'corte', 'ambiente'],
    bruto: { direcao: 'luxo', primeira_dobra: 'ponta', cabecalho: 'transparente', barra_celular: 'pilula', titulos: 'centralizado', botao_forma: 'reto', botao_preenchimento: 'contorno', botao_caixa: 'alta',
      separador: 'linha', ritmo: 'contraste', respiro: 'amplo', grade: 'centrada', cantos: 'retos', movimento: 'revelar', intensidade: 'baixa', foto_tratamento: 'quente', foto_enquadramento: 'amplo',
      elementos: ['linhas', 'numerais'], modo: 'escuro',
      plano: P([['sobre', 'manifesto'], ['servicos', 'indice'], ['galeria', 'mosaico'], ['equipe', 'lista'], ['agende', 'dividido'], ['duvidas', 'indice'], ['localizacao', 'dividido'], ['final', 'cartao'], ['rodape', 'gigante']]) } },
  { id: 'minimalista-tipografica', nome: 'Corte Simples', fotos: '', usos: [],
    bruto: { direcao: 'minimalista', primeira_dobra: 'tipografica', cabecalho: 'minimo', barra_celular: 'botao', titulos: 'simples', botao_forma: 'reto', botao_preenchimento: 'sublinhado', botao_caixa: 'normal',
      separador: 'nenhum', ritmo: 'continuo', respiro: 'amplo', grade: 'centrada', cantos: 'retos', movimento: 'nenhum', intensidade: 'baixa', foto_tratamento: 'natural', foto_enquadramento: 'amplo',
      elementos: ['linhas'], modo: 'claro',
      plano: P([['servicos', 'tabela'], ['sobre', 'tipografico'], ['agende', 'cartao'], ['equipe', 'lista'], ['duvidas', 'acordeao'], ['localizacao', 'compacta'], ['final', 'tipografico'], ['rodape', 'claro']]) } },
  { id: 'industrial-panoramica', nome: 'Oficina do Barbeiro', fotos: 'dpdddp', usos: ['ambiente', 'corte', 'ambiente', 'sobre', 'ambiente', 'corte'],
    bruto: { direcao: 'industrial', primeira_dobra: 'panoramica', cabecalho: 'barra', barra_celular: 'icones', titulos: 'numerado', botao_forma: 'reto', botao_preenchimento: 'solido', botao_caixa: 'alta',
      separador: 'nenhum', ritmo: 'blocos', respiro: 'compacto', grade: 'larga', cantos: 'retos', movimento: 'deslizar', intensidade: 'media', foto_tratamento: 'pb', foto_enquadramento: 'detalhe',
      elementos: ['grade', 'numerais'], modo: 'escuro',
      plano: P([['servicos', 'destaque'], ['galeria', 'tira'], ['equipe', 'horizontais'], ['agende', 'tipografico'], ['sobre', 'faixa'], ['localizacao', 'ponta'], ['duvidas', 'colunas'], ['final', 'foto'], ['rodape', 'gigante']]) } },
  { id: 'artesanal-moldura', nome: 'Barbearia do Bairro Velho', fotos: 'pdpd', usos: ['corte', 'ambiente', 'corte', 'sobre'],
    bruto: { direcao: 'artesanal', primeira_dobra: 'moldura', cabecalho: 'centralizado', barra_celular: 'dupla', titulos: 'sublinhado', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'onda', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'suaves', movimento: 'suave', intensidade: 'media', foto_tratamento: 'quente', foto_enquadramento: 'retrato',
      elementos: ['textura', 'sublinhado'], modo: 'claro',
      plano: P([['sobre', 'colagem'], ['servicos', 'cartoes'], ['agende', 'cartao'], ['equipe', 'placas'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'foto'], ['rodape', 'colunas']]) } },
  { id: 'moderna-assimetrica', nome: 'Studio Fade Club', fotos: 'pdpdp', usos: ['corte', 'ambiente', 'corte', 'sobre', 'corte'],
    bruto: { direcao: 'moderna', primeira_dobra: 'assimetrica', cabecalho: 'flutuante', barra_celular: 'dupla', titulos: 'numerado', botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'curva', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos', movimento: 'escala', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado',
      elementos: ['geometricas', 'selos'], modo: 'claro',
      plano: P([['servicos', 'abas'], ['faixa_agenda', 'convite'], ['sobre', 'lado'], ['galeria', 'carrossel'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'dividido'], ['rodape', 'escuro']]) } },
  { id: 'imersiva-cartao', nome: 'Black Razor Barbershop', fotos: 'dpd', usos: ['ambiente', 'corte', 'ambiente'],
    bruto: { direcao: 'imersiva', primeira_dobra: 'cartao', cabecalho: 'transparente', barra_celular: 'icones', titulos: 'gigante', botao_forma: 'reto', botao_preenchimento: 'contorno', botao_caixa: 'alta',
      separador: 'nenhum', ritmo: 'contraste', respiro: 'amplo', grade: 'larga', cantos: 'retos', movimento: 'revelar', intensidade: 'media', foto_tratamento: 'contraste', foto_enquadramento: 'fechado',
      elementos: ['linhas', 'molduras'], modo: 'escuro',
      plano: P([['servicos', 'carrossel'], ['sobre', 'faixa'], ['equipe', 'retratos'], ['agende', 'dividido'], ['localizacao', 'ponta'], ['final', 'foto'], ['rodape', 'escuro']]) } }
];

/** As fotos preparadas de mentira de um caso (assinaturas bem diferentes; luz variada; metade da própria empresa). */
function fotosDe(caso) {
  return [...caso.fotos].map((fmt, k) => {
    const dh = crypto.createHash('sha256').update(`${caso.id}-${k}`).digest('hex').slice(0, 16);
    return { i: k, name: `places/x/photos/${caso.id}-${k + 1}`, autor: `Cliente ${String.fromCharCode(65 + (k % 4))}.`, daEmpresa: k % 2 === 0, w: fmt === 'd' ? 1600 : 1200, h: fmt === 'd' ? 1067 : 1600, luz: [0.25, 0.55, 0.8][k % 3], dh };
  });
}

/** O lead de um caso, pronto (projeto.criativo e a direção de hoje preenchida), com o slug próprio. */
function leadDe(caso, { agora = new Date() } = {}) {
  const lead = copia(fx.BARBEARIA);
  lead.id = `bb3-${caso.id}`;
  lead.name = caso.nome;
  const fotos = fotosDe(caso);
  lead.photos = fotos.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  const slug = `${caso.id}-bb3teste`;
  const projeto = copia(fx.PROJETO_BARBEARIA);
  projeto.textos = JSON.parse(JSON.stringify(projeto.textos).split('Barbearia Seu Zeca').join(caso.nome));
  projeto.direcao.abertura = fotos.length ? 'dividida' : 'tipografica';
  projeto.direcao.capa = fotos.length ? 1 : 0;
  projeto.direcao.fotos = fotos.map((f, k) => ({ n: k + 1, uso: caso.usos[k] || 'ambiente', alt: `Foto ${k + 1} da ${caso.nome}` }));
  const p = pj.conferir(projeto, lead, { totalFotos: fotos.length }).projeto;
  const dia = 86400000;
  lead.previa = { versao: 2, slug, projeto: p, fotos, criadaEm: new Date(agora.getTime() - dia).toISOString(), expiraEm: new Date(agora.getTime() + 20 * dia).toISOString() };
  const fatos = A.fatos(lead);
  const { dna, trocas } = D.normalizar(copia(caso.bruto), { nicho: 'barbearia', adaptador: A, fatos, chave: slug, origem: 'teste' });
  p.criativo = dna;
  const d = p.direcao;
  Object.assign(p.direcao, D.paraDirecao(dna, 'barbearia', { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }));
  const r = A.estrutura(lead, { fatosDaClinica: fatos });
  p.criativo = r.criativo;
  return { lead, trocas: [...trocas, ...r.trocas], slug, fatos };
}

module.exports = { CASOS, leadDe, fotosDe };
