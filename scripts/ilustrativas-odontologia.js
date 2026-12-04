/**
 * Prepara o banco de imagens ilustrativas da odontologia (uma vez, fora do app; o servidor nunca carrega este arquivo).
 *
 *   node scripts/ilustrativas-odontologia.js --origem <pasta com as fotos baixadas> [--baixar]
 *
 * - Lê a curadoria em scripts/ilustrativas-odontologia.lista.json (cada foto foi conferida uma a uma).
 * - As fotos originais ficam na pasta --origem com o nome <tema>-<numero do Pexels>.jpg. Com --baixar, as que
 *   faltam são baixadas do endereço de imagens do Pexels (2400 px de largura).
 * - Gera em src/site/ilustrativas/odontologia/ os WebP nas larguras de cada uso (tratamento: 480 e 800;
 *   experiência e clínica: até 1200; topo e final: até 1920, mais um JPEG 1200 x 630 para a prévia do link,
 *   com o selo "Imagem ilustrativa" gravado na imagem) e o catalogo.json.
 * - Brilho (luz) e assinatura (dh) saem do próprio fotos-worker.js do site, como nas fotos do Google.
 * - Os nomes levam um hash do conteúdo (cache longo). Arquivos que sobraram de uma versão anterior são apagados.
 *
 * Precisa do sharp (vem junto com as dependências do projeto). Licença do Pexels: uso livre, inclusive comercial,
 * sem atribuição obrigatória; não sugerir que as pessoas das fotos recomendam a clínica.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');

let sharp;
try { sharp = require('sharp'); } catch (e) {
  console.error('Este script precisa do sharp (npm install). ' + (e && e.message));
  process.exit(1);
}

const RAIZ = path.join(__dirname, '..');
const LISTA = path.join(__dirname, 'ilustrativas-odontologia.lista.json');
const SAIDA = path.join(RAIZ, 'src', 'site', 'ilustrativas', 'odontologia');
const WORKER = path.join(RAIZ, 'src', 'site', 'fotos-worker.js');
const VERSAO = 'od-2'; // muda quando as regras de preparo mudam (força nomes novos)
const USOS = ['topo', 'final', 'sobre', 'experiencia', 'tratamento'];
const PESSOAS = ['nenhuma', 'maos', 'paciente-adulto', 'paciente-crianca', 'profissional-costas', 'profissional-mascara'];
const IDENTIDADES = ['sofisticada', 'moderna', 'familiar', 'especializada', 'multidisciplinar', 'altopadrao', 'infantil'];
const FOCOS = { centro: [0.5, 0.5], topo: [0.5, 0.22], baixo: [0.5, 0.78], esquerda: [0.25, 0.5], direita: [0.75, 0.5] };

function argumento(nome) {
  const i = process.argv.indexOf(nome);
  return i > 0 ? process.argv[i + 1] : null;
}

/**
 * Larguras de cada foto, pelo maior uso permitido. Foto em pé nunca ocupa a tela inteira (topo em tela cheia e
 * faixa final só usam fotos deitadas), então para em 1200.
 */
function larguras(usos, emPe) {
  if ((usos.includes('topo') || usos.includes('final')) && !emPe) return [480, 800, 1200, 1920];
  if (usos.includes('topo') || usos.includes('experiencia') || usos.includes('sobre')) return [480, 800, 1200];
  return [480, 800];
}

function validar(f) {
  const erro = (m) => { throw new Error(`foto ${f.pexels}: ${m}`); };
  if (!Number.isInteger(f.pexels) || f.pexels <= 0) erro('número do Pexels inválido');
  if (!/^[a-z]+$/.test(f.tema || '') || /foto|agendar|exemplo|avalia/.test(f.tema)) erro('tema inválido');
  if (!PESSOAS.includes(f.pessoas)) erro('pessoas inválido');
  if (!Array.isArray(f.usos) || !f.usos.length || f.usos.some(u => !USOS.includes(u))) erro('usos inválidos');
  if (!Array.isArray(f.identidades) || !f.identidades.length || f.identidades.some(u => !IDENTIDADES.includes(u))) erro('identidades inválidas');
  if (!FOCOS[f.foco]) erro('foco inválido');
  if (!/^https:\/\/www\.pexels\.com\/photo\/[a-z0-9-]+-\d+\/$/.test(f.pagina || '') || !f.pagina.endsWith(`-${f.pexels}/`)) erro('página do Pexels inválida');
  if (!f.alt || f.alt.length < 12 || f.alt.length > 120) erro('texto alternativo');
}

async function baixar(f, destino) {
  const url = `https://images.pexels.com/photos/${f.pexels}/pexels-photo-${f.pexels}.jpeg?auto=compress&cs=tinysrgb&w=2400`;
  const r = await fetch(url);
  if (!r.ok || !/^image\/jpeg/.test(r.headers.get('content-type') || '')) throw new Error(`foto ${f.pexels}: download falhou (${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 15e6) throw new Error(`foto ${f.pexels}: arquivo grande demais`);
  fs.writeFileSync(destino, buf);
}

/** Recorte (frações da foto), depois de virar pela orientação gravada. */
async function base(origem, recorte) {
  let img = sharp(origem, { failOn: 'error' }).rotate();
  const meta = await sharp(await img.clone().toBuffer()).metadata();
  if (recorte) {
    const left = Math.round(recorte.x * meta.width), top = Math.round(recorte.y * meta.height);
    img = img.extract({ left, top, width: Math.min(meta.width - left, Math.round(recorte.w * meta.width)), height: Math.min(meta.height - top, Math.round(recorte.h * meta.height)) });
  }
  return img.toColourspace('srgb').jpeg({ quality: 94, chromaSubsampling: '4:4:4' }).toBuffer();
}

/** Prévia do link (WhatsApp e redes): 1200 x 630, recorte pelo foco, com o selo gravado no canto. */
async function og(buf, foco) {
  const meta = await sharp(buf).metadata();
  const alvo = 1200 / 630;
  let w = meta.width, h = Math.round(meta.width / alvo);
  if (h > meta.height) { h = meta.height; w = Math.round(h * alvo); }
  const [fx, fy] = FOCOS[foco];
  const left = Math.max(0, Math.min(meta.width - w, Math.round(fx * meta.width - w / 2)));
  const top = Math.max(0, Math.min(meta.height - h, Math.round(fy * meta.height - h / 2)));
  const selo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="336" height="58"><rect width="336" height="58" rx="29" fill="#000" fill-opacity=".66"/><text x="168" y="38" text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, sans-serif" font-size="26" fill="#fff">Imagem ilustrativa</text></svg>`);
  return sharp(buf).extract({ left, top, width: w, height: h }).resize(1200, 630)
    .composite([{ input: selo, left: 32, top: 630 - 58 - 30 }])
    .jpeg({ quality: 80, mozjpeg: true }).toBuffer();
}

/** Brilho e assinatura pelo mesmo código das fotos do Google (fotos-worker.js), sem gravar nada além de uma pasta temporária. */
function medir(itens, pasta) {
  return new Promise((resolve, reject) => {
    const w = new Worker(WORKER, { workerData: { itens, pasta, larguras: [], miniatura: 0 } });
    w.once('message', (r) => (Array.isArray(r) ? resolve(r) : reject(new Error(r && r.erro || 'worker'))));
    w.once('error', reject);
  });
}

(async () => {
  const origem = argumento('--origem');
  if (!origem) { console.error('Use: node scripts/ilustrativas-odontologia.js --origem <pasta> [--baixar]'); process.exit(1); }
  const lista = JSON.parse(fs.readFileSync(LISTA, 'utf8'));
  const vistos = new Set();
  for (const f of lista.fotos) { validar(f); if (vistos.has(f.pexels)) throw new Error(`foto ${f.pexels} repetida`); vistos.add(f.pexels); }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ilustrativas-'));
  fs.mkdirSync(SAIDA, { recursive: true });
  const fotos = [];
  const gravados = new Set(['catalogo.json']);
  const itensMedir = [];
  for (const f of lista.fotos) {
    const arq = path.join(origem, `${f.tema}-${f.pexels}.jpg`);
    if (!fs.existsSync(arq)) {
      if (!process.argv.includes('--baixar')) throw new Error(`falta ${arq} (use --baixar)`);
      await baixar(f, arq);
    }
    const bruto = fs.readFileSync(arq);
    const buf = await base(bruto, f.recorte);
    const meta = await sharp(buf).metadata();
    const hash = crypto.createHash('sha1').update(bruto).update(JSON.stringify({ recorte: f.recorte || null, foco: f.foco })).update(VERSAO).digest('hex').slice(0, 8);
    const prefixo = `${f.tema}-${f.pexels}-${hash}`;
    const arquivos = {};
    if (meta.height > meta.width && f.usos.includes('final')) throw new Error(`foto ${f.pexels}: foto em pé não serve para a faixa final`);
    for (const larg of larguras(f.usos, meta.height > meta.width)) {
      const nome = `${prefixo}-${larg}.webp`;
      const out = await sharp(buf).resize({ width: Math.min(larg, meta.width) })
        .webp({ quality: larg >= 1920 ? 64 : 70, effort: 6, smartSubsample: true }).toBuffer();
      fs.writeFileSync(path.join(SAIDA, nome), out);
      gravados.add(nome);
      arquivos[larg] = nome;
    }
    if (f.usos.includes('topo') || f.usos.includes('final')) {
      const nome = `${prefixo}-og.jpg`;
      fs.writeFileSync(path.join(SAIDA, nome), await og(buf, f.foco));
      gravados.add(nome);
      arquivos.og = nome;
    }
    const k = `${f.tema}-${f.pexels}`;
    const tmpArq = path.join(tmp, `${k}.jpg`);
    fs.writeFileSync(tmpArq, buf);
    itensMedir.push({ origem: tmpArq, k });
    fotos.push({
      id: k, pexels: f.pexels, pagina: f.pagina, autor: f.autor || '', baixadaEm: lista.baixadaEm,
      tema: f.tema, pessoas: f.pessoas, usos: f.usos, identidades: f.identidades, tom: f.tom, foco: f.foco,
      ...(f.serie ? { serie: f.serie } : {}), ...(f.tratamentos ? { tratamentos: f.tratamentos } : {}),
      alt: f.alt, w: meta.width, h: meta.height, arquivos
    });
    process.stdout.write(`${k} ${Object.keys(arquivos).join(',')}\n`);
  }
  const medidas = await medir(itensMedir, path.join(tmp, 'medidas'));
  for (const m of medidas) {
    if (m.erro) throw new Error(`${m.k}: ${m.erro}`);
    const f = fotos.find(x => x.id === m.k);
    f.luz = m.luz;
    f.dh = m.dh;
    const k = Math.max(0, Math.min(1, (m.luz - 0.3) / 0.5));
    f.veu = k > 0 ? Math.ceil(3 * k) : 0;
  }
  fotos.sort((a, b) => a.id.localeCompare(b.id));
  const catalogo = { versao: 1, fonte: 'Pexels', licenca: 'https://www.pexels.com/pt-br/licenca/', fotos };
  fs.writeFileSync(path.join(SAIDA, 'catalogo.json'), JSON.stringify(catalogo, null, 1) + '\n');
  // Sobras de versões anteriores
  for (const nome of fs.readdirSync(SAIDA)) if (!gravados.has(nome)) fs.unlinkSync(path.join(SAIDA, nome));
  fs.rmSync(tmp, { recursive: true, force: true });
  let total = 0;
  for (const nome of gravados) total += fs.statSync(path.join(SAIDA, nome)).size;
  console.log(`${fotos.length} fotos, ${gravados.size} arquivos, ${(total / 1048576).toFixed(2)} MB`);
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
