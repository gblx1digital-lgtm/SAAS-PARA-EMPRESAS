#!/usr/bin/env node
/**
 * Calibração da comparação entre sites (src/site/criativo/semelhanca.js): mede a semelhança entre os sites de hoje
 * de cada nicho e entre os sites do motor novo (as clínicas, as barbearias e as pizzarias do acervo dos testes), e
 * mostra onde ficam os limites.
 * - Os pares de hoje do mesmo nicho (o que você acha parecido) precisam passar do limite;
 * - os pares do motor novo do mesmo nicho (uma direção por empresa) precisam ficar abaixo dele;
 * - os pares de nichos diferentes mostram o que é "diferente o bastante" com a base visual de hoje. No motor novo, os
 *   acervos repetem de propósito algumas direções com a mesma primeira dobra nos 3 nichos (para cada peça aparecer em
 *   cada nicho): esses pares passam do limite, e é o certo (no sistema, a comparação olha os últimos 20 sites de todos
 *   os nichos e corrige o site novo).
 * O sistema é montado aqui (com fotos de mentira, tiradas do banco de imagens ilustrativas), numa pasta temporária,
 * e cada site é medido em 360 e 1440 px, como na conferência.
 *
 *   node scripts/calibrar-semelhanca.js                   com os sites de teste (os de hoje e os do motor novo)
 *   node scripts/calibrar-semelhanca.js --dados <pasta>   com os sites de uma pasta de dados (DATA_DIR), montados
 *                                                         aqui; os vencidos sem as fotos entram sem a imagem da abertura
 *   --json <arquivo>                                      grava as assinaturas e os pares num arquivo
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const arg = (nome) => { const i = process.argv.indexOf(nome); return i > 0 ? process.argv[i + 1] : ''; };
const DADOS = arg('--dados');
const JSON_SAIDA = arg('--json');
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'calibrar-'));
const PORTA = 5800 + Math.floor(Math.random() * 150);
// O sistema roda aqui mesmo (a medição usa a marca da conferência, que só vale no mesmo processo), sem IA, sem
// WhatsApp e sem a conferência de verdade
Object.assign(process.env, { NODE_ENV: 'test', ANTHROPIC_API_KEY: '', DATA_DIR: PASTA, PORT: String(PORTA), ADMIN_PASSWORD: 'calibrar-senha-local', QA_FALSO: '1', WHATSAPP_FAKE: '1' });
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_') || k === 'GOOGLE_PLACES_API_KEY' || k === 'PREVIA_URL') delete process.env[k];

const pj = require('../src/site/projeto');
const temas = require('../src/site/temas');
const D = require('../src/site/criativo/dna');
const S = require('../src/site/criativo/semelhanca');
const QA = require('../src/site/qa-assinatura');
const copia = (o) => JSON.parse(JSON.stringify(o));
const futuro = () => new Date(Date.now() + 20 * 86400000).toISOString();

// ─── Os sites ─────────────────────────────────────────────────────────────────
function fotosDe(n, w = 1600, h = 1067) {
  return Array.from({ length: n }, (_, k) => ({ i: k, name: `places/x/photos/F${k + 1}`, autor: `Autor ${k % 3}`, daEmpresa: k % 2 === 0, w: k % 2 ? 1200 : w, h: k % 2 ? 1600 : h, luz: [0.2, 0.55, 0.85][k % 3], dh: '' }));
}
const USOS = ['galeria', 'sobre', 'galeria', 'galeria', 'galeria', 'galeria'];
function leadDeHoje(base, projeto, { slug, nome, abertura, v, totalFotos, fontes, paleta, estilo }) {
  const p = copia(projeto);
  p.direcao.abertura = abertura;
  if (fontes) p.direcao.fontes = fontes;
  if (paleta) p.direcao.paleta = paleta;
  if (estilo) p.direcao.estilo = estilo;
  p.direcao.capa = totalFotos ? 1 : 0;
  p.direcao.fotos = Array.from({ length: totalFotos }, (_, k) => ({ n: k + 1, uso: USOS[k % USOS.length], alt: `Foto ${k + 1}` }));
  p.secoes = (p.secoes || []).map((s, i) => (pj.SECOES[s.tipo] ? { ...s, variante: pj.SECOES[s.tipo][(i + v) % pj.SECOES[s.tipo].length] } : s));
  const l = copia(base);
  const conf = pj.conferir(JSON.parse(JSON.stringify(p).split(base.name).join(nome)), { ...l, name: nome }, { totalFotos });
  l.id = `calibrar-${slug}`;
  l.name = nome;
  const fotos = fotosDe(totalFotos);
  l.photos = fotos.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  l.previa = { versao: 2, slug, projeto: conf.projeto, fotos, criadaEm: new Date().toISOString(), expiraEm: futuro() };
  return l;
}

function sitesDeTeste() {
  const fx = require('../test/fixtures/sites');
  const sites = [];
  const pares = Object.keys(temas.PARES);
  const paletas = Object.keys(temas.PALETAS);
  const NOMES_PZ = ['Pizzaria Forno Bom', 'Cantina Dom Vito', 'Pizzaria Bella Massa', 'Forneria São Jorge', 'Pizzaria Lenha Viva'];
  pj.ABERTURAS.forEach((abertura, i) => {
    sites.push({ grupo: 'hoje', nicho: 'pizzaria', lead: leadDeHoje(fx.PIZZARIA, fx.PROJETO_PIZZARIA, { slug: `pz-${abertura}`, nome: NOMES_PZ[i], abertura, v: i, totalFotos: abertura === 'tipografica' ? 0 : 5, fontes: pares[(i * 3) % pares.length], paleta: paletas[(i * 5) % paletas.length] }) });
  });
  const NOMES_BB = ['Barbearia Navalha de Ouro', 'Barbearia do Centro', 'Studio Corte Fino', 'Barbearia Dom Pedro', 'Barbearia Bigode Grosso'];
  const ident = ['luxo', 'contemporanea', 'classica', 'urbana', 'minimalista'];
  pj.ABERTURAS.forEach((abertura, i) => {
    sites.push({ grupo: 'hoje', nicho: 'barbearia', lead: leadDeHoje(fx.BARBEARIA, fx.PROJETO_BARBEARIA, { slug: `bb-${abertura}`, nome: NOMES_BB[i], abertura, v: i, totalFotos: abertura === 'tipografica' ? 0 : 5, estilo: `${ident[i]}: barbearia de bairro.`, paleta: paletas[(i * 7 + 3) % paletas.length] }) });
  });
  // Odontologia de hoje: com a estrutura própria (a última versão) e as antigas (sem estrutura)
  for (const c of require('../test/fixtures/odontologia-arte.json').casos.filter(x => !x.rotulo.startsWith('oficial/'))) {
    const lead = copia(c.lead);
    lead.id = `calibrar-arte-${c.rotulo}`;
    lead.previa.slug = `od-arte-${c.rotulo}`.replace(/[^a-z0-9-]/g, '-');
    lead.previa.expiraEm = futuro();
    sites.push({ grupo: 'hoje', nicho: 'odontologia', sub: 'estrutura', lead });
  }
  for (const c of require('../test/fixtures/odontologia-antiga.json').casos.filter(x => !x.rotulo.startsWith('oficial/') && !x.rotulo.endsWith('tipografica-0'))) {
    const lead = copia(c.lead);
    lead.id = `calibrar-antiga-${c.rotulo}`;
    lead.previa.slug = `od-antiga-${c.rotulo}`.replace(/[^a-z0-9-]/g, '-');
    lead.previa.expiraEm = futuro();
    sites.push({ grupo: 'hoje', nicho: 'odontologia', sub: 'antiga', lead });
  }
  // O motor novo: uma clínica, uma barbearia e uma pizzaria por direção (os acervos dos testes)
  for (const [nicho, arquivo] of [['odontologia', 'criativo-casos'], ['barbearia', 'criativo-casos-barbearia'], ['pizzaria', 'criativo-casos-pizzaria']]) {
    const casos = require(`../test/fixtures/${arquivo}`);
    for (const c of casos.CASOS) {
      const { lead } = casos.leadDe(c);
      lead.previa.expiraEm = futuro();
      sites.push({ grupo: 'novo', nicho, lead });
    }
  }
  return sites;
}

function sitesDaPasta(pasta) {
  const leads = JSON.parse(fs.readFileSync(path.join(pasta, 'leads.json'), 'utf8'));
  return leads.filter(l => l.previa && l.previa.versao === 2 && l.previa.projeto).map((l) => {
    const lead = copia(l);
    const origem = path.join(pasta, 'previas', l.previa.slug, 'fotos');
    const temFotos = fs.existsSync(origem) && !l.previa.arquivosApagados;
    if (temFotos) {
      const destino = path.join(PASTA, 'previas', l.previa.slug, 'fotos');
      fs.mkdirSync(destino, { recursive: true });
      for (const a of fs.readdirSync(origem)) fs.copyFileSync(path.join(origem, a), path.join(destino, a));
    }
    lead.previa.expiraEm = futuro();
    delete lead.previa.desativadaEm;
    return { grupo: D.criativoDe(lead.previa.projeto) ? 'novo' : 'hoje', nicho: lead.segment, lead, semImagem: !temFotos, comFotos: temFotos };
  });
}

// ─── Fotos de mentira (do banco de imagens ilustrativas, em JPEG) ─────────────
async function fotosFalsas(sites) {
  const puppeteer = require('puppeteer-core');
  const exe = require('../src/site/qa').caminhoChromium();
  const dir = path.join(RAIZ, 'src', 'site', 'ilustrativas', 'odontologia');
  const banco = fs.readdirSync(dir).filter(a => a.endsWith('-800.webp')).sort();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  const jpeg = new Map();
  const jpegDe = async (nome) => {
    if (jpeg.has(nome)) return jpeg.get(nome);
    const b64 = fs.readFileSync(path.join(dir, nome)).toString('base64');
    await page.setContent(`<body style="margin:0"><img id="i" src="data:image/webp;base64,${b64}" style="display:block;width:100vw;height:100vh;object-fit:cover"></body>`);
    await page.waitForFunction(() => document.getElementById('i').complete);
    const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 80 }));
    jpeg.set(nome, buf);
    return buf;
  };
  let n = 0;
  for (const s of sites) {
    if (s.comFotos) continue;
    const fotos = s.lead.previa.fotos || [];
    if (!fotos.length) continue;
    const pasta = path.join(PASTA, 'previas', s.lead.previa.slug, 'fotos');
    fs.mkdirSync(pasta, { recursive: true });
    for (let k = 0; k < fotos.length; k++) {
      const buf = await jpegDe(banco[(n++ * 7) % banco.length]);
      for (const w of [480, 800, 1200]) fs.writeFileSync(path.join(pasta, `${k}-${w}.jpg`), buf);
    }
  }
  await browser.close();
}

// ─── O sistema no ar ──────────────────────────────────────────────────────────
async function subir(porta) {
  require('../server.js');
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${porta}/`, { redirect: 'manual' }); if (r.status) return; } catch (e) { /* ainda subindo */ }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('o sistema não subiu');
}

// ─── Números ─────────────────────────────────────────────────────────────────
const quantil = (v, q) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))] : null; };
const f2 = (x) => (x === null || x === undefined ? '  -  ' : x.toFixed(2));
function linha(nome, pares) {
  const t = pares.map(p => p.r.total); const d = pares.map(p => p.r.dobra);
  const acima = pares.filter(p => S.parecidoDemais(p.r)).length;
  return `${nome.padEnd(34)} ${String(pares.length).padStart(4)}  total ${f2(quantil(t, 0))} ${f2(quantil(t, 0.1))} ${f2(quantil(t, 0.5))} ${f2(quantil(t, 0.9))} ${f2(quantil(t, 1))}  dobra ${f2(quantil(d, 0.1))} ${f2(quantil(d, 0.5))} ${f2(quantil(d, 1))}  parecidos ${acima}/${pares.length}`;
}

(async () => {
  const sites = DADOS ? sitesDaPasta(DADOS) : sitesDeTeste();
  fs.writeFileSync(path.join(PASTA, 'leads.json'), JSON.stringify(sites.map(s => s.lead)));
  console.log(`${sites.length} sites (${sites.filter(s => s.grupo === 'hoje').length} de hoje, ${sites.filter(s => s.grupo === 'novo').length} do motor novo). Preparando as fotos...`);
  await fotosFalsas(sites);
  const porta = PORTA;
  await subir(porta);
  try {
    const t0 = Date.now();
    const r = await QA.assinaturas(sites.map(s => ({ url: `http://127.0.0.1:${porta}/p/${s.lead.previa.slug}`, nome: s.lead.name })), { tempoMax: 30 * 60000 });
    console.log(`Medidos em ${Math.round((Date.now() - t0) / 1000)} s.`);
    r.forEach((x, i) => {
      sites[i].assinatura = x.assinatura || null;
      if (x.erro) console.log(`  sem assinatura: ${sites[i].lead.previa.slug} (${x.erro})`);
      if (sites[i].semImagem && x.assinatura) for (const w of ['360', '1440']) if (x.assinatura[w]) delete x.assinatura[w].i;
    });
    const ok = sites.filter(s => s.assinatura);
    const pares = [];
    for (let i = 0; i < ok.length; i++) {
      for (let j = i + 1; j < ok.length; j++) {
        const a = ok[i]; const b = ok[j];
        const res = S.comparar(a.assinatura, b.assinatura, { dnaA: D.criativoDe(a.lead.previa.projeto), dnaB: D.criativoDe(b.lead.previa.projeto) });
        pares.push({ a, b, r: res });
      }
    }
    const grupo = (p) => {
      const g = [p.a.grupo, p.b.grupo].sort().join(' × ');
      return `${g}, ${p.a.nicho === p.b.nicho ? `mesmo nicho (${p.a.nicho})` : 'nichos diferentes'}`;
    };
    const grupos = new Map();
    for (const p of pares) { const k = grupo(p); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); }
    console.log(`\nLimites de agora: total ${S.LIMITES.total}, primeira dobra ${S.LIMITES.dobra}.`);
    console.log(`${'grupo'.padEnd(34)} pares  total (mín, 10%, mediana, 90%, máx)  dobra (10%, mediana, máx)`);
    for (const [k, v] of [...grupos.entries()].sort()) console.log(linha(k, v));
    const sub = (s) => (s.sub ? `/${s.sub}` : '');
    const hojeOd = pares.filter(p => p.a.grupo === 'hoje' && p.b.grupo === 'hoje' && p.a.nicho === p.b.nicho && p.a.nicho === 'odontologia');
    for (const tipo of ['estrutura', 'antiga']) {
      const v = hojeOd.filter(p => p.a.sub === tipo && p.b.sub === tipo);
      if (v.length) console.log(linha(`  odontologia hoje (${tipo})`, v));
    }
    // Partes, em média, por grupo
    console.log('\nPartes (médias): desenho, sequência, direção, imagem, títulos');
    for (const [k, v] of [...grupos.entries()].sort()) {
      const m = (c) => { const x = v.map(p => p.r.partes[c]).filter(y => y !== null); return x.length ? x.reduce((s, y) => s + y, 0) / x.length : null; };
      console.log(`${k.padEnd(34)} ${['desenho', 'sequencia', 'direcao', 'imagem', 'titulos'].map(c => f2(m(c))).join('  ')}`);
    }
    // Os pares do motor novo mais parecidos e os de hoje menos parecidos (o que decide os limites)
    const novos = pares.filter(p => p.a.grupo === 'novo' && p.b.grupo === 'novo').sort((x, y) => y.r.total - x.r.total);
    console.log('\nMotor novo, os 6 pares mais parecidos:');
    for (const p of novos.slice(0, 6)) console.log(`  ${f2(p.r.total)} (dobra ${f2(p.r.dobra)}) ${p.a.lead.previa.slug} × ${p.b.lead.previa.slug}: ${p.r.iguais.join(', ')}`);
    const hojeMesmo = pares.filter(p => p.a.grupo === 'hoje' && p.b.grupo === 'hoje' && p.a.nicho === p.b.nicho).sort((x, y) => x.r.total - y.r.total);
    console.log('\nHoje (mesmo nicho), os 8 pares menos parecidos:');
    for (const p of hojeMesmo.slice(0, 8)) console.log(`  ${f2(p.r.total)} (dobra ${f2(p.r.dobra)}) ${p.a.lead.previa.slug}${sub(p.a)} × ${p.b.lead.previa.slug}${sub(p.b)}`);
    // Sugestão: o limite que separa os dois grupos (o maior do motor novo no mesmo nicho e 90% dos de hoje do mesmo
    // nicho)
    const novosMesmo = novos.filter(p => p.a.nicho === p.b.nicho);
    const maxNovo = novosMesmo.length ? novosMesmo[0].r.total : 0;
    const p10Hoje = quantil(hojeMesmo.map(p => p.r.total), 0.1);
    const maxDobraNovo = Math.max(0, ...novosMesmo.map(p => p.r.dobra));
    const p10DobraHoje = quantil(hojeMesmo.map(p => p.r.dobra), 0.1);
    console.log(`\nSugestão: total entre ${f2(maxNovo)} (o maior do motor novo no mesmo nicho) e ${f2(p10Hoje)} (90% dos de hoje do mesmo nicho acima); dobra entre ${f2(maxDobraNovo)} e ${f2(p10DobraHoje)}.`);
    if (JSON_SAIDA) {
      fs.writeFileSync(JSON_SAIDA, JSON.stringify({ sites: ok.map(s => ({ slug: s.lead.previa.slug, grupo: s.grupo, nicho: s.nicho, sub: s.sub || '', assinatura: s.assinatura })), pares: pares.map(p => ({ a: p.a.lead.previa.slug, b: p.b.lead.previa.slug, ...p.r })) }, null, 1));
      console.log(`Gravado em ${JSON_SAIDA}.`);
    }
  } finally {
    fs.rmSync(PASTA, { recursive: true, force: true });
  }
  process.exit(0);
})().catch((e) => { console.error(e); fs.rmSync(PASTA, { recursive: true, force: true }); process.exit(1); });
