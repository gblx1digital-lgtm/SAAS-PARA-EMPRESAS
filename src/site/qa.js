/**
 * Conferência do site no navegador (o Chromium do sistema, via puppeteer-core), antes de publicar: abre a prévia no
 * celular (360, 390 e 430 px), no tablet (768 px) e no computador (1440 px), mede problemas, testa o uso e tira as
 * capturas (as evidências da avaliação).
 *
 * - Celular de 360 px: a primeira dobra, os cliques de sempre, a página inteira, o agendamento e o painel.
 * - Celular de 390 px (o mais comum) e computador: a primeira dobra, cada seção, a página inteira, os textos da página
 *   montada, o que aparece em cada largura, a demonstração identificada e os testes de uso (menu e a chegada na seção,
 *   botão principal, barra, fotos ampliadas, demonstração, perguntas, carrossel, abas, formulário, mapa, agendamento
 *   até a confirmação e painel com as abas), com os estados capturados no celular (menu aberto, formulário com erro...).
 * - Celular de 430 px e tablet: a primeira dobra e as medições.
 * - Uso real no celular lento (390 px, processador 4x mais lento e rede 4G): desempenho (LCP, CLS, TBT, peso) e
 *   fluidez (quadros na rolagem, revelação dos blocos, animações), por src/site/qa-uso.js. Movimento reduzido: nada
 *   escondido e nenhuma animação rodando.
 * - Só acessa o próprio sistema (todo o resto é bloqueado) e manda o cabeçalho interno da conferência,
 *   para a visita não contar como abertura da empresa. Nada é enviado: tudo roda no modo demonstração.
 * - Um navegador por vez, fechado no fim de cada site (memória do Railway).
 * - Sem Chromium (CHROMIUM_PATH ou os caminhos comuns), devolve { disponivel: false } e o site fica
 *   marcado como "sem conferência visual".
 *
 * Devolve { ok, erros, avisos, tetos, medidas, interacoes, capturas, telas, testes, secoes, demonstracao, textos, uso,
 * escondidos, duracaoMs }:
 * - erros: problemas técnicos (o site não pode ser aprovado nem enviado);
 * - avisos: problemas de qualidade (entram na revisão e limitam a nota pelos "tetos");
 * - testes: cada teste de uso { nome, largura, essencial, ok, detalhe }: um essencial que falha é erro técnico; um
 *   secundário deixa funcionalidades no máximo 9 (dois ou mais, 8).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CAMINHOS = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/lib/chromium/chromium', '/opt/pw-browsers/chromium'];
const TOKEN = crypto.randomBytes(18).toString('hex');
const CABECALHO = 'x-gbl-conferencia';
const TELAS = [
  { nome: 'celular', largura: 360, altura: 780, movel: true },
  { nome: 'celular-390', largura: 390, altura: 844, movel: true },
  { nome: 'celular-430', largura: 430, altura: 932, movel: true },
  { nome: 'tablet', largura: 768, altura: 1024, movel: true },
  { nome: 'computador', largura: 1440, altura: 900, movel: false }
];
const TELA = { c360: TELAS[0], c390: TELAS[1], c430: TELAS[2], tablet: TELAS[3], computador: TELAS[4] };
const LARGURAS = TELAS.map(t => t.largura);
const nomeDaTela = (w) => (w === 360 ? 'celular' : w < 700 ? `celular de ${w} px` : w === 768 ? 'tablet' : 'computador');
const ondeDe = (w) => (w === 768 ? 'no tablet' : w >= 700 ? 'no computador' : `no ${nomeDaTela(w)}`);
// Os testes secundários: a falha deixa funcionalidades no máximo 9 (os outros são essenciais: a falha é erro técnico)
const SECUNDARIOS = ['botão flutuante', 'filtro do catálogo', 'fotos ampliadas', 'perguntas', 'mapa', 'carrossel', 'abas'];
const MAX_SECOES = 16; // capturas de seção por largura
const TEMPO_MAX = 330000; // a conferência inteira (as 5 larguras, os testes e o uso no celular lento)

// O idioma do navegador da conferência (o formato das datas, dos números e do Intl na página)
const AMBIENTE_PT = { LANG: 'pt_BR.UTF-8', LC_ALL: 'pt_BR.UTF-8', LANGUAGE: 'pt_BR:pt' };
// O nome que a conferência digita no agendamento, no pedido e no formulário: um nome comum, como o dos clientes
// fictícios da demonstração (a avaliação de verdade via "Teste da Conferência" nas capturas e pedia nomes comuns)
const NOME_DO_TESTE = 'Marina Duarte';

function caminhoChromium() {
  const env = String(process.env.CHROMIUM_PATH || '').trim();
  if (env) return fs.existsSync(env) ? env : '';
  return CAMINHOS.find(p => fs.existsSync(p)) || '';
}
const disponivel = () => Boolean(caminhoChromium());
/** A visita é da própria conferência? (o servidor não conta como abertura) */
const ehConferencia = (req) => Boolean(req && req.get && req.get(CABECALHO) === TOKEN);
/** Cabeçalho para os acessos internos do sistema (validação do link): também não contam como abertura. */
const cabecalhos = () => ({ [CABECALHO]: TOKEN });

let fila = Promise.resolve();
/** Confere um site (um por vez). url: endereço local da prévia; pasta: onde salvar as capturas. */
function conferir(url, opts = {}) {
  const r = fila.then(() => rodar(url, opts));
  fila = r.catch(() => {});
  return r;
}

const espera = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Percorre o agendamento online aberto na página, como um cliente, até a confirmação. Lança um erro com o motivo
 * quando uma etapa não funciona. naPrimeiraTela: roda na escolha do serviço (a captura da conferência). naEtapa(id):
 * roda na escolha do serviço ('servico'), com os horários do dia na tela ('horario') e na confirmação ('confirmado').
 * - Barbearia: 7 etapas (vários serviços e "Continuar"; o horário numa etapa própria).
 * - Consultório (odontologia): um atendimento por consulta, que já avança; o profissional só quando mais de um atende;
 *   a data e o horário na mesma tela; a confirmação na hora ou o pedido que o consultório confirma.
 */
async function percorrerAgendamento(pg, { naPrimeiraTela, naEtapa } = {}) {
  const confirmar = (cond, msg) => { if (!cond) throw new Error(msg); };
  const marcar = async (id) => { if (naEtapa) await naEtapa(id); };
  const etapa = (id) => pg.waitForFunction((x) => document.body.getAttribute('data-etapa') === x, { timeout: 8000 }, id).catch(() => { throw new Error(`não chegou na etapa "${id}"`); });
  // o "Continuar" que está na tela (no celular, o da barra de baixo)
  const continuar = () => pg.evaluate(() => { const bs = [...document.querySelectorAll('.ag-continuar')]; const b = bs.find(x => x.getClientRects().length) || bs[0]; if (b) b.click(); return Boolean(b); });
  const qualquerProfissional = () => pg.evaluate(() => { const b = document.querySelector('.ag-prof[data-id="qualquer"]') || document.querySelector('.ag-prof'); if (b) b.click(); return Boolean(b); });
  const od = await pg.evaluate(() => document.body.getAttribute('data-nicho') === 'odontologia');
  await etapa('servico');
  if (naPrimeiraTela) await naPrimeiraTela();
  await marcar('servico');
  if (od) {
    // o atendimento dos próximos horários da abertura (o de 30 minutos: src/agenda/exemplo.js proximosHorarios), como
    // quem clica num horário do quadro; sem ele, de preferência um atendimento confirmado na hora (o que o consultório
    // confirma também vale). Antes, a captura mostrava os horários de outro atendimento, mais longo, e a avaliação via
    // o quadro da abertura oferecer um horário "ocupado" no agendamento
    confirmar(await pg.evaluate(() => {
      const l = [...document.querySelectorAll('.ag-serv')];
      let doQuadro = '';
      try {
        const db = JSON.parse(document.getElementById('agenda-dados').textContent).base;
        const ativos = (db.servicos || []).filter(s => s.ativo !== false && !(s.itens || []).length);
        doQuadro = ((ativos.find(s => s.duracao === 30) || ativos[0]) || {}).id || '';
      } catch (e) { /* sem os dados: a regra de sempre */ }
      const b = l.find(x => doQuadro && x.getAttribute('data-id') === doQuadro) || l.find(x => !x.querySelector('.ag-conf.is-consultorio')) || l[0];
      if (b) b.click();
      return Boolean(b);
    }), 'não há atendimentos para escolher');
    await pg.waitForFunction(() => /^(profissional|data)$/.test(document.body.getAttribute('data-etapa') || ''), { timeout: 8000 }).catch(() => { throw new Error('o atendimento escolhido não avançou'); });
    if ((await pg.evaluate(() => document.body.getAttribute('data-etapa'))) === 'profissional') confirmar(await qualquerProfissional(), 'não há profissionais para escolher');
  } else {
    confirmar(await pg.evaluate(() => { const b = document.querySelector('.ag-serv'); if (b) b.click(); return Boolean(b); }), 'não há serviços para escolher');
    confirmar(await continuar(), 'não há o botão "Continuar"');
    await etapa('profissional');
    confirmar(await qualquerProfissional(), 'não há profissionais para escolher');
  }
  await etapa('data');
  let dia = false;
  for (let mes = 0; mes < 3 && !dia; mes++) {
    dia = await pg.evaluate(() => { const b = document.querySelector('.ag-dia.is-livre'); if (b) b.click(); return Boolean(b); });
    if (!dia) { await pg.evaluate(() => { const b = document.querySelector('[data-acao="mes"][data-d="1"]'); if (b) b.click(); }); await espera(200); }
  }
  confirmar(dia, 'o calendário não mostrou nenhum dia livre');
  // consultório: os horários do dia aparecem logo abaixo do calendário, na mesma etapa
  if (od) await pg.waitForFunction(() => Boolean(document.querySelector('#ag-horas .ag-hora[data-acao="hora"]')), { timeout: 8000 }).catch(() => { throw new Error('o dia escolhido não mostrou horários livres'); });
  else await etapa('horario');
  await marcar('horario');
  confirmar(await pg.evaluate(() => { const b = document.querySelector('.ag-hora[data-acao="hora"]'); if (b) b.click(); return Boolean(b); }), 'o dia escolhido não mostrou horários livres');
  await etapa('dados');
  await pg.type('#ag-nome', NOME_DO_TESTE);
  await pg.type('#ag-whats', '11987654321');
  confirmar(await continuar(), 'não há o botão "Revisar"');
  await etapa('revisao');
  await pg.evaluate(() => document.getElementById('ag-confirmar').click());
  await etapa('confirmado');
  // sem diferenciar maiúsculas: o estilo do site pode pôr o título da confirmação em caixa alta (o innerText vem assim)
  confirmar(await pg.evaluate((consultorio) => (consultorio ? /Seu agendamento foi confirmado!|Solicitação recebida\. Aguardando confirmação do consultório\./i : /confirmado com sucesso/i)
    .test(document.getElementById('ag-tela').innerText), od), 'a confirmação não apareceu');
  await marcar('confirmado');
}

/**
 * Percorre o pedido online da pizzaria como um cliente, na página do cardápio já aberta (/cardapio): uma pizza de
 * tamanho com mais de um sabor (meio a meio, com borda), uma bebida (ou outro item, se o cardápio tem), o carrinho (a
 * quantidade muda o total), a finalização (entrega com o endereço e o bairro, ou retirada), os dados, o pagamento, a
 * revisão e o envio, até o acompanhamento com o código. Lança um erro com o motivo quando uma etapa não funciona.
 * naEtapa(id): roda no cardápio ('cardapio'), com a pizza montada ('item'), no carrinho ('carrinho'), na revisão
 * ('revisao') e no pedido feito ('confirmado'). Devolve { codigo, recebimento }. Nada é enviado: é a demonstração.
 */
async function percorrerPedido(pg, { naEtapa } = {}) {
  const confirmar = (cond, msg) => { if (!cond) throw new Error(msg); };
  const marcar = async (id) => { if (naEtapa) await naEtapa(id); };
  const etapa = (id) => pg.waitForFunction((x) => document.body.getAttribute('data-etapa') === x, { timeout: 8000 }, id).catch(() => { throw new Error(`a finalização não chegou na etapa "${id}"`); });
  const janelaAberta = (sim) => pg.waitForFunction((x) => { const d = document.getElementById('pd-dialogo'); return Boolean(d && d.open) === x; }, { timeout: 6000 }, sim);
  const continuar = () => pg.evaluate(() => { const bs = [...document.querySelectorAll('.ag-continuar')]; const b = bs.find(x => x.getClientRects().length) || bs[0]; if (b) b.click(); return Boolean(b); });
  await pg.waitForFunction(() => document.querySelectorAll('.pd-item-btn[data-tipo="pizza"]:not([aria-disabled="true"])').length > 0, { timeout: 8000 }).catch(() => { throw new Error('o cardápio não mostrou nenhuma pizza'); });
  await marcar('cardapio');
  // A pizza: um tamanho de 2 sabores ou mais, um segundo sabor e a borda
  await pg.evaluate(() => { const b = document.querySelector('.pd-item-btn[data-tipo="pizza"]:not([aria-disabled="true"])'); b.scrollIntoView({ block: 'center' }); b.click(); });
  await janelaAberta(true).catch(() => { throw new Error('a pizza não abriu a personalização'); });
  const montou = await pg.evaluate(async () => {
    const pausa = (ms) => new Promise(r => setTimeout(r, ms));
    const tam = [...document.querySelectorAll('input[name="tamanho"]:not(:disabled)')].find(i => /até [2-9]/.test(i.closest('label').textContent));
    if (tam) { tam.click(); await pausa(150); }
    const outro = document.querySelector('#pd-ops-sabores input[name="sabor"]:not(:checked):not(:disabled)');
    if (tam && outro) { outro.click(); await pausa(150); }
    const borda = document.querySelectorAll('input[name="borda"]')[1];
    if (borda) { borda.click(); await pausa(150); }
    return { sabores: document.querySelectorAll('#pd-ops-sabores input[name="sabor"]:checked').length, preco: (document.getElementById('pd-add-v') || {}).textContent || '' };
  });
  confirmar(montou.sabores >= 1 && /\d/.test(montou.preco), 'a personalização não mostrou os sabores e o preço da pizza');
  await marcar('item');
  await pg.evaluate(() => document.getElementById('pd-add').click());
  await janelaAberta(false).catch(() => { throw new Error('a pizza montada não foi para o carrinho'); });
  // Uma bebida (ou outro item), quando o cardápio tem
  const temOutro = await pg.evaluate(() => { const b = document.querySelector('.pd-item-btn[data-tipo="outro"]:not([aria-disabled="true"])'); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; });
  if (temOutro) {
    await janelaAberta(true).catch(() => { throw new Error('a bebida não abriu as opções'); });
    await pg.evaluate(() => { const o = document.querySelector('input[name="opcao"]'); if (o) o.click(); });
    await espera(150);
    await pg.evaluate(() => document.getElementById('pd-add').click());
    await janelaAberta(false).catch(() => { throw new Error('a bebida não foi para o carrinho'); });
  }
  const qtd = await pg.evaluate(() => Number((document.getElementById('pd-qtd') || {}).textContent || 0));
  confirmar(qtd >= (temOutro ? 2 : 1), 'o carrinho não contou os itens');
  // O carrinho: no celular, a barra de baixo abre a folha; no computador, ele fica ao lado do cardápio
  await pg.evaluate(() => { const b = document.querySelector('[data-acao="ver-carrinho"]'); if (b && b.getClientRects().length) b.click(); else document.getElementById('carrinho').scrollIntoView({ block: 'start' }); });
  await espera(500);
  const onde = await pg.evaluate(() => (document.getElementById('pd-dialogo').open ? '#pd-dialogo' : '#pd-carrinho'));
  const total = () => pg.evaluate((r) => ((document.querySelector(`${r} .pd-tot-total span:last-child`) || {}).textContent || '').trim(), onde);
  const antes = await total();
  await pg.evaluate((r) => document.querySelector(`${r} [data-acao="qtd"][data-d="1"]`).click(), onde);
  await espera(250);
  const depois = await total();
  confirmar(/\d/.test(antes) && antes !== depois, 'a quantidade no carrinho não mudou o total');
  await marcar('carrinho');
  await Promise.all([
    pg.waitForNavigation({ waitUntil: 'networkidle0', timeout: 20000 }),
    pg.evaluate((r) => document.querySelector(`${r} .pd-finalizar-btn`).click(), onde)
  ]).catch(() => { throw new Error('o botão "Finalizar pedido" não abriu a finalização'); });
  // Como receber: a entrega (com o endereço e o bairro) quando a pizzaria entrega; senão, o que houver
  await etapa('receber');
  const rec = await pg.evaluate(() => { const l = [...document.querySelectorAll('input[name="recebimento"]')]; const i = l.find(x => x.value === 'entrega') || l[0]; if (i && !i.checked) i.click(); return i ? i.value : ''; });
  confirmar(rec, 'a finalização não mostrou como receber o pedido');
  await espera(200);
  if (rec === 'entrega') {
    await pg.type('#pd-rua', 'Rua da Conferência');
    await pg.type('#pd-numero', '100');
    const bairro = await pg.evaluate(() => { const o = [...document.querySelectorAll('#pd-bairro option')].find(x => x.value); return o ? o.value : ''; });
    confirmar(bairro, 'a entrega não mostrou os bairros atendidos');
    await pg.select('#pd-bairro', bairro);
  }
  confirmar(await continuar(), 'não há o botão "Continuar"');
  await etapa('dados');
  await pg.type('#pd-nome', NOME_DO_TESTE);
  await pg.type('#pd-whats', '11987654321');
  confirmar(await continuar(), 'não há o botão "Continuar" nos dados');
  await etapa('pagamento');
  confirmar(await pg.evaluate(() => { const i = document.querySelector('input[name="forma"]'); if (i) i.click(); return Boolean(i); }), 'a finalização não mostrou as formas de pagamento');
  await espera(150);
  confirmar(await continuar(), 'não há o botão "Continuar" no pagamento');
  await etapa('revisao');
  await marcar('revisao');
  await Promise.all([
    pg.waitForNavigation({ waitUntil: 'networkidle0', timeout: 20000 }),
    pg.evaluate(() => document.getElementById('pd-enviar').click())
  ]).catch(() => { throw new Error('o pedido não foi enviado'); });
  await pg.waitForFunction(() => document.body.getAttribute('data-etapa') === 'acompanhar', { timeout: 8000 }).catch(() => { throw new Error('o pedido enviado não abriu o acompanhamento'); });
  const codigo = await pg.evaluate(() => ((document.querySelector('.pd-acomp-codigo strong') || {}).textContent || '').trim());
  confirmar(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(codigo), 'o acompanhamento não mostrou o código do pedido');
  await marcar('confirmado');
  return { codigo, recebimento: rec };
}

// Nos testes do robô (QA_FALSO=1): só confere que a página abre, sem navegador (rápido). As evidências da conferência
// nova vêm do HTML: as 5 larguras e os testes de uso passam quando a página abre, a demonstração pela faixa e pelo
// rodapé e os textos pela análise de src/site/qa-uso.js (as afirmações que não estão na ficha)
async function falsa(url, { odonto = false, lead = null } = {}) {
  const inicio = Date.now();
  const r = await fetch(url, { headers: cabecalhos() });
  const html = await r.text();
  const ok = r.status === 200 && html.includes('data-previa');
  const QU = require('./qa-uso');
  const texto = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const textos = QU.analisarTextos({ secoes: [{ id: 'pagina', c: '', titulo: '', texto: texto.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n') }], botoes: [], longos: [] }, lead);
  const demo = { aviso: html.includes('class="gbl"'), rodape: /Demonstração não oficial criada pela GBL/.test(html), banco: 0, semSelo: 0 };
  const testes = ok ? ['menu', 'botão principal', 'janela de demonstração', 'formulário'].flatMap(nome => [390, 1440].map(largura => ({ nome, largura, essencial: true, ok: true }))) : [];
  return {
    disponivel: true, falsa: true, ok, erros: ok ? [] : [`A página respondeu ${r.status}.`], avisos: [], tetos: { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 },
    medidas: {}, interacoes: {}, capturas: [], telas: ok ? LARGURAS.slice() : [], testes, secoes: [],
    demonstracao: QU.avaliarDemonstracao({ site: ok ? [demo] : [] }), textos: { ...textos, secoes: [] }, uso: {}, escondidos: [],
    ...(odonto ? { odonto: { medidas: {}, problemas: [], avisos: [], erro: '' } } : {}), duracaoMs: Date.now() - inicio
  };
}

/**
 * Na página: as marcas do motor de direção criativa (html.v3) que esta conferência e o script das páginas procuram (o
 * menu, a abertura com o título e o botão, o final, a barra de agendar, as abas, o carrossel, as perguntas e o mapa de
 * cada seção que tem um deles). Devolve as que faltam, ou null fora do motor novo.
 */
function marcasQueFaltam() {
  if (!document.documentElement.classList.contains('v3')) return null;
  const f = [];
  const exigir = (sel, dentro = document) => { if (!dentro.querySelector(sel)) f.push(sel); };
  ['#topo', '#topo .logo', '#menu-btn', '#nav[data-espiao]', '.hero#inicio', '#inicio .hero-tit', '#inicio .acoes .btn', '#final'].forEach(s => exigir(s));
  if (document.documentElement.classList.contains('com-agenda') || document.documentElement.classList.contains('com-pedidos')) exigir('.barra-agendar a.btn');
  for (const s of document.querySelectorAll('section[data-c]')) {
    const c = s.getAttribute('data-c');
    if (c === 'oferta:abas') exigir('[data-abas]', s);
    if (/:carrossel$/.test(c)) exigir('[data-car]', s);
    if (/^duvidas:/.test(c)) exigir('.faq details', s);
    if (/^local:/.test(c)) { exigir('#mapa', s); exigir('#mapa-carregar', s); }
  }
  return f.map(x => x.replace(/^#inicio /, 'abertura: '));
}

/**
 * Odontologia (opção odonto, só a montagem da odontologia pede): as medições de src/site/qa-odontologia.js em 360 e
 * 1440 px (espaço vazio, laterais vazias, trechos sem foto, convites para agendar, fotos esticadas, textos e
 * acessibilidade), que viram avisos e tetos de nota, e a página inteira legível para a revisão: o computador em até 4
 * partes e o celular em até 2 folhas de colunas (fora do painel). limitesOdonto: os limites ajustados ao padrão de
 * qualidade (sem eles, os de sempre). Devolve também odonto: { medidas, problemas, avisos, erro }. Os sites do motor
 * novo de outros nichos pedem as mesmas medições com odonto: '<nicho>' (o nome vai junto: odonto.nicho).
 * assinatura ({ nome }: o nome da empresa): a assinatura visual do site em 360 e 1440 px (src/site/qa-assinatura.js),
 * para a comparação com os sites anteriores, medida com a página já rolada até o fim. Devolve também assinatura (ou
 * null, quando a medição falhou).
 * Motor novo, com estilo exclusivo da IA: a página é medida com e sem ele em 360, 768 e 1440 px (src/site/qa-estilo.js).
 * Devolve também estiloIA: { medido: [larguras], quebrou: [motivos com a tela] }; o que ele quebra reprova a página.
 */
async function rodar(url, { pasta, tempoMax = TEMPO_MAX, odonto = false, limitesOdonto = null, assinatura = null, lead = null } = {}) {
  if (process.env.NODE_ENV === 'test' && process.env.QA_FALSO === '1') return falsa(url, { odonto, lead });
  const executavel = caminhoChromium();
  if (!executavel) return { disponivel: false, ok: true, erros: [], avisos: ['Sem conferência visual: o Chromium não está instalado no servidor.'], tetos: {}, medidas: {}, interacoes: {}, capturas: [] };
  const puppeteer = require('puppeteer-core');
  const inicio = Date.now();
  const origem = new URL(url).origin;
  const erros = new Set();
  const avisos = new Set();
  const tetos = { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 };
  const motivosTeto = {}; // por que cada teto baixou (vai para o motivo da nota)
  const limitar = (criterio, nota, motivo, lista = avisos) => {
    tetos[criterio] = Math.min(tetos[criterio] ?? 10, nota); // critério sem teto ainda vale 10
    lista.add(motivo);
    const m = motivosTeto[criterio] || (motivosTeto[criterio] = []);
    if (!m.includes(motivo) && m.length < 4) m.push(motivo);
  };
  const medidas = {};
  const interacoes = {};
  const capturas = [];
  if (pasta) fs.mkdirSync(pasta, { recursive: true });
  const QO = odonto ? require('./qa-odontologia') : null;
  const medOd = {};
  const errosOd = [];
  const QA_A = assinatura ? require('./qa-assinatura') : null;
  const medA = {};
  const QE = require('./qa-estilo');
  const estiloIA = { medido: [], quebrou: [] };
  const QU = require('./qa-uso');
  // Fotos reais (a marca fotos: 2 no DNA): as medições das fotos (src/site/qa-fotos.js) e a passada sem as fotos do Google
  const projetoDoLead = lead && lead.previa && lead.previa.projeto;
  const QF = projetoDoLead && projetoDoLead.criativo && projetoDoLead.criativo.fotos === 2 ? require('./qa-fotos') : null;
  const comGoogle = Boolean(QF && (lead.previa.fotos || []).some(f => f && !f.real));
  const fotosReais = {};
  // As evidências da conferência nova: as larguras vistas, os testes de uso, as seções capturadas, a demonstração, os
  // textos da página (390 px), o que aparece em cada largura e o uso no celular lento
  const telas = new Set();
  const testes = [];
  const secoes = [];
  const demonstracao = { site: [], agendamento: [], painel: [], pedido: [] };
  const importantes = { celular: null, computador: null };
  let textosBrutos = null;
  const uso = {};
  const medOdExtra = {};
  let comAgenda = false; // o site tem agendamento online (e o painel do dono)
  let comPedidos = false; // a pizzaria tem os pedidos online (o cardápio com o carrinho e o painel de pedidos)
  let demo = true; // a prévia está no modo demonstração (nada sai do navegador)
  // O tempo de cada parte (ms): cada largura, o uso no celular lento e, somadas, as medições de estrutura e do estilo
  const tempos = {};
  let marco = Date.now();
  const fimDaParte = (nome) => { const agora = Date.now(); tempos[nome] = agora - marco; marco = agora; };
  const somar = (nome, desde) => { tempos[nome] = (tempos[nome] || 0) + (Date.now() - desde); };

  const browser = await puppeteer.launch({
    executablePath: executavel, headless: true,
    // Em português (--lang): os campos de data do painel e do agendamento aparecem como para quem abre no Brasil
    // (dia/mês/ano); em inglês, a captura que a avaliação vê mostrava a data no formato americano. No Linux, o formato
    // dos campos de data vem do LANG do processo (só o --lang deixava 12/10/2026 para 10 de dezembro)
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions', '--lang=pt-BR', '--accept-lang=pt-BR,pt'],
    env: { ...process.env, ...AMBIENTE_PT }
  });
  const tempo = setTimeout(() => { browser.close().catch(() => {}); }, tempoMax);
  try {
    // Página nova, presa ao próprio sistema, com o registro de erros. lento: o celular lento do uso real (processador 4x
    // mais lento e rede 4G simulada), com as medições de src/site/qa-uso.js desde o início do carregamento
    // limpo: numa janela anônima, sem o que as outras páginas da conferência guardaram no navegador (o painel do dono
    // mostra só os dados fictícios da demonstração, sem os agendamentos feitos pelos testes)
    async function abrir(tela, { escala = 1, reduzido = false, caminho = '', lento = false, limpo = false } = {}) {
      const contexto = limpo ? await browser.createBrowserContext() : null;
      const page = await (contexto || browser).newPage();
      if (contexto) page.once('close', () => { contexto.close().catch(() => {}); });
      const log = [];
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: escala, isMobile: tela.movel, hasTouch: tela.movel });
      if (reduzido) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      if (lento) {
        // a primeira visita (sem o que as outras páginas da conferência deixaram no cache do navegador)
        await page.setCacheEnabled(false);
        await page.evaluateOnNewDocument(QU.instrumentar);
        await page.emulateCPUThrottling(4);
        await page.emulateNetworkConditions(puppeteer.PredefinedNetworkConditions['Fast 4G']);
      }
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const u = req.url();
        if (u.startsWith('data:') || u.startsWith('about:')) return req.continue();
        if (u.startsWith(origem)) return req.continue({ headers: { ...req.headers(), [CABECALHO]: TOKEN } });
        return req.abort('blockedbyclient');
      });
      page.on('pageerror', (e) => log.push(`Erro de script: ${String(e && e.message || e).slice(0, 160)}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/blocked|ERR_BLOCKED|Failed to load resource/i.test(m.text())) log.push(`Erro no console: ${m.text().slice(0, 160)}`); });
      page.on('requestfailed', (req) => { if (req.url().startsWith(origem)) log.push(`Arquivo não carregou: ${req.url().replace(origem, '')}`); });
      page.on('response', (res) => { if (res.url().startsWith(origem) && res.status() >= 400) log.push(`Arquivo com erro ${res.status()}: ${res.url().replace(origem, '')}`); });
      await page.evaluateOnNewDocument(() => {
        window.__cls = 0; window.__lcp = 0;
        try {
          new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
          new PerformanceObserver((l) => { const e = l.getEntries(); if (e.length) window.__lcp = e[e.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch (e) { /* navegador sem suporte */ }
      });
      const res = await page.goto(url + caminho, { waitUntil: 'networkidle0', timeout: lento ? 60000 : 30000 });
      if (!res || res.status() !== 200) throw new Error(`A página${caminho ? ` ${caminho}` : ''} respondeu ${res ? res.status() : 'nada'}.`);
      const marca = await page.evaluate(() => document.body && document.body.hasAttribute('data-previa'));
      if (!marca) throw new Error(`A página${caminho ? ` ${caminho}` : ''} abriu, mas não é o site da prévia.`);
      await espera(caminho ? 500 : 1300); // animações da abertura
      return { page, log };
    }
    async function rolarAteOFim(page) {
      const altura = await page.evaluate(() => document.documentElement.scrollHeight);
      const passo = await page.evaluate(() => Math.round(window.innerHeight * 0.7));
      for (let y = 0; y < altura; y += passo) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await espera(90); }
      await espera(1000);
    }
    async function salvar(page, nome, opts = {}) {
      if (!pasta) return null;
      const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 72, ...opts }));
      fs.writeFileSync(path.join(pasta, nome), buf);
      capturas.push(nome);
      return buf;
    }
    // Página inteira em colunas lado a lado (uma imagem legível para a revisão)
    async function folha(page, nome, { escala, coluna }) {
      if (!pasta) return;
      // Como o visitante vê: sem o preenchimento nem os avisos deixados pelo teste do formulário
      await page.evaluate(() => {
        for (const f of document.querySelectorAll('form')) {
          f.reset();
          for (const c of f.querySelectorAll('[aria-invalid]')) c.setAttribute('aria-invalid', 'false');
          const entrega = f.querySelector('select[name="entrega"]');
          if (entrega) entrega.dispatchEvent(new Event('change', { bubbles: true }));
        }
        for (const e of document.querySelectorAll('form [id^="e-"]')) e.hidden = true;
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      }).catch(() => {});
      await espera(400); // a borda do campo volta ao normal com uma transição
      const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 70, fullPage: true, captureBeyondViewport: true }));
      const { largura, altura } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, altura: document.documentElement.scrollHeight }));
      const w = Math.round(largura * escala);
      const h = Math.round(altura * escala);
      const n = Math.max(1, Math.ceil(h / coluna));
      const alt = Math.min(coluna, h);
      const p2 = await browser.newPage();
      await p2.setViewport({ width: n * w + (n - 1) * 14, height: alt, deviceScaleFactor: 1 });
      const src = `data:image/jpeg;base64,${buf.toString('base64')}`;
      const colunas = Array.from({ length: n }, (_, i) => `<div style="position:relative;width:${w}px;height:${alt}px;overflow:hidden;flex:none"><img src="${src}" style="position:absolute;left:0;top:${-i * coluna}px;width:${w}px;height:${h}px"></div>`).join('');
      await p2.setContent(`<body style="margin:0;background:#555;display:flex;gap:14px;align-items:flex-start">${colunas}</body>`, { waitUntil: 'load' });
      fs.writeFileSync(path.join(pasta, nome), Buffer.from(await p2.screenshot({ type: 'jpeg', quality: 70 })));
      capturas.push(nome);
      await p2.close();
    }
    // Odontologia: as medições de src/site/qa-odontologia.js (uma falha fica registrada e a conferência segue)
    async function medirOdonto(page, tela) {
      const t0 = Date.now();
      if (QO) {
        try { medOd[tela.largura] = await QO.medir(page, tela, { foco: !tela.movel }); } catch (e) { errosOd.push(`medições em ${tela.largura} px: ${String(e && e.message || e).slice(0, 100)}`); }
      }
      await medirAssinatura(page, tela);
      somar('estrutura', t0);
    }
    // Celulares de 390 e 430 px: as mesmas medições, à parte (no fim, só os tipos de problema que o de 360 px não teve)
    async function medirOdontoExtra(page, tela) {
      if (!QO) return;
      const t0 = Date.now();
      try { medOdExtra[tela.largura] = await QO.medir(page, tela, { foco: false }); } catch (e) { errosOd.push(`medições em ${tela.largura} px: ${String(e && e.message || e).slice(0, 100)}`); }
      somar('estrutura', t0);
    }
    // A assinatura visual (a comparação com os sites anteriores): mede a partir do topo e devolve a página onde estava
    async function medirAssinatura(page, tela) {
      if (!QA_A) return;
      try {
        const y = await page.evaluate(() => window.scrollY);
        medA[tela.largura] = await QA_A.medir(page, tela.largura, { nome: assinatura.nome || '' });
        await page.evaluate((v) => window.scrollTo(0, v), y);
      } catch (e) { /* sem assinatura nesta largura: o site só não é comparado por ela */ }
    }
    // Motor novo: o estilo exclusivo da IA medido com e sem ele (src/site/qa-estilo.js). O que ele quebra (sobreposição,
    // contraste, rolagem lateral, selos e avisos) reprova a página; a montagem tira o estilo e confere de novo
    async function conferirEstilo(page, tela) {
      const onde = ondeDe(tela.largura);
      const t0 = Date.now();
      try {
        const r = await QE.conferir(page);
        somar('estilo', t0);
        if (!r) return;
        estiloIA.medido.push(tela.largura);
        for (const m of r.quebrou) estiloIA.quebrou.push(`${m} ${onde}`);
        if (r.quebrou.length) limitar('funcionalidades', 5, `O estilo exclusivo quebrou a página ${onde}: ${r.quebrou.slice(0, 2).join('; ')}.`, erros);
      } catch (e) {
        avisos.add(`O estilo exclusivo não foi medido ${onde}: ${String(e && e.message || e).slice(0, 100)}`);
      }
    }
    // Odontologia: a página inteira legível para a revisão (fora da lista do painel), por recortes: uma captura só de
    // página muito longa sai deformada. Cada imagem com até 1,15 megapixel e 1.568 px no lado maior (o que a IA lê
    // sem reduzir).
    async function recorte(page, y, largura, altura, escala) {
      return Buffer.from(await page.screenshot({ type: 'jpeg', quality: 74, clip: { x: 0, y, width: largura, height: altura, scale: escala }, captureBeyondViewport: true }));
    }
    // Computador: até 4 partes, de cima para baixo
    async function paginaEmPartes(page) {
      const { largura, altura } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, altura: document.documentElement.scrollHeight }));
      const n = Math.min(4, Math.max(1, Math.ceil(altura / 2200)));
      const parte = Math.ceil(altura / n);
      let escala = Math.min(1, 1568 / parte, Math.sqrt(1150000 / (largura * parte)));
      // o recorte arredonda para cima: reduz um pouco até caber de fato
      while (escala > 0.2 && Math.ceil(largura * escala) * Math.ceil(parte * escala) > 1150000) escala *= 0.99;
      for (let i = 0; i < n; i++) {
        const y = i * parte;
        fs.writeFileSync(path.join(pasta, `computador-parte-${i + 1}.jpg`), await recorte(page, y, largura, Math.min(parte, altura - y), escala));
      }
    }
    // Celular: até 2 folhas, cada uma com a página em colunas lado a lado
    async function paginaEmFolhas(page) {
      const { largura, altura } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, altura: document.documentElement.scrollHeight }));
      const nFolhas = altura > 6000 ? 2 : 1;
      const porFolha = Math.ceil(altura / nFolhas);
      const cols = Math.max(1, Math.round(Math.sqrt(porFolha / largura)));
      const coluna = Math.ceil(porFolha / cols);
      const vao = 12;
      let escala = Math.min(1, 1568 / coluna, (1568 - (cols - 1) * vao) / (cols * largura));
      while (escala > 0.2 && (cols * largura * escala + (cols - 1) * vao) * coluna * escala > 1150000) escala *= 0.97;
      const w = Math.round(largura * escala);
      for (let f = 0; f < nFolhas; f++) {
        const partes = [];
        for (let c = 0; c < cols; c++) {
          const y = f * porFolha + c * coluna;
          const alt = Math.min(coluna, altura - y, (f + 1) * porFolha - y);
          if (alt <= 0) break;
          partes.push({ src: `data:image/jpeg;base64,${(await recorte(page, y, largura, alt, escala)).toString('base64')}`, h: Math.round(alt * escala) });
        }
        if (!partes.length) break;
        const p2 = await browser.newPage();
        await p2.setViewport({ width: partes.length * w + (partes.length - 1) * vao, height: Math.max(...partes.map(p => p.h)), deviceScaleFactor: 1 });
        await p2.setContent(`<body style="margin:0;background:#555;display:flex;gap:${vao}px;align-items:flex-start">${partes.map(p => `<img src="${p.src}" style="display:block;flex:none;width:${w}px;height:${p.h}px">`).join('')}</body>`, { waitUntil: 'load' });
        fs.writeFileSync(path.join(pasta, `celular-folha-${f + 1}.jpg`), Buffer.from(await p2.screenshot({ type: 'jpeg', quality: 74 })));
        await p2.close();
      }
    }
    async function capturasOdonto(page, fn) {
      if (!QO || !pasta) return;
      try { await fn(page); } catch (e) { errosOd.push(`capturas completas: ${String(e && e.message || e).slice(0, 100)}`); }
    }
    // Contraste do título sobre a foto da abertura (o texto some e mede-se o fundo atrás dele)
    async function contrasteDaAbertura(page) {
      const caixa = await page.evaluate(() => {
        const t = document.querySelector('.hero-imersiva .hero-tit');
        if (!t) return null;
        // Foto do Google na abertura: na conferência, um bloco neutro no lugar dela (a regra do Google não permite
        // analisar a foto). O véu sobre ela é o mais forte (src/site/fotos-vivo.js), e o contraste não é medido
        if ([...document.querySelectorAll('.hero-imersiva img')].some(im => /^\/p\/[^/]+\/foto\/\d+\//.test(im.getAttribute('src') || ''))) return null;
        const r = t.getBoundingClientRect();
        document.querySelector('.hero-imersiva .hero-txt').style.visibility = 'hidden';
        return { x: Math.max(0, r.left), y: Math.max(0, r.top + window.scrollY), width: Math.min(r.width, document.documentElement.clientWidth), height: r.height };
      });
      if (!caixa || caixa.width < 10 || caixa.height < 10) return null;
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(250);
      const buf = Buffer.from(await page.screenshot({ type: 'png', clip: caixa, captureBeyondViewport: true }));
      await page.evaluate(() => { document.querySelector('.hero-imersiva .hero-txt').style.visibility = ''; });
      const p2 = await browser.newPage();
      await p2.setContent('<body></body>');
      const lum = await p2.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const ls = [];
        for (let i = 0; i < d.length; i += 16) ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
        ls.sort((a, b) => a - b);
        return ls[Math.floor(ls.length * 0.85)] || 0;
      }, `data:image/png;base64,${buf.toString('base64')}`);
      await p2.close();
      return 1.05 / (lum + 0.05);
    }
    // Medidas de layout depois de rolar a página.
    // extra (páginas do agendamento): também ignora o que está num bloco fechado (<details>), numa área com rolagem
    // lateral própria (tabela) e os rótulos escondidos dos botões só com ícone (leitores de tela).
    async function medirLayout(page, extra = false) {
      return page.evaluate((extra) => {
        const vw = document.documentElement.clientWidth;
        const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
        const fechado = (el) => { const d = el.closest('details'); return Boolean(d && !d.open && !el.closest('summary')); };
        const comRolagem = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
        // Odontologia (estrutura própria): o que está dentro do carrossel e da lista de abas, que rolam de lado de propósito
        const rolaDeLado = (el) => Boolean(el.parentElement && el.parentElement.closest('.od-car-lista, .od-abas-lista'));
        // Motor novo (html.v3): a foto maior que a moldura (o enquadramento fechado amplia a foto) fica cortada por ela;
        // com a moldura dentro da tela, nada sai da tela
        const fotoRecortada = (el) => {
          if (!document.documentElement.classList.contains('v3') || !/^(IMG|VIDEO|PICTURE)$/.test(el.tagName)) return false;
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (!/(hidden|clip)/.test(getComputedStyle(p).overflowX)) continue;
            const r = p.getBoundingClientRect();
            return r.left >= -1 && r.right <= vw + 1;
          }
          return false;
        };
        // As formas de dentro de um desenho (SVG) ficam recortadas pelo próprio desenho: conta o desenho inteiro
        const dentroDoDesenho = (el) => Boolean(el.ownerSVGElement) && getComputedStyle(el.ownerSVGElement).overflow !== 'visible';
        const ignorar = (el) => el.closest('.galeria-carrossel, .filtro, dialog, .hero-deco, .sr, .nav, .pular, .hero-midia, .faixa-midia') || (extra && (fechado(el) || comRolagem(el))) || rolaDeLado(el) || fotoRecortada(el) || dentroDoDesenho(el);
        const visivel = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && !el.closest('[hidden], .escondido, dialog:not([open])'); };
        const fora = new Set();
        const cortados = new Set();
        for (const el of document.querySelectorAll('main *, header *, footer *, .gbl')) {
          if (ignorar(el) || !visivel(el)) continue;
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (r.right > vw + 1 || r.left < -1) fora.add(nome(el));
          if (/^(H1|H2|H3|H4|P|A|BUTTON|SPAN|LI|SUMMARY|LABEL|STRONG)$/.test(el.tagName) && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && !el.classList.contains('logo-nome') &&
            !(extra && (el.clientWidth <= 1 || el.clientHeight <= 1))) cortados.add(nome(el));
        }
        // Peças da primeira dobra que não podem se sobrepor
        const chave = ['.gbl', '.topo .logo', '.menu-btn', '.hero-rotulo', '.hero-tit', '.hero-sub', '.hero .acoes'].map(s => document.querySelector(s)).filter(el => el && visivel(el));
        const sobrepostos = [];
        for (let i = 0; i < chave.length; i++) {
          for (let j = i + 1; j < chave.length; j++) {
            const a = chave[i].getBoundingClientRect(); const b = chave[j].getBoundingClientRect();
            if (chave[i].contains(chave[j]) || chave[j].contains(chave[i])) continue;
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (x > 4 && y > 4) sobrepostos.push(`${nome(chave[i])} e ${nome(chave[j])}`);
          }
        }
        const pequenos = new Set();
        for (const el of document.querySelectorAll('a, button, summary, select, input, textarea')) {
          if (!visivel(el) || el.closest('.sr, .pular') || el.type === 'hidden') continue;
          if (el.tagName === 'A' && !el.classList.contains('btn') && el.closest('p, li') && !el.closest('nav')) continue; // link dentro do texto
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (r.height < 24 || r.width < 24 || (el.classList.contains('btn') && r.height < 40)) pequenos.add(`${nome(el)} (${Math.round(r.width)}x${Math.round(r.height)})`);
        }
        const invisiveis = [...document.querySelectorAll('.rv')].filter(el => visivel(el) && getComputedStyle(el).opacity !== '1').length;
        const quebradas = [...document.images].filter(i => i.src && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));
        const recursos = performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'));
        return {
          rolagemLateral: document.documentElement.scrollWidth > vw + 1, fora: [...fora].slice(0, 8), cortados: [...cortados].slice(0, 8),
          sobrepostos, pequenos: [...pequenos].slice(0, 8), invisiveis, quebradas,
          altura: document.documentElement.scrollHeight, pesoKb: Math.round(recursos.reduce((s, r) => s + (r.transferSize || 0), 0) / 1024),
          cls: Math.round((window.__cls || 0) * 1000) / 1000, lcpMs: Math.round(window.__lcp || 0)
        };
      }, extra);
    }
    // Fotos reais: nenhuma imagem de banco, o crédito em cada foto do Google, nenhum texto por cima delas e nenhuma foto
    // repetida. São as regras do Google e do site: o que falha é erro (o site não sai assim)
    async function medirFotos(page, tela, { semGoogle = false } = {}) {
      if (!QF) return;
      const t0 = Date.now();
      const onde = `${ondeDe(tela.largura)}${semGoogle ? ' sem as fotos do Google' : ''}`;
      try {
        const r = await QF.medir(page);
        fotosReais[`${tela.largura}${semGoogle ? '-sem-google' : ''}`] = r;
        if (r.banco.length) limitar('funcionalidades', 4, `Imagem de banco num site com as fotos reais ${onde}: ${r.banco[0]}.`, erros);
        if (r.semCredito.length) limitar('funcionalidades', 4, `Foto do Google sem o crédito ${onde}: ${r.semCredito.slice(0, 3).join(', ')}.`, erros);
        if (r.textoSobre.length) limitar('funcionalidades', 4, `Texto por cima de foto do Google ${onde}: ${r.textoSobre.slice(0, 3).join('; ')}.`, erros);
        if (r.repetidas.length) limitar(tela.largura < 700 ? 'mobile' : 'fluidez', 6, `A mesma foto em mais de um lugar ${onde}: ${r.repetidas.slice(0, 3).join(', ')}.`, erros);
        if (r.quebradas.length) limitar('desempenho', 6, `Foto autorizada não carregou ${onde}: ${r.quebradas[0]}`, erros);
        // A regra das fotos reais: nada desenhado no lugar de foto e nenhum espaço guardado para foto que não existe
        if (r.desenhos && r.desenhos.length) limitar('identidade', 6, `Desenho no lugar de foto ${onde}: ${r.desenhos.slice(0, 2).join('; ')}.`, erros);
        if (r.reservados && r.reservados.length) limitar('impacto', 6, `Espaço guardado para foto que não existe ${onde}: ${r.reservados.slice(0, 2).join('; ')}.`, erros);
      } catch (e) {
        avisos.add(`As medições das fotos ${onde} falharam: ${String(e && e.message || e).slice(0, 100)}`);
      }
      somar('fotos', t0);
    }
    // Celulares de 390 e 430 px: só o que o de 360 px não mostrou (o mesmo problema não conta três vezes)
    function registrar(tela, m, log) {
      medidas[tela.largura] = m;
      const onde = ondeDe(tela.largura);
      for (const e of log) limitar('funcionalidades', 4, e, erros);
      if (m.quebradas.length) limitar('desempenho', 6, `Imagem quebrada: ${m.quebradas[0]}`, erros);
      const movel = tela.largura < 700;
      const criterio = movel && tela.largura !== 768 ? 'mobile' : 'fluidez';
      const base = tela.largura === 390 || tela.largura === 430 ? medidas[360] : null;
      const novo = (k) => !base || !(Array.isArray(base[k]) ? base[k].length : base[k]);
      if (m.rolagemLateral && novo('rolagemLateral')) limitar(criterio, 5, `Rolagem lateral ${onde}.`);
      if (m.fora.length && novo('fora')) limitar(criterio, 7, `Elementos saindo da tela ${onde}: ${m.fora.slice(0, 3).join(', ')}.`);
      if (m.cortados.length && novo('cortados')) limitar(criterio, 7, `Texto cortado ${onde}: ${m.cortados.slice(0, 3).join(', ')}.`);
      if (m.sobrepostos.length && novo('sobrepostos')) limitar(criterio, 6, `Elementos sobrepostos na abertura ${onde}: ${m.sobrepostos.slice(0, 2).join('; ')}.`);
      if ((tela.largura === 360 || base) && m.pequenos.length && novo('pequenos')) limitar('mobile', 8, `Alvos de toque pequenos ${onde}: ${m.pequenos.slice(0, 3).join(', ')}.`);
      if (m.invisiveis && novo('invisiveis')) limitar('animacoes', 5, `${m.invisiveis} bloco(s) continuam invisíveis depois de rolar ${onde}.`);
      if (m.cls > 0.25 && (!base || base.cls <= 0.25)) limitar('desempenho', 5, `A página pula ao carregar ${onde} (CLS ${m.cls}).`);
      else if (m.cls > 0.1 && (!base || base.cls <= 0.1)) limitar('desempenho', 7, `A página pula um pouco ao carregar ${onde} (CLS ${m.cls}).`);
    }
    // Páginas do agendamento e do painel: os mesmos problemas da página principal, com o nome da página no motivo.
    // criterio: mobile (celular) ou fluidez (computador); pequenos: os alvos de toque (só no celular de 360 px)
    async function medirExtra(page, log, onde, { criterio = 'mobile', pequenos = true } = {}) {
      const m = await medirLayout(page, true);
      for (const e of log) limitar('funcionalidades', 4, `${e} (${onde})`, erros);
      if (m.quebradas.length) limitar('desempenho', 6, `Imagem quebrada ${onde}: ${m.quebradas[0]}`, erros);
      if (m.rolagemLateral) limitar(criterio, 5, `Rolagem lateral ${onde}.`);
      if (m.fora.length) limitar(criterio, 7, `Elementos saindo da tela ${onde}: ${m.fora.slice(0, 3).join(', ')}.`);
      if (m.cortados.length) limitar(criterio, 7, `Texto cortado ${onde}: ${m.cortados.slice(0, 3).join(', ')}.`);
      if (pequenos && m.pequenos.length) limitar('mobile', 8, `Alvos de toque pequenos ${onde}: ${m.pequenos.slice(0, 3).join(', ')}.`);
      return m;
    }
    async function tentar(nome, fn, { largura = 360 } = {}) {
      const chave = largura === 360 ? nome : `${nome} (${largura} px)`;
      const essencial = !SECUNDARIOS.includes(nome);
      try {
        const r = await fn();
        interacoes[chave] = r === undefined ? 'ok' : r;
        testes.push({ nome, largura, essencial, ok: true, ...(r === 'não se aplica' ? { naoSeAplica: true } : {}) });
      } catch (e) {
        const msg = String(e && e.message || e);
        interacoes[chave] = `falhou: ${msg.slice(0, 120)}`;
        testes.push({ nome, largura, essencial, ok: false, detalhe: msg.slice(0, 120) });
        const onde = largura === 360 ? '' : ` ${ondeDe(largura)}`;
        // Essencial (menu, botões principais, barra, demonstração, formulário, agendamento, painel): erro técnico.
        // Secundário (fotos ampliadas, perguntas, mapa, carrossel, abas, filtro, botão flutuante): a nota de
        // funcionalidades fica no máximo 9 (com 2 ou mais, 8: no fim da conferência).
        if (essencial) limitar('funcionalidades', 5, `Não funcionou${onde}: ${nome} (${msg.slice(0, 80)}).`, erros);
        else limitar('funcionalidades', 9, `Não funcionou${onde}: ${nome} (${msg.slice(0, 80)}).`);
      }
    }
    const confirmar = (cond, msg) => { if (!cond) throw new Error(msg); };
    const tem = async (page, sel) => Boolean(await page.$(sel));
    // Captura de um estado da página (só no celular de 390 px: o menu aberto, a janela da demonstração...)
    const estado = async (page, o, nome) => { if (o && o.estados) await salvar(page, nome); };

    // ── Os testes de uso: as mesmas funções em cada largura ──
    // Menu do celular: abre, o link fecha o menu (com o: { estados, chegada }, a captura do menu aberto e a chegada na seção)
    async function testeMenu(page, o = {}) {
      if (!(await page.$('#menu-btn')) || !(await page.evaluate(() => getComputedStyle(document.getElementById('menu-btn')).display !== 'none'))) return 'não se aplica';
      await page.click('#menu-btn');
      await espera(350);
      confirmar(await page.evaluate(() => document.getElementById('nav').classList.contains('aberto') && document.getElementById('nav').getBoundingClientRect().height > 40), 'o menu não abriu');
      await estado(page, o, 'estado-menu.jpg');
      if (o.chegada) {
        const r = await page.evaluate(QU.linkDoMenuNaPagina);
        if (r) {
          uso.menu = { testado: true, suave: r.suave, chegou: r.chegou, largura: 390 };
          confirmar(r.moveu || r.chegou, `o link "${r.texto}" do menu não levou até a seção`);
        }
      } else {
        await page.evaluate(() => { const a = document.querySelector('#nav a[href^="#"]'); if (a) a.click(); });
      }
      await espera(350);
      confirmar(await page.evaluate(() => !document.getElementById('nav').classList.contains('aberto')), 'o menu não fechou depois do clique');
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    // Computador: os links do menu levam até a seção
    async function testeLinksDoMenu(page) {
      if (await page.evaluate(() => { const b = document.getElementById('menu-btn'); return Boolean(b && getComputedStyle(b).display !== 'none'); })) return 'não se aplica';
      const r = await page.evaluate(QU.linkDoMenuNaPagina);
      if (!r) return 'não se aplica';
      if (!uso.menu) uso.menu = { testado: true, suave: r.suave, chegou: r.chegou, largura: 1440 };
      confirmar(r.moveu || r.chegou, `o link "${r.texto}" do menu não levou até a seção`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(300);
    }
    async function testeFlutuante(page) {
      if (!(await tem(page, '.flutuante')) || await page.evaluate(() => getComputedStyle(document.querySelector('.flutuante')).display === 'none')) return 'não se aplica';
      await page.evaluate(() => { const h = document.querySelector('.hero'); window.scrollTo(0, (h ? h.offsetTop + h.offsetHeight : 600) + 300); });
      await espera(500);
      confirmar(await page.evaluate(() => document.querySelector('.flutuante').classList.contains('visivel')), 'o botão do WhatsApp não apareceu depois da abertura');
    }
    // Com agendamento online, o botão da barra leva para ele; sem (a pizzaria), para o formulário da própria página
    async function testeBarra(page, comAgenda) {
      if (!(await tem(page, '.barra-agendar'))) return 'não se aplica';
      await page.evaluate(() => { const h = document.querySelector('.hero'); window.scrollTo(0, (h ? h.offsetTop + h.offsetHeight : 600) + 300); });
      await espera(600);
      const r = await page.evaluate(() => {
        const b = document.querySelector('.barra-agendar');
        const a = b.querySelector('a.btn');
        const caixa = b.getBoundingClientRect();
        const href = a ? a.getAttribute('href') || '' : '';
        let alvo = false;
        try { alvo = /^#./.test(href) && Boolean(document.getElementById(decodeURIComponent(href.slice(1)))); } catch (e) { /* endereço inválido */ }
        return { visivel: b.classList.contains('visivel') && getComputedStyle(b).visibility !== 'hidden' && caixa.bottom <= window.innerHeight + 1, href, alvo };
      });
      confirmar(r.visivel, comAgenda ? 'a barra "Agendar horário" não apareceu depois da abertura' : 'a barra do celular não apareceu depois da abertura');
      if (comAgenda) confirmar(/\/agendar$/.test(r.href), 'o botão da barra não leva para o agendamento');
      else if (comPedidos) confirmar(/\/cardapio$/.test(r.href), 'o botão da barra não leva para o cardápio do pedido online');
      else confirmar(r.alvo, 'o botão da barra não leva para o formulário da página');
    }
    // O botão principal da abertura leva à ação: o agendamento, uma seção da página ou a janela da demonstração
    async function testeBotaoPrincipal(page, demo) {
      const r = await page.evaluate(() => {
        const b = document.querySelector('#inicio .acoes .btn, .hero .acoes .btn');
        if (!b) return null;
        const href = b.getAttribute('href') || '';
        let alvo = false;
        try { alvo = /^#./.test(href) && Boolean(document.getElementById(decodeURIComponent(href.slice(1)))); } catch (e) { /* endereço inválido */ }
        return { href, alvo, demo: b.hasAttribute('data-demo'), visivel: b.getClientRects().length > 0 };
      });
      if (!r) return 'não se aplica';
      confirmar(r.visivel, 'o botão principal da abertura não aparece');
      if (demo) confirmar(!/^(tel:|https:\/\/wa\.me\/)/.test(r.href), 'o botão principal leva ao WhatsApp ou ao telefone de verdade na demonstração');
      if (/\/(agendar|cardapio)$/.test(r.href) || (!demo && /^(tel:|https:\/\/wa\.me\/)/.test(r.href))) return;
      if (r.demo) {
        await page.evaluate(() => { const b = document.querySelector('#inicio .acoes .btn, .hero .acoes .btn'); b.scrollIntoView({ block: 'center' }); b.click(); });
        await espera(400);
        confirmar(await page.evaluate(() => Boolean(document.getElementById('demo') && document.getElementById('demo').open)), 'o botão principal não abriu a demonstração');
        await page.click('#demo-ok');
        await espera(300);
        return;
      }
      confirmar(r.alvo, `o botão principal não leva a lugar nenhum (${r.href.slice(0, 40) || 'sem endereço'})`);
    }
    async function testeFiltro(page) {
      if (!(await tem(page, '.filtro-btn[data-cat]:not([data-cat="*"])'))) return 'não se aplica';
      const r = await page.evaluate(async () => {
        const b = document.querySelector('.filtro-btn[data-cat]:not([data-cat="*"])');
        b.scrollIntoView({ block: 'center' });
        b.click();
        await new Promise(res => setTimeout(res, 300));
        const sec = b.closest('section');
        const itens = [...sec.querySelectorAll('[data-cat]:not(.filtro-btn)')];
        const escondidos = itens.filter(i => i.classList.contains('escondido')).length;
        const certos = itens.filter(i => !i.classList.contains('escondido')).every(i => i.getAttribute('data-cat') === b.getAttribute('data-cat'));
        sec.querySelector('.filtro-btn[data-cat="*"]').click();
        await new Promise(res => setTimeout(res, 200));
        return { escondidos, certos, todos: itens.every(i => !i.classList.contains('escondido')) };
      });
      confirmar(r.escondidos > 0 && r.certos, 'o filtro não separou as categorias');
      confirmar(r.todos, 'o botão "Tudo" não mostrou tudo de novo');
    }
    async function testeFotos(page, o = {}) {
      if (!(await tem(page, '.foto'))) return 'não se aplica';
      await page.evaluate(() => { const f = document.querySelector('.foto'); f.scrollIntoView({ block: 'center' }); f.click(); });
      await page.waitForFunction(() => { const lb = document.getElementById('lightbox'); const im = document.getElementById('lb-img'); return lb.open && im.complete && im.naturalWidth > 0; }, { timeout: 8000 });
      await estado(page, o, 'estado-foto.jpg');
      const antes = await page.evaluate(() => document.getElementById('lb-img').getAttribute('src'));
      await page.keyboard.press('ArrowRight');
      await espera(200);
      confirmar(await page.evaluate((a) => document.getElementById('lb-img').getAttribute('src') !== a, antes), 'a seta não trocou a foto');
      await page.keyboard.press('Escape');
      await espera(200);
      confirmar(await page.evaluate(() => !document.getElementById('lightbox').open), 'a foto ampliada não fechou');
    }
    async function testeDemo(page, demo, o = {}) {
      if (!demo) return 'não se aplica';
      confirmar(await page.evaluate(() => !document.querySelector('a[href^="https://wa.me/"]:not(.gbl a), a[href^="tel:"]')), 'há link real de WhatsApp ou telefone da empresa na demonstração');
      const achou = await page.evaluate(() => {
        const visivel = (b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden';
        const todos = [...document.querySelectorAll('main [data-demo="whatsapp"]'), ...document.querySelectorAll('[data-demo="whatsapp"]')];
        const b = todos.find(visivel) || todos[0];
        if (!b) return false;
        b.scrollIntoView({ block: 'center' });
        b.click();
        return true;
      });
      if (!achou) return 'não se aplica';
      await espera(400);
      const r = await page.evaluate(() => ({ aberta: document.getElementById('demo').open, msg: document.getElementById('demo-msg').textContent.trim() }));
      confirmar(r.aberta && r.msg.length > 5, 'o botão do WhatsApp não abriu a demonstração');
      await estado(page, o, 'estado-demo.jpg');
      await page.click('#demo-ok');
      await espera(300);
      confirmar(await page.evaluate(() => !document.getElementById('demo').open), 'a demonstração não fechou');
    }
    async function testePerguntas(page, o = {}) {
      if (!(await tem(page, '.faq details:nth-of-type(2) summary'))) return 'não se aplica';
      await page.evaluate(() => { const s = document.querySelector('.faq details:nth-of-type(2) summary'); s.scrollIntoView({ block: 'center' }); s.click(); });
      await espera(250);
      confirmar(await page.evaluate(() => document.querySelector('.faq details:nth-of-type(2)').open), 'a pergunta não abriu');
      await estado(page, o, 'estado-pergunta.jpg');
    }
    // O formulário: vazio mostra os erros; preenchido, abre a demonstração com a mensagem (nada é enviado). Pizzaria: o pedido
    async function testeFormulario(page, demo, o = {}) {
      if (!(await tem(page, '#form-acao'))) return 'não se aplica';
      await page.evaluate(() => { const b = document.querySelector('#form-acao [type="submit"]'); b.scrollIntoView({ block: 'center' }); b.click(); });
      await espera(250);
      confirmar(await page.evaluate(() => document.querySelectorAll('#form-acao [aria-invalid="true"]').length > 0 && [...document.querySelectorAll('#form-acao .erro')].some(e => !e.hidden)), 'o formulário vazio não mostrou os erros');
      await estado(page, o, 'estado-form-erro.jpg');
      const nome = NOME_DO_TESTE;
      await page.evaluate((n) => {
        for (const c of document.querySelectorAll('#form-acao [data-obrigatorio]')) {
          if (c.closest('[hidden]')) continue;
          if (c.tagName === 'SELECT') c.value = c.options[c.options.length > 1 ? 1 : 0].value;
          else if (c.type === 'date') c.value = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
          else c.value = c.name === 'nome' ? n : 'Teste';
          c.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, nome);
      if (o.estados) { await espera(300); await salvar(page, 'estado-form-preenchido.jpg'); }
      await page.evaluate(() => document.querySelector('#form-acao [type="submit"]').click());
      await espera(400);
      if (demo) {
        const r = await page.evaluate(() => ({ aberta: document.getElementById('demo').open, msg: document.getElementById('demo-msg').textContent }));
        confirmar(r.aberta && r.msg.includes(nome), 'o formulário preenchido não mostrou a mensagem na demonstração');
        await estado(page, o, 'estado-form-demo.jpg');
        await page.click('#demo-ok');
      }
    }
    async function testeMapa(page) {
      if (!(await tem(page, '#mapa-carregar'))) return 'não se aplica';
      await page.evaluate(() => { const b = document.getElementById('mapa-carregar'); b.scrollIntoView({ block: 'center' }); b.click(); });
      await espera(250);
      confirmar(await page.evaluate(() => Boolean(document.querySelector('#mapa iframe'))), 'o botão não carregou o mapa');
    }
    // Carrossel das fotos (sites de antes do motor novo), no computador
    async function testeCarrossel(page) {
      if (!(await page.$('#carrossel'))) return 'não se aplica';
      const r = await page.evaluate(async () => {
        const c = document.getElementById('carrossel');
        c.scrollIntoView({ block: 'center' });
        const antes = c.scrollLeft;
        document.querySelector('[data-carrossel="1"]').click();
        await new Promise(res => setTimeout(res, 900));
        return c.scrollWidth > c.clientWidth + 4 ? c.scrollLeft > antes : true;
      });
      confirmar(r, 'a seta do carrossel não passou as fotos');
    }
    // Motor novo: a seta do carrossel passa os itens; sem as setas à vista (no celular), a lista desliza para o lado
    // como no dedo. Com poucos itens (nada para passar): não se aplica
    async function testeCarrosselNovo(page, o = {}) {
      if (!(await tem(page, '[data-car]'))) return 'não se aplica';
      const r = await page.evaluate(async () => {
        for (const car of document.querySelectorAll('[data-car]')) {
          const sec = car.closest('section');
          const nav = sec && sec.querySelector('[data-car-nav]');
          const lista = car.querySelector('ul, ol');
          if (!lista || !lista.getClientRects().length || lista.scrollWidth <= lista.clientWidth + 4) continue;
          const prox = nav && !nav.hidden ? nav.querySelector('[data-car-ir="1"]') : null;
          car.scrollIntoView({ block: 'center', behavior: 'instant' });
          await new Promise(res => setTimeout(res, 300));
          const antes = lista.scrollLeft;
          const seta = Boolean(prox && prox.getClientRects().length);
          if (seta) prox.click();
          else lista.scrollBy({ left: Math.round(lista.clientWidth * 0.8), behavior: 'smooth' });
          await new Promise(res => setTimeout(res, 900));
          return { testado: true, seta, passou: lista.scrollLeft > antes };
        }
        return { testado: false };
      });
      if (!r.testado) return 'não se aplica';
      confirmar(r.passou, r.seta ? 'a seta do carrossel não passou os itens' : 'a lista do carrossel não desliza para o lado');
      await estado(page, o, 'estado-carrossel.jpg');
    }
    // Motor novo: a outra aba mostra o painel dela (e esconde o da primeira)
    async function testeAbas(page, o = {}) {
      if (!(await tem(page, '[data-abas] [data-aba]'))) return 'não se aplica';
      const r = await page.evaluate(async () => {
        const raiz = document.querySelector('[data-abas]');
        const botoes = [...raiz.querySelectorAll('[data-aba]')];
        if (botoes.length < 2) return { testado: false };
        // A faixa das abas logo abaixo do cabeçalho fixo, como quem toca nela (o bloco inteiro centralizado deixava o
        // título da aba embaixo do cabeçalho na captura: a avaliação de verdade), e a captura depois da troca
        const lista = raiz.querySelector('[data-abas-lista]') || botoes[0];
        const fixos = [...document.querySelectorAll('body *')].filter(e => { const p = getComputedStyle(e).position; if (p !== 'fixed' && p !== 'sticky') return false; const r = e.getBoundingClientRect(); return r.top <= 2 && r.height > 0 && r.height < innerHeight / 2 && r.width > innerWidth / 2; });
        const topo = Math.max(0, ...fixos.map(e => e.getBoundingClientRect().bottom));
        window.scrollTo(0, Math.max(0, window.scrollY + lista.getBoundingClientRect().top - topo - 16));
        await new Promise(res => setTimeout(res, 300));
        botoes[1].click();
        await new Promise(res => setTimeout(res, 500));
        const p1 = document.getElementById(botoes[0].getAttribute('data-aba'));
        const p2 = document.getElementById(botoes[1].getAttribute('data-aba'));
        return { testado: true, mostrou: Boolean(p2 && !p2.hidden && p2.getClientRects().length), escondeu: Boolean(p1 && p1.hidden), marcada: botoes[1].getAttribute('aria-selected') === 'true' };
      });
      if (!r.testado) return 'não se aplica';
      confirmar(r.mostrou && r.escondeu, 'a aba clicada não mostrou o conteúdo dela');
      await estado(page, o, 'estado-abas.jpg');
      await page.evaluate(() => { const b = document.querySelector('[data-abas] [data-aba]'); if (b) b.click(); });
    }
    // Agendamento online até a confirmação (dados de demonstração: nada é enviado). capturas: { servico, horario, confirmado }
    async function testeAgendamento(tela, { captura = '', capturas = null, medir = true } = {}) {
      const { page: pg, log: lg } = await abrir(tela, { caminho: '/agendar' });
      try {
        demonstracao.agendamento.push(await pg.evaluate(() => { const a = document.querySelector('.ag-aviso'); return Boolean(a && a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden'); }));
        // A escolha do horário: a captura espera a barra de baixo terminar de entrar (no meio da animação ela fica meio
        // transparente, por cima do calendário) e mostra os horários do dia, como a pessoa vê ao escolher
        const naEtapa = capturas ? async (et) => {
          if (!capturas[et]) return;
          if (et === 'horario') {
            await espera(450);
            await pg.evaluate(() => { const h = document.querySelector('#ag-horas') || document.querySelector('.ag-horas'); if (h) h.scrollIntoView({ block: 'center' }); });
            await espera(250);
          }
          await salvar(pg, capturas[et]);
        } : null;
        await percorrerAgendamento(pg, { naPrimeiraTela: captura ? () => salvar(pg, captura) : null, naEtapa });
        await rolarAteOFim(pg);
        if (medir) await medirExtra(pg, lg, `no agendamento (${nomeDaTela(tela.largura)})`, { criterio: tela.largura < 700 ? 'mobile' : 'fluidez', pequenos: tela.largura === 360 });
        else for (const e of lg) limitar('funcionalidades', 4, `${e} (no agendamento, ${nomeDaTela(tela.largura)})`, erros);
      } finally { await pg.close(); }
    }
    // Painel do dono: o início com os números, a agenda do dia e as outras abas (cada uma com o conteúdo dela)
    async function testePainel(tela, { captura = '', capturas = null, medir = true, abas = false } = {}) {
      // (o painel numa janela limpa: os agendamentos dos testes apareciam na agenda das capturas, a avaliação de verdade)
      const { page: pg, log: lg } = await abrir(tela, { caminho: '/painel', limpo: true });
      try {
        demonstracao.painel.push(await pg.evaluate(() => [...document.querySelectorAll('.pn-aviso, .pn-selo')].some(a => a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden')));
        await pg.waitForFunction(() => document.body.getAttribute('data-aba') === 'inicio' && document.querySelectorAll('.pn-kpi').length > 0, { timeout: 8000 }).catch(() => { throw new Error('o início do painel não mostrou os números'); });
        if (captura) await salvar(pg, captura);
        if (capturas && capturas.inicio) await salvar(pg, capturas.inicio);
        await rolarAteOFim(pg);
        const como = { criterio: tela.largura < 700 ? 'mobile' : 'fluidez', pequenos: tela.largura === 360 };
        if (medir) await medirExtra(pg, lg, `no painel (${nomeDaTela(tela.largura)})`, como);
        else for (const e of lg) limitar('funcionalidades', 4, `${e} (no painel, ${nomeDaTela(tela.largura)})`, erros);
        await pg.evaluate(() => { window.scrollTo(0, 0); location.hash = 'agenda'; });
        // visão do dia: uma coluna por profissional (mesmo com a casa fechada hoje)
        await pg.waitForFunction(() => document.body.getAttribute('data-aba') === 'agenda' && document.querySelectorAll('.pn-dia .pn-prof-col').length > 0, { timeout: 8000 }).catch(() => { throw new Error('a agenda do painel não abriu'); });
        await espera(300);
        if (capturas && capturas.agenda) await salvar(pg, capturas.agenda);
        if (medir) await medirExtra(pg, [], `na agenda do painel (${nomeDaTela(tela.largura)})`, como);
        if (abas) {
          const ids = await pg.evaluate(() => [...document.querySelectorAll('.pn-aba[data-aba]')].map(a => a.getAttribute('data-aba')).filter(a => a !== 'inicio' && a !== 'agenda'));
          for (const id of ids) {
            await pg.evaluate((x) => { window.scrollTo(0, 0); location.hash = x; }, id);
            await pg.waitForFunction((x) => document.body.getAttribute('data-aba') === x && (document.getElementById('pn-conteudo') || document.body).innerText.trim().length > 20, { timeout: 8000 }, id).catch(() => { throw new Error(`a aba "${id}" do painel não abriu`); });
          }
        }
      } finally { await pg.close(); }
    }
    // Pedido online da pizzaria até o acompanhamento (dados de demonstração: nada é enviado). capturas: { cardapio, item,
    // carrinho, revisao, confirmado }
    async function testePedido(tela, { captura = '', capturas = null, medir = true } = {}) {
      const { page: pg, log: lg } = await abrir(tela, { caminho: '/cardapio' });
      try {
        demonstracao.pedido.push(await pg.evaluate(() => { const a = document.querySelector('.ag-aviso'); return Boolean(a && a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden'); }));
        if (medir) await medirExtra(pg, lg, `no cardápio do pedido (${nomeDaTela(tela.largura)})`, { criterio: tela.largura < 700 ? 'mobile' : 'fluidez', pequenos: tela.largura === 360 });
        const naEtapa = async (et) => { if (et === 'cardapio' && captura) await salvar(pg, captura); if (capturas && capturas[et]) await salvar(pg, capturas[et]); };
        await percorrerPedido(pg, { naEtapa });
        if (medir) await medirExtra(pg, [], `no acompanhamento do pedido (${nomeDaTela(tela.largura)})`, { criterio: tela.largura < 700 ? 'mobile' : 'fluidez', pequenos: tela.largura === 360 });
        for (const e of lg) limitar('funcionalidades', 4, `${e} (no pedido online, ${nomeDaTela(tela.largura)})`, erros);
      } finally { await pg.close(); }
    }
    // Painel de pedidos: o início com os números, o pedido do teste (confirmar), o quadro dos pedidos e as outras abas
    async function testePainelPedidos(tela, { captura = '', capturas = null, medir = true, abas = false } = {}) {
      const { page: pg, log: lg } = await abrir(tela, { caminho: '/painel' });
      try {
        demonstracao.painel.push(await pg.evaluate(() => [...document.querySelectorAll('.pn-aviso, .pn-selo')].some(a => a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden')));
        await pg.waitForFunction(() => document.body.getAttribute('data-aba') === 'inicio' && document.querySelectorAll('.pn-kpi').length > 0, { timeout: 8000 }).catch(() => { throw new Error('o início do painel de pedidos não mostrou os números'); });
        // O pedido feito no teste do cardápio chega no painel: confirmar e iniciar o preparo
        const avancou = await pg.evaluate(async (nome) => {
          const pausa = (ms) => new Promise(r => setTimeout(r, ms));
          const achar = () => [...document.querySelectorAll('.pd-pedido')].find(li => li.textContent.includes(nome));
          const li = achar();
          if (!li) return 'sem pedido';
          const b = li.querySelector('[data-acao="avancar"]');
          if (!b) return 'sem botão';
          b.click();
          await pausa(350);
          const depois = achar();
          return depois && /Confirmado|Em preparação/.test(depois.textContent) ? 'ok' : 'não mudou';
        }, NOME_DO_TESTE);
        if (avancou === 'sem pedido') throw new Error('o pedido feito no cardápio não apareceu no painel');
        if (avancou !== 'ok') throw new Error('o botão do pedido no painel não avançou a etapa');
        // As capturas depois que o aviso da etapa sai da tela (ele cobria o primeiro pedido: a avaliação de verdade)
        await pg.waitForFunction(() => { const t = document.getElementById('pn-toast'); return !t || t.hidden; }, { timeout: 7000 }).catch(() => {});
        if (captura) await salvar(pg, captura);
        if (capturas && capturas.inicio) await salvar(pg, capturas.inicio);
        const como = { criterio: tela.largura < 700 ? 'mobile' : 'fluidez', pequenos: tela.largura === 360 };
        if (medir) await medirExtra(pg, lg, `no painel de pedidos (${nomeDaTela(tela.largura)})`, como);
        else for (const e of lg) limitar('funcionalidades', 4, `${e} (no painel de pedidos, ${nomeDaTela(tela.largura)})`, erros);
        await pg.evaluate(() => { window.scrollTo(0, 0); location.hash = 'pedidos'; });
        await pg.waitForFunction(() => document.body.getAttribute('data-aba') === 'pedidos' && document.querySelectorAll('.pd-pedido').length > 0, { timeout: 8000 }).catch(() => { throw new Error('a lista de pedidos do painel não abriu'); });
        await espera(300);
        if (capturas && capturas.pedidos) await salvar(pg, capturas.pedidos);
        if (medir) await medirExtra(pg, [], `nos pedidos do painel (${nomeDaTela(tela.largura)})`, como);
        if (abas) {
          const ids = await pg.evaluate(() => [...document.querySelectorAll('.pn-aba[data-aba]')].map(a => a.getAttribute('data-aba')).filter(a => a !== 'inicio' && a !== 'pedidos'));
          for (const id of ids) {
            await pg.evaluate((x) => { window.scrollTo(0, 0); location.hash = x; }, id);
            await pg.waitForFunction((x) => document.body.getAttribute('data-aba') === x && (document.getElementById('pn-conteudo') || document.body).innerText.trim().length > 20, { timeout: 8000 }, id).catch(() => { throw new Error(`a aba "${id}" do painel de pedidos não abriu`); });
            if (capturas && capturas[id]) { await espera(250); await salvar(pg, capturas[id]); }
          }
        }
      } finally { await pg.close(); }
    }
    // Cada seção da página, de cima para baixo (prefixo: secao-390 ou secao-1440), sem o que fica fixo na tela (o topo,
    // a barra de agendar), com o nome para a avaliação e o painel. Uma seção mais alta que 1,6 tela sai cortada.
    async function capturarSecoes(page, tela, prefixo) {
      if (!pasta) return;
      const lista = await page.evaluate(() => [...document.querySelectorAll('main section, body > section')]
        .filter(s => !s.parentElement.closest('section') && !s.closest('dialog') && s.getClientRects().length && s.getBoundingClientRect().height > 60)
        .map((s) => { const r = s.getBoundingClientRect(); return { id: s.id || '', c: s.getAttribute('data-c') || '', arte: s.getAttribute('data-arte') || '', titulo: String(((s.querySelector('h1, h2') || {}).innerText) || s.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 70), y: Math.round(r.top + window.scrollY), h: Math.round(r.height) }; }));
      const largura = await page.evaluate(() => document.documentElement.clientWidth);
      await page.evaluate(QU.fixosNaPagina, true);
      try {
        for (const [k, s] of lista.slice(0, MAX_SECOES).entries()) {
          const nome = `${prefixo}-${String(k + 1).padStart(2, '0')}.jpg`;
          await page.evaluate((y) => window.scrollTo({ top: Math.max(0, y - 80), left: 0, behavior: 'instant' }), s.y);
          await espera(120);
          const altura = Math.max(1, Math.min(s.h, Math.round(tela.altura * 1.6)));
          fs.writeFileSync(path.join(pasta, nome), Buffer.from(await page.screenshot({ type: 'jpeg', quality: 66, clip: { x: 0, y: s.y, width: largura, height: altura }, captureBeyondViewport: true })));
          capturas.push(nome);
          let item = secoes.find(x => (s.id ? x.id === s.id : x.c === s.c && x.titulo === s.titulo));
          if (!item) { item = { id: s.id, c: s.c, ...(s.arte ? { arte: s.arte } : {}), titulo: s.titulo }; secoes.push(item); }
          item[tela.largura < 700 ? 'celular' : 'computador'] = nome;
        }
      } finally {
        await page.evaluate(QU.fixosNaPagina, false).catch(() => {});
      }
    }

    // ── Celular (360 px): primeira dobra, cliques, rolagem e página inteira ──
    {
      const tela = TELA.c360;
      const { page, log } = await abrir(tela, { escala: 2 });
      telas.add(tela.largura);
      await salvar(page, 'celular-topo.jpg');
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const contraste = await contrasteDaAbertura(page);
      if (contraste !== null && contraste < 3) limitar('mobile', 6, `Título da abertura com pouco contraste sobre a foto no celular (${contraste.toFixed(1)}:1).`);
      // Motor de direção criativa (html.v3): as marcas que esta conferência e o script das páginas procuram. Sem elas, os
      // testes de clique abaixo passariam em silêncio ("não se aplica"); a página com alguma faltando é reprovada.
      await tentar('marcas do motor novo', async () => {
        const faltam = await page.evaluate(marcasQueFaltam);
        if (faltam === null) return 'não se aplica';
        confirmar(!faltam.length, `faltam as marcas ${faltam.slice(0, 4).join(', ')}`);
      });
      await tentar('menu', () => testeMenu(page));
      await rolarAteOFim(page);
      comAgenda = await page.evaluate(() => document.documentElement.classList.contains('com-agenda'));
      comPedidos = await page.evaluate(() => document.documentElement.classList.contains('com-pedidos'));
      await tentar('botão flutuante', () => testeFlutuante(page));
      await tentar(comAgenda ? 'barra de agendar' : comPedidos ? 'barra do pedido' : 'barra do celular', () => testeBarra(page, comAgenda));
      registrar(tela, await medirLayout(page), log);
      await medirOdonto(page, tela);
      await conferirEstilo(page, tela);
      await tentar('filtro do catálogo', () => testeFiltro(page));
      await tentar('fotos ampliadas', () => testeFotos(page));
      demo = await page.evaluate(() => document.body.getAttribute('data-modo') !== 'oficial');
      await tentar('janela de demonstração', () => testeDemo(page, demo));
      await tentar('perguntas', () => testePerguntas(page));
      await tentar('formulário', () => testeFormulario(page, demo));
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(600);
      await folha(page, 'celular-pagina.jpg', { escala: 1, coluna: 2000 });
      await capturasOdonto(page, paginaEmFolhas);
      // O mapa depois das capturas (como em 390 e 1440): a conferência não deixa o mapa do Google carregar (só o próprio
      // sistema), e o mapa aberto pelo teste aparecia em branco na página inteira que a avaliação da IA vê
      await tentar('mapa', () => testeMapa(page));
      await page.close();

      // ── Agendamento online (até a confirmação) e painel, no celular ──
      // Tudo fica no navegador da conferência (dados de demonstração): nada é enviado.
      if (comAgenda) {
        await tentar('agendamento online', () => testeAgendamento(tela, { captura: 'celular-agendar.jpg' }));
        await tentar('painel do dono', () => testePainel(tela, { captura: 'celular-painel.jpg' }));
      }
      if (comPedidos) {
        await tentar('pedido online', () => testePedido(tela, { captura: 'celular-pedido.jpg' }));
        await tentar('painel de pedidos', () => testePainelPedidos(tela, { captura: 'celular-painel.jpg' }));
      }
    }

    fimDaParte('360');
    // ── Celular de 390 px (o mais comum): primeira dobra, a página como o visitante lê (textos, o que aparece, a
    // demonstração), cada seção, a página inteira e os testes de uso com os estados capturados ──
    {
      const tela = TELA.c390;
      const o = { estados: true };
      const { page, log } = await abrir(tela, { escala: 2 });
      telas.add(tela.largura);
      await salvar(page, 'celular-390-topo.jpg');
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await tentar('menu', () => testeMenu(page, { estados: true, chegada: true }), { largura: 390 });
      await rolarAteOFim(page);
      registrar(tela, await medirLayout(page), log);
      await medirOdontoExtra(page, tela);
      await conferirEstilo(page, tela);
      await medirFotos(page, tela);
      textosBrutos = await page.evaluate(QU.textosNaPagina).catch(() => null);
      importantes.celular = await page.evaluate(QU.importantesNaPagina).catch(() => null);
      demonstracao.site.push(await page.evaluate(QU.demonstracaoNaPagina));
      await capturarSecoes(page, tela, 'secao-390');
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(600);
      await folha(page, 'celular-390-pagina.jpg', { escala: 1, coluna: 2000 });
      await tentar('botão principal', () => testeBotaoPrincipal(page, demo), { largura: 390 });
      await tentar(comAgenda ? 'barra de agendar' : comPedidos ? 'barra do pedido' : 'barra do celular', () => testeBarra(page, comAgenda), { largura: 390 });
      await tentar('filtro do catálogo', () => testeFiltro(page), { largura: 390 });
      await tentar('fotos ampliadas', () => testeFotos(page, o), { largura: 390 });
      await tentar('janela de demonstração', () => testeDemo(page, demo, o), { largura: 390 });
      await tentar('perguntas', () => testePerguntas(page, o), { largura: 390 });
      await tentar('carrossel', () => testeCarrosselNovo(page, o), { largura: 390 });
      await tentar('abas', () => testeAbas(page, o), { largura: 390 });
      await tentar('formulário', () => testeFormulario(page, demo, o), { largura: 390 });
      await tentar('mapa', () => testeMapa(page), { largura: 390 });
      await page.close();
      if (comAgenda) {
        await tentar('agendamento online', () => testeAgendamento(tela, { capturas: { servico: 'agendar-390-servico.jpg', horario: 'agendar-390-horario.jpg', confirmado: 'agendar-390-confirmado.jpg' } }), { largura: 390 });
        await tentar('painel do dono', () => testePainel(tela, { capturas: { inicio: 'painel-390-inicio.jpg', agenda: 'painel-390-agenda.jpg' }, abas: true }), { largura: 390 });
      }
      if (comPedidos) {
        await tentar('pedido online', () => testePedido(tela, { capturas: { cardapio: 'pedido-390-cardapio.jpg', item: 'pedido-390-item.jpg', carrinho: 'pedido-390-carrinho.jpg', revisao: 'pedido-390-revisao.jpg', confirmado: 'pedido-390-confirmado.jpg' } }), { largura: 390 });
        await tentar('painel de pedidos', () => testePainelPedidos(tela, { capturas: { inicio: 'painel-390-inicio.jpg', pedidos: 'painel-390-pedidos.jpg' }, abas: true }), { largura: 390 });
      }
    }

    fimDaParte('390');
    // ── Celular de 430 px: primeira dobra e as medições da página ──
    {
      const tela = TELA.c430;
      const { page, log } = await abrir(tela, { escala: 2 });
      telas.add(tela.largura);
      await salvar(page, 'celular-430-topo.jpg');
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await rolarAteOFim(page);
      registrar(tela, await medirLayout(page), log);
      await medirOdontoExtra(page, tela);
      await conferirEstilo(page, tela);
      await page.close();
    }

    fimDaParte('430');
    // ── Tablet ──
    {
      const tela = TELA.tablet;
      const { page, log } = await abrir(tela);
      telas.add(tela.largura);
      await salvar(page, 'tablet-topo.jpg');
      await rolarAteOFim(page);
      registrar(tela, await medirLayout(page), log);
      await conferirEstilo(page, tela);
      await page.close();
    }

    fimDaParte('768');
    // ── Computador ──
    {
      const tela = TELA.computador;
      const { page, log } = await abrir(tela);
      telas.add(tela.largura);
      await salvar(page, 'computador-topo.jpg');
      const contraste = await contrasteDaAbertura(page);
      if (contraste !== null && contraste < 3) limitar('fluidez', 6, `Título da abertura com pouco contraste sobre a foto no computador (${contraste.toFixed(1)}:1).`);
      // A resposta visual do botão principal ao passar o mouse
      try {
        const sel = '#inicio .acoes .btn';
        const antes = await page.evaluate(QU.estiloDoBotaoNaPagina, sel);
        if (antes !== null) {
          await page.hover(sel);
          await espera(450);
          const depois = await page.evaluate(QU.estiloDoBotaoNaPagina, sel);
          uso.botao = { testado: true, muda: antes !== depois };
          await page.mouse.move(2, 2);
        }
      } catch (e) { /* o botão não pôde receber o mouse: fica sem esta medida */ }
      await tentar('links do menu', () => testeLinksDoMenu(page), { largura: 1440 });
      await rolarAteOFim(page);
      const m = await medirLayout(page);
      registrar(tela, m, log);
      const inicial = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => r.startTime < 1500).concat(performance.getEntriesByType('navigation')).reduce((s, r) => s + (r.transferSize || 0), 0));
      m.pesoInicialKb = Math.round(inicial / 1024);
      if (m.pesoInicialKb > 2500) limitar('desempenho', 7, `Página pesada na abertura (${m.pesoInicialKb} KB).`);
      else if (m.pesoInicialKb > 1500) limitar('desempenho', 8, `Página um pouco pesada na abertura (${m.pesoInicialKb} KB).`);
      await medirOdonto(page, tela);
      await conferirEstilo(page, tela);
      await medirFotos(page, tela);
      importantes.computador = await page.evaluate(QU.importantesNaPagina).catch(() => null);
      demonstracao.site.push(await page.evaluate(QU.demonstracaoNaPagina));
      await capturarSecoes(page, tela, 'secao-1440');
      await page.evaluate(() => window.scrollTo(0, 0));
      await espera(600);
      await folha(page, 'computador-pagina.jpg', { escala: 0.5, coluna: 1900 });
      await capturasOdonto(page, paginaEmPartes);
      await tentar('carrossel', () => testeCarrossel(page));
      await tentar('botão principal', () => testeBotaoPrincipal(page, demo), { largura: 1440 });
      await tentar('fotos ampliadas', () => testeFotos(page), { largura: 1440 });
      await tentar('janela de demonstração', () => testeDemo(page, demo), { largura: 1440 });
      await tentar('perguntas', () => testePerguntas(page), { largura: 1440 });
      await tentar('carrossel', () => testeCarrosselNovo(page), { largura: 1440 });
      await tentar('abas', () => testeAbas(page), { largura: 1440 });
      await tentar('formulário', () => testeFormulario(page, demo), { largura: 1440 });
      await tentar('mapa', () => testeMapa(page), { largura: 1440 });
      await page.close();
      if (comAgenda) {
        await tentar('agendamento online', () => testeAgendamento(tela, { capturas: { servico: 'agendar-1440-servico.jpg', horario: 'agendar-1440-horario.jpg', confirmado: 'agendar-1440-confirmado.jpg' } }), { largura: 1440 });
        await tentar('painel do dono', () => testePainel(tela, { capturas: { inicio: 'painel-1440-inicio.jpg', agenda: 'painel-1440-agenda.jpg' }, abas: true }), { largura: 1440 });
      }
      if (comPedidos) {
        await tentar('pedido online', () => testePedido(tela, { capturas: { cardapio: 'pedido-1440-cardapio.jpg', item: 'pedido-1440-item.jpg', revisao: 'pedido-1440-revisao.jpg', confirmado: 'pedido-1440-confirmado.jpg' } }), { largura: 1440 });
        await tentar('painel de pedidos', () => testePainelPedidos(tela, { capturas: { inicio: 'painel-1440-inicio.jpg', pedidos: 'painel-1440-pedidos.jpg', cardapio: 'painel-1440-cardapio.jpg', vendas: 'painel-1440-vendas.jpg' }, abas: true }), { largura: 1440 });
      }
    }

    fimDaParte('1440');
    // ── Fotos reais: a página sem as fotos do Google (o Google fora do ar ou o limite do dia), no celular e no
    // computador. O layout precisa se sustentar sem elas: sem rolagem lateral, nada saindo da tela ou sobreposto na
    // abertura e nenhuma imagem quebrada ──
    if (comGoogle) {
      for (const tela of [TELA.c390, TELA.computador]) {
        try {
          const { page, log } = await abrir(tela, { caminho: '?semGoogle=1' });
          await rolarAteOFim(page);
          const m = await medirLayout(page);
          const onde = `${ondeDe(tela.largura)} sem as fotos do Google`;
          const criterio = tela.largura < 700 ? 'mobile' : 'fluidez';
          for (const e of log) limitar('funcionalidades', 4, `${e} (${onde})`, erros);
          if (m.quebradas.length) limitar('desempenho', 6, `Imagem quebrada ${onde}: ${m.quebradas[0]}`, erros);
          if (m.rolagemLateral) limitar(criterio, 6, `Rolagem lateral ${onde}.`);
          if (m.fora.length) limitar(criterio, 7, `Elementos saindo da tela ${onde}: ${m.fora.slice(0, 3).join(', ')}.`);
          if (m.sobrepostos.length) limitar(criterio, 7, `Elementos sobrepostos na abertura ${onde}: ${m.sobrepostos.slice(0, 2).join('; ')}.`);
          fotosReais[`${tela.largura}-sem-google-layout`] = { rolagemLateral: m.rolagemLateral, fora: m.fora, sobrepostos: m.sobrepostos, quebradas: m.quebradas, altura: m.altura };
          await medirFotos(page, tela, { semGoogle: true });
          await page.close();
        } catch (e) {
          limitar('funcionalidades', 5, `A página sem as fotos do Google ${ondeDe(tela.largura)} não abriu: ${String(e && e.message || e).slice(0, 100)}`, erros);
        }
      }
      fimDaParte('sem-google');
    }
    // ── Uso real no celular lento (390 px, tela 2x, processador 4x mais lento e rede 4G): desempenho e fluidez ──
    try {
      const { page } = await abrir(TELA.c390, { escala: 2, lento: true });
      await espera(1500);
      uso.carregamento = await page.evaluate(QU.carregamentoNaPagina);
      const animacoes = await page.evaluate(QU.animacoesNaPagina);
      uso.rolagem = await page.evaluate(QU.rolarMedindoNaPagina, 32, QU.ROLAGEM_MAX_MS);
      await espera(1500);
      uso.carregamento.grandes = await page.evaluate(QU.imagensGrandesNaPagina);
      const depois = await page.evaluate(QU.animacoesNaPagina);
      const nomes = new Set();
      uso.animacoes = [...animacoes, ...depois].filter(a => (nomes.has(a.nome) ? false : nomes.add(a.nome)));
      await page.close();
    } catch (e) {
      avisos.add(`O uso no celular lento não foi medido: ${String(e && e.message || e).slice(0, 100)}`);
    }

    fimDaParte('uso');
    // ── Movimento reduzido: tudo aparece sem rolar e sem animação ──
    await tentar('movimento reduzido', async () => {
      const { page, log } = await abrir(TELAS[0], { reduzido: true });
      const r = await page.evaluate(() => [...document.querySelectorAll('.rv')].filter(el => getComputedStyle(el).opacity !== '1').length);
      uso.reduzido = { animacoes: (await page.evaluate(QU.animacoesNaPagina)).filter(a => a.duracaoMs > 50) };
      for (const e of log) erros.add(e);
      await page.close();
      if (r) {
        limitar('animacoes', 6, `${r} bloco(s) ficaram escondidos com o movimento reduzido ligado.`, erros);
        throw new Error(`${r} bloco(s) escondidos com movimento reduzido`);
      }
    });
    fimDaParte('reduzido');
  } catch (e) {
    erros.add(`A conferência não terminou: ${String(e && e.message || e).slice(0, 160)}`);
  } finally {
    clearTimeout(tempo);
    await browser.close().catch(() => {});
  }
  // O uso no celular lento: a nota medida de desempenho (o teto) e os tetos de fluidez e animações
  if (uso.carregamento) {
    uso.desempenho = QU.notaDesempenho(uso.carregamento);
    for (const mo of uso.desempenho.motivos) limitar('desempenho', uso.desempenho.nota, mo);
  }
  const usoAv = QU.avaliarUso({ rolagem: uso.rolagem, animacoes: uso.animacoes || [], reduzido: uso.reduzido || null, menu: uso.menu || null, botao: uso.botao || null });
  for (const t of usoAv.tetos) limitar(t.criterio, t.nota, t.motivo);
  for (const a of usoAv.avisos) avisos.add(a);
  // Dois ou mais testes secundários falhando: funcionalidades no máximo 8
  const secundarios = [...new Set(testes.filter(t => !t.ok && !t.essencial).map(t => t.nome))];
  if (secundarios.length >= 2) limitar('funcionalidades', 8, `${secundarios.length} testes secundários falharam: ${secundarios.slice(0, 3).join(', ')}.`);
  // O que aparece no computador e some no celular (títulos, botões, horários e formulários)
  const escondidos = importantes.celular && importantes.computador ? QU.escondidosNoCelular(importantes.computador, importantes.celular) : [];
  if (escondidos.length) limitar('mobile', 8, `Aparece no computador e some no celular: ${escondidos.slice(0, 3).join('; ')}${escondidos.length > 3 ? ` e mais ${escondidos.length - 3}` : ''}.`);
  // Os textos da página montada (390 px) com a ficha: o texto de cada seção fica num arquivo (para a avaliação)
  const textos = textosBrutos ? QU.analisarTextos(textosBrutos, lead) : null;
  if (textos) {
    for (const x of textos.suspeitos.slice(0, 3)) avisos.add(`Possível informação inventada: ${x}`);
    if (textos.longos.length) avisos.add(`Títulos com mais de 4 linhas no celular: ${textos.longos.slice(0, 2).map(t => `"${t.texto}" (${t.linhas} linhas)`).join('; ')}.`);
    if (textos.repetidas.length) avisos.add(`Frases repetidas na página: ${textos.repetidas.slice(0, 2).join('; ')}.`);
    if (textos.genericas.length >= 2) avisos.add(`Expressões genéricas: ${textos.genericas.slice(0, 4).join(', ')}.`);
    if (pasta) { try { fs.writeFileSync(path.join(pasta, 'textos.json'), JSON.stringify(textos.secoes)); } catch (e) { /* fica sem o arquivo */ } }
  }
  // A demonstração identificada: no site (celular e computador), no agendamento e no painel
  const todos = (l) => (l.length ? l.every(Boolean) : false);
  const demoId = !demo ? { ok: true, falta: [], naoSeAplica: true }
    : !demonstracao.site.length ? { ok: false, falta: ['a conferência da demonstração (não rodou)'] }
      : QU.avaliarDemonstracao({ site: demonstracao.site, agendamento: comAgenda ? todos(demonstracao.agendamento) : null, painel: comAgenda || comPedidos ? todos(demonstracao.painel) : null, pedido: comPedidos ? todos(demonstracao.pedido) : null });
  if (!demoId.ok) avisos.add(`Demonstração sem identificação completa: falta ${demoId.falta.join('; ')}.`);
  // Odontologia: os problemas medidos viram tetos de nota e avisos (com a seção onde acontecem)
  let od = null;
  if (QO) {
    const a = QO.avaliar(medOd, limitesOdonto || QO.LIMITES);
    // Celulares de 390 e 430 px: só os tipos de problema que o de 360 px não teve (com a largura no motivo)
    if (Object.keys(medOdExtra).length) {
      const ja = new Set(a.problemas.filter(x => x.largura < 700).map(x => x.tipo));
      const ex = QO.avaliar(medOdExtra, limitesOdonto || QO.LIMITES);
      const comLargura = (txt, w) => String(txt).replace('no celular', `no celular de ${w} px`);
      for (const pr of ex.problemas) {
        if (ja.has(pr.tipo)) continue;
        ja.add(pr.tipo);
        const t = ex.tetos.filter(x => x.tipo === pr.tipo && x.motivo === pr.texto);
        a.problemas.push({ ...pr, texto: comLargura(pr.texto, pr.largura) });
        for (const x of t) a.tetos.push({ ...x, motivo: comLargura(x.motivo, pr.largura) });
      }
    }
    // Os tetos de antes destas medições: sem eles, QO.semTetos não refaz os tetos sem os problemas sem correção possível
    const gerais = { tetos: { ...tetos }, motivosTeto: JSON.parse(JSON.stringify(motivosTeto)) };
    for (const t of a.tetos) limitar(t.criterio, t.nota, t.motivo);
    for (const x of a.avisos) avisos.add(x);
    od = { medidas: medOd, problemas: a.problemas, avisos: a.avisos, tetos: a.tetos, gerais, erro: errosOd.join(' | '), ...(typeof odonto === 'string' ? { nicho: odonto } : {}) };
  }
  const ass = QA_A ? (Object.keys(medA).length ? QA_A.juntar(medA) : null) : undefined;
  return {
    disponivel: true, ok: erros.size === 0, erros: [...erros], avisos: [...avisos], tetos, motivosTeto, medidas, interacoes, capturas,
    telas: LARGURAS.filter(w => telas.has(w)), testes, secoes, demonstracao: demoId, textos, uso, escondidos, tempos,
    ...(od ? { odonto: od } : {}), ...(ass !== undefined ? { assinatura: ass } : {}), ...(estiloIA.medido.length ? { estiloIA } : {}),
    ...(QF ? { fotosReais } : {}), duracaoMs: Date.now() - inicio
  };
}

/**
 * As assinaturas de sites já prontos (src/site/qa-assinatura.js: os sites anteriores ainda sem assinatura), na mesma
 * fila da conferência (um navegador por vez). lista: [{ url, nome }]. Devolve [{ url, assinatura | erro }].
 */
function assinaturas(lista, opts = {}) {
  const falsa = process.env.NODE_ENV === 'test' && process.env.QA_FALSO === '1';
  const r = fila.then(() => (falsa || !caminhoChromium() ? lista.map(x => ({ url: x.url, erro: 'sem navegador' })) : require('./qa-assinatura').assinaturas(lista, opts)));
  fila = r.catch(() => {});
  return r;
}

module.exports = { conferir, assinaturas, disponivel, ehConferencia, cabecalhos, caminhoChromium, percorrerAgendamento, percorrerPedido, marcasQueFaltam, CABECALHO, AMBIENTE_PT, NOME_DO_TESTE };
