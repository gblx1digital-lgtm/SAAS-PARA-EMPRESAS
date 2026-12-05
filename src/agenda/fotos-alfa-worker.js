/**
 * Thread que confere se um PNG tem algum ponto transparente (src/agenda/fotos-consultorio.js). Só roda para PNG com
 * canal alfa ou bloco tRNS: muitos PNG têm o canal e nenhum ponto transparente (esses passam). O site usa JPEG, e o
 * fundo transparente sairia preto. Recebe { origem } e devolve { transparente } ou { erro: true }.
 */
const { parentPort, workerData } = require('worker_threads');
const { Jimp } = require('jimp');

(async () => {
  try {
    const { data } = (await Jimp.read(workerData.origem)).bitmap;
    let transparente = false;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { transparente = true; break; }
    parentPort.postMessage({ transparente });
  } catch (e) {
    parentPort.postMessage({ erro: true });
  }
})();
