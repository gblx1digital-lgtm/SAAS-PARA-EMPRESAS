/**
 * Padrão de qualidade da odontologia: o site de referência que o dono da GBL aprovou como nível mínimo.
 *
 * Fica em DATA_DIR/padrao/odontologia/:
 *  - padrao.json: a empresa, o nome, a data, a nota e as medições do navegador (src/site/qa-odontologia.js);
 *  - as capturas (o topo e a página inteira do computador, em partes, e a página inteira do celular, em folhas).
 * É uma cópia: não some quando a prévia vence ou é refeita.
 *
 * Para que serve (só na odontologia, em src/previa.js):
 *  - a revisão da IA compara cada site novo com ele: o acabamento, não o layout (src/site/revisao.js);
 *  - os limites das medições se ajustam a ele (qa-odontologia.ajustar), para que o padrão passe sem aviso.
 *
 * Sem padrão marcado, tudo funciona como antes (a revisão só não compara).
 */
const fs = require('fs');
const path = require('path');
const storage = require('../storage');
const QO = require('./qa-odontologia');

const NICHO = 'odontologia';
const pasta = () => path.join(storage.DATA_DIR, 'padrao', NICHO);
const arquivo = () => path.join(pasta(), 'padrao.json');

// Capturas guardadas, na ordem em que a revisão as vê (até 7 imagens, cerca de 11 mil tokens)
const ORDEM = [
  { re: /^computador-topo\.jpg$/, legenda: () => 'Computador (1440 px), primeira dobra' },
  { re: /^computador-parte-(\d)\.jpg$/, legenda: (m, n) => `Computador (1440 px), página inteira, parte ${m[1]} de ${n}` },
  { re: /^celular-folha-(\d)\.jpg$/, legenda: (m, n) => `Celular (360 px), página inteira em colunas, folha ${m[1]} de ${n} (de cima para baixo, da coluna da esquerda para a da direita)` }
];
const MAX_PARTES = 4;
const MAX_FOLHAS = 2;

let cache; // undefined: ainda não leu; null: sem padrão
function ler() {
  if (cache !== undefined) return cache;
  try {
    const d = JSON.parse(fs.readFileSync(arquivo(), 'utf8'));
    cache = d && d.atual && Array.isArray(d.atual.capturas) ? d : { atual: null, automatico: (d && d.automatico) || null, ...(d && d.recapturar ? { recapturar: d.recapturar } : {}) };
  } catch (e) {
    cache = { atual: null, automatico: null };
  }
  return cache;
}
function gravar(d) {
  fs.mkdirSync(pasta(), { recursive: true });
  const tmp = `${arquivo()}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(d));
  fs.renameSync(tmp, arquivo());
  cache = d;
}

/** O padrão atual ({ leadId, nome, slug, marcadoEm, automatico, nota, medidas, capturas }) ou null. */
function atual() {
  const a = ler().atual;
  if (!a) return null;
  // As capturas precisam estar no disco (sem elas, a revisão não teria com o que comparar)
  return a.capturas.length && a.capturas.every(c => fs.existsSync(path.join(pasta(), c.arquivo))) ? a : null;
}

/** O que aconteceu na marcação automática (pelo nome): { feito, em, motivo, nome, leadId } ou null. */
const automatico = () => ler().automatico || null;
function registrarAutomatico(info) {
  gravar({ ...ler(), automatico: { ...info, em: new Date().toISOString() } });
}

/**
 * Guarda o padrão a partir das capturas e medições de uma conferência (qa.conferir com odonto), feitas na hora.
 * origem: a pasta com as capturas da conferência; dados: { leadId, nome, slug, automatico, nota, medidas }.
 * Troca o padrão anterior de uma vez (os arquivos novos entram antes de o padrao.json apontar para eles).
 */
function guardar(origem, dados) {
  const existentes = fs.existsSync(origem) ? fs.readdirSync(origem) : [];
  const escolhidas = [];
  for (const o of ORDEM) {
    const achadas = existentes.filter(f => o.re.test(f)).sort((a, b) => Number((a.match(/\d+/) || [0])[0]) - Number((b.match(/\d+/) || [0])[0]));
    const lim = /parte/.test(o.re.source) ? MAX_PARTES : /folha/.test(o.re.source) ? MAX_FOLHAS : 1;
    achadas.slice(0, lim).forEach(f => escolhidas.push({ f, o, n: Math.min(achadas.length, lim) }));
  }
  if (!escolhidas.some(e => /^computador-topo/.test(e.f)) || !escolhidas.some(e => /^(computador-parte|celular-folha)/.test(e.f))) {
    throw new Error('A conferência não fez as capturas da página inteira.');
  }
  fs.mkdirSync(pasta(), { recursive: true });
  const marca = Date.now().toString(36);
  const capturas = escolhidas.map(({ f, o, n }) => {
    const nome = `${marca}-${f}`;
    fs.copyFileSync(path.join(origem, f), path.join(pasta(), nome));
    return { arquivo: nome, legenda: o.legenda(f.match(o.re), n) };
  });
  const antigo = ler().atual;
  const novo = {
    leadId: dados.leadId, nome: dados.nome, slug: dados.slug, marcadoEm: new Date().toISOString(), automatico: Boolean(dados.automatico),
    nota: dados.nota || null, medidas: dados.medidas || {}, capturas
  };
  gravar({ ...ler(), atual: novo });
  if (antigo) apagarCapturas(antigo, new Set(capturas.map(c => c.arquivo)));
  return novo;
}

function apagarCapturas(a, manter = new Set()) {
  for (const c of (a && a.capturas) || []) {
    if (!manter.has(c.arquivo)) fs.rmSync(path.join(pasta(), c.arquivo), { force: true });
  }
}

/** Tira o padrão (a revisão volta a não comparar). Devolve o que era o padrão, ou null. */
function tirar() {
  const a = ler().atual;
  if (!a) return null;
  gravar({ ...ler(), atual: null });
  apagarCapturas(a);
  return a;
}

/** As capturas do padrão para a revisão da IA: { capturas: [{ legenda, base64 }] } ou null (sem padrão). */
function paraRevisao() {
  const a = atual();
  if (!a) return null;
  try {
    return { capturas: a.capturas.map(c => ({ legenda: c.legenda, base64: fs.readFileSync(path.join(pasta(), c.arquivo)).toString('base64') })) };
  } catch (e) {
    return null;
  }
}

/** Os limites das medições ajustados ao padrão (nunca mais exigentes que ele), ou null (os de sempre). */
function limites() {
  const a = atual();
  return a && a.medidas && Object.keys(a.medidas).length ? QO.ajustar(a.medidas) : null;
}

/** Caminho de uma captura do padrão (para o painel), ou ''. */
function arquivoCaptura(nome) {
  const a = atual();
  if (!a || !a.capturas.some(c => c.arquivo === nome)) return '';
  const f = path.join(pasta(), nome);
  return fs.existsSync(f) ? f : '';
}

/**
 * As capturas guardadas saem (migração das fotos do Google: elas mostravam fotos do Google). O padrão deixa de valer
 * até o mesmo site ser capturado de novo (previa.padraoAutomatico, ao iniciar). Devolve { leadId, automatico } ou null.
 */
function semCapturas() {
  const d = ler();
  try {
    for (const f of fs.readdirSync(pasta())) if (/\.jpe?g$/i.test(f)) fs.rmSync(path.join(pasta(), f), { force: true });
  } catch (e) { /* sem pasta: nada a apagar */ }
  const a = d.atual;
  if (!a) return null;
  gravar({ ...d, atual: null, recapturar: { leadId: a.leadId, nome: a.nome, automatico: Boolean(a.automatico), em: new Date().toISOString() } });
  return { leadId: a.leadId, automatico: Boolean(a.automatico) };
}
/** O site a capturar de novo como padrão (depois de semCapturas), ou null. */
const recapturar = () => ler().recapturar || null;
/** A captura de novo foi tentada (deu certo ou não): não tenta outra vez. */
function recapturado() {
  const { recapturar: _r, ...resto } = ler();
  gravar(resto);
}

/** Esquece o que está em memória (os testes trocam DATA_DIR e mexem nos arquivos). */
function recarregar() { cache = undefined; }

module.exports = { NICHO, pasta, atual, automatico, registrarAutomatico, guardar, tirar, paraRevisao, limites, arquivoCaptura, semCapturas, recapturar, recapturado, recarregar, MAX_PARTES, MAX_FOLHAS };
