/**
 * Migração única: as fotos do Google deixam de ficar guardadas no servidor. A regra do Google Maps Platform só permite
 * guardar o Place ID: as fotos, os nomes das fotos e os créditos não podem ficar guardados, e nada pode ser feito a
 * partir delas (src/fotos-google.js mostra as fotos ao vivo). Roda uma vez, ao iniciar (previa.iniciar), e fica marcada
 * em settings.migracoes.fotosGoogleV1.
 *
 * Apaga do disco:
 *  - DATA_DIR/photos (as fotos baixadas do Google);
 *  - na pasta de cada prévia e nas cópias que o robô guarda ao refazer: tudo menos o versoes.json (as fotos
 *    preparadas, as capturas da conferência, as rodadas, a captura do padrão e as capturas das versões: todas são
 *    fotos do Google ou mostram fotos do Google). Num site sem nenhuma foto do Google, as capturas ficam;
 *  - as capturas do padrão de qualidade da odontologia, quando o site do padrão tinha fotos do Google ou não dá para ter
 *    certeza (o mesmo site é capturado de novo: previa.padraoAutomatico). Sem nenhuma foto do Google, elas ficam.
 * Muda nos dados (as empresas, as cópias guardadas e as cópias de segurança em DATA_DIR/backup):
 *  - lead.photos vira só a contagem lead.fotosGoogle { total, daEmpresa } (a ficha da IA fica idêntica: as mensagens
 *    prontas e as aprovações continuam valendo);
 *  - previa.fotos vira [{ i, o }]: a posição da foto na lista do Google e a orientação (h, v ou q). O tamanho, o brilho,
 *    a assinatura da imagem, o nome e o autor saem;
 *  - os textos alternativos que a IA escreveu olhando as fotos saem (a página usa "Foto N de <empresa>");
 *  - previa.capturas fica vazia (com a marca capturasApagadas: a conferência no navegador aconteceu, e o site pode virar
 *    o padrão de qualidade), e a imagem da assinatura visual (assinatura[largura].i) sai; o resto fica. Num site sem
 *    nenhuma foto do Google, as capturas e a assinatura ficam;
 *  - nas versões (versoes.json), as capturas e os textos alternativos também saem.
 * Rodar de novo não muda nada.
 */
const fs = require('fs');
const path = require('path');
const storage = require('./storage');
const regras = require('./ia-regras');
const { orientacao } = require('./fotos-google');

const VERSAO = 'fotosGoogleV1';
const SLUG = /^[a-z0-9-]{3,90}$/;
const MANTER_NA_PREVIA = new Set(['versoes.json']);

function feita() {
  const s = storage.read('settings', {});
  return Boolean(s.migracoes && s.migracoes[VERSAO]);
}

const apagar = (p) => {
  try {
    if (!fs.existsSync(p)) return false;
    fs.rmSync(p, { recursive: true, force: true });
    return true;
  } catch (e) {
    console.error(`[fotos do Google] não consegui apagar ${path.basename(p)}: ${e.message}`);
    return false;
  }
};

/** A orientação de uma foto guardada: pelo tamanho preparado ou pelo tamanho que o Google mandou (lead.photos). */
function orientacaoDe(f, photos) {
  if (f && ['h', 'v', 'q'].includes(f.o)) return f.o;
  const g = (Array.isArray(photos) && f && Number.isInteger(f.i) ? photos[f.i] : null) || {};
  const w = Number(f && f.w) || Number(g.width) || 0;
  const h = Number(f && f.h) || Number(g.height) || 0;
  return w > 0 && h > 0 ? orientacao(w, h) : '';
}

/** Os textos alternativos escritos pela IA olhando as fotos (direcao.fotos[].alt). Devolve quantos saíram. */
function limparProjeto(projeto) {
  const d = projeto && projeto.direcao;
  if (!d || !Array.isArray(d.fotos)) return 0;
  let n = 0;
  for (const f of d.fotos) if (f && typeof f.alt === 'string' && f.alt) { f.alt = ''; n++; }
  return n;
}

/** A imagem da primeira tela na assinatura visual (o resto da assinatura são medidas da página). */
function limparAssinatura(a) {
  if (!a || typeof a !== 'object') return 0;
  let n = 0;
  for (const w of Object.keys(a)) {
    if (a[w] && typeof a[w] === 'object' && a[w].i !== undefined) { delete a[w].i; n++; }
  }
  return n;
}

/**
 * O site mostrava fotos do Google? Só o site novo (versão 2) com a lista de fotos vazia não mostrava nenhuma; sem como
 * saber, sim.
 */
const mostravaFotos = (pv) => !(pv && pv.versao === 2 && Array.isArray(pv.fotos) && pv.fotos.length === 0);

/** Uma prévia guardada (a atual ou a cópia de um "refazer"). photos: lead.photos de antes (para a orientação). */
function limparPrevia(pv, photos) {
  if (!pv || typeof pv !== 'object') return 0;
  const comFotos = mostravaFotos(pv);
  let n = 0;
  if (Array.isArray(pv.fotos)) {
    const antes = JSON.stringify(pv.fotos);
    pv.fotos = pv.fotos.map((f) => {
      const o = orientacaoDe(f, photos);
      const i = f && Number.isInteger(f.i) && f.i >= 0 ? f.i : -1;
      return o ? { i, o } : { i };
    });
    if (JSON.stringify(pv.fotos) !== antes) n++;
  }
  n += limparProjeto(pv.projeto);
  if (!comFotos) return n; // sem foto do Google: as capturas e a assinatura ficam
  // A marca diz que a conferência no navegador aconteceu (o padrão de qualidade pede um site conferido)
  if (Array.isArray(pv.capturas) && pv.capturas.length) { pv.capturas = []; pv.capturasApagadas = true; n++; }
  n += limparAssinatura(pv.assinatura);
  return n;
}

/** A empresa: as fotos viram a contagem, e as prévias guardadas (a atual, as cópias e o ciclo) ficam sem as fotos. */
function limparEmpresa(l, marcas) {
  if (!l || typeof l !== 'object') return 0;
  let n = 0;
  const photos = Array.isArray(l.photos) ? l.photos : null;
  n += limparPrevia(l.previa, photos);
  for (const m of marcas) if (l[m] && l[m].copia && l[m].copia.previa) n += limparPrevia(l[m].copia.previa, photos);
  if (l.cicloQualidade && l.cicloQualidade.projeto) n += limparProjeto(l.cicloQualidade.projeto);
  if (photos || l.photos !== undefined) {
    l.fotosGoogle = regras.contarFotos({ name: l.name, photos: photos || [] });
    delete l.photos;
    n++;
  }
  return n;
}

/** O versoes.json de uma pasta de prévia: as capturas e os textos alternativos de cada versão saem. */
function limparVersoes(arq) {
  let j;
  try { j = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return 0; }
  let n = 0;
  for (const v of Array.isArray(j && j.versoes) ? j.versoes : []) {
    if (Array.isArray(v.capturas) && v.capturas.length) { v.capturas = []; n++; }
    n += limparProjeto(v.projeto);
  }
  if (!n) return 0;
  const tmp = `${arq}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(j));
  fs.renameSync(tmp, arq);
  return n;
}

/**
 * A pasta de uma prévia (ou de uma cópia): fica só o versoes.json, já limpo. Num site sem nenhuma foto do Google
 * (semFotos), só a pasta das fotos sai (se houver). Devolve quantos itens saíram.
 */
function limparPastaDaPrevia(dir, semFotos = false) {
  let n = 0;
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch (e) { return 0; }
  if (semFotos) return nomes.includes('fotos') && apagar(path.join(dir, 'fotos')) ? 1 : 0;
  for (const nome of nomes) {
    if (MANTER_NA_PREVIA.has(nome)) continue;
    if (apagar(path.join(dir, nome))) n++;
  }
  if (nomes.includes('versoes.json')) n += limparVersoes(path.join(dir, 'versoes.json'));
  return n;
}

/**
 * Os sites sem nenhuma foto do Google, por pasta: { previas: Set(slug), <pasta de cópia>: Set(slug) }. A pasta de uma
 * prévia é a do site atual da empresa; a pasta de cópia, a do site guardado antes de refazer.
 */
function sitesSemFotos(empresas, pastasCopia) {
  const sem = { previas: new Set() };
  for (const pasta of Object.values(pastasCopia)) sem[pasta] = new Set();
  for (const l of empresas) {
    if (!l || typeof l !== 'object') continue;
    if (l.previa && l.previa.slug && !mostravaFotos(l.previa)) sem.previas.add(l.previa.slug);
    for (const [marca, pasta] of Object.entries(pastasCopia)) {
      const c = l[marca] && l[marca].copia && l[marca].copia.previa;
      if (c && c.slug && !mostravaFotos(c)) sem[pasta].add(c.slug);
    }
  }
  return sem;
}

/** Todas as pastas de prévias e de cópias (DATA_DIR/previas e as pastas de cópia de cada "refazer"). */
function limparPastas(pastasCopia, semFotos = {}) {
  let n = 0;
  for (const raiz of ['previas', ...pastasCopia]) {
    const base = path.join(storage.DATA_DIR, raiz);
    let slugs = [];
    try { slugs = fs.readdirSync(base, { withFileTypes: true }).filter(d => d.isDirectory() && SLUG.test(d.name)).map(d => d.name); } catch (e) { continue; }
    for (const slug of slugs) n += limparPastaDaPrevia(path.join(base, slug), Boolean(semFotos[raiz] && semFotos[raiz].has(slug)));
  }
  return n;
}

/** As cópias de segurança das empresas apagadas (DATA_DIR/backup/*.json): as fotos viram a contagem. */
function limparCopiasDeSeguranca(marcas) {
  const pasta = path.join(storage.DATA_DIR, 'backup');
  let n = 0;
  let arquivos = [];
  try { arquivos = fs.readdirSync(pasta).filter(f => f.endsWith('.json')); } catch (e) { return 0; }
  for (const f of arquivos) {
    const arq = path.join(pasta, f);
    let lista;
    try { lista = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { continue; }
    if (!Array.isArray(lista)) continue;
    let mudou = 0;
    for (const l of lista) mudou += limparEmpresa(l, marcas);
    if (!mudou) continue;
    const tmp = `${arq}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(lista, null, 1));
    fs.renameSync(tmp, arq);
    n++;
  }
  return n;
}

/**
 * As capturas do padrão de qualidade mostravam fotos do Google? Só dá para saber pelo site de onde elas saíram: a mesma
 * empresa e o mesmo endereço, montado antes da marcação (o site não foi refeito depois) e sem nenhuma foto do Google.
 * Sem certeza: sim (as capturas saem e o site é capturado de novo).
 */
function padraoComFotosDoGoogle(padrao, empresas) {
  const a = padrao && padrao.atual ? padrao.atual() : null;
  if (!a) return true; // sem padrão valendo: as sobras saem, como sempre
  const l = empresas.find(e => e && e.id === a.leadId);
  const pv = l && l.previa;
  const semFotos = Boolean(pv && pv.slug === a.slug && !mostravaFotos(pv) &&
    pv.criadaEm && a.marcadoEm && String(pv.criadaEm) <= String(a.marcadoEm));
  return !semFotos;
}

/**
 * Roda a migração (uma vez). marcas: as marcas dos "refazer" com cópia na empresa e as pastas delas
 * ({ refazerPadrao: 'copias-padrao', ... }, de src/previa.js); padrao: src/site/padrao.js.
 * Devolve o resumo ({ empresas, pastas, backups, fotos, padrao }) ou null (já feita).
 */
function migrar({ pastasCopia = {}, padrao = null, todas } = {}) {
  if (feita()) return null;
  const marcas = Object.keys(pastasCopia);
  const empresas = todas || storage.read('leads', []);
  const limparPadrao = Boolean(padrao && padrao.semCapturas) && padraoComFotosDoGoogle(padrao, empresas);
  const semFotos = sitesSemFotos(empresas, pastasCopia);
  let mudadas = 0;
  for (const l of empresas) if (limparEmpresa(l, marcas)) mudadas++;
  const fotos = apagar(path.join(storage.DATA_DIR, 'photos'));
  const pastas = limparPastas(Object.values(pastasCopia), semFotos);
  const backups = limparCopiasDeSeguranca(marcas);
  // O padrão de qualidade: as capturas com fotos do Google saem, e o mesmo site é capturado de novo depois (a conferência
  // mostra blocos neutros no lugar das fotos do Google)
  const p = limparPadrao ? padrao.semCapturas() : null;
  const s = storage.read('settings', {});
  s.migracoes = { ...(s.migracoes || {}), [VERSAO]: { em: new Date().toISOString(), empresas: mudadas, pastas, backups, fotos, padrao: p ? p.leadId : null } };
  storage.save('settings');
  storage.save('leads');
  storage.flush();
  const resumo = { empresas: mudadas, pastas, backups, fotos, padrao: p ? p.leadId : null };
  console.log(`[fotos do Google] migração: ${mudadas} empresa(s) sem fotos guardadas, ${pastas} item(ns) apagado(s) das prévias, ${backups} cópia(s) de segurança limpa(s)${fotos ? ', fotos baixadas apagadas' : ''}${p ? ', padrão será capturado de novo' : ''}.`);
  return resumo;
}

module.exports = { migrar, feita, limparEmpresa, limparPrevia, limparProjeto, limparAssinatura, orientacaoDe, mostravaFotos, padraoComFotosDoGoogle, VERSAO };
