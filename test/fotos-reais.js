/**
 * Fotos autorizadas pela empresa (src/fotos-reais.js, src/fotos-reais-sharp.js e src/fotos-reais-ia.js), com a IA falsa:
 * nada chama a IA, o Google ou o WhatsApp de verdade. As fotos do teste são geradas aqui (padrões, sem pessoas).
 * - a conferência: formatos (JPEG, PNG e WebP; HEIC com a dica do iPhone; o tipo informado precisa bater), tamanho,
 *   medidas mínimas e máximas;
 * - o preparo: AVIF e WebP nas larguras certas (sem aumentar), o JPEG da prévia do link e o da IA, a foto girada pela
 *   orientação da câmera, nenhum metadado (EXIF, GPS) nos arquivos, pasta 700 e arquivos 600, o fundo transparente;
 * - as medidas: nitidez (a foto desfocada é marcada), luz, cores principais, o lado calmo e a assinatura (quase iguais);
 * - a análise: o pedido à IA (esforço baixo, a foto e só o nicho, sem o nome da empresa) e as regras (aprovada, revisar,
 *   recusada e duplicada), a IA fora do ar ou desligada;
 * - as suas mudanças (categoria, função, texto alternativo, aprovar e recusar), remover, apagar com a empresa;
 * - o link do dono (prazo, cancelar, link trocado, assinatura) e os limites; a fila (uma foto de cada vez).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-reais-'));
process.env.ANTHROPIC_API_KEY = '';
process.env.FOTOS_REAIS_LIMITES = 'porEmpresa:12,donoPorDia:3';
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
const D = process.env.DATA_DIR;

const sharp = require('sharp');
const storage = require('../src/storage');
const leads = require('../src/leads');
const prep = require('../src/fotos-reais-sharp');
const regras = require('../src/fotos-reais-ia');
const fotosReais = require('../src/fotos-reais');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra) {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== undefined ? ` → ${String(extra).slice(0, 700)}` : ''}`); }
}
async function falha(fn) { try { await fn(); return null; } catch (e) { return e; } }

// ─── Fotos do teste ──────────────────────────────────────────────────────────
/** Pontos pseudoaleatórios (sempre os mesmos para a mesma semente). */
function aleatorio(semente) {
  let s = semente >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** Uma "foto" com textura (blocos de cor e ruído), em RGB cru. calmaDireita: a metade direita lisa. */
async function foto(w, h, { semente = 1, calmaDireita = false, cor = null, escura = false } = {}) {
  const r = aleatorio(semente);
  const data = Buffer.alloc(w * h * 3);
  const blocos = Array.from({ length: 24 }, () => [r() * w, r() * h, 40 + r() * 160, [r() * 255, r() * 255, r() * 255]]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 3;
      let c = cor ? cor.slice() : [120, 110, 100];
      if (!(calmaDireita && x > w * 0.55)) {
        for (const [bx, by, br, bc] of blocos) if (Math.abs(x - bx) < br && Math.abs(y - by) < br * 0.7) { c = bc.slice(); break; }
        const ruido = (r() - 0.5) * 60;
        c = c.map(v => v + ruido);
      }
      if (escura) c = c.map(v => v * 0.08);
      data[p] = Math.max(0, Math.min(255, c[0])); data[p + 1] = Math.max(0, Math.min(255, c[1])); data[p + 2] = Math.max(0, Math.min(255, c[2]));
    }
  }
  return sharp(data, { raw: { width: w, height: h, channels: 3 } });
}
const jpeg = async (img, q = 85) => (await img).jpeg({ quality: q }).toBuffer();

// ─── IA falsa ─────────────────────────────────────────────────────────────────
const IA = { pedidos: [], respostas: [], falhar: 0 };
const USO = { input_tokens: 1500, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 1200 };
const servidorIA = http.createServer((req, res) => {
  let corpo = '';
  req.on('data', d => { corpo += d; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(corpo || '{}'); } catch (e) { /* sem JSON */ }
    IA.pedidos.push(body);
    if (IA.falhar > 0) { IA.falhar--; res.writeHead(500, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'Erro interno (teste)' } })); }
    const proxima = IA.respostas.shift() || resposta();
    const msg = { id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: JSON.stringify(proxima) }], usage: USO };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(msg));
  });
});
/** Uma resposta da IA (aprovada, por padrão), com mudanças. */
function resposta(m = {}) {
  return {
    categoria: 'interno', impropria: false, qualidade: { nota: 8, problemas: [] }, combina: true,
    pessoas: { rostos: 0, identificaveis: false, criancas: false, paciente: false }, dados_pessoais: [],
    foco: { x: 0.4, y: 0.5 }, lado_calmo: 'direita', alt: 'Foto de salão com cadeiras de couro e espelhos iluminados',
    ve: [{ item: 'cadeiras de couro', confianca: 'alta' }, { item: 'espelhos', confianca: 'media' }], cores_marca: ['#112233'],
    resumo: 'O salão por dentro, bem iluminado.', ...m
  };
}

function novaEmpresa(nome, segment) {
  const placeId = `place-${nome.toLowerCase().replace(/\W+/g, '-')}`;
  leads.upsert({ placeId, segment, name: nome, phone: '(47) 99999-0000' });
  const l = leads.all().find(x => x.placeId === placeId);
  l.previa = { slug: `${nome.toLowerCase().replace(/\W+/g, '-')}-x1y2`, criadaEm: new Date().toISOString() };
  return l;
}
const esperar = () => fotosReais.esperarAnalises();
const fotoDe = (lead, id) => fotosReais.listar(lead).fotos.find(f => f.id === id);

(async () => {
  await new Promise(r => servidorIA.listen(0, '127.0.0.1', r));
  const barbearia = novaEmpresa('Barbearia Navalha Teste', 'barbearia');
  const clinica = novaEmpresa('Clínica Sorriso Teste', 'odontologia');
  const pizzaria = novaEmpresa('Pizzaria Forno Teste', 'pizzaria');
  try {
    // ─── 1. Conferência ───────────────────────────────────────────────────────
    console.log('\n1. Conferência da foto');
    const j1 = await jpeg(foto(1600, 1200, { semente: 7 }));
    const png = await (await foto(900, 700, { semente: 8 })).png().toBuffer();
    const webp = await (await foto(1000, 800, { semente: 9 })).webp().toBuffer();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(64)]);
    check('JPEG, PNG e WebP passam na conferência', prep.conferir(j1, 'image/jpeg') === 'jpeg' && prep.conferir(png, 'image/png') === 'png' && prep.conferir(webp, 'image/webp') === 'webp');
    const eHeic = await falha(() => prep.conferir(heic, 'image/heic'));
    check('HEIC recusado (415) com a dica do iPhone', eHeic && eHeic.status === 415 && /iPhone/.test(eHeic.message), eHeic && eHeic.message);
    const eTipo = await falha(() => prep.conferir(png, 'image/jpeg'));
    check('o conteúdo precisa bater com o tipo informado (PNG dizendo ser JPEG: 415)', eTipo && eTipo.status === 415);
    const eGif = await falha(() => prep.conferir(Buffer.from('GIF89a........'), 'image/gif'));
    check('outros formatos: 415 com o que mandar', eGif && eGif.status === 415 && /JPEG, PNG ou WebP/.test(eGif.message));
    const grande = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(prep.MAX_BYTES)]);
    const eGrande = await falha(() => prep.conferir(grande, 'image/jpeg'));
    check('mais de 20 MB: 413', eGrande && eGrande.status === 413);
    const eVazio = await falha(() => prep.conferir(Buffer.alloc(0), 'image/jpeg'));
    check('sem arquivo: 400', eVazio && eVazio.status === 400);
    const pasta = path.join(D, 'teste-prep');
    fs.mkdirSync(pasta, { recursive: true });
    const pequena = await jpeg(foto(500, 400, { semente: 3 }));
    const ePequena = await falha(() => prep.preparar(pequena, 'image/jpeg', pasta, 'aaaaaaaaaaaa'));
    check('foto pequena demais (lado menor abaixo de 600 px): 422 com as medidas', ePequena && ePequena.status === 422 && /500 × 400/.test(ePequena.message), ePequena && ePequena.message);
    const quebrada = Buffer.concat([j1.subarray(0, 600), Buffer.alloc(200)]);
    const eQuebrada = await falha(() => prep.preparar(quebrada, 'image/jpeg', pasta, 'bbbbbbbbbbbb'));
    check('foto quebrada: 422 e nenhum arquivo deixado na pasta', eQuebrada && eQuebrada.status === 422 && !fs.readdirSync(pasta).some(n => n.startsWith('bbbbbbbbbbbb')), eQuebrada && eQuebrada.message);

    // ─── 2. Preparo ───────────────────────────────────────────────────────────
    console.log('\n2. Preparo (sharp)');
    const r1 = await prep.preparar(j1, 'image/jpeg', pasta, 'cccccccccccc');
    const arqs = fs.readdirSync(pasta).filter(n => n.startsWith('cccccccccccc-')).sort();
    check('larguras 480, 800, 1200 e 1600 em AVIF e WebP, mais o JPEG da prévia do link e o da IA',
      r1.larguras.join() === '480,800,1200,1600' && arqs.join() === ['1200.avif', '1200.webp', '1600.avif', '1600.webp', '480.avif', '480.webp', '800.avif', '800.webp', 'ia.jpg', 'link.jpg'].map(n => `cccccccccccc-${n}`).sort().join(), arqs.join());
    const m480 = await sharp(path.join(pasta, 'cccccccccccc-480.avif')).metadata();
    const m1600 = await sharp(path.join(pasta, 'cccccccccccc-1600.webp')).metadata();
    const mLink = await sharp(path.join(pasta, 'cccccccccccc-link.jpg')).metadata();
    const mIa = await sharp(path.join(pasta, 'cccccccccccc-ia.jpg')).metadata();
    check('cada arquivo no formato e na largura certos (AVIF 480, WebP 1600, JPEG 1200 da prévia do link, JPEG 768 da IA)',
      m480.format === 'heif' && m480.compression === 'av1' && m480.width === 480 && m1600.format === 'webp' && m1600.width === 1600 &&
      mLink.format === 'jpeg' && mLink.width === 1200 && mIa.format === 'jpeg' && Math.max(mIa.width, mIa.height) === 768, JSON.stringify([m480.width, m1600.width, mLink.width, mIa.width]));
    const estreita = await jpeg(foto(1000, 750, { semente: 11 }));
    const r2 = await prep.preparar(estreita, 'image/jpeg', pasta, 'dddddddddddd');
    const m2 = await sharp(path.join(pasta, 'dddddddddddd-1000.webp')).metadata();
    check('sem aumentar a foto: 1000 px de largura gera 480, 800 e 1000 (nada de 1200 ou 1600)',
      r2.larguras.join() === '480,800,1000' && m2.width === 1000 && !fs.existsSync(path.join(pasta, 'dddddddddddd-1200.webp')), r2.larguras.join());
    check('largurasPara: a própria largura só quando passa 10% da maior das de sempre', prep.largurasPara(1250).join() === '480,800,1200' && prep.largurasPara(700).join() === '480,700' && prep.largurasPara(3000).join() === '480,800,1200,1600');
    // Foto de celular deitada com a orientação 6 (girar 90°) e EXIF com GPS
    const comExif = await (await foto(1200, 800, { semente: 12 })).withExif({ IFD0: { Make: 'CelularTeste', Model: 'X9' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '26/1 18/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const mOrig = await sharp(comExif).metadata();
    const r3 = await prep.preparar(comExif, 'image/jpeg', pasta, 'eeeeeeeeeeee');
    const saidas = fs.readdirSync(pasta).filter(n => n.startsWith('eeeeeeeeeeee-'));
    const metas = await Promise.all(saidas.map(n => sharp(path.join(pasta, n)).metadata()));
    check('a foto do celular sai girada pela orientação da câmera (1200 × 800 com orientação 6 → 800 × 1200)',
      mOrig.orientation === 6 && Boolean(mOrig.exif) && r3.w === 800 && r3.h === 1200 && metas.every(m => m.height > m.width), JSON.stringify({ w: r3.w, h: r3.h }));
    const bytes = saidas.map(n => fs.readFileSync(path.join(pasta, n)));
    check('nenhum arquivo leva os metadados da original (EXIF, GPS, aparelho, orientação, perfil de cor)',
      metas.every(m => !m.exif && !m.xmp && !m.iptc && !m.orientation) && bytes.every(b => !b.includes('CelularTeste') && !b.includes('GPS')), JSON.stringify(metas.map(m => [Boolean(m.exif), m.orientation])));
    const modos = fs.readdirSync(pasta).map(n => fs.statSync(path.join(pasta, n)).mode & 0o777);
    check('arquivos 600 (só o sistema lê)', modos.every(m => m === 0o600), modos.map(m => m.toString(8)).join());
    // Logotipo em PNG com fundo transparente
    const logo = await sharp({ create: { width: 900, height: 600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><circle cx="450" cy="300" r="220" fill="#b0122c"/><rect x="330" y="250" width="240" height="100" fill="#ffffff"/></svg>'), top: 0, left: 0 }]).png().toBuffer();
    const r4 = await prep.preparar(logo, 'image/png', pasta, 'ffffffffffff');
    const mLogoWebp = await sharp(path.join(pasta, 'ffffffffffff-480.webp')).metadata();
    const mLogoJpg = await sharp(path.join(pasta, 'ffffffffffff-link.jpg')).stats();
    check('logotipo em PNG transparente: o fundo transparente fica no WebP/AVIF; no JPEG da prévia, branco',
      r4.alfa && mLogoWebp.hasAlpha && mLogoJpg.channels.slice(0, 3).every(c => c.max === 255), JSON.stringify({ alfa: r4.alfa, a: mLogoWebp.hasAlpha }));
    check('as cores principais do logotipo saem das medidas (vermelho e branco)',
      r4.medidas.cores.some(c => /^#(a|b)[0-9a-f]1/.test(c.hex)) && r4.medidas.cores.some(c => c.hex === '#ffffff'), JSON.stringify(r4.medidas.cores));

    // ─── 3. Medidas ───────────────────────────────────────────────────────────
    console.log('\n3. Medidas técnicas');
    const desfocada = await (await foto(1600, 1200, { semente: 7 })).blur(14).jpeg().toBuffer();
    const r5 = await prep.preparar(desfocada, 'image/jpeg', pasta, 'a1a1a1a1a1a1');
    check('nitidez: a foto desfocada mede bem menos que a nítida e é marcada "desfocada"',
      r1.medidas.nitidez > prep.NITIDEZ_BAIXA * 4 && r5.medidas.nitidez < prep.NITIDEZ_BAIXA && r5.problemas.includes('desfocada') && !r1.problemas.includes('desfocada'),
      JSON.stringify([r1.medidas.nitidez, r5.medidas.nitidez]));
    const escura = await jpeg(foto(1200, 900, { semente: 4, escura: true }));
    const r6 = await prep.preparar(escura, 'image/jpeg', pasta, 'a2a2a2a2a2a2');
    check('luz: a foto escura é marcada "escura"', r6.medidas.luz < 0.12 && r6.problemas.includes('escura'), JSON.stringify(r6.medidas.luz));
    const calma = await jpeg(foto(1600, 1000, { semente: 5, calmaDireita: true, cor: [210, 205, 198] }));
    const r7 = await prep.preparar(calma, 'image/jpeg', pasta, 'a3a3a3a3a3a3');
    check('lado calmo: a metade direita lisa (onde cabe texto) é a mais calma',
      r7.medidas.ladoCalmo === 'direita' && r7.medidas.lados.direita.calma > r7.medidas.lados.esquerda.calma, JSON.stringify(r7.medidas.lados));
    check('baixa resolução (nenhum lado com 1200 px) só informa', r2.problemas.includes('baixa_resolucao') && !prep.PEDEM_REVISAO.includes('baixa_resolucao'));
    const mesmaMenor = await sharp(j1).resize({ width: 900 }).jpeg({ quality: 60 }).toBuffer();
    const r8 = await prep.preparar(mesmaMenor, 'image/jpeg', pasta, 'a4a4a4a4a4a4');
    const { distancia, QUASE_IGUAIS } = require('../src/site/barbearia');
    check('assinatura: a mesma foto menor e mais comprimida fica quase igual; outra foto, não',
      /^[0-9a-f]{22}$/.test(r1.medidas.dh) && distancia(r1.medidas.dh, r8.medidas.dh) <= QUASE_IGUAIS && distancia(r1.medidas.dh, r7.medidas.dh) > QUASE_IGUAIS,
      JSON.stringify([distancia(r1.medidas.dh, r8.medidas.dh), distancia(r1.medidas.dh, r7.medidas.dh)]));

    // ─── 4. Regras (sem a IA) ─────────────────────────────────────────────────
    console.log('\n4. Regras da análise');
    const A = (m = {}) => regras.normalizar(resposta(m));
    const dec = (m, extra = {}) => regras.decidir({ analise: A(m), nicho: 'barbearia', ...extra });
    check('a resposta conferida: o texto alternativo sem "Foto de" e com maiúscula; foco entre 0 e 1; cores só do logotipo',
      A().alt === 'Salão com cadeiras de couro e espelhos iluminados' && A({ foco: { x: 4, y: -1 } }).foco.x === 1 && A().coresMarca.length === 0 &&
      A({ categoria: 'logotipo', cores_marca: ['#AA0011', 'vermelho', '#fff'] }).coresMarca.join() === '#aa0011');
    check('resposta fora do formato: null (a foto vai para a sua revisão)', regras.normalizar({ categoria: 'xyz' }) === null && regras.normalizar({ ...resposta(), impropria: 'sim' }) === null);
    check('aprovada: boa, do segmento, sem pessoas', dec().status === 'aprovada');
    check('imprópria: recusada', dec({ impropria: true }).status === 'recusada');
    check('dados pessoais à mostra: recusada, dizendo quais', dec({ dados_pessoais: ['placa_de_veiculo'] }).status === 'recusada' && /placa de veículo/.test(dec({ dados_pessoais: ['placa_de_veiculo'] }).motivo));
    check('não combina com o segmento: recusada', dec({ combina: false }).status === 'recusada');
    check('qualidade baixa (nota 3): recusada', dec({ qualidade: { nota: 3, problemas: ['escura'] } }).status === 'recusada');
    check('desfocada para a IA e nas medidas: recusada; só para a IA: revisar',
      dec({ qualidade: { nota: 6, problemas: ['desfocada'] } }, { tecnicos: ['desfocada'] }).status === 'recusada' && dec({ qualidade: { nota: 6, problemas: ['desfocada'] } }).status === 'revisar');
    check('odontologia: paciente ou resultado de tratamento, recusada (nunca entra)',
      regras.decidir({ analise: A({ pessoas: { rostos: 1, identificaveis: true, criancas: false, paciente: true } }), nicho: 'odontologia', pessoas: true }).status === 'recusada' &&
      regras.decidir({ analise: A({ categoria: 'resultados' }), nicho: 'odontologia' }).status === 'recusada' &&
      regras.decidir({ analise: A({ categoria: 'resultados' }), nicho: 'barbearia' }).status === 'aprovada');
    check('pessoa que dá para reconhecer: revisar sem a autorização das pessoas; aprovada com ela',
      dec({ pessoas: { rostos: 2, identificaveis: true, criancas: false, paciente: false } }).status === 'revisar' &&
      dec({ pessoas: { rostos: 2, identificaveis: true, criancas: false, paciente: false } }, { pessoas: true }).status === 'aprovada');
    check('criança: sempre a sua revisão', dec({ pessoas: { rostos: 1, identificaveis: true, criancas: true, paciente: false } }, { pessoas: true }).status === 'revisar');
    check('qualidade média (nota 5) ou problema técnico (escura): revisar', dec({ qualidade: { nota: 5, problemas: [] } }).status === 'revisar' && dec({}, { tecnicos: ['escura'] }).status === 'revisar');
    check('baixa resolução não pede revisão (só informa)', dec({}, { tecnicos: ['baixa_resolucao', 'proporcao'] }).status === 'aprovada');
    check('categoria "outra": revisar', dec({ categoria: 'outra' }).status === 'revisar');
    check('sem análise: revisar', regras.decidir({ analise: null }).status === 'revisar');
    check('função sugerida pela categoria e pelo nicho',
      regras.funcaoPadrao('fachada', 'barbearia') === 'localizacao' && regras.funcaoPadrao('produtos', 'pizzaria') === 'cardapio' && regras.funcaoPadrao('produtos', 'barbearia') === 'servicos' &&
      regras.funcaoPadrao('resultados', 'odontologia') === 'nenhuma' && regras.funcaoPadrao('logotipo', 'odontologia') === 'marca' && !regras.funcoesDo('barbearia').includes('cardapio'));

    // ─── 5. Entrada, fila e análise (IA falsa) ────────────────────────────────
    console.log('\n5. Entrada, fila e análise com a IA falsa');
    // Sem a IA: a foto vai para a sua revisão
    const semIA = await fotosReais.adicionar(barbearia, j1, 'image/jpeg', { origem: 'painel', autorizacao: { pessoas: false } });
    check('a foto entra com o status "analisando" e a autorização registrada', semIA.status === 'analisando' && /^[a-f0-9]{12}$/.test(semIA.id));
    await esperar();
    const fSemIA = fotoDe(barbearia, semIA.id);
    check('sem a chave da IA: revisar, dizendo o motivo', fSemIA.status === 'revisar' && /ANTHROPIC_API_KEY/.test(fSemIA.motivo), fSemIA.motivo);
    const pastaEmpresa = fotosReais.pastaDe(barbearia.id);
    check('pasta da empresa 700', (fs.statSync(pastaEmpresa).mode & 0o777) === 0o700, (fs.statSync(pastaEmpresa).mode & 0o777).toString(8));
    const guardado = JSON.stringify(storage.read('fotos-reais', {}));
    const registro = storage.read('fotos-reais', {}).empresas[barbearia.id].fotos[0];
    check('registro da autorização: quem, quando, a versão e o texto, e as pessoas',
      registro.autorizacao.por === 'gbl' && registro.autorizacao.versao === fotosReais.AUTORIZACAO.versao && registro.autorizacao.texto === fotosReais.AUTORIZACAO.gbl && registro.autorizacao.pessoas === false && Boolean(registro.autorizacao.em));
    check('nada do arquivo original nos dados (só medidas e a análise)', !guardado.includes('base64') && guardado.length < 20000, guardado.length);

    // Com a IA falsa
    process.env.ANTHROPIC_API_KEY = 'sk-ant-teste-falsa-0000000000000000';
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${servidorIA.address().port}`;
    IA.respostas.push(resposta({ categoria: 'interno' }));
    const t13 = await jpeg(foto(1600, 1100, { semente: 13 }));
    const f1 = await fotosReais.adicionar(barbearia, t13, 'image/jpeg', { origem: 'dono', autorizacao: { pessoas: false, nome: 'Carlos  Teste' } });
    await esperar();
    const p1 = IA.pedidos[IA.pedidos.length - 1];
    const textoPedido = JSON.stringify(p1.messages);
    const img = p1.messages[0].content.find(b => b.type === 'image');
    const iaJpg = fs.readFileSync(path.join(pastaEmpresa, `${f1.id}-ia.jpg`)).toString('base64');
    check('o pedido à IA: esforço baixo, o formato da análise, as instruções em cache e a foto da IA (768 px)',
      p1.output_config && p1.output_config.effort === 'low' && JSON.stringify(p1.output_config.format.schema) === JSON.stringify(regras.SCHEMA) &&
      p1.system[0].text === regras.SISTEMA && p1.system[0].cache_control && img && img.source.data === iaJpg, JSON.stringify({ e: p1.output_config && p1.output_config.effort }));
    check('o pedido leva só o nicho e a origem: nem o nome da empresa, nem o telefone, nem quem mandou',
      /Segmento da empresa: Barbearia/.test(textoPedido) && /enviada pelo dono/.test(textoPedido) && !textoPedido.includes('Navalha') && !textoPedido.includes('99999') && !textoPedido.includes('Carlos'));
    const v1 = fotoDe(barbearia, f1.id);
    check('aprovada pela análise, com categoria, função sugerida e texto alternativo limpos',
      v1.status === 'aprovada' && v1.categoria === 'interno' && v1.funcao === 'sobre' && v1.alt === 'Salão com cadeiras de couro e espelhos iluminados' && v1.analise.ve.length === 2, JSON.stringify(v1));
    const reg1 = storage.read('fotos-reais', {}).empresas[barbearia.id].fotos.find(f => f.id === f1.id);
    check('origem "dono": a autorização do dono, com o nome dele (espaços limpos)', reg1.autorizacao.por === 'dono' && reg1.autorizacao.texto === fotosReais.AUTORIZACAO.dono && reg1.autorizacao.nome === 'Carlos Teste');
    check('o custo da análise fica registrado (ia-log, motivo "foto")', storage.read('ia-log', []).some(x => x.motivo === 'foto' && x.leadId === barbearia.id));

    // Quase igual: duplicada, sem chamar a IA
    const antes = IA.pedidos.length;
    const dup = await fotosReais.adicionar(barbearia, await sharp(t13).resize({ width: 1100 }).jpeg({ quality: 70 }).toBuffer(), 'image/jpeg', { origem: 'painel' });
    await esperar();
    const vDup = fotoDe(barbearia, dup.id);
    check('a quase igual a outra foto da empresa vira "duplicada", sem gastar com a IA', vDup.status === 'duplicada' && vDup.duplicadaDe === f1.id && IA.pedidos.length === antes, JSON.stringify(vDup));

    // Regras pela IA falsa: pessoas sem autorização, dados pessoais, odontologia
    IA.respostas.push(resposta({ categoria: 'equipe', pessoas: { rostos: 2, identificaveis: true, criancas: false, paciente: false } }));
    const fp = await fotosReais.adicionar(barbearia, await jpeg(foto(1400, 1000, { semente: 21 })), 'image/jpeg', { origem: 'painel' });
    IA.respostas.push(resposta({ dados_pessoais: ['documento'] }));
    const fd = await fotosReais.adicionar(barbearia, await jpeg(foto(1400, 1000, { semente: 22 })), 'image/jpeg', { origem: 'painel' });
    IA.respostas.push(resposta({ categoria: 'servicos', pessoas: { rostos: 1, identificaveis: true, criancas: false, paciente: true } }));
    const fo = await fotosReais.adicionar(clinica, await jpeg(foto(1400, 1000, { semente: 23 })), 'image/jpeg', { origem: 'painel', autorizacao: { pessoas: true } });
    await esperar();
    check('pessoas que dá para reconhecer, sem a autorização delas: revisar', fotoDe(barbearia, fp.id).status === 'revisar');
    check('documento à mostra: recusada', fotoDe(barbearia, fd.id).status === 'recusada' && /documento/.test(fotoDe(barbearia, fd.id).motivo));
    check('odontologia, paciente sendo atendido: recusada (mesmo com a autorização das pessoas)', fotoDe(clinica, fo.id).status === 'recusada');
    const pedidoOdonto = JSON.stringify(IA.pedidos[IA.pedidos.length - 1].messages);
    check('odontologia: o pedido lembra a IA de marcar paciente e resultados', /consultório odontológico/.test(pedidoOdonto) && !pedidoOdonto.includes('Sorriso Teste'));

    // IA fora do ar: revisar, e "analisar de novo" resolve
    IA.falhar = 1;
    const ff = await fotosReais.adicionar(pizzaria, await jpeg(foto(1400, 1000, { semente: 24 })), 'image/jpeg', { origem: 'painel' });
    await esperar();
    check('IA fora do ar: revisar, com o motivo', fotoDe(pizzaria, ff.id).status === 'revisar' && /A IA não analisou/.test(fotoDe(pizzaria, ff.id).motivo), fotoDe(pizzaria, ff.id).motivo);
    IA.respostas.push(resposta({ categoria: 'produtos' }));
    fotosReais.analisarDeNovo(pizzaria, ff.id);
    await esperar();
    check('"analisar de novo": aprovada; na pizzaria, produto vai para o cardápio', fotoDe(pizzaria, ff.id).status === 'aprovada' && fotoDe(pizzaria, ff.id).funcao === 'cardapio');
    IA.respostas.push({ categoria: 'interno', resumo: 'faltam campos' });
    const fx = await fotosReais.adicionar(pizzaria, await jpeg(foto(1400, 1000, { semente: 25 })), 'image/jpeg', { origem: 'painel' });
    await esperar();
    check('resposta da IA fora do formato: revisar', fotoDe(pizzaria, fx.id).status === 'revisar' && /fora do formato/.test(fotoDe(pizzaria, fx.id).motivo), fotoDe(pizzaria, fx.id).motivo);

    // Fila: uma foto de cada vez no preparo
    let agora = 0, maximo = 0;
    const original = prep.preparar;
    prep.preparar = async (...a) => { agora++; maximo = Math.max(maximo, agora); try { return await original(...a); } finally { agora--; } };
    const varias = await Promise.all([31, 32, 33].map(async s => fotosReais.adicionar(pizzaria, await jpeg(foto(1200, 900, { semente: s })), 'image/jpeg', { origem: 'painel' })));
    prep.preparar = original;
    await esperar();
    check('fila: três fotos ao mesmo tempo são preparadas uma de cada vez, e todas entram', maximo === 1 && varias.every(v => /^[a-f0-9]{12}$/.test(v.id)), maximo);

    // ─── 6. As suas mudanças ──────────────────────────────────────────────────
    console.log('\n6. Mudanças, aprovar, recusar e remover');
    const m1 = fotosReais.atualizar(barbearia, f1.id, { categoria: 'estrutura', funcao: 'abertura', alt: 'Foto de cadeiras antigas restauradas' });
    check('categoria, função e texto alternativo escolhidos por você valem no lugar dos da análise',
      m1.categoria === 'estrutura' && m1.categoriaEscolhida === 'estrutura' && m1.funcao === 'abertura' && m1.alt === 'Cadeiras antigas restauradas');
    const volta = fotosReais.atualizar(barbearia, f1.id, { categoria: '', funcao: '', alt: '' });
    check('vazio volta para o da análise', volta.categoria === 'interno' && volta.funcao === 'sobre' && volta.alt === 'Salão com cadeiras de couro e espelhos iluminados');
    const eCat = await falha(() => fotosReais.atualizar(barbearia, f1.id, { categoria: 'xyz' }));
    const eFun = await falha(() => fotosReais.atualizar(barbearia, f1.id, { funcao: 'cardapio' }));
    check('categoria inválida e função de outro nicho (cardápio na barbearia): 400', eCat && eCat.status === 400 && eFun && eFun.status === 400);
    const ePessoas = await falha(() => fotosReais.atualizar(barbearia, fp.id, { status: 'aprovada' }));
    check('aprovar foto com pessoas sem a autorização delas: 422', ePessoas && ePessoas.status === 422 && /autorizaram/.test(ePessoas.message));
    const ap = fotosReais.atualizar(barbearia, fp.id, { status: 'aprovada', pessoas: true });
    check('com a autorização das pessoas marcada: aprovada por você, com o registro', ap.status === 'aprovada' && ap.pessoasAutorizadas && ap.revisada && ap.revisada.de === 'revisar');
    const eOdonto = await falha(() => fotosReais.atualizar(clinica, fo.id, { status: 'aprovada', pessoas: true }));
    check('odontologia: foto de paciente não pode ser aprovada nem à mão (422)', eOdonto && eOdonto.status === 422);
    // Crianças (LGPD): aprovar só com a autorização dos responsáveis
    const cru = storage.read('fotos-reais', { empresas: {} }).empresas[barbearia.id].fotos.find(x => x.id === f1.id);
    cru.analise.pessoas = { ...cru.analise.pessoas, criancas: true };
    cru.autorizacao.pessoas = false;
    const eCriancas = await falha(() => fotosReais.atualizar(barbearia, f1.id, { status: 'aprovada' }));
    const apCriancas = fotosReais.atualizar(barbearia, f1.id, { status: 'aprovada', pessoas: true });
    check('crianças na foto: aprovar só marcando que os responsáveis autorizaram (sem isso, 422)',
      eCriancas && eCriancas.status === 422 && /responsáveis/.test(eCriancas.message) && apCriancas.status === 'aprovada' && apCriancas.pessoasAutorizadas, eCriancas && eCriancas.message);
    const rec = fotosReais.atualizar(barbearia, f1.id, { status: 'recusada' });
    check('recusar à mão', rec.status === 'recusada' && /Recusada por você/.test(rec.motivo));
    check('as aprovadas (para o montador do site) trazem as medidas e a análise', fotosReais.aprovadas(barbearia).every(f => f.status === 'aprovada' && f.medidas && f.medidas.dh) && fotosReais.aprovadas(barbearia).some(f => f.id === fp.id));
    await fotosReais.remover(barbearia, fd.id);
    check('remover: o registro e os arquivos saem', !fotoDe(barbearia, fd.id) && !fs.readdirSync(pastaEmpresa).some(n => n.startsWith(fd.id)));
    check('arquivo: só os que existem e com nome válido',
      fotosReais.arquivo(barbearia.id, fp.id, '480.webp').endsWith(`${fp.id}-480.webp`) && fotosReais.arquivo(barbearia.id, fp.id, '../x') === '' && fotosReais.arquivo(barbearia.id, fp.id, '999.webp') === '' && fotosReais.arquivo('../etc', fp.id, '480.webp') === '');

    // ─── 7. Link do dono e limites ────────────────────────────────────────────
    console.log('\n7. Link do dono e limites');
    const agoraMs = Date.now();
    const link = fotosReais.criarLink(barbearia, agoraMs);
    check('link novo: vale 14 dias', link && /^[0-9a-z]+\.[\w-]{16}\.[\w-]{32}$/.test(link.token) && Math.round((Date.parse(link.expira) - agoraMs) / 86400000) === 14, JSON.stringify(link));
    check('token certo: ok; adulterado: inválido; de outra empresa: inválido',
      fotosReais.conferirToken(barbearia, link.token, agoraMs) === 'ok' &&
      fotosReais.conferirToken(barbearia, link.token.replace(/.$/, c => (c === 'a' ? 'b' : 'a')), agoraMs) === 'invalido' &&
      fotosReais.conferirToken(pizzaria, link.token, agoraMs) === 'invalido' && fotosReais.conferirToken(barbearia, 'xyz', agoraMs) === 'invalido');
    check('depois de 14 dias: vencido', fotosReais.conferirToken(barbearia, link.token, agoraMs + 15 * 86400000) === 'vencido');
    const novo = fotosReais.criarLink(barbearia, agoraMs + 1000);
    check('link novo: o anterior passa a "vencido"', fotosReais.conferirToken(barbearia, link.token, agoraMs + 2000) === 'vencido' && fotosReais.conferirToken(barbearia, novo.token, agoraMs + 2000) === 'ok');
    fotosReais.cancelarLink(barbearia);
    check('cancelado: vencido, e sem link atual', fotosReais.conferirToken(barbearia, novo.token, agoraMs + 3000) === 'vencido' && fotosReais.linkAtual(barbearia) === null);
    const dia = new Date('2026-12-08T15:00:00Z');
    const outra = novaEmpresa('Barbearia Limite Teste', 'barbearia');
    for (const s of [41, 42, 43]) await fotosReais.adicionar(outra, await jpeg(foto(900, 700, { semente: s })), 'image/jpeg', { origem: 'dono', agora: dia });
    const eDia = await falha(async () => fotosReais.adicionar(outra, await jpeg(foto(900, 700, { semente: 44 })), 'image/jpeg', { origem: 'dono', agora: dia }));
    check('limite do dono por dia (3 no teste; 15 de verdade): 429', eDia && eDia.status === 429 && /por dia/.test(eDia.message), eDia && eDia.message);
    const amanha = new Date(dia.getTime() + 86400000);
    const okAmanha = await fotosReais.adicionar(outra, await jpeg(foto(900, 700, { semente: 45 })), 'image/jpeg', { origem: 'dono', agora: amanha });
    check('no dia seguinte, volta a aceitar', okAmanha && okAmanha.status === 'analisando');
    for (let s = 46; fotosReais.listar(outra).fotos.length < fotosReais.LIMITES.porEmpresa; s++) await fotosReais.adicionar(outra, await jpeg(foto(800, 640, { semente: s })), 'image/jpeg', { origem: 'painel' });
    const eTotal = await falha(async () => fotosReais.adicionar(outra, await jpeg(foto(800, 640, { semente: 99 })), 'image/jpeg', { origem: 'painel' }));
    check('limite de fotos por empresa (12 no teste; 40 de verdade): 409', eTotal && eTotal.status === 409, eTotal && eTotal.message);
    await esperar();

    // ─── 8. Apagar com a empresa ──────────────────────────────────────────────
    console.log('\n8. Apagar a empresa');
    await fotosReais.apagarDaEmpresa(outra.id);
    check('apagar a empresa apaga a pasta e o registro das fotos', !fs.existsSync(fotosReais.pastaDe(outra.id)) && !storage.read('fotos-reais', {}).empresas[outra.id]);
    storage.flush();
    const disco = JSON.parse(fs.readFileSync(path.join(D, 'fotos-reais.json'), 'utf8'));
    check('os dados no disco: as empresas e a chave dos links (nada de imagem)', disco.empresas && /^[0-9a-f]{64}$/.test(disco.chave) && !JSON.stringify(disco).includes('base64'));
  } finally {
    servidorIA.close();
  }
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
