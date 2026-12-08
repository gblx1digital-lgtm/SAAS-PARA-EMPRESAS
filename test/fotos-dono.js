/**
 * Fotos autorizadas pelo servidor: a página do dono (/p/<site>/fotos?t=...), as rotas da ficha da empresa e a volta do
 * Perfil da Empresa no Google (/oauth/gbp/retorno), com a IA falsa. Nada chama o Google, a IA ou o WhatsApp de verdade.
 * As fotos do teste são geradas aqui (padrões, sem pessoas).
 * - o link do dono: sem token, token falso, vencido, trocado e cancelado; a página: fora dos buscadores, sem cache, a
 *   política de segurança própria, o aviso de autorização (LGPD), o Perfil da Empresa só quando está ligado;
 * - o envio do dono: só da própria página (mesma origem), a autorização, o nome (no cabeçalho, nunca no endereço), a
 *   foto em HEIC, os 20 MB, o limite do dia e os 10 envios em 10 minutos; a lista do dono (sem a análise e sem nomes);
 * - a ficha da empresa: com login; enviar com a autorização; a análise; mudar categoria, função e texto alternativo;
 *   aprovar (pessoas que dá para reconhecer pedem a autorização delas), recusar, analisar de novo, remover; os arquivos
 *   (sem atalhos para fora da pasta); o limite por empresa; o link do dono (criar, trocar, cancelar); apagar a empresa
 *   apaga as fotos;
 * - o Perfil da Empresa: ir ao Google e voltar para a página do dono com o aviso; a volta vencida.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const PORTA = 7700 + Math.floor(Math.random() * 250);
process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-dono-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
process.env.QA_FALSO = '1';
process.env.ANTHROPIC_API_KEY = 'sk-ant-chave-falsa-do-teste';
process.env.FOTOS_REAIS_LIMITES = 'porEmpresa:8,donoPorDia:3';
process.env.GOOGLE_PLACES_API_KEY = '';
for (const k of ['GBP_CLIENT_ID', 'GBP_CLIENT_SECRET', 'GBP_REDIRECT_URI', 'GBP_AUTH_URL', 'GBP_TOKEN_URL', 'GBP_REVOKE_URL']) delete process.env[k];
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
const D = process.env.DATA_DIR;
const BASE = process.env.PREVIA_URL;

let ok = 0;
let falhas = 0;
function check(nome, cond, extra) {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== undefined ? ` → ${String(extra).slice(0, 700)}` : ''}`); }
}
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

// ─── Fotos do teste ──────────────────────────────────────────────────────────
const sharp = require('sharp');
function aleatorio(semente) {
  let s = semente >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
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

// ─── IA falsa ─────────────────────────────────────────────────────────────────
const IA = { pedidos: [], respostas: [] };
const servidorIA = http.createServer((req, res) => {
  let corpo = '';
  req.on('data', d => { corpo += d; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(corpo || '{}'); } catch (e) { /* sem JSON */ }
    IA.pedidos.push(body);
    const proxima = IA.respostas.shift() || resposta();
    const msg = { id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: JSON.stringify(proxima) }],
      usage: { input_tokens: 1500, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 1200 } };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(msg));
  });
});
function resposta(m = {}) {
  return {
    categoria: 'interno', impropria: false, qualidade: { nota: 8, problemas: [] }, combina: true,
    pessoas: { rostos: 0, identificaveis: false, criancas: false, paciente: false }, dados_pessoais: [],
    foco: { x: 0.5, y: 0.5 }, lado_calmo: 'direita', alt: 'Salão com cadeiras de couro e espelhos iluminados',
    ve: [{ item: 'cadeiras de couro', confianca: 'alta' }], cores_marca: [], resumo: 'O salão por dentro, bem iluminado.', ...m
  };
}

(async () => {
  await new Promise(r => servidorIA.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${servidorIA.address().port}`;
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const fotosReais = require('../src/fotos-reais');
  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  function novaEmpresa(nome, segment, comSite = true) {
    const placeId = `place-${nome.toLowerCase().replace(/\W+/g, '-')}`;
    leads.upsert({ placeId, segment, name: nome, phone: '(47) 99999-0000' });
    const l = leads.all().find(x => x.placeId === placeId);
    if (comSite) l.previa = { slug: `${nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}-t7`, criadaEm: new Date().toISOString() };
    storage.save('leads');
    return l;
  }
  const barbearia = novaEmpresa('Barbearia Navalha Teste', 'barbearia');
  const pizzaria = novaEmpresa('Pizzaria Forno Teste', 'pizzaria');
  const semSite = novaEmpresa('Barbearia Sem Site Teste', 'barbearia', false);
  const SLUG = barbearia.previa.slug;

  let cookie = '';
  const pedir = async (url, { headers = {}, metodo = 'GET', body, json, login = false } = {}) => {
    const h = { ...headers, ...(login ? { cookie } : {}), ...(json ? { 'content-type': 'application/json' } : {}) };
    const r = await fetch(BASE + url, { method: metodo, redirect: 'manual', headers: h, body: json ? JSON.stringify(json) : body });
    const tipo = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    let j = null;
    if (tipo.includes('json')) { try { j = JSON.parse(buf.toString('utf8')); } catch (e) { /* sem JSON */ } }
    const set = r.headers.get('set-cookie');
    if (set && url === '/api/login') cookie = set.split(';')[0];
    return { s: r.status, h: r.headers, texto: buf.toString('utf8'), buf, json: j, tipo };
  };
  const esperar = () => fotosReais.esperarAnalises();
  const fotoA = await foto(1600, 1067, 101);
  const fotoB = await foto(1200, 900, 202);
  const fotoC = await foto(1000, 1000, 303);

  try {
    // ─── 1. O link do dono e a página ────────────────────────────────────────────
    let r = await pedir('/api/login', { metodo: 'POST', json: { password: 'senha-de-teste' } });
    check('login', r.s === 200 && Boolean(cookie), r.s);
    r = await pedir(`/api/leads/${barbearia.id}/fotos-link`, { metodo: 'POST' });
    check('painel: criar o link do dono exige login', r.s === 401, r.s);
    r = await pedir(`/api/leads/${semSite.id}/fotos-link`, { metodo: 'POST', login: true });
    check('painel: sem o site de demonstração não há link do dono (ele usa o endereço do site)', r.s === 409 && /site de demonstração/.test(r.json.error), JSON.stringify(r.json));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-link`, { metodo: 'POST', login: true });
    const link1 = r.json && r.json.link;
    check('painel: o link do dono com o endereço do site e o prazo de 14 dias',
      r.s === 200 && link1 && link1.url.startsWith(`${BASE}/p/${SLUG}/fotos?t=`) && Math.abs(new Date(link1.expira) - Date.now() - 14 * 86400000) < 60000 && r.json.podeLink === true && r.json.gbp === false,
      JSON.stringify(r.json && r.json.link));
    const T1 = new URL(link1.url).searchParams.get('t');

    r = await pedir(`/p/${SLUG}/fotos`);
    check('página do dono: sem o token, "link não encontrado" (404)', r.s === 404 && /Link não encontrado/.test(r.texto), r.s);
    r = await pedir(`/p/${SLUG}/fotos?t=${T1.slice(0, -4)}abcd`);
    check('página do dono: token falso não abre (404)', r.s === 404 && /Link não encontrado/.test(r.texto), r.s);
    r = await pedir(`/p/outra-empresa-x9/fotos?t=${T1}`);
    check('página do dono: o token de uma empresa não abre a página de outra', r.s === 404, r.s);
    r = await pedir(`/p/${SLUG}/fotos?t=${T1}`);
    const csp = r.h.get('content-security-policy') || '';
    check('página do dono: abre com o token, com o formulário, o nome da empresa e o aviso de autorização',
      r.s === 200 && /Fotos da Navalha|Fotos da Barbearia Navalha/.test(r.texto) && r.texto.includes(fotosReais.AUTORIZACAO.dono.slice(0, 60)) && r.texto.includes('id="fd-form"') &&
      r.texto.includes('/p/arquivos/fotos-dono.js') && r.texto.includes(`data-t="${T1}"`), r.texto.slice(0, 300));
    check('página do dono: fora dos buscadores e sem cache (meta e cabeçalhos), sem enviar o endereço para outros sites',
      /<meta name="robots" content="noindex/.test(r.texto) && /noindex/.test(r.h.get('x-robots-tag') || '') && /no-store/.test(r.h.get('cache-control') || '') &&
      r.h.get('referrer-policy') === 'no-referrer', `${r.h.get('x-robots-tag')} ${r.h.get('cache-control')} ${r.h.get('referrer-policy')}`);
    check('página do dono: política de segurança própria (só o sistema; as prévias das fotos escolhidas com blob:)',
      /default-src 'none'/.test(csp) && /script-src 'self'/.test(csp) && /img-src 'self' blob:/.test(csp) && /connect-src 'self'/.test(csp) && /frame-ancestors 'none'/.test(csp) && !/unsafe/.test(csp), csp);
    check('página do dono: LGPD — como as fotos são usadas, sem localização e dados da câmera, e a remoção a qualquer momento',
      /Como as fotos são usadas/.test(r.texto) && /sem a localização e os dados da câmera/.test(r.texto) && /remoção de qualquer foto/.test(r.texto) && /Este link vale até/.test(r.texto));
    check('página do dono: sem o Perfil da Empresa configurado, não aparece a importação', !/Conectar o Perfil da Empresa/.test(r.texto));
    const css = await pedir('/p/arquivos/fotos-dono.css');
    const js = await pedir('/p/arquivos/fotos-dono.js');
    check('página do dono: o CSS e o script vêm do sistema', css.s === 200 && /text\/css/.test(css.tipo) && js.s === 200 && /javascript/.test(js.tipo) && /X-Fotos-Nome/.test(js.texto), `${css.s} ${js.s}`);
    const robots = await pedir('/robots.txt');
    check('robots.txt: a página do dono fica fechada para os buscadores (as fotos do Google continuam fechadas)',
      robots.texto.includes('Disallow: /p/*/fotos') && robots.texto.includes('Disallow: /p/*/foto/'), robots.texto);
    r = await pedir(`/p/${SLUG}/fotos/lista?t=${T1}`);
    check('página do dono: a lista começa vazia', r.s === 200 && Array.isArray(r.json.fotos) && r.json.fotos.length === 0, JSON.stringify(r.json));

    // ─── 2. O envio do dono ──────────────────────────────────────────────────────
    const enviar = (buf, { tipo = 'image/jpeg', autorizo = true, pessoas = false, nome = 'Carlos Teste', headers = {}, token = T1 } = {}) => pedir(
      `/p/${SLUG}/fotos/enviar?t=${token}${autorizo ? '&autorizo=1' : ''}&pessoas=${pessoas ? 1 : 0}`,
      { metodo: 'POST', body: buf, headers: { 'content-type': tipo, ...(nome ? { 'x-fotos-nome': encodeURIComponent(nome) } : {}), ...headers } });
    r = await enviar(fotoA, { headers: { origin: 'https://outro-site.com.br' } });
    check('envio do dono: de outro site, recusado (403)', r.s === 403 && /página do link/.test(r.json.error), r.s);
    r = await enviar(fotoA, { headers: { 'sec-fetch-site': 'cross-site' } });
    check('envio do dono: pedido de outro site (Sec-Fetch-Site), recusado (403)', r.s === 403, r.s);
    r = await enviar(fotoA, { autorizo: false });
    check('envio do dono: sem a autorização, recusado', r.s === 400 && /autorização/.test(r.json.error), JSON.stringify(r.json));
    r = await enviar(fotoA, { nome: '' });
    check('envio do dono: sem o nome de quem envia, recusado', r.s === 400 && /nome/.test(r.json.error), JSON.stringify(r.json));
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(64)]);
    r = await enviar(heic, { tipo: 'image/heic' });
    check('envio do dono: foto em HEIC recusada com a dica do iPhone', r.s === 415 && /HEIC/.test(r.json.error) && /JPEG/.test(r.json.error), JSON.stringify(r.json));
    const grande = Buffer.concat([fotoA, Buffer.alloc(21 * 1024 * 1024 - fotoA.length)]);
    r = await enviar(grande);
    check('envio do dono: foto de mais de 20 MB recusada', r.s === 413 && /20 MB/.test(r.json.error), r.s);

    IA.respostas.push(resposta(), resposta({ categoria: 'equipe', pessoas: { rostos: 2, identificaveis: true, criancas: false, paciente: false }, alt: 'Dois barbeiros sorrindo no salão' }));
    const pedidosAntes = IA.pedidos.length;
    r = await enviar(fotoA, { headers: { origin: BASE } });
    const idA = r.json && r.json.foto && r.json.foto.id;
    check('envio do dono: a foto chega (da própria página) e vai para a análise', r.s === 200 && /^[a-f0-9]{12}$/.test(idA || '') && r.json.foto.status === 'analisando' && !('analise' in r.json.foto), JSON.stringify(r.json));
    r = await enviar(fotoB, { pessoas: true, nome: 'Carlos  Teste ', headers: { 'sec-fetch-site': 'same-origin' } });
    const idB = r.json && r.json.foto && r.json.foto.id;
    r = await enviar(fotoA);
    const idDup = r.json && r.json.foto && r.json.foto.id;
    check('envio do dono: mais duas fotos (a última, repetida)', r.s === 200 && idB && idDup, r.s);
    r = await enviar(fotoC);
    check('envio do dono: o limite do dia (3 nos testes) com a mensagem clara', r.s === 429 && /limite de 3 fotos por dia/.test(r.json.error), JSON.stringify(r.json));
    r = await enviar(fotoC);
    check('envio do dono: 10 envios em 10 minutos por endereço, depois espera', r.s === 429 && /Muitos envios seguidos/.test(r.json.error), JSON.stringify(r.json));
    await esperar();
    check('análise: a IA analisou as duas fotos novas (a repetida não gasta com a IA)', IA.pedidos.length - pedidosAntes === 2, IA.pedidos.length - pedidosAntes);
    const guardadas = storage.read('fotos-reais', { empresas: {} }).empresas[barbearia.id].fotos;
    const gA = guardadas.find(f => f.id === idA);
    const gB = guardadas.find(f => f.id === idB);
    check('envio do dono: o registro da autorização (o texto do dono, a versão, quando, quem e se as pessoas autorizaram)',
      gA.autorizacao.por === 'dono' && gA.autorizacao.texto === fotosReais.AUTORIZACAO.dono && gA.autorizacao.nome === 'Carlos Teste' && gA.autorizacao.pessoas === false &&
      gB.autorizacao.pessoas === true && gB.autorizacao.nome === 'Carlos Teste' && gA.origem === 'dono', JSON.stringify(gA.autorizacao));
    r = await pedir(`/p/${SLUG}/fotos/lista?t=${T1}`);
    const lista = r.json && r.json.fotos;
    check('página do dono: a lista com o status de cada foto (aprovada; com pessoas autorizadas, aprovada; repetida com o motivo)',
      r.s === 200 && lista.length === 3 && lista.find(f => f.id === idA).status === 'aprovada' && lista.find(f => f.id === idB).status === 'aprovada' &&
      lista.find(f => f.id === idDup).status === 'duplicada' && /Quase igual/.test(lista.find(f => f.id === idDup).motivo), JSON.stringify(lista));
    check('página do dono: a lista não mostra a análise, os textos da IA nem o nome de quem enviou',
      !/analise|resumo|cadeiras|Carlos/.test(r.texto), r.texto.slice(0, 300));
    r = await pedir(`/p/${SLUG}/fotos/f/${idA}?t=${T1}`);
    const meta = r.s === 200 ? await sharp(r.buf).metadata() : {};
    check('página do dono: a miniatura da foto enviada (480 px, WebP, sem cache)', r.s === 200 && /image\/webp/.test(r.tipo) && meta.width === 480, `${r.s} ${r.tipo} ${meta.width}`);
    r = await pedir(`/p/${SLUG}/fotos/f/${idA}?t=errado`);
    check('página do dono: a miniatura também exige o token', r.s === 404, r.s);

    // ─── 3. A ficha da empresa ───────────────────────────────────────────────────
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais`);
    check('ficha: as fotos autorizadas exigem login', r.s === 401, r.s);
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais`, { login: true });
    const ficha = r.json;
    check('ficha: a lista com a análise, a contagem, as categorias e as funções do nicho, e o link do dono',
      r.s === 200 && ficha.fotos.length === 3 && ficha.contagem.aprovada === 2 && ficha.contagem.duplicada === 1 && ficha.max === 8 &&
      ficha.categorias.fachada && ficha.funcoes.abertura && !ficha.funcoes.cardapio && ficha.link && ficha.link.url === link1.url &&
      ficha.fotos.find(f => f.id === idA).analise.resumo === 'O salão por dentro, bem iluminado.' && ficha.autorizacao.gbl, JSON.stringify(ficha).slice(0, 400));
    r = await pedir(`/api/leads/${pizzaria.id}/fotos-reais`, { login: true });
    check('ficha: na pizzaria, a função "cardápio" existe', r.s === 200 && r.json.funcoes.cardapio && r.json.fotos.length === 0 && r.json.link === null, JSON.stringify(r.json && r.json.funcoes));

    const enviarPainel = (buf, q = 'autorizado=1') => pedir(`/api/leads/${barbearia.id}/fotos-reais?${q}`, { metodo: 'POST', body: buf, login: true, headers: { 'content-type': 'image/jpeg' } });
    r = await enviarPainel(fotoC, '');
    check('ficha: enviar sem marcar a autorização da empresa é recusado', r.s === 400 && /autorização/.test(r.json.error), JSON.stringify(r.json));
    IA.respostas.push(resposta({ categoria: 'equipe', pessoas: { rostos: 1, identificaveis: true, criancas: false, paciente: false }, alt: 'Barbeiro cortando cabelo' }));
    r = await enviarPainel(fotoC);
    const idC = r.json && r.json.foto && r.json.foto.id;
    check('ficha: a foto enviada por você, com a autorização da empresa, vai para a análise', r.s === 200 && r.json.foto.status === 'analisando' && r.json.foto.origem === 'painel', JSON.stringify(r.json));
    await esperar();
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais`, { login: true });
    let fC = r.json.fotos.find(f => f.id === idC);
    check('ficha: pessoas que dá para reconhecer, sem a autorização delas, vão para a sua revisão', fC.status === 'revisar' && /pessoas/i.test(fC.motivo), `${fC.status} ${fC.motivo}`);
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idC}`, { metodo: 'PUT', json: { status: 'aprovada' }, login: true });
    check('ficha: aprovar sem a autorização das pessoas é recusado (422)', r.s === 422 && /autorizaram/.test(r.json.error), JSON.stringify(r.json));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idC}`, { metodo: 'PUT', json: { status: 'aprovada', pessoas: true }, login: true });
    check('ficha: aprovar registrando que as pessoas autorizaram', r.s === 200 && r.json.foto.status === 'aprovada' && r.json.foto.pessoasAutorizadas === true && r.json.foto.revisada.para === 'aprovada', JSON.stringify(r.json));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}`, { metodo: 'PUT', json: { categoria: 'piscina' }, login: true });
    check('ficha: categoria que não existe é recusada', r.s === 400, r.s);
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}`, { metodo: 'PUT', json: { funcao: 'cardapio' }, login: true });
    check('ficha: função que não é do nicho (cardápio na barbearia) é recusada', r.s === 400 && /nicho/.test(r.json.error), JSON.stringify(r.json));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}`, { metodo: 'PUT', json: { categoria: 'fachada', funcao: 'localizacao', alt: 'Foto de   fachada da barbearia com letreiro azul' }, login: true });
    check('ficha: mudar a categoria, a função e o texto alternativo (o texto é limpo)',
      r.s === 200 && r.json.foto.categoria === 'fachada' && r.json.foto.funcao === 'localizacao' && r.json.foto.alt === 'Fachada da barbearia com letreiro azul', JSON.stringify(r.json && r.json.foto));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}`, { metodo: 'PUT', json: { categoria: '', funcao: '' }, login: true });
    check('ficha: voltar para a categoria e a função da análise', r.s === 200 && r.json.foto.categoria === 'interno' && r.json.foto.categoriaEscolhida === '' && r.json.foto.funcao !== 'localizacao', JSON.stringify(r.json && r.json.foto));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idB}`, { metodo: 'PUT', json: { status: 'recusada' }, login: true });
    check('ficha: recusar', r.s === 200 && r.json.foto.status === 'recusada' && r.json.foto.motivo === 'Recusada por você.', JSON.stringify(r.json && r.json.foto));
    IA.respostas.push(resposta({ categoria: 'produtos', alt: 'Pomadas e óleos para barba na prateleira' }));
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idB}/analisar`, { metodo: 'POST', login: true });
    check('ficha: analisar de novo', r.s === 200 && r.json.foto.status === 'analisando', JSON.stringify(r.json));
    await esperar();
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais`, { login: true });
    check('ficha: a nova análise vale', r.json.fotos.find(f => f.id === idB).categoria === 'produtos' && r.json.fotos.find(f => f.id === idB).status === 'aprovada', JSON.stringify(r.json.fotos.find(f => f.id === idB)));

    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}/480.webp`, { login: true });
    const r2 = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}/link.jpg`, { login: true });
    const r3 = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}/1600.avif`, { login: true });
    check('ficha: os arquivos da foto (WebP, AVIF e o JPEG da prévia do link), sem cache, só com login',
      r.s === 200 && /webp/.test(r.tipo) && r2.s === 200 && /jpeg/.test(r2.tipo) && r3.s === 200 && /avif/.test(r3.tipo) && /no-store/.test(r.h.get('cache-control') || '') &&
      (await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}/480.webp`)).s === 401, `${r.s} ${r2.s} ${r3.s}`);
    const atalhos = await Promise.all([
      pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}/999.webp`, { login: true }),
      pedir(`/api/leads/${barbearia.id}/fotos-reais/${idA}/..%2F..%2Ffotos-reais.json`, { login: true }),
      pedir(`/api/leads/${barbearia.id}/fotos-reais/..%2F${idA}/480.webp`, { login: true }),
      pedir(`/api/leads/${pizzaria.id}/fotos-reais/${idA}/480.webp`, { login: true })
    ]);
    check('ficha: nenhum atalho para outros arquivos (largura que não existe, "..", a foto de outra empresa)', atalhos.every(x => x.s === 404), atalhos.map(x => x.s).join());

    // O limite por empresa (8 nos testes): 4 aqui, mais 4 enviadas por você
    for (const s of [404, 505, 606, 707]) {
      const x = await enviarPainel(await foto(800, 600, s));
      if (x.s !== 200) check(`ficha: envio ${s}`, false, JSON.stringify(x.json));
    }
    r = await enviarPainel(await foto(800, 600, 808));
    check('ficha: o limite de fotos por empresa (8 nos testes), com a mensagem clara', r.s === 409 && /já tem 8 fotos/.test(r.json.error), JSON.stringify(r.json));
    await esperar();
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idDup}`, { metodo: 'DELETE', login: true });
    const arquivosDup = fs.readdirSync(path.join(D, 'fotos-reais', barbearia.id)).filter(n => n.startsWith(`${idDup}-`));
    check('ficha: remover apaga o registro e os arquivos', r.s === 200 && arquivosDup.length === 0 && !fotosReais.listar(barbearia).fotos.some(f => f.id === idDup), arquivosDup.join());
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais/${idDup}`, { metodo: 'DELETE', login: true });
    check('ficha: remover de novo responde 404', r.s === 404, r.s);

    // ─── 4. O link trocado, vencido e cancelado ──────────────────────────────────
    r = await pedir(`/api/leads/${barbearia.id}/fotos-link`, { metodo: 'POST', login: true });
    const T2 = new URL(r.json.link.url).searchParams.get('t');
    const antigo = await pedir(`/p/${SLUG}/fotos?t=${T1}`);
    const novo = await pedir(`/p/${SLUG}/fotos?t=${T2}`);
    check('link: criar um link novo faz o anterior deixar de valer (410, "venceu")', T2 !== T1 && antigo.s === 410 && /venceu/.test(antigo.texto) && novo.s === 200, `${antigo.s} ${novo.s}`);
    r = await pedir(`/p/${SLUG}/fotos/lista?t=${T1}`);
    check('link: a lista com o link antigo também não abre', r.s === 410 && /venceu/.test(r.json.error), r.s);
    fotosReais.criarLink(barbearia, Date.now() - 15 * 86400000);
    const venc = fotosReais.linkAtual(barbearia, Date.now() - 15 * 86400000);
    r = await pedir(`/p/${SLUG}/fotos?t=${venc.token}`);
    check('link: depois de 14 dias, vence', r.s === 410 && /venceu/.test(r.texto), r.s);
    r = await pedir(`/api/leads/${barbearia.id}/fotos-link`, { metodo: 'POST', login: true });
    const T3 = new URL(r.json.link.url).searchParams.get('t');
    r = await pedir(`/api/leads/${barbearia.id}/fotos-link`, { metodo: 'DELETE', login: true });
    const cancelado = await pedir(`/p/${SLUG}/fotos?t=${T3}`);
    check('link: cancelar faz o link parar na hora (as fotos já enviadas ficam)', r.s === 200 && r.json.link === null && cancelado.s === 410 && r.json.fotos.length === 7, `${cancelado.s} ${r.json && r.json.fotos.length}`);

    // ─── 5. O Perfil da Empresa no Google ───────────────────────────────────────
    r = await pedir(`/api/leads/${barbearia.id}/fotos-link`, { metodo: 'POST', login: true });
    const T4 = new URL(r.json.link.url).searchParams.get('t');
    r = await pedir(`/p/${SLUG}/fotos/gbp?t=${T4}`);
    let volta = r.h.get('location') || '';
    let aviso = volta ? await pedir(volta.replace(BASE, '')) : null;
    check('Perfil da Empresa: sem a configuração, volta para a página do dono com o aviso', r.s === 303 && volta.startsWith(`/p/${SLUG}/fotos?t=${T4}&aviso=`) && aviso.s === 200 && /não está ligada/.test(aviso.texto), `${r.s} ${volta}`);
    Object.assign(process.env, {
      GBP_CLIENT_ID: 'cliente-teste.apps.googleusercontent.com', GBP_CLIENT_SECRET: 'segredo-teste-123', GBP_AUTH_URL: 'http://127.0.0.1:9/auth', GBP_TOKEN_URL: 'http://127.0.0.1:9/token'
    });
    r = await pedir(`/p/${SLUG}/fotos?t=${T4}`);
    check('Perfil da Empresa: configurado, a página do dono mostra "Conectar o Perfil da Empresa"', r.s === 200 && r.texto.includes(`href="/p/${SLUG}/fotos/gbp?t=${T4}"`), r.s);
    r = await pedir(`/api/leads/${barbearia.id}/fotos-reais`, { login: true });
    check('Perfil da Empresa: a ficha sabe que está configurado', r.json.gbp === true);
    r = await pedir(`/p/${SLUG}/fotos/gbp?t=${T4}`);
    const google = new URL(r.h.get('location') || 'http://x/');
    check('Perfil da Empresa: vai para o login do Google com o retorno do sistema', r.s === 303 && google.href.startsWith('http://127.0.0.1:9/auth?') &&
      google.searchParams.get('redirect_uri') === `${BASE}/oauth/gbp/retorno` && google.searchParams.get('code_challenge_method') === 'S256', google.href);
    r = await pedir(`/p/${SLUG}/fotos/gbp?t=errado`);
    check('Perfil da Empresa: sem o token certo, não vai ao Google', r.s === 404, r.s);
    r = await pedir(`/oauth/gbp/retorno?error=access_denied&state=${google.searchParams.get('state')}`);
    volta = r.h.get('location') || '';
    aviso = volta ? await pedir(volta) : null;
    check('Perfil da Empresa: a volta do Google (sem login no painel) leva para a página do dono, com o aviso',
      r.s === 303 && volta.startsWith(`/p/${SLUG}/fotos?t=${T4}&aviso=`) && aviso.s === 200 && /não foi permitido/.test(aviso.texto), `${r.s} ${volta}`);
    r = await pedir(volta.replace(/aviso=[^&]+/, 'aviso=outro'));
    check('Perfil da Empresa: aviso que não existe não aparece', r.s === 200 && !/fd-aviso-erro/.test(r.texto));
    r = await pedir(`/oauth/gbp/retorno?code=x&state=${google.searchParams.get('state')}`);
    check('Perfil da Empresa: a mesma volta não vale duas vezes', r.s === 400 && /venceu/.test(r.texto), r.s);

    // ─── 6. Apagar a empresa apaga as fotos ──────────────────────────────────────
    const pasta = path.join(D, 'fotos-reais', barbearia.id);
    const antes = fs.existsSync(pasta) && fs.readdirSync(pasta).length;
    r = await pedir(`/api/leads/${barbearia.id}`, { metodo: 'DELETE', login: true });
    await pausa(100);
    const json = JSON.parse(fs.readFileSync(path.join(D, 'fotos-reais.json'), 'utf8'));
    check('apagar a empresa: as fotos e os registros dela saem do disco', r.s === 200 && antes > 0 && !fs.existsSync(pasta) && !json.empresas[barbearia.id], `${r.s} ${antes}`);
    r = await pedir(`/p/${SLUG}/fotos?t=${T4}`);
    check('apagar a empresa: o link do dono deixa de abrir', r.s === 404, r.s);
  } catch (e) {
    falhas++;
    console.log('FALHA erro inesperado →', e && e.stack);
  }

  servidorIA.close();
  console.log(`\n${ok} ok, ${falhas} falhas`);
  fs.rmSync(D, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
})();
