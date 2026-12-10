/**
 * O avaliador da metodologia nova de qualidade: avalia o site montado de verdade, com evidências, nos mesmos 10
 * critérios da revisão (src/site/revisao.js), sem baixar o rigor.
 *
 * - Recebe só o que foi montado e medido: as capturas da conferência (src/site/qa.js), cada uma com um rótulo (C1, C2...),
 *   os testes e as medições (M1, M2...), os textos de cada seção da página montada (T1, T2...), a ficha da empresa (para
 *   conferir os fatos) e a primeira tela dos sites anteriores mais parecidos. Não recebe o projeto nem a justificativa do
 *   criador (o "por que combina" da direção criativa).
 * - Cada critério: nota, justificativa e evidências (os rótulos do que foi visto). Nota 9 ou 10 sem evidência não conta:
 *   fica em 8. Abaixo de 9: o problema e onde ele está.
 * - Desempenho e funcionalidades vêm das medições (src/site/qa-uso.js e os testes de uso), não da opinião. Celular,
 *   fluidez e animações: a nota da IA, limitada pelo que foi medido (os tetos). Os outros: a nota da IA.
 * - Da 2ª rodada em diante, recebe também a avaliação anterior, o que o corretor mudou e as capturas de antes (A1, A2...)
 *   das partes mudadas, e diz em cada critério se melhorou, piorou ou ficou igual.
 * - Também lista os pontos fortes (para o corretor preservar), os textos a reescrever e o que parece inventado (a
 *   liberação bloqueia).
 */
const fs = require('fs');
const path = require('path');
const regras = require('../ia-regras');
const revisao = require('./revisao');

const { IDS, NOMES, META } = revisao;
// Os critérios que o sistema calcula pelas medições (a IA não dá nota neles)
const MEDIDOS = ['desempenho', 'funcionalidades'];
const DA_IA = IDS.filter(id => !MEDIDOS.includes(id));
const MAX_SECOES = 10;     // seções capturadas que vão para a IA (cada uma no celular e no computador)
const MAX_TEXTO = 1200;    // letras do texto de cada seção
const MAX_ANTES = 6;       // capturas de antes (as partes mudadas)

// O que olhar em cada critério (as evidências novas: 3 celulares, tablet, seções, testes, uso medido e textos)
const O_QUE = {
  impacto: 'A primeira tela (360, 390 e 430 px, tablet e computador) prende a atenção? Foto ou composição forte, hierarquia clara (título, apoio e botão), cara de agência e não de modelo pronto. Abertura só com texto e cartõezinhos, sem força visual, não passa de 8. Sem foto boa da empresa, a abertura só tipográfica é a certa (a regra das fotos reais): avalie a força da tipografia, do contraste e das informações, sem descontar a falta de imagem. Desenho, ícone grande ou moldura vazia no lugar de foto é erro.',
  personalizacao: 'O site foi pensado para ESTE negócio: textos, seções, fotos, serviços e diferenciais reais da ficha. A composição (a primeira tela e as seções principais) é diferente da dos sites anteriores mostrados, e não um modelo com o nome trocado.',
  identidade: 'Paleta, fontes, fotos e elementos gráficos combinam entre si e com o negócio (cor da marca, clima da casa) e se mantêm coerentes do topo ao rodapé, no agendamento ou pedido e no painel.',
  mobile: 'No celular (360, 390 e 430 px): leitura fácil, títulos que cabem sem ocupar a tela inteira, botões grandes, nada cortado, sobreposto ou escondido, o botão principal na primeira tela, a barra do celular sem cobrir o conteúdo, e o agendamento ou pedido e o painel fáceis de usar.',
  textos: 'Os textos da página montada (T): claros, curtos, específicos e persuasivos, sem chavões, sem o nome e a cidade repetidos demais, sem erro de português e sem nada inventado (compare com a ficha).',
  fluidez: 'A ordem das seções conduz até a ação; ritmo, respiro, alternância de fundos e continuidade entre as seções (as capturas de cada seção), no celular e no computador; e o uso medido no celular lento (quadros atrasados, mudança de layout, blocos que demoram a aparecer).',
  animacoes: 'Pelas medições (M): os blocos aparecem logo ao entrar na tela, as animações são curtas e não repetem sem fim, os botões respondem, o menu rola suave até a seção e, com o movimento reduzido, nada roda e tudo aparece.',
  comercial: 'O dono teria vontade de contratar ao ver? Convites para agendar, pedir ou falar visíveis ao longo da página e fáceis de usar, e os critérios do nicho (abaixo).'
};
// Os critérios de cada nicho (entram em comercial e, quando couber, em textos e personalização)
const NICHOS = {
  odontologia: 'Odontologia: confiança (o CRO quando a ficha tem; nenhuma promessa de resultado; o selo "Imagem ilustrativa" em toda imagem do banco), tratamentos claros e o agendamento à vista e funcionando.',
  barbearia: 'Barbearia: agendamento rápido (serviço, profissional e horário), a equipe, o estilo do lugar e o painel do dono.',
  pizzaria: 'Pizzaria: cardápio claro e sem preço inventado no site (no cardápio do pedido online, os preços de exemplo marcados); o pedido online funcionando de ponta a ponta nas capturas (montar a pizza com tamanho e meio a meio, o carrinho com o total, a finalização com entrega, retirada ou salão e o pagamento, a confirmação com o código e o painel da pizzaria); nos sites sem o pedido online, o pedido pelo WhatsApp com o formulário; horários e entrega iguais aos da ficha.'
};

// Os sites com as fotos reais (a marca fotos: 2 no DNA) não têm imagem de banco: na odontologia, o critério do selo dá
// lugar ao de só fotos da própria clínica
const NICHOS_FOTOS2 = { ...NICHOS, odontologia: NICHOS.odontologia.replace('o selo "Imagem ilustrativa" em toda imagem do banco', 'só fotos da própria clínica, sem imagem de banco') };
if (NICHOS_FOTOS2.odontologia === NICHOS.odontologia) throw new Error('avaliacao: o critério do selo da odontologia mudou (NICHOS_FOTOS2).');
const comFotosReais = (lead) => Boolean(lead && lead.previa && lead.previa.projeto && lead.previa.projeto.criativo && lead.previa.projeto.criativo.fotos === 2);

const SISTEMA = `Você é o avaliador de qualidade da GBL, uma agência que cria sites premium para negócios locais. Você não criou este site: avalie só o que foi montado e medido, como um diretor de criação exigente que decide se o site pode ser mostrado ao dono da empresa. A meta da agência é média 9,5 ou mais e nenhum critério abaixo de 9; a sua função é dizer a verdade sobre o site, não ajudar a chegar na meta.

Você recebe:
- capturas do site montado, cada uma com um rótulo (C1, C2...): a primeira tela no celular (360, 390 e 430 px), no tablet e no computador; a página inteira; cada seção no celular (390 px) e no computador; o agendamento ou o pedido; o painel do dono; e estados (menu aberto, formulário com erro, janela da demonstração, pergunta aberta, foto ampliada, carrossel e abas);
- os testes de uso e as medições do navegador (M1, M2...): os testes em cada largura, o desempenho e a fluidez medidos num celular lento (processador 4x mais lento e rede 4G), o que some no celular e a análise dos textos;
- os textos de cada seção da página montada (T1, T2...);
- a ficha da empresa (dados públicos do Google), para conferir os fatos;
- às vezes, a primeira tela de sites anteriores da GBL parecidos com este (para a personalização) e, da 2ª rodada em diante, as capturas de antes (A1, A2...) das partes que mudaram.

Dê a nota de 0 a 10 nestes 8 critérios (desempenho e funcionalidades o sistema calcula pelas medições):
${DA_IA.map(id => `- ${id} (${NOMES[id]}): ${O_QUE[id]}`).join('\n')}

Critérios de cada nicho (entram em comercial e, quando couber, em textos e personalização):
${Object.values(NICHOS).map(t => `- ${t}`).join('\n')}

Como dar cada nota:
- 10: excepcional, nada a melhorar. 9: nível de agência, pronto para mostrar ao dono. 7 a 8: bom, mas com problema visível. 5 a 6: fraco. Abaixo de 5: ruim.
- Toda nota precisa de "justificativa" concreta e de "evidencias": os rótulos do que você viu, cada um com o que mostra (ex.: "C2: o título ocupa 5 linhas na primeira tela", "C9: a seção de serviços só tem texto", "M4: 38% dos quadros atrasados na rolagem", "T3: 'atendimento de qualidade' serve para qualquer empresa"). Nota 9 ou 10 sem evidência não conta: o sistema limita a 8.
- Abaixo de 9: "problema" (o que está errado, numa frase que um corretor entenda: diga o que está errado, não só que pode melhorar) e "onde" (o rótulo e a parte: a seção, o texto, a largura).
- Com 9: "para10" (o que falta para 10, numa frase concreta que um corretor possa fazer: o que mudar e onde, com o rótulo). Com 10 ou abaixo de 9, deixe vazio.
- Seja exigente, justo e consistente: o mesmo site com os mesmos problemas recebe as mesmas notas. Só aponte o que aparece nas capturas, nas medições ou nos textos.
- As medições são confiáveis: não as contradiga. Os tetos das medições já limitam celular, fluidez e animações: não desconte de novo pelo mesmo problema medido.
- Não desconte: as etiquetas "exemplo" no cardápio ou nos serviços (o dono troca pelos dele), os preços de exemplo marcados no cardápio do pedido online da pizzaria (são da demonstração), os pacientes, clientes, agendamentos e pedidos fictícios marcados no painel e no agendamento da demonstração (o painel mostra como funciona; os dados reais chegam na versão oficial), a faixa "Demonstração não oficial GBL", a falta de preços e de logo (o Google não traz), o modo demonstração dos botões (é proposital), fotos tiradas por clientes (são as que existem), a falta de avaliações, nota, estrelas e depoimentos (regra da GBL: o site não fala de avaliações) e o horário de funcionamento só no cartão de localização (proposital).
- Acentos: as capturas são reduzidas e comprimidas, e em letra pequena o acento de "í" ou "ú" pode sumir nelas. O nome e o endereço da empresa vêm da ficha, com os acentos dela, em todas as páginas (o site, o rodapé, o agendamento e o painel): só desconte acento faltando quando ele falta também nos textos (T).
- Desconte: título genérico, textos que serviriam para qualquer empresa, foto ruim em destaque, contraste fraco, seções repetitivas, muito espaço vazio, visual de modelo pronto, botão principal escondido, o que aparece no computador e some no celular, informação inventada, qualquer menção a avaliações, nota ou elogios de clientes, e o horário repetido fora do cartão de localização.
- "comparacao": da 2ª rodada em diante, comece com "melhorou", "piorou" ou "igual" em relação à avaliação anterior e diga a evidência; na primeira avaliação, deixe vazio. Avalie pelas capturas novas: não repita a nota anterior por costume.

Além das notas:
- pontosFortes: até 5 pontos que estão bons e precisam ficar como estão, cada um com o rótulo onde aparece.
- reescrever: os textos que precisam ser reescritos, um por um: onde (o rótulo T e a parte), o texto atual (copiado da página) e o motivo.
- inventado: as afirmações da página que não estão na ficha nem nas capturas: números, anos, prêmios, certificações, especialidades, serviços, resultados e promessas. Só fatos verificáveis (não adjetivos). Vazio se não houver.
- resumo: 1 a 2 frases com a impressão geral.`;

// ─── Schema ───────────────────────────────────────────────────────────────────
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: 'string' };
const lista = (items) => ({ type: 'array', items });
const NOTA = obj({ nota: { type: 'integer' }, justificativa: str, evidencias: lista(str), problema: str, onde: str, para10: str, comparacao: str });
const SCHEMA = obj({
  notas: obj(Object.fromEntries(DA_IA.map(id => [id, NOTA]))),
  pontosFortes: lista(str),
  reescrever: lista(obj({ onde: str, texto: str, motivo: str })),
  inventado: lista(str),
  resumo: str
});

// ─── O material da avaliação ─────────────────────────────────────────────────
// Os estados (só no celular de 390 px) e as telas do agendamento, do pedido e do painel
const ESTADOS = [
  ['estado-menu.jpg', 'Menu aberto no celular (390 px)'],
  ['estado-form-erro.jpg', 'Formulário enviado vazio no celular (390 px): os avisos de erro'],
  ['estado-form-preenchido.jpg', 'Pedido preenchido no celular (390 px)'],
  ['estado-form-demo.jpg', 'Pedido enviado no celular (390 px): a janela da demonstração'],
  ['estado-demo.jpg', 'Janela da demonstração aberta no celular (390 px)'],
  ['estado-pergunta.jpg', 'Pergunta aberta no celular (390 px)'],
  ['estado-foto.jpg', 'Foto ampliada no celular (390 px)'],
  ['estado-carrossel.jpg', 'Carrossel depois do clique no celular (390 px)'],
  ['estado-abas.jpg', 'Abas depois do clique no celular (390 px)']
];
const FLUXOS = [
  ['agendar-390-servico.jpg', 'Agendamento no celular (390 px): a escolha do serviço'],
  ['agendar-390-horario.jpg', 'Agendamento no celular (390 px): a escolha do horário'],
  ['agendar-390-confirmado.jpg', 'Agendamento no celular (390 px): a confirmação'],
  ['agendar-1440-horario.jpg', 'Agendamento no computador: a escolha do horário'],
  ['painel-390-inicio.jpg', 'Painel do dono no celular (390 px): o início'],
  ['painel-1440-agenda.jpg', 'Painel do dono no computador: a agenda'],
  // Pizzaria com os pedidos online: o cardápio do pedido, a pizza montada, o carrinho, a revisão, o pedido feito e o
  // painel de pedidos (as capturas só existem nos sites com os pedidos online)
  ['pedido-390-cardapio.jpg', 'Pedido online no celular (390 px): o cardápio'],
  ['pedido-390-item.jpg', 'Pedido online no celular (390 px): a pizza montada (tamanho, sabores, borda)'],
  ['pedido-390-carrinho.jpg', 'Pedido online no celular (390 px): o carrinho'],
  ['pedido-390-revisao.jpg', 'Pedido online no celular (390 px): a revisão antes de enviar'],
  ['pedido-390-confirmado.jpg', 'Pedido online no celular (390 px): o pedido feito, com o código e as etapas'],
  ['pedido-1440-cardapio.jpg', 'Pedido online no computador: o cardápio com o carrinho ao lado'],
  ['painel-390-pedidos.jpg', 'Painel de pedidos no celular (390 px): os pedidos'],
  ['painel-1440-pedidos.jpg', 'Painel de pedidos no computador: o quadro dos pedidos']
];

/**
 * As capturas da conferência na ordem da avaliação, com o rótulo de cada uma (C1, C2...): as primeiras telas, a página
 * inteira, cada seção (celular e computador), o agendamento, o painel e os estados. Só as que existem na pasta.
 * Devolve [{ rotulo, arquivo, legenda }].
 */
function capturasDaConferencia(pasta, conf = {}) {
  const lista = [];
  const add = (arquivo, legenda) => {
    if (!arquivo || lista.some(x => x.arquivo === arquivo) || !fs.existsSync(path.join(pasta, arquivo))) return;
    lista.push({ rotulo: `C${lista.length + 1}`, arquivo, legenda });
  };
  add('celular-topo.jpg', 'Primeira tela no celular de 360 px');
  add('celular-390-topo.jpg', 'Primeira tela no celular de 390 px');
  add('celular-430-topo.jpg', 'Primeira tela no celular de 430 px');
  add('tablet-topo.jpg', 'Primeira tela no tablet (768 px)');
  add('computador-topo.jpg', 'Primeira tela no computador (1440 px)');
  add('celular-390-pagina.jpg', 'Página inteira no celular (390 px), em colunas: leia de cima para baixo, da coluna da esquerda para a da direita');
  add('computador-pagina.jpg', 'Página inteira no computador, reduzida, em colunas');
  (conf.secoes || []).slice(0, MAX_SECOES).forEach((s, i) => {
    const nome = s.titulo || s.id || s.c || '';
    add(s.celular, `Seção ${i + 1}${nome ? ` (${nome})` : ''} no celular (390 px)`);
    add(s.computador, `Seção ${i + 1}${nome ? ` (${nome})` : ''} no computador`);
  });
  for (const [a, l] of FLUXOS) add(a, l);
  for (const [a, l] of ESTADOS) add(a, l);
  return lista;
}

/** As medições e os testes em linhas, com o rótulo de cada uma (M1, M2...). */
function medicoesDaConferencia(conf) {
  return revisao.resumoDaConferencia(conf).split('\n').map(s => s.trim()).filter(Boolean).map((texto, i) => ({ rotulo: `M${i + 1}`, texto }));
}

/** Os textos de cada seção da página montada, com o rótulo (T1, T2...). */
function textosDaConferencia(conf) {
  const secoes = (conf && conf.textos && conf.textos.secoes) || [];
  return secoes.filter(s => s && s.texto).map((s, i) => ({
    rotulo: `T${i + 1}`, titulo: s.titulo || s.id || s.c || '', arte: s.arte || '',
    texto: String(s.texto).length > MAX_TEXTO ? `${String(s.texto).slice(0, MAX_TEXTO)}...` : String(s.texto)
  }));
}

const imagem = (base64) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } });
const ler = (pasta, arquivo) => { try { return fs.readFileSync(path.join(pasta, arquivo)).toString('base64'); } catch (e) { return ''; } };

/** A avaliação anterior em texto (da 2ª rodada em diante): a nota e o problema de cada critério. */
function resumoAnterior(q) {
  if (!q || !q.notas) return '';
  return IDS.map(id => {
    const n = q.notas[id] || {};
    if (n.nota === null || n.nota === undefined) return `- ${id}: sem nota`;
    const det = n.nota < META ? (n.problema || n.motivo || '') : (n.justificativa || '');
    return `- ${id}: ${n.nota}${n.medido ? ' (medido)' : ''}${det ? `. ${det}` : ''}`;
  }).join('\n');
}

/**
 * O pedido da avaliação. conf: a conferência desta versão (com as seções e os textos); pasta: as capturas dela.
 * Opções: padrao (odontologia: as capturas do padrão de qualidade, que vão antes, com a régua e o cache); vizinhos
 * ([{ legenda, base64 }]: a primeira tela dos sites anteriores mais parecidos); historico (da 2ª rodada em diante:
 * { rodada, anterior (a qualidade anterior), mudancas: [textos], antes: [{ legenda, arquivo, pasta }] }).
 * Devolve { blocos, rotulos: { C1: arquivo... } (as capturas) e validos (Set com todos os rótulos C, M e T) }.
 */
function pedido(lead, conf, pasta, { padrao = null, vizinhos = [], historico = null } = {}) {
  const blocos = [];
  const fotos2 = comFotosReais(lead);
  const comPadrao = Boolean(lead && lead.segment === 'odontologia' && padrao && padrao.capturas && padrao.capturas.length);
  if (comPadrao) {
    blocos.push({ type: 'text', text: revisao.REGUA_ODONTO });
    padrao.capturas.forEach((c, i) => {
      blocos.push({ type: 'text', text: `Padrão ${i + 1}: ${c.legenda}` });
      blocos.push(imagem(c.base64));
    });
    blocos.push({ type: 'text', text: revisao.FIM_DO_PADRAO, cache_control: { type: 'ephemeral', ttl: '1h' } });
  }
  const capturas = capturasDaConferencia(pasta, conf);
  const rotulos = {};
  const validos = new Set();
  for (const c of capturas) {
    const b64 = ler(pasta, c.arquivo);
    if (!b64) continue;
    blocos.push({ type: 'text', text: `${c.rotulo}: ${c.legenda}` });
    blocos.push(imagem(b64));
    rotulos[c.rotulo] = c.arquivo;
    validos.add(c.rotulo);
  }
  const viz = (vizinhos || []).filter(v => v && v.base64);
  if (viz.length) {
    blocos.push({ type: 'text', text: 'A seguir, só para comparar a personalização: a primeira tela de sites anteriores da GBL parecidos com este, pelas medições. São de outras empresas: não são modelos a seguir e não contam como evidência deste site.' });
    viz.forEach((v, i) => { blocos.push({ type: 'text', text: `V${i + 1}: ${v.legenda}` }); blocos.push(imagem(v.base64)); });
  }
  const antes = historico && Array.isArray(historico.antes) ? historico.antes.slice(0, MAX_ANTES) : [];
  let nAntes = 0;
  for (const a of antes) {
    const b64 = a && ler(a.pasta, a.arquivo);
    if (!b64) continue;
    nAntes++;
    blocos.push({ type: 'text', text: `A${nAntes}: antes da correção (versão anterior), ${a.legenda}` });
    blocos.push(imagem(b64));
  }
  const medicoes = medicoesDaConferencia(conf);
  medicoes.forEach(m => validos.add(m.rotulo));
  const textos = textosDaConferencia(conf);
  textos.forEach(t => validos.add(t.rotulo));
  const partes = [
    `<ficha>\n${regras.ficha(lead)}\n</ficha>`,
    `<medicoes>\n${medicoes.map(m => `${m.rotulo}: ${m.texto}`).join('\n')}\n</medicoes>`,
    textos.length ? `<textos_da_pagina>\n${textos.map(t => `${t.rotulo}${t.titulo ? ` (${t.titulo})` : ''}:\n${t.texto}`).join('\n\n')}\n</textos_da_pagina>` : 'Os textos da página não foram lidos nesta conferência: avalie os textos pelas capturas.',
    lead && NICHOS[lead.segment] ? `Este site é do nicho: ${(fotos2 ? NICHOS_FOTOS2 : NICHOS)[lead.segment]}` : ''
  ];
  // As fotos do Google aparecem ao vivo só para quem abre o site: a conferência recebe um bloco neutro no lugar de cada
  // uma (a regra do Google não permite mandar as fotos para a IA)
  const fotosDoSite = lead && lead.previa && Array.isArray(lead.previa.fotos) ? lead.previa.fotos : [];
  if (fotosDoSite.some(f => f && !f.real)) {
    partes.push('Fotos do Google: os blocos cinza com o ícone de foto são as fotos do Google da empresa, que o site mostra ao vivo para quem abre (a regra do Google não permite mandar essas fotos para análise), e "Autor da foto" é o lugar do nome de quem publicou. Não desconte pelos blocos cinza nem pela cor deles: avalie o lugar, o tamanho e o recorte de cada foto na página, e não a foto em si.');
  }
  // As fotos reais: as autorizadas aparecem de verdade nas capturas, e o que se vê em cada uma vem da análise da foto
  // (para conferir se o texto combina e se nada foi inventado a partir dela)
  if (fotos2) {
    const veem = require('./criativo/fotos').oQueSeVe(lead);
    partes.push(`Fotos reais: este site usa só fotos da própria empresa, sem nenhuma imagem de banco ou ilustrativa (onde falta foto, a seção fica só com tipografia e cor, de propósito: nada desenhado no lugar da foto, nem ícone grande, nem quadro reservado; não desconte por isso). ${veem.length
      ? `As fotos autorizadas pela empresa aparecem de verdade nas capturas. O que se vê em cada uma, pela análise da foto:\n${require('./criativo/fotos').textoDoQueSeVe(veem)}\nConfira se o texto de cada seção com foto combina com o que se vê nela. O que a página afirma a partir de uma foto e que a foto e a ficha não sustentam vai em "inventado". Desconte texto por cima de foto que ficou difícil de ler e foto repetida em mais de uma seção.`
      : 'Nenhuma foto autorizada pela empresa neste site.'}`);
  }
  if (lead && lead.segment === 'odontologia' && fotos2) {
    partes.push('Odontologia: nenhuma foto aparece como resultado de tratamento. Sem retrato autorizado, o dentista aparece num bloco tipográfico e a equipe em placas numeradas, sem rosto: é de propósito.');
  } else if (lead && lead.segment === 'odontologia') {
    partes.push('Odontologia: as imagens com o selo "Imagem ilustrativa" vêm de um banco de imagens licenciado e são de propósito (sem foto boa do consultório, o site usa uma imagem marcada). Não desconte por serem ilustrativas. Desconte em personalização e em textos se uma delas aparecer no lugar do dentista, da equipe ou da estrutura do consultório, como resultado de tratamento, ou sem o selo. Sem retrato autorizado, o dentista aparece num bloco tipográfico e a equipe em placas numeradas, sem rosto: também é de propósito.');
  }
  if (viz.length) {
    partes.push('Personalização: compare a composição deste site com a dos sites anteriores mostrados (V): a primeira tela (onde ficam o título, a foto e o botão e como se organizam) e a ordem e o desenho das seções principais. Desconte se a composição for a mesma de um deles, mesmo com outras cores, fotos e textos. Não desconte pelas peças que todo site da GBL tem: o cabeçalho, os botões, o rodapé, o cartão de localização, a faixa de demonstração e a barra de agendar ou de pedir.');
  }
  if (historico && historico.anterior) {
    partes.push(`Esta é a rodada ${historico.rodada || 2} da avaliação. A avaliação anterior:\n<avaliacao_anterior>\n${resumoAnterior(historico.anterior)}\n</avaliacao_anterior>\nO que o corretor mudou desde então:\n<mudancas>\n${(historico.mudancas || []).map(m => `- ${m}`).join('\n') || '- (nada informado)'}\n</mudancas>${nAntes ? '\nAs capturas A mostram essas partes antes da correção; as capturas C são todas novas.' : ''}\nEm cada critério, preencha "comparacao" (melhorou, piorou ou igual, com a evidência).`);
  }
  partes.push(comPadrao ? 'Avalie o site, comparando o acabamento com o do padrão, e dê as notas com as evidências.' : 'Avalie o site e dê as notas com as evidências.');
  blocos.push({ type: 'text', text: partes.filter(Boolean).join('\n\n') });
  return { blocos, rotulos, validos };
}

// ─── Notas ────────────────────────────────────────────────────────────────────
const limpa = (s, max = 300) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
const nota0a10 = (v) => Math.max(0, Math.min(10, Math.round(Number(v)) || 0));
const ROTULO = /\b([CMT])(\d{1,2})\b/g;

/** A evidência cita pelo menos um rótulo que existe (uma captura, uma medição ou um texto deste site)? */
function temEvidencia(evidencias, validos) {
  for (const e of evidencias || []) {
    ROTULO.lastIndex = 0;
    let m;
    while ((m = ROTULO.exec(String(e)))) if (!validos || validos.has(`${m[1]}${m[2]}`)) return true;
  }
  return false;
}

/** A nota medida de desempenho ou de funcionalidades (null quando a conferência não mediu). */
function medida(id, conf) {
  if (!conf || !conf.disponivel) return null;
  const tetos = conf.tetos || {};
  const motivos = ((conf.motivosTeto || {})[id] || []).slice(0, 3);
  if (id === 'desempenho') {
    const d = conf.uso && conf.uso.desempenho;
    if (!d) return null;
    const nota = Math.min(Number.isFinite(d.nota) ? d.nota : 10, Number.isFinite(tetos.desempenho) ? tetos.desempenho : 10);
    const c = conf.uso.carregamento || {};
    const valores = c.lcpMs !== undefined ? `LCP ${c.lcpMs} ms, CLS ${c.cls}, bloqueio ${c.tbtMs} ms e peso inicial ${c.pesoKb} KB no celular lento` : 'medido no celular lento';
    return { nota, motivo: limpa(nota >= 10 ? `Excelente: ${valores}.` : `${motivos.join(' ') || `Medido: ${valores}.`}`, 400), evidencias: [valores] };
  }
  if (id === 'funcionalidades') {
    const testes = Array.isArray(conf.testes) ? conf.testes : null;
    if (!testes || !testes.length) return null;
    const nota = Number.isFinite(tetos.funcionalidades) ? tetos.funcionalidades : 10;
    const aprovados = testes.filter(t => t.ok && !t.naoSeAplica).length;
    const falhos = testes.filter(t => !t.ok);
    const desc = falhos.length
      ? `Falharam: ${falhos.slice(0, 3).map(t => `${t.nome} (${t.largura} px${t.essencial === false ? ', secundário' : ''})${t.detalhe ? `: ${t.detalhe}` : ''}`).join('; ')}.`
      : `Todos os ${aprovados} testes de uso passaram em 360, 390 e 1440 px.`;
    return { nota, motivo: limpa(desc, 400), evidencias: [`${aprovados} testes aprovados, ${falhos.length} falharam`] };
  }
  return null;
}

/**
 * Junta a resposta da IA com as medições. validos: os rótulos que existem (o pedido devolve). Devolve a qualidade no
 * formato da revisão (o painel, a liberação e o histórico leem igual) com os campos novos:
 * { notas: { id: { nota, ia, teto, medido, semEvidencia, justificativa, evidencias, problema, onde, comparacao, motivo,
 *   correcao } }, media, minima, abaixo, completa, resumo, pontosFortes, reescrever, inventado, metodo: 'avaliador' }.
 */
function combinar(json, conf, { validos = null } = {}) {
  const tetos = (conf && conf.tetos) || {};
  const motivosTeto = (conf && conf.motivosTeto) || {};
  const notas = {};
  for (const id of IDS) {
    if (MEDIDOS.includes(id)) {
      const m = medida(id, conf);
      notas[id] = m
        ? { nota: m.nota, ia: null, teto: m.nota, medido: true, semEvidencia: false, justificativa: m.motivo, evidencias: m.evidencias, problema: m.nota < META ? m.motivo : '', onde: '', comparacao: '', motivo: m.motivo, correcao: '' }
        : { nota: null, ia: null, teto: 10, medido: true, semEvidencia: false, justificativa: '', evidencias: [], problema: '', onde: '', comparacao: '', motivo: 'Sem medição na conferência.', correcao: '' };
      continue;
    }
    const n = json && json.notas && json.notas[id];
    const ia = n ? nota0a10(n.nota) : null;
    const teto = Number.isFinite(tetos[id]) ? tetos[id] : 10;
    let nota = ia === null ? null : Math.min(ia, teto);
    const evidencias = n && Array.isArray(n.evidencias) ? n.evidencias.map(e => limpa(e, 200)).filter(Boolean).slice(0, 6) : [];
    let problema = n ? limpa(n.problema) : '';
    const justificativa = n ? limpa(n.justificativa, 400) : '';
    // A nota caiu pelas medições: o problema é o que o navegador mediu (a IA tinha dado mais)
    if (nota !== null && teto < ia) problema = limpa(`${(motivosTeto[id] || []).join(' ') || problema} (A avaliação deu ${ia}; limitada a ${teto} pelas medições do navegador.)`, 400);
    // Nota 9 ou 10 sem evidência não conta
    const semEvidencia = nota !== null && nota >= META && !temEvidencia(evidencias, validos);
    if (semEvidencia) {
      problema = `A avaliação deu ${nota} sem evidência (captura, medição ou texto): a nota não conta e fica em ${META - 1}.`;
      nota = META - 1;
    }
    if (nota !== null && nota < META && !problema) problema = justificativa;
    notas[id] = {
      nota, ia, teto, medido: false, semEvidencia, justificativa, evidencias, problema: nota !== null && nota < META ? problema : '',
      onde: n ? limpa(n.onde, 160) : '', comparacao: n ? limpa(n.comparacao, 240) : '',
      // Com 9: o que falta para 10 (o corretor sobe a média para 9,5 por aqui quando nenhum critério está abaixo de 9)
      para10: n && nota === META ? limpa(n.para10, 240) : '',
      motivo: nota !== null && nota < META ? problema : justificativa, correcao: ''
    };
  }
  const validas = IDS.map(id => notas[id].nota).filter(v => v !== null);
  const media = validas.length ? validas.reduce((s, v) => s + v, 0) / validas.length : null;
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    notas,
    media: media === null ? null : Math.round(media * 10) / 10,
    minima: validas.length ? Math.min(...validas) : null,
    abaixo: IDS.filter(id => notas[id].nota !== null && notas[id].nota < META),
    completa: validas.length === IDS.length,
    resumo: json ? limpa(json.resumo, 400) : '',
    pontosFortes: arr(json && json.pontosFortes).map(p => limpa(p, 160)).filter(Boolean).slice(0, 5),
    reescrever: arr(json && json.reescrever).filter(r => r && r.texto).map(r => ({ onde: limpa(r.onde, 120), texto: limpa(r.texto, 300), motivo: limpa(r.motivo, 200) })).slice(0, 12),
    inventado: arr(json && json.inventado).map(x => limpa(x, 200)).filter(Boolean).slice(0, 8),
    metodo: 'avaliador'
  };
}

/**
 * O quanto falta para o padrão: os pontos que faltam nos critérios abaixo de 9 e, com todos em 9 ou mais, os pontos que
 * faltam para a média 9,5. 0 = as notas passam. Sem as 10 notas: Infinity.
 */
function falta(q) {
  if (!q || !q.completa) return Infinity;
  const n = IDS.map(id => q.notas[id].nota);
  const abaixo = n.reduce((s, v) => s + Math.max(0, META - v), 0);
  const soma9 = n.reduce((s, v) => s + Math.max(v, META), 0);
  return abaixo + Math.max(0, revisao.META_MEDIA * IDS.length - soma9);
}

/** As notas desta avaliação passam no padrão (média 9,5 e nenhuma abaixo de 9)? */
function notasPassam(q) {
  if (!q || !q.completa) return false;
  const n = IDS.map(id => q.notas[id].nota);
  return Math.min(...n) >= META && n.reduce((s, v) => s + v, 0) / n.length >= revisao.META_MEDIA;
}

/**
 * Regressão entre duas avaliações: os critérios que estavam com 9 ou mais e caíram abaixo de 9 (as medidas também), e
 * os testes de uso que passavam e falharam. Devolve [textos] (vazio: nenhuma regressão).
 */
function regressoes(antes, depois, confAntes, confDepois) {
  const r = [];
  if (antes && depois && antes.notas && depois.notas) {
    for (const id of IDS) {
      const a = antes.notas[id] && antes.notas[id].nota;
      const d = depois.notas[id] && depois.notas[id].nota;
      if (Number.isFinite(a) && a >= META && Number.isFinite(d) && d < META) r.push(`${NOMES[id]} caiu de ${a} para ${d}${depois.notas[id].problema ? ` (${depois.notas[id].problema})` : ''}`);
    }
  }
  const ok = new Set(((confAntes && confAntes.testes) || []).filter(t => t.ok && !t.naoSeAplica).map(t => `${t.nome}|${t.largura}`));
  for (const t of (confDepois && confDepois.testes) || []) {
    if (!t.ok && ok.has(`${t.nome}|${t.largura}`)) r.push(`O teste "${t.nome}" (${t.largura} px) passava e falhou${t.detalhe ? `: ${t.detalhe}` : ''}`);
  }
  if (confAntes && confDepois && confAntes.ok && confDepois.disponivel && !confDepois.ok) r.push(`Erro técnico novo: ${(confDepois.erros || []).slice(0, 2).join(' | ')}`);
  return r;
}

/**
 * A confirmação: a segunda avaliação, sem o histórico, das mesmas capturas. O site só fica "Aprovado" se as duas
 * passarem; fica guardada a de média menor (nada de escolher a nota mais alta). Devolve { confirmada, qualidade }.
 */
function confirmar(primeira, segunda) {
  const confirmada = notasPassam(primeira) && notasPassam(segunda);
  if (!confirmada) return { confirmada: false, qualidade: notasPassam(segunda) ? primeira : segunda };
  return { confirmada: true, qualidade: (segunda.media ?? 0) <= (primeira.media ?? 0) ? segunda : primeira };
}

module.exports = {
  SISTEMA, SCHEMA, MEDIDOS, DA_IA, O_QUE, NICHOS, NICHOS_FOTOS2, MAX_SECOES,
  capturasDaConferencia, medicoesDaConferencia, textosDaConferencia, pedido, combinar, medida, temEvidencia, falta, notasPassam, regressoes, confirmar, resumoAnterior
};
