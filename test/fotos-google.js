/**
 * Fotos do Google dentro da regra do Google Maps Platform (src/fotos-google.js, src/site/fotos-vivo.js,
 * src/migracao-fotos-google.js e as rotas do servidor), com o Google falso (a Places API nova: a lista de fotos e o
 * endereço de cada foto). Nada chama o Google, a IA ou o WhatsApp de verdade.
 * - a migração única ao iniciar: as fotos baixadas, as capturas e os textos que a IA escreveu olhando as fotos saem;
 *   a ficha da IA e a chave das mensagens ficam idênticas (as mensagens prontas continuam valendo); o site sem nenhuma
 *   foto do Google fica como estava; rodar de novo não muda nada; o site padrão continua podendo ser marcado;
 * - a página ao vivo: a lista na hora e o crédito; a conferência do sistema com blocos neutros e nada do Google (sem
 *   custo); robôs sem fotos; o limite do dia; o nome da foto vencido; o Google fora do ar, lento ou mandando um
 *   endereço estranho; nada do Google no disco; a política de segurança e o robots.txt;
 * - o painel: "Ver fotos do Google" ao vivo, com login e dentro do limite; o limite em Configurações; o kit de dados;
 * - o WhatsApp: a prévia do link feita pelo sistema, sem miniatura.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const PORTA = 7400 + Math.floor(Math.random() * 300);
process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-google-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
process.env.QA_FALSO = '1';
process.env.GOOGLE_PLACES_API_KEY = 'chave-google-falsa-do-teste-123';
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
const D = process.env.DATA_DIR;
const BASE = process.env.PREVIA_URL;
const CHAVE = process.env.GOOGLE_PLACES_API_KEY;

let ok = 0;
let falhas = 0;
function check(nome, cond, extra) {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== undefined ? ` → ${String(extra).slice(0, 700)}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

// ─── Google falso (Places API nova) ──────────────────────────────────────────
const G = {
  fotos: {},             // placeId → [{ w, h, autor }]
  geracao: {},           // placeId → o número no nome das fotos (nome novo: o antigo venceu)
  vencidos: new Set(),   // nomes que respondem 400 (nome vencido)
  falhar: '',            // 'lista': a lista responde 500; 'lento': a lista demora 3 s
  hostErrado: false,     // o endereço da foto fora do Google
  listas: [], midias: [], chaves: new Set()
};
const nomeDe = (placeId, k) => `places/${placeId}/photos/g${G.geracao[placeId] || 1}-${k}`;
const google = http.createServer((req, res) => {
  G.chaves.add(String(req.headers['x-goog-api-key'] || ''));
  const json = (st, o) => { if (!res.headersSent) { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); } };
  const l = req.url.match(/^\/places\/([\w-]+)$/);
  if (l && req.headers['x-goog-fieldmask'] === 'id,photos') {
    G.listas.push(l[1]);
    if (G.falhar === 'lista') return json(500, { error: { message: 'Erro interno (teste)' } });
    const resposta = () => json(200, {
      id: l[1],
      photos: (G.fotos[l[1]] || []).map((f, k) => ({
        name: nomeDe(l[1], k), widthPx: f.w, heightPx: f.h,
        authorAttributions: [{ displayName: f.autor, uri: `https://maps.google.com/maps/contrib/teste-${k}`, photoUri: '//lh3.googleusercontent.com/a/teste' }],
        flagContentUri: `https://www.google.com/local/imagery/report/?cb_client=maps_api_places&image_key=teste-${l[1]}-${k}`,
        googleMapsUri: `https://www.google.com/maps/place//data=teste-${l[1]}-${k}`
      }))
    });
    return G.falhar === 'lento' ? setTimeout(resposta, 3000) : resposta();
  }
  if (l) return json(200, { id: l[1], businessStatus: 'OPERATIONAL' });
  const m = req.url.match(/^\/(places\/[\w-]+\/photos\/[\w-]+)\/media\?maxWidthPx=(\d+)&skipHttpRedirect=true$/);
  if (!m) return json(404, { error: { message: 'não encontrado (teste)' } });
  G.midias.push({ name: m[1], w: Number(m[2]) });
  if (G.vencidos.has(m[1])) return json(400, { error: { message: 'The photo resource name has expired (teste).' } });
  json(200, { name: `${m[1]}/media`, photoUri: G.hostErrado ? `https://fotos.exemplo.invalid/${m[1]}` : `https://lh3.googleusercontent.com/place-photos/teste-${m[1].replace(/\W+/g, '-')}=w${m[2]}` });
});

// ─── Os dados como o sistema guardava antes da regra ─────────────────────────
const ANTIGA = require('./fixtures/odontologia-antiga.json');
const caso = (rotulo) => copia(ANTIGA.casos.find(c => c.rotulo === rotulo).lead);
const AGORA = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const escrever = (rel, conteudo) => { const f = path.join(D, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, conteudo); return f; };

// A clínica com 5 fotos do Google: os nomes e os autores das fotos, as fotos preparadas (brilho e assinatura), os
// textos alternativos que a IA escreveu olhando as fotos, as capturas da conferência e a imagem da primeira tela na
// assinatura visual
const PA = 'PlaceClinicaTeste';
const AUTORES = ['Clínica Sorriso Leve', 'Clínica Sorriso Leve', 'Clínica Sorriso Leve', 'Paciente Fictício Teste', 'Paciente Fictício Teste'];
const MEDIDAS = [[1600, 1200], [1600, 1200], [1200, 1600], [1600, 1200], [1600, 1200]];
const ALTS_DA_IA = ['Recepção com sofá cinza e balcão de madeira clara', 'Consultório com cadeira azul e janela ampla', 'Sala de espera com plantas',
  'Corredor iluminado dos consultórios', 'Fachada de tijolos à vista'];
const A = caso('moderna/imersiva-5');
Object.assign(A, { id: 'fg-clinica', placeId: PA, phone: '(31) 98888-1111', mobile: true, status: 'novo' });
A.photos = MEDIDAS.map(([w, h], k) => ({ name: `places/${PA}/photos/antiga-${k}`, width: w, height: h, authors: [{ name: AUTORES[k], uri: `https://maps.google.com/maps/contrib/antigo-${k}` }] }));
const SLUG_A = 'clinica-sorriso-fgteste';
Object.assign(A.previa, {
  slug: SLUG_A, criadaEm: iso(AGORA - 86400000), expiraEm: iso(AGORA + 20 * 86400000), versaoSite: 1, situacao: 'publicada',
  validadaEm: iso(AGORA - 80000000), linkErro: '', desativadaEm: null, historico: [],
  fotos: MEDIDAS.map(([w, h], k) => ({ i: k, name: A.photos[k].name, autor: AUTORES[k], daEmpresa: k < 3, w, h, luz: 0.4, dh: `0f0f0f0f0f0f0f0f11223${k}` })),
  capturas: ['celular-topo.jpg', 'computador-topo.jpg'],
  conferencia: { disponivel: true, ok: true, erros: [], avisos: [], interacoes: {}, duracaoMs: 1, medidas: {} },
  assinatura: { 360: { e: [1, 2], i: { d: 'abcdef0123456789', c: ['112233'] } }, 1440: { e: [3], i: { d: '0123456789abcdef', c: ['445566'] } } }
});
A.previa.projeto.direcao.fotos = A.previa.projeto.direcao.fotos.map((f, k) => ({ ...f, alt: ALTS_DA_IA[k] }));
G.fotos[PA] = MEDIDAS.map(([w, h], k) => ({ w, h, autor: AUTORES[k] }));

// A clínica sem nenhuma foto do Google: as capturas mostram só o site (ficam)
const B = caso('moderna/tipografica-0');
const SLUG_B = 'clinica-sem-fotos-fgteste';
Object.assign(B, { id: 'fg-sem-fotos', name: 'Clínica Dente Claro Teste', placeId: 'PlaceSemFotos', phone: '(31) 98888-2222', mobile: true, status: 'novo', photos: [] });
Object.assign(B.previa, {
  slug: SLUG_B, criadaEm: iso(AGORA - 86400000), expiraEm: iso(AGORA + 20 * 86400000), versaoSite: 1, situacao: 'publicada',
  validadaEm: iso(AGORA - 80000000), linkErro: '', desativadaEm: null, historico: [], fotos: [],
  capturas: ['celular-topo.jpg'], conferencia: { disponivel: true, ok: true, erros: [], avisos: [], interacoes: {}, duracaoMs: 1, medidas: {} },
  assinatura: { 360: { e: [5], i: { d: 'fedcba9876543210', c: ['778899'] } } }
});

const ANTES_A = copia(A);
escrever('leads.json', JSON.stringify([A, B]));
escrever('settings.json', JSON.stringify({ senderName: 'Ana' }));
escrever('photos/0a1b2c3d.jpg', 'foto baixada do Google (teste)');
escrever(`previas/${SLUG_A}/fotos/0-480.jpg`, 'foto preparada (teste)');
escrever(`previas/${SLUG_A}/fotos/0-ia.jpg`, 'miniatura para a IA (teste)');
escrever(`previas/${SLUG_A}/capturas/celular-topo.jpg`, 'captura com foto do Google (teste)');
escrever(`previas/${SLUG_A}/capturas/computador-topo.jpg`, 'captura com foto do Google (teste)');
escrever(`previas/${SLUG_A}/rodada-1/celular-topo.jpg`, 'rodada (teste)');
escrever(`previas/${SLUG_A}/versoes/v1/celular-topo.jpg`, 'versão (teste)');
escrever(`previas/${SLUG_A}/versoes.json`, JSON.stringify({ versoes: [{ n: 1, capturas: ['celular-topo.jpg'], projeto: copia(A.previa.projeto), publicada: true }], ciclos: [] }));
escrever(`previas/${SLUG_B}/capturas/celular-topo.jpg`, 'captura sem foto do Google (teste)');
escrever('backup/leads-2026-12-01.json', JSON.stringify([{ ...copia(A), id: 'fg-apagada', previa: undefined }]));

(async () => {
  await new Promise(r => google.listen(0, '127.0.0.1', r));
  process.env.PLACES_BASE_URL = `http://127.0.0.1:${google.address().port}`;

  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const regras = require('../src/ia-regras');
  const ia = require('../src/ia');
  const previa = require('../src/previa');
  const qa = require('../src/site/qa');
  const fotosGoogle = require('../src/fotos-google');
  const fotosVivo = require('../src/site/fotos-vivo');
  const migracao = require('../src/migracao-fotos-google');
  const kit = require('../src/kit');

  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  const NAV = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' };
  let cookie = '';
  const pedir = async (url, { headers = {}, metodo = 'GET', body } = {}) => {
    const r = await fetch(BASE + url, { method: metodo, redirect: 'manual', headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const tipo = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    let json = null;
    if (tipo.includes('json')) { try { json = JSON.parse(buf.toString('utf8')); } catch (e) { /* sem JSON */ } }
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { s: r.status, h: r.headers, texto: buf.toString('utf8'), buf, json, tipo };
  };
  const comLogin = () => ({ cookie });
  const fotosDaPagina = (html, slug) => [...html.matchAll(new RegExp(`/p/${slug}/foto/(\\d+)/\\d+`, 'g'))].map(m => Number(m[1]));
  const creditoDe = (html) => { try { return JSON.parse((html.match(/<script type="application\/json" id="gbl-google-fotos">([\s\S]*?)<\/script>/) || [])[1] || 'null'); } catch (e) { return null; } };

  try {
    // ─── 1. A migração única ao iniciar ─────────────────────────────────────────
    const st = storage.read('settings', {});
    const reg = st.migracoes && st.migracoes.fotosGoogleV1;
    const a = leads.all().find(l => l.id === 'fg-clinica');
    const b = leads.all().find(l => l.id === 'fg-sem-fotos');
    check('migração: roda ao iniciar e fica registrada', Boolean(reg && reg.em && reg.empresas === 2 && reg.fotos === true && reg.backups === 1), JSON.stringify(reg));
    check('migração: as fotos guardadas da empresa viram só a contagem (a mesma de antes)',
      a && !('photos' in a) && JSON.stringify(a.fotosGoogle) === JSON.stringify(regras.contarFotos(ANTES_A)) && a.fotosGoogle.total === 5 && a.fotosGoogle.daEmpresa === 3,
      JSON.stringify(a && a.fotosGoogle));
    check('migração: cada foto do site guarda só a posição na lista do Google e a orientação',
      JSON.stringify(a.previa.fotos) === JSON.stringify([{ i: 0, o: 'h' }, { i: 1, o: 'h' }, { i: 2, o: 'v' }, { i: 3, o: 'h' }, { i: 4, o: 'h' }]), JSON.stringify(a.previa.fotos));
    check('migração: os textos alternativos que a IA escreveu olhando as fotos saem', a.previa.projeto.direcao.fotos.every(f => f.alt === ''), JSON.stringify(a.previa.projeto.direcao.fotos));
    check('migração: as capturas saem (com a marca de que a conferência aconteceu) e a imagem da assinatura visual sai; o resto fica',
      a.previa.capturas.length === 0 && a.previa.capturasApagadas === true && Object.values(a.previa.assinatura).every(x => !('i' in x)) &&
      JSON.stringify(a.previa.assinatura[360].e) === '[1,2]' && a.previa.conferencia.disponivel === true, JSON.stringify(a.previa.assinatura));
    check('migração: a ficha da IA e a chave da mensagem ficam idênticas (as mensagens prontas e as aprovações continuam valendo)',
      regras.ficha(a) === regras.ficha(ANTES_A) && ia.chaveDe(a) === ia.chaveDe(ANTES_A) && regras.ficha(a).includes('5'), `${ia.chaveDe(a)} ${ia.chaveDe(ANTES_A)}`);
    check('migração: o site sem nenhuma foto do Google fica como estava (capturas e assinatura)',
      b && b.fotosGoogle && b.fotosGoogle.total === 0 && !('photos' in b) && b.previa.capturas.join() === 'celular-topo.jpg' && !b.previa.capturasApagadas &&
      b.previa.assinatura[360].i && fs.existsSync(path.join(D, 'previas', SLUG_B, 'capturas', 'celular-topo.jpg')), JSON.stringify(b && b.previa.capturas));
    const pastaA = fs.existsSync(path.join(D, 'previas', SLUG_A)) ? fs.readdirSync(path.join(D, 'previas', SLUG_A)) : [];
    const versoes = JSON.parse(fs.readFileSync(path.join(D, 'previas', SLUG_A, 'versoes.json'), 'utf8'));
    check('migração: do disco saem as fotos baixadas e, na pasta do site, as fotos preparadas, as capturas, as rodadas e as das versões',
      !fs.existsSync(path.join(D, 'photos')) && pastaA.join() === 'versoes.json' &&
      versoes.versoes.every(v => v.capturas.length === 0 && v.projeto.direcao.fotos.every(f => f.alt === '')), pastaA.join());
    const bk = JSON.parse(fs.readFileSync(path.join(D, 'backup', 'leads-2026-12-01.json'), 'utf8'));
    check('migração: as cópias de segurança das empresas apagadas também ficam só com a contagem', bk[0] && !('photos' in bk[0]) && bk[0].fotosGoogle.total === 5, JSON.stringify(bk[0] && bk[0].fotosGoogle));
    check('migração: o site já conferido pode virar o padrão de qualidade (marcar captura o site de novo)',
      previa.motivoSemPadrao(a) === '' && previa.info(a).capturasApagadas === true && previa.info(b).capturasApagadas === false, previa.motivoSemPadrao(a));

    // Rodar de novo não muda nada
    const antesDeNovo = JSON.stringify(leads.all());
    const deNovo = migracao.migrar({ pastasCopia: { refazerCriativo: 'copias-motor' } });
    const outra = copia(a);
    check('migração: rodar de novo não muda nada (fica marcada; limpar o que já foi limpo não mexe em nada)',
      deNovo === null && JSON.stringify(leads.all()) === antesDeNovo && migracao.limparEmpresa(outra, ['refazerCriativo']) === 0 && JSON.stringify(outra) === JSON.stringify(a));

    // A cópia guardada de um "refazer" (o site anterior) também fica sem as fotos
    const comCopia = {
      id: 'x', name: 'Barbearia Teste Copia', photos: [{ name: 'places/P1x/photos/a', width: 1600, height: 1067, authors: [{ name: 'Alguém', uri: '' }] }],
      refazerCriativo: { copia: { previa: { versao: 2, slug: 'barbearia-copia-x', fotos: [{ i: 0, name: 'places/P1x/photos/a', autor: 'Alguém', w: 1600, h: 1067, luz: 0.5, dh: 'aa' }],
        projeto: { direcao: { fotos: [{ n: 1, uso: 'galeria', alt: 'Cadeira de barbeiro antiga' }] } }, capturas: ['celular-topo.jpg'], assinatura: { 360: { i: { d: 'x' } } } } } }
    };
    migracao.limparEmpresa(comCopia, ['refazerCriativo']);
    const cp = comCopia.refazerCriativo.copia.previa;
    check('migração: a cópia guardada ao refazer também fica só com a posição e a orientação, sem capturas e sem os textos da IA',
      JSON.stringify(cp.fotos) === '[{"i":0,"o":"h"}]' && cp.projeto.direcao.fotos[0].alt === '' && cp.capturas.length === 0 && cp.capturasApagadas === true && !cp.assinatura[360].i && !comCopia.photos,
      JSON.stringify(cp));
    // O padrão de qualidade: só sai quando mostrava fotos do Google (ou quando não dá para ter certeza)
    const padraoDe = (o) => ({ atual: () => o });
    const pv0 = { versao: 2, slug: 's-0', fotos: [], criadaEm: '2026-12-01T10:00:00.000Z' };
    check('padrão: as capturas ficam só quando o site do padrão não tinha nenhuma foto do Google e não foi refeito depois',
      migracao.padraoComFotosDoGoogle(padraoDe({ leadId: 'p', slug: 's-0', marcadoEm: '2026-12-02T10:00:00.000Z' }), [{ id: 'p', previa: pv0 }]) === false &&
      migracao.padraoComFotosDoGoogle(padraoDe({ leadId: 'p', slug: 's-0', marcadoEm: '2026-12-02T10:00:00.000Z' }), [{ id: 'p', previa: { ...pv0, fotos: [{ i: 0, o: 'h' }] } }]) === true &&
      migracao.padraoComFotosDoGoogle(padraoDe({ leadId: 'p', slug: 's-0', marcadoEm: '2026-11-30T10:00:00.000Z' }), [{ id: 'p', previa: pv0 }]) === true &&
      migracao.padraoComFotosDoGoogle(padraoDe({ leadId: 'p', slug: 's-0', marcadoEm: '2026-12-02T10:00:00.000Z' }), []) === true);

    // ─── 2. Login e o que o painel mostra ───────────────────────────────────────
    let r = await pedir('/api/login', { metodo: 'POST', body: { password: 'senha-de-teste' } });
    check('login', r.s === 200 && Boolean(cookie), r.s);
    r = await pedir('/api/leads/fg-clinica', { headers: comLogin() });
    check('ficha: a contagem das fotos, sem a lista de fotos, e o aviso das capturas que saíram',
      r.s === 200 && r.json.fotosGoogle && r.json.fotosGoogle.total === 5 && !('photos' in r.json) && r.json.previa && r.json.previa.capturasApagadas === true, JSON.stringify(r.json && r.json.fotosGoogle));
    r = await pedir('/api/leads/fg-clinica/dados.txt', { headers: comLogin() });
    const zip = await kit.build(leads.full('fg-clinica'));
    check('kit de dados: a ficha diz quantas fotos há no Google e onde ver; o .zip vai sem nenhuma foto',
      r.s === 200 && r.texto.includes('Fotos no Google Maps: 5 (3 publicadas pela própria empresa).') && /Ver fotos do Google/.test(r.texto) &&
      zip.fotos === 0 && !zip.zip.toString('latin1').includes('.jpg') && zip.zip.toString('latin1').includes('dados.json'), r.texto.split('\n').filter(x => /Fotos/.test(x)).join(' | '));
    r = await pedir('/api/photo?name=places/PlaceClinicaTeste/photos/antiga-0', { headers: comLogin() });
    check('painel: o endereço antigo das fotos guardadas (/api/photo) não existe mais', r.s === 404, r.s);

    // ─── 3. A página ao vivo ────────────────────────────────────────────────────
    fotosGoogle._limpar();
    let antes = { l: G.listas.length, m: G.midias.length };
    const pg = await pedir(`/p/${SLUG_A}`, { headers: NAV });
    const fotosPg = fotosDaPagina(pg.texto, SLUG_A);
    const credito = creditoDe(pg.texto);
    check('página: a lista de fotos vem do Google na hora (uma consulta, sem pedir foto nenhuma)', pg.s === 200 && fotosPg.length > 0 && G.listas.length === antes.l + 1 && G.midias.length === antes.m,
      `${pg.s} ${fotosPg.length} ${G.listas.length - antes.l} ${G.midias.length - antes.m}`);
    check('página: o crédito de cada foto ao vivo (quem publicou, com link; denunciar; Google Maps) e o script que o mostra',
      credito && credito.v === 1 && Object.keys(credito.f).length > 0 && Object.values(credito.f).every(x => x.a.length && /^https:\/\/maps\.google\.com\/maps\/contrib\/teste-\d$/.test(x.a[0][1]) &&
        /^https:\/\/www\.google\.com\/local\/imagery\/report\//.test(x.d) && /^https:\/\/www\.google\.com\/maps\//.test(x.m)) &&
      pg.texto.includes('<script src="/p/arquivos/google-credito.js" defer></script>') && pg.texto.includes('<link rel="stylesheet" href="/p/arquivos/google-credito.css">') &&
      pg.texto.includes('<link rel="preconnect" href="https://lh3.googleusercontent.com">'), JSON.stringify(credito).slice(0, 300));
    check('página: o texto alternativo é neutro (nada do que a IA escreveu olhando as fotos)', !ALTS_DA_IA.some(t => pg.texto.includes(t)) && /alt="Foto \d+ de [^"]+"/.test(pg.texto));
    check('página: a política de segurança libera só o endereço das fotos do Google, e a chave não aparece',
      /img-src 'self' data: https:\/\/\*\.googleusercontent\.com;/.test(pg.h.get('content-security-policy') || '') && !pg.texto.includes(CHAVE), pg.h.get('content-security-policy'));
    const css = await pedir(`/p/${SLUG_A}/estilo.css`, { headers: NAV });
    check('página: o CSS também sai com as fotos ao vivo', css.s === 200 && /text\/css/.test(css.tipo) && css.texto.length > 100, css.s);

    // A foto: o navegador vai direto à foto no Google
    antes = { l: G.listas.length, m: G.midias.length };
    const f0 = await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: NAV });
    const loc = f0.h.get('location') || '';
    check('foto: 302 direto para a foto no Google, na largura pedida, sem a chave, com cache curto só no navegador e sem referência',
      f0.s === 302 && /^https:\/\/lh3\.googleusercontent\.com\//.test(loc) && !loc.includes(CHAVE) && f0.h.get('cache-control') === 'private, max-age=300' &&
      f0.h.get('referrer-policy') === 'no-referrer' && G.midias.length === antes.m + 1 && G.midias[G.midias.length - 1].name === `places/${PA}/photos/g1-0` &&
      G.midias[G.midias.length - 1].w === 800 && G.listas.length === antes.l, `${f0.s} ${loc}`);
    check('foto: a chave vai só do servidor para o Google', G.chaves.size === 1 && G.chaves.has(CHAVE), [...G.chaves].join());
    const f9 = await pedir(`/p/${SLUG_A}/foto/9/800`, { headers: NAV });
    const fx = await pedir('/p/site-que-nao-existe/foto/0/800', { headers: NAV });
    check('foto: fora das fotos do site ou de um site que não existe → 404', f9.s === 404 && fx.s === 404, `${f9.s} ${fx.s}`);

    // Robôs: nenhuma foto do Google
    antes = { m: G.midias.length };
    const robos = [];
    for (const ua of ['WhatsApp/2.24.1.6 A', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'facebookexternalhit/1.1', 'curl/8.5.0', 'python-requests/2.31']) {
      robos.push((await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: { 'user-agent': ua } })).s);
    }
    check('robôs (WhatsApp, buscadores, redes, programas): 404 na foto, sem pedir nada ao Google', robos.every(s => s === 404) && G.midias.length === antes.m, robos.join());
    check('robôs: o detector reconhece robôs e deixa passar os navegadores',
      ['', 'TelegramBot (like TwitterBot)', 'Slackbot-LinkExpanding 1.0', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0 Safari/537.36']
        .every(ua => fotosGoogle.ehRobo({ get: () => ua })) &&
      [NAV['user-agent'], 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1']
        .every(ua => !fotosGoogle.ehRobo({ get: () => ua })));
    const robots = await pedir('/robots.txt');
    check('robots.txt: as fotos dos sites ficam fechadas para os buscadores', robots.texto.includes('Disallow: /p/*/foto/'), robots.texto);

    // ─── 4. A conferência do sistema: blocos neutros e nada do Google ──────────
    const QA = qa.cabecalhos();
    fotosGoogle._limpar();
    antes = { l: G.listas.length, m: G.midias.length };
    const pq = await pedir(`/p/${SLUG_A}`, { headers: { ...NAV, ...QA } });
    check('conferência: a mesma página (as mesmas fotos no mesmo lugar), sem o crédito do Google e sem o nome de quem publicou',
      pq.s === 200 && fotosDaPagina(pq.texto, SLUG_A).join() === fotosPg.join() && !pq.texto.includes('gbl-google-fotos') && !pq.texto.includes('google-credito') &&
      !pq.texto.includes('Paciente Fictício Teste') && !pq.texto.includes('maps.google.com/maps/contrib') && !pq.texto.includes('googleusercontent') && pq.texto.includes('Autor da foto'),
      `${pq.s} ${fotosDaPagina(pq.texto, SLUG_A).join()} | ${fotosPg.join()}`);
    const fq = await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: { ...NAV, ...QA } });
    const fq2 = await pedir(`/p/${SLUG_A}/foto/2/800`, { headers: { ...NAV, ...QA } });
    check('conferência: a foto é um bloco neutro com a proporção da foto (nada do Google, sem custo)',
      fq.s === 200 && /image\/svg\+xml/.test(fq.tipo) && fq.h.get('cache-control') === 'no-store' && fq.texto.startsWith('<svg') && fq.texto.includes('width="1600" height="1200"') &&
      fq2.texto.includes('width="1200" height="1600"') && G.midias.length === antes.m, `${fq.s} ${fq.tipo} ${fq.texto.slice(0, 120)}`);
    check('conferência: robôs com o cabeçalho da conferência continuam recebendo o bloco neutro (a conferência não é robô)',
      (await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: { 'user-agent': 'Mozilla/5.0 HeadlessChrome/131.0', ...QA } })).s === 200 && G.midias.length === antes.m);
    fotosGoogle._limpar();
    G.falhar = 'lista';
    const pqSem = await pedir(`/p/${SLUG_A}`, { headers: { ...NAV, ...QA } });
    G.falhar = '';
    check('conferência sem a lista do Google: o mesmo desenho, com o tamanho de reserva de cada foto (a página não muda)',
      pqSem.s === 200 && fotosDaPagina(pqSem.texto, SLUG_A).join() === fotosPg.join(), fotosDaPagina(pqSem.texto, SLUG_A).join());

    // ─── 5. O nome da foto vencido ──────────────────────────────────────────────
    fotosGoogle._limpar();
    await pedir(`/p/${SLUG_A}`, { headers: NAV }); // a lista (geração 1) fica na memória
    for (let k = 0; k < 5; k++) G.vencidos.add(nomeDe(PA, k));
    G.geracao[PA] = 2;
    antes = { l: G.listas.length, m: G.midias.length };
    const fv = await pedir(`/p/${SLUG_A}/foto/1/800`, { headers: NAV });
    check('nome da foto vencido: a lista é pedida de novo uma vez e a foto da mesma posição sai (302)',
      fv.s === 302 && G.listas.length === antes.l + 1 && G.midias.slice(antes.m).map(x => x.name).join() === `places/${PA}/photos/g1-1,places/${PA}/photos/g2-1`,
      `${fv.s} ${G.midias.slice(antes.m).map(x => x.name).join()}`);

    // ─── 6. O Google fora do ar, lento ou mandando um endereço estranho ────────
    G.falhar = 'lista';
    fotosGoogle._limpar();
    const pd = await pedir(`/p/${SLUG_A}`, { headers: NAV });
    const fd = await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: NAV });
    check('Google fora do ar: a página sai sem as fotos do Google (sem imagem quebrada) e a foto vira o bloco neutro',
      pd.s === 200 && fotosDaPagina(pd.texto, SLUG_A).length === 0 && !pd.texto.includes('gbl-google-fotos') && fd.s === 200 && /svg/.test(fd.tipo), `${pd.s} ${fd.s}`);
    G.falhar = 'lento';
    fotosGoogle._limpar();
    const t0 = Date.now();
    const pl = await pedir(`/p/${SLUG_A}`, { headers: NAV });
    const ms = Date.now() - t0;
    G.falhar = '';
    check('Google lento: a página não espera mais que 2,5 s e sai sem as fotos do Google', pl.s === 200 && ms < 2900 && fotosDaPagina(pl.texto, SLUG_A).length === 0, `${pl.s} ${ms} ms`);
    await pausa(600); // a resposta atrasada do Google falso chega e é ignorada
    G.hostErrado = true;
    fotosGoogle._limpar();
    const fh = await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: NAV });
    G.hostErrado = false;
    check('endereço da foto fora do Google: o servidor não redireciona (bloco neutro)', fh.s === 200 && /svg/.test(fh.tipo) && !fh.h.get('location'), `${fh.s} ${fh.h.get('location')}`);
    // A foto que saiu do Google sai da página (as outras são renumeradas), sem imagem quebrada
    fotosGoogle._limpar();
    G.fotos[PA] = MEDIDAS.slice(0, 2).map(([w, h], k) => ({ w, h, autor: AUTORES[k] }));
    const pmenos = await pedir(`/p/${SLUG_A}`, { headers: NAV });
    const nMenos = new Set(fotosDaPagina(pmenos.texto, SLUG_A));
    G.fotos[PA] = MEDIDAS.map(([w, h], k) => ({ w, h, autor: AUTORES[k] }));
    check('fotos que saíram do Google saem da página (só as 2 que ficaram, renumeradas)', pmenos.s === 200 && [...nMenos].every(n => n < 2) && nMenos.size > 0, [...nMenos].join());

    // ─── 7. O limite do dia ─────────────────────────────────────────────────────
    r = await pedir('/api/config', { headers: comLogin() });
    const uso = r.json && r.json.googleFotos;
    // Contam só as fotos mostradas de verdade (as que foram para o Google com o endereço certo): a primeira e a do nome vencido
    check('Configurações: o limite (padrão 300, máximo 5.000) e o uso de hoje e do mês (só as fotos mostradas contam)',
      uso && uso.padrao === 300 && uso.porDiaMax === 5000 && uso.hoje.fotos === [f0, fv].filter(x => x.s === 302).length && uso.hoje.fotos === 2 &&
      // as listas que vieram (as que falharam, 2 fora do ar e 1 lenta, contam como falhas)
      uso.hoje.falhas === 3 && uso.hoje.listas === G.listas.length - uso.hoje.falhas && uso.mes.fotos === uso.hoje.fotos, `${JSON.stringify(uso)} ${G.listas.length}`);
    const invalidos = [];
    for (const v of [-1, 5001, 'muitas']) invalidos.push((await pedir('/api/settings', { metodo: 'PUT', headers: comLogin(), body: { googleFotosPorDia: v } })).s);
    check('Configurações: o limite fora de 0 a 5.000 é recusado', invalidos.every(s => s === 400), invalidos.join());
    r = await pedir('/api/settings', { metodo: 'PUT', headers: comLogin(), body: { googleFotosPorDia: 0 } });
    fotosGoogle._limpar();
    antes = { l: G.listas.length, m: G.midias.length };
    const p0 = await pedir(`/p/${SLUG_A}`, { headers: NAV });
    const f00 = await pedir(`/p/${SLUG_A}/foto/0/800`, { headers: NAV });
    const fp0 = await pedir('/api/leads/fg-clinica/fotos-google/0?w=800', { headers: comLogin() });
    check('limite em 0: a página sai sem as fotos do Google, a foto vira o bloco neutro e nada é pedido ao Google',
      r.s === 200 && p0.s === 200 && fotosDaPagina(p0.texto, SLUG_A).length === 0 && !p0.texto.includes('gbl-google-fotos') && f00.s === 200 && /svg/.test(f00.tipo) &&
      G.listas.length === antes.l && G.midias.length === antes.m, `${r.s} ${p0.s} ${f00.s} ${G.listas.length - antes.l}`);
    check('limite em 0: "Ver fotos do Google" no painel avisa que o limite de hoje acabou (429)', fp0.s === 429 && /limite/.test(fp0.json.error), `${fp0.s} ${JSON.stringify(fp0.json)}`);
    r = await pedir('/api/settings', { metodo: 'PUT', headers: comLogin(), body: { googleFotosPorDia: 300 } });
    check('Configurações: o limite volta a 300', r.s === 200 && fotosGoogle.fotosPorDia() === 300, r.s);

    // ─── 8. "Ver fotos do Google" no painel ─────────────────────────────────────
    const semLogin = await fetch(`${BASE}/api/leads/fg-clinica/fotos-google`, { redirect: 'manual' });
    const lista = await pedir('/api/leads/fg-clinica/fotos-google', { headers: comLogin() });
    const lf = (lista.json && lista.json.fotos) || [];
    check('painel: "Ver fotos do Google" exige login', semLogin.status === 401, semLogin.status);
    check('painel: a lista ao vivo, com o tamanho, quem publicou (com link), denunciar e o limite; sem o nome das fotos no Google',
      lista.s === 200 && lista.json.configurado === true && lf.length === 5 && lf.every((f, j) => f.j === j && f.w > 0 && f.h > 0 && ['h', 'v', 'q'].includes(f.o) && f.autores.length && f.denunciar) &&
      lf.filter(f => f.daEmpresa).length === 3 && lista.json.limite.porDia === 300 && !lista.texto.includes('places/') && lista.h.get('cache-control') === 'no-store', lista.texto.slice(0, 300));
    antes = { m: G.midias.length };
    const fp = await pedir('/api/leads/fg-clinica/fotos-google/2?w=400', { headers: comLogin() });
    check('painel: cada foto vai direto ao Google (302, sem a chave) e conta no limite', fp.s === 302 && /^https:\/\/lh3\.googleusercontent\.com\//.test(fp.h.get('location') || '') &&
      !(fp.h.get('location') || '').includes(CHAVE) && G.midias.length === antes.m + 1 && G.midias[G.midias.length - 1].w === 400, `${fp.s} ${fp.h.get('location')}`);
    check('painel: foto fora da lista → 404', (await pedir('/api/leads/fg-clinica/fotos-google/12', { headers: comLogin() })).s === 404);

    // ─── 9. Nada do Google no disco ─────────────────────────────────────────────
    storage.flush();
    const arquivos = [];
    const varrer = (dir) => { for (const n of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, n.name); if (n.isDirectory()) varrer(f); else arquivos.push(f); } };
    varrer(D);
    const proibidos = ['googleusercontent', `places/${PA}/photos/`, 'Paciente Fictício Teste', 'maps/contrib/', 'imagery/report', CHAVE];
    const achados = arquivos.flatMap(f => { const t = fs.readFileSync(f).toString('utf8'); return proibidos.filter(p => t.includes(p)).map(p => `${path.relative(D, f)}: ${p}`); });
    const usoArq = JSON.parse(fs.readFileSync(path.join(D, 'google-uso.json'), 'utf8'));
    check('disco: nada do Google (fotos, nomes, autores, endereços ou a chave) em nenhum arquivo', achados.length === 0, achados.join(' | '));
    check('disco: o uso por dia guarda só os números', Object.values(usoArq.dias).every(d => Object.values(d).every(v => Number.isInteger(v))), JSON.stringify(usoArq));
    check('disco: nenhuma imagem guardada além das capturas do site sem fotos do Google',
      arquivos.filter(f => /\.(jpe?g|png|webp|avif)$/i.test(f)).map(f => path.relative(D, f)).join() === path.join('previas', SLUG_B, 'capturas', 'celular-topo.jpg'),
      arquivos.filter(f => /\.(jpe?g|png|webp|avif)$/i.test(f)).map(f => path.relative(D, f)).join());

    // ─── 10. Peças da página ao vivo (sem servidor) ─────────────────────────────
    const vivas = [{ w: 1200, h: 1600, o: 'v' }, { w: 1600, h: 1067, o: 'h' }, { w: 1600, h: 1067, o: 'h' }];
    check('ao vivo: cada foto é achada pela posição e, se a lista mudou, pela orientação; a que sumiu fica de fora',
      fotosVivo.resolver([{ i: 0, o: 'h' }, { i: 1, o: 'v' }], vivas).join() === '1,0' && fotosVivo.resolver([{ i: 1, o: 'h' }, { i: 7, o: 'q' }], vivas).join() === '1,-1');
    const leadT = { name: 'Clínica Teste', previa: { fotos: [{ i: 0, o: 'h' }, { i: 1, o: 'h' }, { i: 2, o: 'v' }], projeto: { direcao: { abertura: 'imersiva', capa: 1, fotos: [{ n: 1, uso: 'galeria', alt: 'Foto 1 de Clínica Teste' }, { n: 2, uso: 'galeria', alt: 'Foto 2 de Clínica Teste' }, { n: 3, uso: 'sobre', alt: '' }] } } } };
    const s1 = fotosVivo.semFotos(leadT, [0]);
    const s2 = fotosVivo.semFotos(leadT, 'todas');
    check('ao vivo: sem a foto da capa, a próxima foto deitada vira a capa e as outras são renumeradas (com o texto neutro)',
      s1.previa.fotos.length === 2 && s1.previa.projeto.direcao.capa === 1 && s1.previa.projeto.direcao.fotos.map(f => `${f.n}:${f.alt}`).join() === '1:Foto 1 de Clínica Teste,2:' &&
      s1.previa.projeto.direcao.abertura === 'imersiva' && leadT.previa.fotos.length === 3, JSON.stringify(s1.previa.projeto.direcao));
    check('ao vivo: sem nenhuma foto, a abertura fica tipográfica (e a empresa guardada não muda)',
      s2.previa.fotos.length === 0 && s2.previa.projeto.direcao.capa === 0 && s2.previa.projeto.direcao.abertura === 'tipografica' && leadT.previa.projeto.direcao.abertura === 'imersiva');
    const hCon = fotosVivo.hidratar(leadT, null, { conferencia: true });
    const hSem = fotosVivo.hidratar(leadT, null);
    check('ao vivo: sem a lista, a conferência desenha com o tamanho de reserva e "Autor da foto"; a visita sai sem as fotos',
      hCon.lead.previa.fotos.map(f => `${f.w}x${f.h}:${f.autor}`).join() === '1600x1067:Autor da foto,1600x1067:Autor da foto,1067x1600:Autor da foto' && hSem.lead.previa.fotos.length === 0,
      hCon.lead.previa.fotos.map(f => `${f.w}x${f.h}:${f.autor}`).join());
    check('ao vivo: o bloco neutro tem a proporção pedida', /^<svg [^>]*width="1200" height="1600"/.test(fotosVivo.svgEspera(1200, 1600)) && !/google/i.test(fotosVivo.svgEspera(1200, 1600)));
    check('capa pela regra: só foto da própria empresa, deitada e grande; foto de cliente nunca',
      fotosVivo.capaPelaRegra([{ o: 'h', w: 1600, h: 1067, daEmpresa: false }, { o: 'v', w: 1200, h: 1600, daEmpresa: true }, { o: 'h', w: 1600, h: 1067, daEmpresa: true }]) === 3 &&
      fotosVivo.capaPelaRegra([{ o: 'h', w: 1600, h: 1067, daEmpresa: false }, { o: 'h', w: 640, h: 427, daEmpresa: true }]) === 0);
    // A arte de divulgação, o post e o logotipo da empresa (um site de verdade abriu com a arte do consultório, com o
    // nome, o telefone e o CRO escritos): só o formato de foto de câmera ou de celular vai para a capa
    const fe = (w, h, daEmpresa = true) => ({ o: fotosVivo.orientacao(w, h), w, h, daEmpresa });
    check('capa pela regra: só o formato de foto (de 4:3 a 3:2); a arte de divulgação (16:9 ou mais larga), o post e o logotipo quadrados nunca',
      [[fe(1920, 1080)], [fe(1200, 628)], [fe(1640, 924)], [fe(1080, 1080)], [fe(1200, 1200)], [fe(1400, 1300)]].every(l => fotosVivo.capaPelaRegra(l) === 0)
      && fotosVivo.capaPelaRegra([fe(4032, 3024)]) === 1 && fotosVivo.capaPelaRegra([fe(1920, 1080), fe(4000, 3000)]) === 2);
    const pNaRegra = fotosVivo.fotosNaRegra({ direcao: { capa: 1, abertura: 'dividida', fotos: [] } }, { name: 'Consultório X' }, [fe(1920, 1080), fe(4032, 3024), fe(1080, 1080), fe(1080, 1080, false)]);
    check('as fotos da empresa com o formato de arte ficam fora do site (a de cliente fica), e a capa vai para a foto',
      pNaRegra.direcao.capa === 2 && pNaRegra.direcao.fotos.map(f => f.uso).join() === 'nao_usar,galeria,nao_usar,galeria', JSON.stringify(pNaRegra.direcao));
    // O site montado antes da regra: na página, a arte sai e a capa passa para a próxima foto boa (ou a abertura fica
    // tipográfica, nos sites com as fotos reais, sem foto de cliente na capa)
    const nomeArte = 'Consultório Odontológico Arte Fictícia';
    const comArte = (fotos2) => ({ name: nomeArte, previa: { fotos: [{ i: 0, o: 'h' }, { i: 1, o: 'h' }, { i: 2, o: 'v' }], projeto: { ...(fotos2 ? { criativo: { fotos: 2 } } : {}), direcao: { capa: 1, abertura: 'dividida', fotos: [1, 2, 3].map(n => ({ n, uso: 'galeria', alt: `Foto ${n} de X` })) } } } });
    const vivaArte = (segunda) => ({ fotos: [{ w: 1920, h: 1080, o: 'h', autores: [{ nome: nomeArte }] }, { ...segunda, autores: [{ nome: nomeArte }] }, { w: 3024, h: 4032, o: 'v', autores: [{ nome: 'Cliente Fictício' }] }] });
    const hBoa = fotosVivo.hidratar(comArte(true), vivaArte({ w: 4000, h: 3000, o: 'h' }));
    const hSo = fotosVivo.hidratar(comArte(true), vivaArte({ w: 1200, h: 628, o: 'h' }));
    check('na página do site montado antes: a arte da empresa sai e a capa passa para a foto boa; só com artes, a abertura fica tipográfica (a foto de cliente não vai para a capa)',
      hBoa.lead.previa.fotos.map(f => `${f.w}x${f.h}`).join() === '4000x3000,3024x4032' && hBoa.lead.previa.projeto.direcao.capa === 1
      && hSo.lead.previa.fotos.map(f => `${f.w}x${f.h}`).join() === '3024x4032' && hSo.lead.previa.projeto.direcao.capa === 0 && hSo.lead.previa.projeto.direcao.abertura === 'tipografica',
      JSON.stringify([hBoa.lead.previa.projeto.direcao.capa, hSo.lead.previa.projeto.direcao]));
    check('largura pedida ao Google: a da página, arredondada para cima entre as de sempre', [100, 480, 500, 1200, 3000].map(fotosGoogle.larguraDe).join() === '400,480,800,1200,1600');

    // ─── 11. WhatsApp: a prévia do link feita pelo sistema, sem miniatura ──────
    const url = previa.urlPublica ? previa.urlPublica(a) : `${BASE}/p/${SLUG_A}`;
    const texto = `Oi! Montei uma demonstração do site: ${url}\n\nO que acharam?`;
    const lp = previa.previaDoLink(a, texto);
    check('WhatsApp: a prévia do link leva o título e a descrição da página e nenhuma miniatura (nada é buscado na página nem no Google)',
      lp && lp['matched-text'] === url && lp['canonical-url'] === url && lp.title === `Demonstração do site — ${regras.nomeCurto(a.name)}` && lp.description.length > 10 &&
      !/\*/.test(lp.description) && Object.keys(lp).sort().join() === 'canonical-url,description,matched-text,title', JSON.stringify(lp));
    check('WhatsApp: sem o link do site na mensagem, sem prévia', previa.previaDoLink(a, 'Oi! Tudo bem?') === null && previa.previaDoLink({ name: 'X' }, texto) === null);
  } finally {
    google.close();
  }

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
