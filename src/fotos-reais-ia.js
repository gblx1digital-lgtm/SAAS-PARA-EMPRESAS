/**
 * A análise de cada foto autorizada pela IA (uma chamada por foto, dentro do limite de gasto do mês: src/ia.js
 * analisarFoto), o formato da resposta e as regras que decidem o que acontece com a foto.
 * Só as fotos autorizadas pela empresa passam por aqui: as fotos do Google nunca (a regra do Google não permite).
 *
 * A IA recebe só a foto (JPEG de até 768 px, sem metadados), o nicho da empresa e de onde a foto veio: nem o nome da
 * empresa nem outros dados. Ela diz o que vê; quem decide é o sistema, com regras fixas:
 *   - imprópria, com dados pessoais à mostra, que não combina com o segmento ou de qualidade baixa: recusada;
 *   - odontologia: foto de paciente ou de resultado de tratamento nunca entra no site (recusada);
 *   - criança, ou pessoa que dá para reconhecer sem a autorização das pessoas marcada: a sua revisão;
 *   - qualidade média, problema técnico (desfocada, escura, estourada) ou sem categoria: a sua revisão;
 *   - o resto: aprovada.
 */
const { PEDEM_REVISAO } = require('./fotos-reais-sharp');
const segments = require('./segments');

/** As categorias de foto (a ordem é a da tela). */
const CATEGORIAS = {
  fachada: 'Fachada', interno: 'Ambiente interno', externo: 'Ambiente externo', equipe: 'Equipe', produtos: 'Produtos',
  servicos: 'Serviços', equipamentos: 'Equipamentos', estrutura: 'Estrutura', resultados: 'Resultados',
  logotipo: 'Identidade visual / logotipo', outra: 'Outra'
};
/** A função de cada foto na página (a escolha final dos lugares é do montador do site). */
const FUNCOES = {
  abertura: 'Abertura do site', sobre: 'Sobre a empresa', servicos: 'Serviços', cardapio: 'Cardápio', equipe: 'Equipe',
  estrutura: 'Estrutura', galeria: 'Galeria', localizacao: 'Localização', marca: 'Marca (logotipo)', nenhuma: 'Não usar no site'
};
const PROBLEMAS = {
  desfocada: 'desfocada', tremida: 'tremida', escura: 'escura', estourada: 'luz estourada', torta: 'torta', cortada: 'cortada',
  baixa_resolucao: 'baixa resolução', poluida: 'muita coisa na cena', marca_dagua: "marca d'água", texto_por_cima: 'texto por cima',
  reflexo: 'reflexo', proporcao: 'formato muito alongado', outro: 'outro problema'
};
const DADOS = {
  documento: 'documento', placa_de_veiculo: 'placa de veículo', tela_com_dados: 'tela com dados', receita_ou_prontuario: 'receita ou prontuário',
  contato_de_pessoa: 'nome ou telefone de uma pessoa', outro: 'outro dado pessoal'
};
const LADOS = ['esquerda', 'direita', 'topo', 'base', 'nenhum'];
const CONFIANCA = ['alta', 'media', 'baixa'];
const ORIGENS = { painel: 'enviada pela agência (GBL), com a autorização da empresa', dono: 'enviada pelo dono da empresa', gbp: 'importada do Perfil da Empresa no Google, com a permissão do dono' };
const MAX_ALT = 125;

// ─── Formato da resposta ──────────────────────────────────────────────────────
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: 'string' };
const lista = (items) => ({ type: 'array', items });
const opcao = (valores) => ({ type: 'string', enum: valores });
const SCHEMA = obj({
  categoria: opcao(Object.keys(CATEGORIAS)),
  impropria: { type: 'boolean' },
  qualidade: obj({ nota: { type: 'integer' }, problemas: lista(opcao(Object.keys(PROBLEMAS).filter(p => p !== 'proporcao'))) }),
  combina: { type: 'boolean' },
  pessoas: obj({ rostos: { type: 'integer' }, identificaveis: { type: 'boolean' }, criancas: { type: 'boolean' }, paciente: { type: 'boolean' } }),
  dados_pessoais: lista(opcao(Object.keys(DADOS))),
  foco: obj({ x: { type: 'number' }, y: { type: 'number' } }),
  lado_calmo: opcao(LADOS),
  alt: str,
  ve: lista(obj({ item: str, confianca: opcao(CONFIANCA) })),
  cores_marca: lista(str),
  resumo: str
});

const SISTEMA = `Você analisa uma foto que a própria empresa autorizou para o site dela (enviada pelo dono, pela agência ou importada do Perfil da Empresa no Google com a permissão do dono). O sistema decide o que fazer com a foto a partir da sua análise: descreva só o que se vê com clareza, sem adivinhar e sem inventar.

Responda no formato combinado:
- categoria (uma só):
  - fachada: a frente do prédio ou da loja, a entrada, a placa vista da rua;
  - interno: o ambiente por dentro (salão, recepção, sala, consultório);
  - externo: uma área de fora que não é a fachada (varanda, área externa, jardim, estacionamento);
  - equipe: pessoas da empresa trabalhando ou posando;
  - produtos: o que a empresa vende, mostrado como produto (um prato, uma pizza, produtos na prateleira);
  - servicos: o serviço sendo feito, visto de perto (um corte de cabelo, um atendimento, a massa sendo aberta);
  - equipamentos: máquinas, cadeiras, instrumentos, forno, aparelhos;
  - estrutura: detalhes da construção e da decoração (móveis, iluminação, parede, balcão);
  - resultados: o resultado de um serviço numa pessoa (antes e depois, sorriso depois do tratamento, corte pronto visto de perto);
  - logotipo: a marca, o logotipo, o cartão, o cardápio impresso, a identidade visual;
  - outra: nada disso, ou não dá para saber.
- impropria: true se a foto tem nudez, violência, sangue, armas, drogas, conteúdo ofensivo ou qualquer coisa que não pode aparecer no site de uma empresa.
- qualidade: a nota de 0 a 10 para usar no site (10: foto profissional, nítida e bem iluminada; 7: boa foto de celular; 5: aceitável só num espaço pequeno; abaixo de 4: não serve) e os problemas que se vê (lista vazia se nenhum).
- combina: true se a foto combina com o segmento da empresa e serve para o site dela; false se não tem a ver (meme, captura de tela, foto pessoal, outro tipo de negócio, foto de banco de imagens, marca d'água de outra empresa).
- pessoas: rostos (quantos rostos aparecem; 0 se nenhum), identificaveis (true se dá para reconhecer alguém), criancas (true se aparece criança ou adolescente), paciente (true se aparece alguém sendo atendido como paciente: na cadeira do dentista, numa maca, com a boca aberta para um tratamento).
- dados_pessoais: o que aparece e pode expor alguém (documento, placa de veículo legível, tela com dados, receita ou prontuário, nome e telefone de uma pessoa, outro). Lista vazia se nada. O nome, o telefone e o endereço da própria empresa não contam.
- foco: o ponto principal da foto (x e y de 0 a 1, a partir do canto de cima à esquerda): o corte da foto nunca deve tirar esse ponto.
- lado_calmo: o lado com menos detalhes, onde um texto caberia sem cobrir nada importante (esquerda, direita, topo ou base), ou nenhum.
- alt: o texto alternativo, em português, com até ${MAX_ALT} letras: o que se vê, de forma objetiva, sem nomes de pessoas, sem propaganda e sem começar com "Foto de" ou "Imagem de".
- ve: até 8 coisas que se vê (objetos, ambiente, serviço, prato), cada uma com a confiança: alta (dá para ver claramente), media ou baixa. Só o que está na foto: nada de marcas, nomes, preços, sabores ou serviços que não aparecem.
- cores_marca: só na categoria logotipo, até 4 cores da marca em hexadecimal (#rrggbb). Nas outras, lista vazia.
- resumo: uma frase com o que a foto mostra e se serve para o site.`;

/** O pedido de uma foto: a imagem (base64 do JPEG de até 768 px) e o texto com o nicho e a origem. */
function pedido(lead, foto, base64) {
  const nicho = String((lead && lead.segment) || '');
  const linhas = [
    `Segmento da empresa: ${segments.rotulo(nicho) || 'não informado'}.`,
    `Origem da foto: ${ORIGENS[foto && foto.origem] || ORIGENS.painel}.`,
    `Medidas: ${foto && foto.w} × ${foto && foto.h} px.`
  ];
  if (nicho === 'odontologia') {
    linhas.push('É um consultório odontológico: marque paciente sempre que aparecer alguém sendo atendido, e use a categoria resultados para fotos de dentes ou sorrisos de pacientes (antes e depois, clareamento, aparelho, lente).');
  }
  linhas.push('Analise a foto acima.');
  return [
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
    { type: 'text', text: linhas.join('\n') }
  ];
}

// ─── Conferência da resposta ──────────────────────────────────────────────────
const limitar = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const corte = t.slice(0, n + 1).lastIndexOf(' ');
  return t.slice(0, corte > n * 0.6 ? corte : n).replace(/[\s,;:.-]+$/, '');
};
/** O texto alternativo: objetivo, sem "Foto de..." no começo, com até 125 letras. */
function limparAlt(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim().replace(/^(foto|imagem|fotografia)\s+(de|do|da|dos|das|mostrando|com)\s+/i, '');
  t = limitar(t, MAX_ALT);
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}
const bool = (v) => typeof v === 'boolean';

/** A resposta da IA conferida e limpa ({ categoria, impropria, qualidade, ... }), ou null se veio fora do formato. */
function normalizar(j) {
  if (!j || typeof j !== 'object' || !CATEGORIAS[j.categoria]) return null;
  const q = j.qualidade, p = j.pessoas, f = j.foco;
  if (!bool(j.impropria) || !bool(j.combina) || !q || typeof q !== 'object' || !p || typeof p !== 'object' || !f || typeof f !== 'object') return null;
  if (!Number.isFinite(Number(q.nota)) || !bool(p.identificaveis) || !bool(p.criancas) || !bool(p.paciente)) return null;
  const unicos = (a, validos) => [...new Set((Array.isArray(a) ? a : []).filter(x => validos.includes(x)))];
  const de01 = (v) => (Number.isFinite(Number(v)) ? Math.round(Math.max(0, Math.min(1, Number(v))) * 100) / 100 : 0.5);
  return {
    categoria: j.categoria,
    impropria: j.impropria,
    qualidade: { nota: Math.max(0, Math.min(10, Math.round(Number(q.nota)))), problemas: unicos(q.problemas, Object.keys(PROBLEMAS)) },
    combina: j.combina,
    pessoas: { rostos: Math.max(0, Math.min(99, Math.round(Number(p.rostos) || 0))), identificaveis: p.identificaveis, criancas: p.criancas, paciente: p.paciente },
    dadosPessoais: unicos(j.dados_pessoais, Object.keys(DADOS)),
    foco: { x: de01(f.x), y: de01(f.y) },
    ladoCalmo: LADOS.includes(j.lado_calmo) ? j.lado_calmo : 'nenhum',
    alt: limparAlt(j.alt),
    ve: (Array.isArray(j.ve) ? j.ve : []).filter(v => v && typeof v.item === 'string' && v.item.trim())
      .slice(0, 8).map(v => ({ item: limitar(v.item, 60), confianca: CONFIANCA.includes(v.confianca) ? v.confianca : 'baixa' })),
    coresMarca: j.categoria === 'logotipo'
      ? [...new Set((Array.isArray(j.cores_marca) ? j.cores_marca : []).map(c => String(c || '').trim().toLowerCase()).filter(c => /^#[0-9a-f]{6}$/.test(c)))].slice(0, 4)
      : [],
    resumo: limitar(j.resumo, 200)
  };
}

// ─── Regras ───────────────────────────────────────────────────────────────────
const textoDe = (lista, nomes) => lista.map(x => nomes[x] || x).join(', ');

/**
 * O que acontece com a foto: { status: 'aprovada' | 'revisar' | 'recusada', motivo }.
 * analise: a resposta conferida (null: a IA não analisou); tecnicos: os problemas das medidas (fotos-reais-sharp.js);
 * nicho: o segmento da empresa; pessoas: as pessoas das fotos autorizaram o uso da imagem.
 */
function decidir({ analise, tecnicos = [], nicho = '', pessoas = false }) {
  const a = analise;
  if (!a) return { status: 'revisar', motivo: 'A IA não analisou esta foto: confira e aprove, ou peça a análise de novo.' };
  if (a.impropria) return { status: 'recusada', motivo: 'Imprópria para o site de uma empresa.' };
  if (nicho === 'odontologia' && (a.categoria === 'resultados' || a.pessoas.paciente)) {
    return { status: 'recusada', motivo: 'Na odontologia, foto de paciente ou de resultado de tratamento não entra no site.' };
  }
  if (a.dadosPessoais.length) return { status: 'recusada', motivo: `Mostra dados pessoais (${textoDe(a.dadosPessoais, DADOS)}).` };
  if (!a.combina) return { status: 'recusada', motivo: 'Não combina com o segmento da empresa.' };
  const desfocadaIA = a.qualidade.problemas.some(p => p === 'desfocada' || p === 'tremida');
  if (a.qualidade.nota <= 3 || (desfocadaIA && tecnicos.includes('desfocada'))) {
    const p = [...new Set([...a.qualidade.problemas, ...tecnicos.filter(t => PEDEM_REVISAO.includes(t))])];
    return { status: 'recusada', motivo: `Qualidade baixa para o site${p.length ? ` (${textoDe(p, PROBLEMAS)})` : ''}.` };
  }
  if (a.pessoas.criancas) return { status: 'revisar', motivo: 'Aparece criança ou adolescente: só aprove com a autorização dos responsáveis.' };
  if (a.pessoas.identificaveis && !pessoas) return { status: 'revisar', motivo: 'Aparecem pessoas que dá para reconhecer, e a autorização delas não foi marcada.' };
  const aConferir = [...new Set([...(a.qualidade.nota <= 5 || desfocadaIA ? a.qualidade.problemas : []), ...tecnicos.filter(t => PEDEM_REVISAO.includes(t))])];
  if (a.qualidade.nota <= 5 || aConferir.length) {
    return { status: 'revisar', motivo: `Qualidade a conferir${aConferir.length ? ` (${textoDe(aConferir, PROBLEMAS)})` : ''}.` };
  }
  if (a.categoria === 'outra') return { status: 'revisar', motivo: 'Não deu para saber o que a foto mostra: escolha a categoria.' };
  return { status: 'aprovada', motivo: '' };
}

/** A função sugerida para a foto na página, pela categoria e pelo nicho. */
function funcaoPadrao(categoria, nicho) {
  switch (categoria) {
    case 'fachada': return 'localizacao';
    case 'interno': case 'externo': return 'sobre';
    case 'equipe': return 'equipe';
    case 'produtos': return nicho === 'pizzaria' ? 'cardapio' : 'servicos';
    case 'servicos': return 'servicos';
    case 'equipamentos': case 'estrutura': return 'estrutura';
    case 'resultados': return nicho === 'odontologia' ? 'nenhuma' : 'galeria';
    case 'logotipo': return 'marca';
    default: return 'galeria';
  }
}
/** As funções que valem para o nicho (o cardápio é só da pizzaria). */
const funcoesDo = (nicho) => Object.keys(FUNCOES).filter(f => f !== 'cardapio' || nicho === 'pizzaria');

module.exports = {
  CATEGORIAS, FUNCOES, PROBLEMAS, DADOS, LADOS, ORIGENS, MAX_ALT, SCHEMA, SISTEMA,
  pedido, normalizar, limparAlt, decidir, funcaoPadrao, funcoesDo
};
