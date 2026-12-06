/**
 * Banco de imagens ilustrativas da odontologia (src/site/ilustrativas/odontologia/): fotos licenciadas do Pexels,
 * conferidas uma a uma e preparadas uma vez só por scripts/ilustrativas-odontologia.js. Nenhuma visita ao site
 * chama o Pexels: os arquivos ficam no sistema (/p/arquivos/od/<arquivo>) e vão no .zip (assets/ilustrativas/).
 *
 * Regras (o código garante e os testes conferem):
 * - toda foto do banco sai com o selo "Imagem ilustrativa" (selo());
 * - nunca no lugar do dentista ou da equipe, nunca na galeria da estrutura e nunca como resultado de tratamento
 *   (exigirPapel); nos tratamentos de estética, só fotos de objetos;
 * - com o nome de um dentista na empresa, nenhuma foto mostra profissional (para ninguém achar que é ele);
 * - criança só nas identidades infantil e familiar; a mesma sessão de fotos (série) só uma vez por página.
 *
 * A escolha é determinística (hash de encontro pela chave da clínica): a mesma clínica vê sempre as mesmas fotos,
 * clínicas diferentes recebem fotos diferentes e uma foto nova no catálogo muda só poucas clínicas.
 */
const fs = require('fs');
const path = require('path');

const PASTA = path.join(__dirname, 'ilustrativas', 'odontologia');
const USOS = ['topo', 'final', 'sobre', 'experiencia', 'tratamento'];
const PESSOAS = ['nenhuma', 'maos', 'paciente-adulto', 'paciente-crianca', 'profissional-costas', 'profissional-mascara'];
const IDENTIDADES = ['sofisticada', 'moderna', 'familiar', 'especializada', 'multidisciplinar', 'altopadrao', 'infantil'];
const FOCOS = ['centro', 'topo', 'baixo', 'esquerda', 'direita'];
const LARGURAS = [480, 800, 1200, 1920];
const NOME = /^([a-z]+-\d+)-[0-9a-f]{8}-(480|800|1200|1920|og)\.(webp|jpg)$/;
const SELO = 'Imagem ilustrativa';

// Quem pode aparecer em cada lugar do site
const PAPEIS = {
  topo: ['nenhuma', 'paciente-adulto', 'paciente-crianca'],
  extra: ['nenhuma', 'maos', 'paciente-adulto', 'paciente-crianca'],
  sobre: ['maos', 'paciente-adulto', 'paciente-crianca'],
  experiencia: ['maos', 'paciente-adulto', 'paciente-crianca', 'profissional-mascara', 'profissional-costas'],
  final: ['nenhuma', 'maos', 'paciente-adulto', 'paciente-crianca'],
  tratamento: ['nenhuma', 'maos']
};
// Lugares em que uma foto do banco nunca entra (pediriam uma pessoa ou um lugar de verdade)
const PROIBIDOS = ['equipe', 'profissional', 'retrato', 'estrutura', 'galeria', 'resultado'];
// Tratamentos de estética: a foto nunca pode parecer resultado, então só objetos (escala de cor, modelo)
const ESTETICOS = ['clareamento', 'estetica', 'facetas', 'harmonizacao'];
// Tema da foto de cada tratamento → temas aceitos, em ordem (src/site/odontologia-tratamentos.js)
const CADEIA = {
  escova: ['escova', 'cuidado', 'instrumentos'],
  instrumentos: ['instrumentos', 'cuidado', 'sala'],
  modelo: ['modelo', 'instrumentos'],
  // Estética: só a escala de cor (um modelo de implante ou prótese não combina); faltando, o cartão mostra o ícone
  escala: ['escala'],
  alinhador: ['alinhador', 'modelo'],
  sala: ['sala', 'instrumentos']
};
// Abertura em tela cheia (texto branco sobre a foto): só foto deitada e escura o bastante para o véu
const LUZ_IMERSIVA = 0.66;
const CRIANCA = ['infantil', 'familiar'];

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const deitada = (f) => f.w > f.h;

// ─── Catálogo ─────────────────────────────────────────────────────────────────
/** Confere o catálogo inteiro. Qualquer problema: erro (o site volta à composição sem foto). */
function validar(cat, { conferirArquivos = true } = {}) {
  if (!cat || cat.versao !== 1 || !Array.isArray(cat.fotos) || !cat.fotos.length) throw new Error('catálogo sem fotos');
  const porId = new Map();
  const porArquivo = new Map();
  for (const f of cat.fotos) {
    const erro = (m) => { throw new Error(`${f && f.id}: ${m}`); };
    if (!f || !/^[a-z]+-\d+$/.test(f.id || '') || porId.has(f.id)) erro('id inválido ou repetido');
    if (!/^[a-z]+$/.test(f.tema || '') || !f.id.startsWith(`${f.tema}-`)) erro('tema');
    if (!PESSOAS.includes(f.pessoas)) erro('pessoas');
    if (!Array.isArray(f.usos) || !f.usos.length || f.usos.some(u => !USOS.includes(u))) erro('usos');
    if (!Array.isArray(f.identidades) || !f.identidades.length || f.identidades.some(i => !IDENTIDADES.includes(i))) erro('identidades');
    if (!FOCOS.includes(f.foco)) erro('foco');
    if (!(Number.isInteger(f.w) && f.w > 0 && Number.isInteger(f.h) && f.h > 0)) erro('medidas');
    if (!(typeof f.luz === 'number' && f.luz >= 0 && f.luz <= 1)) erro('luz');
    if (!/^[0-9a-f]{22}$/.test(f.dh || '')) erro('assinatura');
    if (!Number.isInteger(f.veu) || f.veu < 0 || f.veu > 3) erro('véu');
    if (typeof f.alt !== 'string' || f.alt.length < 12 || f.alt.length > 120) erro('texto alternativo');
    if (!/^https:\/\/www\.pexels\.com\/photo\/[a-z0-9-]+-\d+\/$/.test(f.pagina || '')) erro('página');
    if (f.tratamentos && (!Array.isArray(f.tratamentos) || f.tratamentos.some(t => !/^[a-z]+$/.test(t)))) erro('tratamentos');
    if (f.serie && !/^[a-z0-9-]+$/.test(f.serie)) erro('série');
    const arq = f.arquivos || {};
    if (!arq['480'] || !arq['800']) erro('faltam as larguras 480 e 800');
    for (const [chave, nome] of Object.entries(arq)) {
      const m = NOME.exec(nome || '');
      if (!m || m[1] !== f.id || m[2] !== chave || (chave === 'og') !== (m[3] === 'jpg')) erro(`arquivo ${nome}`);
      if (conferirArquivos && !fs.existsSync(path.join(PASTA, nome))) erro(`falta o arquivo ${nome}`);
      porArquivo.set(nome, f);
    }
    if ((f.usos.includes('topo') || f.usos.includes('final')) && !arq.og) erro('falta a prévia do link (og)');
    porId.set(f.id, f);
  }
  return { fonte: cat.fonte || 'Pexels', licenca: cat.licenca || '', fotos: cat.fotos, porId, porArquivo };
}

let cache; // undefined: ainda não leu; null: indisponível
function carregar() {
  try {
    return validar(JSON.parse(fs.readFileSync(path.join(PASTA, 'catalogo.json'), 'utf8')));
  } catch (e) {
    console.warn(`[ilustrativas] banco de imagens indisponível: ${e.message}`);
    return null;
  }
}
/** O catálogo validado (uma vez) ou null. */
function catalogo() {
  if (cache === undefined) cache = carregar();
  return cache;
}
/** Testes: troca o catálogo (undefined volta ao verdadeiro; null desliga o banco). */
function _usar(cat) {
  if (cat === undefined || cat === null) { cache = cat; return; }
  try { cache = validar(cat, { conferirArquivos: false }); } catch (e) { cache = null; }
}

/** Arquivo do banco para a rota /p/arquivos/od/<nome>: só os do catálogo (lista fechada). */
function arquivo(nome) {
  const cat = catalogo();
  if (!cat || typeof nome !== 'string' || !NOME.test(nome) || !cat.porArquivo.has(nome)) return null;
  return { caminho: path.join(PASTA, nome), tipo: nome.endsWith('.jpg') ? 'image/jpeg' : 'image/webp' };
}

/** As rotas da página servem o banco? (prévia e .zip sim; as páginas do agendamento não precisam) */
const disponivel = (r) => Boolean(catalogo() && r && typeof r.odBanco === 'function');
const foto = (id) => { const cat = catalogo(); return (cat && cat.porId.get(id)) || null; };

// ─── Escolha ──────────────────────────────────────────────────────────────────
/** Pontuação do hash de encontro (FNV-1a com mistura final, para espalhar bem). */
function pontuacao(chave, papel, id) {
  const s = `${chave}|${papel}|${id}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

/** Erro ao pedir foto do banco para um lugar que precisa de pessoa ou lugar de verdade. */
function exigirPapel(papel) {
  if (PROIBIDOS.includes(papel)) throw new Error(`O banco de imagens ilustrativas não pode ser usado em "${papel}": esse lugar mostra só fotos reais e autorizadas.`);
  if (!PAPEIS[papel]) throw new Error(`Lugar desconhecido para imagem ilustrativa: ${papel}`);
}

/** Composições da abertura que uma foto aceita (tela cheia: deitada e escura o bastante). */
function serveNaAbertura(f, comp) {
  if (comp === 'imersiva') return deitada(f) && f.luz <= LUZ_IMERSIVA;
  return true;
}

/**
 * Fotos do banco para uma clínica.
 * - chave: identifica a clínica (o código do lead); idt: identidade visual; pessoa: a empresa tem o nome de um dentista;
 * - topo: composições da abertura em ordem de preferência (['arco', 'editorial']...), ou vazio quando a abertura já
 *   tem foto real; extrasTopo: fotos a mais da abertura (um número ou, por composição, { mosaico: 2 });
 * - sobre, experiencia, final: true quando o lugar precisa de foto do banco; sobreDeitada (o "Sobre" em faixa larga)
 *   e finalDeitada (a chamada final de ponta a ponta; false no final dividido, que aceita foto em pé) pedem foto deitada;
 * - tratamentos: [{ id, tema }] na ordem da página (id da biblioteca; tema da foto);
 * - evitar: assinaturas (dh) das fotos reais da página (nada quase igual a elas);
 * - poupar (só a estrutura própria): os lugares escolhidos antes preferem as fotos que não servem aos seguintes (a
 *   clínica e o final), para o banco pequeno de uma identidade não deixar o final sem foto;
 * - recentes (só o motor de direção criativa): os ids das fotos do banco que os últimos sites mostram, do site mais novo
 *   ao mais velho. Cada lugar prefere uma foto fora da lista e, sem ela, a usada há mais tempo (nada deixa de caber).
 * Devolve { comp, topo, extras, sobre, experiencia, final, tratamentos: [foto|null], usadas: [foto] }.
 */
function escolher({ chave, idt, pessoa = false, topo = [], extrasTopo = 0, sobre = false, sobreDeitada = false, experiencia = false, final = false, finalDeitada = true, tratamentos = [], evitar = [], poupar = false, recentes = [] } = {}) {
  const vazio = { comp: null, topo: null, extras: [], sobre: null, experiencia: null, final: null, tratamentos: tratamentos.map(() => null), usadas: [] };
  const cat = catalogo();
  if (!cat) return vazio;
  const { distancia } = require('./barbearia');
  const chaveTxt = String(chave || '');
  const usadas = [];
  const series = new Set();
  const assinaturas = (evitar || []).filter(Boolean);
  const livre = (f) => !usadas.includes(f) && !(f.serie && series.has(f.serie)) && !assinaturas.some(a => distancia(a, f.dh) <= 10);
  const podePessoa = (f, papel) => {
    if (!PAPEIS[papel].includes(f.pessoas)) return false;
    if (f.pessoas === 'paciente-crianca' && !CRIANCA.includes(idt)) return false;
    if (pessoa && f.pessoas.startsWith('profissional')) return false;
    return true;
  };
  const candidatas = (papel, uso, extra = () => true) => cat.fotos.filter(f => f.usos.includes(uso) && f.identidades.includes(idt) && podePessoa(f, papel) && livre(f) && extra(f));
  // recentes: a foto usada num site mais novo fica para depois (posição na lista; fora dela, nunca usada)
  const idade = new Map();
  (recentes || []).forEach((id, i) => { if (!idade.has(id)) idade.set(id, i); });
  const semUso = (lista) => {
    if (!idade.size || !lista.length) return lista;
    const nota = (f) => (idade.has(f.id) ? idade.get(f.id) : Infinity);
    const max = Math.max(...lista.map(nota));
    return lista.filter(f => nota(f) === max);
  };
  const melhor = (lista, papel) => semUso(lista).reduce((a, f) => (!a || pontuacao(chaveTxt, papel, f.id) > pontuacao(chaveTxt, papel, a.id) ? f : a), null);
  const usar = (f) => {
    if (!f) return null;
    usadas.push(f);
    if (f.serie) series.add(f.serie);
    assinaturas.push(f.dh);
    return f;
  };
  // poupar: a foto que ainda serve à clínica ou ao final fica para eles quando há outra
  const serveSobre = (f) => sobre && f.usos.includes('sobre') && f.identidades.includes(idt) && podePessoa(f, 'sobre') && (!sobreDeitada || deitada(f));
  const serveFinal = (f) => final && f.usos.includes('final') && f.identidades.includes(idt) && podePessoa(f, 'final') && (!finalDeitada || deitada(f));
  const poupando = (lista, guardar) => {
    if (!poupar) return lista;
    const outras = lista.filter(f => !guardar.some(g => g(f)));
    return outras.length ? outras : lista;
  };

  const r = { ...vazio, tratamentos: [] };
  for (const comp of topo || []) {
    // Arco: a foto em pé preenche melhor a forma alta; editorial: a faixa larga pede foto deitada
    const lista = candidatas('topo', 'topo', f => serveNaAbertura(f, comp));
    const preferidas = comp === 'arco' ? lista.filter(f => !deitada(f)) : comp === 'editorial' ? lista.filter(deitada) : lista;
    const f = melhor(preferidas.length ? preferidas : lista, `topo-${comp}`);
    if (f) { r.comp = comp; r.topo = usar(f); break; }
  }
  // extrasTopo: um número ou, por composição, { mosaico: 2 } (só a composição escolhida leva fotos a mais)
  const nExtras = extrasTopo && typeof extrasTopo === 'object' ? (extrasTopo[r.comp] || 0) : (extrasTopo || 0);
  if (r.topo) for (let i = 0; i < nExtras; i++) {
    const f = melhor(poupando(cat.fotos.filter(x => x.identidades.includes(idt) && ['topo', 'sobre', 'experiencia'].some(u => x.usos.includes(u)) && podePessoa(x, 'extra') && livre(x)), [serveSobre, serveFinal]), `extra-${i}`);
    if (f) r.extras.push(usar(f));
  }
  if (experiencia) r.experiencia = usar(melhor(poupando(candidatas('experiencia', 'experiencia'), [serveSobre, serveFinal]), 'experiencia'));
  if (sobre) {
    const todas = candidatas('sobre', 'sobre', sobreDeitada ? deitada : undefined);
    let lista = poupando(todas, [serveFinal]);
    // A clínica em faixa (de ponta a ponta, só na estrutura própria) prefere as fotos com o arquivo de 1920 px, para
    // não perder a nitidez nas telas grandes; uma que serve ao final só quando sobra outra para ele
    if (sobreDeitada && poupar) {
      const finais = final ? candidatas('final', 'final', finalDeitada ? deitada : undefined) : [];
      const sobraFinal = (f) => !final || finais.some(g => g !== f && !(f.serie && g.serie === f.serie) && distancia(f.dh, g.dh) > 10);
      const largas = todas.filter(f => f.arquivos[1920] && (lista.includes(f) || sobraFinal(f)));
      if (largas.length) lista = largas;
    }
    r.sobre = usar(melhor(lista, 'sobre'));
  }
  if (final) r.final = usar(melhor(candidatas('final', 'final', finalDeitada ? deitada : undefined), 'final'));
  for (const t of tratamentos) {
    const id = String((t && t.id) || 'geral');
    const ok = (f) => f.usos.includes('tratamento') && podePessoa(f, 'tratamento') && (!ESTETICOS.includes(id) || f.pessoas === 'nenhuma') && livre(f);
    const papel = `tratamento-${id}`;
    const dicas = (f) => (f.tratamentos || []).indexOf(id);
    let f = melhor(cat.fotos.filter(x => ok(x) && dicas(x) === 0), papel) || melhor(cat.fotos.filter(x => ok(x) && dicas(x) > 0), papel);
    for (const tema of CADEIA[t && t.tema] || []) {
      if (f) break;
      f = melhor(cat.fotos.filter(x => ok(x) && x.tema === tema), papel);
    }
    r.tratamentos.push(usar(f));
  }
  r.usadas = usadas;
  return r;
}

// ─── Na página ────────────────────────────────────────────────────────────────
/** Endereço de um arquivo do banco (prévia: /p/arquivos/od/...; .zip: assets/ilustrativas/...). */
const url = (r, nome) => r.odBanco(nome);

/** <img> de uma foto do banco, com as larguras que ela tem (até max). */
function img(r, f, { sizes = '100vw', cls = '', eager = false, max = 1920, alt } = {}) {
  const ws = LARGURAS.filter(w => f.arquivos[w] && w <= max);
  const base = ws.includes(800) ? 800 : ws[ws.length - 1];
  return `<img class="od-ilus-img${cls ? ` ${cls}` : ''}" src="${esc(url(r, f.arquivos[base]))}" srcset="${ws.map(w => `${esc(url(r, f.arquivos[w]))} ${w}w`).join(', ')}" sizes="${esc(sizes)}" width="800" height="${Math.round(800 * f.h / f.w)}" alt="${esc(alt == null ? f.alt : alt)}" data-ilustrativa="${esc(f.id)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="${eager ? 'sync' : 'async'}">`;
}
/** O selo que acompanha toda foto do banco (plural: um selo só para uma colagem de fotos). */
const selo = (cls = '', { plural = false } = {}) => `<span class="od-aviso-ilus${cls ? ` ${cls}` : ''}">${plural ? 'Imagens ilustrativas' : SELO}</span>`;
/** Primeira largura do srcset (para o preload da abertura). */
function preload(r, f, sizes) {
  const ws = LARGURAS.filter(w => f.arquivos[w]);
  return `<link rel="preload" as="image" href="${esc(url(r, f.arquivos[800] || f.arquivos[ws[0]]))}" imagesrcset="${ws.map(w => `${esc(url(r, f.arquivos[w]))} ${w}w`).join(', ')}" imagesizes="${esc(sizes)}" fetchpriority="high">`;
}

/** Arquivos do banco citados num texto (HTML ou CSS), na ordem em que aparecem, sem repetir. */
function usadas(texto) {
  const cat = catalogo();
  if (!cat) return [];
  const nomes = String(texto || '').match(/[a-z]+-\d+-[0-9a-f]{8}-(?:480|800|1200|1920|og)\.(?:webp|jpg)/g) || [];
  return [...new Set(nomes)].filter(n => cat.porArquivo.has(n));
}
/** Fotos (do catálogo) a que esses arquivos pertencem. */
function fotosDosArquivos(nomes) {
  const cat = catalogo();
  if (!cat) return [];
  return [...new Set(nomes.map(n => cat.porArquivo.get(n)).filter(Boolean))];
}
/** Linhas do LEIA-ME do .zip: licença e a página de cada foto. */
function creditos(fotos) {
  const cat = catalogo();
  if (!cat || !fotos.length) return [];
  return [
    `- ${fotos.length === 1 ? 'Uma imagem ilustrativa' : `${fotos.length} imagens ilustrativas`} do banco ${cat.fonte} (licença de uso livre, inclusive comercial, sem atribuição`,
    `  obrigatória: ${cat.licenca}). No site, todas aparecem com o selo "${SELO}".`,
    '- Elas não mostram o consultório, a equipe nem resultados de tratamento. Não troque o selo nem use essas imagens',
    '  como se fossem do consultório. Quando houver fotos próprias autorizadas, envie na ficha e exporte de novo.',
    ...fotos.map(f => `  · ${f.alt} — ${f.pagina}`)
  ];
}

module.exports = {
  PASTA, PAPEIS, PROIBIDOS, ESTETICOS, CADEIA, LUZ_IMERSIVA, SELO,
  catalogo, arquivo, disponivel, foto, escolher, exigirPapel, serveNaAbertura, pontuacao, url, img, selo, preload, usadas, fotosDosArquivos, creditos, _usar
};
