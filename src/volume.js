/**
 * Os dados sobrevivem a uma nova publicação?
 *
 * No Railway, só com um volume montado na pasta dos dados (DATA_DIR, /data no Dockerfile). Sem ele,
 * /data fica dentro do contêiner e some a cada publicação: as empresas, a conexão do WhatsApp e a
 * lista de quem já recebeu mensagem (aí a mesma empresa poderia receber de novo). Fora do Railway
 * (no computador), a pasta é do próprio disco.
 *
 * Como sabe que há volume: o Railway informa onde ele está montado (RAILWAY_VOLUME_MOUNT_PATH); se
 * não informar, confere se a pasta dos dados está num disco diferente do disco do próprio programa
 * (o programa vem na imagem do contêiner; o volume é um disco à parte).
 */
const fs = require('fs');
const path = require('path');

// Variáveis que o Railway cria em todo serviço (basta uma para saber que está lá)
const DO_RAILWAY = ['RAILWAY_PROJECT_ID', 'RAILWAY_SERVICE_ID', 'RAILWAY_ENVIRONMENT_ID', 'RAILWAY_ENVIRONMENT_NAME', 'RAILWAY_DEPLOYMENT_ID'];
// O disco do contêiner é o do programa. Nos testes automáticos, dá para apontar outra pasta.
const PASTA_DO_PROGRAMA = process.env.NODE_ENV === 'test' && process.env.TESTE_PASTA_DO_PROGRAMA
  ? process.env.TESTE_PASTA_DO_PROGRAMA : path.join(__dirname, '..');

/** A pasta fica dentro da outra (ou é ela)? */
function dentroDe(pasta, base) {
  const r = path.relative(base, pasta);
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
}

/**
 * { railway, persistente, pasta, volumeEm }. Os parâmetros existem para os testes:
 * env (variáveis), dir (pasta dos dados), programa (pasta do programa), disco (número do disco de uma pasta).
 */
function conferir({ env = process.env, dir, programa = PASTA_DO_PROGRAMA, disco = (p) => fs.statSync(p).dev } = {}) {
  const pasta = path.resolve(dir || require('./storage').DATA_DIR);
  const railway = DO_RAILWAY.some(k => String(env[k] || '').trim());
  const volumeEm = String(env.RAILWAY_VOLUME_MOUNT_PATH || '').trim();
  const base = { railway, pasta, volumeEm };
  if (!railway) return { ...base, persistente: true };
  if (volumeEm && dentroDe(pasta, path.resolve(volumeEm))) return { ...base, persistente: true };
  let outroDisco = false;
  try { outroDisco = disco(pasta) !== disco(programa); } catch (e) { /* sem como conferir: conta como sem volume */ }
  return { ...base, persistente: outroDisco };
}

/** O que fazer quando não há volume ('' quando está tudo certo). */
function aviso(v) {
  if (!v || v.persistente) return '';
  const risco = 'sem ele, a lista de quem já recebeu some a cada publicação e a mesma empresa pode receber duas vezes.';
  if (v.volumeEm) return `O volume do Railway está em ${v.volumeEm}, mas os dados ficam em ${v.pasta}. Mude o Mount Path do volume para ${v.pasta}: ${risco}`;
  return `Crie o volume ${v.pasta} no Railway antes de ligar o envio: ${risco}`;
}

// O volume não muda com o servidor no ar: confere uma vez só
let atualCache = null;
function atual() {
  if (!atualCache) atualCache = conferir();
  return atualCache;
}

module.exports = { conferir, aviso, atual };
