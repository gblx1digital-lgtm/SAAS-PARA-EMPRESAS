/**
 * Fotos autorizadas pelo consultório (só a versão oficial da odontologia): o retrato de cada profissional da agenda (ou
 * do responsável técnico) e fotos reais do consultório (recepção, sala de atendimento, equipamentos, fachada, ambiente),
 * enviadas pela GBL na ficha, com a autorização registrada na conta (src/agenda/contas.js). Entram só no site oficial
 * (.zip): a demonstração (/p/...) nunca usa estas fotos.
 *
 * Antes de gravar qualquer coisa, a foto é conferida:
 *   - o formato pelos primeiros bytes: JPEG ou PNG, e o tipo informado precisa bater (a foto em HEIC do iPhone é
 *     recusada com a dica de como mandar em JPEG);
 *   - as medidas pelo cabeçalho, sem abrir a imagem: lado menor de 600 px ou mais e até 25 megapixels;
 *   - PNG com partes transparentes é recusado (o fundo transparente sairia preto no JPEG): conferido ponto a ponto numa
 *     thread (fotos-alfa-worker.js), só quando o PNG tem canal alfa ou bloco tRNS (o PNG opaco com canal alfa passa).
 * Depois, o mesmo fotos-worker.js do site gera 480, 800 e 1200 px numa thread separada: o jimp gira a foto pela
 * orientação da câmera e grava JPEGs novos, sem os dados EXIF da original (GPS, aparelho, data). Uma foto de cada vez
 * (o jimp é pesado).
 *
 * Arquivos: DATA_DIR/consultorios/<código>/fotos/<id>-<largura>.jpg (pasta 700, arquivos 600). O arquivo enviado só
 * existe durante o preparo (na mesma pasta) e é apagado em seguida, tenha dado certo ou não.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const storage = require('../storage');

const LARGURAS = [480, 800, 1200];
const MAX_BYTES = 12 * 1024 * 1024;
const LADO_MIN = 600;
const MAX_PIXELS = 25e6;
const MAX_CONSULTORIO = 9;
const ID = /^[a-f0-9]{12}$/;
const CODIGO = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
/** Onde a foto do consultório foi tirada (a ordem é a preferência para a abertura do site). */
const LOCAIS = { recepcao: 'Recepção', ambiente: 'Ambiente', sala: 'Sala de atendimento', fachada: 'Fachada', equipamentos: 'Equipamentos' };
const DICA_IPHONE = 'No iPhone, as fotos saem em HEIC: peça a foto em JPEG (Ajustes › Câmera › Formatos › "Mais compatível") ou exporte como JPEG antes de enviar.';
const ILEGIVEL = 'Não deu para ler esta foto. Envie a foto original em JPEG ou PNG.';
const TRANSPARENTE = 'Esta foto em PNG tem partes transparentes. Envie em JPEG ou num PNG sem transparência.';
const SCRIPT_FOTOS = path.join(__dirname, '..', 'site', 'fotos-worker.js');
const SCRIPT_ALFA = path.join(__dirname, 'fotos-alfa-worker.js');

function erro(status, message) { return Object.assign(new Error(message), { status }); }

const pastaDeFotos = (codigo) => path.join(storage.DATA_DIR, 'consultorios', codigo, 'fotos');
const novoId = () => crypto.randomBytes(6).toString('hex');

/** O formato pelos primeiros bytes: 'jpeg', 'png', 'heic', 'avif' ou ''. */
function formatoPelosBytes(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.toString('latin1', 4, 8) === 'ftyp') {
    const marca = buf.toString('latin1', 8, 12);
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(marca)) return 'heic';
    if (/^avi[fs]$/.test(marca)) return 'avif';
  }
  return '';
}

/** Largura e altura do JPEG (do primeiro SOF), sem decodificar a imagem; null se não achar. */
function medidasJpeg(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const m = buf[i + 1];
    if (m === 0xff) { i++; continue; } // bytes de preenchimento
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; } // marcadores sem tamanho
    if (m === 0xd9 || m === 0xda) return null; // fim da imagem ou começo dos dados, sem SOF antes
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

/**
 * PNG: medidas e se pode ter transparência (alfa: canal alfa, ou bloco tRNS antes dos dados da imagem; os pontos são
 * conferidos depois, numa thread); null se não for legível.
 */
function infoPng(buf) {
  if (buf.length < 33 || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const cor = buf[25];
  let alfa = cor === 4 || cor === 6;
  for (let i = 8; !alfa && i + 8 <= buf.length;) {
    const nome = buf.toString('latin1', i + 4, i + 8);
    if (nome === 'tRNS') alfa = true;
    if (nome === 'IDAT' || nome === 'IEND') break;
    i += 12 + buf.readUInt32BE(i);
  }
  return { w, h, alfa };
}

/**
 * Confere a foto enviada (buf: os bytes; tipo: o Content-Type informado). Devolve { formato, w, h, alfa } (alfa: PNG que
 * pode ter partes transparentes, conferido no preparo) ou lança o erro com o status da resposta (400, 413, 415 ou 422)
 * e uma mensagem para a GBL.
 */
function conferir(buf, tipo) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw erro(400, 'Escolha a foto que o consultório enviou.');
  if (buf.length > MAX_BYTES) throw erro(413, 'A foto passa de 12 MB. Envie uma versão menor.');
  const informado = String(tipo || '').split(';')[0].trim().toLowerCase();
  const real = formatoPelosBytes(buf);
  if (real === 'heic' || /^image\/hei[cf]/.test(informado)) throw erro(415, `Foto em HEIC não é aceita. ${DICA_IPHONE}`);
  const esperado = { 'image/jpeg': 'jpeg', 'image/jpg': 'jpeg', 'image/pjpeg': 'jpeg', 'image/png': 'png' }[informado];
  if (!esperado) throw erro(415, 'Envie a foto em JPEG ou PNG.');
  if (real !== esperado) throw erro(415, 'O conteúdo do arquivo não é de uma foto JPEG ou PNG. Envie a foto original em JPEG ou PNG.');
  const medidas = real === 'jpeg' ? medidasJpeg(buf) : infoPng(buf);
  if (!medidas || !medidas.w || !medidas.h) throw erro(422, ILEGIVEL);
  const { w, h } = medidas;
  if (Math.min(w, h) < LADO_MIN) throw erro(422, `A foto é pequena demais (${w} × ${h} px): o lado menor precisa ter pelo menos ${LADO_MIN} px. Peça a foto original ao consultório.`);
  if (w * h > MAX_PIXELS) throw erro(422, `A foto é grande demais (${w} × ${h} px, mais de 25 megapixels). Envie uma versão reduzida.`);
  return { formato: real, w, h, alfa: Boolean(medidas.alfa) };
}

// Uma foto de cada vez (cada uma abre a imagem inteira na memória)
let fila = Promise.resolve();
function naFila(fn) {
  const vez = fila.then(fn);
  fila = vez.catch(() => {});
  return vez;
}

/** Roda um script numa thread separada (o jimp travaria o servidor) e devolve a resposta dele. */
function emThread(script, dados) {
  return new Promise((resolve, reject) => {
    const w = new Worker(script, { workerData: dados, resourceLimits: { maxOldGenerationSizeMb: 384 } });
    const tempo = setTimeout(() => { w.terminate(); reject(erro(503, 'A foto demorou demais para ficar pronta. Tente de novo.')); }, 120000);
    w.once('message', (m) => { clearTimeout(tempo); w.terminate(); resolve(m); });
    w.once('error', (e) => { clearTimeout(tempo); reject(e); });
    w.once('exit', () => { clearTimeout(tempo); reject(new Error('a thread terminou sem resposta')); });
  });
}

/** Apaga os arquivos de uma foto (as larguras, sobras do preparo e o arquivo enviado). */
async function apagar(codigo, id) {
  if (!CODIGO.test(String(codigo || '')) || !ID.test(String(id || ''))) return;
  const pasta = pastaDeFotos(codigo);
  let nomes = [];
  try { nomes = await fsp.readdir(pasta); } catch (e) { return; }
  await Promise.all(nomes.filter(n => n.startsWith(`${id}-`) || n === `.envio-${id}`).map(n => fsp.rm(path.join(pasta, n), { force: true })));
}

/**
 * Confere e prepara uma foto: grava 480, 800 e 1200 px (girada e sem EXIF) e apaga o arquivo enviado.
 * Devolve { id, w, h, luz, dh } (medidas da foto já girada; luz: o brilho da parte de baixo, de 0 a 1; dh: assinatura).
 */
async function preparar(codigo, buf, tipo) {
  if (!CODIGO.test(String(codigo || ''))) throw erro(400, 'Código do consultório inválido.');
  const { alfa } = conferir(buf, tipo);
  return naFila(async () => {
    const pasta = pastaDeFotos(codigo);
    await fsp.mkdir(pasta, { recursive: true, mode: 0o700 });
    const id = novoId();
    const origem = path.join(pasta, `.envio-${id}`);
    try {
      await fsp.writeFile(origem, buf, { mode: 0o600 });
      if (alfa) {
        const a = await emThread(SCRIPT_ALFA, { origem });
        if (!a || a.erro) throw erro(422, ILEGIVEL);
        if (a.transparente) throw erro(422, TRANSPARENTE);
      }
      const lista = await emThread(SCRIPT_FOTOS, { itens: [{ origem, k: id }], pasta, larguras: LARGURAS, miniatura: 0 });
      const r = Array.isArray(lista) ? lista[0] : null;
      if (!r || r.erro || !r.w || !r.h) throw erro(422, ILEGIVEL);
      for (const w of LARGURAS) await fsp.chmod(path.join(pasta, `${id}-${w}.jpg`), 0o600);
      return { id, w: r.w, h: r.h, luz: typeof r.luz === 'number' ? r.luz : 0.5, dh: typeof r.dh === 'string' ? r.dh : '' };
    } catch (e) {
      await apagar(codigo, id);
      if (e && e.status) throw e;
      console.error('[consultorios] foto não preparada:', e && (e.code || e.message));
      throw erro(500, 'A foto não pôde ser preparada. Tente de novo.');
    } finally {
      await fsp.rm(origem, { force: true }).catch(() => {});
    }
  });
}

/** Caminho do arquivo de uma foto preparada (ou '' se não existir). */
function arquivo(codigo, id, largura) {
  if (!CODIGO.test(String(codigo || '')) || !ID.test(String(id || ''))) return '';
  const w = LARGURAS.includes(Number(largura)) ? Number(largura) : 1200;
  const f = path.join(pastaDeFotos(codigo), `${id}-${w}.jpg`);
  return fs.existsSync(f) ? f : '';
}

module.exports = {
  LARGURAS, MAX_BYTES, LADO_MIN, MAX_PIXELS, MAX_CONSULTORIO, LOCAIS, ID,
  conferir, preparar, apagar, arquivo, pastaDeFotos, formatoPelosBytes, medidasJpeg, infoPng
};
