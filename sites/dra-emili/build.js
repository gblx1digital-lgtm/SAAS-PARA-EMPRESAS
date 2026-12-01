/**
 * Gera o site na pasta dist/ a partir do conteudo.json e das fotos em fotos/.
 *   npm run build
 *
 * - Fotos: convertidas para WebP em 3 tamanhos (480, 960, 1600 px) com srcset.
 * - Gera index.html, politica-de-privacidade/, 404.html, sitemap.xml, robots.txt,
 *   favicon, imagem de compartilhamento (Open Graph) e cabeçalhos de segurança.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const opentype = require('opentype.js');
const tpl = require('./src/templates');

const ROOT = __dirname;
const DIST = path.resolve(process.env.DIST_DIR || path.join(ROOT, 'dist'));
const FOTOS = path.resolve(process.env.FOTOS_DIR || path.join(ROOT, 'fotos'));
const WIDTHS = [480, 960, 1600];

function hash(buf) { return crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8); }

function loadContent() {
  const c = JSON.parse(fs.readFileSync(process.env.CONTEUDO_FILE || path.join(ROOT, 'conteudo.json'), 'utf8'));
  const avisos = [];
  const cl = c.clinica;
  if (!/^55\d{10,11}$/.test(String(cl.whatsapp))) throw new Error('clinica.whatsapp deve ter só números, com 55 + DDD (ex.: 5547988251098).');
  if (!/^https:\/\/[^/]+$/.test(c.site.url.replace(/\/+$/, ''))) throw new Error('site.url deve ser o domínio com https://, sem caminho (ex.: https://www.exemplo.com.br).');
  if (!cl.responsavelTecnico || !cl.croResponsavel) avisos.push('Falta o responsável técnico e o CRO (obrigatórios na divulgação odontológica).');
  if (!cl.googleMapsUrl) avisos.push('Falta o link exato do Google Maps (usando busca por nome e endereço).');
  for (const k of ['cor', 'corClara', 'ink', 'texto2']) if (!/^#[0-9A-Fa-f]{6}$/.test(String((c.marca || {})[k]))) throw new Error(`marca.${k} deve ser uma cor como #8E4453.`);
  if (!c.previa && avisos.length) {
    // Site publicado de verdade não pode sair sem o CRO
    if (!cl.responsavelTecnico || !cl.croResponsavel) throw new Error('Para publicar (previa: false), preencha clinica.responsavelTecnico e clinica.croResponsavel.');
  }
  return { c, avisos };
}

/** Acha a foto pelo nome, aceitando outra extensão (fachada.jpg, fachada.png, fachada.webp...). */
function findPhoto(file) {
  const exact = path.join(FOTOS, file);
  if (fs.existsSync(exact)) return exact;
  const base = path.parse(file).name.toLowerCase();
  const found = fs.existsSync(FOTOS) && fs.readdirSync(FOTOS).find(f => path.parse(f).name.toLowerCase() === base && /\.(jpe?g|png|webp|avif|heic)$/i.test(f));
  return found ? path.join(FOTOS, found) : null;
}

async function processImages(c) {
  const wanted = new Set([c.hero.foto, c.hero.fotoSecundaria, ...c.sobre.fotos.map(f => (typeof f === 'string' ? f : f.arquivo)), ...c.galeria.fotos.map(f => f.arquivo),
    ...(c.sobre.equipe || []).map(p => p.foto)].filter(Boolean));
  const images = {};
  const faltando = [];
  fs.mkdirSync(path.join(DIST, 'img'), { recursive: true });
  for (const file of wanted) {
    const src = findPhoto(file);
    if (!src) { faltando.push(file); continue; }
    const input = fs.readFileSync(src);
    const meta = await sharp(input).rotate().metadata();
    const origW = meta.autoOrient?.width || meta.width;
    const origH = meta.autoOrient?.height || meta.height;
    const base = `${path.parse(file).name}-${hash(input)}`;
    const variants = [];
    for (const w of WIDTHS) {
      const width = Math.min(w, origW);
      if (variants.some(v => v.width === width)) continue;
      const out = `img/${base}-${width}.webp`;
      const dest = path.join(DIST, out);
      if (!fs.existsSync(dest)) await sharp(input).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(dest);
      variants.push({ width, url: `/${out}` });
    }
    const mid = variants.find(v => v.width >= 960) || variants[variants.length - 1];
    images[file] = {
      src: mid.url,
      big: variants[variants.length - 1].url,
      srcset: variants.map(v => `${v.url} ${v.width}w`).join(', '),
      width: mid.width,
      height: Math.round(mid.width * origH / origW)
    };
  }
  return { images, faltando };
}

// ─── Logo em vetor com o nome (texto convertido em curvas, não depende de fonte instalada).
// Para usar o logo oficial, troque makeLogo por um SVG enviado pelo cliente.
function loadFont(file) {
  const buf = fs.readFileSync(path.join(ROOT, 'node_modules', '@fontsource', ...file.split('/')));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}
// Converte os comandos da letra em texto de <path> (o toPathData do opentype.js 2 às vezes escreve "NaN")
function cmdsToD(cmds) {
  const f = (n) => String(Math.round(n * 100) / 100);
  let d = '';
  for (const c of cmds) {
    if (c.type === 'M' || c.type === 'L') d += c.type + f(c.x) + ' ' + f(c.y);
    else if (c.type === 'Q') d += 'Q' + f(c.x1) + ' ' + f(c.y1) + ' ' + f(c.x) + ' ' + f(c.y);
    else if (c.type === 'C') d += 'C' + f(c.x1) + ' ' + f(c.y1) + ' ' + f(c.x2) + ' ' + f(c.y2) + ' ' + f(c.x) + ' ' + f(c.y);
    else if (c.type === 'Z') d += 'Z';
  }
  return d;
}
function setText(font, str, x, y, size, tracking = 0) {
  const glyphs = [...str].map((ch) => font.charToGlyph(ch));
  const scale = size / font.unitsPerEm;
  let cx = x; const parts = []; const bb = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  glyphs.forEach((g, i) => {
    const p = g.getPath(cx, y, size);
    parts.push(cmdsToD(p.commands));
    // caixa calculada lendo os pontos (getBoundingBox/extend do opentype.js 2 alteram o cache da letra)
    for (const cmd of p.commands) for (const [kx, ky] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
      if (typeof cmd[kx] === 'number') { bb.x1 = Math.min(bb.x1, cmd[kx]); bb.x2 = Math.max(bb.x2, cmd[kx]); bb.y1 = Math.min(bb.y1, cmd[ky]); bb.y2 = Math.max(bb.y2, cmd[ky]); }
    }
    let adv = g.advanceWidth * scale;
    if (i < glyphs.length - 1) adv += font.getKerningValue(g, glyphs[i + 1]) * scale + tracking * size;
    cx += adv;
  });
  const d = parts.join('');
  if (/NaN/.test(d)) throw new Error(`Logo: desenho inválido em "${str}"`);
  return { d, bb };
}
/**
 * "Dra." em itálico na cor da marca + nome, e o subtítulo em letras espaçadas embaixo.
 * Cores e subtítulo vêm de "marca" no conteudo.json.
 */
/**
 * Contorno de dente cuja raiz direita desce e vira o pé da primeira letra ("L"), como no logo da
 * Lepper Odontologia. Coordenadas no mesmo espaço do texto (linha de base em y = 40).
 */
const DENTE_L = 'M12.6 37.2Q4.4 23 2.2 9.6Q0.8 -1.4 8.4 -3.4Q14 -4.4 17.8 -0.2Q21.8 -4.6 27.8 -3.4Q34.2 -1.8 32.2 6.4Q28.4 21.4 24.4 40H33';

function makeLogoDente(marca) {
  const serif = loadFont('fraunces/files/fraunces-latin-600-normal.woff');
  const base = 40, S = 31;
  const resto = setText(serif, marca.palavra.slice(1).toUpperCase(), 34.6, base, S, 0.03);
  const medida = setText(serif, marca.subtitulo, 0, 0, 10.2, 0.14);
  const largura = medida.bb.x2 - medida.bb.x1;
  const centro = (16 + resto.bb.x2) / 2;
  const sub = setText(serif, marca.subtitulo, centro - largura / 2, base + 16.5, 10.2, 0.14);
  const x1 = Math.min(0, sub.bb.x1) - 1.5, y1 = -6;
  const x2 = Math.max(resto.bb.x2, sub.bb.x2) + 1.5, y2 = sub.bb.y2 + 1.5;
  const vb = `${x1.toFixed(1)} ${y1.toFixed(1)} ${(x2 - x1).toFixed(1)} ${(y2 - y1).toFixed(1)}`;
  const svg = (ink, subc) => `<svg class="logo-svg" viewBox="${vb}" role="img" aria-hidden="true" focusable="false"><path d="${DENTE_L}" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path fill="${ink}" d="${resto.d}"/><path fill="${subc}" d="${sub.d}"/></svg>`;
  return { cor: svg(marca.cor, marca.cor), claro: svg('#FFFFFF', 'rgba(255,255,255,.75)') };
}

function makeLogo(nome, marca) {
  if (marca.icone === 'dente-l') return makeLogoDente(marca);
  const serif = loadFont('fraunces/files/fraunces-latin-600-normal.woff');
  const italic = loadFont('fraunces/files/fraunces-latin-600-italic.woff');
  const sans = loadFont('plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff');
  const m = String(nome).trim().match(/^(Dra?\.)\s+(.+)$/);
  const titulo = m ? m[1] : '';
  const resto = m ? m[2] : String(nome).trim();
  const S = 34, base = 34;
  const t = titulo ? setText(italic, titulo, 0, base, S, -0.01) : null;
  const n = setText(serif, resto, t ? t.bb.x2 + S * 0.26 : 0, base, S, -0.012);
  const x0 = t ? t.bb.x1 : n.bb.x1;
  const sub = setText(sans, marca.subtitulo || 'ODONTOLOGIA', x0 + 1, base + 17, 8.4, 0.3);
  const x1 = Math.min(x0, sub.bb.x1) - 1, y1 = Math.min(n.bb.y1, t ? t.bb.y1 : Infinity) - 1;
  const x2 = Math.max(n.bb.x2, sub.bb.x2) + 1, y2 = sub.bb.y2 + 1;
  const vb = `${x1.toFixed(1)} ${y1.toFixed(1)} ${(x2 - x1).toFixed(1)} ${(y2 - y1).toFixed(1)}`;
  const svg = (ink, acento, subc) => `<svg class="logo-svg" viewBox="${vb}" role="img" aria-hidden="true" focusable="false">${t ? `<path fill="${acento}" d="${t.d}"/>` : ''}<path fill="${ink}" d="${n.d}"/><path fill="${subc}" d="${sub.d}"/></svg>`;
  return { cor: svg(marca.ink, marca.cor, marca.texto2), claro: svg('#FFFFFF', marca.corClara, 'rgba(255,255,255,.7)') };
}

async function brandAssets(c, images) {
  const marca = c.marca;
  // Favicon (SVG) e ícone para celular (PNG): inicial do nome em branco sobre a cor da marca
  const serif = loadFont('fraunces/files/fraunces-latin-600-normal.woff');
  let svg;
  if (marca.icone === 'dente-l') {
    // o mesmo dente do logo, em branco
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="${marca.cor}"/><path transform="translate(9.4 7.2) scale(0.62)" d="${DENTE_L}" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  } else {
    const ini = setText(serif, marca.inicial || c.clinica.nome.replace(/^Dra?\.\s*/, '')[0], 0, 0, 26);
    const dx = 20 - (ini.bb.x1 + ini.bb.x2) / 2, dy = 20 - (ini.bb.y1 + ini.bb.y2) / 2;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="${marca.cor}"/><path transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)})" fill="#FFFFFF" d="${ini.d}"/></svg>`;
  }
  fs.writeFileSync(path.join(DIST, 'favicon.svg'), svg);
  await sharp(Buffer.from(svg)).resize(180, 180).png().toFile(path.join(DIST, 'apple-touch-icon.png'));

  // Imagem de compartilhamento 1200×630: foto principal + faixa com nome e o que faz
  const W = 1200, H = 630;
  const e = c.clinica.endereco;
  const texto = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect x="0" y="${H - 210}" width="${W}" height="210" fill="#FFFFFF"/>
    <rect x="0" y="${H - 210}" width="12" height="210" fill="${marca.cor}"/>
    <text x="64" y="${H - 122}" font-family="DejaVu Serif, Georgia, serif" font-size="56" font-weight="700" fill="${marca.ink}">${tpl.esc(c.clinica.nome)}</text>
    <text x="64" y="${H - 62}" font-family="DejaVu Sans, sans-serif" font-size="29" fill="${marca.texto2}">${tpl.esc(`${marca.chamadaOg || c.clinica.segmento} · ${e.bairro ? `${e.bairro}, ` : ''}${e.cidade} - ${e.uf}`)}</text>
  </svg>`);
  const hero = c.hero.foto ? findPhoto(c.hero.foto) : null;
  const fundo = hero
    ? sharp(hero).rotate().resize(W, H, { fit: 'cover', position: 'attention' })
    : sharp({ create: { width: W, height: H, channels: 3, background: marca.fundo || '#FBF5F2' } });
  const og = await fundo.composite([{ input: texto, top: 0, left: 0 }]).jpeg({ quality: 82 }).toBuffer();
  const ogName = `og-${hash(og)}.jpg`;
  fs.writeFileSync(path.join(DIST, ogName), og);
  return ogName;
}

function copyStatic() {
  const fonts = path.join(DIST, 'fonts');
  fs.mkdirSync(fonts, { recursive: true });
  const fsrc = path.join(ROOT, 'node_modules', '@fontsource', 'plus-jakarta-sans', 'files');
  for (const w of [400, 500, 600, 700]) fs.copyFileSync(path.join(fsrc, `plus-jakarta-sans-latin-${w}-normal.woff2`), path.join(fonts, `jakarta-${w}.woff2`));
  const fr = path.join(ROOT, 'node_modules', '@fontsource', 'fraunces', 'files');
  fs.copyFileSync(path.join(fr, 'fraunces-latin-600-normal.woff2'), path.join(fonts, 'fraunces-600.woff2'));
  fs.copyFileSync(path.join(fr, 'fraunces-latin-600-italic.woff2'), path.join(fonts, 'fraunces-600-italic.woff2'));
  const out = {};
  for (const [name, ext] of [['styles', 'css'], ['main', 'js']]) {
    const buf = fs.readFileSync(path.join(ROOT, 'src', `${name}.${ext}`));
    out[ext] = `${name}-${hash(buf)}.${ext}`;
    fs.writeFileSync(path.join(DIST, out[ext]), buf);
  }
  return out;
}

function seoFiles(c) {
  const url = c.site.url.replace(/\/+$/, '');
  const hoje = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${url}/</loc><lastmod>${hoje}</lastmod><priority>1.0</priority></url>
  <url><loc>${url}/politica-de-privacidade/</loc><lastmod>${hoje}</lastmod><priority>0.2</priority></url>
</urlset>
`);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), c.previa
    ? '# Prévia: o site ainda não deve aparecer no Google\nUser-agent: *\nDisallow: /\n'
    : `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`);
}

function headers(c) {
  // Cabeçalhos de segurança (Netlify e Cloudflare Pages leem o arquivo _headers)
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com",
    "font-src 'self'",
    "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
    'frame-src https://www.google.com https://maps.google.com',
    "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'"
  ].join('; ');
  fs.writeFileSync(path.join(DIST, '_headers'), `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Frame-Options: DENY
${c.previa ? '  X-Robots-Tag: noindex, nofollow\n' : ''}
/img/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/*.css
  Cache-Control: public, max-age=31536000, immutable
/*.js
  Cache-Control: public, max-age=31536000, immutable
`);
}

async function main() {
  const { c, avisos } = loadContent();
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  const { images, faltando } = await processImages(c);
  const og = await brandAssets(c, images);
  const files = copyStatic();
  const assets = { images, og, css: files.css, js: files.js, logo: makeLogo(c.clinica.nome, c.marca) };

  fs.writeFileSync(path.join(DIST, 'index.html'), tpl.home(c, assets));
  fs.mkdirSync(path.join(DIST, 'politica-de-privacidade'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'politica-de-privacidade', 'index.html'), tpl.privacidade(c, assets));
  fs.writeFileSync(path.join(DIST, '404.html'), tpl.naoEncontrada(c, assets));
  seoFiles(c);
  headers(c);

  console.log(`✅ Site gerado em dist/ (${c.previa ? 'PRÉVIA: fora do Google' : 'versão final'})`);
  console.log(`   Fotos otimizadas: ${Object.keys(images).length}`);
  if (faltando.length) console.log(`   ⚠️  Fotos ainda não enviadas (aparecem como espaço reservado): ${faltando.join(', ')}`);
  for (const a of avisos) console.log(`   ⚠️  ${a}`);
}

main().catch(e => { console.error('❌', e.message); process.exitCode = 1; });
