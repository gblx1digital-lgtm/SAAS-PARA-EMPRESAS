/**
 * Testes do site da odontologia (src/site/odontologia.js, odontologia.css e odontologia-navegador.js), sem internet,
 * sem IA e sem navegador:
 * - identidade do consultório (pelo estilo, pelo nome e pelas fontes) e o profissional pelo nome da empresa;
 * - as 7 identidades × 5 aberturas montam, em demonstração e oficial (sem foto: o painel, nunca o dente gigante);
 * - vitrine: cada "Saiba mais" abre a sua janela (o que é, quando procurar, como começa e o aviso) e cada "Agendar"
 *   leva ao atendimento certo da agenda de exemplo;
 * - profissional sem nada inventado, equipe de exemplo marcada, nada de avaliação nem as palavras proibidas pelo CFO;
 * - imagens ilustrativas: cada uma com o selo na mesma moldura, nunca na equipe, na estrutura, no profissional ou no
 *   responsável técnico, só objetos na estética e nenhum profissional quando o nome da empresa é o de um dentista;
 * - categorias da vitrine, dúvidas numa lista só, o título palavra por palavra (com o destaque), o texto visível inteiro
 *   pelas regras e o mesmo HTML para o mesmo consultório;
 * - mapa só no clique, selo "Aberto agora" (o script do navegador roda aqui com o relógio parado) e o .zip (com as
 *   imagens ilustrativas que a página usa e os créditos no LEIA-ME);
 * - o CSS só vale dentro do site da odontologia (.od), para não mexer em nenhum outro nicho.
 * A conferência no navegador (celular, tablet e computador) é a de src/site/qa.js.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pagina = require('../src/site/pagina');
const pj = require('../src/site/projeto');
const od = require('../src/site/odontologia');
const T = require('../src/site/odontologia-tratamentos');
const exportar = require('../src/site/exportar');
const exemplo = require('../src/agenda/exemplo');
const paginas = require('../src/agenda/paginas');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const AGORA = new Date('2026-12-03T10:20:00-03:00'); // quinta-feira, consultório aberto
const DEMO = { base: 'https://exemplo.com.br', agora: AGORA };
const OFICIAL = { ...DEMO, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO };

// ─── Consultórios de teste ───────────────────────────────────────────────────
const IDT = {
  sofisticada: { estilo: 'Estética sofisticada, champanhe e creme, serifas finas.', fontes: 'sofisticado', paleta: 'champanhe' },
  moderna: { estilo: 'Moderna, azul e branco, tipografia limpa.', fontes: 'clinico', paleta: 'oceano' },
  familiar: { estilo: 'Familiar e acolhedora, tons de mel.', fontes: 'acolhedor', paleta: 'mel' },
  especializada: { estilo: 'Especializada, petróleo e branco.', fontes: 'classico', paleta: 'petroleo' },
  multidisciplinar: { estilo: 'Multidisciplinar, aqua e branco.', fontes: 'contemporaneo', paleta: 'aqua' },
  altopadrao: { estilo: 'Alto padrão, ônix e dourado.', fontes: 'sofisticado', paleta: 'onix' },
  infantil: { estilo: 'Infantil, coral e menta.', fontes: 'infantil', paleta: 'coral' }
};
const ITENS_MULTI = [
  { nome: 'Avaliação', descricao: 'Primeira consulta para entender o que você precisa.', categoria: 'Prevenção', icone: 'dente', origem: 'citado' },
  { nome: 'Limpeza', descricao: 'Remoção de tártaro e orientação de higiene.', categoria: 'Prevenção', icone: 'brilho', origem: 'citado' },
  { nome: 'Clareamento', descricao: 'Clareamento com acompanhamento do dentista.', categoria: 'Estética', icone: 'sorriso', origem: 'citado' },
  { nome: 'Implantes', descricao: 'Reposição de dentes perdidos, com planejamento.', categoria: 'Reabilitação', icone: 'dente', origem: 'citado' },
  { nome: 'Prótese', descricao: 'Prótese fixa ou removível, conforme o caso.', categoria: 'Reabilitação', icone: 'dente', origem: 'exemplo' },
  { nome: 'Harmonização orofacial', descricao: 'Procedimentos da face planejados na consulta.', categoria: 'Estética', icone: 'sorriso', origem: 'exemplo' },
  { nome: 'Tratamento de bruxismo', descricao: 'Placa e acompanhamento para quem range os dentes.', categoria: 'Reabilitação', icone: 'dente', origem: 'exemplo' }
];
// Assinaturas de foto distintas (a retirada de fotos repetidas não tira nenhuma)
const DH = ['0f0f0f0f0f0f0f0f112233', 'f0f0f0f0f0f0f0f0445566', '00ff00ff00ff00ff778899', 'ffff0000ffff0000aabbcc', '3c3c3c3c3c3c3c3cddeeff'];
const fotosDe = (n) => Array.from({ length: n }, (_, k) => ({ i: k, name: `places/x/photos/F${k + 1}`, autor: k < 3 ? 'Consultório' : 'Cliente Teste', daEmpresa: k < 3, w: 1600, h: 1200, luz: 0.55, dh: DH[k % DH.length] }));

/** Consultório de teste: a ficha da clínica de exemplo, com a identidade, a abertura e as fotos pedidas. */
function leadDe(idt, abertura, totalFotos, { nome, itens, extra = {}, projeto: mexer } = {}) {
  const base = { ...copia(fx.CLINICA), ...extra, id: `od-${idt}-${abertura}-${totalFotos}` };
  if (nome) base.name = nome;
  let p = copia(fx.PROJETO_CLINICA);
  if (nome) p = JSON.parse(JSON.stringify(p).replace(/Clínica Sorriso Leve|Sorriso Leve/g, nome));
  Object.assign(p.direcao, IDT[idt], { abertura, topo: abertura === 'imersiva' ? 'transparente' : 'solido', capa: totalFotos && abertura !== 'tipografica' ? 1 : 0 });
  p.direcao.fotos = Array.from({ length: totalFotos }, (_, k) => ({ n: k + 1, uso: k === 1 ? 'sobre' : 'galeria', alt: `Foto ${k + 1} do consultório` }));
  if (itens) { p.textos.catalogo.itens = copia(itens); p.textos.catalogo.categorias = [...new Set(itens.map(i => i.categoria))]; }
  if (mexer) mexer(p);
  const conf = pj.conferir(p, base, { totalFotos });
  const fotos = fotosDe(totalFotos);
  base.photos = fotos.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  base.previa = {
    versao: 2, slug: `od-${idt}-${abertura}-abc123`, projeto: conf.projeto, fotos, contato: { nome: 'Gabriel', wa: '5511900000000' },
    criadaEm: new Date(AGORA.getTime() - 86400000).toISOString(), expiraEm: new Date(AGORA.getTime() + 29 * 86400000).toISOString()
  };
  return base;
}

// Pedaços de texto da página: o que aparece e os textos de acessibilidade e do Google (sem ícones e scripts)
const pedacosDoHtml = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/\s(?:alt|aria-label|title|content|data-msg|data-leg|placeholder)="([^"]*)"/g, '>$1<').split(/<[^>]*>/)
  .map(s => s.replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
const atributo = (s) => String(s || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const classesDe = (html) => (html.match(/<html lang="pt-BR" class="([^"]*)"/) || ['', ''])[1].split(' ');

/** Problemas gerais de uma página (os mesmos da conferência dos outros nichos) e os da odontologia. */
function problemas(html, lead, modo) {
  const p = [];
  if (/\sstyle="/i.test(html) || /<style[\s>]/i.test(html)) p.push('estilo em linha (a política de segurança bloqueia)');
  if (/undefined|NaN|\[object Object\]/.test(html)) p.push('valor vazio no HTML');
  const scripts = html.match(/<script\b[^>]*>/gi) || [];
  if (scripts.length !== 2 || !/src="[^"]*site\.js(\?v=[0-9a-f]+)?"/.test(scripts[0]) || !/src="[^"]*odontologia\.js(\?v=[0-9a-f]+)?"/.test(scripts[1]) || !scripts.every(x => /\bdefer\b/.test(x))) p.push(`scripts: ${scripts.join(' ')}`);
  if (!/<link rel="stylesheet" href="[^"]*odontologia\.css(\?v=[0-9a-f]+)?">/.test(html)) p.push('sem o odontologia.css');
  for (const tag of ['section', 'div', 'ul', 'ol', 'li', 'a', 'button', 'dialog', 'details', 'dl', 'p', 'span']) {
    const abre = (html.match(new RegExp(`<${tag}[\\s>]`, 'g')) || []).length;
    const fecha = (html.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    if (abre !== fecha) p.push(`<${tag}> ${abre} abertas e ${fecha} fechadas`);
  }
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const repetidos = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (repetidos.length) p.push(`id repetido: ${[...new Set(repetidos)].join(', ')}`);
  for (const [, alvo] of html.matchAll(/href="#([^"]+)"/g)) if (!ids.includes(alvo)) p.push(`link para #${alvo}, que não existe`);
  if ((html.match(/<table class="horarios">/g) || []).length !== 1) p.push('mais de uma tabela de horário');
  if (/hero-tipografica|class="[^"]*\bhero-dente\b/.test(html)) p.push('o topo tipográfico com o dente gigante');
  const pedacos = pedacosDoHtml(html);
  const texto = semAcento(pedacos.join(' \n '));
  if (/avaliacoes|elogi|depoimento|estrelas|\b4[,.]9\b|\b86 (avalia|opini|pacientes|clientes)/.test(texto)) p.push('fala de avaliação');
  if (/adorei|sem dor nenhuma/.test(texto)) p.push('trecho de avaliação do Google');
  const tel = String(lead.phone).replace(/\D/g, '');
  if (modo === 'demo') {
    if (!/noindex/.test(html)) p.push('sem noindex');
    if (!/data-previa/.test(html)) p.push('sem a marca data-previa');
    if (html.includes(`tel:+55${tel}`)) p.push('telefone real da empresa na demonstração');
  } else {
    if (/data-previa|demonstração não oficial/i.test(html)) p.push('versão oficial com a faixa de demonstração');
    if (/noindex/.test(html)) p.push('versão oficial com noindex');
    if (!html.includes(`tel:+55${tel}`)) p.push('sem o telefone real na versão oficial');
  }
  return p;
}

// ─── 1. Identidade e profissional ────────────────────────────────────────────
{
  const casos = [
    [{ estilo: 'Estética sofisticada, champanhe' }, {}, 'sofisticada'],
    [{ estilo: 'Moderna, azul e branco' }, {}, 'moderna'],
    [{ estilo: 'Familiar e acolhedora, tons quentes' }, {}, 'familiar'],
    [{ estilo: 'Especializada, petróleo' }, {}, 'especializada'],
    [{ estilo: 'Multidisciplinar, aqua' }, {}, 'multidisciplinar'],
    [{ estilo: 'Alto padrão, ônix' }, {}, 'altopadrao'],
    [{ estilo: 'Infantil, coral e menta' }, {}, 'infantil'],
    [{ estilo: 'Premium, preto e dourado' }, {}, 'altopadrao'],
    [{ estilo: 'Clara e serena', fontes: 'acolhedor' }, { name: 'Odontokids Pequeno Sorriso' }, 'infantil'],
    [{ estilo: 'Clara e serena' }, { name: 'Instituto Alinhar Ortodontia' }, 'especializada'],
    [{ estilo: 'Clara e serena' }, { name: 'Clínica Integrada Pontes' }, 'multidisciplinar'],
    [{ estilo: 'Clara e serena' }, { name: 'Estética Dental Aurora' }, 'sofisticada'],
    [{ estilo: 'Clara e serena', fontes: 'acolhedor' }, { name: 'Consultório Bem Viver' }, 'familiar'],
    [{ estilo: 'Clara e serena', fontes: 'classico' }, { name: 'Consultório Bem Viver' }, 'especializada'],
    [{ estilo: '' }, { name: 'Consultório Bem Viver' }, 'moderna']
  ];
  const erradas = casos.map(([d, l, quer]) => [d, l, quer, od.identidadeDe(d, l)]).filter(([, , quer, deu]) => quer !== deu);
  check('identidade: pelo estilo (inclusive apelidos), pelo nome do consultório e, por fim, pelas fontes', !erradas.length,
    erradas.map(([d, l, quer, deu]) => `${d.estilo || l.name}: ${deu} (devia ser ${quer})`).join('; '));
  check('identidade: as 7 identidades existem, cada uma com a vitrine e a forma das fotos', Object.keys(od.IDENTIDADES).length === 7 &&
    Object.values(od.IDENTIDADES).every(x => ['lista', 'cartoes', 'destaque'].includes(x.tratamentos) && ['arco', 'canto', 'organica', 'reta'].includes(x.forma)));

  const pessoas = [
    ['Dra. Tatiani Siqueira', 'Dra. Tatiani Siqueira', 'TS'],
    ['DRA. TATIANI SIQUEIRA', 'Dra. Tatiani Siqueira', 'TS'],
    ['Dr. João da Silva Odontologia', 'Dr. João da Silva', 'JS'],
    ['Dra. Ana Lima - Ortodontia', 'Dra. Ana Lima', 'AL'],
    ['Consultório Dra. Beatriz Souza', 'Dra. Beatriz Souza', 'BS'],
    ['Doutora Carla Mendes | Implantes', 'Dra. Carla Mendes', 'CM'],
    ['Clínica Sorriso Leve', null],
    ['Dr. Paulo e Dra. Ana', null],
    ['Dra.', null],
    ['Odontologia Dra', null]
  ];
  const erradas2 = pessoas.filter(([n, quer, ini]) => { const p = T.pessoaDe(n); return quer ? !p || p.completo !== quer || p.iniciais !== ini : p !== null; });
  check('profissional: só empresa com Dr./Dra. e um nome próprio é de uma pessoa (dois títulos ou nenhum nome: clínica)', !erradas2.length,
    erradas2.map(([n]) => `${n}: ${JSON.stringify(T.pessoaDe(n))}`).join('; '));
}

// ─── 2. Biblioteca de tratamentos ────────────────────────────────────────────
{
  const REGRAS = require('../src/site/projeto');
  const conferir = (texto) => REGRAS.regraQuebrada(texto, { horario: false });
  const ruins = [];
  for (const t of T.TRATAMENTOS) {
    for (const campo of ['oQueE', 'quando', 'comeca']) {
      const x = t[campo];
      if (!x || x.length < 30) ruins.push(`${t.id}.${campo} vazio`);
      const s = semAcento(x);
      if (/garant|sem dor|indolor|r\$|\d\s?%|gratis|especialista|antes e depois|definitiv|perfeit|em (uma|1|duas|2) sess/.test(s)) ruins.push(`${t.id}.${campo}: "${x}"`);
      if (conferir(x)) ruins.push(`${t.id}.${campo}: ${conferir(x)}`);
    }
    // Começa pela avaliação (ou pela consulta: a primeira do bebê, a urgência combinada com o consultório)
    if (t.id !== 'avaliacao' && !/avaliacao|consulta/.test(semAcento(t.comeca))) ruins.push(`${t.id}: "como começa" sem a avaliação`);
    if (!['automatica', 'consultorio'].includes(t.confirmacao)) ruins.push(`${t.id}: confirmação ${t.confirmacao}`);
    if (!T.ICONES_OD[t.icone] && !require('../src/site/icones').NOMES.includes(t.icone)) ruins.push(`${t.id}: ícone ${t.icone} não existe`);
  }
  check(`tratamentos: os ${T.TRATAMENTOS.length} textos educativos existem, começam pela avaliação e não prometem nada (sem preço, prazo, "sem dor" ou título)`, !ruins.length, ruins.slice(0, 4).join(' | '));
  const nomes = [['Aparelho ortodôntico', 'ortodontia'], ['Clareamento dental', 'clareamento'], ['Implante', 'implantes'], ['Tratamento de canal', 'canal'],
    ['Limpeza', 'limpeza'], ['Lentes de contato dental', 'facetas'], ['Primeira consulta do bebê', 'infantil'], ['Urgência', 'urgencia'], ['Selante', 'prevencao'], ['Coisa nova', null]];
  const erradas = nomes.filter(([n, id]) => ((T.tratamentoDe(n) || {}).id || null) !== id);
  check('tratamentos: reconhecidos pelo nome (também nos projetos antigos); o desconhecido fica com o texto geral', !erradas.length, erradas.map(([n]) => n).join(', '));
  const geral = T.informacoesDe({ nome: 'Coisa nova', descricao: 'Descrição escrita pela IA.' });
  check('tratamentos: o desconhecido usa a descrição da IA no "O que é" e o "como começa" pela avaliação', !geral.reconhecido && geral.oQueE === 'Descrição escrita pela IA.' && /avaliação/.test(geral.comeca));
  check('tratamentos: o aviso diz que só o dentista indica o tratamento', /Só o dentista, na avaliação, indica/.test(T.AVISO));
  check('tratamentos: urgência e harmonização são confirmadas pelo consultório; avaliação e limpeza, na hora',
    T.tratamentoDe('Urgência').confirmacao === 'consultorio' && T.tratamentoDe('Harmonização orofacial').confirmacao === 'consultorio' &&
    T.tratamentoDe('Avaliação').confirmacao === 'automatica' && T.tratamentoDe('Limpeza').confirmacao === 'automatica');
}

// ─── 3. As 7 identidades × 5 aberturas, em demonstração e oficial ─────────────
{
  const COMP = { imersiva: 'imersiva', dividida: 'dividida', editorial: 'editorial', mosaico: 'mosaico', tipografica: 'painel' };
  // Sem foto do Google (tipográfica), a abertura usa uma imagem ilustrativa numa das composições da identidade
  const compOk = (idt, abertura, cls) => (abertura === 'tipografica'
    ? cls.includes('capa-banco') && [...od.IDENTIDADES[idt].comps, 'dividida'].some(x => cls.includes(`comp-${x}`))
    : cls.includes(`comp-${COMP[abertura]}`) && cls.includes('capa-google'));
  const erros = [];
  for (const idt of Object.keys(IDT)) {
    for (const abertura of pj.ABERTURAS) {
      for (const modo of ['demo', 'oficial']) {
        const lead = leadDe(idt, abertura, 5, { itens: idt === 'multidisciplinar' ? ITENS_MULTI : null });
        let html;
        try { html = pagina.pagina(lead, modo === 'oficial' ? OFICIAL : DEMO); } catch (e) { erros.push(`${idt}/${abertura}/${modo}: ${e.message}`); continue; }
        const pr = problemas(html, lead, modo);
        const cls = classesDe(html);
        if (!cls.includes('od') || !cls.includes(`id-${idt}`)) pr.push(`identidade errada (${cls.join(' ')})`);
        if (!compOk(idt, abertura, cls)) pr.push(`composição errada (${cls.join(' ')})`);
        if (pr.length) erros.push(`${idt}/${abertura}/${modo}: ${pr.join(', ')}`);
      }
    }
  }
  check('página: as 7 identidades × 5 aberturas montam (demonstração e oficial), cada uma com a sua composição', !erros.length, erros.slice(0, 3).join(' | '));

  // Sem foto do Google: o topo com uma imagem ilustrativa (marcada), em toda abertura; nenhuma foto do Google
  const semFoto = [];
  for (const idt of Object.keys(IDT)) {
    for (const abertura of pj.ABERTURAS) {
      const lead = leadDe(idt, abertura, 0);
      const html = pagina.pagina(lead, DEMO);
      const pr = problemas(html, lead, 'demo');
      const hero = (html.match(/<section class="hero[\s\S]*?<\/section>/) || [''])[0];
      if (!classesDe(html).includes('capa-banco') || !/data-ilustrativa="/.test(hero) || !/class="od-aviso-ilus[^"]*">(?:Imagem ilustrativa|Imagens ilustrativas)</.test(hero)) pr.push('sem a imagem ilustrativa marcada no topo');
      if (/\/foto\/\d/.test(html)) pr.push('foto do Google na página');
      if (pr.length) semFoto.push(`${idt}/${abertura}: ${pr.join(', ')}`);
    }
  }
  check('página sem foto do Google: o topo usa uma imagem ilustrativa marcada (nunca o dente gigante)', !semFoto.length, semFoto.slice(0, 3).join(' | '));
  // Sem o banco de imagens (catálogo inválido): o painel de antes (cartão do consultório e próximos horários), sem foto
  const il = require('../src/site/ilustrativas');
  il._usar(null);
  const semBanco = pagina.pagina(leadDe('moderna', 'tipografica', 0), DEMO);
  il._usar(undefined);
  check('sem o banco de imagens: o topo volta ao painel (cartão do consultório e próximos horários), sem nenhuma foto',
    classesDe(semBanco).includes('comp-painel') && /class="hero od-painel-hero/.test(semBanco) && !/<img\b/.test(semBanco) &&
    /<div class="od-cm" aria-hidden="true">/.test(semBanco) && /class="od-ch"/.test(semBanco) && !problemas(semBanco, leadDe('moderna', 'tipografica', 0), 'demo').length);

  // Com 1 foto só, o mosaico vira a abertura dividida (nunca um mosaico vazio)
  const html1 = pagina.pagina(leadDe('multidisciplinar', 'mosaico', 1), DEMO);
  check('página: mosaico com uma foto só vira a abertura dividida', classesDe(html1).includes('comp-dividida'));
}

// ─── 4. Primeira dobra, vitrine e "Saiba mais" ───────────────────────────────
const clinica = leadDe('moderna', 'dividida', 5);
const htmlClinica = pagina.pagina(clinica, DEMO);
const oficialClinica = pagina.pagina(clinica, OFICIAL);
const slug = clinica.previa.slug;
{
  const hero = (htmlClinica.match(/<section class="hero[\s\S]*?<\/section>/) || [''])[0];
  check('abertura: "Agendar avaliação" leva ao agendamento e "Conhecer tratamentos" à vitrine',
    hero.includes(`<a class="btn btn-cor btn-lg" href="/p/${slug}/agendar"><span>Agendar avaliação</span>`) && /<a class="btn btn-linha btn-lg" href="#catalogo"><span>Conhecer tratamentos<\/span><\/a>/.test(hero), hero.slice(0, 300));
  check('abertura: rótulo, título com destaque, subtítulo e selos verificáveis (bairro e agendamento online), sem nota nem estrela',
    /class="rotulo hero-rotulo"/.test(hero) && /<h1[^>]*class="hero-tit[^"]*"[^>]*>[\s\S]*<em>/.test(hero) && /class="hero-sub"/.test(hero) &&
    /class="od-selos"/.test(hero) && /Funcionários, Belo Horizonte/.test(hero) && /Agendamento online/.test(hero) && !/estrela|★|4,9/.test(hero));
  const aberto = (hero.match(/<li class="od-aberto" hidden data-funcionamento="([^"]*)" data-fuso="([^"]*)" data-feriados="([^"]*)">/) || []);
  let faixas = null;
  try { faixas = JSON.parse(atributo(aberto[1])); } catch { /* fica null */ }
  check('abertura: o selo "Aberto agora" sai escondido, com o horário do site, o fuso e os feriados (o navegador calcula)',
    faixas && faixas[1] && faixas[1][0][0] === 480 && faixas[1][0][1] === 1080 && !(faixas[0] || []).length && !(faixas[6] || []).length &&
    aberto[2] === 'America/Sao_Paulo' && aberto[3].split(',').includes('2026-12-25') && aberto[3].split(',').includes('2027-01-01'), aberto.slice(1, 3).join(' '));

  const itens = clinica.previa.projeto.textos.catalogo.itens;
  const botoes = [...htmlClinica.matchAll(/<button type="button" class="od-saiba" data-janela="(tr-\d+)"/g)].map(m => m[1]);
  const janelas = [...htmlClinica.matchAll(/<dialog class="od-janela" id="(tr-\d+)" aria-labelledby="tr-\d+-tit">([\s\S]*?)<\/dialog>/g)];
  const semBloco = janelas.filter(([, , corpo]) => !['O que é', 'Quando procurar', 'Como começa'].every(x => corpo.includes(`<dt>${x}</dt>`)) || !corpo.includes(T.AVISO) || !/data-fechar aria-label="Fechar"/.test(corpo));
  check(`vitrine: um "Saiba mais" por tratamento (${itens.length}), cada um com a sua janela`, botoes.length === itens.length && janelas.length === itens.length &&
    botoes.every((b, k) => b === `tr-${k + 1}` && janelas[k][1] === b), `${botoes.length} botões, ${janelas.length} janelas`);
  check('vitrine: cada janela tem "O que é", "Quando procurar", "Como começa", o aviso e o botão de fechar', !semBloco.length, semBloco.map(j => j[1]).join(', '));

  // Cada "Agendar" (cartão e janela) leva ao atendimento certo da agenda de exemplo
  const demo = exemplo.demonstracao(clinica, { agora: AGORA });
  const servicos = new Map(demo.servicos.filter(s => s.ativo !== false).map(s => [s.id, s]));
  const links = [...htmlClinica.matchAll(/href="\/p\/[^"/]+\/agendar\?servico=([a-z0-9]+)(?:&amp;data=(\d{4}-\d\d-\d\d)&amp;hora=(\d\d:\d\d))?"/g)];
  const quebrados = links.filter(([, id]) => !servicos.has(id)).map(m => m[1]);
  const doCartao = itens.map((i, k) => servicos.get(`s${k + 1}`)).map((s, k) => (s && s.descricao === itens[k].descricao && semAcento(s.nome).includes(semAcento(itens[k].nome).slice(0, 6)) ? null : itens[k].nome)).filter(Boolean);
  check('vitrine: cada "Agendar" abre o agendamento com o atendimento daquele tratamento já escolhido', links.length >= itens.length * 2 && !quebrados.length && !doCartao.length,
    `${links.length} links; quebrados: ${quebrados.join(', ')}; trocados: ${doCartao.join(', ')}`);
  const horas = links.filter(m => m[2]);
  check('próximos horários: links com o atendimento, o dia e a hora, a partir de hoje', horas.length >= 4 && horas.every(m => m[2] >= '2026-12-03'), `${horas.length} horários`);
  check('vitrine: itens de exemplo marcados, com a nota na demonstração', /<span class="etq etq-ex">exemplo<\/span>/.test(htmlClinica) && /Os itens marcados como <strong>exemplo<\/strong>/.test(htmlClinica));

  // Versão oficial sem agenda ativa: nada aponta para o agendamento de exemplo
  check('oficial (sem a agenda oficial): os botões levam ao contato e não há horários de exemplo',
    !/\/agendar|\/p\//.test(oficialClinica) && /<a class="btn btn-cor btn-lg" href="#contato"><span>Agendar avaliação<\/span>/.test(oficialClinica) &&
    !/Horários de exemplo|horários de exemplo/.test(oficialClinica) && !/id="equipe"/.test(oficialClinica) && !/class="barra-agendar"/.test(oficialClinica));
  // O site oficial não mostra tratamento de exemplo: só os do perfil do Google (com a janela e o botão para o contato)
  const confirmados = itens.filter(i => i.origem !== 'exemplo');
  check('oficial: as janelas "Saiba mais" continuam só nos tratamentos confirmados, com o botão para o contato',
    itens.length > confirmados.length && confirmados.length > 0 && (oficialClinica.match(/class="btn btn-cor btn-lg btn-bloco" href="#contato"/g) || []).length === confirmados.length &&
    (oficialClinica.match(/<dialog class="od-janela"/g) || []).length === confirmados.length, `${confirmados.length} de ${itens.length}`);
  check('oficial: nenhum tratamento de exemplo (nem a etiqueta, nem o nome)', !/etq-ex|de exemplo/.test(oficialClinica) &&
    itens.filter(i => i.origem === 'exemplo').every(i => !oficialClinica.includes(`<h3>${i.nome}`)) && confirmados.every(i => oficialClinica.includes(`<h3>${i.nome}`)));
  // Tudo de exemplo e nada confirmado: sem a seção de tratamentos, e o botão da abertura leva ao "Sobre"
  const soExemplo = leadDe('moderna', 'dividida', 5, { projeto: (p) => { for (const i of p.textos.catalogo.itens) i.origem = 'exemplo'; } });
  const hSo = pagina.pagina(soExemplo, OFICIAL);
  check('oficial: sem tratamento confirmado, a seção sai (e "Conhecer tratamentos" vira "Conhecer o consultório")',
    !/id="catalogo"/.test(hSo) && !/href="#catalogo"/.test(hSo) && /href="#sobre"><span>Conhecer o consultório<\/span>/.test(hSo) && !/<dialog class="od-janela"/.test(hSo));
}

// ─── 5. Profissional, equipe e textos ────────────────────────────────────────
{
  const pessoa = leadDe('sofisticada', 'tipografica', 0, { nome: 'Dra. Marina Lopes', extra: { bairro: 'Cambuí', city: 'Campinas', uf: 'SP', address: 'Rua Exemplo, 120 - Cambuí, Campinas - SP, 13025-000' } });
  const html = pagina.pagina(pessoa, DEMO);
  const oficial = pagina.pagina(pessoa, OFICIAL);
  check('profissional: bloco tipográfico com o nome e "Dentista" (sem foto de banco, sem círculo de iniciais, sem título, sem frase)',
    /<div class="od-prof rv">\s*<p class="od-prof-rot"><span>Quem atende<\/span>[\s\S]*?<\/p>\s*<p class="od-prof-nome">Dra\. Marina Lopes<\/p>\s*<p class="od-prof-cargo">Dentista<\/p>/.test(html) && !/od-prof-mono|od-membro-av/.test(html) &&
    /Agendar com a Dra\. Marina/.test(html) && classesDe(html).includes('od-pessoa') && !/id="equipe"/.test(html));
  check('profissional: na demonstração, a nota do que entra na versão oficial (CRO, formação); no oficial sem os dados do consultório, nada disso',
    /Na versão oficial entram o CRO, a formação e as especialidades/.test(html) && !/CRO|Na versão oficial/.test(oficial));
  const agenda = exemplo.demonstracao(pessoa, { agora: AGORA });
  check('profissional: a agenda de exemplo tem só a própria dentista (a etapa do profissional some)', agenda.profissionais.length === 1 && agenda.profissionais[0].nome === 'Dra. Marina Lopes');
  check('profissional: o logo usa as iniciais da dentista', /<span class="logo-marca od-mono mono-n2" aria-hidden="true">ML<\/span>/.test(html));

  check('clínica: equipe com os 2 profissionais de exemplo, marcados, cada um com o seu "Agendar com"',
    (htmlClinica.match(/<li class="od-membro /g) || []).length === 2 && (htmlClinica.match(/<h3>Dr[a]?\. [A-Z][a-z]+ <span class="etq etq-ex">exemplo<\/span><\/h3>/g) || []).length === 2 &&
    /href="\/p\/[^"]+\/agendar\?profissional=p1"/.test(htmlClinica) && /Profissionais de exemplo, só para a demonstração/.test(htmlClinica) && !/class="od-prof /.test(htmlClinica));
  check('clínica: o logo usa as iniciais do nome, sem "Clínica"', /<span class="logo-marca od-mono mono-n2" aria-hidden="true">SL<\/span>/.test(htmlClinica));

  // Nada de avaliação e nada do que o CFO proíbe, em todas as identidades
  const ruins = [];
  for (const idt of Object.keys(IDT)) {
    for (const [lead, modo] of [[leadDe(idt, 'dividida', 5), 'demo'], [leadDe(idt, 'dividida', 5), 'oficial'], [leadDe(idt, 'tipografica', 0, { nome: 'Dra. Marina Lopes' }), 'demo']]) {
      const h = pagina.pagina(lead, modo === 'oficial' ? OFICIAL : DEMO);
      // As notas da demonstração falam do que entra na versão oficial (CRO, formação, especialidades): ficam de fora
      const texto = pedacosDoHtml(h.replace(/<p class="od-nota[\s\S]*?<\/p>/g, '')).join('\n');
      const regra = pj.regraQuebrada(texto, { horario: false });
      if (regra) ruins.push(`${idt}/${modo}: ${regra}`);
      const s = semAcento(texto);
      const cfo = [/\bgarantid/, /\bsem dor\b|\bindolor/, /\bespecialista/, /\bantes e depois\b/, /\bgratis\b/, /r\$\s?\d/, /\d\s?%/, /\banos de experiencia\b/].filter(re => re.test(s));
      if (cfo.length) ruins.push(`${idt}/${modo}: ${cfo.join(' ')}`);
    }
  }
  check('textos: nada de avaliação, preço, promessa, "sem dor", especialista ou anos de experiência (7 identidades)', !ruins.length, ruins.slice(0, 3).join(' | '));

  // Projetos de antes do agendamento online: "como agendar" e a chamada final falavam do formulário ou do WhatsApp
  const padrao = pj.segmentoDe(clinica).padrao;
  check('dúvidas: "Como faço para agendar?" responde com o agendamento do site (no lugar do formulário)',
    htmlClinica.includes(padrao.comoAgendar.replace(/"/g, '&quot;')) && !/Pelo formulário do site/.test(htmlClinica));
  const antigo = leadDe('moderna', 'dividida', 5, { projeto: (p) => { p.textos.final.texto = 'Escolha o dia e mande a mensagem pelo WhatsApp.'; } });
  const htmlAntigo = pagina.pagina(antigo, DEMO);
  check('chamada final: o texto do WhatsApp vira o padrão da odontologia; no oficial sem agenda, fica como estava',
    htmlAntigo.includes(padrao.finalTexto) && !/mande a mensagem pelo WhatsApp/.test(htmlAntigo) && /mande a mensagem pelo WhatsApp/.test(pagina.pagina(antigo, OFICIAL)));
}

// ─── 5b. Títulos por clínica, frases prontas, guia da IA e revisão ───────────
{
  const TX = require('../src/site/odontologia-textos');
  const rv = require('../src/site/revisao');
  // Cada frase fixa do repertório (e os títulos de exemplo) passa pelas regras: avaliação, horário, CFO e frases prontas
  const ruins = TX.todasAsFrases().filter(f => pj.regraQuebrada(f) || pj.regrasOdontoQuebradas(f).length || pj.chavoesOdonto(f).length || /garant|bem-vind|excelen/.test(semAcento(f)));
  check('repertório: toda frase fixa (seções, cartão de horários e títulos padrão) passa pelas regras, sem frase pronta', !ruins.length, ruins.join(' | '));

  // Título padrão (sem a IA): um por clínica, com o lugar e o nome do dentista; nada de frase pronta
  const LUGARES = [['Vila Mariana', 'São Paulo'], ['Centro', 'Curitiba'], ['Jardim Europa', 'Campinas'], ['Moema', 'São Paulo'], ['', 'Recife'], ['Savassi', 'Belo Horizonte'], ['', '']];
  const NOMES = ['Clínica Sorriso Leve', 'Odonto Bem Estar', 'Dra. Ana Lima', 'Dr. Paulo Reis', 'Consultório Dente de Leite', 'Doutora Carla Mendes | Implantes'];
  const titulos = LUGARES.flatMap(([bairro, cidade], i) => NOMES.map((nome, j) => ({ nome, bairro, cidade, t: TX.tituloPadrao({ chave: `lead-${i}-${j}`, nome, bairro, cidade }) })));
  const limpo = (t) => String(t || '').replace(/\*/g, '');
  const errados = titulos.filter(x => !x.t || limpo(x.t).length > pj.TITULO_ODONTO.maximo || !/\*[^*]+\*/.test(x.t) || pj.chavoesOdonto(x.t).length ||
    pj.regrasOdontoQuebradas(x.t).length || pj.regraQuebrada(limpo(x.t)));
  check(`título padrão: até ${pj.TITULO_ODONTO.maximo} letras, com destaque, sem frase pronta e sem quebrar as regras (${titulos.length} clínicas)`, !errados.length,
    errados.slice(0, 3).map(x => x.t).join(' | '));
  const semDado = titulos.filter(x => (x.bairro || x.cidade) && !/\b(na|no|nos|em) \p{Lu}/u.test(limpo(x.t)) && !(T.pessoaDe(x.nome) && x.t.includes(T.pessoaDe(x.nome).titulo)));
  check('título padrão: com bairro ou cidade, fala do lugar ou do dentista do nome da empresa', !semDado.length, semDado.slice(0, 3).map(x => `${x.nome}: ${x.t}`).join(' | '));
  const vizinhas = new Set(Array.from({ length: 12 }, (_, i) => TX.tituloPadrao({ chave: `vizinha-${i}`, nome: `Clínica ${i}`, bairro: 'Vila Mariana', cidade: 'São Paulo' })));
  const umaDra = { chave: 'a', nome: 'Dra. Ana Lima', bairro: 'Vila Mariana', cidade: 'São Paulo' };
  check('título padrão: varia entre clínicas do mesmo bairro e é sempre o mesmo para a mesma clínica', vizinhas.size >= 3 && TX.tituloPadrao(umaDra) === TX.tituloPadrao({ ...umaDra }),
    [...vizinhas].join(' | '));
  check('título padrão: o artigo do bairro ("na Vila", "no Jardim", "nos Jardins") e, sem artigo conhecido, a cidade',
    TX.lugarDe('Vila Mariana', 'São Paulo') === 'na Vila Mariana' && TX.lugarDe('Jardim Europa', 'Campinas') === 'no Jardim Europa' && TX.lugarDe('Jardins', 'São Paulo') === 'nos Jardins' &&
    TX.lugarDe('Centro', 'Curitiba') === 'no Centro de Curitiba' && TX.lugarDe('Funcionários', 'Belo Horizonte') === 'em Belo Horizonte' &&
    TX.lugarDe('', 'Rio de Janeiro') === 'no Rio de Janeiro' && TX.lugarDe('', '') === '');
  const pad = pj.projetoPadrao(fx.CLINICA, { totalFotos: 0 });
  check('projeto padrão da clínica: o título é o desta clínica (não mais o mesmo para todas) e passa na conferência',
    pad.textos.abertura.titulo === TX.tituloPadrao({ chave: fx.CLINICA.id, nome: fx.CLINICA.name, bairro: fx.CLINICA.bairro, cidade: fx.CLINICA.city }) &&
    !/sem pressa/.test(pad.textos.abertura.titulo) && !pj.conferir(pad, fx.CLINICA, { totalFotos: 0 }).problemas.length, pad.textos.abertura.titulo);

  // Frases prontas nos títulos: voltam para a IA (só na odontologia)
  const comChavao = copia(fx.PROJETO_CLINICA);
  comChavao.textos.abertura.titulo = 'Transforme seu *sorriso*';
  comChavao.textos.final.titulo = 'Seu sorriso em boas mãos';
  const pr1 = pj.conferir(comChavao, fx.CLINICA, { totalFotos: 0 }).problemas.join(' ');
  const pr0 = pj.conferir(copia(fx.PROJETO_CLINICA), fx.CLINICA, { totalFotos: 0 }).problemas.join(' ');
  check('conferência: título com frase pronta ("transforme seu sorriso", "em boas mãos") volta para a IA; o projeto de teste, não',
    /frase pronta/.test(pr1) && /transforme seu sorriso/.test(pr1) && /em boas mãos/.test(pr1) && !/frase pronta/.test(pr0), pr1.slice(0, 240));
  check('frases prontas: sem falso positivo em títulos com o lugar, o dentista ou o tratamento',
    ['Seu dentista na Vila Mariana', 'Consulta com a Dra. Ana, no Centro', 'Tudo começa com uma conversa', 'Implantes no Jardim Europa', 'Odontologia de família em Campinas',
      'Saúde bucal no Centro de Curitiba'].every(t => !pj.chavoesOdonto(t).length));
  const barb = copia(fx.PROJETO_BARBEARIA);
  barb.textos.abertura.titulo = 'Atendimento humanizado';
  check('frases prontas: só na odontologia (a conferência da barbearia não muda)', !/frase pronta/.test(pj.conferir(barb, fx.BARBEARIA, { totalFotos: 0 }).problemas.join(' ')));

  // Guia da IA: sem o exemplo que a IA copiava, com caminhos para um título próprio e as frases prontas proibidas
  const guia = pj.guiaDoNicho(fx.CLINICA);
  check('guia da IA: sem o título de exemplo, com 6 caminhos para um título próprio, as frases prontas proibidas e a imagem ilustrativa',
    !/Cuidado sem pressa, \*perto de você\*/.test(guia) && (guia.match(/^ {2}- (o lugar|a pessoa|o público|o primeiro passo|o tratamento em foco|a facilidade)\b/gm) || []).length === 6 &&
    /Frases prontas proibidas nos títulos: "transforme seu sorriso"/.test(guia) && /"cuidado sem pressa"/.test(guia) && /Escreva para quem adia o dentista/.test(guia) &&
    /imagem ilustrativa de um banco licenciado, sempre com o selo "Imagem ilustrativa"/.test(guia) && !/composição com a agenda e o nome do consultório/.test(guia));

  // Revisão da IA: o aviso das imagens ilustrativas, só na odontologia
  const pedidoRev = (lead) => rv.pedido(lead, pad, null, []).map(b => b.text || '').join('\n');
  check('revisão da IA: só na odontologia, o aviso de que a imagem ilustrativa é de propósito e conta contra no lugar do dentista, da equipe ou como resultado',
    /selo "Imagem ilustrativa"[^]*no lugar do dentista, da equipe ou da estrutura[^]*resultado de tratamento/.test(pedidoRev(fx.CLINICA)) && !/Imagem ilustrativa/.test(pedidoRev(fx.BARBEARIA)));
}

// ─── 5c. Imagens ilustrativas na página, categorias, dúvidas, título e o mesmo HTML ───
{
  const il = require('../src/site/ilustrativas');
  // Árvore mínima do HTML (só para o teste): cada elemento com a tag, as classes, o id, onde começa e termina e o pai
  const VAZIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const arvore = (html) => {
    const els = [];
    const pilha = [];
    const corpo = html.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
    const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    let m;
    while ((m = re.exec(corpo))) {
      const [tudo, fecha, bruta, attrs] = m;
      const tag = bruta.toLowerCase();
      if (fecha) {
        for (let i = pilha.length - 1; i >= 0; i--) if (pilha[i].tag === tag) { pilha[i].fim = m.index + tudo.length; pilha.length = i; break; }
        continue;
      }
      const attr = (n) => { const a = new RegExp(`\\s${n}="([^"]*)"`).exec(attrs); return a ? a[1] : null; };
      const el = { tag, cls: (attr('class') || '').split(/\s+/).filter(Boolean), id: attr('id'), attrs, ini: m.index, fim: m.index + tudo.length, pai: pilha[pilha.length - 1] || null };
      els.push(el);
      if (!VAZIOS.has(tag) && !/\/\s*$/.test(attrs)) pilha.push(el);
    }
    return { els, aberto: pilha.map(e => e.tag) };
  };
  const ancestrais = (el) => { const l = []; for (let p = el.pai; p; p = p.pai) l.push(p); return l; };
  const secao = (h, id) => (new RegExp(`<section[^>]*\\sid="${id}"[\\s\\S]*?</section>`).exec(h) || [''])[0];
  const nomeDe = (e) => (e.id ? `#${e.id}` : `${e.tag}.${e.cls.join('.')}`);

  const casos = [];
  for (const idt of Object.keys(IDT)) {
    casos.push([`${idt}/sem fotos`, leadDe(idt, 'tipografica', 0, { itens: idt === 'multidisciplinar' ? ITENS_MULTI : null }), DEMO, false]);
    casos.push([`${idt}/5 fotos`, leadDe(idt, 'dividida', 5), DEMO, false]);
    casos.push([`${idt}/oficial`, leadDe(idt, 'tipografica', 0), OFICIAL, false]);
    casos.push([`${idt}/dentista`, leadDe(idt, 'tipografica', 0, { nome: 'Dra. Marina Lopes' }), DEMO, true]);
  }
  const malFormado = [], contagem = [], semSelo = [], lugar = [], estetica = [], dentista = [], semDoBanco = [];
  let total = 0;
  for (const [rot, lead, opts, pessoa] of casos) {
    const h = pagina.pagina(lead, opts);
    const { els, aberto } = arvore(h);
    if (aberto.length) malFormado.push(`${rot}: ${aberto.join(' > ')}`);
    const imgs = els.filter(e => e.tag === 'img' && /\sdata-ilustrativa="/.test(e.attrs));
    const selos = els.filter(e => e.cls.includes('od-aviso-ilus'));
    total += imgs.length;
    if (!imgs.length) semDoBanco.push(rot);
    // Cada selo cobre as imagens da sua moldura: "Imagem ilustrativa" uma só; "Imagens ilustrativas" (a colagem), duas ou mais
    for (const x of selos) {
      const txt = h.slice(x.ini, x.fim).replace(/<[^>]+>/g, '').trim();
      const dentro = imgs.filter(i => x.pai && i.ini > x.pai.ini && i.fim <= x.pai.fim).length;
      if (!(txt === 'Imagem ilustrativa' ? dentro === 1 : txt === 'Imagens ilustrativas' && dentro >= 2)) contagem.push(`${rot}: "${txt}" com ${dentro} imagens em ${nomeDe(x.pai || {})}`);
    }
    for (const img of imgs) {
      const id = /data-ilustrativa="([^"]+)"/.exec(img.attrs)[1];
      const anc = ancestrais(img);
      // O selo fica na mesma moldura (num dos 3 elementos em volta da imagem)
      if (!anc.slice(0, 3).some(a => selos.some(x => x.ini > a.ini && x.fim <= a.fim))) semSelo.push(`${rot}: ${id}`);
      const proibido = anc.find(a => ['equipe', 'estrutura'].includes(a.id) || a.cls.some(k => ['od-prof', 'od-rt', 'od-membro', 'foto', 'galeria'].includes(k)) || (pessoa && a.id === 'sobre'));
      if (proibido) lugar.push(`${rot}: ${id} em ${nomeDe(proibido)}`);
      const grupo = anc.find(a => /\sdata-cat="/.test(a.attrs));
      if (grupo && /\sdata-cat="Estética"/.test(grupo.attrs) && (il.foto(id) || {}).pessoas !== 'nenhuma') estetica.push(`${rot}: ${id} (${(il.foto(id) || {}).pessoas})`);
      if (pessoa && String((il.foto(id) || {}).pessoas).startsWith('profissional')) dentista.push(`${rot}: ${id}`);
    }
  }
  check('páginas da conferência: o HTML fecha todos os elementos (28 páginas)', !malFormado.length, malFormado.slice(0, 3).join(' | '));
  check(`imagens ilustrativas: toda página sem foto boa as usa, e cada selo cobre a sua moldura ("Imagem ilustrativa" uma imagem, "Imagens ilustrativas" a colagem) (${total} imagens)`,
    !semDoBanco.filter(r => !/5 fotos/.test(r)).length && !contagem.length && total > 100, [...semDoBanco, ...contagem].slice(0, 3).join(' | '));
  check('imagens ilustrativas: o selo fica na mesma moldura da imagem', !semSelo.length, semSelo.slice(0, 3).join(' | '));
  check('imagens ilustrativas: nunca na equipe, na estrutura, no bloco do profissional ou do responsável técnico, na galeria nem no "Sobre" da dentista',
    !lugar.length, lugar.slice(0, 3).join(' | '));
  check('imagens ilustrativas: nos tratamentos de estética, só objetos (nada que pareça resultado)', !estetica.length, estetica.slice(0, 3).join(' | '));
  check('imagens ilustrativas: com o nome de uma dentista na empresa, nenhuma mostra um profissional', !dentista.length, dentista.slice(0, 3).join(' | '));

  // Categorias da vitrine: com 5 tratamentos ou mais, em 2 grupos ou mais (2 deles com 2 ou mais), "Todos" e um botão por grupo
  const catDe = (lead) => secao(pagina.pagina(lead, DEMO), 'catalogo');
  const cat = catDe(leadDe('multidisciplinar', 'tipografica', 0, { itens: ITENS_MULTI }));
  const botoes = [...cat.matchAll(/<button type="button" class="filtro-btn" aria-pressed="(true|false)" data-cat="([^"]*)">/g)].map(m => m[2]);
  const dosItens = [...cat.matchAll(/<(?:li|article) class="od-trat[^"]*"[^>]*\sdata-cat="([^"]*)"/g)].map(m => m[1]);
  check('categorias: "Todos" (já marcado) e um botão por grupo; cada tratamento no grupo dele',
    botoes[0] === '*' && /aria-pressed="true" data-cat="\*">Todos</.test(cat) && dosItens.length === ITENS_MULTI.length &&
    botoes.length === new Set(dosItens).size + 1 && dosItens.every(g => botoes.includes(g)) && botoes.slice(1).every(g => dosItens.includes(g)), `${botoes.join(',')} / ${dosItens.join(',')}`);
  const poucos = catDe(leadDe('moderna', 'tipografica', 0, { itens: ITENS_MULTI.slice(0, 3) }));
  check('categorias: com poucos tratamentos, sem os botões (a vitrine mostra tudo)', /class="od-trat/.test(poucos) && !/filtro-btn/.test(poucos));
  const idts = Object.keys(IDT).filter(idt => /filtro-btn/.test(catDe(leadDe(idt, 'tipografica', 0, { itens: ITENS_MULTI }))));
  check('categorias: em todas as 7 identidades', idts.length === 7, idts.join(','));

  // Dúvidas: uma lista só, com as perguntas do site e a primeira aberta
  const hClin = pagina.pagina(leadDe('moderna', 'tipografica', 0), DEMO);
  const duv = secao(hClin, 'duvidas');
  check('dúvidas: uma lista só (.faq), cada pergunta com a resposta, a primeira aberta e "Ficou com outra dúvida?" ao lado',
    (duv.match(/class="faq"/g) || []).length === 1 && (duv.match(/<details/g) || []).length === (duv.match(/class="faq-resp"/g) || []).length &&
    (duv.match(/<details/g) || []).length >= 2 && /<details class="rv" open>/.test(duv) && /Ficou com outra dúvida\?/.test(duv) && (hClin.match(/class="faq"/g) || []).length === 1);

  // Título da abertura: palavra por palavra (para a entrada suave), com o destaque em <em> e o texto inteiro igual ao do projeto
  const ruinsTit = [];
  for (const [rot, lead, opts] of casos) {
    const h = pagina.pagina(lead, opts);
    const h1 = (/<h1 id="hero-tit" class="([^"]*)">([\s\S]*?)<\/h1>/.exec(h) || []);
    const projeto = lead.previa.projeto.textos.abertura.titulo;
    const palavras = [...String(h1[2] || '').matchAll(/<span class="od-p od-w(\d+)">([^<]*)<\/span>/g)];
    const texto = String(h1[2] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const destaque = ((/\*([^*]+)\*/.exec(projeto) || [])[1] || '').trim();
    const em = String(h1[2] || '').match(/<em>([\s\S]*?)<\/em>/);
    const ok = /\bod-palavras\b/.test(h1[1] || '') && palavras.length === texto.split(' ').length && palavras.every((p, i) => Number(p[1]) === i + 1) &&
      texto === projeto.replace(/\*/g, '').replace(/\s+/g, ' ').trim() && (!destaque || (em && em[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() === destaque));
    if (!ok) ruinsTit.push(`${rot}: ${texto} | ${projeto}`);
  }
  check('título da abertura: uma palavra por vez (od-w1, od-w2…), o destaque em <em> e o mesmo texto do projeto', !ruinsTit.length, ruinsTit.slice(0, 2).join(' || '));

  // O texto visível inteiro (sem as tags, com as palavras do título juntas) passa pelas regras
  const ruinsTexto = [];
  for (const [rot, lead, opts] of casos) {
    const h = pagina.pagina(lead, opts).replace(/<p class="od-nota[\s\S]*?<\/p>/g, '');
    const texto = h.replace(/<script[\s\S]*?<\/script>|<svg[\s\S]*?<\/svg>|<head>[\s\S]*?<\/head>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
    const regra = pj.regraQuebrada(texto, { horario: false });
    if (regra) ruinsTexto.push(`${rot}: ${regra}`);
    const t = semAcento(texto);
    const cfo = [/\bgarantid/, /\bsem dor\b|\bindolor/, /\bespecialista/, /\bantes e depois\b/, /\bgratis\b/, /r\$\s?\d/, /\d\s?%/, /\banos de experiencia\b/].filter(re => re.test(t));
    if (cfo.length) ruinsTexto.push(`${rot}: ${cfo.join(' ')}`);
  }
  check('textos: o texto visível inteiro, com as palavras do título juntas, também passa pelas regras', !ruinsTexto.length, ruinsTexto.slice(0, 3).join(' | '));

  // O mesmo consultório monta sempre a mesma página (demonstração e oficial)
  const iguais = casos.filter((x, i) => i % 3 === 0).every(([, lead, opts]) => pagina.pagina(lead, opts) === pagina.pagina(copia(lead), opts));
  check('o mesmo consultório monta sempre o mesmo HTML (fotos, composição, título e ordem das seções)', iguais);
}

// ─── 5d. Estrutura própria: guia da IA, conferência, projeto padrão e resumos ───
{
  const E = require('../src/site/odontologia-estrutura');
  const guia = pj.guiaDoNicho(fx.CLINICA);
  const semDesenho = Object.entries(E.CATALOGO).filter(([, mods]) => mods.length > 1).flatMap(([tipo, mods]) => mods.filter(m => !guia.includes(`"${m}"`)).map(m => `${tipo}:${m}`));
  check('guia da IA: a estrutura do site com todas as seções e todos os desenhos do catálogo da odontologia, como escolher e a ordem',
    /Estrutura do site \(campo secoes\)/.test(guia) && Object.keys(E.CATALOGO).every(t => guia.includes(`${t} (`) || guia.includes(` ${t}`)) && !semDesenho.length &&
    /muitas áreas de tratamento → tratamentos em "abas"/.test(guia) && /passos e formulario não aparecem neste site/.test(guia), semDesenho.join(', '));

  // A IA pede a estrutura com os nomes da odontologia: ficam na ordem dela; nome fora do catálogo sai; sem cobrar os textos
  // que a odontologia não mostra (formulário e passos)
  const p = copia(fx.PROJETO_CLINICA);
  p.secoes = [{ tipo: 'topo', variante: 'arco' }, { tipo: 'momentos', variante: 'lista' }, { tipo: 'tratamentos', variante: 'abas' }, { tipo: 'vitrine', variante: 'x' },
    { tipo: 'clinica', variante: 'manifesto' }, { tipo: 'faixa_agenda', variante: '' }, { tipo: 'agende', variante: '' }, { tipo: 'localizacao', variante: '' }, { tipo: 'final', variante: 'cartao' }];
  p.textos.formulario = { rotulo: '', titulo: '', texto: '', botao: '' };
  p.textos.passos = { rotulo: '', titulo: '', itens: [] };
  const r = pj.conferir(p, fx.CLINICA, { totalFotos: 5 });
  check('conferência: a estrutura pedida fica com os nomes e desenhos da odontologia, na ordem da IA (o nome fora do catálogo sai)',
    r.projeto.secoes.map(s => `${s.tipo}:${s.variante}`).join(' > ') === 'topo:arco > momentos:lista > tratamentos:abas > clinica:manifesto > faixa_agenda: > agende: > localizacao: > final:cartao',
    r.projeto.secoes.map(s => `${s.tipo}:${s.variante}`).join(' > '));
  check('conferência: sem cobrar o formulário e os passos (a odontologia não mostra) e sem problemas', !r.problemas.length, r.problemas.join(' | '));
  const pz = copia(fx.PROJETO_PIZZARIA);
  pz.textos.formulario = { rotulo: '', titulo: '', texto: '', botao: '' };
  check('conferência: os outros nichos continuam cobrando o formulário', /formulario\.titulo/.test(pj.conferir(pz, fx.PIZZARIA, { totalFotos: 0 }).problemas.join(' ')));

  // Projeto padrão: sem pedido de estrutura (o montador escolhe pelos dados) e a identidade pelos dados da clínica
  const pad = pj.projetoPadrao(fx.CLINICA, { totalFotos: 0 });
  const com = (extra) => pj.visualPadrao({ ...copia(fx.CLINICA), ...extra });
  const visuais = [
    ['infantil', { name: 'OdontoKids Centro' }], ['infantil', { name: 'Clínica Alfa', category: 'Odontopediatra' }], ['altopadrao', { name: 'Clínica Alfa', priceLevel: '$$$$' }],
    ['altopadrao', { name: 'Prime Odontologia' }], ['especializada', { name: 'Clínica Alfa', category: 'Ortodontista' }], ['especializada', { name: 'Implantes Beta' }],
    ['multidisciplinar', { name: 'Odonto Integrada Gama' }], ['sofisticada', { name: 'Studio de Lentes e Facetas' }],
    ['familiar', { name: 'Clínica Alfa', services: [{ label: 'Bom para crianças', value: true }] }]
  ].map(([quer, extra]) => [quer, com(extra)]);
  const errados = visuais.filter(([quer, v]) => v.nome !== quer).map(([quer, v]) => `${quer} → ${v.nome}`);
  const ESTILOS = { sofisticada: ['sofisticado'], moderna: ['contemporaneo', 'clinico'], familiar: ['acolhedor', 'editorial'], especializada: ['classico', 'clinico'], multidisciplinar: ['contemporaneo', 'clinico'], altopadrao: ['sofisticado'], infantil: ['infantil'] };
  check('projeto padrão: sem pedido de estrutura (o montador escolhe pelos dados da clínica)', Array.isArray(pad.secoes) && pad.secoes.length === 0);
  check('projeto padrão: a identidade sai dos dados da clínica (nome, categoria, faixa de preço, "Bom para crianças"), com as fontes dela, e a clínica é sempre a mesma',
    !errados.length && visuais.every(([, v]) => ESTILOS[v.nome].includes(v.fontes) && (v.nome === 'altopadrao') === (v.cantos === 'retos')) &&
    od.identidadeDe(pad.direcao, fx.CLINICA) === pj.visualPadrao(fx.CLINICA).nome && JSON.stringify(pj.visualPadrao(fx.CLINICA)) === JSON.stringify(pj.visualPadrao(copia(fx.CLINICA))), errados.join('; '));

  // Combinação (a IA vê a estrutura dos últimos sites), o pedido da melhoria e o resumo do que o site tem
  const lead = leadDe('moderna', 'dividida', 5);
  const arte = od.estruturaDaClinica(lead);
  const comArte = { ...lead.previa.projeto, arte };
  const comb = pj.combinacao(comArte, lead);
  check('combinação: com a estrutura própria, a linha mostra a estrutura que a página tem (e sem ela, a de sempre)',
    comb.startsWith('identidade moderna, fontes clinico, paleta oceano, estrutura: abertura ') && comb.includes(` · ordem ${E.resumo(arte).split(' · ordem ')[1]}`) &&
    / seções tratamentos:/.test(pj.combinacao(lead.previa.projeto, lead)), comb);
  const ped = pj.pedido(lead, { anterior: comArte, problemas: ['Melhore a abertura.'] });
  check('melhoria: o projeto anterior vai sem a estrutura montada (ela vai resumida numa linha)', !/"arte"/.test(ped) && ped.includes(`Estrutura que o sistema montou com esse projeto: ${E.resumo(arte)}.`));
  check('pedido: as estruturas dos últimos sites, com o pedido de uma diferente', /monte uma estrutura diferente de todas elas/.test(pj.pedido(lead, { recentes: [comb] })) &&
    /evite repetir a mesma combinação de fontes, paleta e abertura/.test(pj.pedido(fx.PIZZARIA, { recentes: ['x'] })));
  const temEstrutura = arte.secoes.some(s => s.tipo === 'estrutura');
  const semEstrutura = { ...arte, secoes: arte.secoes.filter(s => s.tipo !== 'estrutura') };
  check('recursos: a galeria de fotos só quando a estrutura do site tem a seção de fotos do consultório',
    temEstrutura && /galeria de fotos/.test(pj.recursos(comArte, lead)) && !/galeria de fotos/.test(pj.recursos({ ...comArte, arte: semEstrutura }, lead)), String(temEstrutura));
}

// ─── 5e. Medições da odontologia no navegador: o cálculo (src/site/qa-odontologia.js) e a revisão ───
{
  const QO = require('../src/site/qa-odontologia');
  const revisao = require('../src/site/revisao');
  const tela = { largura: 1440, altura: 900, movel: false };
  const sec = (rotulo, t, b, fundo) => ({ rotulo, t, b, fundo });
  const linhas = (t, b, l = 300, r = 1140, passo = 40) => { const x = []; for (let y = t; y + 24 <= b; y += passo) x.push({ t: y, b: y + 24, l, r, tipo: 'texto' }); return x; };
  const base = (extra = {}) => ({
    vw: 1440, altura: 900, alturaPagina: 5000, main: { t: 0, b: 5000 },
    secoes: [sec('topo:dividida', 0, 900, 'a'), sec('tratamentos:lista', 900, 2000, 'b'), sec('clinica:manifesto', 2000, 3200, 'a'), sec('momentos:lista', 3200, 4200, 'b'), sec('final:cartao', 4200, 5000, 'c')],
    itens: [...linhas(80, 900), ...linhas(980, 1960), ...linhas(2060, 2100), ...linhas(2600, 3160), ...linhas(3240, 4160), ...linhas(4240, 4960)],
    fotos: [{ t: 0, b: 900, l: 720, r: 1440, secao: 'topo:dividida' }, { t: 4200, b: 5000, l: 0, r: 1440, secao: 'final:cartao' }],
    convites: [{ t: 700, b: 760, l: 300, r: 500, btn: true, secao: 'topo:dividida' }, { t: 4600, b: 4660, l: 300, r: 500, btn: true, secao: 'final:cartao' }],
    esticadas: [{ res: 0.5, secao: 'final:cartao', topo: false }],
    textos: [{ fs: 17, chars: 300, linhas: 5, secao: 'clinica:manifesto', cls: 'od-texto' }],
    a11y: { semAlt: ['x.jpg'], nSemAlt: 1, semNome: [], nSemNome: 0, repetidos: [], nRepetidos: 0, h1: 1, pulos: [] },
    ...extra
  });
  const m = QO.analisar(base(), tela);
  check('medições: o espaço vazio sai com a seção onde está (a clínica, 516 px)', m.vazios[0] && m.vazios[0].altura === 516 && m.vazios[0].secoes[0] === 'clinica:manifesto', JSON.stringify(m.vazios[0]));
  check('medições: o maior trecho sem foto (900 → 4200 px = 3,67 telas) com as seções dele',
    m.semFoto.maior && m.semFoto.maior.telas === 3.67 && ['tratamentos:lista', 'clinica:manifesto', 'momentos:lista'].every(s => m.semFoto.maior.secoes.includes(s)) && m.semFoto.seguidas === 3,
    JSON.stringify(m.semFoto));
  check('medições: a distância entre os convites para agendar (760 → 4600 px) e o botão na primeira dobra',
    m.convites.maior && m.convites.maior.telas === 4.27 && m.convites.dobra === true, JSON.stringify(m.convites));
  const a = QO.avaliar({ 1440: m });
  const tipos = a.problemas.map(p => p.tipo);
  const teto = (c) => Math.min(...a.tetos.filter(t => t.criterio === c).map(t => t.nota));
  check('avaliação: vazio, trecho sem foto, convites longe, foto esticada e imagem sem texto alternativo viram problemas',
    ['vazio', 'sem_foto', 'convites', 'esticada', 'acessibilidade'].every(t => tipos.includes(t)) && a.problemas.find(p => p.tipo === 'esticada').secao === 'final:cartao', tipos.join(','));
  check('avaliação: os tetos (fluidez 7, impacto e identidade 8, potencial comercial 8, funcionalidades 8)',
    teto('fluidez') === 7 && teto('impacto') === 8 && teto('identidade') === 8 && teto('comercial') === 8 && teto('funcionalidades') === 8, JSON.stringify(a.tetos));
  check('avaliação: cada problema com o texto e a seção', a.problemas.every(p => p.texto && 'secao' in p && Array.isArray(p.secoes)) && /Espaço vazio de 516 px no computador \(clinica:manifesto/.test(a.problemas.find(p => p.tipo === 'vazio').texto));
  // Seções seguidas com o mesmo fundo contam como um trecho só; com fundos diferentes, o espaço se divide
  const junto = base({ secoes: [sec('a', 0, 1000, 'x'), sec('b', 1000, 2000, 'x')], main: { t: 0, b: 2000 }, itens: [...linhas(0, 800), ...linhas(1150, 2000)] });
  const separado = base({ secoes: [sec('a', 0, 1000, 'x'), sec('b', 1000, 2000, 'y')], main: { t: 0, b: 2000 }, itens: [...linhas(0, 800), ...linhas(1150, 2000)] });
  const vj = QO.analisar(junto, tela).vazios[0];
  const vs = QO.analisar(separado, tela).vazios[0];
  const vs2 = QO.analisar(separado, tela).vazios[1];
  check('medições: mesmo fundo junta o espaço entre seções (366 px, nas duas); fundos diferentes dividem (216 e 150 px)',
    vj && vj.altura === 366 && vj.secoes.includes('a') && vj.secoes.includes('b') && vs && vs.altura === 216 && vs2 && vs2.altura === 150, `${JSON.stringify(vj)} ${JSON.stringify(vs)}`);
  // Laterais vazias (computador): conteúdo em 35% da largura por 600 px; com 49%, não
  const estreito = base({ secoes: [sec('clinica:manifesto', 0, 1000, 'x')], main: { t: 0, b: 1000 }, itens: [...linhas(0, 300), ...linhas(300, 900, 470, 970), ...linhas(900, 1000)] });
  const largo = base({ secoes: [sec('clinica:manifesto', 0, 1000, 'x')], main: { t: 0, b: 1000 }, itens: [...linhas(0, 300), ...linhas(300, 900, 370, 1076), ...linhas(900, 1000)] });
  const le = QO.analisar(estreito, tela).laterais[0];
  check('medições: laterais vazias no computador (o conteúdo em 35% da largura por 600 px), com a seção; com 49%, não',
    le && le.altura >= 550 && le.secoes[0] === 'clinica:manifesto' && !QO.analisar(largo, tela).laterais.length && !QO.analisar(estreito, { largura: 360, altura: 780, movel: true }).laterais.length,
    JSON.stringify(le));
  // Sem convites, sem conta de distância; sem botão na primeira dobra, aviso de potencial comercial
  const semDobra = QO.avaliar({ 360: QO.analisar(base({ vw: 360, convites: [{ t: 1500, b: 1560, l: 0, r: 300, btn: true, secao: 'tratamentos:lista' }] }), { largura: 360, altura: 780, movel: true }) });
  check('avaliação: sem botão de agendar na primeira dobra do celular → potencial comercial até 8',
    semDobra.problemas.some(p => p.tipo === 'dobra' && p.largura === 360) && semDobra.tetos.some(t => t.criterio === 'comercial' && t.nota === 8));
  // Só aviso: texto pequeno, linha longa, títulos e foco
  const av = QO.avaliar({ 1440: { ...QO.analisar(base({ esticadas: [], a11y: { nSemAlt: 0, nSemNome: 0, nRepetidos: 0, h1: 2, pulos: ['h2 → h4'] }, textos: [{ fs: 13, chars: 600, linhas: 4, secao: 'momentos:lista', cls: 'od-nota' }] }), tela), foco: { testados: 4, comFoco: 3, sem: ['a.logo'] } } });
  check('avaliação: texto pequeno, linha longa (150 letras), dois h1, nível pulado e foco pouco visível são só avisos',
    av.avisos.length === 5 && !av.problemas.some(p => ['acessibilidade', 'esticada'].includes(p.tipo)) && !av.tetos.some(t => t.criterio === 'funcionalidades'), JSON.stringify(av.avisos));
  // Os limites nunca são mais exigentes que o padrão de qualidade
  const L = QO.ajustar({ 1440: m });
  check('padrão de qualidade: o que o padrão não cumpre vira o limite (com folga), e ele passa sem problema',
    L.vazio.computador === 542 && L.semFoto.computador === 3.86 && L.convites.computador === 4.49 && L.esticada < 0.5 &&
    !QO.avaliar({ 1440: m }, L).problemas.filter(p => p.tipo !== 'acessibilidade').length, JSON.stringify(L));
  check('padrão de qualidade: um padrão melhor que os limites não deixa os limites mais exigentes',
    JSON.stringify(QO.ajustar({ 1440: QO.analisar(base({ itens: linhas(0, 5000), fotos: [{ t: 0, b: 5000, l: 0, r: 1440 }], convites: [], esticadas: [] }), tela) })) === JSON.stringify(QO.LIMITES) &&
    JSON.stringify(QO.ajustar(null)) === JSON.stringify(QO.LIMITES));
  const comp = QO.compacto({ medidas: { 360: QO.analisar(base({ vw: 360 }), { largura: 360, altura: 780, movel: true }), 1440: m }, problemas: a.problemas, erro: '' });
  check('o que fica guardado na prévia: os problemas e os números principais por largura',
    comp.problemas.length === a.problemas.length && comp.medidas[1440].vazio === 516 && comp.medidas[1440].lateral === 0 && !('lateral' in comp.medidas[360]) && comp.medidas[1440].esticadas === 1 && !('erro' in comp),
    JSON.stringify(comp.medidas));
  // Revisão: a linha das medições e a página inteira legível (o celular em folhas e o computador em partes)
  const qaBase = { disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, medidas: {}, interacoes: {} };
  check('revisão: as medições da odontologia entram nas medições (sem elas, o texto de sempre)',
    revisao.resumoDaConferencia({ ...qaBase, odonto: { medidas: { 1440: m } } }).includes('1440 px (odontologia): maior espaço vazio 516 px') &&
    revisao.resumoDaConferencia({ ...qaBase, odonto: { medidas: {} } }) === revisao.resumoDaConferencia(qaBase));
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'capturas-'));
  for (const n of ['celular-topo', 'celular-pagina', 'computador-topo', 'computador-pagina']) fs.writeFileSync(path.join(pasta, `${n}.jpg`), n);
  const antes = revisao.capturasParaIA(pasta).map(c => c.arquivo);
  for (const n of ['celular-folha-1', 'celular-folha-2', 'computador-parte-1', 'computador-parte-2', 'computador-parte-3']) fs.writeFileSync(path.join(pasta, `${n}.jpg`), n);
  const depois = revisao.capturasParaIA(pasta);
  check('revisão: sem a página inteira legível, as 4 capturas de sempre; com ela, as folhas e as partes no lugar das reduzidas',
    antes.join() === 'celular-topo.jpg,celular-pagina.jpg,computador-topo.jpg,computador-pagina.jpg' &&
    depois.map(c => c.arquivo).join() === 'celular-topo.jpg,celular-folha-1.jpg,celular-folha-2.jpg,computador-topo.jpg,computador-parte-1.jpg,computador-parte-2.jpg,computador-parte-3.jpg' &&
    /folha 2 de 2/.test(depois[2].legenda) && /parte 3 de 3/.test(depois[6].legenda) && depois[1].base64 === Buffer.from('celular-folha-1').toString('base64'),
    depois.map(c => c.legenda).join(' | '));
  fs.rmSync(pasta, { recursive: true, force: true });
}

// ─── 6. Agendamento, localização e mapa ──────────────────────────────────────
{
  const agende = (htmlClinica.match(/<section class="secao od-agende[\s\S]*?<\/section>/) || [''])[0];
  check('agende: "Sua primeira consulta" com os 3 passos, o agendar e o "Consultar meu agendamento"',
    /Sua primeira consulta/.test(agende) && (agende.match(/<li><span class="od-passo-n"/g) || []).length === 3 &&
    agende.includes(`href="/p/${slug}/agendar#consultar"`) && /Horários de exemplo/.test(agende));
  check('agende: a clínica de exemplo tem atendimentos confirmados na hora e pelo consultório, e o texto diz isso',
    /Alguns atendimentos são confirmados na hora; outros, depois que o consultório confirma\./.test(agende));
  const local = (htmlClinica.match(/<section class="secao od-local[\s\S]*?<\/section>/) || [''])[0];
  check('localização: endereço, a única tabela de horário, WhatsApp para dúvidas, Google Maps e Waze',
    /Avenida do Contorno, 5000/.test(local) && /<table class="horarios">/.test(local) && /href="https:\/\/waze\.com\/ul\?q=/.test(local) && /Google Maps<\/a>/.test(local));
  check('mapa: o do Google só carrega no clique (nenhum iframe na página); no lugar, o mapa ilustrado e o "Ver mapa"',
    !/<iframe/i.test(htmlClinica) && /<div class="mapa od-mapa rv" id="mapa" data-src="https:\/\/www\.google\.com\/maps\?q=/.test(local) &&
    /<svg class="od-mapa-svg" viewBox="0 0 640 420" preserveAspectRatio="none" aria-hidden="true"/.test(local) && /id="mapa-carregar"[^>]*>[\s\S]*?Ver mapa/.test(local));
  // O desenho do mapa fica dentro da caixa (nada sai pelas bordas no celular)
  const svg = (local.match(/<svg class="od-mapa-svg"[\s\S]*?<\/svg>/) || [''])[0];
  const numeros = [...svg.replace(/<svg[^>]*>/, '').matchAll(/(?:x|y|width|height)="(-?\d+)"|[MHVLC ](-?\d+)/g)].map(m => Number(m[1] || m[2]));
  check('mapa: o desenho fica dentro da caixa (0–640 × 0–420)', numeros.length > 20 && numeros.every(n => n >= 0 && n <= 640), numeros.filter(n => n < 0 || n > 640).join(', '));
  const outro = pagina.pagina(leadDe('moderna', 'dividida', 5, { nome: 'Consultório Bem Viver' }), DEMO);
  const svg2 = (outro.match(/<svg class="od-mapa-svg"[\s\S]*?<\/svg>/) || [''])[0];
  check('mapa: o desenho muda de um consultório para outro (e é o mesmo a cada vez)', svg2 && svg2 !== svg && svg === (pagina.pagina(clinica, DEMO).match(/<svg class="od-mapa-svg"[\s\S]*?<\/svg>/) || [''])[0]);
  check('barra do celular: só o agendar (o WhatsApp fica em Dúvidas e Contato)',
    /<div class="barra-agendar" id="barra-agendar"><a class="btn btn-cor" href="\/p\/[^"]+\/agendar">/.test(htmlClinica) && !/class="flutuante|class="wa-flutuante/.test(htmlClinica));
}

// ─── 7. Selo "Aberto agora" (o script do navegador, com o relógio parado) ─────
{
  const CODIGO = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'odontologia-navegador.js'), 'utf8');
  const aberto = (htmlClinica.match(/data-funcionamento="([^"]*)" data-fuso="([^"]*)" data-feriados="([^"]*)"/) || []);
  const FAIXAS = JSON.parse(atributo(aberto[1]));
  const FERIADOS = aberto[3].split(',');
  function selo(quando, { faixas = FAIXAS, feriados = FERIADOS, fuso = 'America/Sao_Paulo' } = {}) {
    const span = { textContent: '' };
    const classes = new Set();
    const el = {
      hidden: true,
      getAttribute: (n) => ({ 'data-funcionamento': JSON.stringify(faixas), 'data-feriados': feriados.join(','), 'data-fuso': fuso })[n],
      querySelector: () => span,
      classList: { add: (x) => classes.add(x) }
    };
    const raiz = new Set();
    const doc = { documentElement: { classList: { add: (x) => raiz.add(x) } }, querySelectorAll: (sel) => (sel === '[data-funcionamento]' ? [el] : []) };
    const FIXO = new Date(quando).getTime();
    class Relogio extends Date { constructor(...a) { if (a.length) super(...a); else super(FIXO); } static now() { return FIXO; } }
    vm.runInNewContext(CODIGO, { document: doc, Date: Relogio, Intl });
    return { texto: el.hidden ? null : span.textContent, agora: classes.has('agora'), odJs: raiz.has('od-js') };
  }
  const casos = [
    ['2026-12-03T10:20:00-03:00', 'Aberto agora · até 18h', true],
    ['2026-12-03T07:00:00-03:00', 'Fechado agora · abre às 8h'],
    ['2026-12-03T19:00:00-03:00', 'Fechado agora · abre amanhã às 8h'],
    ['2026-12-04T19:00:00-03:00', 'Fechado agora · abre segunda às 8h'],
    ['2026-12-05T11:00:00-03:00', 'Fechado agora · abre segunda às 8h'],
    ['2026-12-25T10:00:00-03:00', null], // Natal: o selo não aparece
    ['2026-12-24T19:00:00-03:00', 'Fechado agora · abre segunda às 8h'], // pula o feriado
    ['2026-12-07T12:30:00-03:00', 'Fechado agora · abre às 14h', false, { faixas: { 1: [[480, 720], [840, 1080]] } }],
    ['2026-12-07T20:00:00-03:00', 'Aberto agora · até meia-noite', true, { faixas: { 1: [[1080, 1440]] } }],
    ['2026-12-03T11:30:00-03:00', 'Fechado agora · abre às 11h', false, { faixas: { 4: [[660, 1080]] }, fuso: 'America/Manaus' }] // 10h30 em Manaus
  ];
  const errados = casos.map(([q, quer, agora = false, o]) => [q, quer, agora, selo(q, o)]).filter(([, quer, agora, r]) => r.texto !== quer || r.agora !== agora);
  check('selo: aberto até o fim da faixa, fechado com a próxima abertura (hoje, amanhã ou o dia), pulando feriados, no fuso do consultório',
    !errados.length, errados.map(([q, quer, , r]) => `${q}: "${r.texto}" (devia ser "${quer}")`).join('; '));
  check('script: marca a página com od-js (os botões "Saiba mais" só aparecem com ele)', selo('2026-12-03T10:20:00-03:00').odJs);
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'odontologia.css'), 'utf8');
  check('sem o script: "Saiba mais" escondido e selo escondido (o resto da página funciona)',
    /\.od \.od-saiba \{[^}]*display: none/.test(css) && /\.od\.od-js \.od-saiba \{ display: inline-flex; \}/.test(css) && /<li class="od-aberto" hidden /.test(htmlClinica));
}

// ─── 8. CSS e arquivos ───────────────────────────────────────────────────────
{
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'odontologia.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const keyframes = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  const semKf = css.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const fora = [];
  for (const m of semKf.matchAll(/([^{};]+)\{/g)) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith('@')) continue;
    for (const s of sel.split(',').map(x => x.trim())) if (!/^(html)?(\.js)?\.od([.:\s[]|$)/.test(s)) fora.push(s);
  }
  check('CSS: toda regra vale só dentro do site da odontologia (.od), sem mexer nos outros nichos', !fora.length, fora.slice(0, 5).join(' | '));
  check('CSS: as animações têm nome próprio (od-...)', keyframes.length >= 3 && keyframes.every(k => k.startsWith('od-')), keyframes.join(', '));
  check('CSS: com "reduzir movimento", as animações e transições param', /@media \(prefers-reduced-motion: reduce\)/.test(css));
  check('pacotes: odontologia.css e odontologia.js servidos pelo sistema, com o número de versão',
    paginas.PACOTES['odontologia.css'] && paginas.PACOTES['odontologia.js'] && /odontologia\.css\?v=[0-9a-f]+/.test(htmlClinica) && /odontologia\.js\?v=[0-9a-f]+/.test(htmlClinica) &&
    paginas.pacote('odontologia.js').conteudo.toString().includes('od-js'));
}

// ─── 9. Exportação (.zip) ────────────────────────────────────────────────────
(async () => {
  const contas = require('../src/agenda/contas');
  const lead = leadDe('familiar', 'dividida', 5, { nome: 'Odontologia Bem Viver', extra: { mobile: true, phone: '(31) 99876-5432' } });
  // Sem a versão oficial (com o responsável técnico e o CRO), o .zip do consultório não sai
  let recusa = null;
  try { await exportar.exportar(lead, { agora: AGORA }); } catch (e) { recusa = e; }
  check('.zip: sem a versão oficial com o responsável técnico e o CRO, não sai (409, dizendo o que fazer)',
    recusa && recusa.status === 409 && /responsável técnico/.test(recusa.message) && /CRO/.test(recusa.message), recusa && recusa.message);
  // Dados fictícios do responsável técnico (só para o teste)
  const rt = { responsavel: 'Helena Prado Costa', cro: 'mg 23456', formacao: 'Graduação em Odontologia', especialidades: 'Ortodontia' };
  const x = await contas.consultorios.ativar(lead, { agora: AGORA, consultorio: rt });
  lead.oficial = { codigo: x.conta.codigo, ativadaEm: x.conta.criadaEm };
  check('.zip: a versão oficial do consultório fica na pasta própria (consultorios), com o CRO arrumado',
    fs.existsSync(path.join(process.env.DATA_DIR, 'consultorios', x.conta.codigo, 'conta.json')) && x.conta.consultorio.cro === 'CRO-MG 23456' &&
    !fs.existsSync(path.join(process.env.DATA_DIR, 'barbearias', x.conta.codigo)));
  const { arquivos, zip } = await exportar.exportar(lead, { agora: AGORA });
  const zs = zip.toString('utf8'); // index.html e LEIA-ME vão sem compressão no .zip
  const indexZip = zs.slice(zs.indexOf('<!doctype html>'), zs.indexOf('</html>') + 7);
  check('.zip: leva o odontologia.css e o odontologia.js (além do site.js e do site.css de todos)',
    ['index.html', 'assets/site.css', 'assets/site.js', 'assets/odontologia.css', 'assets/odontologia.js', 'assets/tema.css', 'LEIA-ME.txt'].every(n => arquivos.includes(n)), arquivos.join(', '));
  const doBanco = arquivos.filter(n => n.startsWith('assets/ilustrativas/'));
  const usadasZip = require('../src/site/ilustrativas').usadas(indexZip);
  check('.zip: leva só as imagens ilustrativas que a página usa (assets/ilustrativas), e o LEIA-ME traz a licença e a página de cada uma',
    usadasZip.length > 0 && doBanco.length === usadasZip.length && usadasZip.every(n => doBanco.includes(`assets/ilustrativas/${n}`)) &&
    /src="assets\/ilustrativas\/[^"]+\.webp"/.test(indexZip) && /IMAGENS ILUSTRATIVAS/.test(zs) && /pexels\.com\/photo\//.test(zs), `${doBanco.length} × ${usadasZip.length}`);
  const html = pagina.pagina(lead, { modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA });
  check('.zip: a página aponta para os arquivos da pasta assets, sem nada do sistema da GBL',
    /href="assets\/odontologia\.css"/.test(html) && /src="assets\/odontologia\.js" defer/.test(html) && !/\/p\/arquivos|\/p\//.test(html) && !problemas(html, lead, 'oficial').length,
    problemas(html, lead, 'oficial').join(', '));
  check('.zip: sem a agenda oficial, os botões levam ao contato, com o WhatsApp do consultório',
    /href="#contato"><span>Agendar avaliação/.test(html) && /Conversar no WhatsApp/.test(html) && html.includes('wa.me/5531998765432'));
  const leia = exportar.leiaMe(lead);
  check('LEIA-ME: cita o odontologia.css e o odontologia.js', /odontologia\.css/.test(leia) && /odontologia\.js/.test(leia));
  // O site oficial do .zip: o responsável técnico e o CRO no rodapé, nos selos e no "Sobre"; nada de exemplo
  check('.zip oficial: rodapé com "Responsável técnico: nome · CRO", o selo do CRO e o bloco do responsável no "Sobre"',
    zs.includes('<p class="od-rt-rodape">Responsável técnico: Helena Prado Costa · <span class="od-cro">CRO-MG 23456</span></p>') && /<li><svg[^>]*>[\s\S]*?<\/svg><span>CRO-MG 23456<\/span><\/li>/.test(zs) &&
    /<p class="od-rt-tit">Responsável técnico<\/p><p class="od-rt-nome"><strong>Helena Prado Costa<\/strong><span class="od-cro">CRO-MG 23456<\/span><\/p>/.test(zs) &&
    /<dt>Especialidades registradas<\/dt><dd>Ortodontia<\/dd>/.test(zs) && /<dt>Formação<\/dt><dd>Graduação em Odontologia<\/dd>/.test(zs));
  check('.zip oficial: sem tratamento de exemplo e, com a agenda ainda fechada, os botões levam ao contato',
    indexZip.length > 1000 && !/etq-ex|de exemplo|Demonstração/.test(indexZip) && /href="#contato"><span>Agendar avaliação/.test(indexZip) && !/\/s\/[^"]+\/agendar/.test(indexZip));
  const leiaZip = zs.slice(zs.indexOf('SITE DA '), zs.indexOf('ARQUIVOS', zs.indexOf('SITE DA ')));
  check('.zip oficial: o LEIA-ME diz quem é o responsável técnico e que a agenda ainda está fechada',
    /Helena Prado Costa, CRO-MG 23456/.test(leiaZip) && /ainda não está aberta para pacientes/.test(leiaZip) && !/Itens marcados como "exemplo"/.test(leiaZip), leiaZip.slice(0, 300));
  // A dentista do nome da empresa é a responsável técnica: o CRO vai no cartão dela (e o bloco não repete o nome)
  const dra = leadDe('sofisticada', 'tipografica', 0, { nome: 'Dra. Helena Prado' });
  const hDra = pagina.pagina(dra, { ...OFICIAL, consultorio: { ...rt, cro: 'CRO-MG 23456', especialidades: '', formacao: '' } });
  check('oficial: a dentista do nome é a responsável técnica → "Dentista · CRO" no cartão, sem repetir o nome no "Sobre"',
    /<p class="od-prof-cargo">Dentista · <span class="od-cro">CRO-MG 23456<\/span><\/p>/.test(hDra) && !/od-rt-tit/.test(hDra) &&
    /Responsável técnico: Helena Prado Costa · CRO-MG 23456/.test(hDra.replace(/<[^>]+>/g, '')));
  const outra = pagina.pagina(dra, { ...OFICIAL, consultorio: { responsavel: 'Rafael Nunes Lima', cro: 'CRO-MG 34567' } });
  check('oficial: outro responsável técnico → o cartão fica só com "Dentista" e o "Sobre" mostra o responsável',
    /<p class="od-prof-cargo">Dentista<\/p>/.test(outra) && /<strong>Rafael Nunes Lima<\/strong><span class="od-cro">CRO-MG 34567<\/span>/.test(outra));
  check('demonstração: os dados do consultório nunca aparecem (nem passados por engano)',
    !/od-rt|Responsável técnico/.test(pagina.pagina(dra, { ...DEMO, consultorio: rt })));

  // ─── Fotos autorizadas pelo consultório (só no site oficial) ───────────────
  const aut = (id, extra) => ({ aut: true, id, w: 1600, h: 1200, luz: 0.4, dh: '', alt: 'Foto do consultório', autorizadoEm: AGORA.toISOString(), ...extra });
  const retratoRt = aut('a1a1a1a1a1a1', { tipo: 'retrato', quem: 'rt', nome: 'Helena Prado Costa', w: 900, h: 1200, alt: 'Retrato de Helena Prado Costa' });
  const doConsultorio = [aut('b1b1b1b1b1b1', { tipo: 'consultorio', local: 'sala', alt: 'Sala de atendimento do consultório' }),
    aut('b2b2b2b2b2b2', { tipo: 'consultorio', local: 'recepcao', alt: 'Recepção do consultório' }),
    aut('b3b3b3b3b3b3', { tipo: 'consultorio', local: 'ambiente', w: 900, h: 1200 }),
    aut('b4b4b4b4b4b4', { tipo: 'consultorio', local: 'equipamentos', w: 700, h: 700 }),
    aut('b5b5b5b5b5b5', { tipo: 'consultorio', local: 'fachada' })];
  const fotosAutorizadas = { rt: retratoRt, profs: [], consultorio: doConsultorio };
  const rtDra = { ...rt, cro: 'CRO-MG 23456', especialidades: '', formacao: '' };
  const hAut = pagina.pagina(dra, { ...OFICIAL, consultorio: rtDra, fotosAutorizadas });
  const clsAut = classesDe(hAut);
  check('fotos autorizadas: a dentista do nome com retrato abre o site (composição com retrato, a foto pré-carregada)',
    clsAut.includes('capa-autorizada') && ['comp-arco', 'comp-organica', 'comp-dividida'].some(k => clsAut.includes(k)) &&
    /<link rel="preload" as="image" href="fotos\/consultorio-a1a1a1a1a1a1-800\.jpg"/.test(hAut) && /<img[^>]*data-autorizada="a1a1a1a1a1a1"[^>]*fetchpriority="high"/.test(hAut), clsAut.join(' '));
  const fatias = hAut.split('data-autorizada="').slice(1);
  check('fotos autorizadas: cada uma uma vez só, nunca com o selo "Imagem ilustrativa"',
    fatias.length >= 4 && new Set(fatias.map(f => f.slice(0, 12))).size === fatias.length &&
    fatias.every(f => !/od-aviso-ilus/.test(f.slice(0, Math.max(0, f.search(/<\/figure>|<\/li>|<\/div>/)) || 300))), fatias.map(f => f.slice(0, 12)).join(','));
  check('fotos autorizadas: o "Sobre" com uma foto do consultório e a estrutura com as que sobram (a recepção antes)',
    /id="estrutura"/.test(hAut) && /data-full="fotos\/consultorio-b[1-5]{1}b[1-5]b[1-5]b[1-5]b[1-5]b[1-5]-1200\.jpg"/.test(hAut) && !/class="od-rt-retrato"/.test(hAut));
  check('fotos autorizadas: o srcset diz a largura real (foto de 900 px: o arquivo de 1200 vale 900w; de 700 px: sem o de 1200)',
    hAut.includes('fotos/consultorio-b3b3b3b3b3b3-1200.jpg 900w') && !/b4b4b4b4b4b4-1200\.jpg/.test(hAut.replace(/data-full="[^"]*"/g, '')) &&
    hAut.includes('fotos/consultorio-b4b4b4b4b4b4-800.jpg 700w') && !/(\d+)w, [^"]*\b\1w"/.test(hAut));
  check('fotos autorizadas: nenhuma do banco no lugar da dentista, e as do Google não aparecem com crédito trocado', !problemas(hAut, dra, 'oficial').length,
    problemas(hAut, dra, 'oficial').join(', '));
  // Outro responsável técnico (não é a dentista do nome): o retrato dele vai para o bloco do responsável
  const hOutroRt = pagina.pagina(dra, { ...OFICIAL, consultorio: { responsavel: 'Rafael Nunes Lima', cro: 'CRO-MG 34567' },
    fotosAutorizadas: { rt: { ...retratoRt, nome: 'Rafael Nunes Lima', alt: 'Retrato de Rafael Nunes Lima' }, profs: [], consultorio: doConsultorio.slice(0, 2) } });
  check('fotos autorizadas: outro responsável técnico → o retrato no bloco do responsável, e a abertura com a recepção',
    /<figure class="od-rt-retrato"><img[^>]*data-autorizada="a1a1a1a1a1a1"/.test(hOutroRt) && /class="od-rt[^"]*\bcom-retrato"/.test(hOutroRt) &&
    /<link rel="preload" as="image" href="fotos\/consultorio-b2b2b2b2b2b2-800\.jpg"/.test(hOutroRt), classesDe(hOutroRt).join(' '));
  check('fotos autorizadas: retrato no topo ganha a moldura em pé no celular (od-capa-retrato); foto do consultório no topo, não',
    /<section class="hero od-dividida[^"]*\bod-capa-retrato\b/.test(hAut) && !/od-capa-retrato/.test(hOutroRt));
  const hDemoAut = pagina.pagina(dra, { ...DEMO, consultorio: rtDra, fotosAutorizadas });
  check('fotos autorizadas: a demonstração nunca usa (nem passadas por engano)', !/data-autorizada|fotos\/consultorio-/.test(hDemoAut) && !classesDe(hDemoAut).includes('capa-autorizada'));
  const hSemAut = pagina.pagina(dra, { ...OFICIAL, consultorio: rtDra, fotosAutorizadas: { rt: null, profs: [], consultorio: [] } });
  check('fotos autorizadas: sem nenhuma, o site oficial é o mesmo de antes', hSemAut === pagina.pagina(dra, { ...OFICIAL, consultorio: rtDra }));

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
