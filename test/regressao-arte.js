/**
 * Regressão das prévias de odontologia com estrutura própria (projeto.arte) e dos arquivos comuns dos sites já feitos.
 * Complementa test/regressao.js (que trava os outros nichos e a odontologia antiga) antes do motor de direção criativa:
 * - as prévias de odontologia guardadas com a estrutura própria (test/fixtures/odontologia-arte.json, montadas pelo
 *   código de antes do motor novo): o HTML (demonstração e oficial), o CSS do tema, as imagens ilustrativas que a
 *   página usa, as fontes do .zip e as páginas de agendamento e do painel não podem mudar;
 * - os arquivos comuns que todo site já feito carrega (o estilo e o script de cada nicho e do agendamento): o conteúdo
 *   não pode mudar. O motor novo tem arquivos próprios.
 * Os números de versão dos arquivos (?v=...) são ignorados aqui também.
 *
 *   node test/regressao-arte.js            confere
 *   node test/regressao-arte.js --gravar   grava de novo (só quando a mudança for de propósito)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'regressao-arte-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pagina = require('../src/site/pagina');
const temas = require('../src/site/temas');
const ilustrativas = require('../src/site/ilustrativas');
const paginas = require('../src/agenda/paginas');

const ARQUIVO = path.join(__dirname, 'fixtures', 'regressao-arte.json');
const ARTE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'odontologia-arte.json'), 'utf8'));
const GRAVAR = process.argv.includes('--gravar');
const BASE = 'https://exemplo.com.br';
const copia = (o) => JSON.parse(JSON.stringify(o));
const normal = (s) => (Buffer.isBuffer(s) ? s : Buffer.from(String(s).replace(/\?v=[0-9a-z]+/gi, '?v=X')));
const assinatura = (s) => crypto.createHash('sha256').update(normal(s)).digest('hex').slice(0, 32);

// Os arquivos comuns dos sites já feitos (servidos pelo sistema e levados no .zip)
const COMUNS = [
  'src/site/estilo.css', 'src/site/site.js', 'src/site/barbearia.css', 'src/site/odontologia.css', 'src/site/odontologia-navegador.js',
  'src/site/odontologia-agenda.css', 'src/agenda/agenda.css', 'src/agenda/motor.js', 'src/agenda/demo-loja.js', 'src/agenda/oficial-loja.js',
  'src/agenda/comum.js', 'src/agenda/agendar.js', 'src/agenda/painel.js'
];

function assinaturas() {
  const a = {};
  const por = (chave, valor) => { a[chave] = assinatura(valor); };
  for (const arq of COMUNS) a[`arquivo/${arq}`] = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', arq))).digest('hex').slice(0, 32);
  const agora = new Date(ARTE.agora);
  for (const caso of ARTE.casos) {
    const rotulo = `odontologia-arte/${caso.rotulo}`;
    const oficial = { base: BASE, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora, ...copia(caso.oficial || {}) };
    const demo = pagina.pagina(copia(caso.lead), { base: BASE, agora });
    const of = pagina.pagina(copia(caso.lead), oficial);
    const css = pagina.css(copia(caso.lead));
    const cssOf = pagina.css(copia(caso.lead), { rotas: pagina.ROTAS_EXPORTACAO });
    por(`${rotulo}/demo`, demo);
    por(`${rotulo}/oficial`, of);
    por(`${rotulo}/css`, css);
    por(`${rotulo}/css-oficial`, cssOf);
    a[`${rotulo}/ilustrativas`] = ilustrativas.usadas(of + cssOf).join(',');
    a[`${rotulo}/fontes`] = temas.fontesDoPar(caso.lead.previa.projeto.direcao.fontes, '').arquivos.join(',');
    por(`${rotulo}/agendar`, paginas.paginaAgendar(copia(caso.lead), { agora }));
    por(`${rotulo}/painel`, paginas.paginaPainel(copia(caso.lead), { agora }));
  }
  return a;
}

const agora = assinaturas();
if (GRAVAR) {
  fs.writeFileSync(ARQUIVO, `${JSON.stringify(agora, null, 2)}\n`);
  console.log(`Gravadas ${Object.keys(agora).length} assinaturas em ${path.relative(process.cwd(), ARQUIVO)}`);
} else {
  const antes = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  let ok = 0;
  const mudou = [];
  for (const k of new Set([...Object.keys(antes), ...Object.keys(agora)])) {
    if (antes[k] === agora[k]) ok++;
    else mudou.push(`${k}: ${antes[k] === undefined ? '(novo)' : antes[k]} → ${agora[k] === undefined ? '(sumiu)' : agora[k]}`);
  }
  for (const m of mudou) console.log(`FALHA mudou ${m}`);
  console.log(`\nRegressão (odontologia com estrutura própria e arquivos comuns): ${ok} iguais, ${mudou.length} diferentes`);
  if (mudou.length) process.exitCode = 1;
}
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
