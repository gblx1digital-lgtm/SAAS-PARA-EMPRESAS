/**
 * Teste no navegador das evidências da conferência nova (src/site/qa.js e src/site/qa-uso.js). npm run test:navegador
 * Usa o mesmo Chromium da conferência (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado. O sistema
 * sobe neste processo com uma barbearia e uma pizzaria do acervo (test/fixtures/criativo-casos-*.js), com fotos falsas.
 * - O site bom (a barbearia): as 5 larguras; os testes de uso em 360, 390 e 1440 px sem falha (o agendamento e o painel
 *   também); as capturas da primeira tela em cada largura, de cada seção, dos estados, do agendamento e do painel; o
 *   desempenho e a fluidez medidos no celular lento (processador 4x e rede 4G) sem teto; o menu com rolagem suave; nada
 *   rodando com o movimento reduzido; a demonstração identificada; os textos sem afirmação fora da ficha; nada escondido
 *   no celular; e a liberação passa com notas 10.
 * - A pizzaria com defeitos de propósito, injetados por um intermediário entre o navegador e o sistema (a página e o
 *   sistema não mudam): a rolagem trava, a página muda de lugar ao carregar, o pedido não funciona, um botão some no
 *   celular e uma frase inventada ("mais de 5.000 clientes"). Cada defeito aparece na evidência certa e derruba a nota
 *   certa, e a liberação bloqueia mesmo com notas 10.
 * - As medições em páginas de teste (sem o sistema), corrigidas na calibração dos 28 sites: a animação sem fim conta só
 *   a parte que aparece (a faixa do letreiro dentro da moldura); o cartão dos horários é reconhecido pelo título (os
 *   horários mudam com o relógio entre uma largura e outra), e o que some de verdade continua apontado; as capturas de
 *   seção escondem a barra fixa inteira, mesmo o botão protegido dela; o que gruda na tela ao rolar (o visor ao lado
 *   do índice) não deixa a lateral "vazia" embaixo dele; o título com uma palavra partida numa coluna estreita
 *   (quebrada em duas linhas ou passando da coluna) limita a nota, com espaço não; e as linhas divisórias das perguntas
 *   contam na largura ocupada (a coluna larga passa; a estreita, mesmo com as linhas, continua apontada).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-navegador-'));
const PORTA = 6100 + Math.floor(Math.random() * 250);
Object.assign(process.env, { DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '' });
delete process.env.QA_FALSO;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_') || k === 'PREVIA_URL') delete process.env[k];

const qa = require('../src/site/qa');
if (!qa.caminhoChromium()) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(0);
}
const revisao = require('../src/site/revisao');
const BB = require('./fixtures/criativo-casos-barbearia');
const PZ = require('./fixtures/criativo-casos-pizzaria');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const BASE = `http://127.0.0.1:${PORTA}`;
const TEMPO = 420000; // o máximo da conferência do motor novo no sistema (src/previa.js)

const BOA = { nicho: 'barbearia', ...BB.leadDe(BB.CASOS.find(c => c.id === 'classica-dividida')) };
const RUIM = { nicho: 'pizzaria', ...PZ.leadDe(PZ.CASOS.find(c => c.id === 'artesanal-dividida')) };
// Os defeitos de propósito vão no formulário do pedido pelo WhatsApp: a pizzaria sem os pedidos online (como as feitas
// antes deles, que continuam com o formulário)
delete RUIM.lead.previa.projeto.criativo.pedidos;

async function subir() {
  const { Jimp } = require('jimp');
  const CORES = [0x6b8fa3ff, 0xa38b6bff, 0x7da36bff, 0x8b6ba3ff, 0xa36b7dff];
  const prontas = [];
  for (const cor of CORES) prontas.push(await new Jimp({ width: 1200, height: 800, color: cor }).getBuffer('image/jpeg'));
  for (const { lead } of [BOA, RUIM]) {
    const pasta = path.join(DATA, 'previas', lead.previa.slug, 'fotos');
    fs.mkdirSync(pasta, { recursive: true });
    (lead.previa.fotos || []).forEach((f, k) => { for (const w of [480, 800, 1200]) fs.writeFileSync(path.join(pasta, `${k}-${w}.jpg`), prontas[k % prontas.length]); });
  }
  fs.writeFileSync(path.join(DATA, 'leads.json'), JSON.stringify([BOA.lead, RUIM.lead]));
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/p/${BOA.slug}`, { headers: qa.cabecalhos() })).status === 200) return; } catch (e) { /* ainda subindo */ }
    await pausa(100);
  }
  throw new Error('o servidor não subiu');
}

// ─── Os defeitos de propósito (servidos pelo intermediário no mesmo endereço da página: a política de segurança vale) ──
const DEFEITOS_JS = `(function () {
  // A rolagem trava: cada quadro com rolagem segura o processador por 60 ms
  window.addEventListener('scroll', function () { var t = performance.now(); while (performance.now() - t < 60) { /* trava */ } }, { passive: true });
  // A página muda de lugar ao carregar: um bloco de 320 px entra no alto e sai depois
  function empurrar() {
    var m = document.querySelector('main') || document.body;
    var d = document.createElement('div');
    d.style.height = '320px';
    m.insertBefore(d, m.firstChild);
    setTimeout(function () { d.remove(); }, 1200);
  }
  // Uma frase que não está na ficha
  function inventar() {
    var p = document.querySelector('main section:not(#inicio) p');
    if (p) p.textContent += ' Mais de 5.000 clientes atendidos desde 1998.';
  }
  document.addEventListener('DOMContentLoaded', function () { inventar(); setTimeout(empurrar, 600); });
  // O pedido não funciona (o envio do formulário é engolido antes do script do site)
  document.addEventListener('submit', function (e) { e.preventDefault(); e.stopImmediatePropagation(); }, true);
})();`;
// Um botão some no celular (o do final da página)
const DEFEITOS_CSS = '@media (max-width: 700px) { #final .btn { display: none !important; } }';

/** Intermediário: repassa tudo ao sistema e, na página do site, acrescenta o script e o estilo dos defeitos. */
function intermediario() {
  const srv = http.createServer((req, res) => {
    if (req.url === '/p/__defeitos.js') { res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' }); res.end(DEFEITOS_JS); return; }
    if (req.url === '/p/__defeitos.css') { res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }); res.end(DEFEITOS_CSS); return; }
    const headers = { ...req.headers, host: `127.0.0.1:${PORTA}` };
    delete headers['accept-encoding'];
    const pr = http.request({ host: '127.0.0.1', port: PORTA, method: req.method, path: req.url, headers }, (r) => {
      const pagina = /^\/p\/[a-z0-9-]+\/?(\?.*)?$/.test(req.url) && /text\/html/.test(r.headers['content-type'] || '');
      if (!pagina) { res.writeHead(r.statusCode, r.headers); r.pipe(res); return; }
      const partes = [];
      r.on('data', d => partes.push(d));
      r.on('end', () => {
        const html = Buffer.concat(partes).toString('utf8')
          .replace('</head>', '<link rel="stylesheet" href="/p/__defeitos.css"><script src="/p/__defeitos.js" defer></script></head>');
        const h = { ...r.headers };
        delete h['content-length'];
        delete h.etag;
        res.writeHead(r.statusCode, h);
        res.end(html);
      });
    });
    pr.on('error', (e) => { res.writeHead(502); res.end(String(e)); });
    req.pipe(pr);
  });
  return new Promise(ok2 => srv.listen(0, '127.0.0.1', () => ok2(srv)));
}

const notas10 = () => ({ completa: true, notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 10 }])) });
const liberar = (conf) => revisao.portao({ qualidade: notas10(), conferencia: { ...conf, disponivel: true }, validadaEm: new Date().toISOString(), situacao: conf.ok ? 'publicada' : 'com_erro', parecido: false });
const nomesDosTestes = (conf, largura) => conf.testes.filter(t => t.largura === largura && !t.naoSeAplica).map(t => t.nome);

(async () => {
  await subir();

  // ─── O site bom ──────────────────────────────────────────────────────────────
  const pastaBoa = path.join(DATA, 'conferencia-boa');
  const ini = Date.now();
  const boa = await qa.conferir(`${BASE}/p/${BOA.slug}`, { pasta: pastaBoa, odonto: BOA.nicho, tempoMax: TEMPO, assinatura: { nome: BOA.lead.name }, lead: BOA.lead });
  console.log(`     (conferência do site bom em ${Math.round((Date.now() - ini) / 1000)} s)`);
  check('site bom: sem erro técnico, dentro do tempo máximo', boa.ok && !boa.erros.length && Date.now() - ini < TEMPO, JSON.stringify(boa.erros));
  check('site bom: as 5 larguras verificadas (celular 360, 390 e 430, tablet e computador)', (boa.telas || []).join() === '360,390,430,768,1440', JSON.stringify(boa.telas));
  const falhos = (boa.testes || []).filter(t => !t.ok);
  check('site bom: nenhum teste de uso falhou', boa.testes.length >= 25 && !falhos.length, JSON.stringify(falhos));
  for (const largura of [390, 1440]) {
    const nomes = nomesDosTestes(boa, largura);
    check(`site bom: em ${largura} px, o botão principal, a demonstração, as perguntas, o mapa, o agendamento e o painel testados`,
      ['botão principal', 'janela de demonstração', 'perguntas', 'mapa', 'agendamento online', 'painel do dono'].every(n => nomes.includes(n)) &&
      nomes.includes(largura === 390 ? 'menu' : 'links do menu'), nomes.join(', '));
  }
  check('site bom: cada teste diz se é essencial (os secundários marcados)', boa.testes.every(t => typeof t.essencial === 'boolean') &&
    boa.testes.filter(t => !t.essencial).every(t => ['botão flutuante', 'filtro do catálogo', 'fotos ampliadas', 'perguntas', 'mapa', 'carrossel', 'abas'].includes(t.nome)));
  const arquivos = fs.readdirSync(pastaBoa);
  const faltam = ['celular-topo.jpg', 'celular-390-topo.jpg', 'celular-430-topo.jpg', 'tablet-topo.jpg', 'computador-topo.jpg', 'celular-390-pagina.jpg', 'computador-pagina.jpg',
    'agendar-390-servico.jpg', 'agendar-390-horario.jpg', 'agendar-390-confirmado.jpg', 'agendar-1440-servico.jpg', 'agendar-1440-horario.jpg', 'agendar-1440-confirmado.jpg',
    'painel-390-inicio.jpg', 'painel-390-agenda.jpg', 'painel-1440-inicio.jpg', 'painel-1440-agenda.jpg', 'estado-menu.jpg', 'estado-demo.jpg', 'estado-pergunta.jpg', 'textos.json'].filter(a => !arquivos.includes(a));
  check('site bom: capturas da primeira tela nas 5 larguras, da página inteira, do agendamento, do painel e dos estados', !faltam.length, `faltam ${faltam.join(', ')}`);
  const secoes = boa.secoes || [];
  check('site bom: cada seção capturada no celular (390 px) e no computador, com o título', secoes.length >= 6 && secoes.every(s => s.id && s.celular && s.computador && arquivos.includes(s.celular) && arquivos.includes(s.computador)) &&
    secoes.filter(s => s.titulo).length >= secoes.length - 2, JSON.stringify(secoes.slice(0, 3)));
  const u = boa.uso || {};
  const car = u.carregamento || {};
  check('site bom: o carregamento medido no celular lento, sem o cache (LCP, CLS, bloqueio e peso de verdade)', car.lcpMs > 0 && car.fcpMs > 0 && car.cls < 0.05 && car.tbtMs < 150 && car.pesoKb > 60 && car.pesoKb < 1200,
    JSON.stringify(car));
  check('site bom: desempenho medido 10 (excelente)', u.desempenho && u.desempenho.nota === 10 && boa.tetos.desempenho === 10, JSON.stringify(u.desempenho));
  const rol = u.rolagem || {};
  check('site bom: a rolagem medida até o fim sem travar (quadros, revelação de todos os blocos)', rol.quadros > 50 && !rol.cortada && rol.atrasados / rol.quadros < 0.08 &&
    rol.revelacao && rol.revelacao.blocos > 5 && rol.revelacao.nunca === 0 && rol.revelacao.mediaMs < 1300 && boa.tetos.fluidez === 10 && boa.tetos.animacoes === 10, JSON.stringify(rol));
  check('site bom: o link do menu rola suave até a seção e o botão responde ao mouse', u.menu && u.menu.testado && u.menu.suave && u.menu.chegou && u.botao && u.botao.muda, JSON.stringify({ m: u.menu, b: u.botao }));
  check('site bom: com o movimento reduzido, nada rodando', u.reduzido && Array.isArray(u.reduzido.animacoes) && !u.reduzido.animacoes.length, JSON.stringify(u.reduzido));
  check('site bom: a demonstração identificada (site, agendamento e painel)', boa.demonstracao && boa.demonstracao.ok, JSON.stringify(boa.demonstracao));
  check('site bom: os textos da página analisados, sem afirmação fora da ficha', boa.textos && Array.isArray(boa.textos.suspeitos) && !boa.textos.suspeitos.length && boa.textos.nome && boa.textos.nome.vezes >= 1,
    JSON.stringify(boa.textos && { s: boa.textos.suspeitos, n: boa.textos.nome }));
  check('site bom: nada some no celular', Array.isArray(boa.escondidos) && !boa.escondidos.length && boa.tetos.mobile === 10, JSON.stringify(boa.escondidos));
  check('site bom: funcionalidades 10 e o tempo de cada parte', boa.tetos.funcionalidades === 10 && ['360', '390', '430', '768', '1440', 'uso'].every(k => boa.tempos && boa.tempos[k] > 0), JSON.stringify(boa.tempos));
  let lib = liberar(boa);
  check('site bom: com notas 10, a liberação passa (status "Aprovado")', lib.ok && revisao.statusFinal('publicada', lib) === 'aprovado', JSON.stringify(lib.falhas));
  check('site bom: a revisão recebe o resumo dos testes, do uso e dos textos', /Testes de uso \(360, 390 e 1440 px\): \d+ aprovados, 0 falharam/.test(revisao.resumoDaConferencia(boa)) &&
    /Uso no celular lento/.test(revisao.resumoDaConferencia(boa)) && /Textos da página montada/.test(revisao.resumoDaConferencia(boa)), revisao.resumoDaConferencia(boa).slice(0, 400));

  // ─── O site com defeitos de propósito ─────────────────────────────────────────
  const html = await (await fetch(`${BASE}/p/${RUIM.slug}`, { headers: qa.cabecalhos() })).text();
  check('site com defeitos: a página tem o formulário do pedido e o botão no final (os alvos dos defeitos)', html.includes('id="form-acao"') && /id="final"[\s\S]*?class="btn/.test(html));
  const srv = await intermediario();
  const urlRuim = `http://127.0.0.1:${srv.address().port}/p/${RUIM.slug}`;
  const pastaRuim = path.join(DATA, 'conferencia-ruim');
  const ruim = await qa.conferir(urlRuim, { pasta: pastaRuim, odonto: RUIM.nicho, tempoMax: TEMPO, assinatura: { nome: RUIM.lead.name }, lead: RUIM.lead });
  srv.close();
  const mt = ruim.motivosTeto || {};
  const formularios = (ruim.testes || []).filter(t => t.nome === 'formulário');
  check('defeito: o pedido que não funciona falha em 360, 390 e 1440 px (essencial: erro técnico e funcionalidades no máximo 5)',
    formularios.length === 3 && formularios.every(t => !t.ok && t.essencial && /não mostrou os erros/.test(t.detalhe)) && !ruim.ok && ruim.erros.some(e => /formulário/.test(e)) && ruim.tetos.funcionalidades <= 5,
    JSON.stringify({ f: formularios, e: ruim.erros, t: ruim.tetos.funcionalidades }));
  const r2 = (ruim.uso || {}).rolagem || {};
  check('defeito: a rolagem que trava é medida (quadros atrasados) e a fluidez cai para 7', r2.quadros > 20 && r2.atrasados / r2.quadros > 0.5 && ruim.tetos.fluidez <= 7 && (mt.fluidez || []).some(m => /rolagem/.test(m)),
    JSON.stringify({ q: r2.quadros, a: r2.atrasados, c: r2.cortada, t: ruim.tetos.fluidez, m: mt.fluidez }));
  const c2 = (ruim.uso || {}).carregamento || {};
  check('defeito: a página que muda de lugar ao carregar é medida (CLS) e o desempenho cai', c2.cls > 0.25 && ruim.uso.desempenho.nota <= 7 && ruim.tetos.desempenho <= 7 && (mt.desempenho || []).some(m => /CLS/.test(m)),
    JSON.stringify({ cls: c2.cls, d: ruim.uso.desempenho, t: ruim.tetos.desempenho }));
  check('defeito: o botão que some no celular aparece na lista e o celular cai para 8', (ruim.escondidos || []).some(x => /^botão: /.test(x)) && ruim.tetos.mobile <= 8 && (mt.mobile || []).some(m => /some no celular/.test(m)),
    JSON.stringify({ e: ruim.escondidos, t: ruim.tetos.mobile }));
  check('defeito: a frase inventada aparece como afirmação fora da ficha (clientes e ano de fundação)', ruim.textos && ruim.textos.suspeitos.some(x => /5\.000 clientes/i.test(x)) && ruim.avisos.some(a => /Possível informação inventada/.test(a)),
    JSON.stringify(ruim.textos && ruim.textos.suspeitos));
  lib = liberar(ruim);
  const ids = lib.falhas.map(f => f.id);
  check('defeito: mesmo com notas 10, a liberação bloqueia (testes, erro crítico e informação inventada) e o site fica "Reprovado"',
    !lib.ok && ['testes', 'erros', 'inventado'].every(id => ids.includes(id)) && revisao.statusFinal('com_erro', lib) === 'reprovado', ids.join());
  check('defeito: o site bom não tem nenhum desses tetos', boa.tetos.fluidez === 10 && boa.tetos.desempenho === 10 && boa.tetos.mobile === 10 && boa.tetos.funcionalidades === 10);

  // ─── As medições em páginas de teste (sem o sistema) ────────────────────────────
  {
    const QU = require('../src/site/qa-uso');
    const QO = require('../src/site/qa-odontologia');
    const puppeteer = require('puppeteer-core');
    const nav = await puppeteer.launch({ executablePath: qa.caminhoChromium(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
    try {
      const page = await nav.newPage();
      await page.setViewport({ width: 390, height: 844 });
      await page.setContent(`<!doctype html><html><head><style>
        body { margin: 0; font: 16px/1.4 sans-serif; }
        .moldura { width: 390px; height: 48px; overflow: hidden; }
        .trilho { width: max-content; white-space: nowrap; font-size: 32px; animation: anda 40s linear infinite; }
        .grande { width: 390px; height: 420px; background: #ccc; animation: gira 3s linear infinite; }
        @keyframes anda { to { transform: translateX(-50%); } }
        @keyframes gira { to { transform: translateY(2px); } }
        .c-mini { width: 300px; padding: 12px; border: 1px solid #999; }
        .barra { position: fixed; left: 0; right: 0; bottom: 0; height: 64px; background: #eee; }
        .barra a { visibility: visible !important; opacity: 1 !important; }
      </style></head><body><main>
        <section><div class="moldura"><div class="trilho">${'Letreiro da página de teste · '.repeat(40)}</div></div></section>
        <section><div class="grande"></div></section>
        <section><div class="c-mini"><p class="od-mini-tit"><span>Próximos horários</span></p><ul><li><a href="#a">17:00</a></li><li><a href="#b">17:15</a></li></ul></div></section>
      </main><div class="barra"><a href="#c">Agendar</a></div></body></html>`);
      const anim = await page.evaluate(QU.animacoesNaPagina);
      const trilho = anim.find(x => /anda/.test(x.nome));
      const grande = anim.find(x => /gira/.test(x.nome));
      check('medição: a animação sem fim conta só a parte que aparece (a faixa do letreiro, bem mais larga que a tela, dentro da moldura); a grande de verdade continua grande',
        trilho && trilho.infinita && trilho.area < QU.ANIMACAO.areaInfinita && grande && grande.area >= QU.ANIMACAO.areaInfinita, JSON.stringify(anim));
      const antes = await page.evaluate(QU.importantesNaPagina);
      await page.evaluate(() => { document.querySelector('.c-mini li').remove(); });
      const depois = await page.evaluate(QU.importantesNaPagina);
      check('medição: o cartão dos horários é reconhecido pelo título, e o relógio passando de um horário entre uma largura e outra não vira "some no celular"',
        antes.some(x => x.chave === 'horários: próximos horários' && x.visivel) && !QU.escondidosNoCelular(antes, depois).length, JSON.stringify(antes));
      await page.evaluate(() => { document.querySelector('.c-mini').hidden = true; });
      const sumiu = await page.evaluate(QU.importantesNaPagina);
      check('medição: o cartão dos horários escondido de verdade continua apontado', QU.escondidosNoCelular(antes, sumiu).includes('horários: próximos horários'), JSON.stringify(sumiu));
      const n = await page.evaluate(QU.fixosNaPagina, true);
      const escondida = await page.evaluate(() => ({ barra: getComputedStyle(document.querySelector('.barra')).opacity, botao: getComputedStyle(document.querySelector('.barra a')).visibility }));
      await page.evaluate(QU.fixosNaPagina, false);
      const devolvida = await page.evaluate(() => ({ barra: getComputedStyle(document.querySelector('.barra')).opacity, estilo: document.querySelector('.barra').getAttribute('style') || '' }));
      check('medição: nas capturas de seção, a barra fixa some inteira (também o botão protegido, que fica visível por conta própria) e volta como estava',
        n === 1 && escondida.barra === '0' && escondida.botao === 'visible' && devolvida.barra === '1' && !/opacity|visibility: hidden/.test(devolvida.estilo), JSON.stringify({ n, escondida, devolvida }));
      await page.setViewport({ width: 1440, height: 900 });
      const itens = Array.from({ length: 24 }, (_, i) => `<li>Item ${i + 1} do índice de teste, com uma linha de texto que ocupa a coluna da direita.</li>`).join('');
      const indice = (pos) => `<!doctype html><html><head><style>
        body { margin: 0; font: 18px/1.5 sans-serif; }
        section { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 48px; padding: 40px 120px; }
        .visor { position: ${pos}; top: 20px; height: 520px; background: #bbb; }
        li { padding: 14px 0; }
      </style></head><body><main><section><div><div class="visor"></div></div><ol>${itens}</ol></section></main></body></html>`;
      await page.setContent(indice('sticky'));
      const grudado = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      await page.setContent(indice('relative'));
      const parado = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      const maior = (m) => (m.laterais && m.laterais[0] ? m.laterais[0].altura : 0);
      check('medição: o visor que gruda na tela ao lado do índice não deixa a lateral "vazia" embaixo dele (o mesmo visor parado deixa)',
        maior(grudado) < QO.LIMITES.lateral.altura && maior(parado) >= QO.LIMITES.lateral.altura, JSON.stringify({ grudado: grudado.laterais, parado: parado.laterais }));
      // O título numa coluna estreita: a palavra quebrada em duas linhas (ou passando da coluna) limita a nota; com
      // espaço, não; o texto só para leitores de tela (numa caixa de 1 px) não conta
      const titulo = (larg, quebra) => `<!doctype html><html><head><style>
        body { margin: 0; font: 18px/1.5 sans-serif; }
        section { display: grid; grid-template-columns: ${larg}px minmax(0, 1fr); gap: 48px; padding: 40px 120px; }
        h2 { margin: 0; font: 700 48px/1.1 serif; overflow-wrap: ${quebra}; }
        .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: normal; }
      </style></head><body><main><section><div><h2>Perguntas frequentes<span class="sr"> sobre o atendimento da casa</span></h2></div><p>${'Texto da coluna da direita. '.repeat(20)}</p></section></main></body></html>`;
      await page.setContent(titulo(90, 'anywhere'));
      const partido = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      await page.setContent(titulo(90, 'normal'));
      const vazando = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      await page.setContent(titulo(520, 'anywhere'));
      const largo = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      const avTitulo = QO.avaliar({ 1440: partido });
      check('medição: o título com uma palavra partida numa coluna estreita (quebrada em duas linhas ou passando da coluna) limita a fluidez a 8; com espaço, não; o texto só para leitores de tela não conta',
        partido.partidos.length === 1 && partido.partidos[0].palavra === 'Perguntas' && vazando.partidos.length === 1 && !largo.partidos.length &&
        avTitulo.tetos.some(t => t.tipo === 'titulo' && t.criterio === 'fluidez' && t.nota === 8), JSON.stringify({ partido: partido.partidos, vazando: vazando.partidos, largo: largo.partidos, tetos: avTitulo.tetos }));
      // As linhas divisórias contam na largura ocupada: as perguntas com a linha embaixo de cada uma ocupam a coluna
      // toda (sem as linhas, só o texto curto de cada pergunta conta, e a seção pareceria ter as laterais vazias); numa
      // coluna estreita no meio da tela, as laterais continuam apontadas mesmo com as linhas
      const perguntas = Array.from({ length: 14 }, (_, i) => `<details><summary>Pergunta ${i + 1}?</summary><p>Resposta.</p></details>`).join('');
      const faq = (grade, linha) => `<!doctype html><html><head><style>
        body { margin: 0; font: 18px/1.5 sans-serif; }
        section { display: grid; grid-template-columns: ${grade}; gap: 48px; padding: 40px 120px; }
        h2 { margin: 0; font: 700 32px/1.2 serif; }
        details { padding: 14px 0; border-bottom: ${linha}; }
        summary { list-style: none; }
      </style></head><body><main><section><h2>Dúvidas</h2><div>${perguntas}</div></section></main></body></html>`;
      await page.setContent(faq('300px minmax(0, 1fr)', '1px solid #999'));
      const comLinhas = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      await page.setContent(faq('300px minmax(0, 1fr)', '0'));
      const semLinhas = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      await page.setContent(faq('200px 480px; justify-content: center', '1px solid #999'));
      const estreita = await QO.medir(page, { largura: 1440, altura: 900, movel: false }, { foco: false });
      check('medição: as linhas divisórias das perguntas contam na largura ocupada (a coluna larga com as linhas passa; sem as linhas, o texto curto não enche a coluna); numa coluna estreita, as laterais continuam apontadas mesmo com as linhas',
        maior(comLinhas) < QO.LIMITES.lateral.altura && maior(semLinhas) >= QO.LIMITES.lateral.altura && maior(estreita) >= QO.LIMITES.lateral.altura && !comLinhas.vazios.length,
        JSON.stringify({ comLinhas: comLinhas.laterais, semLinhas: semLinhas.laterais, estreita: estreita.laterais, vazios: comLinhas.vazios }));
    } finally {
      await nav.close();
    }
  }

  console.log(`\n${ok} ok, ${falhas} falhas`);
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); fs.rmSync(DATA, { recursive: true, force: true }); process.exit(1); });
