/**
 * Revisão do site com nota de 0 a 10 em 10 critérios (item 16 da metodologia GBL).
 *
 * A IA dos sites olha 4 capturas (celular e computador: primeira dobra e página inteira), o projeto
 * e as medições do navegador (src/site/qa.js), e dá uma nota por critério. Toda nota abaixo de 9
 * precisa dizer o problema e a correção (em termos do projeto, que é o que a IA pode refazer).
 *
 * Nota final de cada critério = a menor entre a da IA e o teto das medições (mobile,
 * funcionalidades, animações, desempenho e fluidez têm medição: a IA não sobe uma nota que o
 * navegador derrubou).
 *
 * Situação do site (a nota de cada rodada):
 *  - publicada:        tudo com 9 ou mais e nenhum erro técnico;
 *  - abaixo_do_padrao: alguma nota abaixo de 9 (dá para aprovar com aviso, ou refazer);
 *  - com_erro:         erro técnico (não pode ser aprovado nem enviado).
 *
 * Liberação (portao e statusFinal, no fim deste arquivo): para sair sozinho, o site precisa de média 9,5 ou mais,
 * nenhum critério abaixo de 9 e todas as outras condições (testes, telas, link, erros, informação inventada,
 * demonstração e semelhança). Status: "Aprovado", "Aguardando revisão manual" ou "Reprovado".
 */
const fs = require('fs');
const path = require('path');
const regras = require('../ia-regras');
const DNA = require('./criativo/dna');

const META = 9;
const CRITERIOS = [
  { id: 'impacto', nome: 'Impacto visual', o: 'A primeira dobra prende a atenção? Foto ou tipografia forte, hierarquia clara, cara de agência (e não de modelo pronto).' },
  { id: 'personalizacao', nome: 'Personalização', o: 'O site foi claramente pensado para ESTE negócio (textos, seções, fotos, serviços e diferenciais reais), e não um modelo com o nome trocado?' },
  { id: 'identidade', nome: 'Identidade visual', o: 'Paleta, fontes e fotos combinam entre si e com o negócio (cor da marca, clima da casa)? O visual é coerente do topo ao rodapé?' },
  { id: 'mobile', nome: 'Celular', o: 'No celular (360 px): leitura fácil, botões grandes, nada cortado ou sobreposto, botão principal visível na primeira dobra.' },
  { id: 'textos', nome: 'Textos', o: 'Textos claros, curtos, específicos e persuasivos, sem chavões, sem erro de português e sem nada inventado.' },
  { id: 'fluidez', nome: 'Fluidez', o: 'A ordem das seções conduz até a ação? Ritmo, respiro entre seções, contraste e legibilidade, no celular e no computador.' },
  { id: 'animacoes', nome: 'Animações', o: 'Não aparecem nas capturas: use as medições (revelação ao rolar, movimento reduzido). Medições ok = 9 ou 10.' },
  { id: 'funcionalidades', nome: 'Funcionalidades', o: 'Use as medições: menu, filtro, fotos ampliadas, janela de demonstração, formulário, perguntas, mapa e carrossel funcionando.' },
  { id: 'desempenho', nome: 'Desempenho', o: 'Use as medições: peso da página, tempo do maior elemento (LCP) e pulos de layout (CLS).' },
  { id: 'comercial', nome: 'Potencial comercial', o: 'O dono teria vontade de contratar ao ver? O site deixa fácil pedir, agendar ou falar?' }
];
const IDS = CRITERIOS.map(c => c.id);
const NOMES = Object.fromEntries(CRITERIOS.map(c => [c.id, c.nome]));
// Capturas que a IA vê (as outras ficam só para o painel)
const CAPTURAS = [
  { arquivo: 'celular-topo.jpg', legenda: 'Celular (360 px), primeira dobra' },
  { arquivo: 'celular-pagina.jpg', legenda: 'Celular (360 px), página inteira em colunas (leia de cima para baixo, da coluna da esquerda para a da direita)' },
  { arquivo: 'computador-topo.jpg', legenda: 'Computador (1440 px), primeira dobra' },
  { arquivo: 'computador-pagina.jpg', legenda: 'Computador (1440 px), página inteira em colunas, reduzida' }
];

const SISTEMA = `Você é o diretor de criação da GBL, uma agência que cria sites premium para negócios locais. Você revisa o site de demonstração que a equipe montou para uma empresa, antes de ele ser mostrado ao dono, e dá uma nota de 0 a 10 em cada critério. A meta da agência é 9 em todos.

Você recebe:
- capturas do site no celular e no computador (primeira dobra e página inteira);
- a ficha da empresa (dados públicos do Google) e o projeto do site (análise, direção de arte, seções e textos);
- as medições automáticas do navegador (rolagem lateral, textos cortados, alvos de toque, cliques testados, peso, LCP, CLS). As medições são confiáveis: não contradiga o que elas mediram. Os tetos das medições já entram sozinhos na nota final (fica a menor entre a sua nota e o teto): não desconte de novo pelo mesmo problema medido. Os avisos sem teto só contam se o problema aparecer nas capturas.

Critérios:
${CRITERIOS.map(c => `- ${c.id} (${c.nome}): ${c.o}`).join('\n')}

Como dar as notas:
- 10: excepcional. 9: nível de agência, pronto para mostrar ao dono. 7 a 8: bom, mas com problema visível. 5 a 6: fraco. Abaixo de 5: ruim.
- Seja exigente e justo. Só aponte problemas que você vê nas capturas ou nas medições.
- Toda nota abaixo de 9 precisa de "motivo" (o problema concreto) e "correcao" (o que mudar no projeto: abertura, foto de capa e foco, uso das fotos, paleta, fontes, cantos, seções e variantes, ordem das seções ou textos específicos). Com nota 9 ou 10, "correcao" fica vazia.
- Não desconte: as etiquetas "exemplo" no cardápio ou nos serviços (o dono troca pelos dele), a faixa "Demonstração não oficial GBL", a falta de preços e de logo (o Google não traz), o modo demonstração dos botões (é proposital), fotos tiradas por clientes (são as que existem), a falta de avaliações, nota, estrelas e depoimentos (regra da GBL: o site não fala de avaliações) e o horário de funcionamento aparecer só no cartão de localização (proposital).
- Desconte: título genérico, textos que serviriam para qualquer empresa, foto ruim em destaque, contraste fraco, seções repetitivas, muito espaço vazio, visual de modelo pronto, botão principal escondido, informação inventada, qualquer menção a avaliações, nota ou elogios de clientes, e o horário repetido fora do cartão de localização.
- Nas correções, não peça para mostrar avaliações, nota ou depoimentos, nem para repetir dias e horários em outros textos.
- resumo: 1 a 2 frases com a impressão geral. pontosFortes: até 3 itens curtos.`;

// ─── Schema ───────────────────────────────────────────────────────────────────
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: 'string' };
const NOTA = obj({ nota: { type: 'integer' }, motivo: str, correcao: str });
const SCHEMA = obj({
  notas: obj(Object.fromEntries(IDS.map(id => [id, NOTA]))),
  resumo: str,
  pontosFortes: { type: 'array', items: str }
});

// ─── Pedido ───────────────────────────────────────────────────────────────────
const sim = (b) => (b ? 'sim' : 'não');
/** As medições do navegador, em texto curto (para a IA e para o histórico). */
function resumoDaConferencia(qa) {
  if (!qa || !qa.disponivel) return 'Sem conferência no navegador (Chromium não instalado): avalie só pelas capturas que houver.';
  const linhas = [];
  for (const [largura, m] of Object.entries(qa.medidas || {})) {
    linhas.push(`${largura} px: rolagem lateral ${sim(m.rolagemLateral)}; saindo da tela ${m.fora.length}; textos cortados ${m.cortados.length}; sobrepostos na abertura ${m.sobrepostos.length}; alvos de toque pequenos ${m.pequenos.length}; blocos invisíveis ${m.invisiveis}; imagens quebradas ${m.quebradas.length}; altura ${m.altura} px; peso ${m.pesoKb} KB${m.pesoInicialKb ? ` (${m.pesoInicialKb} KB na abertura)` : ''}; LCP ${m.lcpMs} ms; CLS ${m.cls}.`);
  }
  // Odontologia e os outros nichos do motor novo: espaço vazio, laterais, fotos, convites para agendar e fotos esticadas
  // (src/site/qa-odontologia.js)
  if (qa.odonto && qa.odonto.medidas && Object.keys(qa.odonto.medidas).length) linhas.push(require('./qa-odontologia').resumo(qa.odonto.medidas, qa.odonto.nicho));
  // Conferência nova: os testes de uso em cada largura (os que passaram contados; os que falharam um por um), o uso no
  // celular lento, o que some no celular e os textos da página montada
  if (Array.isArray(qa.testes) && qa.testes.length) {
    const aprovados = qa.testes.filter(t => t.ok && !t.naoSeAplica).length;
    const naoSeAplica = qa.testes.filter(t => t.naoSeAplica).length;
    const falhos = qa.testes.filter(t => !t.ok).map(t => `${t.nome} (${t.largura} px${t.essencial ? '' : ', secundário'}): ${t.detalhe || 'falhou'}`);
    linhas.push(`Testes de uso (360, 390 e 1440 px): ${aprovados} aprovados, ${falhos.length} falharam, ${naoSeAplica} não se aplicam.${falhos.length ? ` Falharam: ${falhos.join('; ')}.` : ''}`);
  } else {
    const it = Object.entries(qa.interacoes || {}).map(([k, v]) => `${k}: ${v}`).join('; ');
    if (it) linhas.push(`Cliques testados: ${it}.`);
  }
  const u = qa.uso || {};
  if (u.carregamento) {
    const c = u.carregamento;
    const r = u.rolagem || {};
    const rv = r.revelacao || {};
    linhas.push(`Uso no celular lento (390 px, processador 4x mais lento e rede 4G): maior elemento (LCP) ${c.lcpMs} ms, CLS ${c.cls}, bloqueio (TBT) ${c.tbtMs} ms, peso inicial ${c.pesoKb} KB${u.desempenho ? ` (desempenho medido: ${u.desempenho.nota})` : ''}${r.quadros ? `; rolagem: ${Math.round(r.atrasados / r.quadros * 100)}% dos quadros atrasados, maior pausa ${r.maiorQuadroMs} ms, CLS na rolagem ${r.clsRolagem}; os blocos aparecem em média ${rv.mediaMs || 0} ms depois de entrar na tela` : ''}.`);
  }
  if ((qa.escondidos || []).length) linhas.push(`Aparece no computador e some no celular: ${qa.escondidos.join('; ')}.`);
  if (qa.textos) {
    const t = qa.textos;
    linhas.push(`Textos da página montada: o nome aparece ${t.nome ? t.nome.vezes : 0} vez(es) e a cidade ${t.cidade ? t.cidade.vezes : 0}; frases repetidas ${(t.repetidas || []).length}; expressões genéricas: ${(t.genericas || []).join(', ') || 'nenhuma'}; títulos com mais de 4 linhas no celular: ${(t.longos || []).length}.${(t.suspeitos || []).length ? ` Afirmações que não estão na ficha (confira se são inventadas): ${t.suspeitos.join(' | ')}.` : ''}`);
  }
  if ((qa.erros || []).length) linhas.push(`Erros técnicos: ${qa.erros.join(' | ')}`);
  if ((qa.avisos || []).length) linhas.push(`Avisos: ${qa.avisos.join(' | ')}`);
  // A correção automática não achou outra estrutura para esses problemas (QO.semTetos): eles não limitam a nota
  if ((qa.semCorrecao || []).length) linhas.push(`Medido, sem correção possível com o conteúdo desta empresa (avalie pelas capturas): ${qa.semCorrecao.join(' | ')}`);
  const tetos = Object.entries(qa.tetos || {}).filter(([, v]) => v < 10).map(([k, v]) => `${k} no máximo ${v}`);
  linhas.push(tetos.length ? `Tetos pelas medições: ${tetos.join(', ')}.` : 'Nenhum teto pelas medições.');
  return linhas.join('\n');
}

/**
 * Capturas da rodada (as 4 da revisão, as que existirem), em base64. Odontologia: quando a conferência fez a página
 * inteira legível (o celular em folhas e o computador em partes), ela entra no lugar das 2 folhas reduzidas.
 */
function capturasParaIA(pasta) {
  const lista = [];
  const ler = (arquivo, legenda) => {
    const f = path.join(pasta, arquivo);
    if (fs.existsSync(f)) lista.push({ arquivo, legenda, base64: fs.readFileSync(f).toString('base64') });
  };
  const serie = (prefixo) => {
    const l = [];
    for (let i = 1; fs.existsSync(path.join(pasta, `${prefixo}-${i}.jpg`)); i++) l.push(`${prefixo}-${i}.jpg`);
    return l;
  };
  const folhas = serie('celular-folha');
  const partes = serie('computador-parte');
  for (const c of CAPTURAS) {
    if (c.arquivo === 'celular-pagina.jpg' && folhas.length) {
      folhas.forEach((a, i) => ler(a, `Celular (360 px), página inteira em colunas, folha ${i + 1} de ${folhas.length} (leia de cima para baixo, da coluna da esquerda para a da direita)`));
    } else if (c.arquivo === 'computador-pagina.jpg' && partes.length) {
      partes.forEach((a, i) => ler(a, `Computador (1440 px), página inteira, parte ${i + 1} de ${partes.length} (de cima para baixo)`));
    } else ler(c.arquivo, c.legenda);
  }
  return lista;
}

// Odontologia: as imagens do banco (com o selo) são de propósito; o que conta é onde aparecem (só neste nicho)
const NOTA_ODONTO = 'Odontologia: as imagens com o selo "Imagem ilustrativa" vêm de um banco de imagens licenciado e são de propósito (sem foto boa do consultório, o site usa uma imagem marcada). Não desconte por serem ilustrativas. Desconte em personalização e em textos se uma delas aparecer no lugar do dentista, da equipe ou da estrutura do consultório, como resultado de tratamento, ou sem o selo. Sem retrato autorizado, o dentista aparece num bloco tipográfico e a equipe em placas numeradas, sem rosto: também é de propósito.';

// Odontologia com o padrão de qualidade (src/site/padrao.js): a régua e as capturas do padrão vão no começo do pedido,
// iguais em todas as revisões (guardadas em cache por 1 hora), antes das capturas do site novo
const REGUA_ODONTO = `Régua da odontologia (padrão de qualidade da GBL).
As capturas marcadas como "Padrão", a seguir, são de um site de odontologia que o dono da GBL aprovou como o nível mínimo de qualidade. O padrão é uma régua de acabamento, não um modelo: cada clínica deve ter estrutura, composição e identidade próprias. Não desconte porque a estrutura, a ordem das seções, as cores, as fontes ou as fotos são diferentes das do padrão: isso é o esperado.

Compare o site novo com o padrão nos mesmos 10 critérios:
- impacto: primeira dobra com impacto visual (foto profissional ou composição forte) e o botão de agendar à vista;
- personalizacao: estrutura e textos pensados para esta clínica (tratamentos, público, posicionamento), e não um modelo com o nome trocado;
- identidade: fotos de qualidade que transmitem confiança, higiene, cuidado e conforto; humanização; paleta escolhida com estratégia e cores em harmonia; tipografia moderna e legível;
- fluidez: alinhamentos, espaçamentos, alternância de fundos e composições e continuidade entre as seções;
- mobile, funcionalidades, animacoes e desempenho: pelas medições, com os botões e o agendamento funcionando;
- textos: veracidade, nada inventado e nenhum erro;
- comercial: chamadas para agendar destacadas ao longo da página; o dono da clínica teria vontade de contratar.

Desconte, mesmo que o padrão também tenha o problema: grande espaço vazio, conteúdo espremido no centro com as laterais vazias, trecho longo sem foto, cara de sistema ou de painel administrativo, cartões demais e botão de agendar escondido.

Regra: abaixo do padrão em qualquer critério = nota abaixo de 9 nesse critério, com o motivo e a correção. No nível do padrão ou acima: 9 ou 10.`;
const FIM_DO_PADRAO = 'Fim das capturas do padrão. A seguir, as capturas e os dados do site a revisar.';

// Motor novo: a primeira dobra dos sites anteriores mais parecidos (para a personalização) e a direção criativa
const VIZINHOS = 'A seguir, só para comparar a personalização: a primeira dobra (computador) dos sites anteriores da GBL mais parecidos com este, pelas medições. São de outras empresas: não são modelos a seguir.';
// Régua 2 (qualidade.regua): compara a composição, sem as peças que todo site da GBL tem; os tetos das medições não descontam
// de novo na nota da IA; a medição sem correção possível (QO.semTetos) é decidida pelas capturas
const REGUA = 2;
const NOTA_VIZINHOS = 'Personalização: compare a composição deste site com a dos sites anteriores mostrados: a primeira dobra (onde ficam o título, a foto e o botão e como se organizam) e a ordem e o desenho das seções principais. Desconte se a composição for a mesma de um deles, mesmo com outras cores, fotos e textos: cores, fotos e textos diferentes não bastam para um site ser pensado para esta empresa. Não desconte pelas peças que todo site da GBL tem: o cabeçalho, os botões, o rodapé, o cartão de localização, a faixa de demonstração e a barra de agendar ou de pedir.';
const NOTA_DIRECAO = 'A direção criativa acima foi escolhida para esta empresa. Em identidade e em personalização, confira se o site a transmite e se ela combina com a empresa.';

/**
 * Conteúdo do pedido de revisão: as capturas (com legenda) e o texto. padrao (só odontologia): { capturas: [{ legenda,
 * base64 }] } do padrão de qualidade, que vai antes, com a régua (sem ele, o pedido fica como sempre). Motor novo: o
 * resumo da direção criativa (sem o estilo exclusivo) e vizinhos ([{ legenda, base64 }]: a primeira dobra dos sites
 * anteriores mais parecidos), depois das capturas do site (fora do bloco em cache do padrão).
 */
function pedido(lead, projeto, qa, capturas, { padrao = null, vizinhos = [] } = {}) {
  const blocos = [];
  const comPadrao = Boolean(lead && lead.segment === 'odontologia' && padrao && padrao.capturas && padrao.capturas.length);
  if (comPadrao) {
    blocos.push({ type: 'text', text: REGUA_ODONTO });
    padrao.capturas.forEach((c, i) => {
      blocos.push({ type: 'text', text: `Padrão ${i + 1}: ${c.legenda}` });
      blocos.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.base64 } });
    });
    // Até aqui é igual em todas as revisões: fica em cache (as seguintes, na mesma hora, pagam bem menos por isso)
    blocos.push({ type: 'text', text: FIM_DO_PADRAO, cache_control: { type: 'ephemeral', ttl: '1h' } });
  }
  capturas.forEach((c, i) => {
    blocos.push({ type: 'text', text: `Captura ${i + 1}: ${c.legenda}` });
    blocos.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.base64 } });
  });
  const dna = DNA.criativoDe(projeto);
  const viz = dna ? (vizinhos || []).filter(v => v && v.base64) : [];
  if (viz.length) {
    blocos.push({ type: 'text', text: VIZINHOS });
    viz.forEach((c) => {
      blocos.push({ type: 'text', text: c.legenda });
      blocos.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: c.base64 } });
    });
  }
  const proj = { analise: projeto.analise, direcao: projeto.direcao, secoes: projeto.secoes, textos: projeto.textos };
  blocos.push({
    type: 'text',
    text: [
      `<ficha>\n${regras.ficha(lead)}\n</ficha>`,
      `<projeto>\n${JSON.stringify(proj)}\n</projeto>`,
      ...(dna ? [`<direcao_criativa>\n${DNA.resumo(dna)}\n</direcao_criativa>`, NOTA_DIRECAO] : []),
      `<medicoes>\n${resumoDaConferencia(qa)}\n</medicoes>`,
      ...(lead && lead.segment === 'odontologia' ? [NOTA_ODONTO] : []),
      ...(viz.length ? [NOTA_VIZINHOS] : []),
      capturas.length ? `Revise o site e dê as notas${comPadrao ? ', comparando o acabamento com o do padrão' : ''}.` : 'Não há capturas: avalie pelo projeto e pelas medições, com mais cautela nas notas visuais.'
    ].join('\n\n')
  });
  return blocos;
}

// ─── Notas ────────────────────────────────────────────────────────────────────
const limpa = (s, max = 300) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
const nota0a10 = (v) => Math.max(0, Math.min(10, Math.round(Number(v)) || 0));

/**
 * Junta as notas da IA com os tetos das medições. Sem a revisão da IA (falhou ou sem Chromium),
 * as notas visuais ficam vazias (null) e o site não passa como "publicada".
 * Devolve { notas: { id: { nota, ia, teto, motivo, correcao } }, media, minima, abaixo: [ids], resumo, pontosFortes }.
 */
function combinar(json, qa) {
  const tetos = (qa && qa.tetos) || {};
  const notas = {};
  for (const id of IDS) {
    const n = json && json.notas && json.notas[id];
    const ia = n ? nota0a10(n.nota) : null;
    const teto = Number.isFinite(tetos[id]) ? tetos[id] : 10;
    const nota = ia === null ? null : Math.min(ia, teto);
    let motivo = n ? limpa(n.motivo) : '';
    let correcao = n ? limpa(n.correcao) : '';
    if (nota !== null && ia !== null && teto < ia) {
      // A nota caiu pelas medições: o motivo é o que o navegador mediu (a IA tinha dado mais)
      const medido = ((qa && qa.motivosTeto && qa.motivosTeto[id]) || []).join(' ');
      motivo = limpa(`${medido || motivo} (A IA deu ${ia}; limitada a ${teto} pelas medições do navegador.)`);
      if (!correcao) correcao = 'Corrigir o que a conferência no navegador apontou.';
    }
    notas[id] = { nota, ia, teto, motivo, correcao: nota !== null && nota < META ? correcao : '' };
  }
  const validas = IDS.map(id => notas[id].nota).filter(v => v !== null);
  return {
    notas,
    media: validas.length ? Math.round(validas.reduce((s, v) => s + v, 0) / validas.length * 10) / 10 : null,
    minima: validas.length ? Math.min(...validas) : null,
    abaixo: IDS.filter(id => notas[id].nota !== null && notas[id].nota < META),
    completa: validas.length === IDS.length,
    resumo: json ? limpa(json.resumo, 400) : '',
    pontosFortes: json && Array.isArray(json.pontosFortes) ? json.pontosFortes.map(p => limpa(p, 120)).filter(Boolean).slice(0, 3) : []
  };
}

/** Situação do site pela conferência e pela nota. */
function situacao(qa, q) {
  if (qa && qa.disponivel && !qa.ok) return 'com_erro';
  if (!q || !q.completa || q.abaixo.length || !(qa && qa.disponivel)) return 'abaixo_do_padrao';
  return 'publicada';
}

const MAX_PROBLEMAS = 20;
/**
 * Problemas para a IA refazer o projeto, em todos os nichos: os erros técnicos, as notas abaixo de 9 (o que a revisão
 * pediu vem antes: os avisos das medições são muitos e empurrariam as notas para fora da lista) e depois os avisos das
 * medições que as notas ainda não citam (as sem correção possível pela estrutura também). Até 20 itens.
 */
function problemasParaRefazer(q, qa) {
  const erros = ((qa && qa.erros) || []).map(e => `Erro técnico: ${e}`);
  const notas = ((q && q.abaixo) || []).map(id => {
    const n = q.notas[id];
    return `${NOMES[id]} (nota ${n.nota}): ${n.motivo}${n.correcao ? ` Correção: ${n.correcao}` : ''}`;
  });
  const ditas = notas.join(' ');
  const medicoes = [...new Set([...((qa && qa.avisos) || []), ...((qa && qa.semCorrecao) || [])])].filter(a => a && !ditas.includes(a)).map(a => `Medição: ${a}`);
  return [...erros, ...notas, ...medicoes].slice(0, MAX_PROBLEMAS);
}

/** Melhor de duas rodadas: menos erros, depois a menor nota maior, depois a média. */
function melhor(a, b) {
  if (!a) return b;
  if (!b) return a;
  const chave = (r) => [r.situacao === 'com_erro' ? 0 : 1, r.qualidade.minima ?? -1, r.qualidade.media ?? -1];
  const [x, y] = [chave(a), chave(b)];
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i] ? a : b;
  return b; // empate: fica a mais nova (já corrigida)
}

// ─── Liberação automática (o padrão de qualidade novo) ────────────────────────
// Os 10 critérios e o rigor das notas são os mesmos de sempre; muda o que o site precisa para sair sozinho: média 9,5
// ou mais, nenhum critério abaixo de 9 e todas as condições abaixo, com o motivo de cada uma que falhar (no painel).
const META_MEDIA = 9.5;
// A conferência precisa ter visto o site no celular (3 tamanhos), no tablet e no computador
const TELAS_EXIGIDAS = [360, 390, 430, 768, 1440];
const CONDICOES = [
  { id: 'media', nome: 'Média 9,5 ou mais' },
  { id: 'minima', nome: 'Nenhum critério abaixo de 9' },
  { id: 'testes', nome: 'Testes de uso essenciais aprovados' },
  { id: 'telas', nome: 'Celular (360, 390 e 430 px), tablet e computador verificados' },
  { id: 'link', nome: 'Link validado' },
  { id: 'erros', nome: 'Nenhum erro crítico' },
  { id: 'inventado', nome: 'Nenhuma informação comercial inventada' },
  { id: 'demonstracao', nome: 'Demonstração identificada' },
  { id: 'parecido', nome: 'Diferente dos sites anteriores' }
];
// Os 7 status do site (no painel e na fila)
const STATUS = {
  aguardando_criacao: 'Aguardando criação',
  em_desenvolvimento: 'Em desenvolvimento',
  em_avaliacao: 'Em avaliação',
  em_correcao: 'Em correção automática',
  aprovado: 'Aprovado',
  revisao_manual: 'Aguardando revisão manual',
  reprovado: 'Reprovado'
};
const virgula = (v) => String(v).replace('.', ',');
const lista = (l, n = 3) => l.slice(0, n).join('; ') + (l.length > n ? ` e mais ${l.length - n}` : '');

/**
 * As condições da liberação automática, cada uma com o motivo quando falha. O que a conferência ou a avaliação não
 * verificou conta como falha (um site feito antes do padrão novo não sai sozinho por falta de evidência).
 * dados: { qualidade, conferencia, validadaEm, linkErro, situacao, parecido }. Devolve { ok, itens: [{ id, nome, ok,
 * motivo }], falhas }.
 */
function portao({ qualidade: q, conferencia: c, validadaEm, linkErro, situacao: sit, parecido } = {}) {
  const itens = [];
  const item = (id, ok, motivo) => itens.push({ id, nome: CONDICOES.find(x => x.id === id).nome, ok: Boolean(ok), motivo: ok ? '' : motivo });
  const comNota = Boolean(q && q.completa && q.notas);
  // A média exata das 10 notas (inteiras: sem arredondamento que ajude)
  const notas = comNota ? IDS.map(id => q.notas[id] && q.notas[id].nota).filter(v => Number.isFinite(v)) : [];
  const media = notas.length === IDS.length ? notas.reduce((s, v) => s + v, 0) / notas.length : null;
  const baixas = comNota ? IDS.filter(id => Number.isFinite(q.notas[id] && q.notas[id].nota) && q.notas[id].nota < META) : [];
  // A avaliação nova (com evidências) só vale com a confirmação: uma segunda avaliação, independente, também no padrão.
  // Ela só roda quando as notas chegam ao padrão: com um critério abaixo de 9, o que falta é o critério (item abaixo)
  const naoConfirmada = comNota && q.metodo === 'avaliador' && !q.confirmada && !baixas.length;
  item('media', media !== null && media >= META_MEDIA && !naoConfirmada,
    media === null ? 'O site ainda não tem as 10 notas.' : media < META_MEDIA ? `Média ${virgula(Math.round(media * 10) / 10)} (precisa de 9,5).`
      : 'A nota ainda não foi confirmada por uma segunda avaliação, independente.');
  item('minima', comNota && media !== null && !baixas.length, !comNota || media === null ? 'O site ainda não tem as 10 notas.' : `Abaixo de 9: ${baixas.map(id => `${NOMES[id]} (${q.notas[id].nota})`).join(', ')}.`);
  const conferido = Boolean(c && c.disponivel);
  // Testes de uso (conferência nova): os essenciais aprovados, em todas as larguras em que rodaram (um secundário que
  // falha já deixa funcionalidades no máximo 9, na nota)
  const testes = conferido && Array.isArray(c.testes) ? c.testes : null;
  const falhos = (testes || []).filter(t => !t.ok && t.essencial !== false);
  item('testes', testes && testes.length && !falhos.length,
    !conferido ? 'Sem conferência no navegador.' : !testes ? 'Os testes de uso da conferência nova ainda não rodaram neste site.'
      : !testes.length ? 'Nenhum teste de uso rodou.' : `Falhou: ${lista(falhos.map(t => `${t.nome}${t.largura ? ` (${t.largura} px)` : ''}${t.detalhe ? `: ${t.detalhe}` : ''}`))}.`);
  const vistas = new Set([...((c && c.telas) || []), ...Object.keys((c && c.medidas) || {}).map(Number)]);
  const faltam = TELAS_EXIGIDAS.filter(w => !vistas.has(w));
  item('telas', conferido && !faltam.length, !conferido ? 'Sem conferência no navegador.' : `Não verificado em ${faltam.join(', ')} px.`);
  item('link', Boolean(validadaEm), linkErro ? `O link público não abriu: ${linkErro}` : 'O link público ainda não foi validado.');
  item('erros', conferido && c.ok && sit !== 'com_erro',
    !conferido ? 'Sem conferência no navegador.' : (c.erros || []).length ? lista(c.erros, 2) : 'O site está com erro.');
  // Informação comercial inventada: o que a avaliação apontou e as afirmações que não estão na ficha (medidas no texto
  // da página montada)
  const suspeitos = [...new Set([...((q && q.inventado) || []), ...((c && c.textos && c.textos.suspeitos) || [])])];
  const verificado = Boolean((c && c.textos) || (q && Array.isArray(q.inventado)));
  item('inventado', verificado && !suspeitos.length, !verificado ? 'A verificação de informação inventada ainda não rodou neste site.' : `Possível informação inventada: ${lista(suspeitos)}.`);
  const d = c && c.demonstracao;
  item('demonstracao', d && d.ok, !d ? 'A identificação da demonstração ainda não foi conferida neste site.' : `Falta ${lista(d.falta || ['a identificação'])}.`);
  item('parecido', !parecido, 'Ficou parecido demais com um site anterior.');
  const falhas = itens.filter(i => !i.ok);
  return { ok: !falhas.length, itens, falhas };
}

/**
 * Status de um site já montado: "Reprovado" com erro crítico (não pode ser aprovado nem enviado), "Aprovado" quando
 * passa na liberação (sai sozinho, se "Aprovar antes" estiver desligado) e, no resto, "Aguardando revisão manual" (só
 * sai com a sua aprovação).
 */
function statusFinal(sit, lib) {
  if (sit === 'com_erro') return 'reprovado';
  return lib && lib.ok ? 'aprovado' : 'revisao_manual';
}

module.exports = {
  SISTEMA, SCHEMA, CRITERIOS, IDS, NOMES, META, REGUA, MAX_PROBLEMAS, CAPTURAS, REGUA_ODONTO, FIM_DO_PADRAO,
  META_MEDIA, TELAS_EXIGIDAS, CONDICOES, STATUS,
  pedido, capturasParaIA, resumoDaConferencia, combinar, situacao, problemasParaRefazer, melhor, portao, statusFinal
};
