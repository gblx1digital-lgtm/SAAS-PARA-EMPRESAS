/**
 * Testes do banco de imagens ilustrativas da odontologia (src/site/ilustrativas.js e src/site/ilustrativas/odontologia/),
 * sem internet e sem IA:
 * - o catálogo e os arquivos: existem, formato de verdade (WebP e JPEG), medidas, peso de cada largura e do total,
 *   nenhuma sobra na pasta e textos alternativos dentro das regras da odontologia (CFO);
 * - quem pode aparecer em cada lugar (profissional nunca no topo, criança só em infantil e familiar, estética só objetos);
 * - a escolha: a mesma clínica sempre com as mesmas fotos, clínicas diferentes com fotos diferentes, sem repetir foto
 *   nem a mesma sessão na página e sem foto quase igual às reais;
 * - as guardas (banco nunca na equipe, na estrutura nem como resultado) e a rota /p/arquivos/od/ (lista fechada).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ilustrativas-'));

const il = require('../src/site/ilustrativas');
const pj = require('../src/site/projeto');
const T = require('../src/site/odontologia-tratamentos');
const { distancia } = require('../src/site/barbearia');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra ? ` → ${extra}` : ''}`); }
}

/** Largura e altura de um WebP (VP8, VP8L ou VP8X) ou de um JPEG (marcador SOF). */
function medidas(buf) {
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const tipo = buf.toString('ascii', 12, 16);
    if (tipo === 'VP8X') return { formato: 'webp', w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (tipo === 'VP8 ') return { formato: 'webp', w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (tipo === 'VP8L') { const b = buf.readUInt32LE(21); return { formato: 'webp', w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
    return null;
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { formato: 'jpeg', h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

// ─── 1. Catálogo e arquivos ───────────────────────────────────────────────────
const cat = il.catalogo();
check('o catálogo carrega e passa na validação', Boolean(cat && cat.fotos.length >= 30), cat ? cat.fotos.length : 'null');
const LIMITE = { 480: 45e3, 800: 110e3, 1200: 220e3, 1920: 380e3, og: 160e3 };
const nomesDoCatalogo = new Set();
let total = 0;
const problemas = [];
for (const f of cat.fotos) {
  for (const [w, nome] of Object.entries(f.arquivos)) {
    nomesDoCatalogo.add(nome);
    const buf = fs.readFileSync(path.join(il.PASTA, nome));
    total += buf.length;
    const m = medidas(buf);
    if (!m) { problemas.push(`${nome}: formato`); continue; }
    if (w === 'og') {
      if (m.formato !== 'jpeg' || m.w !== 1200 || m.h !== 630) problemas.push(`${nome}: prévia do link ${m.formato} ${m.w}x${m.h}`);
    } else {
      const largura = Math.min(Number(w), f.w);
      if (m.formato !== 'webp' || m.w !== largura || Math.abs(m.h - Math.round(largura * f.h / f.w)) > 1) problemas.push(`${nome}: ${m.formato} ${m.w}x${m.h}`);
    }
    if (buf.length > LIMITE[w]) problemas.push(`${nome}: ${Math.round(buf.length / 1024)} KB`);
  }
  // Foto em pé nunca ocupa a tela inteira (topo imersivo e faixa final só com foto deitada)
  if (f.h > f.w && (f.arquivos['1920'] || f.usos.includes('final'))) problemas.push(`${f.id}: em pé com 1920 ou final`);
  if ((f.usos.includes('topo') || f.usos.includes('final')) && !f.arquivos.og) problemas.push(`${f.id}: sem prévia do link`);
}
check('arquivos: WebP e JPEG de verdade, nas medidas e no peso de cada largura', problemas.length === 0, problemas.slice(0, 6).join('; '));
check('o banco inteiro cabe em 10,5 MB', total <= 10.5 * 1048576, `${(total / 1048576).toFixed(2)} MB`);
const naPasta = fs.readdirSync(il.PASTA).filter(n => n !== 'catalogo.json');
check('nenhum arquivo sobrando na pasta (todos estão no catálogo)', naPasta.length === nomesDoCatalogo.size && naPasta.every(n => nomesDoCatalogo.has(n)), naPasta.filter(n => !nomesDoCatalogo.has(n)).join(', '));
check('cada foto tem a origem registrada (página do Pexels, data) e a licença no catálogo', cat.fotos.every(f => /^https:\/\/www\.pexels\.com\/photo\//.test(f.pagina) && /^\d{4}-\d{2}-\d{2}$/.test(f.baixadaEm || '')) && /pexels\.com/.test(cat.licenca));
// Descrição genérica da cena: nada que sugira o dentista, a equipe ou o consultório desta clínica, nem resultado
const altsRuins = cat.fotos.filter(f => pj.regrasOdontoQuebradas(f.alt).length || /dentista|doutor|\bdra?\b|equipe|noss[oa]s?\b|resultado|antes e depois/i.test(f.alt.normalize('NFD').replace(/[̀-ͯ]/g, '')));
check('textos alternativos neutros (sem dentista, equipe, "nosso", resultado e dentro das regras do CFO)', altsRuins.length === 0, altsRuins.map(f => `${f.id}: ${f.alt}`).join('; '));
check('profissional nunca no topo, na clínica ou na faixa final (só em "experiência")', cat.fotos.filter(f => f.pessoas.startsWith('profissional')).every(f => f.usos.every(u => u === 'experiencia')));
check('criança só nas identidades infantil e familiar', cat.fotos.filter(f => f.pessoas === 'paciente-crianca').every(f => f.identidades.every(i => ['infantil', 'familiar'].includes(i))));
check('fotos de tratamento: nenhuma pessoa ou só as mãos', cat.fotos.filter(f => f.usos.includes('tratamento')).every(f => ['nenhuma', 'maos'].includes(f.pessoas)));
check('cada identidade tem pelo menos 3 fotos de topo', ['sofisticada', 'moderna', 'familiar', 'especializada', 'multidisciplinar', 'altopadrao', 'infantil'].every(idt => cat.fotos.filter(f => f.usos.includes('topo') && f.identidades.includes(idt)).length >= 3));
check('cada tema de foto dos tratamentos tem pelo menos 2 fotos', [...new Set([...T.TRATAMENTOS, T.PADRAO].map(t => t.foto))].every(tema => cat.fotos.filter(f => f.tema === tema && f.usos.includes('tratamento')).length >= 2));
check('todo tratamento tem grupo e tema de foto conhecidos', [...T.TRATAMENTOS, T.PADRAO].every(t => T.GRUPOS[t.grupo] && il.CADEIA[t.foto]));
check('estética usa a escala de cor (nunca pessoas)', T.TRATAMENTOS.filter(t => il.ESTETICOS.includes(t.id)).every(t => ['escala', 'sala'].includes(t.foto)));

// ─── 2. Rota: só a lista fechada ──────────────────────────────────────────────
const umNome = cat.fotos[0].arquivos['480'];
check('arquivo(): devolve o arquivo do catálogo com o tipo certo', (() => { const a = il.arquivo(umNome); return a && a.tipo === 'image/webp' && fs.existsSync(a.caminho); })());
check('arquivo(): a prévia do link é JPEG', il.arquivo(cat.fotos.find(f => f.arquivos.og).arquivos.og).tipo === 'image/jpeg');
check('arquivo(): recusa ../, o catálogo, nomes inventados e caminhos', ['../catalogo.json', 'catalogo.json', `../${umNome}`, `x/${umNome}`, umNome.replace(/[0-9a-f]{8}/, '00000000'), '', null, 42].every(n => il.arquivo(n) === null));

// ─── 3. Guardas ───────────────────────────────────────────────────────────────
for (const papel of il.PROIBIDOS) {
  let erro = null;
  try { il.exigirPapel(papel); } catch (e) { erro = e; }
  check(`banco nunca em "${papel}" (erro)`, Boolean(erro));
}
check('lugar desconhecido também é erro', (() => { try { il.exigirPapel('qualquer'); return false; } catch (e) { return true; } })());
check('lugares permitidos passam', ['topo', 'sobre', 'experiencia', 'final', 'tratamento', 'extra'].every(p => { try { il.exigirPapel(p); return true; } catch (e) { return false; } }));
check('o selo diz "Imagem ilustrativa"', il.selo() === '<span class="od-aviso-ilus">Imagem ilustrativa</span>');
const imgHtml = il.img({ odBanco: (a) => `/p/arquivos/od/${a}` }, cat.fotos[0], { sizes: '50vw' });
check('<img> do banco: srcset com as larguras, medidas, texto alternativo e a marca data-ilustrativa', /src="\/p\/arquivos\/od\/[^"]+-800\.webp"/.test(imgHtml) && /480w/.test(imgHtml) && /width="800" height="\d+"/.test(imgHtml) && imgHtml.includes(`data-ilustrativa="${cat.fotos[0].id}"`) && imgHtml.includes('loading="lazy"'));
check('disponível só com a rota do banco (prévia, .zip e agendamento da demonstração; as páginas oficiais /s não usam)', il.disponivel({ odBanco: () => '' }) && !il.disponivel({ foto: () => '' }) && !il.disponivel(null));

// ─── 4. Escolha ───────────────────────────────────────────────────────────────
const IDTS = { sofisticada: ['arco', 'editorial'], moderna: ['dividida', 'imersiva'], familiar: ['organica', 'dividida'], especializada: ['editorial', 'dividida'], multidisciplinar: ['mosaico', 'editorial'], altopadrao: ['imersiva', 'arco'], infantil: ['organica', 'dividida'] };
const TRATS = ['avaliacao', 'limpeza', 'clareamento', 'facetas', 'implantes', 'ortodontia', 'canal', 'gengiva', 'infantil', 'estetica', 'protese', 'urgencia']
  .map(id => { const t = T.TRATAMENTOS.find(x => x.id === id); return { id, tema: t.foto }; });
const pedido = (i, idt, extra = {}) => ({
  chave: `lead-${i}`, idt, pessoa: i % 4 === 0, topo: i % 2 ? IDTS[idt] : [...IDTS[idt]].reverse(), extrasTopo: IDTS[idt][0] === 'mosaico' ? 2 : 0,
  sobre: i % 4 !== 0, experiencia: true, final: true, tratamentos: TRATS.slice(0, 4 + (i % 9)), ...extra
});
const erros = [];
const topos = {};
let semTopo = 0;
const PESSOAS_TOPO = il.PAPEIS.topo;
for (let i = 0; i < 50; i++) {
  for (const idt of Object.keys(IDTS)) {
    const q = pedido(i, idt);
    const r = il.escolher(q);
    const igual = il.escolher(q);
    if (JSON.stringify(r) !== JSON.stringify(igual)) erros.push(`${q.chave}/${idt}: não é determinística`);
    if (!r.topo) { semTopo++; continue; }
    (topos[idt] = topos[idt] || new Set()).add(r.topo.id);
    const todas = [r.topo, ...r.extras, r.sobre, r.experiencia, r.final, ...r.tratamentos].filter(Boolean);
    if (new Set(todas).size !== todas.length) erros.push(`${q.chave}/${idt}: foto repetida`);
    const series = todas.filter(f => f.serie).map(f => f.serie);
    if (new Set(series).size !== series.length) erros.push(`${q.chave}/${idt}: mesma sessão duas vezes`);
    for (let a = 0; a < todas.length; a++) for (let b = a + 1; b < todas.length; b++) if (distancia(todas[a].dh, todas[b].dh) <= 10) erros.push(`${q.chave}/${idt}: quase iguais ${todas[a].id} ${todas[b].id}`);
    if (!PESSOAS_TOPO.includes(r.topo.pessoas) || !r.topo.usos.includes('topo') || !r.topo.identidades.includes(idt)) erros.push(`${q.chave}/${idt}: topo ${r.topo.id}`);
    if (r.comp === 'imersiva' && !(r.topo.w > r.topo.h && r.topo.luz <= il.LUZ_IMERSIVA)) erros.push(`${q.chave}/${idt}: tela cheia com ${r.topo.id}`);
    if (r.final && !(r.final.w > r.final.h)) erros.push(`${q.chave}/${idt}: final em pé`);
    if (r.sobre && !il.PAPEIS.sobre.includes(r.sobre.pessoas)) erros.push(`${q.chave}/${idt}: clínica com ${r.sobre.id}`);
    if (q.pessoa && todas.some(f => f.pessoas.startsWith('profissional'))) erros.push(`${q.chave}/${idt}: profissional com o nome de um dentista`);
    if (!['infantil', 'familiar'].includes(idt) && todas.some(f => f.pessoas === 'paciente-crianca')) erros.push(`${q.chave}/${idt}: criança`);
    q.tratamentos.forEach((t, k) => {
      const f = r.tratamentos[k];
      if (!f) return;
      if (!f.usos.includes('tratamento') || !['nenhuma', 'maos'].includes(f.pessoas)) erros.push(`${q.chave}: ${t.id} com ${f.id}`);
      if (il.ESTETICOS.includes(t.id) && f.pessoas !== 'nenhuma') erros.push(`${q.chave}: estética ${t.id} com ${f.id}`);
      if (!(f.tratamentos || []).includes(t.id) && !il.CADEIA[t.tema].includes(f.tema)) erros.push(`${q.chave}: ${t.id} (${t.tema}) com ${f.id}`);
    });
    if (r.tratamentos.filter(Boolean).length < Math.min(q.tratamentos.length, 4)) erros.push(`${q.chave}/${idt}: poucos tratamentos com foto`);
  }
}
check('50 clínicas × 7 identidades: escolha determinística e dentro das regras', erros.length === 0, `${erros.length}: ${erros.slice(0, 5).join(' | ')}`);
check('toda clínica recebe uma foto de topo', semTopo === 0, semTopo);
check('clínicas da mesma identidade recebem topos variados (3 ou mais por identidade)', Object.values(topos).every(s => s.size >= 3), Object.entries(topos).map(([k, s]) => `${k}:${s.size}`).join(' '));
const base = il.escolher(pedido(3, 'moderna'));
const semEla = il.escolher(pedido(3, 'moderna', { evitar: [base.topo.dh] }));
check('foto quase igual a uma real da página não entra', semEla.topo && semEla.topo.id !== base.topo.id && distancia(semEla.topo.dh, base.topo.dh) > 10);
check('sem pedir topo (a abertura já tem foto real), nenhuma foto de topo', il.escolher(pedido(5, 'moderna', { topo: [] })).topo === null);
const altos = Object.keys(IDTS).map(idt => il.escolher({ chave: 'x', idt, topo: ['imersiva'] })).filter(r => r.topo);
check('tela cheia: só foto deitada e escura o bastante', altos.every(r => r.topo.w > r.topo.h && r.topo.luz <= il.LUZ_IMERSIVA));
const estetica = il.escolher({ chave: 'y', idt: 'moderna', tratamentos: ['clareamento', 'facetas', 'estetica', 'harmonizacao'].map(id => ({ id, tema: T.TRATAMENTOS.find(t => t.id === id).foto })) });
check('estética: só objetos (sem mãos e sem pessoas); faltando foto, fica sem (o cartão mostra o ícone)', estetica.tratamentos.every(f => !f || f.pessoas === 'nenhuma') && estetica.tratamentos.filter(Boolean).length >= 3);
const comNome = il.escolher({ chave: 'z', idt: 'familiar', pessoa: true, experiencia: true, sobre: true });
check('com o nome de um dentista: nenhuma foto de profissional na experiência', comNome.experiencia && !comNome.experiencia.pessoas.startsWith('profissional'));
const uns = new Set();
for (let i = 0; i < 40; i++) uns.add(il.escolher({ chave: `k${i}`, idt: 'moderna', tratamentos: [{ id: 'implantes', tema: 'modelo' }] }).tratamentos[0].id);
check('o mesmo tratamento varia de foto entre clínicas', uns.size >= 2, [...uns].join(','));
{
  // Clínica em faixa (de ponta a ponta, só na estrutura própria): a foto com o arquivo de 1920 px, sem deixar o final sem foto
  let largas = 0, total = 0, finalSumiu = 0;
  for (let i = 0; i < 30; i++) for (const idt of ['acolhedora', 'familiar', 'moderna']) {
    const q = { chave: `f${i}`, idt, sobre: true, sobreDeitada: true, final: true, experiencia: true, poupar: true };
    const r = il.escolher(q);
    const sem = il.escolher({ ...q, sobreDeitada: false });
    if (!r.sobre) continue;
    total++;
    if (r.sobre.arquivos['1920']) largas++;
    if (!r.final && sem.final) finalSumiu++;
  }
  check('clínica em faixa: a foto com 1920 px (e o final continua com foto)', total > 0 && largas / total >= 0.9 && finalSumiu === 0, `${largas}/${total}, final sem foto ${finalSumiu}`);
}
check('créditos do .zip: licença e a página de cada foto', (() => { const l = il.creditos([cat.fotos[0], cat.fotos[1]]); return l.join('\n').includes('licença') && l.join('\n').includes(cat.fotos[1].pagina) && l.join('\n').includes('Imagem ilustrativa'); })());
check('usadas(): acha os arquivos do banco num HTML, sem repetir e sem inventar', (() => { const n2 = cat.fotos[1].arquivos['800']; const u = il.usadas(`<img src="assets/ilustrativas/${umNome}"><img srcset="x/${n2} 800w, x/${umNome} 480w"> sala-1-abcdef12-480.webp`); return u.length === 2 && u[0] === umNome && u[1] === n2; })());

// ─── 5. Sem catálogo: o banco some (o site volta à composição sem foto) ───────
il._usar(null);
check('sem catálogo: nada é escolhido e a rota não serve nada', il.escolher(pedido(1, 'moderna')).topo === null && il.arquivo(umNome) === null && !il.disponivel({ odBanco: () => '' }));
il._usar({ versao: 1, fotos: [{ id: 'errado' }] });
check('catálogo inválido: banco desligado', il.catalogo() === null);
il._usar(undefined);
check('de volta ao catálogo verdadeiro', Boolean(il.catalogo()));

// ─── 6. Rota no servidor ──────────────────────────────────────────────────────
async function servidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ilustrativas-srv-'));
  fs.writeFileSync(path.join(dataDir, 'leads.json'), '[]');
  const port = 5600 + Math.floor(Math.random() * 300);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('RAILWAY_')) delete env[k];
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...env, PORT: String(port), DATA_DIR: dataDir, NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', ANTHROPIC_API_KEY: '', WHATSAPP_FAKE: '1', QA_FALSO: '1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let saida = '';
  app.stderr.on('data', d => { saida += String(d); });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`o servidor não subiu: ${saida.slice(-300)}`)), 20000);
      app.stdout.on('data', d => { saida += String(d); if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
      app.on('exit', c => { clearTimeout(t); reject(new Error(`servidor saiu (${c}): ${saida.slice(-300)}`)); });
    });
    const B = `http://127.0.0.1:${port}`;
    let r = await fetch(`${B}/p/arquivos/od/${umNome}`);
    const buf = Buffer.from(await r.arrayBuffer());
    check('rota: serve a foto do banco (WebP) com a política de segurança das prévias', r.status === 200 && /image\/webp/.test(r.headers.get('content-type')) && medidas(buf) && /img-src 'self' data:/.test(r.headers.get('content-security-policy') || ''), r.status);
    const og = cat.fotos.find(f => f.arquivos.og).arquivos.og;
    r = await fetch(`${B}/p/arquivos/od/${og}`);
    check('rota: a prévia do link sai como JPEG', r.status === 200 && /image\/jpeg/.test(r.headers.get('content-type')));
    for (const ruim of ['catalogo.json', '..%2Fcatalogo.json', `..%2F..%2Fodontologia.js`, umNome.replace(/[0-9a-f]{8}/, '00000000'), `${umNome}%00`]) {
      r = await fetch(`${B}/p/arquivos/od/${ruim}`);
      check(`rota: recusa ${ruim}`, r.status === 404, r.status);
    }
    r = await fetch(`${B}/p/arquivos/v2/site.css`);
    check('rota: os arquivos comuns continuam (site.css)', r.status === 200);
  } finally {
    if (app.exitCode === null) await new Promise(res => { app.once('exit', res); app.kill(); });
  }
}

servidor().catch(e => { falhas++; console.log(`FALHA servidor → ${e.message}`); }).finally(() => {
  console.log(`\n${ok} ok, ${falhas} falha(s)`);
  process.exit(falhas ? 1 : 0);
});
