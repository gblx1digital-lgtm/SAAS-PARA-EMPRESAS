/**
 * Fotos autorizadas pela empresa (todos os nichos): enviadas pela GBL na ficha, pelo dono numa página própria (link com
 * prazo, que você pode cancelar) ou importadas do Perfil da Empresa no Google com a permissão do dono (src/gbp.js).
 * Diferente das fotos do Google (só ao vivo, sem guardar e sem a IA ver), estas ficam guardadas e passam pela análise:
 *   1. a conferência e o preparo (src/fotos-reais-sharp.js): formato, medidas, arquivos sem EXIF e as medidas técnicas;
 *   2. a quase igual a outra foto da empresa vira "duplicada" (sem gastar com a IA);
 *   3. a análise da IA (src/fotos-reais-ia.js, uma chamada por foto): categoria, qualidade, pessoas, dados pessoais,
 *      ponto de foco, lado calmo, texto alternativo e o que se vê;
 *   4. as regras decidem: aprovada, revisar (a sua revisão), recusada ou duplicada. Você pode mudar a categoria, a
 *      função na página e o texto alternativo, e aprovar ou recusar.
 * Preparo e análise em filas (uma foto de cada vez em cada uma). Cada foto guarda o registro da autorização: quem
 * autorizou, quando, a versão do texto e se as pessoas das fotos autorizaram o uso da imagem.
 *
 * Arquivos: DATA_DIR/fotos-reais/<empresa>/<foto>-<largura>.webp, <foto>-link.jpg (prévia do link) e <foto>-ia.jpg
 * (pasta 700, arquivos 600). Dados: DATA_DIR/fotos-reais.json. Apagar a empresa apaga as fotos dela.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const storage = require('./storage');
const leads = require('./leads');
const messages = require('./messages');
const prep = require('./fotos-reais-sharp');
const regras = require('./fotos-reais-ia');
const { distancia, QUASE_IGUAIS } = require('./site/barbearia');

/** Limites: fotos guardadas por empresa (todas as origens) e fotos enviadas pelo dono por dia (horário de Brasília). */
const LIMITES = { porEmpresa: 40, donoPorDia: 15 };
// Nos testes, limites menores (FOTOS_REAIS_LIMITES="porEmpresa:5,donoPorDia:3")
if (process.env.NODE_ENV === 'test' && process.env.FOTOS_REAIS_LIMITES) {
  for (const par of String(process.env.FOTOS_REAIS_LIMITES).split(',')) {
    const [k, v] = par.split(':');
    if (k in LIMITES && Number(v) > 0) LIMITES[k] = Number(v);
  }
}
const LINK_DIAS = 14;            // prazo do link do dono
const ID = /^[a-f0-9]{12}$/;
const EMPRESA = /^[A-Za-z0-9][A-Za-z0-9_-]{2,80}$/;
const ARQUIVO = /^(\d{3,4})\.webp$|^(link|ia)\.jpg$/;
const STATUS = { analisando: 'Analisando', aprovada: 'Aprovada', revisar: 'Revisar', recusada: 'Recusada', duplicada: 'Duplicada' };
/** Os textos da autorização (a versão fica gravada em cada foto; mudar o texto pede versão nova). */
const AUTORIZACAO = {
  versao: 1,
  gbl: 'A empresa autorizou o uso destas fotos no site dela (demonstração e site oficial).',
  dono: 'Sou o dono ou responsável pela empresa e autorizo a GBL a usar estas fotos no site da empresa (demonstração e site oficial), com cortes e ajustes de tamanho. Posso pedir a remoção a qualquer momento.',
  gbp: 'Conectei o Perfil da Empresa no Google e autorizo a GBL a importar as fotos publicadas pela empresa para o site dela (demonstração e site oficial). Posso pedir a remoção a qualquer momento.',
  pessoas: 'As pessoas que aparecem nas fotos autorizaram o uso da imagem delas no site.'
};

function erro(status, message) { return Object.assign(new Error(message), { status }); }

// ─── Dados ────────────────────────────────────────────────────────────────────
/** Os dados guardados ({ empresas: { <empresa>: { fotos, link, dono } }, chave }); a chave assina os links do dono. */
function dados() {
  const d = storage.read('fotos-reais', { empresas: {}, chave: '' });
  if (!d.empresas || typeof d.empresas !== 'object') d.empresas = {};
  if (!d.chave) { d.chave = crypto.randomBytes(32).toString('hex'); storage.save('fotos-reais'); }
  return d;
}
function empresa(leadId, criar = false) {
  if (!EMPRESA.test(String(leadId || ''))) return null;
  const d = dados();
  if (!d.empresas[leadId] && criar) d.empresas[leadId] = { fotos: [], link: null, dono: { dia: '', n: 0 } };
  return d.empresas[leadId] || null;
}
const salvar = () => storage.save('fotos-reais');
const pastaDe = (leadId) => path.join(storage.DATA_DIR, 'fotos-reais', leadId);
const novoId = () => crypto.randomBytes(6).toString('hex');
const hoje = (agora = new Date()) => messages.brt(agora).toISOString().slice(0, 10);

/** A categoria, a função e o texto alternativo que valem: os que você escolheu, ou os da análise. */
const categoriaDe = (f) => f.categoria || (f.analise && f.analise.categoria) || '';
const altDe = (f) => f.alt || (f.analise && f.analise.alt) || '';
const funcaoDe = (f, nicho) => f.funcao || regras.funcaoPadrao(categoriaDe(f), nicho);

/** A foto para a tela (sem os dados internos da análise que não interessam). */
function paraTela(f, lead) {
  const nicho = lead && lead.segment;
  return {
    id: f.id, em: f.em, origem: f.origem, status: f.status, rotuloStatus: STATUS[f.status] || f.status, motivo: f.motivo || '',
    duplicadaDe: f.duplicadaDe || '', w: f.w, h: f.h, larguras: f.larguras,
    categoria: categoriaDe(f), categoriaEscolhida: f.categoria || '', categoriaAnalise: (f.analise && f.analise.categoria) || '',
    funcao: funcaoDe(f, nicho), funcaoEscolhida: f.funcao || '', funcaoAutomatica: regras.funcaoPadrao(categoriaDe(f), nicho),
    alt: altDe(f), altEscolhido: f.alt || '', altAnalise: (f.analise && f.analise.alt) || '', problemas: f.problemas || [],
    analise: f.analise ? { qualidade: f.analise.qualidade, pessoas: f.analise.pessoas, ve: f.analise.ve, resumo: f.analise.resumo, ladoCalmo: f.analise.ladoCalmo, foco: f.analise.foco, coresMarca: f.analise.coresMarca } : null,
    pessoasAutorizadas: Boolean(f.autorizacao && f.autorizacao.pessoas), revisada: f.revisada || null,
    cores: (f.medidas && f.medidas.cores) || []
  };
}

/** As fotos da empresa, para a tela (as mais novas primeiro), e a contagem por status. */
function listar(lead) {
  const e = lead && empresa(lead.id);
  const fotos = e ? e.fotos.slice().reverse().map(f => paraTela(f, lead)) : [];
  const contagem = Object.fromEntries(Object.keys(STATUS).map(s => [s, fotos.filter(f => f.status === s).length]));
  return { fotos, contagem, max: LIMITES.porEmpresa };
}

/** As fotos aprovadas da empresa (o montador do site usa só estas). */
function aprovadas(lead) {
  const e = lead && empresa(lead.id);
  return e ? e.fotos.filter(f => f.status === 'aprovada').map(f => ({ ...paraTela(f, lead), medidas: f.medidas, analise: f.analise })) : [];
}

/**
 * Para o robô que refaz o site com as fotos novas (src/previa.js esperaFotos): as aprovadas (id e origem), o momento
 * da última novidade nas fotos da empresa (envio, análise ou revisão sua, em ms) e se alguma ainda está em análise.
 */
function novidades(lead) {
  const e = lead && empresa(lead.id);
  const fotos = e ? e.fotos : [];
  const t = (v) => { const n = Date.parse(v || ''); return Number.isFinite(n) ? n : 0; };
  return {
    aprovadas: fotos.filter(f => f.status === 'aprovada').map(f => ({ id: f.id, origem: f.origem })),
    ultima: fotos.reduce((m, f) => Math.max(m, t(f.em), t(f.analisadaEm), t(f.revisada && f.revisada.em)), 0),
    analisando: fotos.some(f => f.status === 'analisando')
  };
}

/**
 * O registro da autorização das fotos que o site oficial leva (o LEIA-ME do .zip: src/site/exportar.js), na ordem dos
 * ids: a função no site, o texto alternativo, por onde veio, quem autorizou e quando, o texto aceito e a autorização
 * das pessoas que aparecem.
 */
function registros(lead, ids = []) {
  const e = lead && empresa(lead.id);
  if (!e) return [];
  return ids.map(id => e.fotos.find(f => f.id === id)).filter(Boolean).map(f => {
    const a = f.autorizacao || {};
    return {
      id: f.id, origem: f.origem || 'painel', funcao: funcaoDe(f, lead.segment), alt: altDe(f),
      por: a.por || '', nome: a.nome || '', em: a.em || f.em || '', versao: a.versao || 0, texto: a.texto || '',
      pessoas: Boolean(a.pessoas), pessoasEm: a.pessoasEm || ''
    };
  });
}

/** Os ids das fotos aprovadas da empresa (a página confere a cada visita: a foto desaprovada ou removida sai). */
function idsAprovados(lead) {
  const e = lead && empresa(lead.id);
  return new Set(e ? e.fotos.filter(f => f.status === 'aprovada').map(f => f.id) : []);
}

/**
 * O arquivo WebP da foto na largura mais próxima da pedida: a maior até ela; sem nenhuma, a menor. A foto com menos de
 * 1200 px não tem o tamanho 1200 (o preparo não aumenta foto): o site pede 1200 e recebe a maior que existe.
 */
function arquivoMaisProximo(leadId, fotoId, largura) {
  const e = empresa(leadId);
  const f = e && ID.test(String(fotoId || '')) ? e.fotos.find(x => x.id === fotoId) : null;
  const ls = ((f && f.larguras) || []).slice().sort((a, b) => a - b);
  if (!ls.length) return '';
  const w = ls.filter(x => x <= Number(largura)).pop() || ls[0];
  return arquivo(leadId, fotoId, `${w}.webp`);
}

/** Caminho de um arquivo da foto (ou '' se não existir): '<largura>.webp', 'link.jpg' ou 'ia.jpg'. */
function arquivo(leadId, fotoId, nome) {
  if (!EMPRESA.test(String(leadId || '')) || !ID.test(String(fotoId || '')) || !ARQUIVO.test(String(nome || ''))) return '';
  const e = empresa(leadId);
  const f = e && e.fotos.find(x => x.id === fotoId);
  if (!f) return '';
  const m = String(nome).match(/^(\d{3,4})\./);
  if (m && !(f.larguras || []).includes(Number(m[1]))) return '';
  const arq = path.join(pastaDe(leadId), `${fotoId}-${nome}`);
  return fs.existsSync(arq) ? arq : '';
}

// ─── Filas ────────────────────────────────────────────────────────────────────
function fila() {
  let vez = Promise.resolve();
  return (fn) => { const p = vez.then(fn); vez = p.catch(() => {}); return p; };
}
const naFilaDoPreparo = fila();
const naFilaDaAnalise = fila();
let analisesPendentes = 0;

/** Apaga os arquivos de uma foto. */
async function apagarArquivos(leadId, fotoId) {
  if (!EMPRESA.test(String(leadId || '')) || !ID.test(String(fotoId || ''))) return;
  const pasta = pastaDe(leadId);
  let nomes = [];
  try { nomes = await fsp.readdir(pasta); } catch (e) { return; }
  await Promise.all(nomes.filter(n => n.startsWith(`${fotoId}-`)).map(n => fsp.rm(path.join(pasta, n), { force: true })));
}

/** Quantas fotos o dono ainda pode mandar hoje (e no total) — '' se pode, ou o motivo. */
function limiteDoDono(lead, agora = new Date()) {
  const e = empresa(lead && lead.id);
  const total = e ? e.fotos.length : 0;
  if (total >= LIMITES.porEmpresa) return `Chegou no limite de ${LIMITES.porEmpresa} fotos deste site. Fale com a GBL para trocar alguma.`;
  const n = e && e.dono && e.dono.dia === hoje(agora) ? e.dono.n : 0;
  if (n >= LIMITES.donoPorDia) return `Chegou no limite de ${LIMITES.donoPorDia} fotos por dia. Continue amanhã.`;
  return '';
}

/**
 * Recebe uma foto: confere, prepara e guarda com o status "analisando"; a análise vem em seguida (outra fila).
 * origem: 'painel' (a GBL, na ficha), 'dono' (a página do dono) ou 'gbp' (Perfil da Empresa no Google).
 * autorizacao: { pessoas, nome } (nome: quem autorizou, na página do dono). gbp: { local, midia } (para não importar duas vezes).
 * Devolve a foto para a tela ou lança o erro com o status da resposta e uma mensagem clara.
 */
async function adicionar(lead, buf, tipo, { origem = 'painel', autorizacao = {}, gbp = null, agora = new Date() } = {}) {
  if (!lead || !EMPRESA.test(String(lead.id || ''))) throw erro(404, 'Empresa não encontrada.');
  if (!['painel', 'dono', 'gbp'].includes(origem)) throw erro(400, 'Origem da foto inválida.');
  prep.conferir(buf, tipo);
  const e0 = empresa(lead.id);
  if (e0 && e0.fotos.length >= LIMITES.porEmpresa) throw erro(409, `Esta empresa já tem ${LIMITES.porEmpresa} fotos. Remova alguma antes de enviar outra.`);
  if (origem === 'dono') { const lim = limiteDoDono(lead, agora); if (lim) throw erro(429, lim); }
  const foto = await naFilaDoPreparo(async () => {
    const e = empresa(lead.id, true);
    if (e.fotos.length >= LIMITES.porEmpresa) throw erro(409, `Esta empresa já tem ${LIMITES.porEmpresa} fotos. Remova alguma antes de enviar outra.`);
    if (gbp && e.fotos.some(f => f.gbp && f.gbp.midia === gbp.midia)) throw erro(409, 'Esta foto do Perfil da Empresa já foi importada.');
    const pasta = pastaDe(lead.id);
    await fsp.mkdir(pasta, { recursive: true, mode: 0o700 });
    await fsp.chmod(pasta, 0o700).catch(() => {});
    const id = novoId();
    const r = await prep.preparar(buf, tipo, pasta, id);
    // A empresa pode ter sido apagada durante o preparo
    if (!leads.find(lead.id)) { await apagarArquivos(lead.id, id); throw erro(404, 'Empresa não encontrada.'); }
    const f = {
      id, em: agora.toISOString(), origem,
      autorizacao: {
        versao: AUTORIZACAO.versao, por: origem === 'painel' ? 'gbl' : origem, em: agora.toISOString(),
        texto: AUTORIZACAO[origem === 'painel' ? 'gbl' : origem], pessoas: Boolean(autorizacao.pessoas),
        ...(autorizacao.nome ? { nome: String(autorizacao.nome).replace(/\s+/g, ' ').trim().slice(0, 80) } : {})
      },
      w: r.w, h: r.h, formato: r.formato, larguras: r.larguras, alfa: r.alfa, medidas: r.medidas, problemas: r.problemas,
      status: 'analisando', motivo: '', analise: null, categoria: '', funcao: '', alt: '',
      ...(gbp ? { gbp: { local: String(gbp.local || '').slice(0, 200), midia: String(gbp.midia || '').slice(0, 300) } } : {})
    };
    const empresaAgora = empresa(lead.id, true);
    empresaAgora.fotos.push(f);
    if (origem === 'dono') {
      const dia = hoje(agora);
      empresaAgora.dono = empresaAgora.dono && empresaAgora.dono.dia === dia ? { dia, n: empresaAgora.dono.n + 1 } : { dia, n: 1 };
    }
    salvar();
    return f;
  });
  analisarDepois(lead.id, foto.id);
  return paraTela(foto, lead);
}

/** Põe a análise da foto na fila (sem esperar). */
function analisarDepois(leadId, fotoId) {
  analisesPendentes++;
  naFilaDaAnalise(() => analisar(leadId, fotoId))
    .catch(e => console.error('[fotos-reais] análise:', e && (e.code || e.message)))
    .finally(() => { analisesPendentes--; });
}

/**
 * Analisa uma foto: quase igual a outra da empresa vira "duplicada" (sem chamar a IA); senão, a IA analisa e as regras
 * decidem. Sem a IA (sem chave, limite do mês ou erro), a foto vai para a sua revisão com o motivo.
 */
async function analisar(leadId, fotoId) {
  const lead = leads.find(leadId);
  const e = empresa(leadId);
  const f = e && e.fotos.find(x => x.id === fotoId);
  if (!lead || !f) return null;
  const antes = e.fotos.slice(0, e.fotos.indexOf(f)).filter(o => ['aprovada', 'revisar', 'analisando'].includes(o.status));
  const igual = f.medidas && antes.find(o => o.medidas && distancia(o.medidas.dh, f.medidas.dh) <= QUASE_IGUAIS);
  if (igual) {
    Object.assign(f, { status: 'duplicada', motivo: 'Quase igual a outra foto desta empresa.', duplicadaDe: igual.id });
    salvar();
    return f;
  }
  const ia = require('./ia');
  let analise = null, motivoSemIA = '';
  if (!ia.configurada()) motivoSemIA = 'A IA não está ligada (falta a chave ANTHROPIC_API_KEY)';
  else {
    try {
      const base64 = (await fsp.readFile(path.join(pastaDe(leadId), `${fotoId}-ia.jpg`))).toString('base64');
      const r = await ia.analisarFoto(lead, f, base64);
      analise = r.analise;
      f.custoIa = Math.round((Number(f.custoIa) || 0) * 1e6 + r.custo * 1e6) / 1e6;
      f.servidoPor = r.servidoPor;
    } catch (err) {
      motivoSemIA = `A IA não analisou (${String(err && err.message || err).replace(/\.$/, '').slice(0, 160)})`;
    }
  }
  // A foto pode ter sido removida durante a análise
  const ainda = empresa(leadId);
  if (!ainda || !ainda.fotos.includes(f)) return null;
  f.analise = analise;
  f.analisadaEm = new Date().toISOString();
  if (analise) {
    const d = regras.decidir({ analise, tecnicos: f.problemas || [], nicho: lead.segment, pessoas: f.autorizacao && f.autorizacao.pessoas });
    f.status = d.status;
    f.motivo = d.motivo;
    delete f.erroAnalise;
  } else {
    f.status = 'revisar';
    f.motivo = `${motivoSemIA}: confira e aprove, ou peça a análise de novo.`;
    f.erroAnalise = motivoSemIA;
  }
  salvar();
  return f;
}

/** Pede a análise de novo (depois de ligar a IA, por exemplo). Devolve a foto para a tela. */
function analisarDeNovo(lead, fotoId) {
  const e = lead && empresa(lead.id);
  const f = e && e.fotos.find(x => x.id === fotoId);
  if (!f) throw erro(404, 'Foto não encontrada.');
  if (f.status === 'analisando') throw erro(409, 'Esta foto já está sendo analisada.');
  Object.assign(f, { status: 'analisando', motivo: '' });
  delete f.duplicadaDe;
  salvar();
  analisarDepois(lead.id, f.id);
  return paraTela(f, lead);
}

/**
 * As suas mudanças numa foto: { categoria, funcao, alt } ('' volta para a da análise) e { status: 'aprovada' | 'recusada' }
 * (aprovar ou recusar à mão; pessoas: true registra que as pessoas da foto autorizaram). Devolve a foto para a tela.
 */
function atualizar(lead, fotoId, mudancas = {}, agora = new Date()) {
  const e = lead && empresa(lead.id);
  const f = e && e.fotos.find(x => x.id === fotoId);
  if (!f) throw erro(404, 'Foto não encontrada.');
  const m = mudancas || {};
  if (m.categoria !== undefined) {
    if (m.categoria !== '' && !regras.CATEGORIAS[m.categoria]) throw erro(400, 'Categoria inválida.');
    f.categoria = m.categoria;
  }
  if (m.funcao !== undefined) {
    if (m.funcao !== '' && !regras.funcoesDo(lead.segment).includes(m.funcao)) throw erro(400, 'Função inválida para este nicho.');
    f.funcao = m.funcao;
  }
  if (m.alt !== undefined) f.alt = regras.limparAlt(m.alt);
  if (m.pessoas === true) f.autorizacao = { ...f.autorizacao, pessoas: true, pessoasEm: agora.toISOString() };
  if (m.status !== undefined) {
    if (!['aprovada', 'recusada'].includes(m.status)) throw erro(400, 'Status inválido: aprove ou recuse.');
    if (f.status === 'analisando') throw erro(409, 'Espere a análise terminar.');
    const a = f.analise;
    if (m.status === 'aprovada') {
      if (a && a.impropria) throw erro(422, 'Foto imprópria não pode entrar no site.');
      if (lead.segment === 'odontologia' && (categoriaDe(f) === 'resultados' || (a && a.pessoas.paciente))) {
        throw erro(422, 'Na odontologia, foto de paciente ou de resultado de tratamento não entra no site.');
      }
      // Crianças (LGPD, art. 14): só com a autorização dos responsáveis
      if (a && a.pessoas.criancas && !(f.autorizacao && f.autorizacao.pessoas)) {
        throw erro(422, 'Aparecem crianças: marque que os responsáveis por elas autorizaram o uso da imagem antes de aprovar.');
      }
      if (a && a.pessoas.identificaveis && !(f.autorizacao && f.autorizacao.pessoas)) {
        throw erro(422, 'Aparecem pessoas que dá para reconhecer: marque que elas autorizaram o uso da imagem antes de aprovar.');
      }
    }
    f.revisada = { em: agora.toISOString(), de: f.status, para: m.status };
    f.status = m.status;
    f.motivo = m.status === 'aprovada' ? 'Aprovada por você.' : 'Recusada por você.';
  }
  salvar();
  return paraTela(f, lead);
}

/** Remove a foto (os arquivos e o registro). */
async function remover(lead, fotoId) {
  const e = lead && empresa(lead.id);
  const i = e ? e.fotos.findIndex(x => x.id === fotoId) : -1;
  if (i < 0) throw erro(404, 'Foto não encontrada.');
  e.fotos.splice(i, 1);
  salvar();
  await apagarArquivos(lead.id, fotoId);
  return true;
}

/** Apaga todas as fotos da empresa (ao apagar a empresa). */
async function apagarDaEmpresa(leadId) {
  if (!EMPRESA.test(String(leadId || ''))) return;
  const d = dados();
  if (d.empresas[leadId]) { delete d.empresas[leadId]; salvar(); }
  await fsp.rm(pastaDe(leadId), { recursive: true, force: true }).catch(() => {});
}

// ─── Link do dono (/p/<site>/fotos?t=...) ─────────────────────────────────────
const assinar = (leadId, n, exp) => crypto.createHmac('sha256', dados().chave).update(`fotos-dono:${leadId}:${n}:${exp}`).digest('base64url').slice(0, 32);
const tokenDe = (leadId, link) => `${link.expira.toString(36)}.${link.n}.${assinar(leadId, link.n, link.expira)}`;

/** O link do dono que vale agora ({ token, expira }) ou null. */
function linkAtual(lead, agora = Date.now()) {
  const e = lead && empresa(lead.id);
  const l = e && e.link;
  if (!l || l.cancelado || !(l.expira > agora)) return null;
  return { token: tokenDe(lead.id, l), expira: new Date(l.expira).toISOString(), criado: l.criado };
}

/** Cria um link novo para o dono (o anterior deixa de valer). Devolve { token, expira }. */
function criarLink(lead, agora = Date.now()) {
  if (!lead || !EMPRESA.test(String(lead.id || ''))) throw erro(404, 'Empresa não encontrada.');
  const e = empresa(lead.id, true);
  e.link = { n: crypto.randomBytes(12).toString('base64url'), criado: new Date(agora).toISOString(), expira: agora + LINK_DIAS * 86400000 };
  salvar();
  return linkAtual(lead, agora);
}

/** Cancela o link do dono. */
function cancelarLink(lead, agora = Date.now()) {
  const e = lead && empresa(lead.id);
  if (e && e.link) { e.link.cancelado = new Date(agora).toISOString(); salvar(); }
  return true;
}

/** Confere o token do link: 'ok', 'vencido' (vencido ou cancelado) ou 'invalido'. */
function conferirToken(lead, token, agora = Date.now()) {
  const m = String(token || '').match(/^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{32})$/);
  const e = lead && empresa(lead.id);
  if (!m || !e) return 'invalido';
  const exp = parseInt(m[1], 36);
  const a = Buffer.from(m[3]), b = Buffer.from(assinar(lead.id, m[2], exp));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return 'invalido';
  // Assinatura certa: um link que existiu. Vale só o link atual, sem cancelar e dentro do prazo
  if (!e.link || m[2] !== e.link.n || exp !== e.link.expira || e.link.cancelado || !(exp > agora)) return 'vencido';
  return 'ok';
}

/** As fotos que o dono mandou (para a página dele): id, status e o motivo, sem a análise. */
function doDono(lead) {
  const e = lead && empresa(lead.id);
  return e ? e.fotos.filter(f => f.origem !== 'painel').slice().reverse().map(f => ({
    id: f.id, em: f.em, origem: f.origem, status: f.status, rotuloStatus: STATUS[f.status] || f.status,
    motivo: f.status === 'recusada' || f.status === 'duplicada' ? f.motivo : '', w: f.w, h: f.h
  })) : [];
}

/** As mídias do Perfil da Empresa que já foram importadas para a empresa (para não importar de novo). */
function midiasImportadas(leadId) {
  const e = empresa(leadId);
  return new Set(e ? e.fotos.filter(f => f.gbp && f.gbp.midia).map(f => f.gbp.midia) : []);
}

/** Quantas análises estão na fila (os testes esperam a fila esvaziar). */
const pendentes = () => analisesPendentes;
async function esperarAnalises() {
  while (analisesPendentes > 0) await new Promise(r => setTimeout(r, 20));
}

module.exports = {
  LIMITES, LINK_DIAS, STATUS, AUTORIZACAO, ID,
  listar, aprovadas, novidades, registros, idsAprovados, arquivo, arquivoMaisProximo, adicionar, analisar, analisarDeNovo, atualizar, remover, apagarDaEmpresa,
  linkAtual, criarLink, cancelarLink, conferirToken, doDono, limiteDoDono, pastaDe, categoriaDe, altDe, funcaoDe,
  midiasImportadas, pendentes, esperarAnalises
};
