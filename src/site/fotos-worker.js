/**
 * Thread separada que redimensiona as fotos da prévia (o jimp é lento e travaria o servidor).
 * Recebe { itens: [{ origem, k }], pasta, larguras, miniatura } e devolve [{ k, w, h, luz, dh } | { k, erro }].
 * luz: brilho da parte de baixo da foto (0 a 1), onde fica o texto da abertura imersiva.
 * dh: assinatura da foto (dHash de 64 bits + cor média, 22 letras hexadecimais): fotos quase iguais têm
 * assinaturas parecidas, e o site da barbearia não mostra duas vezes a mesma cena.
 * Com soAssinatura, só lê as fotos (já preparadas) e devolve [{ k, dh }]: nada é gravado.
 */
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const { Jimp, ResizeStrategy } = require('jimp');

async function salvar(img, largura, arquivo, qualidade) {
  const c = img.clone();
  if (c.bitmap.width > largura) c.resize({ w: largura, mode: ResizeStrategy.HERMITE });
  const buf = await c.getBuffer('image/jpeg', { quality: qualidade });
  const tmp = `${arquivo}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, arquivo);
}

/** Brilho (luminância relativa) que 85% dos pontos dos 70% de baixo da foto não passam. */
function luzDe(img) {
  const c = img.clone();
  c.resize({ w: 160, mode: ResizeStrategy.BILINEAR });
  const { width, height, data } = c.bitmap;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const ls = [];
  for (let y = Math.floor(height * 0.3); y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      ls.push(0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]));
    }
  }
  ls.sort((a, b) => a - b);
  return Math.round((ls[Math.floor(ls.length * 0.85)] || 0) * 1000) / 1000;
}

/**
 * Assinatura: dHash (a foto em cinza, 9 x 8 pontos; cada bit diz se um ponto é mais claro que o vizinho
 * da direita) + a cor média (RRGGBB), que separa fotos lisas de cores diferentes.
 */
function assinaturaDe(img) {
  const c = img.clone();
  c.resize({ w: 144, h: 128, mode: ResizeStrategy.BILINEAR });
  c.resize({ w: 9, h: 8, mode: ResizeStrategy.BILINEAR });
  const { width, height, data } = c.bitmap;
  const cinza = (x, y) => { const i = (y * width + x) * 4; return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; };
  let hex = '';
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (cinza(x, y) > cinza(x + 1, y) ? 1 : 0);
    hex += byte.toString(16).padStart(2, '0');
  }
  const soma = [0, 0, 0];
  for (let i = 0; i < width * height; i++) for (let j = 0; j < 3; j++) soma[j] += data[i * 4 + j];
  return hex + soma.map(v => Math.round(v / (width * height)).toString(16).padStart(2, '0')).join('');
}

(async () => {
  const { itens, pasta, larguras, miniatura, soAssinatura } = workerData;
  const saida = [];
  if (soAssinatura) {
    for (const { origem, k } of itens) {
      try { saida.push({ k, dh: assinaturaDe(await Jimp.read(origem)) }); } catch (e) { saida.push({ k, erro: String(e && e.message || e).slice(0, 200) }); }
    }
    parentPort.postMessage(saida);
    return;
  }
  fs.mkdirSync(pasta, { recursive: true });
  for (const { origem, k } of itens) {
    try {
      const img = await Jimp.read(origem);
      const { width: w, height: h } = img.bitmap;
      for (const largura of larguras) await salvar(img, largura, path.join(pasta, `${k}-${largura}.jpg`), 78);
      if (miniatura) await salvar(img, miniatura, path.join(pasta, `${k}-ia.jpg`), 72);
      saida.push({ k, w, h, luz: luzDe(img), dh: assinaturaDe(img) });
    } catch (e) {
      saida.push({ k, erro: String(e && e.message || e).slice(0, 200) });
    }
  }
  parentPort.postMessage(saida);
})().catch(e => parentPort.postMessage({ erro: String(e && e.message || e) }));
