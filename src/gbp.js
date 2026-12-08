/**
 * Importação das fotos do Perfil da Empresa no Google (Google Business Profile), com a permissão do dono.
 * Liga só com GBP_CLIENT_ID e GBP_CLIENT_SECRET (o cliente OAuth do Google Cloud, tipo "Aplicativo da Web", com o
 * retorno <endereço do sistema>/oauth/gbp/retorno) e o endereço público do sistema (PREVIA_URL ou o domínio da Railway).
 *
 * Como funciona (na página do dono, /p/<site>/fotos):
 *   1. "Conectar o Perfil da Empresa": o dono entra na conta Google dele e permite o acesso (business.manage), com PKCE.
 *      O pedido vale 10 minutos e só uma vez.
 *   2. No retorno, o sistema troca o código pelo acesso (só na memória: nada é guardado), procura entre os perfis da
 *      conta o que tem o mesmo Place ID da empresa e confere o papel: só dono ou gerente do perfil.
 *   3. Lista só as mídias publicadas pela empresa (nunca as dos clientes: a lista de clientes nem é chamada), até 30
 *      fotos, e cancela o acesso na hora (revoke). As fotos são baixadas e entram na fila do preparo e da análise
 *      (src/fotos-reais.js), com o registro da autorização.
 */
const crypto = require('crypto');
const fotosReais = require('./fotos-reais');

const TESTE = process.env.NODE_ENV === 'test';
const ESCOPO = 'https://www.googleapis.com/auth/business.manage';
const MAX_FOTOS = 30;
const PRAZO_MS = 10 * 60 * 1000;
const PAPEIS_OK = ['PRIMARY_OWNER', 'OWNER', 'MANAGER'];
// Ordem de preferência das categorias das fotos da empresa (as primeiras entram antes)
const ORDEM = ['COVER', 'EXTERIOR', 'INTERIOR', 'AT_WORK', 'TEAMS', 'PRODUCT', 'FOOD_AND_DRINK', 'COMMON_AREA', 'ROOMS', 'ADDITIONAL', 'LOGO', 'PROFILE', 'MENU'];

const url = (nome, padrao) => String(process.env[nome] || '').trim().replace(/\/+$/, '') || padrao;
const end = () => ({
  auth: url('GBP_AUTH_URL', 'https://accounts.google.com/o/oauth2/v2/auth'),
  token: url('GBP_TOKEN_URL', 'https://oauth2.googleapis.com/token'),
  revoke: url('GBP_REVOKE_URL', 'https://oauth2.googleapis.com/revoke'),
  contas: url('GBP_CONTAS_URL', 'https://mybusinessaccountmanagement.googleapis.com/v1'),
  locais: url('GBP_LOCAIS_URL', 'https://mybusinessbusinessinformation.googleapis.com/v1'),
  midia: url('GBP_MIDIA_URL', 'https://mybusiness.googleapis.com/v4')
});
const clienteId = () => String(process.env.GBP_CLIENT_ID || '').trim();
const segredo = () => String(process.env.GBP_CLIENT_SECRET || '').trim();
const base = () => require('./previa').base();
const retornoUrl = () => String(process.env.GBP_REDIRECT_URI || '').trim() || (base() ? `${base()}/oauth/gbp/retorno` : '');

/** O Perfil da Empresa está configurado? (cliente OAuth e endereço público) */
function configurado() {
  if (!clienteId() || !segredo() || !retornoUrl()) return false;
  // Nos testes, só o Google falso
  if (TESTE && !process.env.GBP_TOKEN_URL) return false;
  return true;
}

function erro(status, message) { return Object.assign(new Error(message), { status }); }

// Pedidos em andamento (state → dados), na memória: valem 10 minutos e uma vez só
const pedidos = new Map();
const importando = new Set();
function limparVencidos(agora = Date.now()) {
  for (const [k, p] of pedidos) if (agora - p.criado > PRAZO_MS) pedidos.delete(k);
}

/**
 * Começa a conexão: devolve o endereço do Google para onde o dono vai (com state e o desafio PKCE).
 * tokenDoLink: o token do link do dono (para voltar à página dele no fim).
 */
function inicio(lead, tokenDoLink) {
  if (!configurado()) throw erro(404, 'A importação do Perfil da Empresa não está ligada.');
  limparVencidos();
  if (pedidos.size > 200) throw erro(429, 'Muitas conexões em andamento. Tente de novo em alguns minutos.');
  const state = crypto.randomBytes(24).toString('base64url');
  const verificador = crypto.randomBytes(48).toString('base64url');
  const desafio = crypto.createHash('sha256').update(verificador).digest('base64url');
  pedidos.set(state, { leadId: lead.id, verificador, tokenDoLink, criado: Date.now() });
  const q = new URLSearchParams({
    client_id: clienteId(), redirect_uri: retornoUrl(), response_type: 'code', scope: ESCOPO, state,
    code_challenge: desafio, code_challenge_method: 'S256', access_type: 'online', include_granted_scopes: 'false', prompt: 'consent select_account'
  });
  return `${end().auth}?${q}`;
}

async function pedir(metodo, endereco, { acesso, corpo, tipo } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(endereco, {
      method: metodo, signal: ctrl.signal, redirect: 'error',
      headers: { ...(acesso ? { Authorization: `Bearer ${acesso}` } : {}), ...(corpo ? { 'Content-Type': tipo || 'application/x-www-form-urlencoded' } : {}), Accept: 'application/json' },
      ...(corpo ? { body: corpo } : {})
    });
    const texto = await r.text();
    let json = null;
    try { json = texto ? JSON.parse(texto) : {}; } catch (e) { json = null; }
    return { status: r.status, ok: r.ok, json };
  } finally { clearTimeout(t); }
}

/** Todas as páginas de uma lista do Google (até max itens). */
async function todas(endereco, campo, acesso, max = 500) {
  const itens = [];
  let pagina = '';
  for (let i = 0; i < 20 && itens.length < max; i++) {
    const sep = endereco.includes('?') ? '&' : '?';
    const r = await pedir('GET', `${endereco}${pagina ? `${sep}pageToken=${encodeURIComponent(pagina)}` : ''}`, { acesso });
    if (!r.ok || !r.json) throw Object.assign(new Error(`google ${r.status}`), { google: r.status, detalhe: r.json && r.json.error && r.json.error.status });
    itens.push(...(Array.isArray(r.json[campo]) ? r.json[campo] : []));
    pagina = r.json.nextPageToken || '';
    if (!pagina) break;
  }
  return itens.slice(0, max);
}

/** O papel de quem conectou no perfil: o da conta (grupos e organizações) ou, na conta pessoal, o de administrador do perfil. */
async function papelNoPerfil(conta, local, acesso) {
  if (conta.type && conta.type !== 'PERSONAL') return conta.role || '';
  const admins = await todas(`${end().contas}/${local}/admins`, 'admins', acesso, 200);
  // O administrador que é a própria conta de quem conectou (pelo campo account ou pelo número no fim do nome)
  const numero = String(conta.name).split('/').pop();
  const eu = admins.find(a => a && !a.pendingInvitation && (a.account === conta.name || String(a.name || '').split('/').pop() === numero));
  return eu ? eu.role || '' : '';
}

async function revogar(acesso) {
  if (!acesso) return;
  try { await pedir('POST', end().revoke, { corpo: new URLSearchParams({ token: acesso }).toString() }); } catch (e) { /* o acesso vence sozinho em 1 hora */ }
}

/** O endereço é de um servidor de fotos do Google? (nos testes, também o Google falso local) */
function doGoogle(endereco) {
  let u;
  try { u = new URL(endereco); } catch (e) { return false; }
  if (TESTE && u.protocol === 'http:' && u.hostname === '127.0.0.1') return true;
  return u.protocol === 'https:' && /(^|\.)(googleusercontent\.com|ggpht\.com|googleapis\.com|google\.com)$/.test(u.hostname);
}

/** O endereço da foto em até 2048 px (o padrão do googleUrl pode ser uma versão pequena): troca ou põe "=s2048" no fim. */
function grande(endereco) {
  let u;
  try { u = new URL(endereco); } catch (e) { return ''; }
  if (!/(^|\.)(googleusercontent\.com|ggpht\.com)$/.test(u.hostname) || u.search) return '';
  return /=[\w-]+$/.test(u.pathname) ? `${u.origin}${u.pathname.replace(/=[\w-]+$/, '=s2048')}` : `${u.origin}${u.pathname}=s2048`;
}

/** Baixa uma foto (até 20 MB, 30 s; só de servidores do Google). Devolve { buf, tipo } ou null. */
async function baixarUma(endereco) {
  if (!doGoogle(endereco)) return null;
  const max = require('./fotos-reais-sharp').MAX_BYTES;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(endereco, { signal: ctrl.signal });
    if (!r.ok || !doGoogle(r.url || endereco)) return null;
    if ((Number(r.headers.get('content-length')) || 0) > max) return null;
    const partes = [];
    let total = 0;
    for await (const parte of r.body) {
      total += parte.length;
      if (total > max) { ctrl.abort(); return null; }
      partes.push(parte);
    }
    const buf = Buffer.concat(partes);
    // O tipo pelos bytes (o preparo confere de novo)
    const formato = require('./fotos-reais-sharp').formatoDe(buf);
    return ['jpeg', 'png', 'webp'].includes(formato) ? { buf, tipo: `image/${formato}` } : null;
  } catch (e) {
    return null;
  } finally { clearTimeout(t); }
}

/** Baixa a foto grande (2048 px) e, se não der, a do endereço como veio. */
async function baixar(endereco) {
  const g = grande(endereco);
  return (g && await baixarUma(g)) || baixarUma(endereco);
}

/**
 * A volta do Google (/oauth/gbp/retorno?code&state). Confere tudo, lista as fotos da empresa, cancela o acesso e põe
 * as fotos para baixar e preparar (sem esperar). Devolve { lead, tokenDoLink, mensagem: { tipo, texto } }.
 */
async function retorno({ code, state, error } = {}, { leads = require('./leads') } = {}) {
  limparVencidos();
  const p = pedidos.get(String(state || ''));
  if (!p) return { lead: null, tokenDoLink: '', mensagem: { tipo: 'erro', texto: 'A conexão com o Google venceu. Tente de novo.' } };
  pedidos.delete(String(state));
  const lead = leads.find(p.leadId);
  const volta = (tipo, texto) => ({ lead, tokenDoLink: p.tokenDoLink, mensagem: { tipo, texto } });
  if (!lead) return volta('erro', 'Empresa não encontrada.');
  if (error || !code) return volta('erro', 'O acesso ao Perfil da Empresa não foi permitido. Nada foi importado.');
  if (importando.has(lead.id)) return volta('erro', 'Já existe uma importação em andamento. Espere alguns minutos.');
  importando.add(lead.id);
  let acesso = '';
  try {
    const t = await pedir('POST', end().token, {
      corpo: new URLSearchParams({ code: String(code), client_id: clienteId(), client_secret: segredo(), redirect_uri: retornoUrl(), grant_type: 'authorization_code', code_verifier: p.verificador }).toString()
    });
    acesso = t.ok && t.json && typeof t.json.access_token === 'string' ? t.json.access_token : '';
    if (!acesso) return volta('erro', 'O Google não confirmou o acesso. Tente de novo.');
    const escopos = String((t.json && t.json.scope) || ESCOPO).split(/\s+/);
    if (!escopos.includes(ESCOPO)) return volta('erro', 'O acesso ao Perfil da Empresa não foi permitido. Nada foi importado.');

    // O perfil da empresa: o mesmo Place ID, entre os perfis das contas de quem conectou
    const contas = await todas(`${end().contas}/accounts`, 'accounts', acesso, 50);
    let achado = null;
    for (const conta of contas) {
      if (!conta || typeof conta.name !== 'string' || !/^accounts\/[\w-]+$/.test(conta.name)) continue;
      const locais = await todas(`${end().locais}/${conta.name}/locations?readMask=name,title,metadata&pageSize=100`, 'locations', acesso, 500);
      const local = locais.find(l => l && l.metadata && lead.placeId && l.metadata.placeId === lead.placeId && /^locations\/[\w-]+$/.test(l.name || ''));
      if (local) { achado = { conta, local }; break; }
    }
    if (!achado) return volta('erro', 'Esta conta Google não administra o perfil desta empresa no Google. Entre com a conta que é dona ou gerente do perfil.');
    const papel = await papelNoPerfil(achado.conta, achado.local.name, acesso).catch(() => '');
    if (!PAPEIS_OK.includes(papel)) return volta('erro', 'Só o dono ou um gerente do perfil da empresa no Google pode importar as fotos.');

    // Só as mídias publicadas pela empresa (a lista das fotos de clientes nunca é chamada)
    const itens = await todas(`${end().midia}/${achado.conta.name}/${achado.local.name}/media?pageSize=100`, 'mediaItems', acesso, 300);
    await revogar(acesso);
    acesso = '';
    const daEmpresa = itens.filter(m => m && m.mediaFormat === 'PHOTO' && !m.attribution && typeof m.name === 'string' && typeof m.googleUrl === 'string' && doGoogle(m.googleUrl));
    if (!daEmpresa.length) return volta('ok', 'O perfil da empresa no Google não tem fotos publicadas pela empresa. Nada foi importado.');
    // As que já vieram antes não entram de novo
    const ja = fotosReais.midiasImportadas(lead.id);
    const fotos = daEmpresa
      .filter(m => !ja.has(m.name))
      .sort((a, b) => {
        const ia = ORDEM.indexOf(a.locationAssociation && a.locationAssociation.category);
        const ib = ORDEM.indexOf(b.locationAssociation && b.locationAssociation.category);
        return (ia < 0 ? ORDEM.length : ia) - (ib < 0 ? ORDEM.length : ib);
      })
      .slice(0, MAX_FOTOS);
    if (!fotos.length) return volta('ok', 'As fotos do Perfil da Empresa já foram importadas antes. Nada novo para importar.');
    const nome = String(achado.conta.type === 'PERSONAL' ? achado.conta.accountName || '' : '').slice(0, 80);
    importarDepois(lead, fotos, { local: achado.local.name, nome });
    return volta('ok', `Importando ${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'} do Perfil da Empresa. Elas aparecem na lista em alguns minutos.`);
  } catch (e) {
    console.error('[gbp] importação:', e && (e.google || e.code || e.message));
    if (e && (e.google === 403 || e.google === 401)) return volta('erro', 'O Google não liberou o acesso ao Perfil da Empresa para este sistema. Fale com a GBL.');
    return volta('erro', 'Não deu para importar agora. Tente de novo em alguns minutos.');
  } finally {
    await revogar(acesso);
    // Libera a empresa só quando as fotos terminarem de baixar (importarDepois)
    if (!importandoFotos.has(lead && lead.id)) importando.delete(lead && lead.id);
  }
}

const importandoFotos = new Set();
/** Baixa e põe na fila as fotos (uma de cada vez), sem esperar. */
function importarDepois(lead, fotos, { local, nome }) {
  importandoFotos.add(lead.id);
  (async () => {
    let ok = 0;
    for (const m of fotos) {
      const b = await baixar(m.googleUrl);
      if (!b) continue;
      try {
        await fotosReais.adicionar(lead, b.buf, b.tipo, { origem: 'gbp', autorizacao: { pessoas: false, nome }, gbp: { local, midia: m.name } });
        ok++;
      } catch (e) {
        if (e && e.status === 409 && /limite|já tem/.test(e.message)) break;
      }
    }
    return ok;
  })()
    .catch(e => console.error('[gbp] fotos:', e && (e.code || e.message)))
    .finally(() => { importandoFotos.delete(lead.id); importando.delete(lead.id); });
}

/** Os testes esperam as fotos terminarem de baixar. */
async function esperarImportacao() {
  while (importandoFotos.size) await new Promise(r => setTimeout(r, 20));
}

module.exports = { configurado, inicio, retorno, esperarImportacao, ESCOPO, MAX_FOTOS, PAPEIS_OK, retornoUrl, doGoogle, grande };
