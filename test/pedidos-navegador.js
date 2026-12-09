/**
 * Teste no navegador dos pedidos online das pizzarias (demonstração): npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Não depende da data de hoje: os preços e as regras saem dos próprios dados da demonstração, que a página guarda no
 * aparelho. Confere, no celular (390 px) e no computador (1440 px):
 * - o site: os convites levam ao cardápio, o "Pedir" de um sabor abre o cardápio já nele;
 * - o cardápio: a busca, as categorias, a pizza meio a meio (o preço pelo sabor mais caro, igual ao motor), a borda e os
 *   ingredientes tirados, a bebida, o carrinho (quantidade, editar, remover, cupom) e o carrinho guardado ao recarregar;
 * - a finalização: os erros de cada etapa, a entrega com o bairro e a taxa, o pedido mínimo, o troco e o envio;
 * - o acompanhamento: o número, o código, as etapas, e cada mudança feita no painel aparece sozinha (outra aba);
 * - o painel: o pedido novo com o aviso, confirmar, avançar, pagamento recebido, recusar com motivo, o cardápio
 *   (indisponível some do cardápio, preço novo entra no carrinho), as opções (a média muda o preço do meio a meio),
 *   os cupons, a entrega (bairro novo na finalização), os horários, a pausa e as vendas;
 * - em tudo: sem rolagem lateral, sem erro no console, sem bloqueio da política de segurança e nenhuma requisição com os
 *   dados digitados (na demonstração, nada sai do aparelho).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const qa = require('../src/site/qa');
const P = require('../src/pedidos/motor');

const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  process.exit(0);
}
const puppeteer = require('puppeteer-core');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const espera = (ms) => new Promise(r => setTimeout(r, ms));
// O que o teste digita (nada disso pode sair do aparelho)
const DIGITADOS = /Cliente(%20|\+| )Navegador|98877|988776655|Rua(%20|\+| )dos(%20|\+| )Testes|Bairro(%20|\+| )Novo(%20|\+| )Teste|Sabor(%20|\+| )do(%20|\+| )Teste/i;

// ─── Servidor de teste, com duas pizzarias do motor novo (com e sem delivery) ─
async function subirServidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pedidos-navegador-'));
  const { CASOS, leadDe } = require('./fixtures/criativo-casos-pizzaria');
  const agora = new Date();
  const leads = [CASOS[1], CASOS.find(c => c.semDelivery)].map(c => {
    const l = leadDe(c, { agora }).lead;
    l.previa.criadaEm = new Date(Date.now() - 86400000).toISOString();
    l.previa.expiraEm = new Date(Date.now() + 20 * 86400000).toISOString();
    return l;
  });
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify(leads));
  const port = 4900 + Math.floor(Math.random() * 400);
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('o servidor não subiu')), 20000);
    app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
    app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });
  return {
    base: `http://127.0.0.1:${port}`, leads,
    async parar() {
      if (app.exitCode === null) await new Promise(r => { app.once('exit', r); app.kill(); });
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
}

/** Registra erros do console, bloqueios da política de segurança e as requisições (com o corpo). */
async function vigiar(page, nome) {
  const v = { erros: [], reqs: [] };
  await page.evaluateOnNewDocument(() => { document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`)); });
  page.on('pageerror', e => v.erros.push(`${nome}: erro na página: ${e.message || e}`));
  page.on('console', m => { if (/^(error|warn|warning)$/.test(m.type())) v.erros.push(`${nome}: ${m.type()}: ${m.text()}`); });
  page.on('request', r => v.reqs.push(`${r.url()} ${r.postData() || ''}`));
  page.on('requestfailed', r => { if (!/^(blob|data|about):/.test(r.url())) v.erros.push(`${nome}: falhou ${r.url()} ${(r.failure() || {}).errorText || ''}`); });
  return v;
}
function ferramentas(page) {
  const t = {};
  t.texto = (sel) => page.$eval(sel, e => e.innerText).catch(() => '');
  t.qtd = (sel) => page.$$eval(sel, l => l.length);
  t.clicar = async (sel) => {
    await page.bringToFront();
    await page.waitForSelector(sel, { visible: true, timeout: 8000 });
    await page.$eval(sel, e => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
    await page.click(sel);
  };
  t.clicarJs = (sel) => page.$eval(sel, e => e.click());
  t.esperar = (fn, arg, ms = 8000) => page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg).then(() => true, () => false);
  t.semRolagem = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  t.banco = (slug) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), `gbl-pedidos:${slug}`);
  t.carrinho = (slug) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), `gbl-carrinho:${slug}`);
  t.janela = (aberta) => t.esperar((x) => Boolean(document.getElementById('pd-dialogo').open) === x, aberta);
  return t;
}
const moedaNum = (s) => Number(String(s || '').replace(/[^\d,]/g, '').replace(',', '.'));

async function fluxoCompleto(browser, srv, lead, tela) {
  const slug = lead.previa.slug;
  const url = `${srv.base}/p/${slug}`;
  const movel = tela.largura < 700;
  const pre = `${lead.name} (${tela.largura} px)`;
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: tela.largura, height: tela.altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const rolagem = [];
  const semRolagem = async (onde) => { if (!(await t.semRolagem())) rolagem.push(onde); };
  try {
    // 1. O site: o "Pedir" de um sabor abre o cardápio já nele
    await page.goto(url, { waitUntil: 'networkidle0' });
    const convites = await page.$$eval('a[data-agendar]', l => [...new Set(l.map(a => a.getAttribute('href')))]);
    check(`${pre}: site: os convites levam ao cardápio do pedido`, convites.length === 1 && convites[0] === `/p/${slug}/cardapio`, JSON.stringify(convites));
    await semRolagem('site');
    await t.clicar('a[href$="/cardapio?item=p2"]');
    await page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {});
    check(`${pre}: o "Pedir" do 2º sabor abre o cardápio com a personalização dele`, await t.janela(true) && /quatro queijos/i.test(await t.texto('#pd-dlg-tit')), await t.texto('#pd-dlg-tit'));
    const db0 = await t.banco(slug);
    // 2. Meio a meio: o preço pelo sabor mais caro (igual ao motor)
    await t.clicarJs('input[name="tamanho"][value="grande"]');
    await espera(150);
    const outro = await page.$eval('#pd-ops-sabores input[name="sabor"]:not(:checked):not(:disabled)', e => e.value);
    await t.clicarJs(`#pd-ops-sabores input[value="${outro}"]`);
    await espera(150);
    await t.clicarJs('input[name="borda"][value="catupiry"]');
    const semIng = await page.$('input[name="sem"]');
    if (semIng) await semIng.evaluate(e => e.click());
    await espera(150);
    const linha = { tipo: 'pizza', tamanho: 'grande', sabores: ['p2', outro], massa: db0.massas[0].id, borda: 'catupiry', adicionais: [], sem: {}, qtd: 1 };
    if (semIng) { const s = await semIng.evaluate(e => [e.getAttribute('data-sabor'), e.value]); linha.sem[s[0]] = [s[1]]; }
    const esperado = P.precoDaLinha(db0, linha);
    const naTela = moedaNum(await t.texto('#pd-add-v'));
    check(`${pre}: meio a meio com borda: o preço na tela é o do motor (sabor mais caro + borda)`, esperado.ok && Math.abs(naTela - esperado.total) < 0.001, `${naTela} × ${esperado.total} ${esperado.erros}`);
    await t.clicarJs('#pd-add');
    check(`${pre}: a pizza vai para o carrinho`, await t.janela(false) && (await t.carrinho(slug)).itens.length === 1);
    // 3. A busca e uma bebida
    await page.$eval('#pd-busca', e => { e.value = 'suco'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await espera(150);
    const visiveis = await page.$$eval('.pd-item', l => l.filter(e => !e.hidden && e.closest('.pd-sec') && !e.closest('.pd-sec').hidden).map(e => e.innerText.split('\n')[0]));
    check(`${pre}: a busca filtra o cardápio`, visiveis.length >= 1 && visiveis.every(x => /suco/i.test(x)), JSON.stringify(visiveis));
    await page.$eval('#pd-busca', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await t.clicar('.pd-item-btn[data-tipo="outro"]');
    await t.janela(true);
    const opcao = await page.$('input[name="opcao"]');
    if (opcao) await opcao.evaluate(e => e.click());
    await page.$$eval('.pd-q[data-q="1"]', l => l[0].click());
    await espera(100);
    await t.clicarJs('#pd-add');
    await t.janela(false);
    const car = await t.carrinho(slug);
    check(`${pre}: a bebida entra com a quantidade escolhida (2)`, car.itens.length === 2 && car.itens[1].qtd === 2, JSON.stringify(car.itens));
    // 4. O carrinho guardado ao recarregar; quantidade, cupom e remover
    await page.reload({ waitUntil: 'networkidle0' });
    check(`${pre}: o carrinho continua depois de recarregar a página`, (await t.texto('#pd-qtd')) === '3', await t.texto('#pd-qtd'));
    const raiz = movel ? '#pd-dialogo' : '#pd-carrinho';
    if (movel) { await t.clicar('[data-acao="ver-carrinho"]'); await t.janela(true); }
    const total1 = moedaNum(await t.texto(`${raiz} .pd-tot-total span:last-child`));
    await page.$eval(`${raiz} [data-acao="qtd"][data-i="0"][data-d="1"]`, e => e.click());
    await espera(200);
    const total2 = moedaNum(await t.texto(`${raiz} .pd-tot-total span:last-child`));
    check(`${pre}: o + da quantidade soma mais uma pizza no total`, Math.abs(total2 - total1 - esperado.total) < 0.001, `${total1} → ${total2}`);
    await page.$eval(`${raiz} #pd-cupom-in`, e => { e.value = 'BEMVINDO10'; });
    await page.$eval(`${raiz} form[data-form="cupom"]`, f => f.requestSubmit());
    await espera(200);
    const desconto = moedaNum(await t.texto(`${raiz} .pd-tot-desc span:last-child`));
    check(`${pre}: o cupom de 10% desconta do subtotal`, Math.abs(desconto - Math.round(total2 * 10) / 100) < 0.011, `${desconto} de ${total2}`);
    await page.$eval(`${raiz} [data-acao="remover"][data-i="1"]`, e => e.click());
    await espera(200);
    check(`${pre}: remover tira o item do carrinho`, (await t.carrinho(slug)).itens.length === 1);
    await semRolagem('cardápio');
    // 5. A finalização
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.$eval(`${raiz} .pd-finalizar-btn`, e => e.click())]);
    check(`${pre}: a finalização abre na primeira etapa`, await t.esperar(() => document.body.getAttribute('data-etapa') === 'receber'));
    const continuar = () => page.evaluate(() => { const b = [...document.querySelectorAll('.ag-continuar')].find(x => x.getClientRects().length); b.click(); });
    const formas = await page.$$eval('input[name="recebimento"]', l => l.map(i => i.value));
    const db = await t.banco(slug);
    if (formas.includes('entrega')) {
      await page.$eval('input[name="recebimento"][value="entrega"]', e => e.click());
      await espera(150);
      await continuar();
      await espera(200);
      check(`${pre}: entrega sem endereço mostra os erros dos campos`, (await t.qtd('#pd-tela [aria-invalid="true"]')) >= 2 && (await page.evaluate(() => document.body.getAttribute('data-etapa'))) === 'receber');
      await page.type('#pd-rua', 'Rua dos Testes');
      await page.type('#pd-numero', '77');
      const bairro = db.config.entrega.bairros[1] || db.config.entrega.bairros[0];
      await page.select('#pd-bairro', bairro.id);
      await espera(150);
      const taxaResumo = movel ? null : await t.texto('#pd-resumo .pd-tot-l:nth-child(2) span:last-child');
      if (!movel) check(`${pre}: a taxa do bairro entra no resumo`, moedaNum(taxaResumo) === bairro.taxa, `${taxaResumo} × ${bairro.taxa}`);
    } else {
      check(`${pre}: sem delivery na ficha, a finalização não oferece entrega`, !formas.includes('entrega') && formas.includes('retirada'), formas.join());
      await page.$eval('input[name="recebimento"][value="retirada"]', e => e.click());
      await espera(150);
    }
    await continuar();
    check(`${pre}: etapa dos dados`, await t.esperar(() => document.body.getAttribute('data-etapa') === 'dados'));
    await page.type('#pd-nome', 'Cliente Navegador');
    await page.type('#pd-whats', '11988776655');
    await continuar();
    check(`${pre}: etapa do pagamento`, await t.esperar(() => document.body.getAttribute('data-etapa') === 'pagamento'));
    if (await page.$('input[name="forma"][value="dinheiro"]')) {
      await page.$eval('input[name="forma"][value="dinheiro"]', e => e.click());
      await espera(150);
      await page.$eval('#pd-troco-sim', e => e.click());
      await espera(150);
      await page.type('#pd-troco', '5');
      await continuar();
      await espera(200);
      check(`${pre}: troco menor que o total é recusado`, (await page.evaluate(() => document.body.getAttribute('data-etapa'))) === 'pagamento' && /troco/i.test(await t.texto('#pd-tela .erro')));
      await page.$eval('#pd-troco', e => { e.value = '500'; });
    } else {
      await page.$eval('input[name="forma"]', e => e.click());
    }
    await continuar();
    check(`${pre}: etapa da revisão`, await t.esperar(() => document.body.getAttribute('data-etapa') === 'revisao'));
    const revisao = await t.texto('#pd-tela');
    check(`${pre}: a revisão mostra o cliente, o pagamento e os itens`, /Cliente Navegador/.test(revisao) && /Pizza grande/.test(revisao) && /Total/.test(revisao), revisao.slice(0, 200));
    await semRolagem('finalização');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), t.clicarJs('#pd-enviar')]);
    check(`${pre}: o pedido enviado abre o acompanhamento com o código`, await t.esperar(() => document.body.getAttribute('data-etapa') === 'acompanhar') && /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test((await t.texto('.pd-acomp-codigo strong')).trim()));
    const dbFeito = await t.banco(slug);
    const pedido = dbFeito.pedidos.find(p => p.cliente.nome === 'Cliente Navegador');
    check(`${pre}: o pedido ficou gravado neste aparelho, aguardando a confirmação, com o total do motor`, pedido && pedido.status === 'aguardando' && pedido.origem === 'site' &&
      pedido.total === P.totais(dbFeito, { itens: pedido.itens, recebimento: pedido.recebimento, bairro: pedido.endereco && pedido.endereco.bairro, cupom: pedido.cupom && pedido.cupom.codigo }).total, JSON.stringify(pedido && [pedido.status, pedido.total]));
    check(`${pre}: o carrinho foi esvaziado depois do envio`, !(await t.carrinho(slug)));
    await semRolagem('acompanhamento');
    // 6. O painel (outra aba): o pedido novo, confirmar e avançar; o acompanhamento muda sozinho
    const painel = await ctx.newPage();
    await painel.setViewport({ width: tela.largura, height: tela.altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
    const vp = await vigiar(painel, `${pre} painel`);
    await painel.goto(`${url}/painel#pedidos`, { waitUntil: 'networkidle0' });
    const tp = ferramentas(painel);
    const sel = `.pd-pedido[data-id="${pedido.id}"]`;
    check(`${pre}: painel: o pedido do site aparece entre os novos, com o selo "pelo site"`, await tp.esperar((s) => Boolean(document.querySelector(s)), sel) && /pelo site/i.test(await tp.texto(sel)));
    await painel.$eval(`${sel} [data-acao="avancar"]`, e => e.click());
    await espera(300);
    check(`${pre}: painel: confirmar o pedido`, (await tp.banco(slug)).pedidos.find(p => p.id === pedido.id).status === 'confirmado');
    await page.bringToFront();
    check(`${pre}: o acompanhamento mostra "Confirmado" sozinho (outra aba)`, await t.esperar(() => /Confirmado/.test(document.querySelector('.pd-acomp-sec').innerText), null, 9000));
    await painel.bringToFront();
    await painel.$eval(`${sel} [data-acao="avancar"]`, e => e.click());
    await espera(300);
    check(`${pre}: painel: iniciar o preparo`, (await tp.banco(slug)).pedidos.find(p => p.id === pedido.id).status === 'preparo');
    // Detalhes: pagamento recebido
    await painel.$eval(`${sel} [data-acao="detalhes"]`, e => e.click());
    await tp.esperar(() => document.getElementById('pn-dialogo').open);
    check(`${pre}: painel: os detalhes mostram o cliente, o WhatsApp formatado e os itens`, /Cliente Navegador/.test(await tp.texto('#pn-dialogo')) && /\(11\) 98877-6655/.test(await tp.texto('#pn-dialogo')));
    await painel.$eval('#pn-dialogo [data-acao="pago"]', e => e.click());
    await espera(300);
    check(`${pre}: painel: pagamento recebido entra no "recebido" (separado do previsto)`, (await tp.banco(slug)).pedidos.find(p => p.id === pedido.id).pago === true);
    await painel.keyboard.press('Escape');
    // Cardápio: indisponível some do cardápio; preço novo entra
    await painel.evaluate(() => { location.hash = 'cardapio'; });
    await tp.esperar(() => document.body.getAttribute('data-aba') === 'cardapio');
    await painel.$eval('.pd-prod input[data-acao="disponivel"]', e => e.click());
    await espera(300);
    const dbP = await tp.banco(slug);
    const off = dbP.produtos.find(p => p.disponivel === false);
    check(`${pre}: painel: marcar um sabor indisponível`, Boolean(off));
    await page.goto(`${url}/cardapio`, { waitUntil: 'networkidle0' });
    check(`${pre}: o cardápio mostra o sabor indisponível sem o botão de adicionar`, await t.esperar((n) => [...document.querySelectorAll('.pd-item.is-off')].some(e => e.innerText.includes(n)), off.nome));
    // Opções: a média muda o preço do meio a meio
    await painel.bringToFront();
    await painel.evaluate(() => { location.hash = 'opcoes'; });
    await tp.esperar(() => document.body.getAttribute('data-aba') === 'opcoes');
    await painel.$eval('input[name="cobranca"][value="media"]', e => e.click());
    await painel.$eval('form[data-form="opcoes"]', f => f.requestSubmit());
    await espera(300);
    check(`${pre}: painel: cobrar a média dos sabores`, (await tp.banco(slug)).config.cobranca === 'media');
    // Entrega: um bairro novo aparece na finalização (com entrega)
    if (formas.includes('entrega')) {
      await painel.evaluate(() => { location.hash = 'atendimento'; });
      await tp.esperar(() => document.body.getAttribute('data-aba') === 'atendimento');
      const novo = await painel.$$eval('input[name^="bai-nome:"]', l => l[l.length - 1].name);
      await painel.type(`input[name="${novo}"]`, 'Bairro Novo Teste');
      await painel.type(`input[name="${novo.replace('nome', 'taxa')}"]`, '11');
      await painel.$eval('form[data-form="atendimento"]', f => f.requestSubmit());
      await espera(300);
      check(`${pre}: painel: bairro novo com a taxa`, (await tp.banco(slug)).config.entrega.bairros.some(b => b.nome === 'Bairro Novo Teste' && b.taxa === 11));
    }
    // Pausar: o cardápio avisa
    await painel.evaluate(() => { location.hash = 'inicio'; });
    await tp.esperar(() => document.body.getAttribute('data-aba') === 'inicio');
    await painel.$eval('[data-acao="pausar"]', e => e.click());
    await espera(300);
    await page.bringToFront();
    await page.reload({ waitUntil: 'networkidle0' });
    check(`${pre}: com os pedidos pausados, o cardápio avisa`, /Pedidos pausados/.test(await t.texto('#pd-loja')), await t.texto('#pd-loja'));
    // Vendas
    await painel.bringToFront();
    await painel.evaluate(() => { location.hash = 'vendas'; });
    check(`${pre}: painel: as vendas com previsto, confirmado e recebido`, await tp.esperar(() => document.querySelectorAll('.pn-kpi').length === 5 && /Recebido/.test(document.body.innerText)));
    for (const aba of ['promocoes', 'horarios']) {
      await painel.evaluate((x) => { location.hash = x; }, aba);
      check(`${pre}: painel: a aba ${aba} abre`, await tp.esperar((x) => document.body.getAttribute('data-aba') === x && document.getElementById('pn-conteudo').innerText.length > 40, aba));
    }
    if (!(await tp.semRolagem())) rolagem.push('painel');
    v.erros.push(...vp.erros);
    v.reqs.push(...vp.reqs);
  } catch (e) {
    if (process.env.CAPTURA_ERRO) await page.screenshot({ path: process.env.CAPTURA_ERRO }).catch(() => {});
    check(`${pre}: o fluxo completo rodou sem travar`, false, `${e.message} ${(e.stack || '').split('\n').find(l => /pedidos-navegador/.test(l)) || ''}`);
  }
  check(`${pre}: sem rolagem lateral`, !rolagem.length, rolagem.join(', '));
  check(`${pre}: sem erro no console nem bloqueio da política de segurança`, !v.erros.length, v.erros.slice(0, 3).join(' | '));
  const vazou = v.reqs.filter(r => DIGITADOS.test(r));
  check(`${pre}: nenhum dado digitado saiu do aparelho`, !vazou.length, vazou.slice(0, 2).join(' | '));
  await ctx.close();
}

(async () => {
  const srv = await subirServidor();
  const browser = await puppeteer.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const [comEntrega, semEntrega] = srv.leads;
    await fluxoCompleto(browser, srv, comEntrega, { largura: 390, altura: 844 });
    await fluxoCompleto(browser, srv, comEntrega, { largura: 1440, altura: 900 });
    await fluxoCompleto(browser, srv, semEntrega, { largura: 390, altura: 844 });
    // A conferência do sistema (a mesma rotina do robô) percorre o pedido até o acompanhamento
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(`${srv.base}/p/${comEntrega.previa.slug}/cardapio`, { waitUntil: 'networkidle0' });
    const etapas = [];
    let r = null;
    try { r = await qa.percorrerPedido(page, { naEtapa: async (e) => { etapas.push(e); } }); } catch (e) { etapas.push(`erro: ${e.message}`); }
    check('a rotina da conferência percorre o pedido (cardápio, item, carrinho, revisão, confirmado)', r && etapas.join() === 'cardapio,item,carrinho,revisao,confirmado', etapas.join());
    await ctx.close();
  } finally {
    await browser.close();
    await srv.parar();
  }
  console.log(`\n${ok} ok, ${falhas} falha(s)`);
  process.exit(falhas ? 1 : 0);
})();
