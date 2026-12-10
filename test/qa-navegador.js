/**
 * Teste no navegador das medições da odontologia (src/site/qa-odontologia.js) e da conferência completa (src/site/qa.js)
 * com elas ligadas. npm run test:navegador. Usa o Chromium da conferência; sem ele, o teste é pulado.
 * - Páginas de exemplo: uma boa passa sem problema e sem aviso; outra, com um problema de cada tipo, tem cada um
 *   apontado na seção certa (espaço vazio, laterais vazias, trecho sem foto, convites longe, sem botão na primeira
 *   dobra, foto esticada e acessibilidade) e os avisos (texto pequeno, linha longa, títulos e foco). Um elemento que
 *   gruda na tela ao rolar (sticky) conta no lugar dele, e a medição leva menos de 2 segundos.
 * - Conferência completa de um site de odontologia com estrutura própria (opção odonto): as medições em 360 e 1440 px,
 *   a página inteira legível para a revisão (o celular em folhas e o computador em partes, no tamanho que a IA lê
 *   sem reduzir), fora da lista de capturas do painel; nenhuma medição falhou; e tudo dentro do tempo máximo. O site
 *   tem os tratamentos em carrossel, e um segundo site os tem em abas: o que rola de lado dentro deles (de propósito)
 *   não conta como elemento saindo da tela nem como texto cortado.
 * Nada sai da máquina: as páginas de exemplo têm as fotos embutidas e o servidor roda aqui mesmo.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.WHATSAPP_FAKE = '1';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
delete process.env.QA_FALSO; // a conferência de verdade, no navegador
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-navegador-'));
process.env.DATA_DIR = DATA_DIR;

const qa = require('../src/site/qa');
const QO = require('../src/site/qa-odontologia');
const revisao = require('../src/site/revisao');
const QF = require('../src/site/qa-fotos');

const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  process.exit(0);
}
const puppeteer = require('puppeteer-core');
const { Jimp } = require('jimp');
const pj = require('../src/site/projeto');
const od = require('../src/site/odontologia');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const copia = (o) => JSON.parse(JSON.stringify(o));

/** Foto de exemplo (degradê) em JPEG, como data URL. */
async function foto(w, h) {
  const img = new Jimp({ width: w, height: h, color: 0xffffffff });
  img.scan(0, 0, w, h, (x, y, i) => {
    img.bitmap.data[i] = Math.round(40 + 120 * x / w);
    img.bitmap.data[i + 1] = Math.round(90 + 80 * y / h);
    img.bitmap.data[i + 2] = 150;
    img.bitmap.data[i + 3] = 255;
  });
  return `data:image/jpeg;base64,${(await img.getBuffer('image/jpeg', { quality: 70 })).toString('base64')}`;
}

const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; font: 17px/1.6 sans-serif; color: #1d2b36; }
  section { padding: 56px 8%; }
  .claro { background: #ffffff; } .suave { background: #f3efe8; } .escuro { background: #1d2b36; color: #ffffff; }
  .grade { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: center; }
  .grade img { width: 100%; height: 420px; object-fit: cover; display: block; }
  .btn { display: inline-block; padding: 14px 22px; background: #0a7f5a; color: #ffffff; text-decoration: none; }
  p { max-width: 60ch; }
  :focus-visible { outline: 3px solid #0a7f5a; outline-offset: 3px; }
  @media (max-width: 700px) { .grade { grid-template-columns: 1fr; gap: 20px; } .grade img { height: 240px; } }
`;
const TEXTO = 'Cada etapa explicada com calma, do primeiro contato ao acompanhamento, com horários claros e atendimento organizado para a sua rotina.';

/** Página boa: uma foto em cada seção, um convite para agendar em cada uma e fundos alternados. */
function paginaBoa(f) {
  const bloco = (rotulo, fundo, i, titulo) => `<section class="${fundo}${i === 0 ? ' hero' : ''}" data-arte="${rotulo}"><div class="grade">
    ${i % 2 ? `<img src="${f}" alt="Foto ${i}">` : ''}<div>${i === 0 ? `<h1>${titulo}</h1>` : `<h2>${titulo}</h2>`}<p>${TEXTO}</p><a class="btn" href="/p/exemplo/agendar">Agendar avaliação</a></div>${i % 2 ? '' : `<img src="${f}" alt="Foto ${i}">`}
  </div></section>`;
  const secoes = [['topo:dividida', 'claro', 'Cuidado com calma'], ['tratamentos:cartoes', 'suave', 'O que a clínica faz'], ['clinica:faixa', 'escuro', 'A clínica'],
    ['momentos:cartoes', 'claro', 'Para cada momento'], ['agende:', 'suave', 'Sua primeira consulta'], ['final:foto', 'escuro', 'Vamos marcar?']];
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}</style></head>
  <body><main id="conteudo">${secoes.map(([r, fu, t], i) => bloco(r, fu, i, t)).join('')}</main></body></html>`;
}

/** Página com um problema de cada tipo, cada um numa seção conhecida. */
function paginaRuim(f, pequena) {
  const linhas = (n) => Array.from({ length: n }, () => `<p>${TEXTO}</p>`).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}
    .estreito { max-width: 460px; margin: 0 auto; }
    .longo { max-width: none; width: 100%; font-size: 16px; }
    .alto { min-height: 1500px; }
    .gruda { position: sticky; top: 0; }
    .sem-foco:focus-visible { outline: none; }
    .esticada { width: 100%; height: 520px; object-fit: cover; display: block; }
    @media (max-width: 700px) { .esticada { height: 180px; } }
  </style></head>
  <body><main id="conteudo">
    <section class="claro hero" data-arte="topo:dividida"><div class="grade"><div><h1>Título da abertura</h1><p>${TEXTO}</p>
      <a class="sem-foco" href="#tratamentos">Conhecer tratamentos</a> <a class="sem-foco" href="#clinica">Conhecer a clínica</a></div><img src="${f}" alt="Recepção"></div></section>
    <section class="suave" id="tratamentos" data-arte="tratamentos:lista"><div class="estreito"><h2>Tratamentos</h2>${linhas(9)}</div></section>
    <section class="claro alto" id="clinica" data-arte="clinica:manifesto"><h2>A clínica</h2><p>${TEXTO}</p></section>
    <section class="escuro" data-arte="momentos:lista"><h1>Para cada momento</h1>${linhas(6)}<p class="longo">${TEXTO} ${TEXTO} ${TEXTO} ${TEXTO}</p></section>
    <section class="suave" data-arte="agende:"><h2>Sua primeira consulta</h2><h4>Como funciona</h4>${linhas(5)}<p style="font-size:12px;max-width:none">${TEXTO}</p></section>
    <section class="claro" data-arte="duvidas:"><h2>Dúvidas</h2><div class="grade" style="align-items:start"><img class="gruda" src="${f}" alt="Consultório"><div>${linhas(14)}</div></div></section>
    <section class="escuro" data-arte="final:cartao"><h2>Vamos marcar?</h2><img class="esticada" src="${pequena}"><p>${TEXTO}</p>
      <a class="btn" href="/p/exemplo/agendar">Agendar avaliação</a> <button type="button"><svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg></button>
      <span id="repetido"></span><span id="repetido"></span></section>
  </main></body></html>`;
}

/** Abre a página como a conferência: tela, rolagem até o fim e as medições. */
async function medirHtml(browser, html, tela) {
  const page = await browser.newPage();
  await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: 1, isMobile: tela.movel, hasTouch: tela.movel });
  await page.setContent(html, { waitUntil: 'load' });
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < altura; y += 500) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await pausa(20); }
  const inicio = Date.now();
  const m = await QO.medir(page, tela, { foco: !tela.movel });
  m.duracao = Date.now() - inicio;
  await page.close();
  return m;
}

const CELULAR = { largura: 360, altura: 780, movel: true };
const COMPUTADOR = { largura: 1440, altura: 900, movel: false };

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  try {
    const grande = await foto(1600, 1200);
    const pequena = await foto(300, 200);

    // ─── 0. A regra das fotos reais: nada desenhado no lugar de foto (src/site/qa-fotos.js) ─────────────
    const fotosDe = async (html, tela) => {
      const page = await browser.newPage();
      await page.setViewport({ width: tela.largura, height: tela.altura, deviceScaleFactor: 1, isMobile: tela.movel, hasTouch: tela.movel });
      await page.setContent(html, { waitUntil: 'load' });
      const r = await QF.medir(page);
      await page.close();
      return r;
    };
    const ico = (w) => `<svg class="ico" width="${w}" height="${w}" viewBox="0 0 20 20"><path d="M2 2h16v16H2z"/></svg>`;
    const limpa = `<!doctype html><html class="v3"><head><style>body{margin:0;font:16px/1.5 sans-serif}.card{padding:20px;border:1px solid #ccc;border-top:3px solid #c33;background:#fff;margin:10px}figure{margin:0}img{display:block;width:100%;max-width:420px;height:auto}.n{font:700 32px/1 serif;color:#c33}.deco{position:absolute;inset:0;pointer-events:none}.deco span{position:absolute;right:0;top:0;width:300px;height:300px;border:1px solid #ccc;border-radius:50%}</style></head><body>
      <header><a href="#" class="logo" style="display:grid;place-items:center;width:44px;height:44px;background:#222;color:#fff">AB</a></header><main>
      <section data-c="dobra:tipografica" style="position:relative;min-height:300px"><div class="hero-deco c-deco deco"><span></span></div><h1>Corte e barba na hora marcada</h1><p>Texto da abertura.</p><a class="btn" href="#">Agendar ${ico(20)}</a></section>
      <section data-c="oferta:cartoes"><div class="card"><h3>Corte</h3><p>Laterais e topo na tesoura.</p><a href="#">Agendar ${ico(20)}</a></div><div class="card"><h3>Barba</h3><p>Na navalha.</p></div></section>
      <section data-c="sobre:lado"><figure class="c-foto"><img src="${grande}" alt="Foto 1 da barbearia"></figure></section>
      <section data-c="processo:numerado"><ol><li><span class="c-proc-ico c-proc-num n">01</span><h3>Escolha o serviço</h3></li><li><span class="c-proc-ico c-proc-num n">02</span><h3>Escolha o horário</h3></li></ol></section>
      <section data-c="local:compacta"><div class="c-mapa-end"><span class="c-mapa-end-ico" style="display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:#c33">${ico(26)}</span><p>Rua das Flores, 120</p></div></section>
      </main><footer><span style="display:grid;place-items:center;width:80px;height:80px;background:#333;color:#fff">AB</span></footer></body></html>`;
    const desenhada = `<!doctype html><html class="v3"><head><style>body{margin:0;font:16px/1.5 sans-serif}figure{margin:0}</style></head><body><main>
      <section data-c="dobra:tipografica"><div class="c-dobra-arte c-arte-pizzaria" aria-hidden="true"><svg width="420" height="300" viewBox="0 0 420 300"><circle cx="210" cy="150" r="120" fill="#c33"/></svg></div><h1>Massa fininha</h1></section>
      <section data-c="equipe:retratos"><div class="c-membro-foto c-membro-tipo" style="width:220px;height:220px;background:#eee;display:grid;place-items:center" aria-hidden="true"><span style="font-size:48px">HP</span></div><h3>Dra. Helena</h3></section>
      <section data-c="oferta:mosaico"><div style="width:180px;height:180px;background:#f0e0d0;display:grid;place-items:center">${ico(44)}</div><h3>Calabresa</h3></section>
      <section data-c="sobre:lado"><figure class="c-foto" style="width:320px;height:220px;background:#ddd"></figure><p>Sobre a casa.</p></section>
      <section data-c="galeria:grade"><div style="width:140px;height:140px;background:#ccc;font-size:56px;display:grid;place-items:center">P</div></section>
      </main></body></html>`;
    for (const tela of [CELULAR, COMPUTADOR]) {
      const ok0 = await fotosDe(limpa, tela);
      check(`fotos reais (${tela.largura} px): a página só com texto, a foto real, os ícones dos botões, o número dos passos, o pino do endereço e o grafismo de fundo passa`,
        !ok0.desenhos.length && !ok0.reservados.length && !ok0.banco.length, JSON.stringify({ d: ok0.desenhos, r: ok0.reservados }));
      const ruim0 = await fotosDe(desenhada, tela);
      const tem = (re) => ruim0.reservados.some(x => re.test(x));
      check(`fotos reais (${tela.largura} px): a ilustração da abertura, as iniciais no lugar do retrato, o ícone no lugar da foto, a moldura sem foto e a letra num quadro são apontados`,
        ruim0.desenhos.some(x => /ilustração da abertura/.test(x)) && tem(/iniciais no lugar do retrato/) && tem(/só com um ícone/) && tem(/moldura de foto sem foto/) && tem(/só com a letra "P"/),
        JSON.stringify({ d: ruim0.desenhos, r: ruim0.reservados }));
    }

    // ─── 1. Página boa: nenhum problema e nenhum aviso ──────────────────────
    const boa = { 360: await medirHtml(browser, paginaBoa(grande), CELULAR), 1440: await medirHtml(browser, paginaBoa(grande), COMPUTADOR) };
    const aBoa = QO.avaliar(boa);
    check('página boa: nenhum problema e nenhum aviso (celular e computador)', !aBoa.problemas.length && !aBoa.avisos.length && !aBoa.tetos.length,
      JSON.stringify({ p: aBoa.problemas.map(p => p.texto), a: aBoa.avisos }));
    check('página boa: as fotos, os convites e o botão na primeira dobra foram encontrados', boa[360].semFoto.fotos === 6 && boa[1440].convites.total === 6 && boa[360].convites.dobra && boa[1440].convites.dobra,
      `${boa[360].semFoto.fotos} fotos, ${boa[1440].convites.total} convites`);
    check('página boa: o foco pelo teclado aparece', boa[1440].foco && boa[1440].foco.testados >= 3 && boa[1440].foco.comFoco === boa[1440].foco.testados, JSON.stringify(boa[1440].foco));
    check('medição rápida (menos de 2 s por largura, com o teste do foco)', boa[360].duracao < 2000 && boa[1440].duracao < 2000, `${boa[360].duracao} e ${boa[1440].duracao} ms`);

    // ─── 2. Página com um problema de cada tipo ─────────────────────────────
    const ruim = { 360: await medirHtml(browser, paginaRuim(grande, pequena), CELULAR), 1440: await medirHtml(browser, paginaRuim(grande, pequena), COMPUTADOR) };
    const aRuim = QO.avaliar(ruim);
    const achar = (tipo, largura) => aRuim.problemas.find(p => p.tipo === tipo && (!largura || p.largura === largura));
    const txt = aRuim.problemas.map(p => `${p.tipo}@${p.largura}:${p.secao}`).join(' ');
    check('espaço vazio apontado na seção certa (a clínica, no celular e no computador)',
      achar('vazio', 1440) && achar('vazio', 1440).secoes.includes('clinica:manifesto') && achar('vazio', 360) && achar('vazio', 360).secoes.includes('clinica:manifesto'), txt);
    check('laterais vazias no computador apontadas nos tratamentos (conteúdo numa coluna estreita)', achar('lateral', 1440) && achar('lateral', 1440).secoes.includes('tratamentos:lista') && !achar('lateral', 360), txt);
    check('trecho sem foto apontado com as seções dele', achar('sem_foto', 1440) && achar('sem_foto', 1440).secoes.includes('momentos:lista') && achar('sem_foto', 360), txt);
    check('sem botão de agendar na primeira dobra (só links para as seções)', achar('dobra', 360) && achar('dobra', 1440), txt);
    check('convites para agendar longe no computador', achar('convites', 1440), txt);
    check('foto esticada apontada no final (arquivo de 300 px numa caixa larga), só no computador', achar('esticada', 1440) && achar('esticada', 1440).secao === 'final:cartao' && !achar('esticada', 360), txt);
    const a11y = achar('acessibilidade');
    check('acessibilidade: imagem sem texto alternativo, botão sem nome e id repetido',
      a11y && /1 imagem/.test(a11y.texto) && /1 botão/.test(a11y.texto) && /repetido/.test(a11y.texto), a11y ? a11y.texto : txt);
    const tetos = Object.fromEntries(['fluidez', 'impacto', 'identidade', 'comercial', 'funcionalidades'].map(c => [c, Math.min(...aRuim.tetos.filter(t => t.criterio === c).map(t => t.nota))]));
    check('tetos: fluidez 7, impacto 8, identidade 8, potencial comercial 8 e funcionalidades 8',
      tetos.fluidez === 7 && tetos.impacto === 8 && tetos.identidade === 8 && tetos.comercial === 8 && tetos.funcionalidades === 8, JSON.stringify(tetos));
    const avisos = aRuim.avisos.join(' | ');
    check('avisos: texto pequeno, linha longa, dois títulos principais, nível pulado e foco pouco visível',
      /Texto pequeno/.test(avisos) && /Linhas longas no computador/.test(avisos) && /2 título\(s\) principal/.test(avisos) && /h2 → h4/.test(avisos) && /Foco pouco visível/.test(avisos), avisos);
    // A foto que gruda na tela ao rolar (sticky), medida com a página rolada até o fim: conta no lugar dela (no alto da
    // seção), e não onde a rolagem a deixou
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.setContent(paginaRuim(grande, pequena), { waitUntil: 'load' });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await pausa(100);
      const bruto = await page.evaluate(QO.coletarNaPagina);
      const sec = bruto.secoes.find(x => x.rotulo === 'duvidas:');
      const f = bruto.fotos.find(x => x.secao === 'duvidas:');
      check('o que gruda na tela ao rolar (sticky) conta no lugar dele, no alto da seção', sec && f && f.t - sec.t < 250 && sec.b - f.b > 600, JSON.stringify({ sec, f }));
      await page.close();
    }

    // ─── 3. Conferência completa de um site de odontologia com estrutura própria ───
    const lead = { ...copia(fx.CLINICA), id: 'teste-qa-navegador', name: 'Clínica Teste Medições' };
    const projeto = pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name)), lead, { totalFotos: 0 }).projeto;
    const slug = 'clinica-teste-medicoes-abc123';
    lead.previa = { versao: 2, slug, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() };
    const pedido = (trat) => [['tratamentos', trat], ['clinica', 'manifesto'], ['momentos', 'cartoes'], ['agende', ''], ['localizacao', ''], ['final', 'cartao']].map(([tipo, variante]) => ({ tipo, variante }));
    lead.previa.projeto.secoes = pedido('carrossel');
    lead.previa.projeto.arte = od.estruturaDaClinica(lead, { recentes: [] });
    // O segundo site: os tratamentos em abas
    const leadAbas = { ...copia(lead), id: 'teste-qa-navegador-abas', name: 'Clínica Teste Abas' };
    const slugAbas = 'clinica-teste-abas-abc123';
    leadAbas.previa = { ...copia(lead.previa), slug: slugAbas };
    leadAbas.previa.projeto.secoes = pedido('abas');
    delete leadAbas.previa.projeto.arte;
    leadAbas.previa.projeto.arte = od.estruturaDaClinica(leadAbas, { recentes: [lead.previa.projeto.arte] });
    const modulo = (l) => (l.previa.projeto.arte.secoes.find(x => x.tipo === 'tratamentos') || {}).modulo;
    check('conferência completa: os dois sites com os tratamentos em carrossel e em abas', modulo(lead) === 'carrossel' && modulo(leadAbas) === 'abas', `${modulo(lead)} e ${modulo(leadAbas)}`);
    fs.writeFileSync(path.join(DATA_DIR, 'leads.json'), JSON.stringify([lead, leadAbas]));
    const port = 4900 + Math.floor(Math.random() * 400);
    process.env.PORT = String(port);
    const logOriginal = console.log;
    await new Promise((resolve) => {
      console.log = (...x) => { if (String(x[0] || '').includes('rodando')) resolve(); };
      require('../server');
    });
    console.log = logOriginal;
    const pasta = path.join(DATA_DIR, 'conferencia');
    const inicio = Date.now();
    const TEMPO = 420000; // o máximo da conferência da odontologia no sistema (src/previa.js)
    const conf = await qa.conferir(`http://127.0.0.1:${port}/p/${slug}`, { pasta, odonto: true, tempoMax: TEMPO });
    const duracao = Date.now() - inicio;
    console.log(`     (conferência completa em ${Math.round(duracao / 1000)} s; o máximo da odontologia é ${TEMPO / 1000} s)`);
    check('conferência completa: sem erros técnicos e dentro do tempo máximo da odontologia', conf.ok && duracao < TEMPO, `${duracao} ms; ${JSON.stringify(conf.erros)}`);
    check('conferência completa: as medições da odontologia em 360 e 1440 px, sem falha', conf.odonto && conf.odonto.medidas[360] && conf.odonto.medidas[1440] && !conf.odonto.erro,
      conf.odonto ? conf.odonto.erro : 'sem odonto');
    check('conferência completa: o site com estrutura própria passa sem problema de estrutura', conf.odonto && !conf.odonto.problemas.length,
      conf.odonto ? conf.odonto.problemas.map(p => p.texto).join(' | ') : '');
    const arquivos = fs.readdirSync(pasta);
    const folhas = arquivos.filter(a => /^celular-folha-\d\.jpg$/.test(a));
    const partes = arquivos.filter(a => /^computador-parte-\d\.jpg$/.test(a));
    check('página inteira legível: o celular em 1 ou 2 folhas e o computador em 1 a 4 partes', folhas.length >= 1 && folhas.length <= 2 && partes.length >= 1 && partes.length <= 4, arquivos.join(', '));
    let tamanhosOk = true;
    const tamanhos = [];
    for (const a of [...folhas, ...partes]) {
      const im = await Jimp.read(path.join(pasta, a));
      tamanhos.push(`${a} ${im.bitmap.width}x${im.bitmap.height}`);
      if (Math.max(im.bitmap.width, im.bitmap.height) > 1568 || im.bitmap.width * im.bitmap.height > 1150000 || im.bitmap.width < 300) tamanhosOk = false;
    }
    check('página inteira legível: cada imagem com até 1.568 px no lado maior e 1,15 megapixel', tamanhosOk, tamanhos.join('; '));
    check('página inteira legível: fora da lista de capturas do painel', !conf.capturas.some(c => /folha|parte/.test(c)) && conf.capturas.includes('celular-pagina.jpg') && conf.capturas.includes('computador-pagina.jpg'), conf.capturas.join(', '));
    const paraIA = revisao.capturasParaIA(pasta).map(c => c.arquivo);
    check('revisão: a página inteira legível no lugar das folhas reduzidas', paraIA[0] === 'celular-topo.jpg' && paraIA.includes(folhas[0]) && paraIA.includes(partes[0]) && !paraIA.includes('celular-pagina.jpg') && !paraIA.includes('computador-pagina.jpg'), paraIA.join(', '));
    check('revisão: as medições da odontologia no texto das medições', /1440 px \(odontologia\): maior espaço vazio/.test(revisao.resumoDaConferencia(conf)));
    // O que rola de lado dentro do carrossel e da lista de abas não sai da tela (a página continua sem rolagem lateral)
    const deLado = (c) => (c.avisos || []).filter(a => /saindo da tela|Texto cortado|Rolagem lateral/.test(a));
    check('carrossel: os cartões que rolam de lado dentro dele não contam como elementos saindo da tela', !deLado(conf).length && conf.tetos.mobile >= 8 && conf.tetos.fluidez >= 8,
      `${deLado(conf).join(' | ')} ${JSON.stringify(conf.tetos)}`);
    const confAbas = await qa.conferir(`http://127.0.0.1:${port}/p/${slugAbas}`, { pasta: path.join(DATA_DIR, 'conferencia-abas'), odonto: true, tempoMax: TEMPO });
    check('abas: as áreas que rolam de lado no celular não contam como elementos saindo da tela', confAbas.ok && !deLado(confAbas).length && confAbas.tetos.mobile >= 8 && confAbas.tetos.fluidez >= 8,
      `${deLado(confAbas).join(' | ')} ${JSON.stringify(confAbas.tetos)} ${JSON.stringify(confAbas.erros)}`);
  } finally {
    await browser.close();
  }
  fs.rmSync(DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
