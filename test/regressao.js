/**
 * Regressão: o trabalho num nicho não muda os outros. Grava a assinatura (sha-256) de tudo o que cada nicho
 * entrega hoje e confere que continua igual:
 * - o HTML do site (demonstração e exportado), o CSS do tema e o ícone, em várias combinações de abertura,
 *   variantes de seção e fotos, com a data fixa;
 * - o .zip exportado (sem fotos), o pedido do projeto à IA, o projeto padrão, a conferência e a ficha;
 * - o pedido da mensagem à IA (com e sem a prévia) e a regra dos 2 links;
 * - as páginas de agendamento e do painel da barbearia (demonstração);
 * - a odontologia antiga: prévias sem estrutura escolhida (como todas as feitas antes da estrutura por clínica), com o
 *   projeto guardado em test/fixtures/odontologia-antiga.json. O HTML (demonstração e oficial) e o CSS do tema não podem
 *   mudar; o .zip e os arquivos comuns da odontologia (CSS e script) ganham regras novas e ficam de fora.
 * Os números de versão dos arquivos (?v=...) são ignorados: mudam sempre que um arquivo comum muda.
 *
 *   node test/regressao.js            confere
 *   node test/regressao.js --gravar   grava de novo (só quando a mudança no nicho for de propósito)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'regressao-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pagina = require('../src/site/pagina');
const pj = require('../src/site/projeto');
const exportar = require('../src/site/exportar');
const regras = require('../src/ia-regras');
const paginas = require('../src/agenda/paginas');
const fx = require('./fixtures/sites');

const ARQUIVO = path.join(__dirname, 'fixtures', 'regressao.json');
const ANTIGA = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'odontologia-antiga.json'), 'utf8'));
const GRAVAR = process.argv.includes('--gravar');
const AGORA = new Date('2026-12-03T13:00:00-03:00'); // quinta-feira, 13h
const BASE = 'https://exemplo.com.br';
const copia = (o) => JSON.parse(JSON.stringify(o));
const normal = (s) => (Buffer.isBuffer(s) ? s : Buffer.from(String(s).replace(/\?v=[0-9a-z]+/gi, '?v=X')));
const assinatura = (s) => crypto.createHash('sha256').update(normal(s)).digest('hex').slice(0, 32);

// Os nichos que não podem mudar (o "outro" usa a ficha da pizzaria com outro segmento)
const OUTRO = { ...copia(fx.PIZZARIA), id: 'teste-outro', name: 'Ateliê Ponto Firme', segment: 'outro', category: 'Loja de artesanato' };
const NICHOS = [
  ['pizzaria', fx.PIZZARIA, fx.PROJETO_PIZZARIA],
  ['hamburgueria', fx.HAMBURGUERIA, fx.PROJETO_HAMBURGUERIA],
  ['outro', OUTRO, fx.PROJETO_PIZZARIA],
  ['barbearia', fx.BARBEARIA, fx.PROJETO_BARBEARIA]
];

/** Fotos preparadas de mentira: tamanhos, brilho e assinatura variados (a 5ª é quase igual à 4ª). */
function fotosDe(n) {
  const dh = ['0f0f0f0f0f0f0f0f112233', 'f0f0f0f0f0f0f0f0445566', '00ff00ff00ff00ff778899', 'ffff0000ffff0000aabbcc', 'ffff0000ffff0001aabbcc', '3c3c3c3c3c3c3c3cddeeff'];
  return Array.from({ length: n }, (_, k) => ({ i: k, name: `places/x/photos/F${k + 1}`, autor: `Autor ${k % 3}`, daEmpresa: k % 2 === 0, w: k % 2 ? 1200 : 1600, h: k % 2 ? 1600 : 1067, luz: [0.2, 0.55, 0.85][k % 3], dh: dh[k % dh.length] }));
}
const USOS = ['galeria', 'sobre', 'galeria', 'galeria', 'nao_usar', 'galeria'];

/** Projeto com a abertura e as variantes trocadas (v escolhe a variante de cada seção), já conferido. */
function variacao(base, projeto, { abertura, v, totalFotos }) {
  const p = copia(projeto);
  if (abertura) p.direcao.abertura = abertura;
  p.direcao.capa = totalFotos ? 1 : 0;
  p.direcao.fotos = Array.from({ length: totalFotos }, (_, k) => ({ n: k + 1, uso: USOS[k % USOS.length], alt: `Foto ${k + 1}` }));
  p.secoes = p.secoes.map((s, i) => (pj.SECOES[s.tipo] ? { ...s, variante: pj.SECOES[s.tipo][(i + v) % pj.SECOES[s.tipo].length] } : s));
  return pj.conferir(p, base, { totalFotos });
}

function leadDe(base, projeto, slug, fotos) {
  const l = copia(base);
  l.id = `regressao-${slug}`;
  l.photos = fotos.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  l.previa = { versao: 2, slug, projeto, fotos, criadaEm: new Date(AGORA.getTime() - 86400000).toISOString(), expiraEm: new Date(AGORA.getTime() + 29 * 86400000).toISOString() };
  return l;
}

async function assinaturas() {
  const a = {};
  const por = (chave, valor) => { a[chave] = assinatura(valor); };
  por('ia/sistema-do-site', pj.SISTEMA);
  por('ia/schema-do-site', JSON.stringify(pj.SCHEMA));
  por('ia/sistema-da-mensagem', regras.sistema());
  for (const [nome, base, projeto] of NICHOS) {
    // Projeto da IA: pedido (sem e com fotos), guia, padrão e conferência
    por(`${nome}/ia/pedido`, pj.pedido(base));
    por(`${nome}/ia/pedido-com-fotos`, pj.pedido(base, { fotos: fotosDe(5), recentes: ['fontes x, paleta y, abertura z'] }));
    por(`${nome}/ia/guia`, pj.guiaDoNicho(base));
    por(`${nome}/ia/visual-padrao`, JSON.stringify(pj.visualPadrao(base)));
    for (const n of [0, 5]) por(`${nome}/ia/projeto-padrao-${n}-fotos`, JSON.stringify(pj.projetoPadrao(base, { totalFotos: n })));
    por(`${nome}/ia/ficha`, regras.ficha(base));
    // Sites: sem foto (abertura tipográfica) e com 5 fotos em cada abertura, cada um com outras variantes
    const casos = [{ abertura: 'tipografica', v: 0, totalFotos: 0 }, ...pj.ABERTURAS.filter(x => x !== 'tipografica').map((abertura, v) => ({ abertura, v: v + 1, totalFotos: 5 }))];
    for (const caso of casos) {
      const conf = variacao(base, projeto, caso);
      const rotulo = `${nome}/site/${caso.abertura}-${caso.totalFotos}`;
      por(`${rotulo}/conferencia`, JSON.stringify(conf));
      const lead = leadDe(base, conf.projeto, `${nome}-regressao-${caso.abertura}`, fotosDe(caso.totalFotos));
      por(`${rotulo}/demo`, pagina.pagina(lead, { base: BASE, agora: AGORA }));
      por(`${rotulo}/oficial`, pagina.pagina(lead, { base: BASE, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA }));
      por(`${rotulo}/css`, pagina.css(lead));
      por(`${rotulo}/css-oficial`, pagina.css(lead, { rotas: pagina.ROTAS_EXPORTACAO }));
      por(`${rotulo}/icone`, pagina.iconeSvg(lead));
      por(`${rotulo}/recursos`, pj.recursos(conf.projeto, lead));
      por(`${rotulo}/combinacao`, pj.combinacao(conf.projeto, lead));
      // Pedido da mensagem com a prévia (os 2 links só onde já existem hoje: barbearia)
      const doisLinks = Boolean(pj.segmentoDe(lead).agenda);
      a[`${rotulo}/dois-links`] = doisLinks;
      por(`${rotulo}/mensagem`, regras.pedido(lead, { remetente: 'Gabriel', saudacao: 'Boa tarde', comPrevia: true, doisLinks, recursosPrevia: pj.recursos(conf.projeto, lead), argumentoSite: conf.projeto.analise.argumento }));
      if (!caso.totalFotos) {
        const { zip, arquivos } = await exportar.exportar(lead, { agora: AGORA });
        por(`${rotulo}/zip`, zip);
        a[`${rotulo}/zip-arquivos`] = arquivos.join(',');
        if (doisLinks) {
          por(`${rotulo}/agendar`, paginas.paginaAgendar(lead, { agora: AGORA }));
          por(`${rotulo}/painel`, paginas.paginaPainel(lead, { agora: AGORA }));
        }
      }
    }
    por(`${nome}/mensagem-sem-previa`, regras.pedido(base, { remetente: 'Gabriel', saudacao: 'Bom dia', comPrevia: false }));
  }
  // Odontologia antiga: o projeto guardado de hoje (sem projeto.arte) monta a mesma página de sempre
  const agoraOd = new Date(ANTIGA.agora);
  for (const caso of ANTIGA.casos) {
    const rotulo = `odontologia-antiga/${caso.rotulo}`;
    por(`${rotulo}/demo`, pagina.pagina(copia(caso.lead), { base: BASE, agora: agoraOd }));
    por(`${rotulo}/oficial`, pagina.pagina(copia(caso.lead), { base: BASE, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: agoraOd, ...copia(caso.oficial || {}) }));
    por(`${rotulo}/css`, pagina.css(copia(caso.lead)));
    por(`${rotulo}/css-oficial`, pagina.css(copia(caso.lead), { rotas: pagina.ROTAS_EXPORTACAO }));
  }
  return a;
}

(async () => {
  const agora = await assinaturas();
  if (GRAVAR) {
    fs.writeFileSync(ARQUIVO, `${JSON.stringify(agora, null, 2)}\n`);
    console.log(`Gravadas ${Object.keys(agora).length} assinaturas em ${path.relative(process.cwd(), ARQUIVO)}`);
    return;
  }
  const antes = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  let ok = 0;
  const mudou = [];
  for (const k of new Set([...Object.keys(antes), ...Object.keys(agora)])) {
    if (antes[k] === agora[k]) ok++;
    else mudou.push(`${k}: ${antes[k] === undefined ? '(novo)' : antes[k]} → ${agora[k] === undefined ? '(sumiu)' : agora[k]}`);
  }
  for (const m of mudou) console.log(`FALHA mudou ${m}`);
  console.log(`\nRegressão: ${ok} iguais, ${mudou.length} diferentes`);
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  if (mudou.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
