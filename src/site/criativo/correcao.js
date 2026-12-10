/**
 * O corretor da metodologia nova de qualidade: muda só o que está ruim e preserva o resto.
 *
 * - A IA (ia.corrigirSite) recebe o projeto atual completo (a direção em campos simples, o plano das seções, os textos,
 *   as fotos e o estilo exclusivo), os problemas dos critérios abaixo de 9 com as evidências e as capturas desses
 *   pontos, os pontos fortes a preservar, o que já foi tentado e o efeito, e o nível da estratégia. Devolve um plano por
 *   critério (causa → ação) e operações pontuais, nunca um projeto novo.
 * - aplicar(): o sistema aplica e confere cada operação com as regras de hoje (as opções e o que a direção não aceita:
 *   familias.js; a primeira dobra que cabe nas fotos e o plano: o adaptador do nicho; a paleta com o contraste conferido:
 *   cores.js; o estilo exclusivo: css-ia.js; os textos: a conferência de sempre, src/site/projeto.js). O que fica fora
 *   das regras é recusado, com o motivo (volta para o corretor na rodada seguinte). A estrutura é montada de novo
 *   (motor.estruturar) e o resto do site é conferido: o que mudou fora das operações aceitas aparece em "fora".
 * - As alavancas novas do celular (dna.celular: o tamanho do título da abertura, a altura e o recorte da foto da
 *   abertura e o respiro entre as seções, só até 599 px): src/site/criativo/tokens.js. Só os sites corrigidos têm.
 */
const fs = require('fs');
const path = require('path');
const F = require('./familias');
const D = require('./dna');
const fontes = require('./fontes');
const cores = require('./cores');
const cssIA = require('./css-ia');
const pj = require('../projeto');
const pv3 = require('./prompt');
const { adaptadorDe } = require('./pagina');

const TIPOS = ['abertura', 'secao', 'estilo', 'celular', 'movimento', 'textos', 'css'];
// As alavancas do celular (até 599 px): os valores aceitos ("padrao" volta ao de sempre)
const CELULAR = {
  titulo: ['menor', 'padrao', 'maior'],
  foto: ['baixa', 'padrao', 'alta'],
  recorte: ['padrao', 'topo', 'centro', 'baixo'],
  espaco: ['compacto', 'padrao', 'amplo']
};
// Como cada alavanca aparece nas rodadas do painel
const NOME_CELULAR = { titulo: 'tamanho do título', foto: 'altura da foto', recorte: 'recorte da foto', espaco: 'espaçamento' };
const valorCelular = v => (v === 'padrao' ? 'padrão' : v);
const FOCOS_FOTO = ['centro', 'topo', 'baixo', 'esquerda', 'direita'];
const SOBRE_FOTO = ['ponta', 'revista', 'cartao']; // o cabeçalho transparente só sobre uma foto de ponta a ponta
const CORES = { cor_fundo: 'fundo', cor_texto: 'tinta', cor_marca: 'marca', cor_destaque: 'acento', cor_escura: 'escuro' };
const ESTILO = ['tipografia', 'detalhe', 'titulos', 'botao_forma', 'botao_preenchimento', 'botao_caixa', 'separador', 'ritmo', 'respiro', 'grade', 'cantos',
  'foto_tratamento', 'foto_enquadramento', 'elementos', 'cabecalho', 'barra_celular', 'secundario', 'modo', ...Object.keys(CORES)];
const ABERTURA = ['primeira_dobra', 'capa', 'foco', 'cabecalho', 'barra_celular', 'titulo', 'subtitulo', 'cta', 'rotulo'];
// Os textos que não são para reescrever (ícones, a origem dos itens e as categorias que ligam os itens às abas)
// As fotos do site vindas do Google (as guardadas só com a posição na lista do Google e a orientação). As autorizadas
// pela empresa (a marca fotos: 2) são { real: <id>, ... }
const ehDoGoogle = (f) => Boolean(f) && !f.real && (!f.origem || f.origem === 'google');
const NAO_TEXTO = new Set(['icone', 'origem', 'categoria', 'categorias', 'acao', 'uso', 'n']);
const MAX_OPERACOES = 12;

/**
 * Os botões do painel (correção focada): os critérios e os tipos de operação de cada um. "ciclo" (Avaliar e corrigir)
 * não tem foco: todos os critérios abaixo de 9.
 */
const FOCOS = {
  impacto: { nome: 'Melhorar impacto visual', criterios: ['impacto'], tipos: ['abertura', 'estilo', 'celular', 'css'] },
  mobile: { nome: 'Corrigir versão mobile', criterios: ['mobile'], tipos: ['celular', 'textos'] },
  personalizacao: { nome: 'Melhorar personalização', criterios: ['personalizacao'], tipos: ['abertura', 'secao', 'estilo', 'textos'] },
  textos: { nome: 'Aprimorar textos', criterios: ['textos'], tipos: ['textos'] },
  fluidez: { nome: 'Corrigir fluidez', criterios: ['fluidez', 'animacoes'], tipos: ['movimento', 'estilo', 'secao', 'css'] },
  primeira_dobra: { nome: 'Refazer só a primeira dobra', criterios: ['impacto'], tipos: ['abertura'], nivel: 3, estrito: true }
};
// O que cada nível da estratégia pede (a nota empacada sobe de nível)
const NIVEIS = {
  1: 'Nível 1 (ajuste pontual): de 1 a 3 operações, as de menor efeito no resto do site, direto na causa apontada.',
  2: 'Nível 2 (reformular a área responsável): reformule a seção ou a área onde está o problema: o desenho, o tom, a posição e os textos da seção, ou vários campos de estilo juntos. O ajuste pontual não resolveu.',
  3: 'Nível 3 (recompor): recomponha a abertura e a composição: a primeira dobra, o cabeçalho, a paleta, a tipografia e o desenho e a ordem das seções principais. Os ajustes menores não resolveram.'
};

// ─── O pedido da IA ──────────────────────────────────────────────────────────
/** Uma parte das instruções do criador (prompt.js), pelo começo do título: as mesmas regras e opções do criador. */
function doCriador(titulo) {
  const parte = pv3.SISTEMA_V3.split('\n## ').find(p => p.startsWith(titulo));
  if (!parte) throw new Error(`Parte "${titulo}" não encontrada nas instruções do criador.`);
  return `## ${parte.trim()}`;
}

const SISTEMA = `Você é o corretor de sites da GBL, uma agência que cria sites premium para negócios locais. O site de demonstração de uma empresa já está montado e foi avaliado por outra pessoa. Você não refaz o site: você corrige só o que o avaliador apontou como abaixo do padrão (média 9,5 e nenhum critério abaixo de 9) e preserva todo o resto, principalmente o que ele marcou como ponto forte.

Você recebe:
- o projeto atual completo: a direção em campos simples, o plano das seções (com a posição de cada uma), os textos (cada um com o caminho dele), as fotos e o estilo exclusivo (css);
- os problemas de cada critério abaixo de 9 (o que está errado, onde e as evidências) e as capturas desses pontos;
- os pontos fortes, que ficam como estão;
- o que já foi tentado nas rodadas anteriores e o efeito (operações que não deram resultado não se repetem);
- o nível da estratégia (1, 2 ou 3) e, às vezes, um foco (um critério só).

Devolva:
- plano: para cada critério que você vai corrigir, a causa provável (pelo que o avaliador viu) e a ação;
- operacoes: as mudanças pontuais, cada uma com tipo, alvo, campo, valor, criterio (o critério que ela corrige) e motivo. Até ${MAX_OPERACOES}. Campos que não se aplicam ficam vazios ("").
- resumo: uma frase.

Operações:
- tipo "abertura" (a primeira tela): campo "primeira_dobra" (valor: uma das composições da lista abaixo), "capa" (o número da foto da empresa), "foco" (centro, topo, baixo, esquerda ou direita: a parte da foto que não pode ser cortada), "cabecalho", "barra_celular", ou os textos da abertura: "titulo", "subtitulo", "cta" e "rotulo" (valor: o texto novo).
- tipo "secao": alvo = a seção do plano (ex.: servicos, sobre, duvidas); campo "desenho" (um desenho da seção, no guia do nicho), "tom" (base, alt, escuro ou cor) ou "posicao" (valor: "antes:<seção>" ou "depois:<seção>").
- tipo "estilo": campo = tipografia, detalhe, titulos, botao_forma, botao_preenchimento, botao_caixa, separador, ritmo, respiro, grade, cantos, foto_tratamento, foto_enquadramento, elementos (até 3, separados por vírgula), cabecalho, barra_celular, secundario, modo (claro, escuro ou colorido) ou as cores cor_fundo, cor_texto, cor_marca, cor_destaque e cor_escura (valor: #RRGGBB; o sistema confere o contraste).
- tipo "celular" (só no celular, até 599 px de largura): campo "titulo" (menor, padrao ou maior: o tamanho do título da abertura), "foto" (baixa, padrao ou alta: a altura da foto da abertura), "recorte" (padrao, topo, centro ou baixo: a parte da foto da abertura que aparece) ou "espaco" (compacto, padrao ou amplo: o respiro entre as seções, em proporção ao do site). O título maior e a foto alta empurram o botão principal para baixo: no celular de 360 px ele precisa continuar inteiro na primeira tela, e o título não pode passar de 4 linhas.
- tipo "movimento": campo "estilo" (nenhum, suave, deslizar, revelar ou escala) ou "intensidade" (baixa ou media). O movimento é curto e nunca prende a rolagem; com "reduzir movimento" no aparelho, tudo fica parado.
- tipo "textos": campo = o caminho do texto, exatamente como aparece em <textos> (ex.: sobre.texto, catalogo.itens.2.descricao, perguntas.itens.1.resposta, final.titulo); valor = o texto novo, completo. Só os textos apontados pelo avaliador (ou os que causam o problema). Para dar um título a uma seção que o sistema monta, use o caminho titulos.<seção> (só nas seções listadas no guia).
- tipo "css": valor = o estilo exclusivo novo, inteiro (substitui o atual), com as regras de sempre (abaixo). Vazio tira o estilo exclusivo.

Regras:
- Cada critério abaixo de 9 recebe pelo menos uma operação ligada a ele, a não ser que nenhuma alavanca resolva: nesse caso, diga no plano por quê.
- Sem critério abaixo de 9, a média sobe pelos critérios com 9: siga o que o avaliador disse que falta para 10 em cada um (uma operação para cada, quando alguma alavanca resolve), sem mexer nos pontos fortes.
- Mude só o necessário. A direção (o conceito) continua a mesma: as opções precisam combinar com ela (o sistema recusa as que não combinam).
- O que corrigir em cada critério: impacto → a abertura, a foto, as proporções e a hierarquia; personalização → a composição (a primeira dobra, a ordem e o desenho das seções principais), comparada com a dos sites parecidos; identidade → paleta, tipografia, tratamento das fotos e elementos; celular → só as alavancas do celular e os textos longos demais; textos → só os textos apontados; fluidez → movimento, ritmo, respiro, separadores, a ordem e o tom das seções e o que as medições de rolagem acharam; animações → movimento e o estilo exclusivo; comercial → os convites (o cta, a posição do agendamento ou do pedido, a faixa de convite) e os textos de venda.
- Não repita uma operação que já foi tentada sem resultado ou recusada pelo mesmo motivo.
- Os textos seguem as regras de sempre (abaixo): nada inventado, sem avaliações, sem preços e sem o horário fora do cartão de localização. Afirmação que o avaliador marcou como inventada sai ou é reescrita só com fatos da ficha.
- Desempenho e funcionalidades vêm das medições: corrija a causa (fotos, movimento, estilo exclusivo), não peça nota.

Nos campos de opção, escreva exatamente um dos valores indicados, como está escrito.

${doCriador('Direção criativa')}

${doCriador('Tipografias')}

${doCriador('Fontes de detalhe')}

${doCriador('Estilo exclusivo')}

${doCriador('Textos')}`;

const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: 'string' };
const lista = (items) => ({ type: 'array', items });
const SCHEMA = obj({
  plano: lista(obj({ criterio: str, causa: str, acao: str })),
  operacoes: lista(obj({ tipo: str, alvo: str, campo: str, valor: str, criterio: str, motivo: str })),
  resumo: str
});

/** A direção do projeto em campos simples (como o criador escreve), sem o texto do conceito (a justificativa). */
function direcaoSimples(dna) {
  if (!dna) return {};
  const r = { direcao: dna.direcao };
  for (const c of D.CAMPOS) r[c] = D.valorDe(dna, c);
  Object.assign(r, {
    tipografia: dna.tipografia, detalhe: dna.detalhe || '', elementos: (dna.elementos || []).join(', '), secundario: (dna.comercial || {}).secundario || '',
    modo: dna.paleta.modo, cor_fundo: dna.paleta.fundo, cor_texto: dna.paleta.tinta, cor_marca: dna.paleta.marca, cor_destaque: dna.paleta.acento, cor_escura: dna.paleta.escuro,
    celular: dna.celular || {}
  });
  return r;
}

/** Os textos do projeto em linhas: [{ caminho, texto }] (só os textos que aparecem na página). */
function textosPlanos(t, prefixo = '', out = []) {
  if (typeof t === 'string') { if (prefixo) out.push({ caminho: prefixo, texto: t }); return out; }
  if (Array.isArray(t)) { t.forEach((v, i) => textosPlanos(v, `${prefixo}.${i}`, out)); return out; }
  if (t && typeof t === 'object') {
    for (const [k, v] of Object.entries(t)) if (!NAO_TEXTO.has(k)) textosPlanos(v, prefixo ? `${prefixo}.${k}` : k, out);
  }
  return out;
}

/**
 * O texto do pedido (as capturas dos problemas vão antes, como imagens). dados: { projeto, avaliacao (a qualidade do
 * avaliador), problemas ([ids dos critérios a corrigir]), tentativas ([{ rodada, nivel, aceitas, recusadas, efeito }]),
 * nivel, foco (FOCOS[...]), vizinhos (textos), capturas ([{ rotulo, legenda }]) }.
 */
function pedido(lead, { projeto, avaliacao, problemas = [], tentativas = [], nivel = 1, foco = null, capturas = [] } = {}) {
  const regras = require('../../ia-regras');
  const dna = D.criativoDe(projeto);
  const d = projeto.direcao || {};
  // Fotos reais (a marca fotos: 2): de onde vem cada foto e, nas autorizadas, o que se vê nela (a análise da foto)
  const doSite = (lead.previa && Array.isArray(lead.previa.fotos)) ? lead.previa.fotos : [];
  const origemTxt = (n) => {
    if (!dna || dna.fotos !== 2) return '';
    const f = doSite[n - 1];
    return !f ? '' : f.real ? `, autorizada pela empresa${f.serveCapa ? ', serve de capa' : ''}${f.lc ? ', aceita texto por cima' : ''}` : ', do Google (você não vê; nunca com texto por cima)';
  };
  const fotosTxt = (d.fotos || []).map(f => `Foto ${f.n}: ${f.uso}${origemTxt(f.n)}${f.alt ? ` (${f.alt})` : ''}`).join('; ') || 'nenhuma foto da empresa';
  const CF = dna && dna.fotos === 2 ? require('./fotos') : null;
  const veem = CF ? CF.textoDoQueSeVe(CF.oQueSeVe(lead)) : '';
  const plano = ((dna && dna.plano) || []).map((s, i) => `${i + 1}. ${s.secao}: desenho ${s.desenho}${s.tom ? `, fundo ${s.tom}` : ''}`).join('\n');
  const textos = textosPlanos(projeto.textos || {}).filter(t => t.texto.trim()).map(t => `${t.caminho}: ${t.texto}`).join('\n');
  const q = avaliacao || { notas: {} };
  const prob = problemas.map(id => {
    const n = q.notas[id] || {};
    return `- ${id} (nota ${n.nota ?? 'sem nota'}${n.medido ? ', medido' : ''}): ${n.problema || n.motivo || ''}${n.onde ? ` Onde: ${n.onde}.` : ''}${(n.evidencias || []).length ? ` Evidências: ${n.evidencias.join(' | ')}.` : ''}`;
  }).join('\n');
  // Os critérios com 9 e o que falta para 10 (a média 9,5 passa por eles quando nenhum está abaixo de 9)
  const para10 = Object.entries(q.notas || {}).filter(([, n]) => n && n.nota === 9 && n.para10).map(([id, n]) => `- ${id}: ${n.para10}`).join('\n');
  const partes = [
    `<ficha>\n${regras.ficha(lead)}\n</ficha>`,
    `<direcao>\n${JSON.stringify(direcaoSimples(dna))}\n</direcao>`,
    `<plano_das_secoes>\n${plano || '(sem plano)'}\n</plano_das_secoes>`,
    `<fotos>\nCapa (primeira tela): ${d.capa || 0}; foco: ${d.foco || 'centro'}. ${fotosTxt}.${veem ? `\nO que se vê nas autorizadas (a análise de cada foto): os textos com foto falam só disso e da ficha.\n${veem}` : ''}\n</fotos>`,
    `<textos>\n${textos}\n</textos>`,
    `<css>\n${(dna && dna.css) || ''}\n</css>`,
    `<avaliacao>\nMédia ${q.media ?? '-'}; menor nota ${q.minima ?? '-'}.${q.resumo ? ` ${q.resumo}` : ''}\nO que corrigir:\n${prob || '- (nenhum critério abaixo de 9: suba a média para 9,5 nos critérios com 9)'}${para10 ? `\nO que falta para 10 nos critérios com 9 (o avaliador):\n${para10}` : ''}\n</avaliacao>`
  ];
  if ((q.reescrever || []).length) partes.push(`<textos_a_reescrever>\n${q.reescrever.map(r => `- ${r.onde}: "${r.texto}" (${r.motivo})`).join('\n')}\n</textos_a_reescrever>`);
  if ((q.inventado || []).length) partes.push(`<possivel_informacao_inventada>\n${q.inventado.map(x => `- ${x}`).join('\n')}\n</possivel_informacao_inventada>`);
  if ((q.pontosFortes || []).length) partes.push(`<pontos_fortes>\n${q.pontosFortes.map(x => `- ${x}`).join('\n')}\n</pontos_fortes>`);
  if (tentativas.length) {
    partes.push(`<tentativas>\n${tentativas.map(t => `Rodada ${t.rodada} (nível ${t.nivel}): ${t.efeito}.${(t.aceitas || []).length ? ` Feito: ${t.aceitas.join('; ')}.` : ''}${(t.recusadas || []).length ? ` Recusado: ${t.recusadas.join('; ')}.` : ''}`).join('\n')}\n</tentativas>`);
  }
  const nicho = pj.segmentoDe(lead).site || lead.segment || '';
  const livres = pv3.TITULOS_LIVRES[nicho] || [];
  if (livres.length) partes.push(`Títulos próprios que você pode dar (caminho titulos.<seção>): ${livres.join(', ')}.`);
  if (capturas.length) partes.push(`As capturas antes deste texto (${capturas.map(c => c.rotulo).join(', ')}) são as que o avaliador citou nos problemas.`);
  partes.push(NIVEIS[nivel] || NIVEIS[1]);
  if (foco) partes.push(`Foco desta correção: ${foco.nome}. Corrija só ${foco.criterios.join(' e ')}, com operações dos tipos ${foco.tipos.join(', ')}. Mesmo com a nota em 9, procure o que leva o critério a 10, sem mexer no resto.`);
  partes.push('Devolva o plano e as operações.');
  return partes.join('\n\n');
}

const MAX_IMAGENS = 8;
const imagem = (base64) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } });
const lerImagem = (pasta, arquivo) => { try { return fs.readFileSync(path.join(pasta, arquivo)).toString('base64'); } catch (e) { return ''; } };

/**
 * O pedido completo da IA (os blocos da mensagem): as capturas que o avaliador citou nos problemas (com a primeira tela
 * do celular e do computador para situar), as primeiras telas dos sites parecidos (para a personalização) e o texto.
 * dados: os de pedido(); pasta e rotulos ({ C1: arquivo }): as capturas da versão avaliada; vizinhos: [{ legenda, base64 }].
 */
function blocos(lead, dados = {}, { pasta = '', rotulos = {}, vizinhos = [] } = {}) {
  const q = dados.avaliacao || { notas: {} };
  const citadas = [];
  const add = (rotulo) => { if (rotulos[rotulo] && !citadas.includes(rotulo)) citadas.push(rotulo); };
  for (const [r, a] of Object.entries(rotulos)) if (a === 'celular-390-topo.jpg' || a === 'computador-topo.jpg') add(r);
  for (const id of dados.problemas || []) {
    const n = q.notas[id] || {};
    for (const e of n.evidencias || []) for (const m of String(e).matchAll(/\bC(\d{1,2})\b/g)) add(`C${m[1]}`);
  }
  const out = [];
  const capturas = [];
  for (const r of citadas.slice(0, MAX_IMAGENS)) {
    const b64 = pasta ? lerImagem(pasta, rotulos[r]) : '';
    if (!b64) continue;
    out.push({ type: 'text', text: `${r}: ${rotulos[r]}` });
    out.push(imagem(b64));
    capturas.push({ rotulo: r });
  }
  const viz = (vizinhos || []).filter(v => v && v.base64).slice(0, 2);
  if (viz.length && (dados.problemas || []).includes('personalizacao')) {
    out.push({ type: 'text', text: 'Sites anteriores da GBL parecidos com este (de outras empresas): a composição deste precisa ficar diferente da deles.' });
    viz.forEach((v, i) => { out.push({ type: 'text', text: `V${i + 1}: ${v.legenda}` }); out.push(imagem(v.base64)); });
  }
  out.push({ type: 'text', text: pedido(lead, { ...dados, capturas }) });
  return out;
}

// ─── Aplicar as operações ────────────────────────────────────────────────────
const copia = (o) => JSON.parse(JSON.stringify(o));
const limpa = (s, max = 200) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
const chave = (s) => limpa(s, 40).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s-]+/g, '_');
const comProjeto = (lead, projeto) => ({ ...lead, previa: { ...lead.previa, projeto } });

/** Lê e grava um valor por caminho (a.b.0.c). */
function ler(obj, caminho) {
  return caminho.split('.').reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj);
}
function gravar(obj, caminho, valor) {
  const ks = caminho.split('.');
  let o = obj;
  for (const k of ks.slice(0, -1)) { if (o[k] === undefined || o[k] === null || typeof o[k] !== 'object') return false; o = o[k]; }
  const ult = ks[ks.length - 1];
  if (typeof o[ult] !== 'string') return false;
  o[ult] = valor;
  return true;
}

/** Os problemas da conferência de sempre dos textos (para comparar antes e depois de uma operação). */
function problemasDosTextos(lead, projeto, textos, totalFotos) {
  const d = projeto.direcao || {};
  const nicho = pj.segmentoDe(lead).site || lead.segment || '';
  const c = pj.conferir({
    analise: projeto.analise,
    direcao: { estilo: '', fontes: '', paleta: '', corMarca: '', cantos: 'suaves', abertura: 'dividida', topo: 'solido', capa: d.capa, foco: d.foco, fotos: d.fotos },
    secoes: [],
    textos
  }, lead, { totalFotos });
  return { problemas: c.problemas, textos: c.projeto.textos, nicho };
}

/** O valor de um caminho conferido (o que uma operação aceita mudou) num projeto. */
function valorEm(projeto, caminho) {
  const dna = D.criativoDe(projeto) || {};
  const [raiz, ...resto] = caminho.split('.');
  switch (raiz) {
    case 'celular': return (dna.celular || {})[resto[0]] || 'padrao';
    case 'plano': {
      const plano = dna.plano || [];
      if (resto[0] === 'antes') {
        const a = plano.findIndex(s => s.secao === resto[1]);
        const b = plano.findIndex(s => s.secao === resto[2]);
        return a >= 0 && b >= 0 && a < b;
      }
      const s = plano.find(x => x.secao === resto[0]);
      return s ? (s[resto[1]] || '') : undefined;
    }
    case 'direcao': return (projeto.direcao || {})[resto[0]];
    case 'textos': return ler(projeto.textos || {}, resto.join('.'));
    case 'paleta': return JSON.stringify(dna.paleta);
    case 'elementos': return JSON.stringify(dna.elementos);
    case 'secundario': return (dna.comercial || {}).secundario || '';
    case 'css': case 'tipografia': case 'detalhe': case 'movel': return dna[raiz] || '';
    default: return D.valorDe(dna, raiz);
  }
}
const declaradoDe = (caminho) => (caminho.startsWith('plano.antes.') ? 'plano.ordem' : caminho);

/**
 * Aplica as operações do corretor no projeto (que não muda). ctx: { recentes (DNAs), restricoes (as da correção
 * automática da estrutura), foco (FOCOS[...]), totalFotos, componentes (true: o site corrigido ganha as peças de hoje
 * que nenhuma operação corrige, como a foto no topo da primeira tela do celular), estrito (padrão true) }.
 * Cada operação é conferida com as regras de hoje. Estrito (os níveis 1 e 2 e as correções focadas): a estrutura é
 * montada de novo depois de cada operação aceita, que precisa continuar valendo e não pode mudar mais nada do site
 * (senão, é desfeita e vai para as recusadas com o motivo). Sem estrito (o nível 3, que recompõe a abertura e a
 * composição): o que a montagem mudar junto (uma seção que perde as fotos para a primeira dobra, por exemplo) fica, e
 * aparece em "fora". Devolve { projeto (null se nada ficou), aceitas: [{ op, texto, esperado }], recusadas:
 * [{ op, motivo }], fora: [o que mudou fora das operações], atualizacoes: [textos], evento }.
 */
function aplicar(lead, projeto, operacoes, ctx = {}) {
  const motor = require('./motor');
  const dna0 = D.criativoDe(projeto);
  const A = adaptadorDe(lead.segment);
  const aceitas = [];
  const recusadas = [];
  if (!dna0 || !A) return { projeto: null, aceitas, recusadas: (operacoes || []).map(op => ({ op, motivo: 'O site não é do motor novo: sem correção pontual.' })), fora: [], atualizacoes: [] };
  let p = copia(projeto);
  delete p.arte;
  let dna = p.criativo;
  const dir = F.DIRECOES[dna.direcao];
  const estrito = ctx.estrito !== false;
  const chaveLead = (lead.previa && lead.previa.slug) || lead.id;
  const totalFotos = Number.isFinite(ctx.totalFotos) ? ctx.totalFotos : ((lead.previa && lead.previa.fotos) || []).length;
  const fatos = () => A.fatos(comProjeto(lead, p));
  const ctxPlano = () => ({ fatos: fatos(), recentes: ctx.recentes || [], chave: chaveLead, restricoes: ctx.restricoes || {} });
  const recusa = (op, motivo) => recusadas.push({ op, motivo });
  const aceita = (op, texto, esperado) => aceitas.push({ op, texto, esperado });
  const tiposDoFoco = ctx.foco ? ctx.foco.tipos : TIPOS;
  const baseTextos = problemasDosTextos(lead, p, p.textos, totalFotos).problemas;

  /** Troca um campo simples do DNA (as opções e o que a direção não aceita). */
  function trocarCampo(op, c) {
    const v = chave(op.valor);
    const atual = D.valorDe(dna, c);
    const nome = D.NOMES_CAMPO[c] || c;
    if (!(F.OPCOES[c] || []).includes(v)) return recusa(op, `"${op.valor}" não é uma opção de ${nome} (${(F.OPCOES[c] || []).join(', ')})`);
    if (!F.permitido(dna.direcao, c, v)) return recusa(op, `${v} não combina com a direção ${dir.nome.toLowerCase()}`);
    if (atual === v) return recusa(op, `${nome} já é ${v}`);
    if (c === 'primeira_dobra' && !A.dobraCabe(v, { fatos: fatos(), chave: chaveLead })) return recusa(op, `as fotos da empresa não comportam a primeira dobra ${v}`);
    if (c === 'cabecalho' && v === 'transparente' && !SOBRE_FOTO.includes(dna.primeira_dobra)) return recusa(op, `o cabeçalho transparente só vai com a primeira dobra ${SOBRE_FOTO.join(', ')}`);
    D.aplicar(dna, c, v);
    return aceita(op, `${nome}: ${atual} → ${v}`, { [c]: v });
  }

  function aplicarEstilo(op, campo) {
    if (op.tipo === 'abertura' && !ABERTURA.includes(campo)) return recusa(op, `campo "${campo}" não existe na abertura`);
    if (op.tipo === 'estilo' && !ESTILO.includes(campo)) return recusa(op, `campo "${campo}" não existe no estilo`);
    if (D.CAMPOS.includes(campo)) return trocarCampo(op, campo);
    if (campo === 'capa') {
      const n = Number(op.valor);
      const foto = (p.direcao.fotos || []).find(f => f.n === n);
      if (!Number.isInteger(n) || n < 1 || n > totalFotos) return recusa(op, `a foto ${op.valor} não existe`);
      // As fotos do Google não são vistas pela IA (na conferência elas são blocos neutros): a capa segue a regra fixa
      // (src/site/fotos-vivo.js capaPelaRegra), e o corretor não a troca
      const doSite = ((lead.previa && lead.previa.fotos) || [])[n - 1];
      if (ehDoGoogle(doSite)) return recusa(op, 'a capa com foto do Google segue a regra fixa (a IA não vê as fotos do Google)');
      if (foto && foto.uso === 'nao_usar') return recusa(op, `a foto ${n} foi marcada para não usar`);
      // Fotos reais: a capa só entre as autorizadas que servem de abertura (grande, deitada ou quase quadrada e com nota)
      if (dna.fotos === 2 && !(doSite && doSite.real && doSite.serveCapa)) return recusa(op, `a foto ${n} não serve de capa (pequena, em pé, com nota baixa, a fachada ou o logotipo)`);
      if (p.direcao.capa === n) return recusa(op, `a capa já é a foto ${n}`);
      const antes = p.direcao.capa;
      p.direcao.capa = n;
      if (dna.primeira_dobra !== 'tipografica' && !A.dobraCabe(dna.primeira_dobra, { fatos: fatos(), chave: chaveLead })) {
        p.direcao.capa = antes;
        return recusa(op, `com a foto ${n} na capa, a primeira dobra ${dna.primeira_dobra} não cabe`);
      }
      return aceita(op, `capa: foto ${antes || 0} → foto ${n}`, { 'direcao.capa': n });
    }
    if (campo === 'foco') {
      const v = chave(op.valor);
      if (!FOCOS_FOTO.includes(v)) return recusa(op, `foco "${op.valor}" não existe (${FOCOS_FOTO.join(', ')})`);
      // Fotos reais: o ponto de foco da capa autorizada vem da análise da foto (vale mais que o foco do projeto)
      const capaDoSite = ((lead.previa && lead.previa.fotos) || [])[(p.direcao.capa || 0) - 1];
      if (dna.fotos === 2 && capaDoSite && capaDoSite.real && !(capaDoSite.fx === 50 && capaDoSite.fy === 50)) return recusa(op, 'o foco da capa autorizada vem da análise da foto; para o celular, use o recorte (tipo "celular")');
      if ((p.direcao.foco || 'centro') === v) return recusa(op, `o foco já é ${v}`);
      const antes = p.direcao.foco || 'centro';
      p.direcao.foco = v;
      return aceita(op, `foco da foto: ${antes} → ${v}`, { 'direcao.foco': v });
    }
    if (campo === 'tipografia') {
      const t = chave(op.valor);
      const tip = fontes.TIPOGRAFIAS[t];
      if (!tip) return recusa(op, `a tipografia ${op.valor} não existe no catálogo`);
      if (!((tip.estilos || []).includes(dna.direcao) || dir.padrao.tipografia.includes(t)) || !F.permitido(dna.direcao, 'tipografia', t)) return recusa(op, `a tipografia ${t} não combina com a direção ${dir.nome.toLowerCase()}`);
      if (dna.tipografia === t) return recusa(op, `a tipografia já é ${t}`);
      const antes = dna.tipografia;
      dna.tipografia = t;
      const esperado = { tipografia: t };
      if (dna.detalhe && !fontes.detalheCabe(t, dna.detalhe)) { dna.detalhe = ''; esperado.detalhe = ''; }
      return aceita(op, `tipografia: ${antes} → ${t}${'detalhe' in esperado ? ' (o detalhe saiu: não cabia com ela)' : ''}`, esperado);
    }
    if (campo === 'detalhe') {
      const v = ['nenhum', ''].includes(chave(op.valor)) ? '' : chave(op.valor);
      if (v && (!fontes.DETALHES[v] || !fontes.DETALHES[v].estilos.includes(dna.direcao) || !F.permitido(dna.direcao, 'detalhe', v))) return recusa(op, `o detalhe ${v} não existe ou não combina com a direção ${dir.nome.toLowerCase()}`);
      if (v && !fontes.detalheCabe(dna.tipografia, v)) return recusa(op, `o detalhe ${v} não cabe com a tipografia ${dna.tipografia} (fontes demais)`);
      if ((dna.detalhe || '') === v) return recusa(op, 'o detalhe ficou igual');
      const antes = dna.detalhe || 'nenhum';
      dna.detalhe = v;
      return aceita(op, `detalhe: ${antes} → ${v || 'nenhum'}`, { detalhe: v });
    }
    if (campo === 'elementos') {
      const lista = [...new Set(op.valor.split(/[,;]/).map(chave).filter(Boolean))];
      const ruins = lista.filter(e => !F.OPCOES.elementos.includes(e) || !F.permitido(dna.direcao, 'elementos', e));
      if (!lista.length || lista.length > 3) return recusa(op, 'de 1 a 3 elementos');
      if (ruins.length) return recusa(op, `elementos que não existem ou não combinam com a direção: ${ruins.join(', ')}`);
      if (JSON.stringify(lista) === JSON.stringify(dna.elementos)) return recusa(op, 'os elementos ficaram iguais');
      const antes = dna.elementos.join(', ');
      dna.elementos = lista;
      return aceita(op, `elementos: ${antes} → ${lista.join(', ')}`, { elementos: JSON.stringify(lista) });
    }
    if (campo === 'secundario') {
      const v = chave(op.valor);
      if (!F.OPCOES.secundario.includes(v)) return recusa(op, `"${op.valor}" não é um convite secundário (${F.OPCOES.secundario.join(', ')})`);
      if ((dna.comercial || {}).secundario === v) return recusa(op, `o convite secundário já é ${v}`);
      const antes = (dna.comercial || {}).secundario || 'nenhum';
      dna.comercial = { ...(dna.comercial || {}), secundario: v };
      return aceita(op, `convite secundário: ${antes} → ${v}`, { secundario: v });
    }
    if (campo === 'modo') {
      const v = chave(op.valor);
      const r = dir.padrao.paleta[v];
      if (!r) return recusa(op, `a direção ${dir.nome.toLowerCase()} não tem o modo ${op.valor}`);
      if (dna.paleta.modo === v) return recusa(op, `a paleta já está no modo ${v}`);
      const antes = dna.paleta.modo;
      dna.paleta = cores.normalizar({ modo: v, ...r, marca: dna.paleta.marca }, { modo: v, ...r });
      return aceita(op, `paleta: modo ${antes} → ${dna.paleta.modo}`, { paleta: JSON.stringify(dna.paleta) });
    }
    if (CORES[campo]) {
      const hex = String(op.valor).trim();
      if (!/^#[0-9a-f]{6}$/i.test(hex)) return recusa(op, `cor "${op.valor}" fora do formato #RRGGBB`);
      const k = CORES[campo];
      const antes = dna.paleta[k];
      const nova = cores.normalizar({ ...dna.paleta, [k]: hex }, dna.paleta);
      if (JSON.stringify(nova) === JSON.stringify(dna.paleta)) return recusa(op, `a cor ficou igual depois da conferência do contraste (${antes})`);
      dna.paleta = nova;
      const ajuste = String(nova[k]).toLowerCase() !== hex.toLowerCase() ? ` (o contraste ajustou o tom de ${hex})` : '';
      return aceita(op, `paleta: ${campo} ${antes} → ${nova[k]}${ajuste}`, { paleta: JSON.stringify(nova) });
    }
    return recusa(op, `campo "${campo}" não pode ser mudado aqui`);
  }

  function aplicarSecao(op, campo) {
    const plano = dna.plano || [];
    const i = plano.findIndex(s => s.secao === op.alvo);
    if (i < 0 || op.alvo === 'rodape') return recusa(op, `a seção ${op.alvo || '(vazia)'} não está no plano (${plano.filter(s => s.secao !== 'rodape').map(s => s.secao).join(', ')})`);
    const s = plano[i];
    if (campo === 'desenho') {
      const v = chave(op.valor);
      if (s.desenho === v) return recusa(op, `a seção ${s.secao} já tem o desenho ${v}`);
      const novo = plano.map((x, j) => (j === i ? { ...x, desenho: v } : x));
      const r = A.normalizarPlano(novo, dna, ctxPlano());
      const ficou = r.plano.find(x => x.secao === s.secao);
      if (!ficou || ficou.desenho !== v) return recusa(op, `o desenho ${v} não cabe na seção ${s.secao} com o conteúdo desta empresa${r.trocas.find(t => t.includes(v)) ? ` (${r.trocas.find(t => t.includes(v))})` : ''}`);
      dna.plano = r.plano;
      return aceita(op, `seção ${s.secao}: desenho ${s.desenho} → ${v}`, { [`plano.${s.secao}.desenho`]: v });
    }
    if (campo === 'tom') {
      const v = chave(op.valor);
      if (!D.TONS.includes(v)) return recusa(op, `tom "${op.valor}" não existe (${D.TONS.join(', ')})`);
      if (s.tom === v) return recusa(op, `a seção ${s.secao} já está com o fundo ${v}`);
      dna.plano = plano.map((x, j) => (j === i ? { ...x, tom: v } : x));
      return aceita(op, `seção ${s.secao}: fundo ${s.tom || 'pelo ritmo'} → ${v}`, { [`plano.${s.secao}.tom`]: v });
    }
    if (campo === 'posicao') {
      const m = /^(antes|depois)\s*:\s*(.+)$/i.exec(op.valor);
      const lado = m ? m[1].toLowerCase() : '';
      const ref = m ? chave(m[2]) : '';
      if (!m || ref === s.secao || !plano.some(x => x.secao === ref)) return recusa(op, `posição "${op.valor}": use antes:<seção> ou depois:<seção> com outra seção do plano`);
      if (['final', 'rodape'].includes(s.secao) || ref === 'rodape' || (lado === 'depois' && ref === 'final')) return recusa(op, 'o final fica por último e o rodapé depois dele');
      const sem = plano.filter((_, j) => j !== i);
      const alvo = sem.findIndex(x => x.secao === ref) + (lado === 'depois' ? 1 : 0);
      const novo = [...sem.slice(0, alvo), s, ...sem.slice(alvo)];
      if (novo.map(x => x.secao).join('>') === plano.map(x => x.secao).join('>')) return recusa(op, `a seção ${s.secao} já está ${lado} de ${ref}`);
      const r = A.normalizarPlano(novo, dna, ctxPlano());
      const [a, b] = lado === 'antes' ? [s.secao, ref] : [ref, s.secao];
      const ia = r.plano.findIndex(x => x.secao === a);
      const ib = r.plano.findIndex(x => x.secao === b);
      if (ia < 0 || ib < 0 || ia > ib) return recusa(op, `a ordem pedida não se manteve na conferência do plano${r.trocas.length ? ` (${r.trocas[0]})` : ''}`);
      dna.plano = r.plano;
      return aceita(op, `seção ${s.secao}: ${lado} de ${ref}`, { [`plano.antes.${a}.${b}`]: true });
    }
    return recusa(op, `campo "${campo}" não existe na seção (desenho, tom ou posicao)`);
  }

  function aplicarTexto(op, caminho) {
    const valor = limpa(op.valor, 1200);
    const livre = /^titulos\.([a-z_]+)$/.exec(caminho);
    if (livre) {
      const nicho = pj.segmentoDe(lead).site || lead.segment || '';
      const t = pv3.titulosDasSecoes([{ secao: livre[1], titulo: valor }], lead, nicho);
      const novo = t.titulos[livre[1]];
      if (!novo) return recusa(op, t.trocas[0] || `a seção ${livre[1]} não aceita título próprio (${(pv3.TITULOS_LIVRES[nicho] || []).join(', ') || 'nenhuma'})`);
      const antes = (p.textos.titulos || {})[livre[1]] || '';
      if (antes === novo) return recusa(op, 'o título ficou igual');
      p.textos.titulos = { ...(p.textos.titulos || {}), [livre[1]]: novo };
      return aceita(op, `título de ${livre[1]}: "${limpa(antes, 60) || 'o do sistema'}" → "${limpa(novo, 60)}"`, { [`textos.${caminho}`]: novo });
    }
    const antes = ler(p.textos, caminho);
    if (typeof antes !== 'string' || caminho.split('.').some(k => NAO_TEXTO.has(k))) return recusa(op, `o texto ${caminho} não existe no projeto`);
    if (!valor) return recusa(op, 'texto vazio');
    if (antes === valor) return recusa(op, `o texto ${caminho} ficou igual`);
    const novos = copia(p.textos);
    gravar(novos, caminho, valor);
    const r = problemasDosTextos(lead, p, novos, totalFotos);
    const novosProblemas = r.problemas.filter(x => !baseTextos.includes(x));
    if (novosProblemas.length) return recusa(op, `o texto novo não passou na conferência: ${novosProblemas.slice(0, 2).join(' ')}`);
    const conferido = ler(r.textos, caminho);
    const final = typeof conferido === 'string' && conferido ? conferido : valor;
    if (final === antes) return recusa(op, `a conferência de sempre devolveu o texto anterior em ${caminho}`);
    gravar(p.textos, caminho, final);
    const ajuste = final !== valor ? ' (a conferência tirou o que o site não mostra)' : '';
    return aceita(op, `${caminho}: "${limpa(antes, 60)}" → "${limpa(final, 60)}"${ajuste}`, { [`textos.${caminho}`]: final });
  }

  // As peças de hoje que nenhuma operação corrige (marcas no DNA, como nos sites novos)
  const atualizacoes = [];
  if (ctx.componentes && dna.movel !== 'foto') { dna.movel = 'foto'; atualizacoes.push('a foto no topo da primeira tela do celular (como nos sites novos)'); }
  if (ctx.componentes && !(Number(dna.pecas) >= 2)) { dna.pecas = 2; atualizacoes.push('as peças revistas (a abertura tipográfica com ilustração e os componentes corrigidos, como nos sites novos)'); }
  if (ctx.componentes && lead.segment === 'pizzaria' && !(Number(dna.pedidos) >= 1)) { dna.pedidos = 1; atualizacoes.push('os pedidos online (o cardápio com o carrinho, a finalização, o acompanhamento e o painel de pedidos, como nos sites novos)'); }
  const extras = atualizacoes.length ? ['movel', 'pecas', 'pedidos'] : [];
  /** O projeto montado: a direção de hoje que acompanha o DNA (agendamento, painel e .zip) e a estrutura de novo. */
  const montar = () => {
    const q = copia(p);
    const d = q.direcao;
    q.direcao = { ...d, ...D.paraDirecao(q.criativo, lead.segment, { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }) };
    return motor.estruturar(lead, q, { restricoes: ctx.restricoes || {} });
  };
  const naoManteve = (a, montado) => {
    const errado = Object.entries(a.esperado).find(([c, v]) => valorEm(montado, c) !== v);
    return errado ? `a montagem não manteve a mudança (${errado[0]} ficou ${JSON.stringify(valorEm(montado, errado[0]))})` : '';
  };
  let atual = projeto; // o último projeto montado: a base da conferência de cada operação (estrito)
  let evento = null;

  for (const bruto of (operacoes || []).slice(0, MAX_OPERACOES)) {
    const antes = copia(p);
    const n = aceitas.length;
    const op = {
      tipo: chave(bruto && bruto.tipo), alvo: chave(bruto && bruto.alvo), campo: limpa(bruto && bruto.campo, 80).replace(/\s+/g, ''),
      valor: String((bruto && bruto.valor) ?? '').trim(), criterio: chave(bruto && bruto.criterio), motivo: limpa(bruto && bruto.motivo)
    };
    if (!TIPOS.includes(op.tipo)) { recusa(op, `tipo "${op.tipo}" não existe`); continue; }
    if (!tiposDoFoco.includes(op.tipo)) { recusa(op, `fora do foco desta correção (${ctx.foco.nome})`); continue; }
    const campo = op.tipo === 'textos' ? op.campo : chave(op.campo);
    try {
      if (op.tipo === 'abertura' && ['titulo', 'subtitulo', 'cta', 'rotulo'].includes(campo)) aplicarTexto(op, `abertura.${campo}`);
      else if (op.tipo === 'textos') aplicarTexto(op, campo);
      else if (op.tipo === 'abertura' || op.tipo === 'estilo') aplicarEstilo(op, campo);
      else if (op.tipo === 'secao') aplicarSecao(op, campo);
      else if (op.tipo === 'celular') {
        const v = chave(op.valor);
        if (!CELULAR[campo]) recusa(op, `campo "${campo}" não existe no celular (titulo, foto, recorte ou espaco)`);
        else if (!CELULAR[campo].includes(v)) recusa(op, `valor "${op.valor}" não existe (${CELULAR[campo].join(', ')})`);
        else if (((dna.celular || {})[campo] || 'padrao') === v) recusa(op, `o celular já está com ${campo} ${v}`);
        else {
          const atual = (dna.celular || {})[campo] || 'padrao';
          const cel = { ...(dna.celular || {}), [campo]: v };
          if (v === 'padrao') delete cel[campo];
          if (Object.keys(cel).length) dna.celular = cel; else delete dna.celular;
          aceita(op, `celular: ${NOME_CELULAR[campo]} ${valorCelular(atual)} → ${valorCelular(v)}`, { [`celular.${campo}`]: v });
        }
      } else if (op.tipo === 'movimento') {
        const c = campo === 'estilo' ? 'movimento' : campo === 'intensidade' ? 'intensidade' : '';
        if (!c) recusa(op, 'campo do movimento: estilo ou intensidade');
        else trocarCampo(op, c);
      } else if (op.tipo === 'css') {
        const c = cssIA.conferir(op.valor);
        if (op.valor && !c.css) recusa(op, `o estilo exclusivo não passou na conferência (${c.removidos.slice(0, 3).join('; ') || 'nada sobrou'})`);
        else if (c.css === (dna.css || '')) recusa(op, 'o estilo exclusivo ficou igual ao atual');
        else {
          dna.css = c.css;
          delete dna.estiloTirado;
          aceita(op, `estilo exclusivo ${c.css ? 'novo' : 'tirado'}${c.removidos.length ? ` (${c.removidos.length} regra(s) fora do permitido saíram)` : ''}`, { css: c.css });
        }
      }
    } catch (e) {
      recusa(op, `não foi possível aplicar (${String(e.message || e).slice(0, 120)})`);
    }
    if (aceitas.length === n || !estrito) continue;
    // Estrito: a operação sozinha, montada, continua valendo e não muda mais nada
    const a = aceitas[n];
    const est = montar();
    let problema = !D.criativoDe(est.projeto) ? 'a estrutura não montou com a mudança' : naoManteve(a, est.projeto);
    if (!problema) {
      const fora = mudancasFora(atual, est.projeto, new Set([...Object.keys(a.esperado).map(declaradoDe), ...extras]));
      if (fora.length) problema = `mudaria também o que não foi pedido (${fora.join('; ')})`;
    }
    if (problema) {
      p = antes;
      dna = p.criativo;
      aceitas.pop();
      recusa(a.op, problema);
      continue;
    }
    atual = est.projeto;
    evento = est.evento;
  }

  if (!aceitas.length) return { projeto: null, aceitas, recusadas, fora: [], atualizacoes: [] };
  const declarados = (lista) => new Set([...lista.flatMap(a => Object.keys(a.esperado).map(declaradoDe)), ...extras]);
  if (estrito) return { projeto: atual, aceitas, recusadas, fora: mudancasFora(projeto, atual, declarados(aceitas)), atualizacoes, evento };
  // Sem estrito: monta uma vez, com tudo; cada operação aceita precisa continuar valendo depois da montagem
  const est = montar();
  if (!D.criativoDe(est.projeto)) {
    return { projeto: null, aceitas: [], recusadas: [...recusadas, ...aceitas.map(a => ({ op: a.op, motivo: 'a estrutura não montou com as mudanças' }))], fora: [], atualizacoes: [] };
  }
  const valem = [];
  for (const a of aceitas) {
    const problema = naoManteve(a, est.projeto);
    if (problema) recusadas.push({ op: a.op, motivo: problema });
    else valem.push(a);
  }
  if (!valem.length) return { projeto: null, aceitas: [], recusadas, fora: [], atualizacoes: [] };
  return { projeto: est.projeto, aceitas: valem, recusadas, fora: mudancasFora(projeto, est.projeto, declarados(valem)), atualizacoes, evento: est.evento };
}

/**
 * O que mudou do projeto antes para o depois fora do que as operações aceitas declararam (o resto do site precisa
 * ficar idêntico). Compara os campos da direção, o plano (desenho, tom e ordem), os textos e a capa e o foco.
 */
function mudancasFora(antes, depois, declarados) {
  const a = D.criativoDe(antes);
  const b = D.criativoDe(depois);
  const fora = [];
  if (!a || !b) return ['a direção criativa'];
  const campos = [...D.CAMPOS, 'tipografia', 'detalhe', 'direcao'];
  for (const c of campos) if (JSON.stringify(D.valorDe(a, c) ?? a[c]) !== JSON.stringify(D.valorDe(b, c) ?? b[c]) && !declarados.has(c)) fora.push(c);
  if (JSON.stringify(a.paleta) !== JSON.stringify(b.paleta) && !declarados.has('paleta')) fora.push('paleta');
  if (JSON.stringify(a.elementos) !== JSON.stringify(b.elementos) && !declarados.has('elementos')) fora.push('elementos');
  if ((a.css || '') !== (b.css || '') && !declarados.has('css')) fora.push('css');
  if ((a.movel || '') !== (b.movel || '') && !declarados.has('movel')) fora.push('foto do celular');
  if ((a.pecas || 0) !== (b.pecas || 0) && !declarados.has('pecas')) fora.push('peças revistas');
  if ((a.pedidos || 0) !== (b.pedidos || 0) && !declarados.has('pedidos')) fora.push('pedidos online');
  // A marca das fotos reais (dna.fotos) nunca muda na correção: nenhuma operação a declara
  if ((a.fotos || 0) !== (b.fotos || 0)) fora.push('fotos reais');
  if (JSON.stringify(a.comercial) !== JSON.stringify(b.comercial) && !declarados.has('secundario')) fora.push('convite secundário');
  for (const k of Object.keys({ ...(a.celular || {}), ...(b.celular || {}) })) if ((a.celular || {})[k] !== (b.celular || {})[k] && !declarados.has(`celular.${k}`)) fora.push(`celular.${k}`);
  const pa = new Map((a.plano || []).map(s => [s.secao, s]));
  const pb = new Map((b.plano || []).map(s => [s.secao, s]));
  for (const [sec, s] of pa) {
    const t = pb.get(sec);
    if (!t) { fora.push(`seção ${sec} saiu`); continue; }
    if (s.desenho !== t.desenho && !declarados.has(`plano.${sec}.desenho`)) fora.push(`seção ${sec}: desenho`);
    if ((s.tom || '') !== (t.tom || '') && !declarados.has(`plano.${sec}.tom`)) fora.push(`seção ${sec}: tom`);
  }
  for (const sec of pb.keys()) if (!pa.has(sec)) fora.push(`seção ${sec} entrou`);
  const ordem = (l) => (l || []).map(s => s.secao).join('>');
  if (ordem(a.plano) !== ordem(b.plano) && !declarados.has('plano.ordem')) fora.push('ordem das seções');
  const ta = new Map(textosPlanos(antes.textos || {}).map(t => [t.caminho, t.texto]));
  const tb = new Map(textosPlanos(depois.textos || {}).map(t => [t.caminho, t.texto]));
  for (const [k, v] of ta) if (tb.get(k) !== v && !declarados.has(`textos.${k}`)) fora.push(`texto ${k}`);
  for (const k of tb.keys()) if (!ta.has(k) && !declarados.has(`textos.${k}`)) fora.push(`texto ${k}`);
  const da = antes.direcao || {};
  const db = depois.direcao || {};
  if (da.capa !== db.capa && !declarados.has('direcao.capa')) fora.push('capa');
  if (da.foco !== db.foco && !declarados.has('direcao.foco')) fora.push('foco da foto');
  return fora;
}

/**
 * As operações em linhas para o histórico, o painel e a próxima avaliação: as aceitas ("feito") e as recusadas (com o
 * motivo).
 */
function resumoDasOperacoes(r) {
  return {
    aceitas: (r.aceitas || []).map(a => `${a.texto}${a.op.criterio ? ` [${a.op.criterio}]` : ''}`),
    recusadas: (r.recusadas || []).map(x => `${x.op.tipo || '?'}${x.op.alvo ? ` ${x.op.alvo}` : ''}${x.op.campo ? ` ${x.op.campo}` : ''}${x.op.valor ? ` = ${limpa(x.op.valor, 40)}` : ''}: ${x.motivo}`)
  };
}

module.exports = {
  SISTEMA, SCHEMA, TIPOS, CELULAR, FOCOS, NIVEIS, MAX_OPERACOES, pedido, blocos, aplicar, valorEm, mudancasFora, textosPlanos, direcaoSimples, resumoDasOperacoes
};
