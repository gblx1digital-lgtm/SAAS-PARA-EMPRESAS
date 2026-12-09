/**
 * Preparo das fotos autorizadas pela empresa (enviadas pela GBL, pelo dono ou importadas do Perfil da Empresa no Google
 * com a permissão do dono), com o sharp (libvips: o trabalho pesado roda fora da thread principal, sem travar o servidor).
 * As fotos do Google nunca passam por aqui: a regra do Google não permite guardar nem processar as fotos.
 *
 * - Confere a foto antes de abrir: o formato pelos primeiros bytes (JPEG, PNG ou WebP; a foto em HEIC do iPhone é
 *   recusada com a dica de como mandar em JPEG), o tamanho do arquivo e as medidas pelo cabeçalho (lado menor de 600 px
 *   ou mais, até 50 megapixels, sem animação).
 * - Gira a foto pela orientação da câmera e grava arquivos novos, sem os metadados da original (EXIF, GPS, aparelho, data;
 *   as cores vão para sRGB). O sharp só copia metadados quando pedido, e aqui nunca é pedido.
 * - Arquivos (na pasta da empresa, 600): WebP em 480, 800, 1200 e 1600 px de largura, sem aumentar a foto (a foto mais
 *   estreita que 1600 px ganha também a própria largura; os sites usam o WebP com srcset no próprio <img>); um JPEG de
 *   1200 px para a prévia do link (WhatsApp) e um JPEG de até 768 px para a IA analisar. O fundo transparente (logotipo
 *   em PNG) fica no WebP; nos JPEG, branco.
 * - Medidas (numa cópia de até 1024 px): nitidez (variância do laplaciano), luz (média, pontos escuros e estourados), a
 *   assinatura de fotos quase iguais (dHash + cor média: o mesmo formato das outras fotos do sistema), as cores principais
 *   e, para cada lado (esquerda, direita, topo e base), a luz e a calma (pouca textura: onde um texto cabe sem cobrir nada).
 */
const fsp = require('fs').promises;
const path = require('path');
const sharp = require('sharp');
const { formatoPelosBytes } = require('./agenda/fotos-consultorio');

sharp.cache(false);     // nada de imagens guardadas na memória entre um preparo e outro
sharp.concurrency(2);   // o preparo não toma o processador inteiro do servidor

const LARGURAS = [480, 800, 1200, 1600];
const MAX_BYTES = 20 * 1024 * 1024;
const LADO_MIN = 600;
const MAX_PIXELS = 50e6;
const LARGURA_LINK = 1200;
const LADO_IA = 768;
const LADO_MEDIDAS = 1024;
const TIPOS = { 'image/jpeg': 'jpeg', 'image/jpg': 'jpeg', 'image/pjpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
const DICA_IPHONE = 'No iPhone, as fotos saem em HEIC: mande em JPEG (Ajustes › Câmera › Formatos › "Mais compatível") ou exporte como JPEG antes de enviar.';
const ILEGIVEL = 'Não deu para ler esta foto. Envie a foto original em JPEG, PNG ou WebP.';
// Limites das medidas técnicas (na cópia de até 1024 px)
const NITIDEZ_BAIXA = 25;      // variância do laplaciano: abaixo disso, a foto parece desfocada
const LUZ_ESCURA = 0.12;
const ESTOURADA = 0.4;         // parte da foto quase branca

function erro(status, message) { return Object.assign(new Error(message), { status }); }

/** O formato pelos primeiros bytes: 'jpeg', 'png', 'webp', 'heic', 'avif' ou ''. */
function formatoDe(buf) {
  if (Buffer.isBuffer(buf) && buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return Buffer.isBuffer(buf) ? formatoPelosBytes(buf) : '';
}

/**
 * Confere a foto enviada (buf: os bytes; tipo: o Content-Type informado) antes de abrir. Devolve o formato ('jpeg',
 * 'png' ou 'webp') ou lança o erro com o status da resposta (400, 413 ou 415) e uma mensagem clara.
 */
function conferir(buf, tipo) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw erro(400, 'Escolha a foto.');
  if (buf.length > MAX_BYTES) throw erro(413, 'A foto passa de 20 MB. Envie uma versão menor.');
  const informado = String(tipo || '').split(';')[0].trim().toLowerCase();
  const real = formatoDe(buf);
  if (real === 'heic' || /^image\/hei[cf]/.test(informado)) throw erro(415, `Foto em HEIC não é aceita. ${DICA_IPHONE}`);
  const esperado = TIPOS[informado];
  if (!esperado) throw erro(415, 'Envie a foto em JPEG, PNG ou WebP.');
  if (real !== esperado) throw erro(415, 'O conteúdo do arquivo não é de uma foto JPEG, PNG ou WebP. Envie a foto original.');
  return real;
}

/** As larguras a gravar: as de sempre até a largura da foto, mais a própria largura quando a foto é mais estreita. */
function largurasPara(w) {
  const l = LARGURAS.filter(x => x <= w);
  if (w < LARGURAS[LARGURAS.length - 1] && (!l.length || w > l[l.length - 1] * 1.1)) l.push(w);
  return l;
}

/** As medidas técnicas e as cores, a partir dos pontos (RGB) de uma cópia de até 1024 px. */
function medidasDe(data, W, H) {
  const n = W * H;
  const cinza = new Float32Array(n);
  let somaY = 0, escuros = 0, estourados = 0;
  const soma = [0, 0, 0];
  for (let i = 0, p = 0; i < n; i++, p += 3) {
    const y = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    cinza[i] = y;
    somaY += y;
    if (y < 16) escuros++;
    if (y > 245) estourados++;
    soma[0] += data[p]; soma[1] += data[p + 1]; soma[2] += data[p + 2];
  }

  // Nitidez: variância do laplaciano (bordas nítidas dão valores altos); e a textura de cada lado (média do |laplaciano|)
  const lado = { esquerda: { luz: 0, textura: 0, n: 0 }, direita: { luz: 0, textura: 0, n: 0 }, topo: { luz: 0, textura: 0, n: 0 }, base: { luz: 0, textura: 0, n: 0 } };
  const xE = W * 0.4, xD = W * 0.6, yT = H * 0.35, yB = H * 0.65;
  const somar = (r, y, l) => { r.luz += y; r.textura += Math.abs(l); r.n++; };
  let sl = 0, sl2 = 0, nl = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const l = cinza[i - 1] + cinza[i + 1] + cinza[i - W] + cinza[i + W] - 4 * cinza[i];
      sl += l; sl2 += l * l; nl++;
      if (x < xE) somar(lado.esquerda, cinza[i], l); else if (x >= xD) somar(lado.direita, cinza[i], l);
      if (y < yT) somar(lado.topo, cinza[i], l); else if (y >= yB) somar(lado.base, cinza[i], l);
    }
  }
  const media = nl ? sl / nl : 0;
  const nitidez = nl ? Math.round(sl2 / nl - media * media) : 0;
  const lados = {};
  for (const k in lado) {
    const r = lado[k];
    lados[k] = r.n ? { luz: Math.round(r.luz / r.n / 255 * 100) / 100, calma: Math.round(Math.max(0, Math.min(1, 1 - r.textura / r.n / 20)) * 100) / 100 } : { luz: 0, calma: 0 };
  }
  const maisCalmo = Object.entries(lados).sort((a, b) => b[1].calma - a[1].calma)[0];
  const ladoCalmo = maisCalmo && maisCalmo[1].calma >= 0.6 ? maisCalmo[0] : 'nenhum';

  // Assinatura: dHash (9 x 8 médias em cinza; cada bit diz se um ponto é mais claro que o vizinho da direita) + cor média
  const bloco = (cx, cy) => {
    const x0 = Math.floor(cx * W / 9), x1 = Math.max(x0 + 1, Math.floor((cx + 1) * W / 9));
    const y0 = Math.floor(cy * H / 8), y1 = Math.max(y0 + 1, Math.floor((cy + 1) * H / 8));
    let s = 0, c = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += cinza[y * W + x]; c++; }
    return c ? s / c : 0;
  };
  let dh = '';
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (bloco(x, y) > bloco(x + 1, y) ? 1 : 0);
    dh += byte.toString(16).padStart(2, '0');
  }
  dh += soma.map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('');

  // Cores principais: os pontos agrupados em 16 níveis por canal; as mais frequentes, sem repetir cores parecidas
  const grupos = new Map();
  const passo = n > 200000 ? 2 : 1;
  for (let i = 0; i < n; i += passo) {
    const p = i * 3;
    const k = ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4);
    const g = grupos.get(k) || [0, 0, 0, 0];
    g[0] += data[p]; g[1] += data[p + 1]; g[2] += data[p + 2]; g[3]++;
    grupos.set(k, g);
  }
  const total = Math.ceil(n / passo);
  const cores = [];
  for (const g of [...grupos.values()].sort((a, b) => b[3] - a[3])) {
    const rgb = [g[0] / g[3], g[1] / g[3], g[2] / g[3]].map(Math.round);
    const perto = cores.find(c => Math.hypot(c.rgb[0] - rgb[0], c.rgb[1] - rgb[1], c.rgb[2] - rgb[2]) < 48);
    if (perto) perto.n += g[3];
    else if (cores.length < 5) cores.push({ rgb, n: g[3] });
  }
  return {
    nitidez,
    luz: Math.round(somaY / n / 255 * 100) / 100,
    escuros: Math.round(escuros / n * 100) / 100,
    estourados: Math.round(estourados / n * 100) / 100,
    lados,
    ladoCalmo,
    dh,
    cores: cores.sort((a, b) => b.n - a.n).map(c => ({ hex: `#${c.rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`, p: Math.round(c.n / total * 100) / 100 }))
  };
}

/**
 * Os problemas técnicos (das medidas): 'desfocada', 'escura' e 'estourada' pedem a sua revisão; 'baixa_resolucao'
 * (nenhum lado com 1200 px: não serve para a abertura) e 'proporcao' (mais de 2,5 vezes mais larga que alta, ou o
 * contrário) só informam.
 */
function problemasTecnicos(w, h, m) {
  const p = [];
  if (m && m.nitidez < NITIDEZ_BAIXA) p.push('desfocada');
  if (m && (m.luz < LUZ_ESCURA || m.escuros > 0.6)) p.push('escura');
  if (m && m.estourados > ESTOURADA) p.push('estourada');
  if (Math.max(w, h) < 1200) p.push('baixa_resolucao');
  if (Math.max(w / h, h / w) > 2.5) p.push('proporcao');
  return p;
}
const PEDEM_REVISAO = ['desfocada', 'escura', 'estourada'];

/**
 * Confere, gira, grava os arquivos (pasta: a pasta da empresa, já criada; id: o nome da foto) e mede. Devolve
 * { formato, w, h, larguras, alfa, medidas, problemas } (medidas da foto já girada). Se algo falhar, apaga o que gravou
 * e lança o erro com o status da resposta e uma mensagem clara.
 */
async function preparar(buf, tipo, pasta, id) {
  const formato = conferir(buf, tipo);
  let meta;
  try { meta = await sharp(buf, { limitInputPixels: false }).metadata(); } catch (e) { throw erro(422, ILEGIVEL); }
  if (!meta || !meta.width || !meta.height || (meta.format && !['jpeg', 'png', 'webp'].includes(meta.format))) throw erro(422, ILEGIVEL);
  if ((meta.pages || 1) > 1) throw erro(422, 'Foto animada não é aceita. Envie uma foto parada (JPEG, PNG ou WebP).');
  const girada = meta.autoOrient || (meta.orientation >= 5 ? { width: meta.height, height: meta.width } : { width: meta.width, height: meta.height });
  const w = girada.width, h = girada.height;
  if (Math.min(w, h) < LADO_MIN) throw erro(422, `A foto é pequena demais (${w} × ${h} px): o lado menor precisa ter pelo menos ${LADO_MIN} px. Envie a foto original.`);
  if (w * h > MAX_PIXELS) throw erro(422, `A foto é grande demais (${w} × ${h} px, mais de 50 megapixels). Envie uma versão reduzida.`);

  const abrir = () => sharp(buf, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).autoOrient();
  const gravados = [];
  const gravar = async (pipeline, nome) => {
    const arq = path.join(pasta, `${id}-${nome}`);
    const tmp = `${arq}.tmp-${process.pid}`;
    gravados.push(tmp, arq);
    await pipeline.toFile(tmp);
    await fsp.chmod(tmp, 0o600);
    await fsp.rename(tmp, arq);
  };
  try {
    const larguras = largurasPara(w);
    for (const l of larguras) {
      await gravar(abrir().resize({ width: l, withoutEnlargement: true }).webp({ quality: 80, effort: 4 }), `${l}.webp`);
    }
    await gravar(abrir().resize({ width: LARGURA_LINK, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }), 'link.jpg');
    await gravar(abrir().resize({ width: LADO_IA, height: LADO_IA, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 80, mozjpeg: true }), 'ia.jpg');
    const { data, info } = await abrir().resize({ width: LADO_MEDIDAS, height: LADO_MEDIDAS, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    if (info.channels !== 3) throw new Error(`canais inesperados: ${info.channels}`);
    const medidas = medidasDe(data, info.width, info.height);
    return { formato, w, h, larguras, alfa: Boolean(meta.hasAlpha), medidas, problemas: problemasTecnicos(w, h, medidas) };
  } catch (e) {
    await Promise.all(gravados.map(f => fsp.rm(f, { force: true }).catch(() => {})));
    if (e && e.status) throw e;
    throw erro(422, ILEGIVEL);
  }
}

/** A largura da miniatura da prévia do link no WhatsApp (a mesma que a biblioteca do WhatsApp usa). */
const LARGURA_MINIATURA = 192;

/** A miniatura da prévia do link no WhatsApp, feita da cópia link.jpg de uma foto autorizada: um JPEG pequeno. */
async function miniatura(arquivo) {
  return sharp(arquivo).resize({ width: LARGURA_MINIATURA, withoutEnlargement: true }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
}

module.exports = {
  LARGURAS, MAX_BYTES, LADO_MIN, MAX_PIXELS, LARGURA_LINK, LADO_IA, NITIDEZ_BAIXA, PEDEM_REVISAO, DICA_IPHONE, LARGURA_MINIATURA,
  formatoDe, conferir, largurasPara, medidasDe, problemasTecnicos, preparar, miniatura
};
