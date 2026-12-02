/**
 * Thread separada que redimensiona as fotos da prévia (o jimp é lento e travaria o servidor).
 * Recebe { itens: [{ origem, k }], pasta, larguras, miniatura } e devolve [{ k, w, h, luz } | { k, erro }].
 * luz: brilho da parte de baixo da foto (0 a 1), onde fica o texto da abertura imersiva.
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

(async () => {
  const { itens, pasta, larguras, miniatura } = workerData;
  fs.mkdirSync(pasta, { recursive: true });
  const saida = [];
  for (const { origem, k } of itens) {
    try {
      const img = await Jimp.read(origem);
      const { width: w, height: h } = img.bitmap;
      for (const largura of larguras) await salvar(img, largura, path.join(pasta, `${k}-${largura}.jpg`), 78);
      if (miniatura) await salvar(img, miniatura, path.join(pasta, `${k}-ia.jpg`), 72);
      saida.push({ k, w, h, luz: luzDe(img) });
    } catch (e) {
      saida.push({ k, erro: String(e && e.message || e).slice(0, 200) });
    }
  }
  parentPort.postMessage(saida);
})().catch(e => parentPort.postMessage({ erro: String(e && e.message || e) }));
