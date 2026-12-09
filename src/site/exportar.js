/**
 * Exportação do site para o domínio definitivo da empresa (item 15 da metodologia): um .zip pronto
 * para subir na hospedagem (ex.: public_html da Hostinger), em modo OFICIAL:
 * - sem a faixa "demonstração não oficial" da GBL, indexável pelo Google;
 * - botões de WhatsApp e de ligar e formulários com as ações reais (WhatsApp da empresa);
 * - CSS, script, as fontes do par escolhido, as fotos autorizadas pelo consultório e o ícone, tudo local;
 * - sem as fotos do Google: a regra do Google não permite copiar as fotos para outro site (a demonstração mostra as
 *   fotos ao vivo, com o crédito; o site oficial se ajusta sem elas, como numa empresa sem fotos);
 * - sites com as fotos reais (a marca fotos: 2): as fotos autorizadas pela empresa que continuam aprovadas, nos
 *   tamanhos que a página usa, com o registro da autorização de cada uma no LEIA-ME. Sem nenhuma, o .zip só sai com a
 *   sua confirmação ("publicar sem fotos": erro 409 com o código sem_fotos);
 * - LEIA-ME com o que ainda precisa ser trocado antes de publicar (fotos oficiais, itens de exemplo...).
 * Consultório de odontologia: só com a versão oficial ativada, com o nome e o CRO do responsável técnico (o CFO exige
 * os dois na publicidade); o site sai com eles e sem nenhum tratamento de exemplo.
 *
 * O .zip é montado aqui mesmo (src/kit.js), sem biblioteca: fotos e fontes já são comprimidas.
 */
const fs = require('fs');
const path = require('path');
const kit = require('../kit');
const regras = require('../ia-regras');
const temas = require('./temas');
const pagina = require('./pagina');
const fotosVivo = require('./fotos-vivo');
const pj = require('./projeto');
const ilustrativas = require('./ilustrativas');

const PASTA = __dirname;

/**
 * Barbearia ou consultório com a versão oficial ativa e a agenda aberta para clientes: os botões de agendar do site
 * levam ao agendamento de verdade (/s/<código>/agendar, endereço completo), com os serviços, a equipe e o horário da
 * agenda. Agenda fechada, conta suspensa ou arquivo com problema: o site sai como antes (barbearia: formulário do
 * WhatsApp; consultório: o contato). Devolve { situacao: 'ligada' | 'fechada' | 'sem', urlAgendar, db, horario }.
 */
function agendaOficialDe(lead, base) {
  const codigo = lead.oficial && lead.oficial.codigo;
  if (!codigo || !['barbearia', 'odontologia'].includes(pj.segmentoDe(lead).site)) return { situacao: 'sem' };
  const contas = require('../agenda/contas').doLead(lead);
  const c = contas.conta(codigo);
  if (!c || c.situacao !== 'ativa' || !c.agendaAberta || !base) return { situacao: 'fechada' };
  let db;
  try { db = contas.agenda(codigo).db; } catch (e) { return { situacao: 'fechada' }; }
  if (!db.servicos.some(s => s.ativo !== false && !s.revisar)) return { situacao: 'fechada' };
  const { linhasDoHorario } = require('../agenda/oficial-paginas');
  return { situacao: 'ligada', urlAgendar: `${base}/s/${codigo}/agendar`, db, horario: linhasDoHorario(db) };
}

/**
 * Consultório: o responsável técnico e o CRO da versão oficial (e os textos opcionais). Sem eles, o .zip não sai:
 * erro 409 com o que fazer.
 */
function consultorioDe(lead) {
  const codigo = lead.oficial && lead.oficial.codigo;
  const c = codigo ? require('../agenda/contas').consultorios.conta(codigo) : null;
  const k = c && c.consultorio;
  if (!k || !k.responsavel || !k.cro) {
    throw Object.assign(new Error('Para exportar o site de um consultório, ative antes a versão oficial com o nome e o CRO do responsável técnico (o CFO exige os dois na publicidade).'), { status: 409 });
  }
  return { responsavel: k.responsavel, cro: k.cro, especialidades: k.especialidades || '', formacao: k.formacao || '', texto: k.texto || '' };
}

const dataBr = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
/** Odontologia: as linhas das fotos autorizadas pelo consultório que o site usa (vazio se nenhuma). */
function linhasAutorizadas(autorizadas) {
  if (!autorizadas.length) return [];
  const { LOCAIS } = require('../agenda/fotos-consultorio');
  return [
    '', 'FOTOS AUTORIZADAS PELO CONSULTÓRIO',
    `- O site usa ${autorizadas.length === 1 ? '1 foto enviada' : `${autorizadas.length} fotos enviadas`} pela GBL com a autorização do consultório e das pessoas que aparecem ${autorizadas.length === 1 ? 'nela' : 'nelas'}:`,
    ...autorizadas.map(f => `  · ${f.tipo === 'retrato' ? `Retrato de ${f.nome}` : LOCAIS[f.local] || 'Consultório'} (autorização registrada em ${dataBr(f.autorizadoEm)})`),
    '- Estão na pasta fotos/ (consultorio-...-480.jpg, -800.jpg e -1200.jpg), sem os dados da câmera e de localização (GPS).',
    '- Se o consultório pedir para tirar alguma, clique em "Remover" na ficha (quadro "Versão oficial") e exporte o .zip de novo.'
  ];
}

/** Por onde veio cada foto autorizada pela empresa (src/fotos-reais.js), no LEIA-ME. */
const ORIGEM_NO_ZIP = {
  painel: 'enviada pela GBL com a autorização da empresa',
  dono: 'enviada pelo dono na página de fotos da empresa',
  gbp: 'importada do Perfil da Empresa no Google, com a permissão do dono'
};

/** Sites com as fotos reais: as linhas das fotos autorizadas pela empresa que o site usa (vazio se nenhuma). */
function linhasReais(reais) {
  if (!reais.length) return [];
  const { FUNCOES } = require('../fotos-reais-ia');
  const textos = [...new Set(reais.map(f => f.texto).filter(Boolean))];
  const umaFoto = (f) => {
    const quem = `${ORIGEM_NO_ZIP[f.origem] || ORIGEM_NO_ZIP.painel}${f.nome ? ` (autorizada por ${f.nome})` : ''}`;
    const pessoas = f.pessoas ? `; as pessoas que aparecem autorizaram o uso da imagem${f.pessoasEm ? ` (registrado em ${dataBr(f.pessoasEm)})` : ''}` : '';
    return `  · ${FUNCOES[f.funcao] || 'Foto'}${f.alt ? ` — "${f.alt}"` : ''}: ${quem}, autorização registrada em ${dataBr(f.em)}${pessoas}.`;
  };
  return [
    '', 'FOTOS AUTORIZADAS PELA EMPRESA',
    `- O site usa ${reais.length === 1 ? '1 foto autorizada' : `${reais.length} fotos autorizadas`} pela empresa. Nenhuma foto do Google vai no site oficial.`,
    ...reais.map(umaFoto),
    `- ${textos.length === 1 ? 'Texto da autorização aceita' : 'Textos das autorizações aceitas'}:`,
    ...textos.map(t => `  "${t}"`),
    `- Estão na pasta fotos/ (<código>-480.webp, -800.webp e -1200.webp), sem os dados da câmera e de localização (GPS).`,
    '- Se a empresa pedir para tirar alguma, clique em "Remover" no quadro "Fotos da empresa" da ficha e exporte o .zip de novo.'
  ];
}

function leiaMe(lead, { semFotos = [], exemplos = [], agenda = { situacao: 'sem' }, agora = new Date(), consultorio = null, ilustrativas: banco = [], autorizadas = [], comGoogle = true, fotosDoGoogleFora = 0, reais = [] } = {}) {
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
    'ANTES DE PUBLICAR, TROQUE OU CONFIRME COM A EMPRESA'
  ];
  // As fotos do Google ficaram fora do .zip (a regra do Google não permite copiar as fotos para outro site)
  if (reais.length) {
    // Sites com as fotos reais: o site oficial leva só as autorizadas pela empresa (a seção delas, abaixo)
    linhas.push('- Fotos: o site leva só as fotos autorizadas pela empresa (veja "Fotos autorizadas pela empresa", abaixo).');
    linhas.push(fotosDoGoogleFora
      ? `  ${fotosDoGoogleFora === 1 ? 'A foto' : `As ${fotosDoGoogleFora} fotos`} do Google que a demonstração mostra ${fotosDoGoogleFora === 1 ? 'fica' : 'ficam'} de fora: a regra do Google não permite copiar essas fotos para outro site.`
      : '  Confira com a empresa se ela quer trocar ou acrescentar alguma.');
  } else if (fotosDoGoogleFora) {
    linhas.push(
      `- Fotos: o site sai sem ${fotosDoGoogleFora === 1 ? 'a foto' : `as ${fotosDoGoogleFora} fotos`} do Google que a demonstração mostra: a regra do Google`,
      '  não permite copiar essas fotos para outro site. Para o site oficial ter fotos, use fotos enviadas ou autorizadas pela empresa.'
    );
  } else if (!autorizadas.length || comGoogle) {
    // Consultório com fotos autorizadas e sem nenhuma do Google no site: a linha das fotos do Google não vale
    linhas.push(
      '- Fotos: as fotos vieram do Google Maps (algumas publicadas por clientes). Troque pelas fotos oficiais',
      '  da empresa, com os mesmos nomes de arquivo, na pasta fotos/ (foto-1-480.jpg, foto-1-800.jpg, foto-1-1200.jpg...).',
      '  Os créditos dos autores aparecem no rodapé: tire a linha quando as fotos forem da empresa.'
    );
  }
  if (exemplos.length) {
    linhas.push(`- Itens marcados como "exemplo" (${exemplos.slice(0, 8).join(', ')}${exemplos.length > 8 ? '...' : ''}): troque pelo cardápio ou`);
    linhas.push('  pelos serviços reais, com os preços, se a empresa quiser mostrar. Procure por "etq-ex" no index.html.');
  }
  linhas.push(agenda.situacao === 'ligada' ? '- Endereço, telefone e perguntas frequentes: confirme com a empresa.' : '- Horário, endereço, telefone e perguntas frequentes: confirme com a empresa.');
  if (odonto && consultorio) {
    linhas.push(`- Odontologia: o rodapé e a seção do profissional já mostram o responsável técnico (${consultorio.responsavel}, ${consultorio.cro}),`);
    linhas.push('  como informado na ativação da versão oficial. Se mudar, corrija na ficha (quadro "Versão oficial") e exporte de novo.');
  } else if (odonto) linhas.push('- Odontologia: coloque o nome e o CRO do responsável técnico no rodapé (exigência do CFO).');
  if (!(lead.mobile && digitos)) linhas.push('- A empresa não tem celular no Google: os botões viram "Ligar". Para receber pelo WhatsApp, coloque o número em data-wa no <body> do index.html (só números, com 55 e DDD).');
  if (semFotos.length) linhas.push(`- Atenção: ${semFotos.length} foto(s) não puderam ser incluídas. Coloque as fotos oficiais na pasta fotos/.`);
  const site = pj.segmentoDe(lead).site;
  const barbearia = site === 'barbearia';
  // Motor de direção criativa: o estilo das páginas novas (criativo.css) no lugar da base de sempre
  const v3 = Boolean(require('./criativo/pagina').dnaDe(lead));
  if (site === 'odontologia' && consultorio) {
    linhas.push('', 'AGENDAMENTO ONLINE');
    if (agenda.situacao === 'ligada') {
      linhas.push('- Os botões "Agendar" levam ao agendamento de verdade do consultório:', `  ${agenda.urlAgendar}`);
      linhas.push(`- Atendimentos, profissionais e horário vieram da agenda em ${agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Quando o consultório muda algo no painel,`);
      linhas.push('  o agendamento mostra na hora; para o site mostrar também, exporte o .zip de novo.');
    } else {
      linhas.push('- A versão oficial está ativada, mas a agenda ainda não está aberta para pacientes (ou a conta está suspensa).');
      linhas.push('  Por enquanto os botões "Agendar" levam ao contato (telefone e WhatsApp). Quando o consultório abrir a agenda no');
      linhas.push('  painel, exporte o .zip de novo: os botões passam a levar ao agendamento de verdade.');
    }
    linhas.push('- Tratamentos: o site mostra só os do perfil do Google e os atendimentos que o consultório ativou na agenda.');
  }
  if (barbearia) {
    linhas.push('', 'AGENDAMENTO ONLINE');
    if (agenda.situacao === 'ligada') {
      linhas.push('- Os botões "Agendar" levam ao agendamento de verdade da barbearia:', `  ${agenda.urlAgendar}`);
      linhas.push(`- Serviços, preços, equipe e horário vieram da agenda em ${agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Quando o dono muda algo no painel,`);
      linhas.push('  o agendamento mostra na hora; para o site mostrar também, exporte o .zip de novo.');
    } else if (agenda.situacao === 'fechada') {
      linhas.push('- A versão oficial está ativada, mas a agenda ainda não está aberta para clientes (ou a conta está suspensa).');
      linhas.push(v3 ? '  Por enquanto os botões "Agendar" levam ao contato (telefone e WhatsApp). Quando o dono abrir a agenda no painel,' : '  Por enquanto os botões "Agendar" abrem o formulário do WhatsApp. Quando o dono abrir a agenda no painel,');
      linhas.push('  exporte o .zip de novo: os botões passam a levar ao agendamento de verdade.');
    } else {
      linhas.push(v3 ? '- Os botões "Agendar" levam ao contato da barbearia (telefone e WhatsApp).' : '- Os botões "Agendar" abrem o formulário que manda a mensagem pelo WhatsApp da barbearia.');
      linhas.push('  Com a versão oficial ativada e a agenda aberta, exporte de novo para levar ao agendamento de verdade.');
    }
  }
  // Odontologia: fotos autorizadas pelo consultório (só no site oficial) e imagens ilustrativas do banco do sistema
  linhas.push(...linhasAutorizadas(autorizadas));
  // Sites com as fotos reais: as fotos autorizadas pela empresa, com o registro da autorização de cada uma
  linhas.push(...linhasReais(reais));
  if (banco.length) linhas.push('', 'IMAGENS ILUSTRATIVAS', ...ilustrativas.creditos(banco));
  // A pizzaria do motor novo (o nicho não tem montador próprio no site de sempre: o nome vem do DNA)
  const pizzariaV3 = v3 && require('./criativo/pagina').dnaDe(lead).nicho === 'pizzaria';
  const estilos = v3 ? `criativo.css${barbearia ? ', criativo-barbearia.css' : pizzariaV3 ? ', criativo-pizzaria.css' : ''}` : `site.css${barbearia ? ', barbearia.css' : site === 'odontologia' ? ', odontologia.css' : ''}`;
  const scripts = `site.js${site === 'odontologia' ? ' e odontologia.js' : v3 && (barbearia || pizzariaV3) ? ' e criativo.js' : ''}`;
  linhas.push('', 'ARQUIVOS', '- index.html: a página.', `- assets/: estilo (${estilos} e tema.css), script (${scripts}), fontes e ícone.`, '- fotos/: as fotos em três tamanhos (o navegador escolhe a certa para cada tela).');
  if (banco.length) linhas.push('- assets/ilustrativas/: as imagens ilustrativas (WebP), nos tamanhos que a página usa.');
  linhas.push('');
  return linhas.join('\r\n');
}

/**
 * As fotos do site que não vão para o .zip: as do Google (a regra do Google não permite copiar as fotos) e as
 * autorizadas que deixaram de estar aprovadas (saem como na página). Devolve { fora: 'todas' | [posições],
 * fotosDoGoogleFora, reais: os ids das autorizadas que ficam }.
 */
function fotosDoZip(lead) {
  const doSite = fotosVivo.doSite(lead);
  const fotosDoGoogleFora = doSite.filter(f => !fotosVivo.ehReal(f)).length;
  if (!doSite.some(fotosVivo.ehReal)) return { fora: doSite.length ? 'todas' : [], fotosDoGoogleFora, reais: [] };
  const aprovadas = require('../fotos-reais').idsAprovados(lead);
  const fica = (f) => fotosVivo.ehReal(f) && aprovadas.has(f.real);
  return { fora: doSite.map((f, k) => (fica(f) ? -1 : k)).filter(k => k >= 0), fotosDoGoogleFora, reais: doSite.filter(fica).map(f => f.real) };
}

const TAMANHO_REAL = /^fotos\/([a-f0-9]{12})-(\d{3,4})\.webp$/;

/**
 * Monta o .zip do site em modo oficial. Devolve { zip, nome, arquivos }.
 * semFotos: a sua confirmação para exportar um site com as fotos reais sem nenhuma foto autorizada pela empresa (sem
 * ela, erro 409 com o código sem_fotos).
 * baixar(name) → { file }: só para prévias antigas, sem as fotos preparadas (os testes trocam).
 */
async function exportar(leadSalvo, { agora = new Date(), base = '', semFotos: publicarSemFotos = false } = {}) {
  // As fotos do Google não vão para o .zip (a regra do Google não permite copiar as fotos): o site oficial sai sem elas
  // (a abertura e as seções se ajustam, como numa empresa sem fotos), e o LEIA-ME avisa. Sites com as fotos reais: as
  // autorizadas pela empresa que continuam aprovadas ficam
  const { fora, fotosDoGoogleFora, reais: reaisDoSite } = fotosDoZip(leadSalvo);
  const lead = fora === 'todas' || fora.length ? fotosVivo.semFotos(leadSalvo, fora) : leadSalvo;
  const pv = lead.previa;
  if (!pv || !pv.projeto) throw Object.assign(new Error('Esta empresa ainda não tem site.'), { status: 404 });
  const rotas = pagina.ROTAS_EXPORTACAO;
  const arquivos = [];
  const add = (name, data) => arquivos.push({ name, data });
  const site = pj.segmentoDe(lead).site;
  // Consultório: sem o responsável técnico e o CRO da versão oficial, nada é montado (erro 409)
  const consultorio = site === 'odontologia' ? consultorioDe(lead) : null;
  // Consultório: as fotos autorizadas na ficha (retratos e fotos do consultório), só as que ainda valem
  const autorizadas = consultorio ? require('../agenda/contas').consultorios.fotosDoSite(lead.oficial.codigo) : null;
  const agenda = agendaOficialDe(lead, base);
  const html = pagina.pagina(lead, {
    modo: 'oficial', rotas, agora, agendaOficial: agenda.situacao === 'ligada' ? agenda : null, ...(consultorio ? { consultorio } : {}),
    ...(autorizadas ? { fotosAutorizadas: autorizadas } : {})
  });
  add('index.html', html);
  // Só as fotos autorizadas que a página usa (cada uma nos três tamanhos)
  const usadasAut = autorizadas ? [...new Set((html.match(/fotos\/consultorio-[a-f0-9]{12}-(?:480|800|1200)\.jpg/g) || []).map(a => a.slice(18, 30)))] : [];
  const listaAut = autorizadas ? [autorizadas.rt, ...autorizadas.profs.map(p => p.foto), ...autorizadas.consultorio].filter(Boolean) : [];
  const fc = require('../agenda/fotos-consultorio');
  for (const id of usadasAut) {
    for (const w of fc.LARGURAS) { const a = fc.arquivo(lead.oficial.codigo, id, w); if (a) add(rotas.odFoto(id, w), fs.readFileSync(a)); }
  }
  const autUsadas = usadasAut.map(id => listaAut.find(f => f.id === id)).filter(Boolean);
  // Motor de direção criativa (projeto.criativo): o estilo das páginas novas no lugar da base de sempre
  const dna = require('./criativo/pagina').dnaDe(lead);
  if (dna) {
    add(rotas.criativo, fs.readFileSync(path.join(PASTA, 'criativo.css')));
    add('assets/site.js', fs.readFileSync(path.join(PASTA, 'site.js')));
    if (site === 'odontologia') add('assets/odontologia.js', fs.readFileSync(path.join(PASTA, 'odontologia-navegador.js')));
    // Barbearia: o que o nicho tem a mais (criativo-barbearia.css) e o script das peças (o mesmo da odontologia)
    if (site === 'barbearia') {
      add(rotas.criativoBb, fs.readFileSync(path.join(PASTA, 'criativo-barbearia.css')));
      add(rotas.criativoJs, fs.readFileSync(path.join(PASTA, 'odontologia-navegador.js')));
    }
    // Pizzaria: o formulário do pedido e os selos de entrega (criativo-pizzaria.css) e o mesmo script das peças
    if (dna.nicho === 'pizzaria') {
      add(rotas.criativoPz, fs.readFileSync(path.join(PASTA, 'criativo-pizzaria.css')));
      add(rotas.criativoJs, fs.readFileSync(path.join(PASTA, 'odontologia-navegador.js')));
    }
  } else {
    add('assets/site.css', fs.readFileSync(path.join(PASTA, 'estilo.css')));
    add('assets/site.js', fs.readFileSync(path.join(PASTA, 'site.js')));
    // Barbearia e odontologia: o estilo próprio do site (src/site/barbearia.css, src/site/odontologia.css)
    if (site === 'barbearia') add('assets/barbearia.css', fs.readFileSync(path.join(PASTA, 'barbearia.css')));
    if (site === 'odontologia') {
      add('assets/odontologia.css', fs.readFileSync(path.join(PASTA, 'odontologia.css')));
      add('assets/odontologia.js', fs.readFileSync(path.join(PASTA, 'odontologia-navegador.js')));
    }
  }
  const tema = pagina.css(lead, { rotas });
  add('assets/tema.css', tema);
  // Sites com as fotos reais: cada foto autorizada que a página usa, nos tamanhos que ela pede (a foto menor que o
  // tamanho pedido vai no maior que existe, como na prévia)
  const reaisUsadas = new Set();
  const semArquivo = [];
  if (reaisDoSite.length) {
    const fotosReais = require('../fotos-reais');
    for (const nome of [...new Set((html + tema).match(/fotos\/[a-f0-9]{12}-\d{3,4}\.webp/g) || [])]) {
      const [, id, w] = nome.match(TAMANHO_REAL);
      const arq = reaisDoSite.includes(id) ? fotosReais.arquivoMaisProximo(lead.id, id, Number(w)) : '';
      if (arq) { add(nome, fs.readFileSync(arq)); reaisUsadas.add(id); } else semArquivo.push(nome);
    }
  }
  const reais = reaisUsadas.size ? require('../fotos-reais').registros(lead, reaisDoSite.filter(id => reaisUsadas.has(id))) : [];
  // Odontologia: só as imagens ilustrativas que a página usa
  const nomesBanco = site === 'odontologia' ? ilustrativas.usadas(html + tema) : [];
  for (const n of nomesBanco) add(rotas.odBanco(n), fs.readFileSync(ilustrativas.arquivo(n).caminho));
  add('assets/icone.svg', pagina.iconeSvg(lead));
  if (dna) {
    // As fontes da tipografia da direção criativa (no máximo 2 famílias e 4 arquivos)
    const fontes = require('./criativo/fontes');
    const mapa = fontes.arquivosDeFontes();
    for (const a of fontes.fontesDe(dna.tipografia, dna.detalhe, '').arquivos) add(`assets/${a}`, fs.readFileSync(mapa[a]));
  } else {
    const mapa = temas.arquivosDeFontes();
    for (const a of temas.fontesDoPar(pv.projeto.direcao.fontes, '').arquivos) add(`assets/${a}`, fs.readFileSync(mapa[a]));
  }
  // As fotos do Google ficaram de fora (acima): o .zip leva só as fotos autorizadas (pelo consultório ou pela empresa)
  // Sites com as fotos reais sem nenhuma foto autorizada: só com a sua confirmação (o site oficial sai sem fotos)
  if (fotosVivo.comFotosReais(pv.projeto) && !reais.length && !autUsadas.length && !publicarSemFotos) {
    throw Object.assign(new Error('Este site não tem nenhuma foto autorizada pela empresa. O site oficial sai sem fotos, porque as do Google não podem ir para outro site. Publicar sem fotos?'), { status: 409, codigo: 'sem_fotos' });
  }
  // Com a agenda de verdade, os serviços do site são os da barbearia (sem itens de exemplo); o consultório nunca tem
  const exemplos = agenda.situacao === 'ligada' || consultorio ? [] : pv.projeto.textos.catalogo.itens.filter(i => i.origem === 'exemplo').map(i => i.nome);
  const banco = ilustrativas.fotosDosArquivos(nomesBanco);
  add('LEIA-ME.txt', leiaMe(lead, {
    exemplos, agenda, agora, ...(consultorio ? { consultorio } : {}), ...(banco.length ? { ilustrativas: banco } : {}),
    ...(autUsadas.length ? { autorizadas: autUsadas, comGoogle: false } : {}), ...(fotosDoGoogleFora ? { fotosDoGoogleFora } : {}),
    ...(reais.length ? { reais } : {}), ...(semArquivo.length ? { semFotos: semArquivo } : {})
  }));
  const nome = `site-${kit.slug(regras.nomeCurto(lead.name))}.zip`;
  return { zip: kit.makeZip(arquivos, agora), nome, arquivos: arquivos.map(a => a.name) };
}

module.exports = { exportar, leiaMe, consultorioDe, fotosDoZip };
