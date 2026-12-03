/**
 * Fotos dos sites: cada foto escolhida é baixada do Google uma vez (1600 px, com o cache de 30 dias
 * do google.js) e vira 480, 800 e 1200 px para o site, mais uma miniatura de 768 px para a IA analisar.
 * O redimensionamento roda numa thread separada (src/site/fotos-worker.js).
 *
 * Arquivos: DATA_DIR/previas/<código>/fotos/<k>-<largura>.jpg e <k>-ia.jpg
 * (k = posição em previa.fotos; no projeto da IA, a foto k é a "Foto k+1").
 */
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const storage = require('../storage');

const LARGURAS = [480, 800, 1200];
const MINIATURA = 768;
const SLUG = /^[a-z0-9-]{3,90}$/;

const pastaDaPrevia = (slug) => path.join(storage.DATA_DIR, 'previas', slug);
const pastaDeFotos = (slug) => path.join(pastaDaPrevia(slug), 'fotos');

/** Caminho do arquivo de uma foto já preparada (ou '' se não existir). */
function arquivo(slug, k, largura) {
  if (!SLUG.test(String(slug || '')) || !Number.isInteger(k) || k < 0 || k > 50) return '';
  const w = largura === 'ia' ? 'ia' : LARGURAS.includes(Number(largura)) ? Number(largura) : 1200;
  const f = path.join(pastaDeFotos(slug), `${k}-${w}.jpg`);
  return fs.existsSync(f) ? f : '';
}

function redimensionar(itens, pasta, { soAssinatura = false } = {}) {
  return new Promise((resolve, reject) => {
    const w = new Worker(path.join(__dirname, 'fotos-worker.js'), { workerData: { itens, pasta, larguras: LARGURAS, miniatura: MINIATURA, soAssinatura }, resourceLimits: { maxOldGenerationSizeMb: 384 } });
    const tempo = setTimeout(() => { w.terminate(); reject(new Error('As fotos demoraram demais para ficar prontas.')); }, 120000);
    w.once('message', (m) => { clearTimeout(tempo); w.terminate(); if (m && m.erro) reject(new Error(m.erro)); else resolve(m); });
    w.once('error', (e) => { clearTimeout(tempo); reject(e); });
  });
}

/**
 * Baixa e prepara as fotos escolhidas ([{ i, autor, daEmpresa }], i = posição em lead.photos).
 * Devolve só as que deram certo, já com largura, altura, brilho e assinatura: [{ i, name, autor, daEmpresa, w, h, luz, dh }].
 * baixar(name) → { file } (padrão: google.photo em 1600 px; os testes trocam).
 */
async function preparar(slug, lead, escolhidas, { baixar } = {}) {
  const pegar = baixar || ((name) => require('../google').photo(name, 1600));
  const pasta = pastaDeFotos(slug);
  fs.rmSync(pasta, { recursive: true, force: true });
  const baixadas = [];
  for (const f of escolhidas) {
    const g = (lead.photos || [])[f.i];
    if (!g || !g.name) continue;
    try { baixadas.push({ ...f, origem: (await pegar(g.name)).file }); } catch (e) { /* foto indisponível: fica de fora */ }
  }
  if (!baixadas.length) return [];
  const prontas = await redimensionar(baixadas.map((f, k) => ({ origem: f.origem, k })), pasta);
  // Renumera na ordem final, só com as que deram certo (o índice k precisa bater com os arquivos)
  const saida = [];
  for (const r of prontas) {
    if (r.erro) continue;
    const f = baixadas[r.k];
    const k = saida.length;
    if (k !== r.k) for (const w of [...LARGURAS, 'ia']) fs.renameSync(path.join(pasta, `${r.k}-${w}.jpg`), path.join(pasta, `${k}-${w}.jpg`));
    saida.push({ i: f.i, name: (lead.photos || [])[f.i].name, autor: f.autor || '', daEmpresa: Boolean(f.daEmpresa), w: r.w, h: r.h, luz: r.luz, dh: r.dh });
  }
  return saida;
}

/**
 * Completa a assinatura (dh) das fotos preparadas antes dela existir, lendo os arquivos do disco
 * (nada é baixado de novo). Devolve a lista nova; a que não der para ler fica sem assinatura.
 */
async function assinar(slug, prontas) {
  const lista = Array.isArray(prontas) ? prontas.map(f => ({ ...f })) : [];
  const itens = lista.map((f, k) => ({ k, origem: f.dh ? '' : arquivo(slug, k, 'ia') })).filter(x => x.origem);
  if (!itens.length) return lista;
  for (const r of await redimensionar(itens, pastaDeFotos(slug), { soAssinatura: true })) if (r && r.dh && lista[r.k]) lista[r.k].dh = r.dh;
  return lista;
}

/** As fotos já preparadas continuam valendo? (mesmas fotos do Google e arquivos no disco) */
function aindaValem(slug, lead, prontas) {
  return Array.isArray(prontas) && prontas.length > 0 && prontas.every((f, k) => {
    const g = (lead.photos || [])[f.i];
    return g && f.name && g.name === f.name && LARGURAS.every(w => arquivo(slug, k, w)) && arquivo(slug, k, 'ia');
  });
}

/** Miniaturas para a IA, em base64, na ordem de previa.fotos. */
function miniaturas(slug, total) {
  const lista = [];
  for (let k = 0; k < total; k++) {
    const f = arquivo(slug, k, 'ia');
    if (f) lista.push({ k, base64: fs.readFileSync(f).toString('base64'), tipo: 'image/jpeg' });
  }
  return lista;
}

/** Apaga os arquivos de uma prévia (fotos e capturas). */
function apagar(slug) {
  if (!SLUG.test(String(slug || ''))) return;
  fs.rmSync(pastaDaPrevia(slug), { recursive: true, force: true });
}

module.exports = { preparar, assinar, aindaValem, arquivo, miniaturas, apagar, pastaDaPrevia, pastaDeFotos, LARGURAS, MINIATURA };
