/**
 * A pasta de cada site no disco: DATA_DIR/previas/<código>/ (as capturas da conferência, as rodadas e as versões).
 *
 * As fotos do Google não ficam mais aqui: a regra do Google não permite guardar as fotos. Cada página pede a lista de
 * fotos ao Google na hora (src/fotos-google.js e src/site/fotos-vivo.js) e o navegador de quem abre vai direto ao
 * endereço da foto no Google. O fotos-worker.js continua preparando as fotos autorizadas do consultório
 * (src/agenda/fotos-consultorio.js).
 */
const fs = require('fs');
const path = require('path');
const storage = require('../storage');

const SLUG = /^[a-z0-9-]{3,90}$/;

const pastaDaPrevia = (slug) => path.join(storage.DATA_DIR, 'previas', slug);

/** Apaga os arquivos de uma prévia (capturas, rodadas e versões). */
function apagar(slug) {
  if (!SLUG.test(String(slug || ''))) return;
  fs.rmSync(pastaDaPrevia(slug), { recursive: true, force: true });
}

module.exports = { apagar, pastaDaPrevia };
