/**
 * "Dados da empresa": um .zip com a ficha da empresa em texto (dados.txt) e em JSON (dados.json). As fotos do Google
 * não vão no arquivo: a regra do Google não permite baixar e guardar as fotos (elas aparecem ao vivo na ficha, em
 * "Ver fotos do Google", e nos sites). O .zip é gerado aqui mesmo, sem biblioteca (makeZip também monta o .zip do site).
 */
const { rotulo } = require('./segments');
const { contarFotos } = require('./ia-regras');

// ─── CRC-32 (o mesmo do formato .zip) ─────────────────────────────────────────
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** Monta um .zip (sem compressão) com [{ name, data }]. */
function makeZip(files, date = new Date()) {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const locals = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    locals.push(local, name, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10); central.writeUInt16LE(dosTime, 12); central.writeUInt16LE(dosDate, 14); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

/** "Dra. Emili - Odontologia" -> "dra-emili-odontologia" */
function slug(s) {
  return String(s || 'empresa').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'empresa';
}

const yes = (list) => (list || []).filter(x => x.value).map(x => x.label).join(', ');

/** Ficha da empresa em texto, do jeito que vai para o site (null = linha que não se aplica). */
function fichaTexto(l) {
  const se = (cond, texto) => (cond ? texto : null);
  const f = contarFotos(l);
  const linhas = [
    `Nome no Google: ${l.name}`,
    `Nicho: ${rotulo(l.segment)}${l.category ? ` (categoria no Google: ${l.category})` : ''}`,
    `Telefone: ${l.phoneFormatted || l.phone || '—'}${l.mobile ? ' (celular)' : ''}`,
    se(l.mobile, `WhatsApp: https://wa.me/55${l.phone}`),
    `Endereço: ${l.address || '—'}`,
    `Rua e número: ${l.street || '—'}`,
    `Bairro: ${l.bairro || '—'}`,
    `Cidade: ${[l.city, l.uf].filter(Boolean).join(' - ') || '—'}`,
    `CEP: ${l.cep || '—'}`,
    se(l.lat != null, `Coordenadas: ${l.lat}, ${l.lng}`),
    se(l.mapsUrl, `Google Maps: ${l.mapsUrl}`),
    se(l.placeId, `Place ID: ${l.placeId}`),
    `Nota no Google: ${l.rating ? Number(l.rating).toFixed(1).replace('.', ',') : 'sem nota'}${l.ratingCount ? ` (${l.ratingCount} avaliações)` : ''}`,
    `Site no Google: ${l.website || 'nenhum'}`,
    se(l.instagram, `Instagram: ${l.instagram}`),
    se(l.summary, `Descrição no Google: ${l.summary}`),
    '',
    'Horário:',
    ...((l.hours || []).length ? l.hours.map(h => `  ${h}`) : ['  não informado no Google']),
    '',
    se(yes(l.services), `Serviços: ${yes(l.services)}`),
    se(yes(l.payment), `Pagamento: ${yes(l.payment)}`),
    se(yes(l.parking), `Estacionamento: ${yes(l.parking)}`),
    se(yes(l.accessibility), `Acessibilidade: ${yes(l.accessibility)}`),
    '',
    `Fotos no Google Maps: ${f.total ? `${f.total >= 10 ? 'pelo menos 10' : f.total}${f.daEmpresa ? ` (${f.daEmpresa} publicada${f.daEmpresa > 1 ? 's' : ''} pela própria empresa)` : ''}` : 'nenhuma'}.`,
    se(f.total, '  As fotos não vão neste arquivo: a regra do Google não permite baixar e guardar as fotos. Veja ao vivo na ficha'),
    se(f.total, '  da empresa ("Ver fotos do Google"). Para o site oficial, use fotos enviadas ou autorizadas pela empresa.'),
    se(l.notes, ''),
    se(l.notes, `Suas anotações: ${l.notes}`)
  ];
  return linhas.filter(x => x !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** O .zip com a ficha em texto e em JSON (sem fotos: a regra do Google não permite baixar e guardar as fotos). */
async function build(lead) {
  const texto = fichaTexto(lead);
  const f = contarFotos(lead);
  const dados = {
    nome: lead.name, nicho: lead.segment, categoria: lead.category, telefone: lead.phone, celular: lead.mobile,
    endereco: { completo: lead.address, rua: lead.street, bairro: lead.bairro, cidade: lead.city, uf: lead.uf, cep: lead.cep, latitude: lead.lat, longitude: lead.lng },
    googleMapsUrl: lead.mapsUrl, placeId: lead.placeId, nota: lead.rating, avaliacoes: lead.ratingCount, site: lead.website,
    instagram: lead.instagram || '', horarios: lead.hours || [], descricao: lead.summary || '',
    fotosNoGoogle: { total: f.total, daEmpresa: f.daEmpresa }
  };
  const files = [{ name: 'dados.txt', data: texto }, { name: 'dados.json', data: JSON.stringify(dados, null, 2) }];
  return { zip: makeZip(files), texto, nome: `${slug(lead.name)}-dados.zip`, fotos: 0 };
}

module.exports = { build, fichaTexto, makeZip, crc32, slug };
