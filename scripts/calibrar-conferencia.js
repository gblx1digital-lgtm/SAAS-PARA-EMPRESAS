#!/usr/bin/env node
/**
 * Calibração da conferência no navegador (src/site/qa.js e src/site/qa-uso.js): roda a conferência inteira nos sites de
 * teste do motor novo (as 12 clínicas, as 8 barbearias e as 8 pizzarias do acervo dos testes, com fotos tiradas do
 * banco de imagens ilustrativas nos tamanhos de verdade) e mostra o que ela mediu em cada um: o tempo, os testes que
 * falharam, os tetos, o desempenho e a fluidez no celular lento, o que some no celular, os textos e a demonstração.
 * Os sites de teste são bons: um limite que pune quase todos está apertado demais para o servidor.
 *
 *   node scripts/calibrar-conferencia.js                 todos os sites
 *   node scripts/calibrar-conferencia.js --so a,b        só os sites com esses ids (ou partes do id)
 *   --json <arquivo>                                     grava o resultado de cada site num arquivo
 *   --capturas <pasta>                                   guarda as capturas de cada site nessa pasta
 *
 * Tudo roda aqui (o sistema sobe neste processo, numa pasta temporária), sem IA e sem WhatsApp.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const arg = (nome) => { const i = process.argv.indexOf(nome); return i > 0 ? process.argv[i + 1] : ''; };
const SO = arg('--so').split(',').map(s => s.trim()).filter(Boolean);
const JSON_SAIDA = arg('--json');
const CAPTURAS = arg('--capturas');
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'calibrar-conferencia-'));
const PORTA = 5950 + Math.floor(Math.random() * 40);
Object.assign(process.env, { NODE_ENV: 'test', ANTHROPIC_API_KEY: '', DATA_DIR: PASTA, PORT: String(PORTA), ADMIN_PASSWORD: 'calibrar-senha-local', WHATSAPP_FAKE: '1' });
delete process.env.QA_FALSO;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_') || k === 'GOOGLE_PLACES_API_KEY' || k === 'PREVIA_URL') delete process.env[k];

const qa = require('../src/site/qa');
if (!qa.caminhoChromium()) { console.log('Sem o Chromium: defina CHROMIUM_PATH.'); process.exit(1); }
const CL = require('../test/fixtures/criativo-casos');
const BB = require('../test/fixtures/criativo-casos-barbearia');
const PZ = require('../test/fixtures/criativo-casos-pizzaria');

const SITES = [
  ...CL.CASOS.map(c => ({ nicho: 'odontologia', id: `clinica-${c.id}`, ...CL.leadDe(c) })),
  ...BB.CASOS.map(c => ({ nicho: 'barbearia', id: `barbearia-${c.id}`, ...BB.leadDe(c) })),
  ...PZ.CASOS.map(c => ({ nicho: 'pizzaria', id: `pizzaria-${c.id}`, ...PZ.leadDe(c) }))
].filter(s => !SO.length || SO.some(x => s.id.includes(x)));

/**
 * Fotos de mentira nos tamanhos de verdade (480, 800 e 1200 px de largura), do banco de imagens ilustrativas, na
 * proporção que a ficha da foto diz (a página escolhe as peças e o tamanho do arquivo por ela: uma foto em pé servida
 * deitada aparecia esticada só na calibração). O brilho de cada foto (luz, que decide o véu sob o texto da abertura) é
 * medido na foto de mentira pelo mesmo código das fotos do Google (src/site/fotos-worker.js), como no sistema: com o
 * brilho da ficha, o véu era o de outra foto e o contraste do título saía errado só na calibração.
 */
async function fotosFalsas() {
  const puppeteer = require('puppeteer-core');
  const dir = path.join(RAIZ, 'src', 'site', 'ilustrativas', 'odontologia');
  const banco = fs.readdirSync(dir).filter(a => a.endsWith('-og.jpg')).sort();
  const browser = await puppeteer.launch({ executablePath: qa.caminhoChromium(), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
  const cache = new Map();
  const jpeg = async (nome, w, prop) => {
    const chave = `${nome}-${w}-${prop}`;
    if (cache.has(chave)) return cache.get(chave);
    await page.setViewport({ width: w, height: Math.round(w / prop) });
    const b64 = fs.readFileSync(path.join(dir, nome)).toString('base64');
    await page.setContent(`<body style="margin:0"><img id="i" src="data:image/jpeg;base64,${b64}" style="display:block;width:100vw;height:100vh;object-fit:cover"></body>`);
    await page.waitForFunction(() => document.getElementById('i').complete);
    const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 82 }));
    cache.set(chave, buf);
    return buf;
  };
  const { Worker } = require('worker_threads');
  const medir = (itens, pasta) => new Promise((resolve, reject) => {
    const w = new Worker(path.join(RAIZ, 'src', 'site', 'fotos-worker.js'), { workerData: { itens, pasta, larguras: [], miniatura: 0 } });
    w.once('message', (r) => (Array.isArray(r) ? resolve(r) : reject(new Error((r && r.erro) || 'worker'))));
    w.once('error', reject);
  });
  let n = 0;
  for (const s of SITES) {
    const fotos = s.lead.previa.fotos || [];
    const pasta = path.join(PASTA, 'previas', s.lead.previa.slug, 'fotos');
    fs.mkdirSync(pasta, { recursive: true });
    for (let k = 0; k < fotos.length; k++) {
      const nome = banco[(n++ * 5) % banco.length];
      const f = fotos[k] || {};
      const prop = f.w > 0 && f.h > 0 ? Math.round(f.w / f.h * 1000) / 1000 : 1.5;
      for (const w of [480, 800, 1200]) fs.writeFileSync(path.join(pasta, `${k}-${w}.jpg`), await jpeg(nome, w, prop));
    }
    if (fotos.length) {
      const medidas = await medir(fotos.map((_, k) => ({ origem: path.join(pasta, `${k}-1200.jpg`), k })), path.join(PASTA, 'medir-luz'));
      for (const r of medidas) if (fotos[r.k] && typeof r.luz === 'number') fotos[r.k].luz = r.luz;
    }
  }
  await browser.close();
}

async function subir() {
  await fotosFalsas();
  fs.writeFileSync(path.join(PASTA, 'leads.json'), JSON.stringify(SITES.map(s => s.lead)));
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORTA}/p/${SITES[0].slug}`, { headers: qa.cabecalhos() })).status === 200) return; } catch (e) { /* ainda subindo */ }
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('o sistema não subiu');
}

const seg = (ms) => `${Math.round(ms / 100) / 10}s`;
function resumo(s, c) {
  const u = c.uso || {};
  const car = u.carregamento || {};
  const rol = u.rolagem || {};
  const rv = rol.revelacao || {};
  const tetos = Object.entries(c.tetos || {}).filter(([, v]) => v < 10).map(([k, v]) => `${k} ${v}`).join(', ') || 'nenhum';
  const falhos = (c.testes || []).filter(t => !t.ok).map(t => `${t.nome} (${t.largura}): ${t.detalhe}`);
  console.log(`\n${s.id} — ${seg(c.duracaoMs)} — ${c.ok ? 'sem erro' : `ERROS: ${c.erros.join(' | ')}`}`);
  console.log(`  tetos: ${tetos}`);
  for (const [k, m] of Object.entries(c.motivosTeto || {})) console.log(`    ${k}: ${m.join(' / ')}`);
  console.log(`  testes: ${(c.testes || []).length} (${(c.testes || []).filter(t => t.naoSeAplica).length} não se aplicam)${falhos.length ? ` FALHARAM: ${falhos.join(' | ')}` : ''}`);
  console.log(`  carregamento: LCP ${car.lcpMs} ms, FCP ${car.fcpMs} ms, CLS ${car.cls}, TBT ${car.tbtMs} ms, peso ${car.pesoKb} KB, fim ${car.carregamentoMs} ms, grandes ${(car.grandes || []).length}${car.capaSobDemanda ? ', CAPA LAZY' : ''} → desempenho ${u.desempenho ? `${u.desempenho.nota} (${u.desempenho.nivel})` : '-'}`);
  console.log(`  rolagem: ${rol.quadros} quadros em ${rol.duracaoMs} ms, atrasados ${rol.atrasados} (${rol.quadros ? Math.round(rol.atrasados / rol.quadros * 100) : 0}%), maior ${rol.maiorQuadroMs} ms, típico ${rol.quadroTipicoMs} ms, CLS ${rol.clsRolagem}, longas ${rol.tarefasLongas} (${rol.bloqueioMs} ms); revelação ${rv.medidos}/${rv.blocos} média ${rv.mediaMs} ms maior ${rv.maiorMs} ms nunca ${rv.nunca}; sem demanda ${rol.semDemanda}`);
  console.log(`  animações: ${(u.animacoes || []).map(a => `${a.nome} ${a.duracaoMs}ms${a.infinita ? ' ∞' : ''} ${a.area}`).join('; ') || 'nenhuma'}; reduzido: ${((u.reduzido || {}).animacoes || []).map(a => a.nome).join('; ') || 'nada rodando'}`);
  console.log(`  menu: ${JSON.stringify(u.menu || null)}; botão: ${JSON.stringify(u.botao || null)}`);
  console.log(`  escondidos no celular: ${(c.escondidos || []).join('; ') || 'nada'}`);
  const t = c.textos || {};
  console.log(`  textos: suspeitos ${(t.suspeitos || []).length}${(t.suspeitos || []).length ? ` [${t.suspeitos.join(' | ')}]` : ''}; nome ${t.nome ? t.nome.vezes : '-'}x; cidade ${t.cidade ? t.cidade.vezes : '-'}x; repetidas ${(t.repetidas || []).length}; genéricas ${(t.genericas || []).join(', ') || '-'}; longos ${(t.longos || []).map(x => `${x.texto} (${x.linhas})`).join('; ') || '-'}`);
  console.log(`  tempos: ${Object.entries(c.tempos || {}).map(([k, v]) => `${k} ${seg(v)}`).join(", ")}`);
  console.log(`  demonstração: ${c.demonstracao && c.demonstracao.ok ? 'ok' : `FALTA ${((c.demonstracao || {}).falta || []).join('; ')}`}; telas ${(c.telas || []).join(', ')}; capturas ${(c.capturas || []).length}; seções ${(c.secoes || []).length}`);
}

(async () => {
  const inicio = Date.now();
  await subir();
  const saida = [];
  for (const s of SITES) {
    const pasta = CAPTURAS ? path.join(CAPTURAS, s.id) : path.join(PASTA, 'conferencias', s.id);
    if (CAPTURAS) fs.rmSync(pasta, { recursive: true, force: true });
    const c = await qa.conferir(`http://127.0.0.1:${PORTA}/p/${s.slug}`, { pasta, odonto: s.nicho, assinatura: { nome: s.lead.name }, lead: s.lead });
    resumo(s, c);
    saida.push({ id: s.id, nicho: s.nicho, tempos: c.tempos, ok: c.ok, erros: c.erros, avisos: c.avisos, tetos: c.tetos, motivosTeto: c.motivosTeto, testes: c.testes, uso: c.uso, escondidos: c.escondidos, textos: c.textos && { ...c.textos, secoes: undefined }, demonstracao: c.demonstracao, telas: c.telas, duracaoMs: c.duracaoMs });
  }
  if (JSON_SAIDA) fs.writeFileSync(JSON_SAIDA, JSON.stringify(saida, null, 1));
  const tempos = saida.map(x => x.duracaoMs).sort((a, b) => a - b);
  console.log(`\n${saida.length} sites em ${seg(Date.now() - inicio)}; conferência: menor ${seg(tempos[0])}, mediana ${seg(tempos[Math.floor(tempos.length / 2)])}, maior ${seg(tempos[tempos.length - 1])}`);
  const conta = (f) => saida.filter(f).length;
  console.log(`com erro: ${conta(x => !x.ok)}; desempenho < 10: ${conta(x => x.tetos.desempenho < 10)}; fluidez < 10: ${conta(x => x.tetos.fluidez < 10)}; animações < 10: ${conta(x => x.tetos.animacoes < 10)}; mobile < 10: ${conta(x => x.tetos.mobile < 10)}; funcionalidades < 10: ${conta(x => x.tetos.funcionalidades < 10)}`);
  fs.rmSync(PASTA, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error(e); fs.rmSync(PASTA, { recursive: true, force: true }); process.exit(1); });
