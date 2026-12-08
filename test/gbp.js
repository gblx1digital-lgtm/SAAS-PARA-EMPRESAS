/**
 * Importação das fotos do Perfil da Empresa no Google (src/gbp.js), com o Google falso: o login (OAuth com PKCE), as
 * contas, os perfis, os administradores, as mídias, o cancelamento do acesso (revoke) e as próprias fotos. Nada chama o
 * Google, a IA ou o WhatsApp de verdade. As fotos do teste são geradas aqui (padrões, sem pessoas).
 * - desligado sem o cliente OAuth (e, nos testes, sem o Google falso); o endereço do login: PKCE S256, só o escopo
 *   business.manage, acesso online (sem acesso guardado), state novo a cada vez;
 * - o state vale uma vez só; o dono que não permite; o escopo que não veio; o código com o PKCE errado; o Google sem
 *   liberar a API;
 * - o perfil certo pelo Place ID (um perfil com nome parecido, em outra cidade, não entra); o papel (dono e gerente sim,
 *   gerente de site não), na conta pessoal e na conta de grupo;
 * - só as fotos publicadas pela empresa (as de clientes e os vídeos não entram, a lista de fotos dos clientes nunca é
 *   chamada, só de servidores do Google), até 30, na ordem das categorias; o registro da autorização em cada foto;
 * - o acesso cancelado no fim e nada guardado (nem o acesso, nem o código, nem o segredo); importar de novo não repete.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gbp-'));
process.env.ANTHROPIC_API_KEY = '';
for (const k of ['GBP_CLIENT_ID', 'GBP_CLIENT_SECRET', 'GBP_REDIRECT_URI', 'GBP_AUTH_URL', 'GBP_TOKEN_URL', 'GBP_REVOKE_URL', 'GBP_CONTAS_URL', 'GBP_LOCAIS_URL', 'GBP_MIDIA_URL', 'PREVIA_URL']) delete process.env[k];
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
const D = process.env.DATA_DIR;

const sharp = require('sharp');
const storage = require('../src/storage');
const leads = require('../src/leads');
const fotosReais = require('../src/fotos-reais');
const gbp = require('../src/gbp');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra) {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== undefined ? ` → ${String(extra).slice(0, 700)}` : ''}`); }
}

// ─── Fotos do teste ──────────────────────────────────────────────────────────
function aleatorio(semente) {
  let s = semente >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** Uma "foto" com textura (blocos de cor e ruído), em JPEG. */
async function foto(w, h, semente) {
  const r = aleatorio(semente);
  const data = Buffer.alloc(w * h * 3);
  const blocos = Array.from({ length: 24 }, () => [r() * w, r() * h, 40 + r() * 160, [r() * 255, r() * 255, r() * 255]]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 3;
      let c = [120, 110, 100];
      for (const [bx, by, br, bc] of blocos) if (Math.abs(x - bx) < br && Math.abs(y - by) < br * 0.7) { c = bc; break; }
      const ruido = (r() - 0.5) * 60;
      data[p] = Math.max(0, Math.min(255, c[0] + ruido)); data[p + 1] = Math.max(0, Math.min(255, c[1] + ruido)); data[p + 2] = Math.max(0, Math.min(255, c[2] + ruido));
    }
  }
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 85 }).toBuffer();
}

// ─── Google falso ─────────────────────────────────────────────────────────────
const ESCOPO = 'https://www.googleapis.com/auth/business.manage';
const G = {
  codigos: new Map(),      // código → { desafio }
  validos: new Set(),      // acessos que valem (o revoke tira)
  escopo: ESCOPO,          // o escopo que o login devolve
  proibido: false,         // a API responde 403 (o Google não liberou a API para o sistema)
  contas: [], locais: {}, admins: {}, midias: {}, fotos: {},
  tokens: [], revogados: [], clientes: 0, pedidosMidia: [], baixadas: [], depoisDoRevoke: 0, semAcesso: 0
};
let nAcesso = 0;
const corpoDe = (req) => new Promise(r => { let c = ''; req.on('data', d => { c += d; }); req.on('end', () => r(c)); });
const google = http.createServer(async (req, res) => {
  const json = (st, o) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const u = new URL(req.url, 'http://x');
  if (u.pathname.includes('/media/customers')) { G.clientes++; return json(200, { mediaItems: [] }); }
  if (req.method === 'POST' && u.pathname === '/token') {
    const q = new URLSearchParams(await corpoDe(req));
    G.tokens.push(Object.fromEntries(q));
    const c = G.codigos.get(q.get('code'));
    const desafio = crypto.createHash('sha256').update(String(q.get('code_verifier') || '')).digest('base64url');
    if (!c || q.get('grant_type') !== 'authorization_code' || q.get('client_id') !== process.env.GBP_CLIENT_ID || q.get('client_secret') !== process.env.GBP_CLIENT_SECRET ||
      q.get('redirect_uri') !== process.env.GBP_REDIRECT_URI || desafio !== c.desafio) return json(400, { error: 'invalid_grant' });
    G.codigos.delete(q.get('code'));
    const acesso = `ya29.acesso-falso-${++nAcesso}-${crypto.randomBytes(6).toString('hex')}`;
    G.validos.add(acesso);
    return json(200, { access_token: acesso, expires_in: 3599, scope: G.escopo, token_type: 'Bearer' });
  }
  if (req.method === 'POST' && u.pathname === '/revoke') {
    const q = new URLSearchParams(await corpoDe(req));
    G.revogados.push(q.get('token'));
    G.validos.delete(q.get('token'));
    return json(200, {});
  }
  const foto = u.pathname.match(/^\/fotos\/([\w-]+)\.jpg$/);
  if (foto) {
    G.baixadas.push(foto[1]);
    if (!G.fotos[foto[1]]) return json(404, {});
    res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': G.fotos[foto[1]].length });
    return res.end(G.fotos[foto[1]]);
  }
  // A API: só com um acesso que vale
  const acesso = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (G.revogados.includes(acesso)) G.depoisDoRevoke++;
  if (!G.validos.has(acesso)) { G.semAcesso++; return json(401, { error: { status: 'UNAUTHENTICATED' } }); }
  if (G.proibido) return json(403, { error: { status: 'PERMISSION_DENIED' } });
  if (u.pathname === '/contas/v1/accounts') return json(200, { accounts: G.contas });
  let m = u.pathname.match(/^\/locais\/v1\/(accounts\/[\w-]+)\/locations$/);
  if (m) {
    // Em duas páginas, para conferir que todas são lidas
    const todos = G.locais[m[1]] || [];
    const pagina = u.searchParams.get('pageToken') === 'p2' ? 1 : 0;
    if (u.searchParams.get('readMask') !== 'name,title,metadata') return json(400, { error: { status: 'INVALID_ARGUMENT' } });
    return json(200, pagina ? { locations: todos.slice(1) } : { locations: todos.slice(0, 1), ...(todos.length > 1 ? { nextPageToken: 'p2' } : {}) });
  }
  m = u.pathname.match(/^\/contas\/v1\/(locations\/[\w-]+)\/admins$/);
  if (m) return json(200, { admins: G.admins[m[1]] || [] });
  m = u.pathname.match(/^\/midia\/v4\/(accounts\/[\w-]+)\/(locations\/[\w-]+)\/media$/);
  if (m) { G.pedidosMidia.push(`${m[1]}/${m[2]}`); return json(200, { mediaItems: G.midias[m[2]] || [] }); }
  return json(404, { error: { status: 'NOT_FOUND' } });
});

function novaEmpresa(nome, segment, placeId) {
  leads.upsert({ placeId, segment, name: nome, phone: '(47) 99999-0000' });
  const l = leads.all().find(x => x.placeId === placeId);
  l.previa = { slug: `${nome.toLowerCase().replace(/\W+/g, '-')}-g1`, criadaEm: new Date().toISOString() };
  return l;
}
/** O dono "entra" no Google e permite: o código fica ligado ao desafio PKCE do endereço do login. */
function permitir(endereco, codigo) {
  const q = new URL(endereco).searchParams;
  G.codigos.set(codigo, { desafio: q.get('code_challenge') });
  return q.get('state');
}
const midia = (nome, url, extra = {}) => ({ name: nome, mediaFormat: 'PHOTO', googleUrl: url, locationAssociation: { category: 'ADDITIONAL' }, ...extra });
/** Todos os arquivos da pasta de dados (para procurar o que não pode estar guardado). */
function tudoNoDisco(pasta) {
  let texto = '';
  for (const n of fs.readdirSync(pasta, { withFileTypes: true })) {
    const p = path.join(pasta, n.name);
    if (n.isDirectory()) texto += tudoNoDisco(p);
    else texto += fs.readFileSync(p).toString('latin1');
  }
  return texto;
}

(async () => {
  await new Promise(r => google.listen(0, '127.0.0.1', r));
  const B = `http://127.0.0.1:${google.address().port}`;
  const barbearia = novaEmpresa('Barbearia Navalha Teste', 'barbearia', 'PlaceNavalhaTeste');
  const pizzaria = novaEmpresa('Pizzaria Forno Teste', 'pizzaria', 'PlaceFornoTeste');
  const clinica = novaEmpresa('Clínica Sorriso Teste', 'odontologia', 'PlaceSorrisoTeste');
  const muitas = novaEmpresa('Barbearia Muitas Fotos Teste', 'barbearia', 'PlaceMuitasTeste');

  try {
    // ─── 1. Desligado sem o cliente OAuth ────────────────────────────────────────
    check('desligado: sem GBP_CLIENT_ID e GBP_CLIENT_SECRET não liga', gbp.configurado() === false);
    let erro = null;
    try { gbp.inicio(barbearia, 'tok'); } catch (e) { erro = e; }
    check('desligado: começar a conexão responde 404 com a explicação', erro && erro.status === 404 && /não está ligada/.test(erro.message), erro && erro.message);
    process.env.GBP_CLIENT_ID = 'cliente-teste.apps.googleusercontent.com';
    process.env.GBP_CLIENT_SECRET = 'segredo-do-cliente-teste-987';
    process.env.GBP_REDIRECT_URI = 'http://127.0.0.1:9/oauth/gbp/retorno';
    check('desligado: nos testes, sem o Google falso não liga (nunca chama o Google de verdade)', gbp.configurado() === false);
    Object.assign(process.env, {
      GBP_AUTH_URL: `${B}/auth`, GBP_TOKEN_URL: `${B}/token`, GBP_REVOKE_URL: `${B}/revoke`,
      GBP_CONTAS_URL: `${B}/contas/v1`, GBP_LOCAIS_URL: `${B}/locais/v1`, GBP_MIDIA_URL: `${B}/midia/v4`
    });
    check('ligado: com o cliente OAuth e o endereço de retorno', gbp.configurado() === true);

    // ─── 2. O endereço do login ──────────────────────────────────────────────────
    const e1 = gbp.inicio(barbearia, 'token-do-link-1');
    const e2 = gbp.inicio(barbearia, 'token-do-link-1');
    const q1 = new URL(e1).searchParams;
    check('login: vai para o Google com o cliente, o retorno e só o escopo business.manage',
      e1.startsWith(`${B}/auth?`) && q1.get('client_id') === process.env.GBP_CLIENT_ID && q1.get('redirect_uri') === process.env.GBP_REDIRECT_URI &&
      q1.get('response_type') === 'code' && q1.get('scope') === ESCOPO, e1);
    check('login: PKCE com S256 (desafio de 43 caracteres) e acesso online (nada de acesso guardado para depois)',
      q1.get('code_challenge_method') === 'S256' && /^[A-Za-z0-9_-]{43}$/.test(q1.get('code_challenge')) && q1.get('access_type') === 'online' && !e1.includes('offline'), e1);
    check('login: state e desafio novos a cada conexão, sem o segredo do cliente no endereço',
      q1.get('state').length >= 32 && q1.get('state') !== new URL(e2).searchParams.get('state') && q1.get('code_challenge') !== new URL(e2).searchParams.get('code_challenge') &&
      !e1.includes(process.env.GBP_CLIENT_SECRET));

    // ─── 3. O state, a recusa do dono, o escopo e o PKCE ─────────────────────────
    let r = await gbp.retorno({ code: 'qualquer', state: 'state-que-nao-existe' });
    check('retorno: state desconhecido não faz nada', r.lead === null && r.mensagem.tipo === 'erro' && /venceu/.test(r.mensagem.texto) && G.tokens.length === 0, JSON.stringify(r.mensagem));
    const s1 = q1.get('state');
    r = await gbp.retorno({ error: 'access_denied', state: s1 });
    check('retorno: o dono não permitiu — nada é pedido ao Google e volta para a página dele',
      r.lead && r.lead.id === barbearia.id && r.tokenDoLink === 'token-do-link-1' && r.mensagem.tipo === 'erro' && /não foi permitido/.test(r.mensagem.texto) && G.tokens.length === 0, JSON.stringify(r.mensagem));
    r = await gbp.retorno({ code: 'codigo-x', state: s1 });
    check('retorno: o mesmo state não vale duas vezes', r.lead === null && /venceu/.test(r.mensagem.texto) && G.tokens.length === 0, JSON.stringify(r.mensagem));

    // O código ligado a outro desafio (PKCE errado): o Google recusa
    const s2 = new URL(e2).searchParams.get('state');
    G.codigos.set('codigo-pkce-errado', { desafio: crypto.createHash('sha256').update('outro-verificador').digest('base64url') });
    r = await gbp.retorno({ code: 'codigo-pkce-errado', state: s2 });
    check('retorno: com o PKCE errado o Google não troca o código — nada é importado',
      r.mensagem.tipo === 'erro' && /não confirmou/.test(r.mensagem.texto) && G.tokens.length === 1 && G.tokens[0].code_verifier && G.tokens[0].client_secret === process.env.GBP_CLIENT_SECRET, JSON.stringify(r.mensagem));

    // O escopo não veio (o dono desmarcou)
    G.escopo = 'openid';
    let st = permitir(gbp.inicio(barbearia, 'token-do-link-1'), 'codigo-sem-escopo');
    r = await gbp.retorno({ code: 'codigo-sem-escopo', state: st });
    check('retorno: sem o escopo do Perfil da Empresa nada é importado, e o acesso é cancelado',
      r.mensagem.tipo === 'erro' && /não foi permitido/.test(r.mensagem.texto) && G.revogados.length === 1 && G.pedidosMidia.length === 0, JSON.stringify(r.mensagem));
    G.escopo = ESCOPO;

    // O Google não liberou a API para o sistema
    G.proibido = true;
    st = permitir(gbp.inicio(barbearia, 'token-do-link-1'), 'codigo-proibido');
    r = await gbp.retorno({ code: 'codigo-proibido', state: st });
    check('retorno: a API sem liberação no Google dá a mensagem certa, e o acesso é cancelado',
      r.mensagem.tipo === 'erro' && /não liberou/.test(r.mensagem.texto) && G.revogados.length === 2, JSON.stringify(r.mensagem));
    G.proibido = false;

    // ─── 4. A importação: o perfil certo, só as fotos da empresa ─────────────────
    G.fotos.cover = await foto(1200, 800, 11);
    G.fotos.fachada = await foto(1000, 700, 22);
    G.fotos.salao = await foto(900, 900, 33);
    G.fotos.cliente = await foto(900, 700, 44);
    G.contas = [
      { name: 'accounts/101', accountName: 'Dono Teste da Silva', type: 'PERSONAL', role: 'PRIMARY_OWNER' },
      { name: 'accounts/202', accountName: 'Grupo Teste', type: 'LOCATION_GROUP', role: 'MANAGER' },
      { name: 'accounts/303', accountName: 'Outro Grupo Teste', type: 'LOCATION_GROUP', role: 'SITE_MANAGER' }
    ];
    G.locais['accounts/101'] = [
      // Mesmo nome, outra cidade, outro Place ID: não é a empresa
      { name: 'locations/900', title: 'Barbearia Navalha Teste', metadata: { placeId: 'PlaceNavalhaOutraCidade' } },
      { name: 'locations/111', title: 'Barbearia Navalha Teste', metadata: { placeId: 'PlaceNavalhaTeste' } },
      { name: 'locations/112', title: 'Pizzaria Forno Teste', metadata: { placeId: 'PlaceFornoTeste' } }
    ];
    G.locais['accounts/202'] = [{ name: 'locations/222', title: 'Clínica Sorriso Teste', metadata: { placeId: 'PlaceSorrisoTeste' } }];
    G.locais['accounts/303'] = [{ name: 'locations/333', title: 'Barbearia Muitas Fotos Teste', metadata: { placeId: 'PlaceMuitasTeste' } }];
    G.admins['locations/111'] = [{ name: 'locations/111/admins/555', admin: 'Outra Pessoa', role: 'OWNER' }, { name: 'locations/111/admins/101', admin: 'Dono Teste da Silva', role: 'OWNER' }];
    G.admins['locations/112'] = [{ name: 'locations/112/admins/101', admin: 'Dono Teste da Silva', role: 'SITE_MANAGER' }];
    G.midias['locations/900'] = [midia('accounts/101/locations/900/media/errada', `${B}/fotos/cliente.jpg`)];
    G.midias['locations/111'] = [
      midia('accounts/101/locations/111/media/fachada', `${B}/fotos/fachada.jpg`, { locationAssociation: { category: 'EXTERIOR' } }),
      midia('accounts/101/locations/111/media/salao', `${B}/fotos/salao.jpg`, { locationAssociation: { category: 'INTERIOR' } }),
      midia('accounts/101/locations/111/media/do-cliente', `${B}/fotos/cliente.jpg`, { attribution: { profileName: 'Cliente Teste' } }),
      midia('accounts/101/locations/111/media/video', `${B}/fotos/cliente.jpg`, { mediaFormat: 'VIDEO' }),
      midia('accounts/101/locations/111/media/fora', 'https://exemplo.com.br/foto.jpg'),
      midia('accounts/101/locations/111/media/capa', `${B}/fotos/cover.jpg`, { locationAssociation: { category: 'COVER' } })
    ];
    st = permitir(gbp.inicio(barbearia, 'token-do-link-1'), 'codigo-barbearia');
    r = await gbp.retorno({ code: 'codigo-barbearia', state: st });
    const acessoBarbearia = G.tokens[G.tokens.length - 1] && G.revogados[G.revogados.length - 1];
    check('importação: o perfil com o mesmo Place ID (não o de nome igual em outra cidade), com o papel de dono',
      r.mensagem.tipo === 'ok' && /Importando 3 fotos/.test(r.mensagem.texto) && G.pedidosMidia.join() === 'accounts/101/locations/111', `${JSON.stringify(r.mensagem)} ${G.pedidosMidia.join()}`);
    check('importação: a lista das fotos dos clientes nunca é chamada', G.clientes === 0);
    check('importação: o acesso é cancelado logo depois de listar as fotos (e nada é pedido com ele depois)',
      G.revogados.length === 3 && acessoBarbearia && /^ya29\./.test(acessoBarbearia) && !G.validos.has(acessoBarbearia) && G.depoisDoRevoke === 0, G.revogados.join());
    await gbp.esperarImportacao();
    await fotosReais.esperarAnalises();
    const lista = fotosReais.listar(barbearia);
    check('importação: só as fotos publicadas pela empresa (sem as de clientes, sem vídeo e só de servidores do Google), a capa primeiro',
      lista.fotos.length === 3 && G.baixadas.join() === 'cover,fachada,salao' && lista.fotos.every(f => f.origem === 'gbp'), `${G.baixadas.join()} ${lista.fotos.length}`);
    const guardadas = storage.read('fotos-reais', { empresas: {} }).empresas[barbearia.id].fotos;
    check('importação: cada foto guarda o registro da autorização (Perfil da Empresa, quem conectou, quando, a versão do texto) e a mídia de origem',
      guardadas.every(f => f.autorizacao.por === 'gbp' && f.autorizacao.texto === fotosReais.AUTORIZACAO.gbp && f.autorizacao.versao === fotosReais.AUTORIZACAO.versao &&
        f.autorizacao.pessoas === false && f.autorizacao.nome === 'Dono Teste da Silva' && f.autorizacao.em && f.gbp.local === 'locations/111' && /\/media\/(capa|fachada|salao)$/.test(f.gbp.midia)),
      JSON.stringify(guardadas.map(f => [f.autorizacao, f.gbp])));
    check('importação: as fotos passam pela análise (sem a IA ligada, vão para a sua revisão)',
      lista.fotos.every(f => f.status === 'revisar' && /ANTHROPIC_API_KEY/.test(f.motivo)), lista.fotos.map(f => `${f.status} ${f.motivo}`).join(' | '));
    const disco = tudoNoDisco(D);
    check('importação: nada guardado do acesso, do código ou do segredo do cliente',
      !disco.includes('ya29.') && !disco.includes('codigo-barbearia') && !disco.includes(process.env.GBP_CLIENT_SECRET) && !disco.includes('code_verifier'));

    // Importar de novo: nada repetido
    const baixadasAntes = G.baixadas.length;
    st = permitir(gbp.inicio(barbearia, 'token-do-link-1'), 'codigo-barbearia-2');
    r = await gbp.retorno({ code: 'codigo-barbearia-2', state: st });
    await gbp.esperarImportacao();
    check('importar de novo: as fotos que já vieram não entram outra vez (nem são baixadas)',
      r.mensagem.tipo === 'ok' && /já foram importadas/.test(r.mensagem.texto) && G.baixadas.length === baixadasAntes && fotosReais.listar(barbearia).fotos.length === 3 && G.revogados.length === 4,
      JSON.stringify(r.mensagem));

    // ─── 5. Quem não pode importar ───────────────────────────────────────────────
    const midiasAntes = G.pedidosMidia.length;
    st = permitir(gbp.inicio(pizzaria, 'token-do-link-2'), 'codigo-pizzaria');
    r = await gbp.retorno({ code: 'codigo-pizzaria', state: st });
    check('papel: gerente de site (SITE_MANAGER) não importa — só dono ou gerente do perfil',
      r.mensagem.tipo === 'erro' && /Só o dono ou um gerente/.test(r.mensagem.texto) && G.pedidosMidia.length === midiasAntes && G.revogados.length === 5 && fotosReais.listar(pizzaria).fotos.length === 0,
      JSON.stringify(r.mensagem));
    G.admins['locations/112'] = [{ name: 'locations/112/admins/101', admin: 'Dono Teste da Silva', role: 'OWNER', pendingInvitation: true }];
    st = permitir(gbp.inicio(pizzaria, 'token-do-link-2'), 'codigo-pizzaria-2');
    r = await gbp.retorno({ code: 'codigo-pizzaria-2', state: st });
    check('papel: convite ainda não aceito não vale', r.mensagem.tipo === 'erro' && /Só o dono ou um gerente/.test(r.mensagem.texto) && G.pedidosMidia.length === midiasAntes, JSON.stringify(r.mensagem));

    const fora = novaEmpresa('Barbearia Sem Perfil Teste', 'barbearia', 'PlaceSemPerfilTeste');
    st = permitir(gbp.inicio(fora, 'token-do-link-3'), 'codigo-fora');
    r = await gbp.retorno({ code: 'codigo-fora', state: st });
    check('perfil: a conta que não administra o perfil com o mesmo Place ID não importa nada (e o acesso é cancelado)',
      r.mensagem.tipo === 'erro' && /não administra o perfil desta empresa/.test(r.mensagem.texto) && G.pedidosMidia.length === midiasAntes && G.revogados.length === 7 && fotosReais.listar(fora).fotos.length === 0,
      JSON.stringify(r.mensagem));

    // Conta de grupo: o papel da conta vale
    G.midias['locations/222'] = [midia('accounts/202/locations/222/media/recepcao', `${B}/fotos/fachada.jpg`, { locationAssociation: { category: 'INTERIOR' } })];
    st = permitir(gbp.inicio(clinica, 'token-do-link-4'), 'codigo-clinica');
    r = await gbp.retorno({ code: 'codigo-clinica', state: st });
    await gbp.esperarImportacao();
    await fotosReais.esperarAnalises();
    const daClinica = storage.read('fotos-reais', { empresas: {} }).empresas[clinica.id];
    check('conta de grupo: o gerente do grupo importa (sem nome de pessoa no registro)',
      r.mensagem.tipo === 'ok' && daClinica && daClinica.fotos.length === 1 && daClinica.fotos[0].gbp.local === 'locations/222' && !daClinica.fotos[0].autorizacao.nome,
      JSON.stringify(r.mensagem));

    st = permitir(gbp.inicio(muitas, 'token-do-link-5'), 'codigo-muitas-0');
    r = await gbp.retorno({ code: 'codigo-muitas-0', state: st });
    check('conta de grupo: o gerente de site do grupo não importa',
      r.mensagem.tipo === 'erro' && /Só o dono ou um gerente/.test(r.mensagem.texto) && fotosReais.listar(muitas).fotos.length === 0, JSON.stringify(r.mensagem));

    // ─── 6. Até 30 fotos ─────────────────────────────────────────────────────────
    G.contas[2].role = 'OWNER';
    G.fotos.igual = await foto(700, 600, 55);
    G.midias['locations/333'] = Array.from({ length: 35 }, (_, i) => midia(`accounts/303/locations/333/media/m${i}`, `${B}/fotos/igual.jpg`));
    const baixadasAntes2 = G.baixadas.length;
    st = permitir(gbp.inicio(muitas, 'token-do-link-5'), 'codigo-muitas');
    r = await gbp.retorno({ code: 'codigo-muitas', state: st });
    await gbp.esperarImportacao();
    await fotosReais.esperarAnalises();
    const deMuitas = fotosReais.listar(muitas);
    check('limite: até 30 fotos por importação (as repetidas ficam marcadas como duplicadas)',
      /Importando 30 fotos/.test(r.mensagem.texto) && G.baixadas.length - baixadasAntes2 === 30 && deMuitas.fotos.length === 30 && deMuitas.contagem.duplicada === 29,
      `${r.mensagem.texto} ${G.baixadas.length - baixadasAntes2} ${JSON.stringify(deMuitas.contagem)}`);

    // ─── 7. Só baixa de servidores do Google ─────────────────────────────────────
    check('downloads: só de servidores de fotos do Google (https)',
      gbp.doGoogle('https://lh3.googleusercontent.com/p/AF1QipNabc') && gbp.doGoogle('https://lh5.ggpht.com/abc') && !gbp.doGoogle('http://lh3.googleusercontent.com/p/abc') &&
      !gbp.doGoogle('https://exemplo.com.br/foto.jpg') && !gbp.doGoogle('https://googleusercontent.com.exemplo.com/x') && !gbp.doGoogle('https://127.0.0.2/x') && !gbp.doGoogle('nada'));
    check('downloads: a foto grande (até 2048 px) no lugar da versão pequena',
      gbp.grande('https://lh3.googleusercontent.com/p/AF1QipNabc') === 'https://lh3.googleusercontent.com/p/AF1QipNabc=s2048' &&
      gbp.grande('https://lh3.googleusercontent.com/p/AF1QipNabc=s400-w400') === 'https://lh3.googleusercontent.com/p/AF1QipNabc=s2048' &&
      gbp.grande('https://lh3.googleusercontent.com/p/abc?x=1') === '' && gbp.grande(`${B}/fotos/cover.jpg`) === '');
  } catch (e) {
    falhas++;
    console.log('FALHA erro inesperado →', e && e.stack);
  }

  google.close();
  console.log(`\n${ok} ok, ${falhas} falhas`);
  fs.rmSync(D, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
})();
