/**
 * Clínicas fictícias no motor novo, uma por direção (a conferência visual, a calibração da semelhança e os testes):
 * o plano de cada uma segue a jornada da direção (familias.js: NARRATIVA) com os ajustes que a IA faria pela clínica;
 * os leads das travas da odontologia (odontologia-arte.json) com um DNA escolhido à mão, de perfis bem diferentes.
 * Quatro delas têm um estilo exclusivo de exemplo (css: como a IA escreveria, passado pelo conferidor).
 * leadDe(caso): o lead pronto (projeto.criativo e projeto.arte), com o slug próprio.
 */
const D = require('../../src/site/criativo/dna');
const A = require('../../src/site/criativo/odontologia');
const ARTE = require('./odontologia-arte.json');
const copia = (o) => JSON.parse(JSON.stringify(o));

const P = (lista) => lista.map(([secao, desenho, tom]) => ({ secao, desenho, tom: tom || '' }));
const CASOS = [
  { id: 'luxo-ponta', base: 'moderna-google', nome: 'Atelier Odontológico Lumière',
    bruto: { direcao: 'luxo', primeira_dobra: 'ponta', cabecalho: 'transparente', barra_celular: 'pilula', titulos: 'centralizado', botao_forma: 'reto', botao_preenchimento: 'contorno', botao_caixa: 'alta',
      separador: 'linha', ritmo: 'contraste', respiro: 'amplo', grade: 'centrada', cantos: 'retos', movimento: 'revelar', intensidade: 'baixa', foto_tratamento: 'quente', foto_enquadramento: 'amplo',
      elementos: ['linhas', 'numerais'], modo: 'escuro',
      css: [
        '.c-rot{letter-spacing:.24em;text-transform:uppercase}',
        '.c-h2{letter-spacing:.01em}',
        '.c-ofi-n{font-variant-numeric:lining-nums;color:var(--c-acento)}',
        '.c-ofi-item{border-bottom:1px solid var(--c-linha);transition:border-color .3s ease}',
        '.c-ofi-item:hover{border-color:var(--c-acento)}',
        '.c-foto img{filter:saturate(.9) contrast(1.05)}',
        '@keyframes brilho{from{opacity:.86}to{opacity:1}}',
        '.c-valor-marca{animation:brilho .9s ease-out 1 both}'
      ].join('\n'),
      plano: P([['clinica', 'manifesto'], ['tratamentos', 'indice'], ['estrutura', 'tira'], ['equipe', 'retratos'], ['agende', 'tipografico'], ['momentos', 'numerado'], ['duvidas', 'colunas'], ['localizacao', 'ponta'], ['final', 'foto'], ['rodape', 'gigante']]) } },
  { id: 'moderna-dividida', base: 'sofisticada-banco', nome: 'Clínica Vértice Sorriso',
    bruto: { direcao: 'moderna', primeira_dobra: 'dividida', cabecalho: 'flutuante', barra_celular: 'dupla', titulos: 'numerado', botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'curva', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos', movimento: 'escala', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado',
      elementos: ['geometricas', 'selos'], modo: 'claro',
      plano: P([['tratamentos', 'cartoes'], ['momentos', 'linha_tempo'], ['agende', 'dividido'], ['clinica', 'lado'], ['equipe', 'horizontais'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'dividido'], ['rodape', 'colunas']]) } },
  { id: 'editorial-revista', base: 'sofisticada-editorial', nome: 'Odontologia Prado & Filhos',
    bruto: { direcao: 'editorial', primeira_dobra: 'revista', cabecalho: 'centralizado', barra_celular: 'botao', titulos: 'lateral', botao_forma: 'suave', botao_preenchimento: 'sublinhado', botao_caixa: 'normal',
      separador: 'nenhum', ritmo: 'continuo', respiro: 'amplo', grade: 'larga', cantos: 'retos', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'pb', foto_enquadramento: 'retrato',
      elementos: ['linhas', 'numerais'], modo: 'claro',
      css: [
        '.c-h2{text-wrap:balance;letter-spacing:-.01em}',
        '.c-rot{font-style:italic;letter-spacing:.06em}',
        '.c-item-tit{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:6px}',
        '.c-foto img{filter:grayscale(1) contrast(1.08)}',
        '.c-cab{border-top:2px solid var(--c-tinta);padding-top:18px}',
        '.c-link{text-underline-offset:4px}'
      ].join('\n'),
      plano: P([['clinica', 'colagem'], ['tratamentos', 'lista'], ['faixa_agenda', 'convite'], ['equipe', 'lista'], ['momentos', 'numerado'], ['estrutura', 'mosaico'], ['duvidas', 'indice'], ['agende', 'dividido'], ['localizacao', 'dividido'], ['final', 'tipografico'], ['rodape', 'claro']]) } },
  { id: 'tecnologica-assimetrica', base: 'multi-abas', nome: 'Núcleo Digital de Odontologia Integrada',
    bruto: { direcao: 'tecnologica', primeira_dobra: 'assimetrica', cabecalho: 'minimo', barra_celular: 'icones', titulos: 'simples', botao_forma: 'chanfrado', botao_preenchimento: 'solido', botao_caixa: 'alta',
      separador: 'diagonal', ritmo: 'blocos', respiro: 'compacto', grade: 'larga', cantos: 'retos', movimento: 'deslizar', intensidade: 'media', foto_tratamento: 'frio', foto_enquadramento: 'detalhe',
      elementos: ['grade', 'numerais'], modo: 'escuro',
      plano: P([['tratamentos', 'abas'], ['estrutura', 'grade'], ['momentos', 'linha_tempo'], ['clinica', 'valores'], ['equipe', 'lista'], ['agende', 'cartao'], ['duvidas', 'cartoes'], ['localizacao', 'compacta'], ['final', 'faixa_cor'], ['rodape', 'escuro']]) } },
  { id: 'urbana-letreiro', base: 'multi-mosaico', nome: 'Dente de Leão Odonto',
    bruto: { direcao: 'urbana', primeira_dobra: 'letreiro', cabecalho: 'barra', barra_celular: 'pilula', titulos: 'gigante', botao_forma: 'reto', botao_preenchimento: 'solido', botao_caixa: 'alta',
      separador: 'onda', ritmo: 'contraste', respiro: 'medio', grade: 'larga', cantos: 'retos', movimento: 'deslizar', intensidade: 'media', foto_tratamento: 'contraste', foto_enquadramento: 'fechado',
      elementos: ['diagonais', 'textura'], modo: 'colorido',
      css: [
        '.c-h2{letter-spacing:.01em}',
        '.c-sec .btn{box-shadow:4px 4px 0 var(--c-tinta);transition:transform .15s ease, box-shadow .15s ease}',
        '.c-sec .btn:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--c-tinta)}',
        '.c-foto img{filter:contrast(1.15) saturate(1.1)}',
        '.c-item-tit{letter-spacing:.04em}'
      ].join('\n'),
      plano: P([['tratamentos', 'mosaico'], ['agende', 'tipografico'], ['estrutura', 'carrossel'], ['clinica', 'tipografico'], ['momentos', 'faixa'], ['equipe', 'horizontais'], ['final', 'cartao'], ['rodape', 'gigante']]) } },
  { id: 'humanizada-arco', base: 'familiar-banco', nome: 'Espaço Sorrir Junto',
    bruto: { direcao: 'humanizada', primeira_dobra: 'arco', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'sublinhado', botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'sobreposicao', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'redondos', movimento: 'suave', intensidade: 'media', foto_tratamento: 'quente', foto_enquadramento: 'amplo',
      elementos: ['organicas', 'sublinhado'], modo: 'claro',
      css: [
        '.c-car-item{border-radius:28px;box-shadow:0 10px 30px rgba(0,0,0,.06);transition:transform .3s ease}',
        '.c-car-item:hover{transform:translateY(-4px)}',
        '.c-membro-foto img{border-radius:999px}',
        '.c-h2{text-wrap:balance}',
        '.c-foto img{filter:saturate(1.05) brightness(1.03)}'
      ].join('\n'),
      plano: P([['momentos', 'cartoes'], ['tratamentos', 'carrossel'], ['equipe', 'retratos'], ['clinica', 'faixa'], ['agende', 'cartao'], ['duvidas', 'cartoes'], ['localizacao', 'cartao'], ['final', 'foto'], ['rodape', 'claro']]) } },
  { id: 'minimalista-tipografica', base: 'dentista-manifesto', nome: 'Dra. Marina Lopes',
    bruto: { direcao: 'minimalista', primeira_dobra: 'tipografica', cabecalho: 'minimo', barra_celular: 'botao', titulos: 'simples', botao_forma: 'reto', botao_preenchimento: 'sublinhado', botao_caixa: 'normal',
      separador: 'nenhum', ritmo: 'continuo', respiro: 'amplo', grade: 'centrada', cantos: 'retos', movimento: 'nenhum', intensidade: 'baixa', foto_tratamento: 'natural', foto_enquadramento: 'amplo',
      elementos: ['linhas'], modo: 'claro',
      plano: P([['tratamentos', 'tabela'], ['clinica', 'tipografico'], ['agende', 'tipografico'], ['momentos', 'numerado'], ['duvidas', 'indice'], ['localizacao', 'compacta'], ['final', 'tipografico'], ['rodape', 'claro']]) } },
  { id: 'classica-moldura', base: 'altopadrao-uma-foto', nome: 'Consultório Odontológico Santa Clara',
    bruto: { direcao: 'classica', primeira_dobra: 'moldura', cabecalho: 'faixa_info', barra_celular: 'dupla', titulos: 'centralizado', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'suaves', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'quente', foto_enquadramento: 'retrato',
      elementos: ['molduras', 'numerais'], modo: 'claro',
      plano: P([['tratamentos', 'destaque'], ['equipe', 'placas'], ['clinica', 'valores'], ['momentos', 'linha_tempo'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'dividido'], ['final', 'dividido'], ['rodape', 'colunas']]) } },
  { id: 'organica-colagem', base: 'familiar-organica', nome: 'Raiz Odontologia Familiar',
    bruto: { direcao: 'organica', primeira_dobra: 'colagem', cabecalho: 'centralizado', barra_celular: 'pilula', titulos: 'sublinhado', botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'onda', ritmo: 'alternado', respiro: 'medio', grade: 'centrada', cantos: 'redondos', movimento: 'suave', intensidade: 'media', foto_tratamento: 'quente', foto_enquadramento: 'amplo',
      elementos: ['organicas', 'textura'], modo: 'claro',
      plano: P([['clinica', 'colagem'], ['momentos', 'linha_tempo'], ['tratamentos', 'cartoes'], ['estrutura', 'mosaico'], ['equipe', 'retratos'], ['agende', 'cartao'], ['duvidas', 'acordeao'], ['localizacao', 'ponta'], ['final', 'foto'], ['rodape', 'claro']]) } },
  { id: 'imersiva-cartao', base: 'altopadrao-imersiva', nome: 'Noir Estética Dental',
    bruto: { direcao: 'imersiva', primeira_dobra: 'cartao', cabecalho: 'transparente', barra_celular: 'icones', titulos: 'gigante', botao_forma: 'reto', botao_preenchimento: 'contorno', botao_caixa: 'alta',
      separador: 'nenhum', ritmo: 'contraste', respiro: 'amplo', grade: 'larga', cantos: 'retos', movimento: 'revelar', intensidade: 'media', foto_tratamento: 'contraste', foto_enquadramento: 'fechado',
      elementos: ['linhas', 'molduras'], modo: 'escuro',
      plano: P([['clinica', 'faixa'], ['tratamentos', 'carrossel'], ['equipe', 'retratos'], ['momentos', 'cartoes'], ['agende', 'dividido'], ['localizacao', 'ponta'], ['duvidas', 'acordeao'], ['final', 'cartao'], ['rodape', 'escuro']]) } },
  { id: 'fotografica-panoramica', base: 'especializada-faixa', nome: 'Clínica Horizonte Azul',
    bruto: { direcao: 'fotografica', primeira_dobra: 'panoramica', cabecalho: 'barra', barra_celular: 'botao', titulos: 'lateral', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'nenhum', ritmo: 'continuo', respiro: 'medio', grade: 'larga', cantos: 'suaves', movimento: 'suave', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'amplo',
      elementos: ['molduras'], modo: 'claro',
      plano: P([['estrutura', 'mosaico'], ['tratamentos', 'cartoes'], ['clinica', 'faixa'], ['equipe', 'retratos'], ['momentos', 'faixa'], ['agende', 'dividido'], ['localizacao', 'ponta'], ['duvidas', 'colunas'], ['final', 'foto'], ['rodape', 'claro']]) } },
  { id: 'institucional-assimetrica', base: 'infantil-carrossel', nome: 'Instituto de Odontologia Pinheiros',
    bruto: { direcao: 'institucional', primeira_dobra: 'assimetrica', cabecalho: 'faixa_info', barra_celular: 'dupla', titulos: 'numerado', botao_forma: 'suave', botao_preenchimento: 'solido', botao_caixa: 'normal',
      separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'suaves', movimento: 'suave', intensidade: 'baixa', foto_tratamento: 'frio', foto_enquadramento: 'amplo',
      elementos: ['linhas', 'numerais'], modo: 'claro',
      plano: P([['tratamentos', 'abas'], ['equipe', 'placas'], ['clinica', 'valores'], ['duvidas', 'colunas'], ['momentos', 'numerado'], ['agende', 'destaque'], ['localizacao', 'dividido'], ['final', 'dividido'], ['rodape', 'colunas']]) } }
];

/** O lead de um caso, pronto (projeto.criativo e projeto.arte), com o slug próprio. */
function leadDe(caso) {
  const base = ARTE.casos.find(x => x.rotulo === caso.base);
  const lead = JSON.parse(JSON.stringify(base.lead).replace(/Clínica Sorriso Leve|Sorriso Leve/g, caso.nome));
  lead.id = `v3-${caso.id}`;
  lead.name = caso.nome;
  const slug = `${caso.id}-v3teste`;
  lead.previa.slug = slug;
  lead.previa.criadaEm = new Date(Date.now() - 86400000).toISOString();
  lead.previa.expiraEm = new Date(Date.now() + 20 * 86400000).toISOString();
  const projeto = lead.previa.projeto;
  delete projeto.arte;
  const fatos = A.fatos(lead);
  const ctx = { nicho: 'odontologia', adaptador: A, fatos, chave: slug, origem: 'teste' };
  const { dna, trocas } = D.normalizar(copia(caso.bruto), ctx);
  projeto.criativo = dna;
  const d = projeto.direcao;
  Object.assign(projeto.direcao, D.paraDirecao(dna, 'odontologia', { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }));
  const r = A.estrutura(lead, { fatosDaClinica: fatos });
  projeto.arte = r.arte;
  projeto.criativo = r.criativo;
  return { lead, trocas: [...trocas, ...r.trocas], slug };
}

module.exports = { CASOS, leadDe };
