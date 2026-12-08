/**
 * Teste de ponta a ponta com um Google Places SIMULADO (não usa internet nem gasta cota).
 *   npm test
 */
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const assert = require('assert/strict');

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

function place(id, name, extra = {}) {
  return {
    id, displayName: { text: name }, formattedAddress: `Rua A, 10 - Centro, Joinville - SC, 89201-000, Brasil`,
    shortFormattedAddress: 'Rua A, 10 - Centro',
    addressComponents: [
      { longText: 'Rua A', types: ['route'] }, { longText: '10', types: ['street_number'] },
      { longText: 'Centro', types: ['sublocality_level_1', 'sublocality'] },
      { longText: 'Joinville', types: ['administrative_area_level_2'] },
      { longText: 'Santa Catarina', shortText: 'SC', types: ['administrative_area_level_1'] },
      { longText: '89201-000', types: ['postal_code'] }
    ],
    location: { latitude: -26.3, longitude: -48.8 },
    nationalPhoneNumber: '(47) 99999-0001', internationalPhoneNumber: '+55 47 99999-0001',
    googleMapsUri: `https://maps.google.com/?cid=${id}`, rating: 4.7, userRatingCount: 120, businessStatus: 'OPERATIONAL',
    primaryTypeDisplayName: { text: 'Pizzaria' }, priceLevel: 'PRICE_LEVEL_MODERATE',
    priceRange: { startPrice: { currencyCode: 'BRL', units: '40' }, endPrice: { currencyCode: 'BRL', units: '60' } },
    regularOpeningHours: { weekdayDescriptions: ['segunda-feira: 18:00–23:00', 'terça-feira: Fechado'] },
    editorialSummary: { text: 'Pizzas artesanais no forno a lenha.' },
    delivery: true, takeout: true, dineIn: false,
    paymentOptions: { acceptsCreditCards: true, acceptsNfc: true },
    reviews: [{ authorAttribution: { displayName: 'Ana' }, rating: 5, text: { text: 'Melhor pizza da cidade!' }, relativePublishTimeDescription: 'há 2 semanas' }],
    photos: [{ name: `places/${id}/photos/F1`, widthPx: 800, heightPx: 600, authorAttributions: [{ displayName: 'Dono' }] },
      { name: `places/${id}/photos/F2`, widthPx: 800, heightPx: 600 }, { name: `places/${id}/photos/F3`, widthPx: 800, heightPx: 600 }],
    ...extra
  };
}

const calls = { search: [], details: 0, photo: 0, lista: 0, masks: [] };
const google = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    if (req.headers['x-goog-api-key'] !== 'chave-de-teste-123') { res.writeHead(403); return res.end('{"error":{"message":"bad key"}}'); }
    if (req.url === '/places:searchText') {
      const b = JSON.parse(body);
      calls.search.push(b);
      calls.masks.push(req.headers['x-goog-fieldmask']);
      res.setHeader('Content-Type', 'application/json');
      if (!b.textQuery.startsWith('pizzaria')) return res.end('{}');
      if (!b.pageToken) {
        return res.end(JSON.stringify({
          places: [
            place('P1', 'Pizzaria Sem Site'),
            place('P2', 'Pizzaria do Insta', { websiteUri: 'https://instagram.com/pizzadoinsta', nationalPhoneNumber: '(47) 3333-4444' }),
            place('P3', 'Pizzaria Com Site', { websiteUri: 'https://www.pizzariacomsite.com.br' })
          ],
          nextPageToken: 'PAGE2'
        }));
      }
      return res.end(JSON.stringify({ places: [place('P4', 'Pizzaria Fechada', { businessStatus: 'CLOSED_PERMANENTLY' }), place('P5', 'Pizzaria iFood', { websiteUri: 'https://www.ifood.com.br/delivery/x', rating: 4.2, reviews: [{ authorAttribution: { displayName: 'Rui' }, rating: 2, text: { text: 'Pizza chegou fria e demorou 2 horas.' } }, { authorAttribution: { displayName: 'Lia' }, rating: 4, text: { text: 'Gostosa, mas o atendimento no telefone foi ruim.' } }, { authorAttribution: { displayName: 'Bia' }, rating: 5, text: { text: 'Atendimento excelente!' } }] })] }));
    }
    // A lista de fotos ao vivo (src/fotos-google.js): Place Details só com id e photos
    if (/^\/places\/\w+$/.test(req.url) && req.headers['x-goog-fieldmask'] === 'id,photos') {
      calls.lista++;
      const id = req.url.split('/')[2];
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ id, photos: place(id, 'x').photos }));
    }
    if (req.url.startsWith('/places/P1?')) {
      calls.details++;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(place('P1', 'Pizzaria Sem Site', { rating: 4.9, userRatingCount: 130 })));
    }
    // O endereço de uma foto (skipHttpRedirect): o JSON com o photoUri, sem a chave
    const media = req.url.match(/^\/places\/(\w+)\/photos\/(\w+)\/media\?maxWidthPx=(\d+)&skipHttpRedirect=true$/);
    if (media) {
      calls.photo++;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ name: `places/${media[1]}/photos/${media[2]}/media`, photoUri: `https://lh3.googleusercontent.com/places/teste-${media[1]}-${media[2]}=w${media[3]}` }));
    }
    res.writeHead(404); res.end('{}');
  });
});

let app, base, cookie = '';
async function req(method, url, body) {
  const res = await fetch(base + url, {
    method, redirect: 'manual',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, type, data };
}

async function main() {
  await new Promise(r => google.listen(0, r));
  const gPort = google.address().port;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prosp-sites-'));
  const port = 3900 + Math.floor(Math.random() * 90);
  base = `http://127.0.0.1:${port}`;
  app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: 'senha-de-teste', GOOGLE_PLACES_API_KEY: 'chave-de-teste-123',
      PLACES_BASE_URL: `http://127.0.0.1:${gPort}`, NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    app.stdout.on('data', d => { if (String(d).includes('rodando')) resolve(); });
    app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });

  let r = await req('GET', '/api/leads');
  assert.equal(r.status, 401, 'sem login deve bloquear');
  r = await req('POST', '/api/login', { password: 'errada' });
  assert.equal(r.status, 401);
  r = await req('POST', '/api/login', { password: 'senha-de-teste' });
  assert.equal(r.status, 200);

  r = await req('GET', '/api/config');
  assert.deepEqual(r.data.segments.map(s => s.id), ['odontologia', 'pizzaria', 'barbearia']);
  assert.deepEqual(r.data.segments.find(s => s.id === 'barbearia').terms, ['barbearia']);
  assert.deepEqual(r.data.segmentosAntigos.map(s => s.id), ['lanchonete'], 'lanchonete fica só para mostrar e filtrar');
  assert.equal(r.data.googleConfigured, true);

  r = await req('POST', '/api/google/plan', { segments: ['pizzaria', 'barbearia', 'lanchonete'], areas: ['Joinville, SC'] });
  assert.equal(r.data.queries, 2, 'pizzaria + barbearia em Joinville (lanchonete não é mais buscada)');

  r = await req('POST', '/api/google/search', { segments: ['pizzaria'], areas: ['Joinville, SC'], maxCalls: 10 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.calls, 2, 'duas páginas');
  assert.equal(r.data.added, 3, 'sem site + Instagram + iFood');
  assert.equal(r.data.withSite, 1, 'site próprio fica de fora');
  assert.equal(r.data.closed, 1);
  for (const f of ['places.photos', 'places.reviews', 'places.regularOpeningHours', 'places.paymentOptions', 'places.websiteUri', 'nextPageToken']) {
    assert.ok(calls.masks[0].split(',').includes(f), `máscara pede ${f}`);
  }
  assert.equal(calls.search[0].languageCode, 'pt-BR');

  // Mesma busca não é repetida (não paga duas vezes)
  r = await req('POST', '/api/google/search', { segments: ['pizzaria'], areas: ['Joinville, SC'], maxCalls: 10 });
  assert.equal(r.data.calls, 0);

  r = await req('GET', '/api/leads');
  assert.equal(r.data.total, 3);
  assert.equal(r.data.stats.noSite, 3);
  const names = r.data.items.map(i => i.name);
  assert.equal(names[0], 'Pizzaria Sem Site', 'sem site + celular vem primeiro');
  const p1 = r.data.items[0];
  assert.equal(p1.mobile, true);
  assert.equal(p1.city, 'Joinville');
  assert.equal(p1.uf, 'SC');
  assert.equal(p1.photo, undefined, 'a lista não mostra foto do Google (nada fica guardado)');
  assert.equal(p1.photoCount, 3);
  const insta = r.data.items.find(i => i.name === 'Pizzaria do Insta');
  assert.equal(insta.instagram, 'https://instagram.com/pizzadoinsta');
  assert.equal(insta.intel.site.kind, 'social');
  assert.equal(insta.mobile, false);
  assert.equal(r.data.items.find(i => i.name === 'Pizzaria iFood').intel.site.label, 'Só iFood');

  // Filtros
  assert.equal((await req('GET', '/api/leads?site=nenhum')).data.total, 1);
  assert.equal((await req('GET', '/api/leads?mobile=1')).data.total, 2);
  assert.equal((await req('GET', '/api/leads?segment=odontologia')).data.total, 0);
  assert.equal((await req('GET', '/api/leads?state=SC&city=Joinville&minRating=4.5')).data.total, 2);
  // Nota baixa + reclamações
  r = await req('GET', '/api/leads?site=sem&maxRating=4.3&complaints=1&sort=nota_baixa');
  assert.deepEqual(r.data.items.map(i => [i.name, i.complaintCount]), [['Pizzaria iFood', 2]]);
  assert.equal((await req('GET', '/api/leads?complaints=1')).data.total, 1, 'elogio não conta como reclamação');
  const ifood = (await req('GET', `/api/leads/${r.data.items[0].id}`)).data;
  assert.deepEqual(ifood.reviews.map(x => x.complaint), [true, true, false]);
  assert.equal((await req('GET', '/api/leads?q=insta')).data.total, 1);

  // Ficha completa
  r = await req('GET', `/api/leads/${p1.id}`);
  const d = r.data;
  assert.equal(d.phoneFormatted, '(47) 99999-0001');
  assert.equal(d.cep, '89201-000');
  assert.equal(d.street, 'Rua A, 10');
  assert.equal(d.bairro, 'Centro');
  assert.equal(d.stateName, 'Santa Catarina');
  assert.equal(d.lat, -26.3);
  assert.equal(d.summary, 'Pizzas artesanais no forno a lenha.');
  assert.equal(d.priceLevel, '$$');
  assert.deepEqual(d.priceRange, { start: 40, end: 60, currency: 'BRL' });
  assert.equal(d.hours.length, 2);
  assert.equal(d.reviews[0].text, 'Melhor pizza da cidade!');
  assert.equal(d.photos, undefined, 'as fotos do Google não ficam guardadas (só a contagem)');
  assert.deepEqual(d.fotosGoogle, { total: 3, daEmpresa: 0 });
  assert.deepEqual(d.services.map(s => [s.label, s.value]), [['Delivery', true], ['Retirada no local', true], ['Comer no local', false]]);
  assert.deepEqual(d.payment.map(s => s.label), ['Cartão de crédito', 'Pagamento por aproximação']);

  // Fotos do Google: só ao vivo (a lista vem do Google na hora; cada foto é um endereço do Google, sem a chave)
  assert.equal((await req('GET', `/api/photo?name=${encodeURIComponent('places/P1/photos/F1')}&w=400`)).status, 404, 'a rota antiga que baixava a foto saiu');
  r = await req('GET', `/api/leads/${p1.id}/fotos-google`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.configurado, true);
  assert.equal(r.data.fotos.length, 3);
  assert.deepEqual(r.data.fotos[0].autores, [{ nome: 'Dono', uri: '' }]);
  assert.equal(r.data.fotos[0].o, 'h', '800 x 600: deitada');
  assert.equal(r.data.fotos[0].name, undefined, 'o nome da foto no Google não vai para a tela');
  r = await req('GET', `/api/leads/${p1.id}/fotos-google/1?w=400`);
  assert.equal(r.status, 302);
  assert.equal(calls.photo, 1, 'uma foto pedida ao Google');
  r = await fetch(`${base}/api/leads/${p1.id}/fotos-google/1?w=400`, { redirect: 'manual', headers: { Cookie: cookie } });
  assert.equal(r.headers.get('location'), 'https://lh3.googleusercontent.com/places/teste-P1-F2=w400', 'o navegador vai direto à foto no Google');
  assert.ok(!/chave-de-teste/.test(r.headers.get('location')), 'a chave não vai para o navegador');
  assert.match(r.headers.get('cache-control'), /^private, max-age=\d+$/);
  assert.equal((await req('GET', `/api/leads/${p1.id}/fotos-google/99`)).status, 404);
  assert.equal((await req('GET', '/api/leads/nao-existe/fotos-google')).status, 404);
  // Nada das fotos fica no disco: nem a foto, nem o nome dela no Google
  const arquivos = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? arquivos(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const a of arquivos(dataDir)) assert.ok(!fs.readFileSync(a).includes('photos/F'), `nenhum nome de foto do Google em ${path.relative(dataDir, a)}`);
  assert.equal(fs.existsSync(path.join(dataDir, 'photos')), false, 'sem pasta de fotos baixadas');
  r = await req('GET', '/api/config');
  assert.equal(r.data.googleFotos.hoje.fotos, 2, 'o uso do dia conta as fotos mostradas');
  assert.equal(r.data.googleFotos.hoje.listas, 1, 'e as listas pedidas (sem custo)');
  assert.equal(r.data.settings.googleFotosPorDia, 300, 'limite padrão de fotos do Google por dia');

  // Dados para o site: .zip com a ficha (sem as fotos do Google: a regra do Google não permite baixar e guardar)
  r = await req('GET', `/api/leads/${p1.id}/kit.zip`);
  assert.equal(r.status, 200);
  assert.equal(r.type, 'application/zip');
  const zip = r.data;
  assert.equal(zip.readUInt32LE(0), 0x04034b50, 'começa como .zip');
  const fim = zip.length - 22;
  assert.equal(zip.readUInt32LE(fim), 0x06054b50, 'termina como .zip');
  assert.equal(zip.readUInt16LE(fim + 10), 2, 'dados.txt + dados.json');
  const nomes = zip.toString('latin1');
  for (const n of ['dados.txt', 'dados.json']) assert.ok(nomes.includes(n), n);
  assert.ok(!nomes.includes('foto-01'), 'nenhuma foto do Google no .zip');
  assert.ok(zip.includes(Buffer.from('CEP: 89201-000')), 'a ficha vai junto');
  assert.equal(calls.photo, 2, 'o .zip não pede foto ao Google');
  r = await req('GET', `/api/leads/${p1.id}/dados.txt`);
  assert.equal(r.status, 200);
  const ficha = r.data.toString('utf8');
  for (const s of ['Nome no Google: Pizzaria Sem Site', 'Telefone: (47) 99999-0001 (celular)', 'Bairro: Centro', 'CEP: 89201-000',
    'Coordenadas: -26.3, -48.8', 'Place ID: P1', 'Nota no Google: 4,7 (120 avaliações)', 'segunda-feira: 18:00–23:00', 'Fotos no Google Maps: 3.',
    'As fotos não vão neste arquivo']) {
    assert.ok(ficha.includes(s), `ficha: ${s}`);
  }
  assert.equal((await req('GET', '/api/leads/nao-existe/kit.zip')).status, 404);

  // Anotações e status
  r = await req('PATCH', `/api/leads/${p1.id}`, { status: 'contatado', notes: 'Falei com o dono' });
  assert.equal(r.data.status, 'contatado');
  assert.equal((await req('GET', '/api/leads?status=contatado')).data.total, 1);

  // Instagram encontrado na mão
  r = await req('PATCH', `/api/leads/${p1.id}`, { instagram: '@pizzaria.semsite' });
  assert.equal(r.data.instagram, 'https://www.instagram.com/pizzaria.semsite/');
  assert.equal(r.data.instagramManual, 'https://www.instagram.com/pizzaria.semsite/');
  assert.equal(r.data.instagramFromGoogle, '');
  r = await req('PATCH', `/api/leads/${p1.id}`, { instagram: 'https://www.instagram.com/pizzaria.semsite?igsh=abc' });
  assert.equal(r.data.instagram, 'https://www.instagram.com/pizzaria.semsite/');
  r = await req('PATCH', `/api/leads/${p1.id}`, { instagram: 'isso não é um perfil' });
  assert.equal(r.status, 400);
  assert.equal((await req('GET', '/api/leads?q=semsite')).data.items[0].instagram, 'https://www.instagram.com/pizzaria.semsite/');

  // Atualizar do Google mantém anotações
  r = await req('POST', `/api/leads/${p1.id}/refresh`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.rating, 4.9);
  assert.equal(r.data.notes, 'Falei com o dono');
  assert.equal(r.data.status, 'contatado');
  assert.equal(r.data.instagram, 'https://www.instagram.com/pizzaria.semsite/', 'atualizar não apaga o Instagram salvo');
  assert.equal(calls.details, 1);

  // Planilha
  r = await req('GET', '/api/leads.csv');
  const csv = r.data.toString('utf8');
  assert.ok(csv.includes('"Pizzaria Sem Site"'));
  assert.ok(csv.includes('https://wa.me/5547999990001'));
  assert.ok(csv.includes('Pizzas artesanais'));
  assert.ok(csv.includes('2★ Rui: Pizza chegou fria'));
  assert.ok(csv.includes('https://www.instagram.com/pizzaria.semsite/'));
  assert.ok(csv.split('\r\n').length === 4, 'cabeçalho + 3 empresas');

  // Excluir
  r = await req('DELETE', `/api/leads/${insta.id}`);
  assert.equal(r.status, 200);
  assert.equal((await req('GET', '/api/leads')).data.total, 2);

  // Estado inteiro: "SC" vira as cidades de SC
  r = await req('POST', '/api/google/plan', { segments: ['odontologia'], areas: ['SC'], minPopulation: 200000 });
  assert.ok(r.data.areas >= 3 && r.data.areas <= 10, `cidades grandes de SC: ${r.data.areas}`);

  // Nichos intercalados: mesmo com limite baixo, a rodada passa por todos os nichos
  calls.search.length = 0;
  r = await req('POST', '/api/google/search', { segments: ['odontologia', 'pizzaria', 'barbearia'], areas: ['Blumenau, SC', 'Itajaí, SC'], maxCalls: 4 });
  assert.deepEqual(calls.search.map(s => s.textQuery), [
    'dentista em Blumenau, SC', 'pizzaria em Blumenau, SC', 'pizzaria em Blumenau, SC', 'barbearia em Blumenau, SC'
  ]);
  assert.ok(r.data.queriesLeft > 0, 'avisa que faltam buscas');

  console.log('✅ Todos os testes passaram.');
}

main().catch(e => { console.error('❌', e); process.exitCode = 1; }).finally(() => { if (app) app.kill(); google.close(); });
