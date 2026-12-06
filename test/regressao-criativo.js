/**
 * Regressão dos sites do motor de direção criativa (projeto.criativo), no molde de test/regressao-arte.js: a mesma
 * empresa dá sempre a mesma página.
 * - as prévias guardadas (test/fixtures/criativo-projetos.json: as clínicas de test/fixtures/criativo-casos.js, montadas
 *   pelo motor no dia da trava, como ficam guardadas na empresa): o HTML (demonstração e oficial), o CSS próprio de cada
 *   site, as imagens ilustrativas que a página usa, as fontes e as páginas de agendamento e do painel não podem mudar;
 * - o estilo comum das páginas novas (src/site/criativo.css): o conteúdo não pode mudar (os outros arquivos comuns já
 *   estão em test/regressao-arte.js).
 * Os números de versão dos arquivos (?v=...) são ignorados aqui também.
 *
 *   node test/regressao-criativo.js            confere
 *   node test/regressao-criativo.js --gravar   monta e grava de novo as prévias e as assinaturas (só quando a mudança
 *                                              for de propósito)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'regressao-criativo-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pagina = require('../src/site/pagina');
const ilustrativas = require('../src/site/ilustrativas');
const paginas = require('../src/agenda/paginas');
const D = require('../src/site/criativo/dna');
const fontes = require('../src/site/criativo/fontes');

const ARQUIVO = path.join(__dirname, 'fixtures', 'regressao-criativo.json');
const PROJETOS = path.join(__dirname, 'fixtures', 'criativo-projetos.json');
const ARTE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'odontologia-arte.json'), 'utf8'));
const GRAVAR = process.argv.includes('--gravar');
const BASE = 'https://exemplo.com.br';
const copia = (o) => JSON.parse(JSON.stringify(o));
const normal = (s) => (Buffer.isBuffer(s) ? s : Buffer.from(String(s).replace(/\?v=[0-9a-z]+/gi, '?v=X')));
const assinatura = (s) => crypto.createHash('sha256').update(normal(s)).digest('hex').slice(0, 32);
const COMUNS = ['src/site/criativo.css'];

/** As prévias do motor novo, montadas agora (só com --gravar): o lead guardado e as opções da versão oficial. */
function montar() {
  const { CASOS, leadDe } = require('./fixtures/criativo-casos');
  return {
    agora: ARTE.agora,
    casos: CASOS.map((c) => {
      const { lead } = leadDe(c);
      const base = ARTE.casos.find(x => x.rotulo === c.base);
      return { rotulo: c.id, lead, oficial: copia(base.oficial || {}) };
    })
  };
}

function assinaturas(guardados) {
  const a = {};
  const por = (chave, valor) => { a[chave] = assinatura(valor); };
  for (const arq of COMUNS) a[`arquivo/${arq}`] = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', arq))).digest('hex').slice(0, 32);
  const agora = new Date(guardados.agora);
  for (const caso of guardados.casos) {
    const rotulo = `criativo/${caso.rotulo}`;
    const dna = D.criativoDe(caso.lead.previa.projeto);
    if (!dna) throw new Error(`${caso.rotulo}: a prévia guardada não tem a direção criativa`);
    const oficial = { base: BASE, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora, ...copia(caso.oficial || {}) };
    const of = pagina.pagina(copia(caso.lead), oficial);
    const cssOf = pagina.css(copia(caso.lead), { rotas: pagina.ROTAS_EXPORTACAO });
    por(`${rotulo}/demo`, pagina.pagina(copia(caso.lead), { base: BASE, agora }));
    por(`${rotulo}/oficial`, of);
    por(`${rotulo}/css`, pagina.css(copia(caso.lead)));
    por(`${rotulo}/css-oficial`, cssOf);
    a[`${rotulo}/ilustrativas`] = ilustrativas.usadas(of + cssOf).join(',');
    a[`${rotulo}/fontes`] = fontes.fontesDe(dna.tipografia, dna.detalhe, '').arquivos.join(',');
    por(`${rotulo}/agendar`, paginas.paginaAgendar(copia(caso.lead), { agora }));
    por(`${rotulo}/painel`, paginas.paginaPainel(copia(caso.lead), { agora }));
  }
  return a;
}

if (GRAVAR) {
  const guardados = montar();
  fs.writeFileSync(PROJETOS, `${JSON.stringify(guardados)}\n`);
  const agora = assinaturas(guardados);
  fs.writeFileSync(ARQUIVO, `${JSON.stringify(agora, null, 2)}\n`);
  console.log(`Gravadas ${guardados.casos.length} prévias em ${path.relative(process.cwd(), PROJETOS)} e ${Object.keys(agora).length} assinaturas em ${path.relative(process.cwd(), ARQUIVO)}`);
} else {
  const agora = assinaturas(JSON.parse(fs.readFileSync(PROJETOS, 'utf8')));
  const antes = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  let ok = 0;
  const mudou = [];
  for (const k of new Set([...Object.keys(antes), ...Object.keys(agora)])) {
    if (antes[k] === agora[k]) ok++;
    else mudou.push(`${k}: ${antes[k] === undefined ? '(novo)' : antes[k]} → ${agora[k] === undefined ? '(sumiu)' : agora[k]}`);
  }
  for (const m of mudou) console.log(`FALHA mudou ${m}`);
  console.log(`\nRegressão (motor de direção criativa): ${ok} iguais, ${mudou.length} diferentes`);
  if (mudou.length) process.exitCode = 1;
}
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
