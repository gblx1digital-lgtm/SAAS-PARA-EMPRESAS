/**
 * Testes da biblioteca dos sites (src/site), sem internet e sem navegador:
 * - contraste de todas as paletas (com cores de marca difíceis) e fontes de cada par;
 * - regras do projeto da IA (o que o sistema arruma sozinho e o que volta para a reescrita);
 * - todas as aberturas e variantes de seção montam, em modo demonstração e oficial;
 * - escurecido da foto da abertura conforme o brilho dela;
 * - nota final = a menor entre a da IA e o teto das medições, com o motivo medido;
 * - formato do pedido: schema sem listas de opções e o plano B sem schema (molde e leitura do JSON).
 * A conferência no navegador (Chromium) roda na demonstração local e no sistema publicado.
 */
const fs = require('fs');
const temas = require('../src/site/temas');
const pj = require('../src/site/projeto');
const pagina = require('../src/site/pagina');
const revisao = require('../src/site/revisao');
const exportar = require('../src/site/exportar');
const { CONTEUDO: ICONES } = require('../src/site/icones');
const formato = require('../src/ia-formato');
const regras = require('../src/ia-regras');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const digitos = (t) => String(t || '').replace(/\D/g, '');

// ─── 1. Cores e fontes ────────────────────────────────────────────────────────
const MARCAS = ['', '#FFD400', '#00FF00', '#111111', '#F2F2F2', '#7A1F1F', '#0055FF', '#FF6A00'];
for (const id of Object.keys(temas.PALETAS)) {
  const ruins = [];
  for (const marca of MARCAS) {
    for (const [nome, a, b, min] of temas.paresDeContraste(temas.cores(id, marca))) {
      const c = temas.contraste(a, b);
      if (!(c >= min - 0.01)) ruins.push(`${marca || 'sem marca'}: ${nome} ${c.toFixed(2)} < ${min}`);
    }
  }
  check(`contraste: paleta ${id} (com ${MARCAS.length - 1} cores de marca)`, !ruins.length, ruins.slice(0, 3).join('; '));
}
{
  const mapa = temas.arquivosDeFontes();
  const faltando = Object.entries(mapa).filter(([, f]) => !fs.existsSync(f)).map(([a]) => a);
  check('fontes: todos os arquivos dos pares existem (servidos pelo próprio sistema)', !faltando.length, faltando.join(', '));
  const muitos = Object.keys(temas.PARES).filter(id => temas.fontesDoPar(id, '').faces.split('@font-face').length - 1 > 4);
  check('fontes: cada site carrega no máximo 4 arquivos', !muitos.length, muitos.join(', '));
}

// ─── 2. Projeto da IA: conferência ────────────────────────────────────────────
const CASOS = [
  { nome: 'pizzaria', lead: fx.PIZZARIA, projeto: fx.PROJETO_PIZZARIA },
  { nome: 'hamburgueria', lead: fx.HAMBURGUERIA, projeto: fx.PROJETO_HAMBURGUERIA },
  { nome: 'clínica', lead: fx.CLINICA, projeto: fx.PROJETO_CLINICA },
  { nome: 'barbearia', lead: fx.BARBEARIA, projeto: fx.PROJETO_BARBEARIA }
];
const fotosDoProjeto = (p) => p.direcao.fotos.length;
for (const c of CASOS) {
  const r = pj.conferir(copia(c.projeto), c.lead, { totalFotos: fotosDoProjeto(c.projeto) });
  check(`projeto: o de exemplo (${c.nome}) passa sem problemas`, r.problemas.length === 0, r.problemas.join(' | '));
  // Odontologia: as seções saem com os nomes do catálogo dela (o formulário vira o agende; src/site/odontologia-estrutura.js)
  const form = c.lead.segment === 'odontologia' ? 'agende' : 'formulario';
  check(`projeto: ${c.nome} com chamada final por último e ${form === 'agende' ? 'o agende (nomes da odontologia)' : 'formulário'}`, r.projeto.secoes[r.projeto.secoes.length - 1].tipo === 'final' && r.projeto.secoes.some(s => s.tipo === form));
  const padrao = pj.conferir(pj.projetoPadrao(c.lead, { totalFotos: 0 }), c.lead, { totalFotos: 0 });
  check(`projeto padrão do nicho (${c.nome}) passa sem problemas`, padrao.problemas.length === 0, padrao.problemas.join(' | '));
  const onde = padrao.projeto.textos.perguntas.itens.find(q => /Onde/.test(q.pergunta));
  check(`projeto padrão (${c.nome}): endereço nas perguntas sem o CEP`, Boolean(onde) && !/\d{5}-\d{3}/.test(onde.resposta) && onde.resposta.includes(c.lead.address.split(',')[0]), onde && onde.resposta);
}
{
  const base = () => copia(fx.PROJETO_PIZZARIA);
  const conf = (p, lead = fx.PIZZARIA, totalFotos = 0) => pj.conferir(p, lead, { totalFotos });
  const comTexto = (campo, valor) => { const p = base(); p.textos.abertura[campo] = valor; return conf(p).problemas.join(' '); };
  check('projeto: preço volta para a reescrita', /preço/.test(comTexto('subtitulo', 'Pizza grande por R$ 45 na terça.')));
  check('projeto: telefone volta para a reescrita', /telefones/.test(comTexto('subtitulo', 'Ligue 11 98765-4321 e peça já.')));
  check('projeto: link volta para a reescrita', /links/.test(comTexto('subtitulo', 'Veja mais em www.pizzaria.com.br agora.')));
  check('projeto: emoji volta para a reescrita', /emojis/.test(comTexto('subtitulo', 'A melhor massa da vila 🍕 todo dia.')));
  check('projeto: chavão volta para a reescrita', /chavões/.test(comTexto('subtitulo', 'Bem-vindo à nossa casa, venha conferir.')));
  check('projeto: título grande demais volta para a reescrita', /tamanho máximo/.test(comTexto('titulo', 'Massa fininha '.repeat(12))));

  let p = base();
  p.direcao.paleta = 'inexistente'; p.direcao.fontes = 'comic'; p.direcao.abertura = 'imersiva'; p.direcao.capa = 3;
  let r = conf(p);
  check('projeto: paleta e fontes inválidas viram as do nicho', Boolean(temas.PALETAS[r.projeto.direcao.paleta]) && Boolean(temas.PARES[r.projeto.direcao.fontes]));
  check('projeto: abertura com foto, sem fotos, vira tipográfica', r.projeto.direcao.abertura === 'tipografica' && r.projeto.direcao.capa === 0);

  p = base();
  p.secoes.splice(1, 0, { tipo: 'galeria', variante: 'mosaico' });
  p.textos.galeria = { rotulo: 'Fotos', titulo: 'A casa' };
  check('projeto: galeria só com 3 fotos boas ou mais', !conf(p, fx.PIZZARIA, 0).projeto.secoes.some(s => s.tipo === 'galeria'));
  r = conf(copia(p), { ...fx.PIZZARIA, photos: [] }, 2);
  check('projeto: com 2 fotos (sem classificar), pede para classificar', r.problemas.some(x => /Classifique todas as 2 fotos/.test(x)), r.problemas.join(' | '));

  p = base();
  p.secoes.splice(1, 0, { tipo: 'avaliacoes', variante: 'destaque' });
  p.textos.avaliacoes = { rotulo: 'Avaliações', titulo: 'O que os clientes mais elogiam', elogios: ['Massa fininha e borda crocante'] };
  r = conf(p);
  check('projeto: a seção de avaliações não existe mais (sai sozinha, sem reescrita)', !r.projeto.secoes.some(s => s.tipo === 'avaliacoes') && !('avaliacoes' in r.projeto.textos) &&
    !r.problemas.length && !pj.SECOES.avaliacoes && pj.SECOES.provas.join() === 'faixa', r.problemas.join(' | '));

  p = base();
  p.direcao.abertura = 'mosaico'; p.direcao.capa = 1;
  p.direcao.fotos = [{ n: 1, uso: 'galeria', alt: 'Forno' }, { n: 2, uso: 'nao_usar', alt: '' }];
  r = conf(p, fx.PIZZARIA, 2);
  check('projeto: mosaico com menos de 3 fotos boas vira dividida', r.projeto.direcao.abertura === 'dividida', r.projeto.direcao.abertura);

  p = base();
  p.textos.catalogo.itens[0] = { nome: 'Pizza de rúcula com tomate seco', descricao: 'Rúcula fresca e tomate seco.', categoria: 'Salgadas', icone: 'pizza', origem: 'citado' };
  p.textos.catalogo.itens[1].origem = 'elogiado'; // "Quatro queijos", como nos projetos de antes da regra
  p.textos.catalogo.itens[4].origem = 'elogiado'; // "Frango com catupiry": ninguém citou
  r = conf(p);
  const origem = (nome) => r.projeto.textos.catalogo.itens.find(i => i.nome === nome).origem;
  check('projeto: item "citado" que ninguém citou vira "exemplo"', origem('Pizza de rúcula com tomate seco') === 'exemplo');
  check('projeto: o antigo "elogiado" vira "citado" (se as avaliações citam) ou "exemplo"', origem('Quatro queijos') === 'citado' && origem('Frango com catupiry') === 'exemplo' &&
    pj.ORIGENS.join() === 'citado,exemplo');

  p = base();
  p.secoes = [{ tipo: 'final', variante: 'cor' }, { tipo: 'catalogo', variante: 'cardapio' }, { tipo: 'catalogo', variante: 'grade' }];
  r = conf(p);
  const tipos = r.projeto.secoes.map(s => s.tipo);
  check('projeto: seções obrigatórias entram, sem repetir, e a final fica por último', tipos.filter(t => t === 'catalogo').length === 1 && tipos[tipos.length - 1] === 'final' &&
    ['beneficios', 'sobre', 'perguntas', 'formulario', 'localizacao'].every(t => tipos.includes(t)), tipos.join(' > '));
}

// ─── 2b. O que o site não mostra: avaliações e o horário fora do cartão de localização ─
{
  const CAEM = {
    avaliacao: ['Nota 4,9 no Google', 'Avaliada por 380 clientes no Google.', 'Mais de 300 avaliações positivas.', 'A barbearia mais bem avaliada do Centro.', 'Bem-avaliada no bairro.',
      '4,8 estrelas no Google', 'Cinco estrelas em atendimento.', 'Com nota máxima no Google.', 'Como mostram as avaliações no Google.', 'Os clientes elogiam a pontualidade.',
      'Elogiado pelos clientes', 'Veja os depoimentos de quem já veio.', 'Os clientes contam que são atendidos na hora.', 'Recomendada por clientes do bairro.',
      'Muito recomendada no bairro.', 'Ótimas avaliações', 'Avaliação 4,9 no Google', '4,9/5 de nota', '★★★★★', 'Avaliação média de 4,8.', 'Os pacientes recomendam.', '380 avaliações'],
    horario: ['Aberto até sábado', 'De segunda a sexta, das 8h às 18h.', 'Atendemos de terça a sábado.', 'Das 9h às 19h, com hora marcada.', 'Aberto aos domingos',
      'Funcionamos também aos sábados.', 'Horário estendido às sextas.', 'Horários flexíveis', 'A partir das 18h, todos os dias.', 'Abrimos às 9h.', 'Seg. a sáb.', 'Ter a dom, 18h às 23h',
      'seg-sex', 'Fechado aos domingos.', 'Às segundas a pizzaria fica fechada.', 'Qual é o horário?', 'Qual o horário de vocês?', 'Quais são os horários?', 'Que horas vocês abrem?',
      'Até que horas a pizzaria funciona?', 'Quando vocês abrem?', 'Qual é o horário de atendimento?', 'Vocês abrem aos domingos?', 'Abre no feriado?', 'Atendimento aos sábados',
      'Atende sábado e domingo.', 'Não abrimos aos domingos.']
  };
  // Parecidas, mas não falam de avaliação nem do horário de funcionamento: ficam
  const FICAM = ['Agendar avaliação', 'Avaliação', 'Tudo começa com uma avaliação, para entender o que você precisa.', 'Agende a sua avaliação', 'A avaliação dos pacientes é feita com calma.',
    'Escolha o dia e o horário que ficam melhor para você.', 'Escolha o dia e o período e mande o pedido.', 'atende em Governador Valadares', 'Leva de 40 min a 1h.', 'Entrega em até 1h.',
    'Os clientes contam com estacionamento próprio.', 'A estrela da casa é a calabresa.', 'Emitimos nota fiscal.', 'Corte na hora marcada.', 'Barba feita na navalha, com toalha quente.',
    'Delivery e retirada no balcão.', 'Agende o seu horário em poucos toques.', 'Com hora marcada, você é atendido no horário combinado.', 'Pizza de quatro queijos.', 'Ambiente fechado e climatizado.',
    'Quais formas de pagamento vocês aceitam?', 'Escolha o horário livre e agende.', 'Ter a qualidade de sempre.', 'Horários livres na hora.', 'Um café para quem chega um pouco antes do horário.',
    'Sexta é dia de pizza.', 'Domingo em família, com pizza no forno a lenha.', 'Corte em 30 a 40 minutos.', 'Hora marcada', 'Recomendações de cuidado depois da limpeza.',
    'Atendimento infantil desde bebê.', 'Veja o cardápio, o horário e o jeito mais fácil de pedir.', 'Rua 5, número 120.', 'Quando chega o meu pedido?', 'Que horas posso agendar? Escolha no calendário.'];
  const naoCaiu = Object.entries(CAEM).flatMap(([regra, lista]) => lista.filter(f => pj.regraQuebrada(f) !== regra).map(f => `${f} (${pj.regraQuebrada(f) || 'nada'})`));
  check(`limpeza: as ${Object.values(CAEM).flat().length} frases sobre avaliação e sobre o horário são encontradas`, !naoCaiu.length, naoCaiu.join(' | '));
  const falsos = FICAM.filter(f => pj.regraQuebrada(f));
  check(`limpeza: as ${FICAM.length} frases parecidas continuam (consulta de avaliação, escolher o horário, nota fiscal...)`, !falsos.length, falsos.join(' | '));
  check('limpeza: no cartão de localização o horário pode (avaliação, não)', pj.regraQuebrada('Na Vila Mariana, de terça a domingo', { horario: false }) === '' &&
    pj.regraQuebrada('Nota 4,7 no Google', { horario: false }) === 'avaliacao');
  check('limpeza: o corte das frases respeita abreviações ("Av.", "Dra.")',
    pj.limparTextos({ sobre: { texto: 'Fica na Av. Paulista, 1000. Atende de segunda a sexta, das 8h às 18h. A Dra. Ana explica cada etapa.' } }).textos.sobre.texto === 'Fica na Av. Paulista, 1000. A Dra. Ana explica cada etapa.');

  const conf = (p) => pj.conferir(p, fx.PIZZARIA, { totalFotos: 0 });
  // Só a frase sai: sem reescrita (e sem custo)
  let p = copia(fx.PROJETO_PIZZARIA);
  p.textos.abertura.subtitulo = 'Delivery e retirada de terça a domingo, a partir das 18h. Monte o pedido aqui e mande direto pelo WhatsApp.';
  p.textos.sobre.texto = 'A Dom Bastião fica na Vila Mariana, com salão e forno a lenha à vista. Atende de terça a domingo, das 18h às 23h30. Os clientes elogiam a borda crocante.';
  p.textos.beneficios.itens[3] = { icone: 'relogio', titulo: 'Aberto até domingo', texto: 'Peça de terça a domingo, a partir das 18h.' };
  p.textos.perguntas.itens.push({ pergunta: 'Qual é o horário?', resposta: 'De terça a domingo, das 18h às 23h30. Às segundas a pizzaria fica fechada.' });
  p.textos.catalogo.texto = 'Os sabores mais elogiados estão no topo. Escolha e mande o pedido pelo WhatsApp.';
  let r = conf(p);
  let t = r.projeto.textos;
  check('limpeza: só a frase sai, sem reescrita (abertura, Sobre e catálogo)', !r.problemas.length && t.abertura.subtitulo === 'Monte o pedido aqui e mande direto pelo WhatsApp.' &&
    t.sobre.texto === 'A Dom Bastião fica na Vila Mariana, com salão e forno a lenha à vista.' && t.catalogo.texto === 'Escolha e mande o pedido pelo WhatsApp.',
  r.problemas.join(' | ') || JSON.stringify([t.abertura.subtitulo, t.sobre.texto, t.catalogo.texto]));
  check('limpeza: benefício e pergunta sobre o horário saem inteiros (ficam 3)', t.beneficios.itens.length === 3 && !t.beneficios.itens.some(b => /Aberto/.test(b.titulo)) &&
    t.perguntas.itens.length === 3 && !t.perguntas.itens.some(q => /horário/i.test(q.pergunta)), JSON.stringify(t.beneficios.itens.map(b => b.titulo)));
  check('limpeza: o cartão de localização continua com o título dele ("de terça a domingo")', t.localizacao.titulo === fx.PROJETO_PIZZARIA.textos.localizacao.titulo);

  // Vai para a reescrita, com o motivo: campo obrigatório que fica vazio ou lista com menos de 3
  p = copia(fx.PROJETO_PIZZARIA);
  p.textos.abertura.titulo = 'Nota 4,7 no Google';
  r = conf(p);
  check('limpeza: título só com a nota vai para a reescrita, com o motivo', r.problemas.some(x => /Preencha: .*abertura\.titulo/.test(x)) &&
    r.problemas.some(x => /O site não fala de avaliações.*\(estava em: abertura\.titulo\)/.test(x)), r.problemas.join(' | '));
  p = copia(fx.PROJETO_PIZZARIA);
  p.textos.beneficios.itens[1] = { icone: 'estrela', titulo: 'Nota 4,7 no Google', texto: 'Avaliada por 312 clientes no Google.' };
  p.textos.beneficios.itens[2] = { icone: 'relogio', titulo: 'Aberto até domingo', texto: 'Peça de terça a domingo.' };
  r = conf(p);
  check('limpeza: com menos de 3 benefícios vai para a reescrita, com os dois motivos', r.problemas.some(x => /de 3 a 4 benefícios/.test(x)) &&
    r.problemas.some(x => /O site não fala de avaliações/.test(x)) && r.problemas.some(x => /aparece só no cartão de localização/.test(x)), r.problemas.join(' | '));
  p = copia(fx.PROJETO_PIZZARIA);
  p.textos.passos.itens[2] = { titulo: 'Receba ou retire', texto: 'De terça a domingo, a partir das 18h.' };
  r = conf(p);
  check('limpeza: passo que fica sem texto vai para a reescrita', r.problemas.some(x => /3 passos/.test(x)) && r.problemas.some(x => /passos\.itens/.test(x)), r.problemas.join(' | '));
  check('limpeza: o projeto padrão de todos os nichos já sai limpo', Object.keys(pj.SEGMENTOS).every(segment => {
    const lead = { ...fx.BARBEARIA, name: 'Empresa Teste', segment };
    return !pj.limparTextos(pj.projetoPadrao(lead, { totalFotos: 0 }).textos).removidos.length;
  }));
  check('instruções do projeto: sem avaliações e com o horário só no cartão de localização', /O site não fala de avaliações/.test(pj.SISTEMA) &&
    /O horário de funcionamento aparece uma vez só/.test(pj.SISTEMA) && !/elogiado|avaliacoes\.elogios/.test(pj.SISTEMA));
}

// ─── 3. Página: todas as aberturas e variantes, demonstração e oficial ────────
const FOTOS = (n, luz = 0.2) => Array.from({ length: n }, (_, k) => ({ i: k, name: `places/x/photos/${k}`, autor: 'Cliente', w: 1600, h: 1200, luz }));
function leadCom(c, projeto, totalFotos, extra = {}) {
  const lead = copia(c.lead);
  lead.id = `teste-${c.nome}`;
  lead.photos = FOTOS(totalFotos).map(f => ({ name: f.name, width: 1600, height: 1200, authors: [{ name: 'Cliente' }] }));
  const agora = Date.now();
  lead.previa = {
    versao: 2, slug: `teste-${c.nome}-abc123`.normalize('NFD').replace(/[^a-z0-9-]/g, ''), fotos: FOTOS(totalFotos, extra.luz), projeto,
    contato: { nome: 'Gabriel', wa: '5511900000000' }, criadaEm: new Date(agora).toISOString(), expiraEm: new Date(agora + 30 * 86400000).toISOString()
  };
  return lead;
}
// Pedaços de texto da página: o que aparece e os textos de acessibilidade e do Google (sem ícones e scripts)
const pedacosDoHtml = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/\s(?:alt|aria-label|title|content|data-msg|data-leg|placeholder)="([^"]*)"/g, '>$1<').split(/<[^>]*>/)
  .map(s => s.replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
// O site não fala de avaliações: nem texto, nem a nota e a quantidade da ficha, nem selo, estrelas ou seção
function avaliacaoNoHtml(html, lead) {
  const pedacos = pedacosDoHtml(html).filter(s => !/R\$/.test(s));
  const achados = pedacos.filter(s => pj.regraQuebrada(s, { horario: false }) || /avalia[çc][õo]es|elogi|depoimento|estrelas/i.test(s));
  const nota = String(lead.rating || '').replace('.', '[,.]');
  if (nota && pedacos.some(s => new RegExp(`(^|[^\\d,.])${nota}([^\\d]|$)`).test(s))) achados.push(`a nota ${lead.rating}`);
  if (lead.ratingCount && pedacos.some(s => new RegExp(`\\(${lead.ratingCount}\\)|\\b(${lead.ratingCount}|${lead.ratingCount.toLocaleString('pt-BR')}) (avalia|opini|cliente)`).test(s))) achados.push(`${lead.ratingCount} avaliações`);
  if (/class="[^"]*\b(selo|estrelas|av-[a-z]+|etq-fav|provas-numeros|numero-fato)\b|id="avaliacoes"|href="#avaliacoes"/.test(html)) achados.push('selo, estrelas ou seção de avaliações');
  return achados;
}
// O horário completo só na tabela do cartão de localização (a linha "Hoje: ..." da abertura pode). A seção
// "Como o dono acompanha a agenda" (barbearia) diz que o painel tem o horário de funcionamento: não é o horário.
function horarioForaDoCartao(html) {
  const fora = html.replace(/<section class="secao (?:local-(?:cartao|mapa)|od-local)(?: [^"]*)?" id="contato"[\s\S]*?<\/section>/, '').replace(/<section class="secao dono" id="painel-do-dono"[\s\S]*?<\/section>/, '');
  return pedacosDoHtml(fora).filter(s => !/^Hoje: /.test(s) && pj.regraQuebrada(s) === 'horario');
}
function problemasDoHtml(html, lead, modo) {
  const p = [];
  const av = avaliacaoNoHtml(html, lead);
  if (av.length) p.push(`fala de avaliação: ${av.slice(0, 3).join(' / ')}`);
  const hr = horarioForaDoCartao(html);
  if (hr.length) p.push(`horário fora do cartão de localização: ${hr.slice(0, 3).join(' / ')}`);
  const tabelas = (html.match(/<table class="horarios">/g) || []).length;
  if (tabelas !== 1) p.push(`${tabelas} tabelas de horário`);
  const rodape = (html.match(/<footer class="rodape">[\s\S]*?<\/footer>/) || [''])[0];
  if (!rodape || /<table|rodape-tit">Horário|\d{1,2}:\d{2}|feira/.test(rodape)) p.push('rodapé com o horário');
  if (/(^|[^.])\.\.(?!\.)/.test(pedacosDoHtml(html).join(' '))) p.push('ponto duplo');
  if (/undefined|NaN|\[object Object\]/.test(html)) p.push('valor vazio no HTML');
  if (/\sstyle="/i.test(html) || /<style[\s>]/i.test(html)) p.push('estilo em linha (a política de segurança bloqueia)');
  const scripts = html.match(/<script\b[^>]*>/gi) || [];
  // Odontologia: o site.js de todos e o script próprio dela (janelas dos tratamentos e "Aberto agora"), os dois com defer
  const odonto = /<html[^>]* class="od\b/.test(html);
  const scriptsOk = scripts.length === (odonto ? 2 : 1) && /src="[^"]*site\.js"/.test(scripts[0]) && scripts.every(x => /\bdefer\b/.test(x)) &&
    (!odonto || /src="[^"]*odontologia\.js(\?v=[0-9a-f]+)?"/.test(scripts[1]));
  if (!scriptsOk) p.push(`scripts: ${scripts.join(' ')}`);
  for (const tag of ['section', 'div', 'ul', 'a', 'button', 'form', 'dialog', 'details']) {
    const abre = (html.match(new RegExp(`<${tag}[\\s>]`, 'g')) || []).length;
    const fecha = (html.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    if (abre !== fecha) p.push(`<${tag}> ${abre} abertas e ${fecha} fechadas`);
  }
  const tel = digitos(lead.phone);
  if (modo === 'demo') {
    if (html.includes(`wa.me/55${tel}`)) p.push('WhatsApp real da empresa na demonstração');
    if (html.includes(`tel:+55${tel}`)) p.push('telefone real da empresa na demonstração');
    if (!/noindex/.test(html)) p.push('sem noindex');
    if (!/data-previa/.test(html)) p.push('sem a marca data-previa');
  } else {
    if (lead.mobile && !html.includes(`wa.me/55${tel}`)) p.push('sem o WhatsApp real na versão oficial');
    if (!html.includes(`tel:+55${tel}`)) p.push('sem o telefone real na versão oficial');
    if (/data-previa|demonstração não oficial/i.test(html)) p.push('versão oficial com a faixa de demonstração');
    if (/noindex/.test(html)) p.push('versão oficial com noindex');
  }
  return p;
}
for (const c of CASOS) {
  const conferido = pj.conferir(copia(c.projeto), c.lead, { totalFotos: fotosDoProjeto(c.projeto) }).projeto;
  // Fotos suficientes para todas as aberturas (mosaico precisa de 3)
  const comFotos = copia(conferido);
  comFotos.direcao.fotos = [1, 2, 3, 4].map(n => ({ n, uso: n === 2 ? 'sobre' : 'galeria', alt: `Foto ${n}` }));
  comFotos.direcao.capa = 1;
  const erros = [];
  for (const abertura of pj.ABERTURAS) {
    for (const modo of ['demo', 'oficial']) {
      const p = copia(comFotos);
      p.direcao.abertura = abertura;
      p.direcao.topo = abertura === 'imersiva' ? 'transparente' : 'solido';
      if (abertura === 'tipografica') p.direcao.capa = 0;
      const lead = leadCom(c, p, 4);
      const html = pagina.pagina(lead, modo === 'oficial' ? { base: 'https://exemplo.com.br', modo, rotas: pagina.ROTAS_EXPORTACAO } : { base: 'https://exemplo.com.br' });
      const pr = problemasDoHtml(html, lead, modo);
      if (pr.length) erros.push(`${abertura}/${modo}: ${pr.join(', ')}`);
    }
  }
  check(`página (${c.nome}): as 5 aberturas montam, em demonstração e oficial`, !erros.length, erros.slice(0, 3).join(' | '));
  // Cada variante de cada seção
  const errosVar = [];
  for (const [tipo, variantes] of Object.entries(pj.SECOES)) {
    for (const variante of variantes) {
      const p = copia(comFotos);
      p.direcao.abertura = 'dividida';
      if (!p.secoes.some(s => s.tipo === tipo)) p.secoes.splice(p.secoes.length - 1, 0, { tipo, variante });
      p.secoes = p.secoes.map(s => (s.tipo === tipo ? { tipo, variante } : s));
      for (const k of ['galeria', 'passos']) if (!p.textos[k] || !p.textos[k].titulo) p.textos[k] = { ...(p.textos[k] || {}), rotulo: 'Rótulo', titulo: 'Título da seção' };
      if (!p.textos.passos.itens || p.textos.passos.itens.length !== 3) p.textos.passos.itens = [1, 2, 3].map(i => ({ titulo: `Passo ${i}`, texto: 'Texto do passo.' }));
      if (!p.textos.sobre.destaque) p.textos.sobre.destaque = 'Uma frase de destaque da casa.';
      const lead = leadCom(c, p, 4);
      try {
        const html = pagina.pagina(lead, { base: 'https://exemplo.com.br' });
        const pr = problemasDoHtml(html, lead, 'demo');
        if (pr.length) errosVar.push(`${tipo}:${variante}: ${pr.join(', ')}`);
      } catch (e) { errosVar.push(`${tipo}:${variante}: ${e.message}`); }
    }
  }
  check(`página (${c.nome}): todas as variantes de seção montam sem erro`, !errosVar.length, errosVar.slice(0, 3).join(' | '));
  // Sem fotos: abertura tipográfica e nenhuma <img> de foto
  const semFotos = pj.conferir(copia(c.projeto), { ...c.lead, photos: [] }, { totalFotos: 0 }).projeto;
  const html0 = pagina.pagina(leadCom(c, semFotos, 0), { base: 'https://exemplo.com.br' });
  // (barbearia: a abertura "marca", com o monograma e a faixa listrada)
  // (odontologia: uma imagem ilustrativa do banco, marcada; nenhuma foto do Google)
  check(`página (${c.nome}): sem fotos, abertura tipográfica e nenhuma foto`, /hero-tipografica|hero bb-marca|od-painel-hero|\bcapa-banco\b/.test(html0) && !/\/foto\//.test(html0),
    (html0.match(/<html[^>]*>/) || [''])[0].slice(0, 160));
}

// ─── 3b. Barbearia: padrão do nicho, formulário com "Serviço" e ícones próprios ─
{
  const icones = require('../src/site/icones');
  check('ícones: navalha, pente e bigode existem e a IA pode escolher', ['navalha', 'pente', 'bigode'].every(n => ICONES.includes(n)));
  const padrao = pj.conferir(pj.projetoPadrao(fx.BARBEARIA, { totalFotos: 3 }), fx.BARBEARIA, { totalFotos: 3 }).projeto;
  const t = padrao.textos;
  // Visual do projeto padrão: um dos estilos do nicho, escolhido pelo nome (a mesma empresa sempre com o mesmo; não é sempre preto e dourado)
  const estilos = pj.segmentoDe(fx.BARBEARIA).estilos;
  const doEstilo = (d) => estilos.some(e => e.fontes === d.fontes && e.paleta === d.paleta && e.cantos === d.cantos);
  check('barbearia: projeto padrão com agendamento e um dos estilos do nicho', padrao.analise.acao === 'agendamento' && doEstilo(padrao.direcao) &&
    padrao.direcao.abertura === 'dividida', JSON.stringify(padrao.direcao).slice(0, 200));
  const nomes = ['Barbearia do Zé', 'Navalha de Ouro', 'Barbearia Central', 'Dom Bigode', 'Corte Fino', 'Barbearia 1979', 'Estilo Urbano', 'Barbearia Família'];
  const visuais = nomes.map(n => pj.projetoPadrao({ ...fx.BARBEARIA, name: n }, { totalFotos: 0 }).direcao);
  check('barbearia: o projeto padrão varia o visual entre empresas (pelo menos 3 combinações em 8 nomes)', visuais.every(doEstilo) && new Set(visuais.map(d => d.paleta)).size >= 3,
    visuais.map(d => d.paleta).join(', '));
  check('barbearia: a mesma empresa ganha sempre o mesmo visual padrão', JSON.stringify(pj.visualPadrao(fx.BARBEARIA)) === JSON.stringify(pj.visualPadrao(copia(fx.BARBEARIA))));
  check('barbearia: projeto padrão com os textos do nicho (nada de sorriso nem lanche)', /Corte e barba/.test(t.abertura.titulo) && t.passos.titulo === 'Como agendar' &&
    t.final.titulo === 'Hora de dar um trato no visual?' && !/sorriso|lanche|card[aá]pio/i.test(JSON.stringify(t)), t.abertura.titulo);
  check('barbearia: serviços de exemplo nas categorias Cabelo, Barba e Combos, todos com a etiqueta "exemplo"',
    t.catalogo.categorias.join() === 'Cabelo,Barba,Combos' && t.catalogo.itens.length === 6 && t.catalogo.itens.every(i => i.origem === 'exemplo'), JSON.stringify(t.catalogo.itens.map(i => i.nome)));
  const leadB = leadCom(CASOS[3], pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 0 }).projeto, 0);
  const html = pagina.pagina(leadB, { base: 'https://exemplo.com.br' });
  // O site exportado (.zip) continua com o formulário do WhatsApp até a versão oficial do agendamento
  const htmlOficial = pagina.pagina(leadB, { base: 'https://exemplo.com.br', modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO });
  check('barbearia (site exportado): o formulário pede o "Serviço" (com o rótulo para a mensagem do WhatsApp)', /<label for="f-motivo">Serviço<\/label>/.test(htmlOficial) &&
    /data-rotulo="Serviço"/.test(htmlOficial) && /Escolha o serviço\./.test(htmlOficial) && /<option>Degradê<\/option>/.test(htmlOficial), (htmlOficial.match(/<div class="campo" id="campo-motivo">.{0,300}/) || [''])[0]);
  check('barbearia (demonstração): sem o formulário do WhatsApp; "Agendar horário" leva ao agendamento online', !/id="form-acao"/.test(html) &&
    /<a class="btn btn-cor btn-lg" href="\/p\/teste-barbearia-abc123\/agendar"><span>Agendar horário<\/span>/.test(html));
  const corpo = (n) => icones.icone(n).replace(/^<svg[^>]*>|<\/svg>$/g, '');
  check('barbearia: os ícones próprios aparecem no site (pente, navalha e bigode)', ['pente', 'navalha', 'bigode'].every(n => html.includes(corpo(n))));
  const htmlClinica = pagina.pagina(leadCom(CASOS[2], pj.conferir(copia(fx.PROJETO_CLINICA), fx.CLINICA, { totalFotos: 0 }).projeto, 0), { base: 'https://exemplo.com.br' });
  check('clínica (demonstração): sem o formulário do WhatsApp; "Agendar avaliação" leva ao agendamento online', !/id="form-acao"/.test(htmlClinica) &&
    /<a class="btn btn-cor btn-lg" href="\/p\/teste-clinica-abc123\/agendar"><span>Agendar avaliação<\/span>/.test(htmlClinica), (htmlClinica.match(/<div class="acoes">.{0,200}/) || [''])[0]);
  const site = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'site', 'site.js'), 'utf8');
  check('script do site: a mensagem do agendamento usa o rótulo do campo ("Serviço: ...")', /getAttribute\('data-rotulo'\)/.test(site));
}

// ─── 3d. Barbearia: identidades, título, fotos sem repetir, usos de foto e guia da IA ─
{
  const bb = require('../src/site/barbearia');
  const path = require('path');
  const cb = CASOS[3];
  const base = pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 0 }).projeto;
  const IDT = { luxo: ['sofisticado', 'ingles'], contemporanea: ['contemporaneo', 'marinho'], classica: ['classico', 'couro'], urbana: ['urbano', 'grafite'], minimalista: ['clinico', 'areia'] };
  // Assinaturas de foto distintas (pseudoaleatórias, longe umas das outras), todas com a mesma cor média
  const assinatura = (k) => { let x = ((k + 1) * 2654435761) >>> 0; let h = ''; for (let i = 0; i < 16; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; h += (x >>> 28).toString(16); } return `${h}808080`; };
  const projetoBb = (idt, abertura, nFotos) => {
    const [fontes, paleta] = IDT[idt];
    const p = copia(base);
    Object.assign(p.direcao, { estilo: `${idt}: teste`, fontes, paleta, abertura, topo: abertura === 'imersiva' ? 'transparente' : 'solido', capa: abertura === 'tipografica' || !nFotos ? 0 : 1 });
    p.direcao.fotos = Array.from({ length: nFotos }, (_, k) => ({ n: k + 1, uso: k === 1 ? 'sobre' : k % 2 ? 'corte' : 'ambiente', alt: `Foto ${k + 1}` }));
    if (nFotos >= 3 && !p.secoes.some(s => s.tipo === 'galeria')) p.secoes.splice(1, 0, { tipo: 'galeria', variante: 'grade' });
    p.textos.galeria = { rotulo: 'Galeria', titulo: 'Cortes e ambiente' };
    return p;
  };
  const leadBb = (p, nFotos, dhs) => { const l = leadCom(cb, p, nFotos); if (dhs) l.previa.fotos.forEach((f, k) => { f.dh = dhs(k); }); return l; };
  const DEMO = { base: 'https://exemplo.com.br' };
  // Fotos (k) de cada seção do <main>, pelo src das <img>
  const fotosPorSecao = (html) => ((html.match(/<main[\s\S]*<\/main>/) || [''])[0]).split(/<section\b/).slice(1)
    .map(s => [...s.matchAll(/<img\b[^>]*\ssrc="[^"]*\/foto\/(\d+)\//g)].map(m => Number(m[1])));
  const repetidas = (html) => {
    const vistas = new Map();
    const rep = [];
    fotosPorSecao(html).forEach((ks, i) => {
      if (new Set(ks).size !== ks.length) rep.push(`a seção ${i} repete foto`);
      for (const k of new Set(ks)) { if (vistas.has(k)) rep.push(`foto ${k} nas seções ${vistas.get(k)} e ${i}`); vistas.set(k, i); }
    });
    return rep;
  };

  const erros = [];
  for (const idt of Object.keys(IDT)) {
    for (const abertura of pj.ABERTURAS) {
      for (const modo of ['demo', 'oficial']) {
        const lead = leadBb(projetoBb(idt, abertura, 9), 9, assinatura);
        const html = pagina.pagina(lead, modo === 'oficial' ? { ...DEMO, modo, rotas: pagina.ROTAS_EXPORTACAO } : DEMO);
        const pr = problemasDoHtml(html, lead, modo);
        const classes = (html.match(/<html lang="pt-BR" class="([^"]*)"/) || ['', ''])[1];
        if (!new RegExp(`\\bid-${idt}\\b`).test(classes)) pr.push(`identidade errada (${classes})`);
        pr.push(...repetidas(html));
        if (pr.length) erros.push(`${idt}/${abertura}/${modo}: ${pr.join(', ')}`);
      }
    }
  }
  check('barbearia: as 5 identidades × 5 aberturas montam (demonstração e oficial), sem foto repetida', !erros.length, erros.slice(0, 3).join(' | '));
  const LAY = { luxo: ['carta', 'editorial'], contemporanea: ['cartoes', 'grade'], classica: ['categorias', 'moldura'], urbana: ['numerada', 'justa'], minimalista: ['filetes', 'quadrados'] };
  const semLay = Object.entries(LAY).filter(([idt, [s, g]]) => {
    const html = pagina.pagina(leadBb(projetoBb(idt, 'dividida', 9), 9, assinatura), DEMO);
    return !html.includes(`bb-l-${s}`) || !html.includes(`bb-gal-${g}`);
  }).map(([idt]) => idt);
  check('barbearia: cada identidade tem o seu desenho de serviços e de galeria', !semLay.length, semLay.join(', '));
  const html9 = pagina.pagina(leadBb(projetoBb('classica', 'dividida', 9), 9, assinatura), DEMO);
  check('galeria: abas "Cortes" e "Ambiente" quando há fotos dos dois tipos', /data-cat="Cortes"/.test(html9) && /data-cat="Ambiente"/.test(html9));
  check('barbearia: identidade pelo começo do estilo, por apelido ou pela fonte',
    bb.identidadeDe({ estilo: 'urbana: concreto e laranja' }) === 'urbana' && bb.identidadeDe({ estilo: 'Luxuosa, verde e latão' }) === 'luxo' &&
    bb.identidadeDe({ estilo: 'moderna e clara' }) === 'contemporanea' && bb.identidadeDe({ estilo: 'Clássica de bairro' }) === 'classica' &&
    bb.identidadeDe({ estilo: '', fontes: 'clinico' }) === 'minimalista' && bb.identidadeDe({ estilo: 'qualquer coisa', fontes: 'artesanal' }) === 'classica');
  check('barbearia: tamanho do título da abertura pela quantidade de letras (até 3 linhas no celular)',
    bb.classeTitulo('Corte fino') === 'tit-curto' && bb.classeTitulo('Seu corte, *sem espera*') === 'tit-medio' &&
    bb.classeTitulo('Corte, barba e sobrancelha com hora') === 'tit-longo' && bb.classeTitulo('Corte, barba e sobrancelha com hora marcada no Centro') === 'tit-extra');
  check('logo: monograma com as iniciais do nome (sem "Barbearia", "Barbershop" nem "Studio")',
    bb.monograma('TG Barbershop') === 'TG' && bb.monograma('Barbearia Dom Vittorio') === 'DV' && bb.monograma('Studio Navalha Azul') === 'NA' && bb.monograma('Barbearia Seu Zeca') === 'SZ');

  // Título longo: volta para a reescrita só na barbearia
  const longo = copia(fx.PROJETO_BARBEARIA);
  longo.textos.abertura.titulo = 'Corte, barba e sobrancelha com hora marcada no Centro';
  const pizzaLonga = copia(fx.PROJETO_PIZZARIA);
  pizzaLonga.textos.abertura.titulo = 'Pizza de fermentação natural e forno a lenha no Centro';
  const longoDemais = (r) => r.problemas.some(p => /título da abertura está longo/.test(p));
  check('barbearia: título da abertura com mais de 46 letras volta para a reescrita (só na barbearia)',
    longoDemais(pj.conferir(longo, fx.BARBEARIA, { totalFotos: fotosDoProjeto(longo) })) && !longoDemais(pj.conferir(pizzaLonga, fx.PIZZARIA, { totalFotos: fotosDoProjeto(pizzaLonga) })) &&
    !longoDemais(pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: fotosDoProjeto(fx.PROJETO_BARBEARIA) })));

  // Usos de foto
  const comUsos = (proj) => {
    const p = copia(proj);
    p.direcao.fotos = [{ n: 1, uso: 'corte', alt: 'Corte degradê visto de lado' }, { n: 2, uso: 'ambiente', alt: 'Cadeiras da barbearia' }, { n: 3, uso: 'galeria', alt: 'Fachada' }];
    p.direcao.capa = 3;
    return p;
  };
  const usosB = pj.conferir(comUsos(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 3 }).projeto.direcao.fotos.map(f => f.uso).join();
  const usosP = pj.conferir(comUsos(fx.PROJETO_PIZZARIA), fx.PIZZARIA, { totalFotos: 3 }).projeto.direcao.fotos.map(f => f.uso).join();
  check('fotos: "corte" e "ambiente" valem só na barbearia', usosB === 'corte,ambiente,galeria' && usosP === 'nao_usar,nao_usar,galeria', `${usosB} | ${usosP}`);

  // Fotos quase iguais e tamanho da galeria
  const dist = [];
  for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) dist.push(bb.distancia(assinatura(a), assinatura(b)));
  check('fotos: assinaturas diferentes ficam longe; iguais, perto; cor média muito diferente = fotos diferentes; sem assinatura = diferentes',
    Math.min(...dist) > 10 && bb.distancia(assinatura(3), assinatura(3)) === 0 && bb.distancia('0000000000000000ff0000', '00000000000000000000ff') === 64 &&
    bb.distancia('', assinatura(1)) === 64 && bb.distancia('ffffffffffffffff', 'fffffffffffffff0') === 4);
  const quase = (k) => (k === 4 ? assinatura(2) : assinatura(k)); // a foto 5 (k = 4) é quase igual à 3 (k = 2)
  const htmlQ = pagina.pagina(leadBb(projetoBb('contemporanea', 'dividida', 9), 9, quase), DEMO);
  const usadas = fotosPorSecao(htmlQ).flat();
  check('fotos: a quase igual sai do site e as outras aparecem uma vez só', !usadas.includes(4) && usadas.includes(2) && !repetidas(htmlQ).length, usadas.join(','));
  // (o site recebe até 8 fotos: capa + Sobre + 6 na galeria; com mais fotos, a galeria para em 9)
  const contagens = [3, 4, 5, 6, 7, 8, 12].map(n => (pagina.pagina(leadBb(projetoBb('urbana', 'dividida', n), n, assinatura), DEMO).match(/<li class="g-item/g) || []).length);
  check('galeria: 0, 3, 6 ou 9 fotos (a grade fecha sem foto sobrando)', contagens.join(',') === '0,3,3,3,3,6,9', contagens.join(','));

  // Seção invertida (creme na paleta escura, escura na clara): contraste com todas as paletas e cores de marca
  const ruinsInv = [];
  for (const id of Object.keys(temas.PALETAS)) {
    for (const marca of MARCAS) {
      for (const [nome, a, b, min] of temas.paresDeContraste(temas.coresInvertidas(id, marca))) {
        const c = temas.contraste(a, b);
        if (!(c >= min - 0.01)) ruinsInv.push(`${id}/${marca || 'sem marca'}: ${nome} ${c.toFixed(2)} < ${min}`);
      }
    }
  }
  check('contraste: a seção invertida da barbearia (todas as paletas, com cores de marca)', !ruinsInv.length, ruinsInv.slice(0, 3).join('; '));
  const fundo = (x) => x.v.fundo;
  check('barbearia: a seção invertida é do outro tom da paleta (clara na escura, escura na clara)',
    temas.coresInvertidas('noite').base === 'claro' && temas.coresInvertidas('areia').base === 'escuro' &&
    temas.contraste(fundo(temas.coresInvertidas('noite')), '#000000') > temas.contraste(fundo(temas.cores('noite')), '#000000') &&
    temas.contraste(fundo(temas.coresInvertidas('areia')), '#FFFFFF') > temas.contraste(fundo(temas.cores('areia')), '#FFFFFF'));

  // Guia da IA, combinação dos últimos sites e projeto padrão
  const guia = pj.guiaDoNicho(fx.BARBEARIA);
  check('guia da IA (barbearia): identidades, escuro não é o padrão, título curto, 3 diferenciais e fotos de corte e ambiente',
    ['luxo', 'contemporanea', 'classica', 'urbana', 'minimalista'].every(i => guia.includes(`  - ${i}:`)) && /Escuro não é o padrão/.test(guia) &&
    /até 36 letras/.test(guia) && /exatamente 3/.test(guia) && /"corte"/.test(guia) && /"ambiente"/.test(guia) &&
    pj.pedido(fx.BARBEARIA).includes(guia) && pj.guiaDoNicho(fx.PIZZARIA) === '' && !/Identidade visual/.test(pj.pedido(fx.PIZZARIA)));
  check('combinação dos últimos sites: a barbearia leva a identidade; os outros nichos, como antes',
    /^identidade urbana, fontes urbano, paleta grafite/.test(pj.combinacao(projetoBb('urbana', 'dividida', 3), fx.BARBEARIA)) &&
    pj.combinacao(fx.PROJETO_PIZZARIA, fx.PIZZARIA) === pj.combinacao(fx.PROJETO_PIZZARIA) && !/identidade/.test(pj.combinacao(fx.PROJETO_PIZZARIA, fx.PIZZARIA)));
  const visPad = ['Barbearia do Zé', 'Navalha de Ouro', 'Barbearia Central', 'Dom Bigode', 'Corte Fino', 'Barbearia 1979', 'Estilo Urbano', 'Barbearia Família']
    .map(n => pj.projetoPadrao({ ...fx.BARBEARIA, name: n }, { totalFotos: 0 }).direcao);
  check('barbearia: o projeto padrão diz a identidade no estilo (a mesma das fontes); os outros nichos sem estilo, como antes',
    visPad.every(d => d.estilo && bb.identidadeDe(d) === bb.identidadeDe({ fontes: d.fontes })) && pj.projetoPadrao(fx.PIZZARIA, { totalFotos: 0 }).direcao.estilo === '',
    visPad.map(d => `${d.estilo}/${d.fontes}`).join(', '));

  // Assinatura calculada de verdade, pela thread das fotos, num DATA_DIR temporário (outro processo)
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'gbl-assinatura-'));
  const codigo = `
    const path = require('path'); const fs = require('fs');
    const raiz = ${JSON.stringify(path.join(__dirname, '..'))};
    const { Jimp } = require(path.join(raiz, 'node_modules', 'jimp'));
    const fotos = require(path.join(raiz, 'src', 'site', 'fotos'));
    const { distancia } = require(path.join(raiz, 'src', 'site', 'barbearia'));
    (async () => {
      const dir = path.join(process.env.DATA_DIR, 'origem');
      fs.mkdirSync(dir, { recursive: true });
      // Grade de 9 x 8 blocos cinza (vizinhos sempre bem diferentes), como a textura de uma foto
      const desenho = (semente) => {
        let r = semente >>> 0;
        const rnd = () => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296;
        const cel = Array.from({ length: 8 }, () => {
          const linha = [20 + rnd() * 200];
          for (let i = 1; i < 9; i++) { let v; do { v = 20 + rnd() * 200; } while (Math.abs(v - linha[i - 1]) < 40); linha.push(v); }
          return linha;
        });
        const img = new Jimp({ width: 480, height: 360, color: 0x000000ff });
        const d = img.bitmap.data;
        for (let y = 0; y < 360; y++) for (let x = 0; x < 480; x++) {
          const v = Math.round(cel[Math.min(7, Math.floor(y / 45))][Math.min(8, Math.floor(x / (480 / 9)))]);
          const i = (y * 480 + x) * 4;
          d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
        }
        return img;
      };
      const arq = async (img, nome) => { const f = path.join(dir, nome); fs.writeFileSync(f, await img.getBuffer('image/jpeg', { quality: 80 })); return f; };
      const a = desenho(1);
      const files = [await arq(a, 'a.jpg'), await arq(a.clone().brightness(0.9), 'a2.jpg'), await arq(desenho(2), 'b.jpg')];
      const lead = { photos: files.map((f, i) => ({ name: 'places/x/photos/' + i })) };
      const slug = 'teste-assinatura-abc123';
      const prontas = await fotos.preparar(slug, lead, files.map((f, i) => ({ i })), { baixar: async (name) => ({ file: files[Number(name.split('/').pop())] }) });
      const dh = prontas.map(f => f.dh);
      const formato = dh.length === 3 && dh.every(h => /^[0-9a-f]{22}$/.test(h));
      const perto = distancia(dh[0], dh[1]);
      const longe = distancia(dh[0], dh[2]);
      const assinadas = await fotos.assinar(slug, prontas.map(({ dh, ...f }) => f));
      const doDisco = assinadas.every(f => /^[0-9a-f]{22}$/.test(f.dh)) && distancia(assinadas[0].dh, dh[0]) <= 10;
      console.log(JSON.stringify({ ok: formato && perto <= 10 && longe > 10 && doDisco, perto, longe, dh }));
    })().catch(e => { console.error(e); process.exit(1); });`;
  const r = require('child_process').spawnSync(process.execPath, ['-e', codigo], { env: { ...process.env, DATA_DIR: tmp }, encoding: 'utf8', timeout: 90000 });
  fs.rmSync(tmp, { recursive: true, force: true });
  let res = {};
  try { res = JSON.parse(String(r.stdout || '').trim().split('\n').pop()); } catch (e) { /* sem resultado */ }
  check('fotos: a assinatura sai ao preparar (22 letras); a mesma foto mais escura fica perto e outra foto longe; as antigas ganham assinatura lida do disco',
    res.ok === true, `${String(r.stderr || '').slice(0, 300)} ${String(r.stdout || '').slice(0, 300)}`);
}

// ─── 3c. Prévias guardadas antes da regra e nome com ponto ──────────────────
{
  // Como a conferência de antes guardava o projeto: seção de avaliações, faixa de números, item "elogiado",
  // benefício da nota e do horário, elogio no Sobre, pergunta do horário e o horário na abertura
  function projetoAntigo(c) {
    const p = pj.conferir(copia(c.projeto), c.lead, { totalFotos: 0 }).projeto;
    const nota = String(c.lead.rating).replace('.', ',');
    p.secoes = p.secoes.filter(s => s.tipo !== 'provas');
    p.secoes.unshift({ tipo: 'provas', variante: 'numeros' });
    p.secoes.splice(2, 0, { tipo: 'avaliacoes', variante: 'destaque' });
    p.textos.avaliacoes = { rotulo: 'Avaliações', titulo: 'O que os clientes mais elogiam', elogios: ['Atendimento atencioso', 'Tudo muito limpo'] };
    p.textos.abertura.subtitulo = `Aberto de terça a sábado, das 9h às 19h. ${p.textos.abertura.subtitulo}`;
    p.textos.catalogo.texto = 'Os itens elogiados nas avaliações estão marcados.';
    p.textos.catalogo.itens[0].origem = 'elogiado';
    p.textos.beneficios.itens = [p.textos.beneficios.itens[0], { icone: 'estrela', titulo: `Nota ${nota} no Google`, texto: `Avaliada por ${c.lead.ratingCount} clientes no Google.` },
      { icone: 'relogio', titulo: 'Aberto até sábado', texto: 'De terça a sábado, das 9h às 19h.' }, p.textos.beneficios.itens[1]];
    p.textos.sobre.texto = `${p.textos.sobre.texto} Os clientes elogiam o atendimento.`;
    p.textos.perguntas.itens.push({ pergunta: 'Qual é o horário?', resposta: 'De terça a sábado, das 9h às 19h.' });
    p.textos.final.texto = `${p.textos.final.texto} Nota ${nota} no Google.`;
    return p;
  }
  const erros = [];
  for (const c of CASOS) {
    const antigo = projetoAntigo(c);
    for (const modo of ['demo', 'oficial']) {
      const lead = leadCom(c, antigo, 0);
      const html = pagina.pagina(lead, modo === 'oficial' ? { base: 'https://exemplo.com.br', modo, rotas: pagina.ROTAS_EXPORTACAO } : { base: 'https://exemplo.com.br' });
      const pr = problemasDoHtml(html, lead, modo);
      const lista = html.match(/<(ul|ol) class="(?:ben-(?:lista|faixa-lista|grade)|bb-difs-lista|od-difs-lista)[^"]*">([\s\S]*?)<\/\1>/);
      const beneficios = lista ? (lista[2].match(/<li[\s>]/g) || []).length : 0;
      if (beneficios < 3) pr.push(`${beneficios} benefícios`);
      if (/Elogiado|class="etq etq-fav"/.test(html)) pr.push('etiqueta "Elogiado"');
      if (!html.includes(pagina.esc(c.projeto.textos.sobre.texto.split('. ')[0]))) pr.push('o Sobre perdeu o texto bom');
      if (!html.includes(pagina.esc(c.projeto.textos.final.texto))) pr.push('a chamada final perdeu o texto bom');
      if (pr.length) erros.push(`${c.nome}/${modo}: ${pr.join(', ')}`);
    }
  }
  check('prévia guardada antes da regra: monta sem avaliações, sem o horário repetido e com 3 benefícios ou mais', !erros.length, erros.slice(0, 3).join(' | '));
  const lim = pj.limparTextos(projetoAntigo(CASOS[0]).textos);
  check('prévia guardada antes da regra: a limpeza diz o que saiu (avaliação e horário)', lim.removidos.some(x => x.regra === 'avaliacao') && lim.removidos.some(x => x.regra === 'horario') && !lim.textos.avaliacoes);

  // "Alemão Barber.": sem ponto duplo no rodapé e nas mensagens; o pedido à IA traz o nome sem o ponto
  const c = { ...CASOS[3], lead: { ...fx.BARBEARIA, name: 'Alemão Barber.' } };
  const proj = pj.conferir(copia(fx.PROJETO_BARBEARIA), c.lead, { totalFotos: 0 }).projeto;
  const html = pagina.pagina(leadCom(c, proj, 0), { base: 'https://exemplo.com.br' });
  const oficial = pagina.pagina(leadCom(c, proj, 0), { base: 'https://exemplo.com.br', modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO });
  check('nome com ponto: "© ano Alemão Barber." no rodapé, sem ponto duplo (demonstração e oficial)', /© \d{4} Alemão Barber\. Demonstração não oficial/.test(html) &&
    /© \d{4} Alemão Barber\. Site criado pela GBL\./.test(oficial) && !/Barber\.\./.test(html + oficial) && !/Barber\.%2E|Barber%2E%2E/i.test(html + oficial),
  (html.match(/©[^<]{0,80}/) || [''])[0]);
  check('nome com ponto: a mensagem do WhatsApp e a da faixa da GBL terminam com um ponto só', /Vim pelo site da Alemão Barber\./.test(oficial + decodeURIComponent((oficial.match(/text=([^"&]+)/) || ['', ''])[1])) &&
    /site da Alemão Barber\."|site%20da%20Alem%C3%A3o%20Barber\."/.test(html));
  check('nome com ponto: o pedido à IA traz o nome sem o ponto, e siglas ficam', /escreva "Alemão Barber", sem esse ponto/.test(pj.pedido(c.lead)) && !/sem esse ponto/.test(pj.pedido(fx.BARBEARIA)) &&
    pj.semPontoFinal('Alemão Barber.') === 'Alemão Barber' && pj.semPontoFinal('Clínica S.A.') === 'Clínica S.A.' && pj.comPonto('Alemão Barber.') === 'Alemão Barber.' && pj.comPonto('Barbearia do Zé') === 'Barbearia do Zé.');
  const padraoPonto = JSON.stringify(pj.projetoPadrao(c.lead, { totalFotos: 0 }).textos);
  check('nome com ponto: o projeto padrão usa o nome sem o ponto no meio das frases', /Alemão Barber atende/.test(padraoPonto) && !/Barber\.(\.|\s+[a-zà-ú])/.test(padraoPonto), padraoPonto.slice(0, 200));
}

// ─── 4. Escurecido da foto da abertura ───────────────────────────────────────
check('abertura: foto escura não muda o escurecido padrão', pagina.veuDaAbertura(0.15) === '' && pagina.veuDaAbertura(0.3) === '');
{
  const alfas = (css) => (css.match(/rgba\(0,0,0,([\d.]+)\)/g) || []).map(x => Number(x.match(/,([\d.]+)\)$/)[1]));
  const medio = alfas(pagina.veuDaAbertura(0.55));
  const claro = alfas(pagina.veuDaAbertura(0.9));
  check('abertura: quanto mais clara a foto, mais forte o escurecido', medio.length === 8 && claro.length === 8 && claro.every((a, i) => a >= medio[i]) && Math.min(...claro.slice(4, 7)) >= 0.6, JSON.stringify({ medio, claro }));
  const p = copia(fx.PROJETO_CLINICA);
  const c = CASOS[2];
  const css = pagina.css(leadCom(c, p, 5, { luz: 0.85 }));
  check('abertura: foto clara na imersiva leva o escurecido forte no estilo do site', /\.hero-midia::after\{background:linear-gradient/.test(css));
  const cssEscura = pagina.css(leadCom(c, p, 5, { luz: 0.1 }));
  check('abertura: foto escura fica com o padrão', !/hero-midia/.test(cssEscura));
}

// ─── 5. Nota: IA x medições ───────────────────────────────────────────────────
{
  const json = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 9, motivo: 'Atende ao padrão.', correcao: '' }])), resumo: 'ok', pontosFortes: ['a'] };
  const r = revisao.combinar(json, { tetos: { fluidez: 6, mobile: 10 }, motivosTeto: { fluidez: ['Título com pouco contraste sobre a foto no computador (2.4:1).'] } });
  check('nota: a menor entre a da IA e o teto das medições', r.notas.fluidez.nota === 6 && r.notas.mobile.nota === 9 && r.abaixo.join() === 'fluidez' && r.minima === 6);
  check('nota: o motivo é o que o navegador mediu, com a nota da IA', /pouco contraste/.test(r.notas.fluidez.motivo) && /A IA deu 9/.test(r.notas.fluidez.motivo) && Boolean(r.notas.fluidez.correcao));
  const sem = revisao.combinar(null, { tetos: {} });
  check('nota: sem a revisão da IA, sem nota (não passa como publicada)', sem.media === null && sem.abaixo.length === 0 && !sem.completa);
}

// ─── 6. LEIA-ME da exportação ─────────────────────────────────────────────────
{
  const odonto = exportar.leiaMe(fx.CLINICA);
  const pizza = exportar.leiaMe(fx.PIZZARIA);
  check('exportar: LEIA-ME com Hostinger, fotos oficiais e o CRO na odontologia', /public_html/.test(odonto) && /CRO/.test(odonto) && /foto/i.test(odonto) && !/CRO/.test(pizza), odonto.slice(0, 200));
}

// ─── 7. Formato do pedido (schema) e plano B sem schema ───────────────────────
{
  const texto = JSON.stringify(pj.SCHEMA);
  const chaves = (o) => Object.keys(o.properties).join();
  check('schema do projeto: sem listas de opções (a gramática da API tem limite de tamanho)', !texto.includes('"enum"') && texto.length < 5500, `${texto.length} bytes`);
  check('schema do projeto: a mesma estrutura de antes', chaves(pj.SCHEMA) === 'analise,direcao,secoes,textos' &&
    chaves(pj.SCHEMA.properties.analise) === 'segmento,publico,dor,acao,posicionamento,oportunidades,argumento' &&
    chaves(pj.SCHEMA.properties.direcao) === 'estilo,fontes,paleta,corMarca,cantos,abertura,topo,capa,foco,fotos' &&
    chaves(pj.SCHEMA.properties.textos) === 'abertura,catalogo,beneficios,passos,sobre,galeria,perguntas,formulario,localizacao,final,seo',
  chaves(pj.SCHEMA));
  // As paletas exclusivas de um nicho ficam fora das instruções gerais (os outros nichos continuam com a mesma lista)
  const gerais = Object.keys(temas.PALETAS).filter(id => !temas.PALETAS[id].nichos);
  const faltam = [...ICONES, ...Object.keys(temas.PARES), ...gerais, ...pj.ABERTURAS, ...pj.ACOES, ...pj.ORIGENS,
    'centro', 'topo', 'baixo', 'esquerda', 'direita', 'galeria', 'sobre', 'nao_usar', 'retos', 'suaves', 'transparente', 'solido',
    ...Object.entries(pj.SECOES).flatMap(([tipo, vs]) => [tipo, ...vs])].filter(v => !pj.SISTEMA.includes(v));
  check('instruções do projeto: todas as opções estão escritas (ícones, foco, fontes, paletas, seções...)', !faltam.length, faltam.join(', '));
  const exclusivas = Object.entries(temas.PALETAS).filter(([, p]) => p.nichos);
  check('instruções do projeto: as paletas exclusivas aparecem no guia do nicho delas, e não nas instruções gerais',
    exclusivas.length > 0 && exclusivas.every(([id, p]) => p.nichos.every(n => pj.guiaDoNicho({ segment: n }).includes(`- ${id} (`)) && !new RegExp(`\\b${id}\\b`).test(pj.SISTEMA)),
    exclusivas.map(([id]) => id).join(', '));
  // Sem schema: molde e leitura tolerante
  const molde = formato.moldeDe(pj.SCHEMA);
  check('plano B: o molde tem os mesmos campos do schema', JSON.stringify(Object.keys(molde)) === JSON.stringify(Object.keys(pj.SCHEMA.properties)) &&
    Object.keys(molde.textos).join() === chaves(pj.SCHEMA.properties.textos) && molde.direcao.capa === 0 && Array.isArray(molde.secoes) && molde.secoes[0].tipo === '',
  JSON.stringify(molde).slice(0, 200));
  const inst = formato.instrucaoJson(regras.SCHEMA);
  check('plano B: a instrução pede só o JSON, com o molde (e a descrição de cada campo)', /só com um objeto JSON válido/.test(inst) && /sem ```/.test(inst) && inst.includes('"mensagem":"Somente a mensagem final') && /"dados_usados":\[/.test(inst), inst);
  const blocos = formato.comInstrucaoJson([{ type: 'text', text: 'Foto 1' }], pj.SCHEMA);
  check('plano B: a instrução vai no fim (texto ou blocos)', blocos.length === 2 && blocos[1].type === 'text' && /Formato da resposta/.test(blocos[1].text) &&
    /^Pedido\n\nFormato da resposta/.test(formato.comInstrucaoJson('Pedido', regras.SCHEMA)));
  const lidos = [formato.lerJson('{"a":1}'), formato.lerJson('```json\n{"a":1}\n```'), formato.lerJson('Aqui está o projeto:\n{"a":1}\nPronto.')];
  check('plano B: lê o JSON direto, entre cercas ``` e com texto em volta', lidos.every(x => x && x.a === 1), JSON.stringify(lidos));
  check('plano B: resposta sem JSON vira erro (não um projeto vazio)', formato.lerJson('Não consigo ajudar com isso.') === null && formato.lerJson('[1,2]') === null && formato.lerJson('') === null);
  check('plano B: só a recusa do formato aciona (não falta de crédito nem instabilidade)',
    formato.formatoRecusado(400, 'The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools.') &&
    formato.formatoRecusado(400, 'Schema is too complex for compilation.') &&
    !formato.formatoRecusado(400, 'Your credit balance is too low to access the Anthropic API.') && !formato.formatoRecusado(500, 'grammar') && !formato.formatoRecusado(undefined, 'schema'));
}

console.log(`\n${ok} ok, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
