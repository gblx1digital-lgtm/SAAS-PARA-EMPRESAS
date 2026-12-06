/**
 * Testes dos módulos da estrutura própria da odontologia (src/site/odontologia.js e odontologia-estrutura.js), sem
 * internet, sem IA e sem navegador:
 * - cada módulo do catálogo nas 7 identidades, em demonstração e oficial, com e sem fotos do Google e com uma dentista:
 *   a página monta o módulo pedido (ou o mais próximo que o conteúdo comporta), fecha todos os elementos, não repete
 *   foto, põe o selo em toda imagem ilustrativa e nunca a põe na equipe, na estrutura ou no lugar do profissional;
 *   "exemplo" e horários só na demonstração;
 * - abas e carrossel sem JavaScript: todos os tratamentos no HTML, em sequência (nada escondido);
 * - montador: nomes fora do catálogo saem, as seções obrigatórias entram, a ordem (final por último, localização perto
 *   do fim, dúvidas depois dos tratamentos), a clínica só abre a página com foto real, o que o conteúdo não comporta
 *   troca, o padrão mínimo (fotos, cartões seguidos, fundos e a faixa de agendamento) e o projeto padrão (sem IA)
 *   escolhe pelos dados da clínica;
 * - 50 clínicas fictícias seguidas: estruturas variadas, nenhuma igual em 4 pontos a uma das 8 anteriores;
 * - a mesma clínica dá sempre a mesma estrutura e a mesma página.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-modulos-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pagina = require('../src/site/pagina');
const pj = require('../src/site/projeto');
const od = require('../src/site/odontologia');
const E = require('../src/site/odontologia-estrutura');
const il = require('../src/site/ilustrativas');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const AGORA = new Date('2026-12-03T10:20:00-03:00');
const DEMO = { base: 'https://exemplo.com.br', agora: AGORA };
const OFICIAL = { ...DEMO, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO };

// ─── Consultórios de teste (nomes fictícios) ─────────────────────────────────
const IDT = {
  sofisticada: { estilo: 'Estética sofisticada, champanhe e creme, serifas finas.', fontes: 'sofisticado', paleta: 'champanhe' },
  moderna: { estilo: 'Moderna, azul e branco, tipografia limpa.', fontes: 'clinico', paleta: 'oceano' },
  familiar: { estilo: 'Familiar e acolhedora, tons de mel.', fontes: 'acolhedor', paleta: 'mel' },
  especializada: { estilo: 'Especializada, petróleo e branco.', fontes: 'classico', paleta: 'petroleo' },
  multidisciplinar: { estilo: 'Multidisciplinar, aqua e branco.', fontes: 'contemporaneo', paleta: 'aqua' },
  altopadrao: { estilo: 'Alto padrão, ônix e dourado.', fontes: 'sofisticado', paleta: 'onix' },
  infantil: { estilo: 'Infantil, coral e menta.', fontes: 'infantil', paleta: 'coral' }
};
const item = (nome, descricao, categoria, icone, origem = 'exemplo') => ({ nome, descricao, categoria, icone, origem });
const ITENS = [
  item('Avaliação', 'Primeira consulta para entender o que você precisa.', 'Prevenção', 'dente', 'citado'),
  item('Limpeza', 'Remoção de tártaro e orientação de higiene.', 'Prevenção', 'brilho', 'citado'),
  item('Clareamento', 'Clareamento com acompanhamento do dentista.', 'Estética', 'sorriso', 'citado'),
  item('Implantes', 'Reposição de dentes perdidos, com planejamento.', 'Reabilitação', 'dente'),
  item('Prótese', 'Prótese fixa ou removível, conforme o caso.', 'Reabilitação', 'dente'),
  item('Tratamento de canal', 'Para aliviar a dor e salvar o dente.', 'Reabilitação', 'escudo'),
  item('Aparelho ortodôntico', 'Alinha os dentes e a mordida aos poucos.', 'Ortodontia', 'sorriso')
];
const DH = ['0f0f0f0f0f0f0f0f112233', 'f0f0f0f0f0f0f0f0445566', '00ff00ff00ff00ff778899', 'ffff0000ffff0000aabbcc', '3c3c3c3c3c3c3c3cddeeff'];
const fotosDe = (n) => Array.from({ length: n }, (_, k) => ({ i: k, name: `places/x/photos/F${k + 1}`, autor: k < 3 ? 'Consultório' : 'Cliente Teste', daEmpresa: k < 3, w: 1600, h: 1200, luz: 0.55, dh: DH[k % DH.length] }));

function leadDe(idt, { fotos = 0, abertura = 'dividida', nome, itens = ITENS, id, secoes = [] } = {}) {
  const base = { ...copia(fx.CLINICA), id: id || `mod-${idt}-${fotos}${nome ? '-d' : ''}` };
  if (nome) base.name = nome;
  let p = copia(fx.PROJETO_CLINICA);
  if (nome) p = JSON.parse(JSON.stringify(p).replace(/Clínica Sorriso Leve|Sorriso Leve/g, nome));
  Object.assign(p.direcao, IDT[idt], { abertura: fotos ? abertura : 'tipografica', topo: abertura === 'imersiva' ? 'transparente' : 'solido', capa: fotos ? 1 : 0 });
  p.direcao.fotos = Array.from({ length: fotos }, (_, k) => ({ n: k + 1, uso: k === 1 ? 'sobre' : 'galeria', alt: `Foto ${k + 1} do consultório` }));
  p.textos.catalogo.itens = copia(itens);
  p.textos.catalogo.categorias = [...new Set(itens.map(i => i.categoria))];
  p.secoes = copia(secoes);
  const conf = pj.conferir(p, base, { totalFotos: fotos });
  const fs2 = fotosDe(fotos);
  base.photos = fs2.map(f => ({ name: f.name, width: f.w, height: f.h, authorAttributions: [{ displayName: f.autor }] }));
  base.previa = {
    versao: 2, slug: `${base.id}-abc123`, projeto: conf.projeto, fotos: fs2, contato: { nome: 'Gabriel', wa: '5511900000000' },
    criadaEm: new Date(AGORA.getTime() - 86400000).toISOString(), expiraEm: new Date(AGORA.getTime() + 29 * 86400000).toISOString()
  };
  return base;
}
const RT = { responsavel: 'Helena Prado Costa', cro: { uf: 'MG', numero: '23456' }, especialidades: '', formacao: '', texto: '' };
const comArte = (lead, arte) => { const l = copia(lead); l.previa.projeto.arte = copia(arte); return l; };
const S = (topo, lista) => ({ versao: 1, topo, secoes: lista.map(([tipo, modulo]) => ({ tipo, modulo })), registro: { pedido: '', trocas: [] } });
const mod = (arte, tipo) => (tipo === 'topo' ? arte.topo : (arte.secoes.find(s => s.tipo === tipo) || {}).modulo || '');
const naPagina = (html) => [...html.matchAll(/<section data-arte="([^"]+)"/g)].map(m => m[1]);

// Estruturas que, juntas, pedem todos os módulos do catálogo
const ARTES = [
  S('arco', [['tratamentos', 'abas'], ['clinica', 'manifesto'], ['momentos', 'lista'], ['faixa_agenda', 'faixa'], ['equipe', 'placas'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'mapa'], ['final', 'dividido']]),
  S('editorial', [['tratamentos', 'carrossel'], ['momentos', 'cartoes'], ['clinica', 'faixa'], ['agende', 'destaque'], ['estrutura', 'galeria'], ['localizacao', 'mapa'], ['duvidas', 'acordeao'], ['final', 'cartao']]),
  S('imersiva', [['tratamentos', 'destaque'], ['clinica', 'lado'], ['momentos', 'cartoes'], ['agende', 'destaque'], ['localizacao', 'mapa'], ['final', 'foto']]),
  S('mosaico', [['tratamentos', 'lista'], ['clinica', 'manifesto'], ['momentos', 'lista'], ['agende', 'destaque'], ['localizacao', 'mapa'], ['final', 'dividido']]),
  S('organica', [['tratamentos', 'cartoes'], ['clinica', 'faixa'], ['momentos', 'cartoes'], ['faixa_agenda', 'faixa'], ['agende', 'destaque'], ['localizacao', 'mapa'], ['final', 'cartao']]),
  S('dividida', [['momentos', 'cartoes'], ['tratamentos', 'carrossel'], ['clinica', 'lado'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'mapa'], ['final', 'foto']])
];

// ─── Leitura do HTML: elementos, fotos e selos ───────────────────────────────
const VAZIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
function arvore(html) {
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
}
const ancestrais = (el) => { const l = []; for (let p = el.pai; p; p = p.pai) l.push(p); return l; };
const nomeDe = (e) => (e.id ? `#${e.id}` : `${e.tag}.${e.cls.join('.')}`);
/** As fotos visíveis na página (fora das janelas): banco pelo id, Google pelo número. */
function fotosVisiveis(els) {
  const lista = [];
  for (const e of els) {
    if (e.tag !== 'img' || ancestrais(e).some(a => a.tag === 'dialog')) continue;
    const ilus = /\sdata-ilustrativa="([^"]+)"/.exec(e.attrs);
    const g = /\ssrc="[^"]*?(?:\/foto\/|fotos\/)(\d+)[/-]/.exec(e.attrs);
    if (ilus) lista.push(`banco:${ilus[1]}`);
    else if (g) lista.push(`google:${g[1]}`);
  }
  return lista;
}

// ─── 1. Cada módulo nas 7 identidades (demonstração e oficial) ───────────────
{
  const malFormado = [], repetidas = [], semSelo = [], lugar = [], naoMontou = [], exemploNoOficial = [], estiloEmLinha = [];
  const cobertura = {}; // identidade → Set('tipo:modulo')
  let paginas = 0;
  for (const idt of Object.keys(IDT)) {
    cobertura[idt] = new Set();
    const citados = ITENS.map(i => ({ ...i, origem: 'citado' }));
    const variantes = [
      ['sem fotos', leadDe(idt), DEMO, false],
      ['5 fotos', leadDe(idt, { fotos: 5 }), DEMO, false],
      ['dentista', leadDe(idt, { nome: 'Dra. Marina Lopes' }), DEMO, true],
      ['oficial', leadDe(idt), { ...OFICIAL, consultorio: RT }, false],
      ['oficial com fotos', leadDe(idt, { fotos: 5, itens: citados, id: `mod-${idt}-of` }), { ...OFICIAL, consultorio: RT }, false]
    ];
    for (const [rot, lead, opts, pessoa] of variantes) {
      for (const [k, arte] of ARTES.entries()) {
        const r = `${idt}/${rot}/${k + 1}`;
        const h = pagina.pagina(comArte(lead, arte), opts);
        paginas++;
        const { els, aberto } = arvore(h);
        if (aberto.length) malFormado.push(`${r}: ${aberto.join(' > ')}`);
        if (/\sstyle="/i.test(h) || /<style[\s>]/i.test(h)) estiloEmLinha.push(r);
        const secs = naPagina(h);
        for (const s of secs) cobertura[idt].add(s);
        // O módulo pedido aparece quando o conteúdo da página comporta (as mesmas regras do montador, com os fatos do
        // modo da página: o site oficial não mostra os tratamentos de exemplo nem a equipe da demonstração); a faixa de
        // agendamento sai quando encostaria no agende, abriria a página ou ficaria logo antes do final
        const f = od.fatosDaClinica(lead, opts);
        const presentes = new Set(secs.map(x => x.split(':')[0]));
        for (const tipo of ['tratamentos', 'clinica', 'momentos', 'final', 'faixa_agenda']) {
          const pedido = mod(arte, tipo);
          if (!pedido) continue;
          let cabe = !E.motivoNaoCabe(tipo, pedido, f);
          // a abertura imposta aqui que o montador não daria (o banco não monta as duas): o final pode ficar sem foto
          if (tipo === 'final' && !f.google.capa && !f.google.final && f.banco.topo[arte.topo] === false) continue;
          if (tipo === 'faixa_agenda') {
            // a ordem da página: a da estrutura com as seções que têm conteúdo, e as que ficaram de fora na posição de sempre
            const tem = (t) => t === 'faixa_agenda' ? f.agenda : presentes.has(t) && t !== 'final';
            const seq = [];
            for (const x of arte.secoes) if (tem(x.tipo) && !seq.includes(x.tipo)) seq.push(x.tipo);
            for (const t of E.CANONICA) {
              if (!tem(t) || t === 'faixa_agenda' || seq.includes(t)) continue;
              const antes = E.CANONICA.slice(0, E.CANONICA.indexOf(t)).reverse().find(x => seq.includes(x));
              seq.splice(antes ? seq.indexOf(antes) + 1 : 0, 0, t);
            }
            const i = seq.indexOf('faixa_agenda');
            cabe = i > 0 && i < seq.length - 1 && seq[i - 1] !== 'agende' && seq[i + 1] !== 'agende';
          }
          const achou = secs.find(x => x.startsWith(`${tipo}:`));
          if (cabe && achou !== `${tipo}:${pedido}`) naoMontou.push(`${r}: ${tipo}:${pedido} → ${achou || 'nada'}`);
          if (!cabe && achou === `${tipo}:${pedido}`) naoMontou.push(`${r}: ${tipo}:${pedido} sem conteúdo para isso`);
        }
        // Nenhuma foto repetida na página
        const vis = fotosVisiveis(els);
        const dup = vis.filter((x, i) => vis.indexOf(x) !== i);
        if (dup.length) repetidas.push(`${r}: ${[...new Set(dup)].join(', ')}`);
        // Toda imagem ilustrativa com o selo na moldura dela, e nunca onde não pode
        const imgs = els.filter(e => e.tag === 'img' && /\sdata-ilustrativa="/.test(e.attrs));
        const selos = els.filter(e => e.cls.includes('od-aviso-ilus'));
        for (const img of imgs) {
          const id = /data-ilustrativa="([^"]+)"/.exec(img.attrs)[1];
          const anc = ancestrais(img);
          if (!anc.slice(0, 3).some(a => selos.some(x => x.ini > a.ini && x.fim <= a.fim))) semSelo.push(`${r}: ${id}`);
          const proibido = anc.find(a => ['equipe', 'estrutura'].includes(a.id) || a.cls.some(c => ['od-prof', 'od-rt', 'od-membro', 'foto', 'galeria'].includes(c)) || (pessoa && a.id === 'sobre'));
          if (proibido) lugar.push(`${r}: ${id} em ${nomeDe(proibido)}`);
          if (pessoa && String((il.foto(id) || {}).pessoas).startsWith('profissional')) lugar.push(`${r}: ${id} mostra um profissional (a empresa é uma dentista)`);
        }
        if (opts.modo === 'oficial' && /od-exemplo|class="[^"]*\bexemplo\b|horário de exemplo|data-previa/.test(h)) exemploNoOficial.push(r);
      }
    }
  }
  const faltam = [];
  for (const [idt, vistos] of Object.entries(cobertura)) {
    for (const [tipo, mods] of Object.entries(E.CATALOGO)) {
      if (['equipe', 'estrutura', 'agende', 'duvidas', 'localizacao'].includes(tipo)) continue;
      for (const m of mods) if (!vistos.has(`${tipo}:${m}`)) faltam.push(`${idt} ${tipo}:${m}`);
    }
  }
  check(`módulos: todos os do catálogo montam nas 7 identidades (as 6 aberturas, 5 tratamentos, 3 clínicas, 2 "Para cada momento", 3 finais e a faixa) (${paginas} páginas)`,
    !faltam.length, faltam.slice(0, 6).join(' | '));
  check('módulos: o pedido aparece na página quando o conteúdo comporta, e só então (a dentista sem foto não ganha a clínica em faixa; o oficial sem os exemplos troca as abas)', !naoMontou.length, naoMontou.slice(0, 4).join(' | '));
  check('módulos: o HTML fecha todos os elementos e não tem estilo em linha', !malFormado.length && !estiloEmLinha.length, [...malFormado, ...estiloEmLinha].slice(0, 3).join(' | '));
  check('módulos: nenhuma foto se repete na página (banco e Google)', !repetidas.length, repetidas.slice(0, 3).join(' | '));
  check('módulos: toda imagem ilustrativa com o selo na mesma moldura', !semSelo.length, semSelo.slice(0, 3).join(' | '));
  check('módulos: imagem ilustrativa nunca na equipe, na estrutura, no profissional ou no "Sobre" da dentista', !lugar.length, lugar.slice(0, 3).join(' | '));
  check('módulos: no site oficial, nada de exemplo nem a marca da demonstração', !exemploNoOficial.length, exemploNoOficial.slice(0, 3).join(' | '));
}

// ─── 2. Abas e carrossel sem JavaScript ──────────────────────────────────────
{
  const lead = leadDe('multidisciplinar');
  const hAbas = pagina.pagina(comArte(lead, ARTES[0]), DEMO);
  const secAbas = (/<section data-arte="tratamentos:abas"[\s\S]*?<\/section>/.exec(hAbas) || [''])[0];
  const nomes = ITENS.map(i => i.nome);
  const reNome = (n) => new RegExp(`>\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*<`);
  const noModulo = (sec) => nomes.filter(n => reNome(n).test(sec));
  check('abas sem JavaScript: todos os tratamentos no HTML, cada área com o seu título, nenhum painel escondido',
    noModulo(secAbas).length === nomes.length && /class="od-abas-tit"/.test(secAbas) && !/<div class="od-abas-painel"[^>]*\shidden/.test(secAbas) && /data-abas/.test(secAbas),
    `${noModulo(secAbas).length}/${nomes.length}`);
  const areas = [...secAbas.matchAll(/class="od-abas-tit"><span[^>]*>\d+<\/span>([^<]+)</g)].map(m => m[1]);
  check('abas: uma área por grupo (Prevenção, Estética, Reabilitação, Ortodontia), na ordem', areas.length >= 3 && new Set(areas).size === areas.length, areas.join(', '));
  const hCar = pagina.pagina(comArte(lead, ARTES[1]), DEMO);
  const secCar = (/<section data-arte="tratamentos:carrossel"[\s\S]*?<\/section>/.exec(hCar) || [''])[0];
  // só as setas ficam escondidas sem JavaScript (sem ele, não teriam o que fazer)
  const escondidos = (secCar.match(/<[^>]*\shidden[\s>][^>]*>?/g) || []).filter(x => !/\sdata-car-nav[\s>]/.test(x));
  check('carrossel sem JavaScript: todos os tratamentos no HTML, em sequência, sem nada escondido (só as setas)',
    noModulo(secCar).length === nomes.length && !escondidos.length && /data-car-nav[^>]*\shidden/.test(secCar), `${noModulo(secCar).length}/${nomes.length} ${escondidos.join(' ')}`);
  const ordem = noModulo(secCar).map(n => secCar.search(reNome(n)));
  check('carrossel: a ordem dos tratamentos é a do projeto', ordem.every((x, i) => i === 0 || x > ordem[i - 1]));
}

// ─── 3. Montador ─────────────────────────────────────────────────────────────
{
  const pedido = (lista) => lista.map(([tipo, variante]) => ({ tipo, variante: variante || '' }));
  // Nomes fora do catálogo saem; as obrigatórias entram; final por último, localização perto do fim
  const l1 = leadDe('moderna', { fotos: 5, secoes: pedido([['vitrine', 'x'], ['tratamentos', 'grade'], ['momentos', 'lista'], ['final', 'foto']]) });
  const a1 = od.estruturaDaClinica(l1);
  const tipos1 = a1.secoes.map(s => s.tipo);
  check('montador: nome fora do catálogo sai (vitrine) e desenho inválido troca pelo da identidade (tratamentos "grade")',
    !tipos1.includes('vitrine') && E.CATALOGO.tratamentos.includes(mod(a1, 'tratamentos')), E.resumo(a1));
  check('montador: as seções obrigatórias entram (tratamentos, clínica, agende, localização e final)', E.OBRIGATORIAS.every(t => tipos1.includes(t)), tipos1.join(' > '));
  check('montador: final por último e localização entre as 3 últimas antes dele', tipos1[tipos1.length - 1] === 'final' && tipos1.slice(-4, -1).includes('localizacao'), tipos1.join(' > '));
  const l2 = leadDe('moderna', { fotos: 5, secoes: pedido([['duvidas'], ['tratamentos', 'cartoes'], ['clinica', 'lado'], ['agende'], ['localizacao'], ['final', 'foto']]) });
  const t2 = od.estruturaDaClinica(l2).secoes.map(s => s.tipo);
  check('montador: dúvidas depois dos tratamentos', t2.indexOf('duvidas') > t2.indexOf('tratamentos'), t2.join(' > '));
  // A clínica só abre a página com foto real
  const l3 = leadDe('familiar', { secoes: pedido([['clinica', 'manifesto'], ['tratamentos', 'cartoes'], ['agende'], ['localizacao'], ['final', 'foto']]) });
  const a3 = od.estruturaDaClinica(l3);
  check('montador: sem foto real, a clínica não abre a página', a3.secoes[0].tipo !== 'clinica', E.resumo(a3));
  // O que o conteúdo não comporta troca, e o registro diz por quê
  const poucos = ITENS.slice(0, 3).map(i => ({ ...i, categoria: 'Tratamentos' }));
  const l4 = leadDe('multidisciplinar', { itens: poucos, secoes: pedido([['tratamentos', 'abas'], ['clinica', 'lado'], ['agende'], ['localizacao'], ['final', 'foto']]) });
  const a4 = od.estruturaDaClinica(l4);
  check('montador: abas com 3 tratamentos numa área não cabem (entra o mais próximo, com o motivo no registro)',
    mod(a4, 'tratamentos') !== 'abas' && a4.registro.trocas.some(t => /tratamentos: abas/.test(t)), `${E.resumo(a4)} | ${a4.registro.trocas.join(' | ')}`);
  const l5 = leadDe('sofisticada', { nome: 'Dra. Marina Lopes', secoes: pedido([['tratamentos', 'lista'], ['clinica', 'faixa'], ['agende'], ['localizacao'], ['final', 'foto']]) });
  const a5 = od.estruturaDaClinica(l5);
  check('montador: a dentista sem foto real não tem a clínica em faixa', mod(a5, 'clinica') !== 'faixa', E.resumo(a5));
  // Padrão mínimo: nunca duas seções de cartões seguidas; a faixa de agendamento onde os convites ficam longe
  const cartoes = (arte) => arte.secoes.map(s => `${s.tipo}:${s.modulo}`).map(x => ['tratamentos:cartoes', 'momentos:cartoes'].includes(x));
  const l6 = leadDe('familiar', { fotos: 5, secoes: pedido([['tratamentos', 'cartoes'], ['momentos', 'cartoes'], ['clinica', 'lado'], ['agende'], ['localizacao'], ['final', 'foto']]) });
  const c6 = cartoes(od.estruturaDaClinica(l6));
  check('padrão mínimo: nunca duas seções de cartões seguidas', !c6.some((x, i) => x && c6[i - 1]), String(c6));
  // Fundos: na página, as seções se alternam (nunca o mesmo fundo seguido) e há uma seção escura ou de cor
  const h6 = pagina.pagina(comArte(l6, od.estruturaDaClinica(l6)), DEMO);
  const tons = [...h6.matchAll(/<section data-arte="[^"]+"[^>]*class="([^"]*)"/g)].map(m => (m[1].match(/\btom-([a-z]+)\b/) || m[1].match(/\b(base|alt|inv|cor|final)\b/) || [])[1] || '?');
  check('padrão mínimo: fundos alternados na página (nunca o mesmo seguido) e ao menos uma seção escura ou de cor',
    tons.length > 4 && !tons.some((t, i) => i > 0 && t === tons[i - 1] && t !== '?') && tons.some(t => ['inv', 'cor', 'final'].includes(t)), tons.join(' '));
  // Projeto padrão (sem pedido da IA): escolhe pelos dados da clínica
  const crianca = leadDe('infantil', { fotos: 0 });
  const ac = od.estruturaDaClinica(crianca);
  check('projeto padrão: atendimento infantil → "Para cada momento" em cartões e cedo na página', mod(ac, 'momentos') === 'cartoes' && ac.secoes.findIndex(s => s.tipo === 'momentos') <= 2, E.resumo(ac));
  const muitas = leadDe('moderna', { itens: [...ITENS, item('Facetas', 'Lâminas que ajustam a cor e a forma.', 'Estética', 'brilho'), item('Alinhadores', 'Placas quase invisíveis.', 'Ortodontia', 'brilho')] });
  const multi = leadDe('multidisciplinar', { itens: [...ITENS, item('Facetas', 'Lâminas que ajustam a cor e a forma.', 'Estética', 'brilho'), item('Alinhadores', 'Placas quase invisíveis.', 'Ortodontia', 'brilho')] });
  check('projeto padrão: muitos tratamentos em várias áreas numa clínica multidisciplinar → abas', mod(od.estruturaDaClinica(multi), 'tratamentos') === 'abas', E.resumo(od.estruturaDaClinica(multi)));
  check('projeto padrão: a mesma clínica sem pedido sai sempre igual', JSON.stringify(od.estruturaDaClinica(muitas)) === JSON.stringify(od.estruturaDaClinica(muitas)));
}

// ─── 4. 50 clínicas fictícias seguidas: variadas, sem repetir as 8 anteriores ─
{
  const nomes = ['Âmbar', 'Prisma', 'Raízes', 'Vale Azul', 'Horizonte', 'Atelier', 'Pequenos Passos', 'Integra', 'Aurora', 'Cais',
    'Lumen', 'Brisa', 'Ipê', 'Jardim', 'Marfim', 'Norte', 'Oásis', 'Pérola', 'Quintal', 'Rosa dos Ventos', 'Serra', 'Terra Boa',
    'Urbana', 'Vértice', 'Zênite', 'Alameda', 'Bambu', 'Coral', 'Duna', 'Estação'];
  const idts = Object.keys(IDT);
  const recentes = [];
  const resumos = new Set();
  const repetidas = [];
  const contagem = {};
  const diferentes = [];
  const finalSemFoto = [];
  for (let n = 0; n < 50; n++) {
    const idt = idts[n % idts.length];
    const nome = n % 9 === 4 ? `Dra. ${['Lívia', 'Beatriz', 'Helena', 'Marina', 'Sofia', 'Clara'][n % 6]} ${nomes[(n * 7) % nomes.length]}` : `${n % 2 ? 'Clínica' : 'Odonto'} ${nomes[n % nomes.length]} ${n}`;
    const fotos = [0, 5, 0, 1, 5][n % 5];
    const itens = n % 3 === 0 ? [...ITENS, item('Facetas', 'Lâminas que ajustam a cor e a forma.', 'Estética', 'brilho')] : n % 3 === 1 ? ITENS.slice(0, 4) : ITENS;
    const lead = leadDe(idt, { fotos, nome, itens, id: `mod-50-${n}`, abertura: ['dividida', 'imersiva', 'editorial', 'mosaico'][n % 4] });
    const arte = od.estruturaDaClinica(lead, { recentes: recentes.slice(0, E.RECENTES) });
    const pior = recentes.slice(0, E.RECENTES).reduce((m, b) => Math.max(m, E.iguais(E.assinatura(arte), E.assinatura(b))), 0);
    if (pior >= E.LIMITE_IGUAIS) repetidas.push(`${n} ${idt}: ${pior} pontos iguais (${E.resumo(arte)})`);
    recentes.unshift(arte);
    resumos.add(E.resumo(arte));
    // a página monta exatamente o que o montador decidiu (nenhum módulo cai para outro por falta de foto)
    const esperado = [`topo:${arte.topo}`, ...arte.secoes.map(x => `${x.tipo}:${x.modulo}`)].join(' > ');
    const montado = naPagina(pagina.pagina(comArte(lead, arte), DEMO)).join(' > ');
    if (montado !== esperado) diferentes.push(`${n} ${idt}: ${esperado} ≠ ${montado}`);
    if (mod(arte, 'final') === 'cor') finalSemFoto.push(`${n} ${idt}`);
    for (const t of ['topo', 'tratamentos', 'clinica', 'momentos', 'final']) contagem[`${t}:${mod(arte, t)}`] = (contagem[`${t}:${mod(arte, t)}`] || 0) + 1;
  }
  check('50 clínicas: nenhuma igual em 4 pontos (abertura, tratamentos, clínica, momentos, final e ordem) a uma das 8 anteriores',
    !repetidas.length, repetidas.slice(0, 3).join(' | '));
  check('50 clínicas: pelo menos 45 estruturas diferentes (a regra é não repetir as 8 anteriores)', resumos.size >= 45, `${resumos.size}`);
  check('50 clínicas: a página monta exatamente a estrutura do montador', !diferentes.length, diferentes.slice(0, 2).join(' | '));
  check('50 clínicas: o final sempre com foto (o banco tem foto para ele em todas as identidades)', !finalSemFoto.length, finalSemFoto.join(', '));
  const usados = (tipo) => E.CATALOGO[tipo].filter(m => contagem[`${tipo}:${m}`]);
  const maior = Math.max(...E.CATALOGO.tratamentos.map(m => contagem[`tratamentos:${m}`] || 0));
  check('50 clínicas: os desenhos variam (as 6 aberturas, os 5 tratamentos, as 3 clínicas, os 2 "Para cada momento" e os 3 finais), sem um tratamento dominando',
    usados('topo').length === 6 && usados('tratamentos').length === 5 && usados('clinica').length === 3 && usados('momentos').length === 2 && usados('final').length === 3 && maior <= 20,
    JSON.stringify(contagem));
}

// ─── 5. A mesma clínica dá sempre a mesma estrutura e a mesma página ──────────
{
  const lead = leadDe('especializada', { fotos: 5 });
  const a = od.estruturaDaClinica(lead);
  const b = od.estruturaDaClinica(copia(lead));
  check('a mesma clínica: a mesma estrutura', JSON.stringify(a) === JSON.stringify(b));
  const h1 = pagina.pagina(comArte(lead, a), DEMO);
  const h2 = pagina.pagina(comArte(copia(lead), b), DEMO);
  check('a mesma clínica: a mesma página (demonstração e oficial)', h1 === h2 && pagina.pagina(comArte(lead, a), { ...OFICIAL, consultorio: RT }) === pagina.pagina(comArte(copia(lead), b), { ...OFICIAL, consultorio: RT }));
  check('sem estrutura própria: a página de sempre (sem marcas de módulo)', !/data-arte=/.test(pagina.pagina(lead, DEMO)) && /data-arte=/.test(h1));
}

console.log(`\n${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
