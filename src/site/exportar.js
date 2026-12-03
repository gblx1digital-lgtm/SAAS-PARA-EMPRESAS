/**
 * Exportação do site para o domínio definitivo da empresa (item 15 da metodologia): um .zip pronto
 * para subir na hospedagem (ex.: public_html da Hostinger), em modo OFICIAL:
 * - sem a faixa "demonstração não oficial" da GBL, indexável pelo Google;
 * - botões de WhatsApp e de ligar e formulários com as ações reais (WhatsApp da empresa);
 * - CSS, script, as fontes do par escolhido, as fotos em 480/800/1200 px e o ícone, tudo local;
 * - LEIA-ME com o que ainda precisa ser trocado antes de publicar (fotos oficiais, itens de exemplo...).
 *
 * O .zip é montado aqui mesmo (src/kit.js), sem biblioteca: fotos e fontes já são comprimidas.
 */
const fs = require('fs');
const path = require('path');
const kit = require('../kit');
const regras = require('../ia-regras');
const temas = require('./temas');
const pagina = require('./pagina');
const fotos = require('./fotos');
const pj = require('./projeto');

const PASTA = __dirname;

/** Foto k na largura w: o arquivo preparado ou, em prévias antigas, a foto do Google (cache). */
async function bytesDaFoto(lead, k, w, { baixar } = {}) {
  const pv = lead.previa;
  const local = fotos.arquivo(pv.slug, k, w);
  if (local) return fs.readFileSync(local);
  const f = (pv.fotos || [])[k];
  const g = f ? (lead.photos || [])[f.i] : null;
  if (!g || !g.name) return null;
  try {
    const pegar = baixar || ((name) => require('../google').photo(name, 1200));
    return fs.readFileSync((await pegar(g.name)).file);
  } catch (e) {
    return null;
  }
}

function leiaMe(lead, { semFotos = [], exemplos = [] } = {}) {
  const n = regras.nomeCurto(lead.name);
  const odonto = lead.segment === 'odontologia';
  const digitos = String(lead.phone || '').replace(/\D/g, '');
  const linhas = [
    `SITE DA ${n.toUpperCase()} — arquivos para publicar`,
    '',
    'Criado pela GBL. Este pacote já está em modo oficial: sem a faixa de demonstração e com os botões',
    `de WhatsApp${lead.mobile && digitos ? ` (${lead.phone})` : ''} e os formulários funcionando de verdade.`,
    '',
    'COMO PUBLICAR NA HOSTINGER',
    '1. No hPanel, abra o Gerenciador de Arquivos do domínio e entre na pasta public_html.',
    '2. Apague o arquivo default.php (se existir).',
    '3. Envie este .zip para a public_html e use "Extrair". O index.html precisa ficar direto na public_html.',
    '4. Abra o domínio no navegador e confira no celular e no computador.',
    '5. Ative o SSL (HTTPS) do domínio no hPanel, se ainda não estiver ativo.',
    '',
    'ANTES DE PUBLICAR, TROQUE OU CONFIRME COM A EMPRESA',
    '- Fotos: as fotos vieram do Google Maps (algumas publicadas por clientes). Troque pelas fotos oficiais',
    '  da empresa, com os mesmos nomes de arquivo, na pasta fotos/ (foto-1-480.jpg, foto-1-800.jpg, foto-1-1200.jpg...).',
    '  Os créditos dos autores aparecem no rodapé: tire a linha quando as fotos forem da empresa.'
  ];
  if (exemplos.length) {
    linhas.push(`- Itens marcados como "exemplo" (${exemplos.slice(0, 8).join(', ')}${exemplos.length > 8 ? '...' : ''}): troque pelo cardápio ou`);
    linhas.push('  pelos serviços reais, com os preços, se a empresa quiser mostrar. Procure por "etq-ex" no index.html.');
  }
  linhas.push('- Horário, endereço, telefone e perguntas frequentes: confirme com a empresa.');
  if (odonto) linhas.push('- Odontologia: coloque o nome e o CRO do responsável técnico no rodapé (exigência do CFO).');
  if (!(lead.mobile && digitos)) linhas.push('- A empresa não tem celular no Google: os botões viram "Ligar". Para receber pelo WhatsApp, coloque o número em data-wa no <body> do index.html (só números, com 55 e DDD).');
  if (semFotos.length) linhas.push(`- Atenção: ${semFotos.length} foto(s) não puderam ser incluídas. Coloque as fotos oficiais na pasta fotos/.`);
  const barbearia = Boolean(pj.segmentoDe(lead).agenda);
  linhas.push('', 'ARQUIVOS', '- index.html: a página.', `- assets/: estilo (site.css${barbearia ? ', barbearia.css' : ''} e tema.css), script (site.js), fontes e ícone.`, '- fotos/: as fotos em três tamanhos (o navegador escolhe a certa para cada tela).', '');
  return linhas.join('\r\n');
}

/**
 * Monta o .zip do site em modo oficial. Devolve { zip, nome, arquivos }.
 * baixar(name) → { file }: só para prévias antigas, sem as fotos preparadas (os testes trocam).
 */
async function exportar(lead, { agora = new Date(), baixar } = {}) {
  const pv = lead.previa;
  if (!pv || !pv.projeto) throw Object.assign(new Error('Esta empresa ainda não tem site.'), { status: 404 });
  const rotas = pagina.ROTAS_EXPORTACAO;
  const arquivos = [];
  const add = (name, data) => arquivos.push({ name, data });
  add('index.html', pagina.pagina(lead, { modo: 'oficial', rotas, agora }));
  add('assets/site.css', fs.readFileSync(path.join(PASTA, 'estilo.css')));
  add('assets/site.js', fs.readFileSync(path.join(PASTA, 'site.js')));
  // Barbearia: o estilo próprio do site (src/site/barbearia.css)
  if (pj.segmentoDe(lead).agenda) add('assets/barbearia.css', fs.readFileSync(path.join(PASTA, 'barbearia.css')));
  add('assets/tema.css', pagina.css(lead, { rotas }));
  add('assets/icone.svg', pagina.iconeSvg(lead));
  const mapa = temas.arquivosDeFontes();
  for (const a of temas.fontesDoPar(pv.projeto.direcao.fontes, '').arquivos) add(`assets/${a}`, fs.readFileSync(mapa[a]));
  // Fotos que o site usa (as marcadas "não usar" ficam de fora; a capa sempre entra)
  const d = pv.projeto.direcao;
  const semFotos = [];
  for (let k = 0; k < (pv.fotos || []).length; k++) {
    const uso = (d.fotos.find(x => x.n === k + 1) || {}).uso;
    if (uso === 'nao_usar' && d.capa !== k + 1) continue;
    for (const w of pagina.LARGURAS) {
      const bytes = await bytesDaFoto(lead, k, w, { baixar });
      if (bytes) add(rotas.foto(k, w), bytes);
      else if (!semFotos.includes(k)) semFotos.push(k);
    }
  }
  const exemplos = pv.projeto.textos.catalogo.itens.filter(i => i.origem === 'exemplo').map(i => i.nome);
  add('LEIA-ME.txt', leiaMe(lead, { semFotos, exemplos }));
  const nome = `site-${kit.slug(regras.nomeCurto(lead.name))}.zip`;
  return { zip: kit.makeZip(arquivos, agora), nome, arquivos: arquivos.map(a => a.name) };
}

module.exports = { exportar, leiaMe };
