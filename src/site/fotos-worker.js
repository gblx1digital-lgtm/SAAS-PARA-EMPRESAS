/**
 * Thread separada que redimensiona as fotos da prévia (o jimp é lento e travaria o servidor).
 * Recebe { itens: [{ origem, k }], pasta, larguras, miniatura } e devolve [{ k, w, h } | { k, erro }].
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
      saida.push({ k, w, h });
    } catch (e) {
      saida.push({ k, erro: String(e && e.message || e).slice(0, 200) });
    }
  }
  parentPort.postMessage(saida);
})().catch(e => parentPort.postMessage({ erro: String(e && e.message || e) }));
