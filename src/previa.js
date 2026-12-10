/**
 * Site de demonstração de cada empresa (a "prévia"): uma página no próprio sistema, com link
 * próprio (ex.: https://<endereço>/p/pizzaria-bella-massa-7k2q9x), feita para ir junto da 1ª mensagem.
 *
 * Como cada site é feito (uma empresa por vez, em segundo plano), pela metodologia da GBL:
 *  1. fotos: até 8 fotos do Google (primeiro as da própria empresa), em 480, 800 e 1200 px;
 *  2. projeto: a IA dos sites analisa a ficha e as fotos e devolve o PROJETO do site (análise,
 *     direção de arte, seções e textos). O sistema confere; se a IA falhar, entra o projeto padrão;
 *  3. montagem com os componentes testados (src/site/pagina.js);
 *  4. conferência no navegador (src/site/qa.js) e 5. revisão com nota de 0 a 10 (src/site/revisao.js).
 *     Com nota abaixo de 9 ou erro técnico, a IA refaz o projeto (2 rodadas; a 3ª só quando a menor nota ficou em 8);
 *  6. publicação e validação do link público (a página, o CSS, o script, a capa);
 *  7. a IA escreve a mensagem, já com o link;
 *  8. o site espera a sua aprovação (aba Aprovar). Tudo fica no histórico da empresa.
 *
 * - Vale 30 dias. Depois, a página avisa que expirou e os arquivos (fotos e capturas) são apagados.
 * - Desativada, a página mostra "demonstração indisponível" e o site não é enviado nem refeito sozinho.
 * - Aberturas contadas pelo pedido do CSS da página: robôs que só leem o HTML (como o do cartão do
 *   link no WhatsApp), você (com login) e a conferência do sistema não contam.
 *
 * Endereço dos links: PREVIA_URL (ex.: https://previa.seudominio.com.br) ou, sem ela, o domínio
 * público que o Railway cria (RAILWAY_PUBLIC_DOMAIN).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const storage = require('./storage');
const leads = require('./leads');
const messages = require('./messages');
const ia = require('./ia');
const regras = require('./ia-regras');
const whatsapp = require('./whatsapp');
const pj = require('./site/projeto');
const pagina = require('./site/pagina');
const fotos = require('./site/fotos');
const migracaoFotos = require('./migracao-fotos-google');
const fotosGoogle = require('./fotos-google');
const fotosVivo = require('./site/fotos-vivo');
const fotosReais = require('./fotos-reais');
const CF = require('./site/criativo/fotos');
const qa = require('./site/qa');
const revisao = require('./site/revisao');
const exportador = require('./site/exportar');
const agendaExemplo = require('./agenda/exemplo');
const E = require('./site/odontologia-estrutura');
const padraoQ = require('./site/padrao');
const motor = require('./site/criativo/motor');
const DNA = require('./site/criativo/dna');
const SEM = require('./site/criativo/semelhanca');
const { adaptadorDe } = require('./site/criativo/pagina');
const ciclo = require('./site/ciclo');
const relatorio = require('./site/relatorio');

const VALIDADE_MS = 30 * 86400000;
const MAX_FOTOS = 8;
const MAX_RODADAS = 2;
const RODADA_EXTRA = 3; // a 3ª rodada: só quando a melhor rodada ficou com menor nota 8, sem erro e dentro do limite de gasto
const QA_TEMPO_ODONTO = 420000; // a conferência da odontologia e do motor novo mede e captura mais (src/site/qa-odontologia.js)
const SITES_POR_DIA_PADRAO = 20;
const SITES_POR_DIA_MAX = 200;
const SLUG = /^[a-z0-9-]{3,90}$/;
const FATAIS = ['pausa', 'config', 'limite'];  // erros da IA que param tudo (os outros viram projeto padrão)
const ENVIAVEIS = ['publicada', 'abaixo_do_padrao'];

const ETAPAS = {
  fila: 'Na fila para montar',
  fotos: 'Preparando as fotos',
  projeto: 'A IA está analisando a empresa e criando o projeto do site',
  conferindo: 'Conferindo o site no navegador (celular, tablet e computador)',
  ajustando: 'Ajustando a estrutura do site pelas medições e conferindo de novo',
  revisando: 'A IA está revisando as capturas e dando a nota',
  melhorando: 'A IA está melhorando o projeto com o que a revisão apontou',
  fila_qualidade: 'Na fila para avaliar e corrigir',
  avaliando: 'A IA está avaliando o site com as evidências (capturas, testes e textos)',
  corrigindo: 'A IA está corrigindo só o que ficou abaixo do padrão',
  confirmando: 'Confirmando a nota com uma segunda avaliação independente',
  publicando: 'Publicando e validando o link',
  mensagem: 'A IA está escrevendo a mensagem com o link'
};
const SITUACOES = {
  montando: 'Montando',
  publicada: 'Publicada (nota 9 ou mais)',
  abaixo_do_padrao: 'Abaixo do padrão',
  com_erro: 'Com erro'
};

function erro(tipo, message, status) { return Object.assign(new Error(message), { tipo, status }); }

/** Endereço público onde as prévias ficam (sem barra no fim), ou '' se não houver. */
function base() {
  const u = String(process.env.PREVIA_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^\s/]+$/i.test(u)) return u;
  const d = String(process.env.RAILWAY_PUBLIC_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return /^[a-z0-9.-]+$/i.test(d) ? `https://${d}` : '';
}
function configurada() { return Boolean(base()); }
/** Mandar o link da prévia junto da mensagem? (você escolhe em Mensagens; padrão: sim) */
function ligada() { return storage.read('settings', {}).previaLigada !== false && configurada(); }
/** Aprovar cada site antes de enviar? (padrão: sim) */
function aprovarAntes() { return storage.read('settings', {}).aprovarAntes !== false; }
function sitesPorDia() {
  const v = Math.round(Number(storage.read('settings', {}).sitesPorDia));
  return v >= 1 && v <= SITES_POR_DIA_MAX ? v : SITES_POR_DIA_PADRAO;
}

/** A página existe e está dentro da validade (pode ser aberta). */
function valida(lead, now = Date.now()) {
  const p = lead && lead.previa;
  return Boolean(p && p.slug && p.projeto && Date.parse(p.expiraEm) > now);
}
const desativada = (lead) => Boolean(lead && lead.previa && lead.previa.desativadaEm);
/** Pode ir na mensagem: válida, ativa, montada, sem erro e com o link validado (as antigas, só válidas e ativas). */
function pronta(lead, now = Date.now()) {
  // Ao refazer, o site novo só entra no lugar no passo 3 (situação "montando"); o envio espera a montagem acabar (autosend)
  if (!valida(lead, now) || desativada(lead)) return false;
  const p = lead.previa;
  if (p.versao !== 2) return true; // prévia antiga, já aprovada no sistema anterior
  return ENVIAVEIS.includes(p.situacao) && Boolean(p.validadaEm);
}
const urlPublica = (lead) => (base() && lead && lead.previa ? `${base()}/p/${lead.previa.slug}` : '');
/** Link para abrir (enquanto vale). */
function urlDe(lead) { return valida(lead) ? urlPublica(lead) : ''; }
/** Link para ir na mensagem (só com o site pronto). */
function urlEnviavel(lead) { return pronta(lead) ? urlPublica(lead) : ''; }
/** Barbearia: o painel do dono da demonstração (o segundo link da mensagem). Os outros nichos não têm painel. */
// O painel do dono na demonstração: o da agenda (barbearia e consultório) ou o de pedidos (pizzaria com os pedidos online)
const temPainel = (lead) => Boolean(pj.segmentoDe(lead).agenda) || require('./pedidos/exemplo').temPedidos(lead);
const urlPainel = (lead) => (lead && lead.previa && temPainel(lead) && urlPublica(lead) ? `${urlPublica(lead)}/painel` : '');
function urlPainelEnviavel(lead) { return pronta(lead) ? urlPainel(lead) : ''; }

/**
 * A prévia do link na mensagem do WhatsApp, feita aqui: o título e a descrição da própria página (os mesmos do
 * og:title e do og:description), sem miniatura. Assim o WhatsApp não vai buscar a página nem a imagem dela (a foto da
 * abertura pode ser do Google, e a regra do Google não permite copiar a foto). null: sem prévia nenhuma (a mensagem não
 * tem o link do site). A miniatura, só com foto autorizada pela empresa: previaDoLinkComMiniatura, abaixo.
 */
function previaDoLink(lead, texto) {
  const pv = lead && lead.previa;
  const urls = String(texto || '').match(/https?:\/\/[^\s<>"']+/g) || [];
  const url = pv && pv.slug ? urls.find(u => u.includes(`/p/${pv.slug}`)) : '';
  const ab = pv && pv.projeto && pv.projeto.textos && pv.projeto.textos.abertura;
  if (!url || !ab) return null;
  const limpo = (x) => String(x || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const titulo = limpo(ab.titulo);
  const sub = limpo(ab.subtitulo);
  return {
    'canonical-url': url,
    'matched-text': url,
    title: `Demonstração do site — ${regras.nomeCurto(lead.name)}`.slice(0, 120),
    description: [titulo, sub].filter(Boolean).join('. ').slice(0, 300)
  };
}

/**
 * A miniatura da prévia do link (sites com as fotos reais): a mesma foto da prévia do link da página (og:image), que
 * só existe com uma foto autorizada pela empresa na abertura. A foto é achada na própria página, montada só com as
 * autorizadas que continuam aprovadas e sem chamar o Google (foto do Google nunca vira miniatura); a miniatura sai da
 * cópia link.jpg dela, com 192 px de largura. Devolve o JPEG (Buffer) ou null, e nunca dá erro: sem miniatura, a
 * mensagem sai como antes.
 */
async function miniaturaDoLink(lead) {
  try {
    const pv = lead && lead.previa;
    if (!pv || !pv.projeto || !fotosVivo.comFotosReais(pv.projeto) || !fotosVivo.doSite(lead).some(fotosVivo.ehReal)) return null;
    const soReais = fotosVivo.hidratar(lead, null, { aprovadas: fotosReais.idsAprovados(lead) }).lead;
    const og = pagina.pagina(soReais, { base: base() }).match(/<meta property="og:image" content="[^"]*\/p\/[a-z0-9-]+\/a\/([a-f0-9]{12})-link\.jpg"/);
    const arq = og ? fotosReais.arquivo(lead.id, og[1], 'link.jpg') : '';
    return arq ? await require('./fotos-reais-sharp').miniatura(arq) : null;
  } catch (e) {
    return null;
  }
}

/** A prévia do link pronta para o envio: com a miniatura da foto autorizada da abertura, se houver (acima). */
async function previaDoLinkComMiniatura(lead, texto) {
  const lp = previaDoLink(lead, texto);
  if (!lp) return lp;
  const jpeg = await miniaturaDoLink(lead);
  return jpeg ? { ...lp, jpegThumbnail: jpeg } : lp;
}
const urlLocal = (slug) => `http://127.0.0.1:${process.env.PORT || 3000}/p/${slug}`;

function porSlug(slug) {
  if (!SLUG.test(String(slug || ''))) return null;
  return leads.all().find(l => l.previa && l.previa.slug === slug) || null;
}

function novoSlug(lead) {
  const nome = regras.semAcento(regras.nomeCurto(lead.name)).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'empresa';
  const sorte = crypto.randomBytes(6).toString('base64').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 6).padEnd(6, 'x');
  return `${nome}-${sorte}`;
}

/**
 * Até 8 fotos da lista ao vivo do Google (src/fotos-google.js vivo), só pelos dados (a IA não vê as fotos do Google):
 * primeiro as publicadas pela própria empresa, depois as dos clientes. Na odontologia, só as da própria clínica (as de
 * clientes podem mostrar pacientes). Devolve [{ j, w, h, o, daEmpresa }] (j: a posição na lista do Google).
 */
function escolherFotos(lead, lista) {
  const todas = fotosVivo.daLista(lista, lead);
  const deClientes = ehOdonto(lead) ? [] : todas.filter(f => !f.daEmpresa);
  return [...todas.filter(f => f.daEmpresa), ...deClientes].slice(0, MAX_FOTOS);
}

/**
 * As imagens das fotos autorizadas para a IA (a cópia ia.jpg: até 768 px, sem metadados), na numeração do site. Só as
 * autorizadas: nenhuma foto do Google segue para a IA. A que não tem a cópia vai só pelo texto.
 */
function imagensReais(lead, escolha) {
  const out = [];
  escolha.fotos.forEach((f, k) => {
    if (!f.real) return;
    const arq = fotosReais.arquivo(lead.id, f.real, 'ia.jpg');
    if (!arq) return;
    try { out.push({ k, real: true, tipo: 'image/jpeg', base64: fs.readFileSync(arq).toString('base64') }); } catch { /* vai só pelo texto */ }
  });
  return out;
}

/** Quem prospecta (para o botão "Gostou? Fale com..."): seu nome e o número do chip conectado. */
function contato() {
  const s = storage.read('settings', {});
  const digits = String(whatsapp.status().phone || '').replace(/\D/g, '');
  return { nome: String(s.senderName || '').trim(), wa: digits.length >= 10 && digits.length <= 11 ? `55${digits}` : '' };
}

// ─── Histórico e etapas ───────────────────────────────────────────────────────
const EVENTOS = {
  criado: 'Site criado', refeito: 'Site refeito', conferido: 'Conferido no navegador', nota: 'Nota da revisão',
  melhorado: 'Projeto melhorado', publicado: 'Publicado', link: 'Link validado', link_erro: 'Link com erro',
  mensagem: 'Mensagem escrita', mensagem_erro: 'Mensagem com erro', aprovado: 'Aprovado', enviado: 'Enviado',
  aberto: 'Primeira abertura', aberto_painel: 'Painel aberto', desativado: 'Desativado', reativado: 'Reativado', exportado: 'Exportado',
  pulado: 'Empresa pulada', interrompido: 'Montagem interrompida', erro: 'Erro', falha: 'Não deu para montar',
  estrutura: 'Estrutura do site', padrao: 'Padrão de qualidade', padrao_novo: 'Padrão novo', semelhanca: 'Comparação com os anteriores',
  motor_novo: 'Motor novo', estilo_ia: 'Estilo exclusivo', rodada_extra: 'Mais uma rodada', nota_nova: 'Correção nova',
  liberacao: 'Liberação', qualidade: 'Avaliação e correção', fotos: 'Fotos do site', fotos_reais: 'Fotos reais',
  segunda_chance: 'Segunda chance', separado: 'Não chegou ao padrão', repeticao: 'Nova tentativa'
};
function evento(lead, tipo, detalhe = '') {
  if (!lead.previa) return;
  const h = lead.previa.historico || (lead.previa.historico = []);
  // A estrutura do site (odontologia) leva o pedido da IA, o que ficou e o motivo de cada troca; a comparação com os
  // anteriores, em quê ficou parecido, o que a correção trocou e o resultado
  h.push({ em: new Date().toISOString(), tipo, detalhe: String(detalhe || '').slice(0, ['estrutura', 'semelhanca', 'liberacao', 'qualidade'].includes(tipo) ? 700 : 300) });
  if (h.length > 80) h.splice(0, h.length - 80);
  storage.save('leads');
}

const etapas = new Map(); // id → { etapa, rodada, desde } (só em memória: um reinício marca a montagem como interrompida)
function etapa(lead, nome, rodada = 0) {
  if (nome) etapas.set(lead.id, { etapa: nome, rodada, desde: new Date().toISOString() });
  else etapas.delete(lead.id);
}

// ─── Sites por dia ────────────────────────────────────────────────────────────
function inicioDoDia(now = Date.now()) {
  const b = messages.brt(new Date(now));
  return Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) + 3 * 3600000;
}
function sitesHoje(now = Date.now()) {
  const ini = inicioDoDia(now);
  return storage.read('previas-log', []).filter(e => Date.parse(e.at) >= ini).length;
}
function limiteDoDia(now = Date.now()) {
  const max = sitesPorDia();
  return sitesHoje(now) >= max ? `Chegou no limite de ${max} sites montados hoje. Continua amanhã (ou aumente em Mensagens).` : '';
}
function registrarDia(lead, motivo) {
  const log = storage.read('previas-log', []);
  log.push({ at: new Date().toISOString(), leadId: lead.id, motivo });
  const corte = Date.now() - 40 * 86400000;
  while (log.length && Date.parse(log[0].at) < corte) log.shift();
  storage.save('previas-log');
}

/** Combinações usadas nos últimos sites do mesmo segmento (para a IA variar). Odontologia: os 8 últimos (com a estrutura). */
function recentes(lead, n = ehOdonto(lead) ? E.RECENTES : 6) {
  return leads.all()
    .filter(l => l !== lead && l.segment === lead.segment && l.previa && l.previa.versao === 2 && l.previa.projeto)
    .sort((a, b) => String(b.previa.criadaEm).localeCompare(String(a.previa.criadaEm)))
    .slice(0, n).map(l => pj.combinacao(l.previa.projeto, l));
}

// ─── Estrutura própria (odontologia) ──────────────────────────────────────────
const ehOdonto = (lead) => pj.segmentoDe(lead).site === 'odontologia';
/** As estruturas dos últimos sites de odontologia (do mais novo ao mais velho), para a próxima não repetir. */
function recentesArte(lead, n = E.RECENTES) {
  return leads.all()
    .filter(l => l !== lead && l.segment === lead.segment && l.previa && l.previa.versao === 2 && l.previa.projeto && l.previa.projeto.arte)
    .sort((a, b) => String(b.previa.criadaEm).localeCompare(String(a.previa.criadaEm)))
    .slice(0, n).map(l => l.previa.projeto.arte);
}
/**
 * Odontologia: a estrutura própria da clínica (projeto.arte), pelo pedido da IA (projeto.secoes), pelos dados e sem
 * repetir a dos últimos sites (src/site/odontologia-estrutura.js). Precisa da prévia nova no lead (as fotos dela).
 * Devolve { projeto, evento: [tipo, detalhe] }: o projeto com a estrutura e o registro para o histórico (o pedido, o
 * que ficou e o motivo de cada troca). Se o montador falhar, o projeto volta sem estrutura (a página de sempre) e o
 * registro é o erro. Os outros nichos não passam por aqui.
 */
function estruturar(lead, projeto, { restricoes } = {}) {
  // O motor novo (projeto com direção criativa): a estrutura montada pelo plano do DNA (src/site/criativo/motor.js)
  if (projeto && DNA.criativoDe(projeto)) return motor.estruturar(lead, projeto, { restricoes });
  if (!ehOdonto(lead) || !projeto) return { projeto, evento: null };
  const semArte = { ...projeto };
  delete semArte.arte;
  try {
    const arte = require('./site/odontologia').estruturaDaClinica({ ...lead, previa: { ...lead.previa, projeto: semArte } }, { recentes: recentesArte(lead), restricoes });
    const tr = arte.registro.trocas;
    return { projeto: { ...semArte, arte }, evento: ['estrutura', `Pedido: ${arte.registro.pedido}. Ficou: ${E.resumo(arte)}.${tr.length ? ` Trocas: ${tr.join('; ')}.` : ''}`] };
  } catch (e) {
    return { projeto: semArte, evento: ['erro', `A estrutura própria do site não foi montada (${String(e.message || e).slice(0, 160)}). O site saiu com a estrutura de sempre.`] };
  }
}

/**
 * Odontologia: a correção automática da estrutura, depois da primeira conferência e antes da revisão, sem IA. Os
 * problemas de estrutura medidos (espaço vazio, laterais vazias, trecho sem foto, convites longe e foto esticada) viram
 * restrições para o montador (E.correcoes); com uma estrutura diferente, o site é conferido de novo, numa pasta à
 * parte, e fica a versão que mediu melhor (menos problemas de estrutura e nenhum erro técnico a mais). Uma vez por
 * site. Devolve { projeto, conf, restricoes, sem } quando a versão ajustada ficou (a conferência dela passa para a pasta
 * da rodada); null quando nada mudou (a página e a conferência continuam as de antes).
 * Motor novo (sem: a comparação com os sites anteriores): parecido demais com um deles entra na mesma reconferência. O
 * DNA troca o que mais pesa na semelhança, dentro da direção escolhida (motor.variar), e fica a versão melhor: a
 * estrutura não piora, nenhum erro técnico a mais e menos parecida pelo que a página mostra (ou com menos problemas
 * de estrutura). Um site que não era parecido não pode ficar parecido.
 */
async function ajustarEstrutura(lead, projeto, conf, { slug, pasta, restricoes = {}, sem = null, semCorrecao = null }) {
  const QO = require('./site/qa-odontologia');
  const antes = conf.odonto ? QO.gravidade(conf.odonto) : 0;
  // O trecho sem foto, os convites longe e a primeira dobra sem botão que a correção não resolve: a revisão da IA decide
  // pelas capturas e eles deixam de limitar a nota (QO.semTetos), nesta rodada e nas seguintes
  const marcar = (lista) => {
    const tipos = [...new Set((lista || []).filter(p => QO.SEM_CORRECAO.includes(p.tipo)).map(p => p.tipo))];
    if (semCorrecao) tipos.forEach(t => semCorrecao.add(t));
    return semCorrecao && tipos.length ? ` Sem correção possível pela estrutura (${tipos.map(t => TIPO_SEM_CORRECAO[t]).join(', ')}): a revisão da IA decide pelas capturas, sem teto de nota.` : '';
  };
  const parecido = Boolean(sem && sem.parecido && DNA.criativoDe(projeto));
  // Os nichos do motor novo sem a estrutura de hoje (a barbearia e a pizzaria): a correção vai direto ao plano do DNA
  const doPlano = projeto && !projeto.arte && DNA.criativoDe(projeto) ? adaptadorDe(lead.segment) : null;
  if ((!antes && !parecido) || !projeto || (!projeto.arte && !doPlano)) return null;
  const problemas = antes ? conf.odonto.problemas.filter(QO.deEstrutura) : [];
  const porque = problemas.map(QO.curto).join('; ');
  const cor = !antes ? null : doPlano ? doPlano.correcoes(projeto.criativo, problemas, restricoes) : E.correcoes(projeto.arte, problemas, restricoes);
  const novas = cor ? cor.restricoes : restricoes;
  const v = parecido ? motor.variar(lead, projeto, sem, { restricoes: novas }) : null;
  if (parecido && !v) evento(lead, 'semelhanca', `${maiuscula(SEM.texto(sem))}. Nada a trocar sem sair da direção escolhida; a melhoria da IA tenta.`);
  if (!cor && !v) {
    const txt = marcar(problemas);
    if (txt) evento(lead, 'estrutura', `Medições: ${porque}. A correção automática não tem o que trocar.${txt}`);
    return null;
  }
  const est = v ? { projeto: v.projeto } : estruturar(lead, projeto, { restricoes: novas });
  const difs = doPlano ? (DNA.criativoDe(est.projeto) ? doPlano.diferencas(projeto.criativo, est.projeto.criativo) : []) : est.projeto.arte ? E.diferencas(projeto.arte, est.projeto.arte) : [];
  const trocas = v ? v.trocas : [];
  if (!difs.length && !trocas.length) {
    evento(lead, 'estrutura', `Medições: ${porque}. Não há outra estrutura possível com o conteúdo ${doPlano ? 'desta empresa' : 'desta clínica'}; a revisão da IA decide.${marcar(problemas)}`);
    return null;
  }
  etapa(lead, 'ajustando', 1);
  lead.previa.projeto = est.projeto;
  storage.save('leads');
  const pasta2 = `${pasta}-ajuste`;
  fs.rmSync(pasta2, { recursive: true, force: true });
  const conf2 = await qa.conferir(urlLocal(slug), { pasta: pasta2, ...opcoesDaConferencia(lead) });
  // Com as medições da odontologia na primeira conferência, a segunda precisa delas (sem elas, não mediu melhor)
  const depois = !conf2.disponivel ? Infinity : conf.odonto ? (conf2.odonto && !conf2.odonto.erro ? QO.gravidade(conf2.odonto) : Infinity) : 0;
  const sem2 = semelhancaDe(lead, est.projeto, conf2);
  // Menos parecida pelo que a página mostra (sem o DNA: trocar só o que foi declarado não conta como melhora)
  const chave = (m) => (m ? Math.max(m.pagina ?? m.total, m.dobra * SEM.LIMITES.total / SEM.LIMITES.dobra) : Infinity);
  const melhorou = parecido ? depois <= antes && (depois < antes || chave(sem2) < chave(sem) - 0.01) : depois < antes;
  const ficouParecido = !parecido && sem2 && sem2.parecido;
  const resumoTrocas = trocas.length ? `${trocas.slice(0, 5).join('; ')}${trocas.length > 5 ? ` e mais ${trocas.length - 5}` : ''}` : '';
  if (!melhorou || ficouParecido || (conf2.erros || []).length > (conf.erros || []).length) {
    lead.previa.projeto = projeto;
    storage.save('leads');
    fs.rmSync(pasta2, { recursive: true, force: true });
    if (cor) evento(lead, 'estrutura', `Medições: ${porque}. A estrutura ajustada (${difs.join('; ')}) não mediu melhor; ficou a anterior.${marcar(problemas)}`);
    else marcar(problemas);
    if (parecido) evento(lead, 'semelhanca', `${maiuscula(SEM.texto(sem))}. O ajuste sem IA (${resumoTrocas}) não ficou melhor; ficou a versão anterior.`);
    return null;
  }
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.renameSync(pasta2, pasta);
  // Os que continuam depois do ajuste (eram medidos antes e a estrutura ajustada não os tirou) não têm outra correção
  const antesTipos = new Set(problemas.map(p => p.tipo));
  const ficaram = conf2.odonto && conf2.odonto.problemas ? conf2.odonto.problemas.filter(p => QO.deEstrutura(p) && antesTipos.has(p.tipo)) : [];
  if (cor) {
    const restam = conf2.odonto.problemas.filter(QO.deEstrutura).map(QO.curto);
    evento(lead, 'estrutura', `Estrutura ajustada pelas medições (${porque}): ${difs.join('; ')}.${restam.length ? ` Depois do ajuste: ${restam.join('; ')}.` : ' Depois do ajuste, as medições de estrutura passaram.'}${marcar(ficaram)}`);
  } else marcar(ficaram);
  if (parecido) {
    evento(lead, 'semelhanca', `${maiuscula(SEM.texto(sem))}. Ajuste sem IA: ${resumoTrocas}. Depois: ${sem2 ? SEM.texto(sem2) : 'sem a comparação'}.`);
    if (v.evento && !cor) evento(lead, ...v.evento);
  }
  return { projeto: est.projeto, conf: conf2, restricoes: novas, sem: sem2 };
}

const maiuscula = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
const TIPO_SEM_CORRECAO = { sem_foto: 'trecho sem foto', convites: 'convites longe', dobra: 'primeira dobra sem botão' };

/**
 * Motor novo: o estilo exclusivo da IA que quebrou alguma coisa na conferência (src/site/qa-estilo.js: sobreposição,
 * contraste, rolagem lateral, selos e avisos, medidos com e sem ele) sai do projeto, o histórico registra o motivo e
 * a página é conferida de novo, sem ele. Devolve { projeto, conf } (os mesmos, quando nada quebrou).
 */
async function semEstiloQueQuebra(lead, projeto, conf, { slug, pasta }) {
  const quebrou = conf && conf.estiloIA ? conf.estiloIA.quebrou : [];
  const dna = DNA.criativoDe(projeto);
  if (!quebrou.length || !dna || !dna.css) return { projeto, conf };
  const novo = { ...projeto, criativo: { ...dna, css: '', estiloTirado: quebrou.slice(0, 4) } };
  lead.previa.projeto = novo;
  storage.save('leads');
  evento(lead, 'estilo_ia', `O estilo exclusivo da IA saiu do site: ${quebrou.slice(0, 3).join('; ')}. A página foi conferida de novo sem ele.`);
  fs.rmSync(pasta, { recursive: true, force: true });
  const conf2 = await qa.conferir(urlLocal(slug), { pasta, ...opcoesDaConferencia(lead) });
  return { projeto: novo, conf: conf2 };
}

/**
 * As evidências da conferência nova (src/site/qa.js), resumidas para guardar com o site: as larguras vistas, cada teste
 * de uso, as seções capturadas, a demonstração identificada, os textos (sem o texto das seções, que fica no arquivo
 * textos.json das capturas), o uso no celular lento, o que some no celular e o tempo de cada parte. A conferência de
 * antes (sem as evidências) não devolve nada daqui.
 */
function evidenciasDaConferencia(c) {
  if (!c || !Array.isArray(c.testes)) return {};
  const u = c.uso || {};
  const t = c.textos;
  return {
    telas: c.telas || [],
    testes: c.testes.map(x => ({ nome: x.nome, largura: x.largura, essencial: x.essencial, ok: x.ok, ...(x.naoSeAplica ? { naoSeAplica: true } : {}), ...(x.detalhe ? { detalhe: x.detalhe } : {}) })),
    secoes: (c.secoes || []).slice(0, 20),
    demonstracao: c.demonstracao || null,
    textos: t ? { suspeitos: t.suspeitos, nome: t.nome, cidade: t.cidade, repetidas: t.repetidas, genericas: t.genericas, longos: t.longos } : null,
    uso: {
      ...(u.carregamento ? { carregamento: { ...u.carregamento, grandes: (u.carregamento.grandes || []).length } } : {}),
      ...(u.rolagem ? { rolagem: u.rolagem } : {}),
      ...(u.desempenho ? { desempenho: u.desempenho } : {}),
      animacoes: (u.animacoes || []).slice(0, 6),
      ...(u.reduzido ? { reduzido: { animacoes: (u.reduzido.animacoes || []).slice(0, 4) } } : {}),
      ...(u.menu ? { menu: u.menu } : {}),
      ...(u.botao ? { botao: u.botao } : {})
    },
    escondidos: c.escondidos || [],
    ...(c.tempos ? { tempos: c.tempos } : {})
  };
}

/** A conferência como fica guardada no site: o resumo das medições e as evidências da conferência nova. */
function conferenciaGuardada(c) {
  return {
    disponivel: Boolean(c.disponivel), ok: c.ok !== false, erros: c.erros || [], avisos: c.avisos || [], interacoes: c.interacoes || {}, duracaoMs: c.duracaoMs || 0,
    medidas: Object.fromEntries(Object.entries(c.medidas || {}).filter(([, m]) => m).map(([w, m]) => [w, { pesoKb: m.pesoKb, pesoInicialKb: m.pesoInicialKb, lcpMs: m.lcpMs, cls: m.cls, altura: m.altura }])),
    ...(c.odonto ? { odonto: require('./site/qa-odontologia').compacto(c.odonto) } : {}),
    ...((c.semCorrecao || []).length ? { semCorrecao: c.semCorrecao } : {}),
    // As evidências da conferência nova (a liberação confere: as larguras, os testes de uso, a demonstração e os textos)
    ...evidenciasDaConferencia(c),
    em: new Date().toISOString()
  };
}

/**
 * As opções da conferência no navegador: as medições da odontologia (também nos sites do motor novo dos outros nichos,
 * com o nome do nicho e sem o padrão de qualidade, que é só da odontologia) e a assinatura visual (a comparação).
 */
function opcoesDaConferencia(lead) {
  const v3 = !ehOdonto(lead) && Boolean(DNA.criativoDe(lead.previa && lead.previa.projeto));
  // Odontologia com as fotos reais: sem o banco de imagens, o limite do trecho sem foto acompanha as fotos da clínica
  const odLimites = fotosVivo.comFotosReais(lead.previa && lead.previa.projeto) ? limitesSemBanco(lead, padraoQ.limites()) : padraoQ.limites();
  // O nome do nicho: o do montador próprio (a barbearia) ou o do segmento (a pizzaria não tem montador próprio)
  const medicoes = ehOdonto(lead) ? { odonto: true, tempoMax: QA_TEMPO_ODONTO, limitesOdonto: odLimites } : v3 ? { odonto: pj.segmentoDe(lead).site || lead.segment, tempoMax: QA_TEMPO_ODONTO, limitesOdonto: limitesSemBanco(lead) } : {};
  // lead: os textos da página montada conferidos com a ficha (as afirmações que não estão nela)
  return { ...medicoes, assinatura: { nome: lead.name }, lead };
}

/**
 * Motor novo, nichos sem banco de imagens (a barbearia, a pizzaria e, com as fotos reais, a odontologia): o limite do
 * trecho sem foto acompanha as partes da página que podem mostrar foto da empresa (adaptador.partesComFoto). Com 4 ou
 * mais, o de sempre; com menos, ele cresce (com uma só, não há trecho a encurtar). Os outros limites ficam os de sempre
 * (base: os do padrão de qualidade da odontologia, quando há).
 */
function limitesSemBanco(lead, base = null) {
  const QO = require('./site/qa-odontologia');
  // A odontologia só fica sem o banco de imagens com as fotos reais (a marca fotos: 2): sem ela, os limites de sempre
  if (ehOdonto(lead) && !fotosVivo.comFotosReais(lead.previa && lead.previa.projeto)) return JSON.parse(JSON.stringify(base || QO.LIMITES));
  const A = adaptadorDe(lead.segment);
  const n = A && A.partesComFoto ? A.partesComFoto(lead) : 4;
  const k = n >= 4 ? 1 : n === 3 ? 1.4 : n === 2 ? 2 : 99;
  const L = JSON.parse(JSON.stringify(base || QO.LIMITES));
  L.semFoto = { computador: Math.round(L.semFoto.computador * k * 100) / 100, celular: Math.round(L.semFoto.celular * k * 100) / 100 };
  return L;
}

/**
 * Motor novo: o site mais parecido entre os anteriores (src/site/criativo/semelhanca.js: os últimos 20 de todos os
 * nichos e os 10 do nicho), pela assinatura medida na conferência. null nos sites de antes do motor novo, sem
 * assinatura ou sem sites anteriores com assinatura.
 */
function semelhancaDe(lead, projeto, conf) {
  const dna = DNA.criativoDe(projeto);
  if (!dna || !conf || !conf.assinatura) return null;
  return SEM.maisParecido(conf.assinatura, dna, SEM.vizinhos(lead, leads.all()));
}

/** A melhor rodada (revisao.melhor); no motor novo, a que não ficou parecida com um site anterior vem antes, sem erro e com a nota perto. */
function melhorRodada(a, b) {
  if (a && b && a.sem && b.sem && Boolean(a.sem.parecido) !== Boolean(b.sem.parecido) && a.situacao !== 'com_erro' && b.situacao !== 'com_erro') {
    const [p, np] = a.sem.parecido ? [a, b] : [b, a];
    if ((np.qualidade.minima ?? -1) >= (p.qualidade.minima ?? -1) - 1) return np;
  }
  return revisao.melhor(a, b);
}

/**
 * A 3ª rodada (mais uma melhoria e mais uma revisão) só para quem ficou perto: a melhor rodada até aqui sem erro
 * técnico, com a revisão completa e menor nota 8, e o limite de gasto da IA permitindo. Com 7 ou menos, param as 2.
 */
function maisUmaRodada(rodadas) {
  const m = rodadas.reduce((x, r) => melhorRodada(x, r), null);
  return Boolean(m && m.situacao === 'abaixo_do_padrao' && m.qualidade.completa && m.qualidade.minima === revisao.META - 1 && !ia.limiteAtingido());
}

const MINIATURA = 720; // a largura das miniaturas dos sites anteriores na revisão (menos imagem para a IA ler)
/**
 * Motor novo: a primeira dobra (computador) dos 2 sites anteriores mais parecidos, em miniatura, para a revisão da IA
 * descontar em personalização se o site novo parecer do mesmo modelo. Só os que ainda têm as capturas (elas vencem
 * com o site). Devolve [{ legenda, base64 }] (vazio nos sites de antes do motor novo).
 */
async function vizinhosParaRevisao(lead, projeto, conf) {
  const dna = DNA.criativoDe(projeto);
  if (!dna || !conf || !conf.assinatura) return [];
  const lista = [];
  for (const m of SEM.maisParecidos(conf.assinatura, dna, SEM.vizinhos(lead, leads.all()), 2)) {
    const arq = path.join(fotos.pastaDaPrevia(m.slug), 'capturas', 'computador-topo.jpg');
    try {
      if (!fs.existsSync(arq)) continue;
      const { Jimp } = require('jimp');
      const img = await Jimp.read(arq);
      if (img.bitmap.width > MINIATURA) img.resize({ w: MINIATURA });
      const buf = await img.getBuffer('image/jpeg', { quality: 72 });
      lista.push({ legenda: `Site anterior ${lista.length + 1} (de outra empresa), computador, primeira dobra`, base64: buf.toString('base64') });
    } catch (e) { /* a captura que não abre fica de fora */ }
  }
  return lista;
}

const ASSINAR_POR_SITE = 4;
/**
 * Motor novo: os sites anteriores sem assinatura (feitos antes da comparação) que entram na comparação ganham a
 * assinatura agora, os mais novos primeiro, até 4 por site novo (cerca de 3 s cada), na fila da conferência. Só os que
 * ainda abrem (válidos e ativos). Devolve quantos ganharam.
 */
async function completarAssinaturas(lead, max = ASSINAR_POR_SITE) {
  const todos = leads.all().filter(l => l !== lead && l.id !== lead.id && l.previa && l.previa.versao === 2 && l.previa.projeto)
    .sort((a, b) => String(b.previa.criadaEm).localeCompare(String(a.previa.criadaEm)));
  const janela = [...new Set([...todos.slice(0, SEM.RECENTES), ...todos.filter(l => l.segment === lead.segment).slice(0, SEM.DO_NICHO)])];
  const faltam = janela.filter(l => !(l.previa.assinatura && l.previa.assinatura.v === 1) && !l.previa.assinaturaFalhou && valida(l) && !desativada(l) && !l.montagem && l.previa.situacao !== 'montando').slice(0, max);
  if (!faltam.length) return 0;
  const r = await qa.assinaturas(faltam.map(l => ({ url: urlLocal(l.previa.slug), nome: l.name })));
  let n = 0;
  r.forEach((x, i) => {
    const l = faltam[i];
    if (leads.find(l.id) !== l || !l.previa || l.previa.slug !== new URL(x.url).pathname.split('/').pop()) return;
    if (x.assinatura) { l.previa.assinatura = x.assinatura; n++; } else if (!/sem navegador/.test(x.erro || '')) l.previa.assinaturaFalhou = new Date().toISOString();
  });
  storage.save('leads');
  return n;
}

// ─── Validação do link público ────────────────────────────────────────────────
/**
 * Abre o link público como a empresa vai abrir: a página (200 e a marca da prévia) e os arquivos
 * dela (CSS, script, ícone, fonte, a foto da capa e, na odontologia, uma imagem ilustrativa). Devolve { ok, erro }.
 */
async function validarLink(lead) {
  const url = urlPublica(lead);
  if (!url) return { ok: false, erro: 'Falta o endereço público do sistema (PREVIA_URL).' };
  const cab = qa.cabecalhos();
  const pegar = async (u, texto = false) => {
    let r;
    try {
      r = await fetch(u, { headers: cab, signal: AbortSignal.timeout(20000) });
    } catch (e) {
      throw new Error(`${u.replace(base(), '') || '/'} não respondeu (${e.cause && e.cause.code ? e.cause.code : e.name === 'TimeoutError' ? 'demorou demais' : e.message})`);
    }
    if (r.status !== 200) throw new Error(`${u.replace(base(), '')} respondeu ${r.status}`);
    return texto ? r.text() : r.arrayBuffer();
  };
  const arquivosDe = (html) => [...new Set([...html.matchAll(/(?:href|src)="(\/p\/[^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')))];
  // CSS, scripts, ícone e fontes (alguns com a versão no fim: "?v=...")
  const essenciaisDe = (html) => arquivosDe(html).filter(a => /\.(css|js|svg|woff2)(\?[^"]*)?$/.test(a));
  try {
    const html = await pegar(url, true);
    if (!html.includes(`data-previa="${lead.previa.slug}"`)) throw new Error('a página abriu, mas não é o site desta empresa');
    const essenciais = new Set(essenciaisDe(html));
    const capa = arquivosDe(html).find(a => /\/foto\/\d+\/\d+$/.test(a));
    // Odontologia: uma das imagens ilustrativas da página (o banco do sistema)
    const ilustrativa = arquivosDe(html).find(a => a.startsWith('/p/arquivos/od/'));
    // Barbearia e consultório: o agendamento online e o painel do dono (demonstração) também precisam abrir; pizzaria
    // com os pedidos online: o cardápio, a finalização, o acompanhamento e o painel de pedidos
    const extras = agendaExemplo.temAgenda(lead) ? ['agendar', 'painel'] : require('./pedidos/exemplo').temPedidos(lead) ? ['cardapio', 'finalizar', 'acompanhar', 'painel'] : [];
    if (extras.length) {
      for (const extra of extras) {
        const h = await pegar(`${url}/${extra}`, true);
        if (!h.includes(`data-previa="${lead.previa.slug}"`)) throw new Error(`a página /${extra} abriu, mas não é desta empresa`);
        for (const a of essenciaisDe(h)) essenciais.add(a);
      }
    }
    for (const a of [...essenciais, ...(capa ? [capa] : []), ...(ilustrativa ? [ilustrativa] : [])]) await pegar(`${base()}${a}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: `O link público não abriu direito: ${String(e.message || e).slice(0, 200)}.` };
  }
}

/** Valida o link de novo (antes de enviar ou pelo botão) e grava o resultado. */
async function revalidar(lead) {
  const v = await validarLink(lead);
  if (!lead.previa) return v;
  if (v.ok) {
    lead.previa.validadaEm = new Date().toISOString();
    lead.previa.linkErro = '';
  } else {
    lead.previa.linkErro = v.erro;
    if (lead.previa.versao === 2) lead.previa.validadaEm = null;
    evento(lead, 'link_erro', v.erro);
  }
  storage.save('leads');
  return v;
}

// ─── Montagem ─────────────────────────────────────────────────────────────────
let fila = Promise.resolve();
const emAndamento = new Map(); // id → Promise
function montando(lead) { return Boolean(lead && emAndamento.has(lead.id)); }

/**
 * Monta (ou refaz) o site da empresa, em segundo plano e um por vez. Ao refazer, o link continua
 * o mesmo. Devolve a Promise da montagem (a tela acompanha pela etapa).
 * Erros da IA de chave, créditos ou limite sobem (o robô pausa ou espera); os outros viram o
 * projeto padrão, sem nota da IA.
 */
function preparar(lead, { motivo = 'site' } = {}) {
  if (emAndamento.has(lead.id)) return emAndamento.get(lead.id);
  if (!ia.configurada()) return Promise.reject(erro('config', 'Falta a chave da IA (ANTHROPIC_API_KEY) nas variáveis do Railway. Veja o README.'));
  if (!configurada()) return Promise.reject(erro('config', 'Falta o endereço público do sistema para os links dos sites (PREVIA_URL). Veja o README.'));
  const limite = limiteDoDia();
  if (limite) return Promise.reject(erro('limite', limite));
  etapa(lead, 'fila');
  const p = fila.then(() => montar(lead, { motivo }))
    .then((r) => {
      // A montagem terminou: a falha, a nova tentativa do robô e as interrupções seguidas ficam para trás
      if (r && (lead.previaFalha || lead.repetirFalha || lead.interrompidas)) {
        delete lead.previaFalha;
        delete lead.repetirFalha;
        delete lead.interrompidas;
        storage.save('leads');
      }
      return r;
    },
    (e) => { registrarFalha(lead, e); throw e; })
    .finally(() => {
      emAndamento.delete(lead.id);
      etapa(lead, null);
      if (lead.montagem) { delete lead.montagem; storage.save('leads'); }
    });
  fila = p.catch(() => {});
  emAndamento.set(lead.id, p);
  return p;
}

/** A montagem falhou: o motivo fica na empresa e aparece na aba Aprovar e na ficha. */
function registrarFalha(lead, e) {
  if (leads.find(lead.id) !== lead) return;
  const em = etapas.get(lead.id);
  const motivo = String((e && e.message) || e || 'Erro desconhecido.').slice(0, 300);
  if (lead.previa && lead.previa.situacao === 'montando') {
    // Parou com a página já começada: o próprio site fica com erro (o cartão mostra o motivo e o Refazer). A marca parou
    // diz ao robô que o site ficou sem nota por isso (ele monta de novo, uma vez: repeticaoDevida)
    lead.previa.situacao = 'com_erro';
    lead.previa.aviso = [lead.previa.aviso, `A montagem parou no meio: ${motivo}`].filter(Boolean).join(' ');
    lead.previa.parou = { em: new Date().toISOString(), tipo: (e && e.tipo) || 'erro', motivo };
    delete lead.previaFalha;
  } else {
    lead.previaFalha = {
      em: new Date().toISOString(),
      inicio: (lead.montagem && lead.montagem.inicio) || null, // o site que aparece pode ser o anterior
      etapa: em ? em.etapa : '', // id da etapa em que parou (fotos, projeto, conferindo...)
      motivo,
      tipo: (e && e.tipo) || 'erro'
    };
  }
  evento(lead, 'falha', motivo);
  storage.save('leads');
}

async function montar(lead, { motivo }) {
  if (leads.find(lead.id) !== lead) return null; // excluída enquanto esperava
  const limite = limiteDoDia();
  if (limite) throw erro('limite', limite);
  // Fica no disco enquanto monta: se o sistema reiniciar no meio (atualização, falta de memória),
  // ao voltar a empresa aparece como "montagem interrompida", com o botão Tentar de novo
  lead.montagem = { inicio: new Date().toISOString(), motivo };
  storage.save('leads');
  const antes = lead.previa || null;
  const slug = (antes && antes.slug) || novoSlug(lead);
  let custo = 0;
  const avisos = [];

  // 1. Fotos do Google: a lista ao vivo (src/fotos-google.js), só na memória. A IA não vê as fotos (regra do Google): a
  // escolha, a capa e o lugar de cada uma vêm só do tamanho, da orientação e de quem publicou. No site ficam guardadas
  // só a posição de cada foto na lista do Google e a orientação ({ i, o }); a página pede a lista de novo a cada visita
  etapa(lead, 'fotos');
  const lista = await fotosGoogle.vivo(lead.placeId);
  const escolhidas = escolherFotos(lead, lista);
  if (!lista && fotosGoogle.configurado() && regras.contarFotos(lead).total) avisos.push('O Google não mandou a lista de fotos agora: o site saiu sem as fotos do Google.');
  // Fotos reais (os sites novos do motor novo ganham a marca fotos: 2 no DNA: src/site/criativo/fotos.js): as fotos
  // autorizadas pela empresa primeiro (a IA vê cada uma e o que se vê nela) e as do Google depois, só pelos dados. Uma
  // lista só no site: as autorizadas { real: <id>, ... } e as do Google { i, o }
  const aprovadasAgora = motor.ligado(lead) ? fotosReais.aprovadas(lead) : [];
  const escolha = motor.ligado(lead) ? CF.escolher(lead, { reais: aprovadasAgora, google: escolhidas }) : null;
  const prontas = escolha ? escolha.fotos : escolhidas.map(f => ({ i: f.j, o: f.o }));
  // Os dados das fotos para a IA e para o motor: o tamanho, a orientação e se a própria empresa publicou (nada além
  // disso); nas autorizadas, também a função, o que se vê e as medidas da foto
  const dadosFotos = escolha ? escolha.dados : escolhidas.map(f => ({ o: f.o, w: f.w, h: f.h, daEmpresa: f.daEmpresa }));
  // O que a IA recebe sobre as fotos reais: as imagens só das autorizadas e o texto da escolha
  const paraIA = escolha
    ? { imagens: imagensReais(lead, escolha), textoFotos: CF.textoParaIA(escolha, lead, { capa: 'fotos.capa', itens: 'fotos.itens', abertura: 'a primeira dobra "tipografica"' }) }
    : {};
  // A capa e o lugar das fotos: pela escolha (fotos reais) ou pela regra fixa (a IA não viu as fotos do Google)
  const naRegra = (p) => (escolha ? CF.naRegra(p, escolha) : fotosVivo.fotosNaRegra(p, lead, dadosFotos));
  // Segunda chance (refazerSegundaChance): o site da 1ª tentativa (a cópia) ensina a IA (licoes) e a direção dele sai da
  // lista curta (evitar), para o site novo sair com outra direção
  const primeira = motivo === 'segunda' && lead.segundaChance && lead.segundaChance.copia ? lead.segundaChance.copia.previa : null;
  const dnaPrimeira = primeira ? DNA.criativoDe(primeira.projeto) : null;
  const evitar = dnaPrimeira ? { evitar: [dnaPrimeira.direcao] } : {};
  const contextoV3 = () => motor.contexto(lead, escolha ? { fotos: dadosFotos, fotos2: true, coresMarca: escolha.coresMarca, ...evitar } : { fotos: dadosFotos, ...evitar });

  // 2. Projeto da IA (ou o padrão do nicho). Com o motor novo ligado no nicho, o pedido novo: a direção criativa
  // própria da empresa, a partir da lista curta de direções pelos dados dela e dos DNAs dos últimos sites
  etapa(lead, 'projeto');
  let projeto;
  let origem = 'ia';
  const ctxV3 = motor.ligado(lead) ? contextoV3() : null;
  let bruto = {}; // a direção criativa como a IA mandou (o motor confere e completa)
  try {
    // As fotos do Google vão só como dados (semImagens): nenhuma imagem do Google segue para a IA
    const r = ctxV3
      ? await ia.projetarSiteV3(lead, { fotos: dadosFotos, semImagens: true, contexto: ctxV3, motivo, ...paraIA, ...(primeira ? { licoes: licoesDe(primeira) } : {}) })
      : await ia.projetarSite(lead, { fotos: dadosFotos, semImagens: true, recentes: recentes(lead), motivo });
    // A capa e o lugar das fotos pela regra (o texto alternativo: o da foto autorizada; o das do Google, neutro)
    projeto = naRegra(r.projeto);
    if (ctxV3) bruto = r.bruto || {};
    custo += r.custo;
  } catch (e) {
    if (FATAIS.includes(e.tipo)) { if (!antes) fotos.apagar(slug); throw e; }
    projeto = naRegra(pj.projetoPadrao(lead, { totalFotos: prontas.length }));
    origem = 'padrao';
    avisos.push(`A IA não montou o projeto (${String(e.message || e).slice(0, 160)}). Entrou o projeto padrão do nicho.`);
  }
  if (leads.find(lead.id) !== lead) { if (!antes) fotos.apagar(slug); return null; }
  registrarDia(lead, motivo); // conta no limite do dia só o site que chegou a ter projeto

  // 3. Montagem: o projeto vai para a página (o link continua o mesmo ao refazer)
  const agora = new Date();
  lead.previa = {
    versao: 2, slug, criadaEm: agora.toISOString(), expiraEm: new Date(agora.getTime() + VALIDADE_MS).toISOString(),
    versaoSite: ((antes && antes.versaoSite) || 0) + 1,
    fotos: prontas, contato: contato(), projeto, origem, aviso: avisos.join(' '), custo: 0,
    situacao: 'montando', qualidade: null, conferencia: null, capturas: [], validadaEm: null, linkErro: '', desativadaEm: null,
    historico: (antes && antes.historico) || [],
    aberturas: (antes && antes.aberturas) || 0,
    primeiraAberturaEm: (antes && antes.primeiraAberturaEm) || null,
    ultimaAberturaEm: (antes && antes.ultimaAberturaEm) || null,
    aberturasPainel: (antes && antes.aberturasPainel) || 0,
    primeiraAberturaPainelEm: (antes && antes.primeiraAberturaPainelEm) || null,
    ultimaAberturaPainelEm: (antes && antes.ultimaAberturaPainelEm) || null,
    // Fotos reais: as autorizadas aprovadas que esta montagem considerou (as aprovadas depois são as "fotos novas" que
    // o robô usa para refazer o site: esperaFotos)
    ...(escolha ? { reaisVistas: aprovadasAgora.map(f => f.id) } : {})
  };
  delete lead.aprovacao; // site novo: precisa de aprovação de novo
  // Site novo: a marca de separado era da versão de antes (a regra das fotos reais separa o site antigo que o robô ainda
  // não pode refazer; refeito, ele é avaliado de novo e volta a ser separado se não chegar ao padrão)
  delete lead.separado;
  // Odontologia: a estrutura própria da clínica entra no projeto antes da primeira conferência. Motor novo: o DNA
  // conferido (sem IA, a primeira direção da lista curta), a direção de hoje que o acompanha e a estrutura pelo plano
  const est = ctxV3 ? motor.criar(lead, projeto, { bruto, ctx: ctxV3, origem }) : estruturar(lead, projeto);
  // A regra das fotos reais: o site novo sai sempre do motor novo (só as fotos da empresa e nada desenhado no lugar de
  // foto). Se a estrutura dele não montar, a montagem para aqui (o site fica com erro, e o robô monta de novo uma vez) em
  // vez de sair a página de antes, com as imagens de banco e os desenhos
  if (ctxV3 && !DNA.criativoDe(est.projeto)) {
    const falhou = (est.eventos || []).find(ev => ev[0] === 'erro');
    throw erro('estrutura', `${falhou ? falhou[1].replace(/ O site saiu com a página de sempre\.$/, '') : 'A estrutura do motor novo não foi montada.'} O site não sai com a página de antes (a regra das fotos reais).`);
  }
  projeto = est.projeto;
  lead.previa.projeto = projeto;
  evento(lead, antes ? 'refeito' : 'criado', `${origem === 'ia' ? 'Projeto da IA' : 'Projeto padrão'}: ${pj.combinacao(projeto, lead)}`);
  for (const ev of est.eventos || (est.evento ? [est.evento] : [])) evento(lead, ...ev);
  // As fotos reais: quantas de cada tipo e a capa (depois da direção criativa e do plano, que vêm logo depois de "criado")
  if (escolha) {
    const capa = projeto.direcao && projeto.direcao.capa;
    evento(lead, 'fotos', `${escolha.reais} foto(s) autorizada(s) pela empresa e ${escolha.google} do Google; ${capa ? `capa: foto ${capa} (${capa <= escolha.reais ? 'autorizada' : 'do Google'})` : 'sem capa: abertura tipográfica'}. Nenhuma imagem de banco.`);
  }

  // Metodologia nova (ligada em Mensagens e IA), nos sites do motor novo: o ciclo de qualidade no lugar da revisão de
  // antes (src/site/ciclo.js). Ele confere, avalia com evidências, corrige só o que está ruim, confirma, publica a melhor
  // versão e valida o link; depois vem a mensagem, como sempre
  if (ciclo.metodologiaNova() && DNA.criativoDe(projeto)) {
    const r = await ciclo.executar(lead, { acao: 'ciclo', origem: motivo, naMontagem: { custo, avisos } }, ajudantes());
    if (!r || leads.find(lead.id) !== lead) return null;
    if (r.fatal) throw r.fatal;
    return mensagemDoSite(lead, motivo);
  }

  // 4 e 5. Conferência no navegador e revisão com nota (2 rodadas; a 3ª só para quem ficou com menor nota 8)
  const rodadas = [];
  let fatal = null;
  let atual = projeto;
  let restricoes = {}; // odontologia: o que a correção automática da estrutura pediu (vale também na melhoria)
  const semCorrecao = new Set(); // o que a correção automática da estrutura não resolve (não limita a nota: QO.semTetos)
  // Motor novo: os sites anteriores sem assinatura ganham a deles antes da comparação (poucos por vez)
  if (DNA.criativoDe(projeto)) await completarAssinaturas(lead);
  for (let n = 1; n <= RODADA_EXTRA; n++) {
    lead.previa.projeto = atual;
    storage.save('leads');
    etapa(lead, 'conferindo', n);
    const pasta = path.join(fotos.pastaDaPrevia(slug), `rodada-${n}`);
    fs.rmSync(pasta, { recursive: true, force: true });
    // Odontologia: os limites das medições se ajustam ao padrão de qualidade, quando há (nunca mais exigentes que ele).
    // Todos: a assinatura visual do site (a comparação com os sites anteriores)
    let conf = await qa.conferir(urlLocal(slug), { pasta, ...opcoesDaConferencia(lead) });
    // Motor novo: o estilo exclusivo da IA que quebrou alguma coisa sai, e a página é conferida de novo sem ele
    ({ projeto: atual, conf } = await semEstiloQueQuebra(lead, atual, conf, { slug, pasta }));
    // Motor novo: o site mais parecido entre os anteriores
    let sem = semelhancaDe(lead, atual, conf);
    // Odontologia, na primeira rodada: os problemas de estrutura medidos são corrigidos sem IA e o site é conferido
    // de novo (fica a versão que mediu melhor); só depois vem a revisão. Motor novo: o parecido demais também
    if (n === 1 && conf.disponivel && (ehOdonto(lead) || DNA.criativoDe(atual)) && (atual.arte || DNA.criativoDe(atual)) && leads.find(lead.id) === lead) {
      const aj = await ajustarEstrutura(lead, atual, conf, { slug, pasta, restricoes, sem, semCorrecao });
      if (aj) ({ projeto: atual, conf, restricoes, sem } = aj);
    }
    // Os problemas de estrutura sem correção possível (na 1ª rodada) não limitam a nota em nenhuma rodada
    if (semCorrecao.size) conf = require('./site/qa-odontologia').semTetos(conf, semCorrecao);
    if (sem) evento(lead, 'semelhanca', `Rodada ${n}: ${SEM.texto(sem)}.`);
    const parecido = Boolean(sem && sem.parecido);
    let rev = null;
    let revErro = '';
    // Odontologia: a revisão compara com o padrão de qualidade, quando há (a régua e as capturas dele vão antes)
    const padrao = ehOdonto(lead) ? padraoQ.paraRevisao() : null;
    if (conf.disponivel) {
      etapa(lead, 'revisando', n);
      try {
        // Motor novo: a revisão vê também a primeira dobra dos 2 sites anteriores mais parecidos
        const vizinhos = await vizinhosParaRevisao(lead, atual, conf);
        const r = await ia.revisarSite(lead, { projeto: atual, qa: conf, capturas: revisao.capturasParaIA(pasta), padrao, vizinhos });
        rev = r.json;
        custo += r.custo;
      } catch (e) {
        if (FATAIS.includes(e.tipo)) fatal = e;
        revErro = String(e.message || e).slice(0, 200);
      }
    }
    const qualidade = revisao.combinar(rev, conf);
    const situacao = revisao.situacao(conf, qualidade);
    rodadas.push({ n, projeto: atual, origem, qa: conf, qualidade, situacao, pasta, revErro, sem, rev });
    evento(lead, 'conferido', `Rodada ${n}: ${conf.disponivel ? (conf.ok ? 'sem erros técnicos' : `${conf.erros.length} erro(s) técnico(s)`) : 'sem navegador no servidor'}${conf.avisos.length ? `, ${conf.avisos.length} aviso(s)` : ''}.`);
    if (qualidade.media !== null) evento(lead, 'nota', `Rodada ${n}: média ${String(qualidade.media).replace('.', ',')}, menor ${qualidade.minima}${qualidade.abaixo.length ? ` (abaixo de 9: ${qualidade.abaixo.map(id => revisao.NOMES[id]).join(', ')})` : ''}.${padrao ? ' Comparada com o padrão de qualidade.' : ''}`);
    else if (revErro) evento(lead, 'erro', `Revisão da IA: ${revErro}`);
    // Motor novo: parecido demais com um site anterior também pede a melhoria (com o motivo). Depois da 2ª rodada, só
    // quem ficou perto (menor nota 8) ganha a 3ª
    const ultima = n >= MAX_RODADAS && (n >= RODADA_EXTRA || !maisUmaRodada(rodadas));
    if ((situacao === 'publicada' && !parecido) || ultima || fatal || !conf.disponivel || leads.find(lead.id) !== lead) break;
    // A 3ª rodada parte da melhor rodada até aqui (a 2ª pode ter ficado pior que a 1ª)
    const base = n >= MAX_RODADAS ? rodadas.reduce((m, r) => melhorRodada(m, r), null) : rodadas[rodadas.length - 1];
    if (base !== rodadas[rodadas.length - 1]) ({ projeto: atual, origem } = base);
    const problemas = revisao.problemasParaRefazer(base.qualidade, base.qa);
    const baseParecida = Boolean(base.sem && base.sem.parecido);
    if (baseParecida) problemas.push(`O site ficou ${SEM.texto(base.sem, { semNome: true })}.`);
    // Motor novo: o estilo exclusivo que saiu nesta rodada (a melhoria não repete o que quebrou)
    const tirado = (DNA.criativoDe(atual) || {}).estiloTirado || [];
    if (tirado.length) problemas.push(`O estilo exclusivo (css) desta versão saiu porque quebrou a página: ${tirado.slice(0, 3).join('; ')}. Se escrever outro, não mexa na visibilidade, no tamanho, na posição nem no contraste dos textos, dos avisos e dos botões.`);
    if (!problemas.length || (base.origem === 'padrao' && !base.rev)) break;
    if (n >= MAX_RODADAS) evento(lead, 'rodada_extra', `Menor nota 8 (rodada ${base.n}): mais uma rodada de melhoria e revisão, a partir dela.`);
    etapa(lead, 'melhorando', n);
    try {
      // Odontologia: a IA vê de novo as estruturas dos últimos sites, e o montador confere a estrutura nova. Motor
      // novo: a IA recebe o resumo da direção (sem o estilo exclusivo) e os textos, e pode mudar a direção visual
      let estM;
      if (DNA.criativoDe(atual)) {
        const ctx = ctxV3 || contextoV3();
        // Personalização abaixo de 9: a direção dos 2 sites anteriores mais parecidos, para a composição se afastar deles
        const pers = base.qualidade.notas.personalizacao;
        const vizinhos = pers && pers.nota !== null && pers.nota < revisao.META && base.qa.assinatura
          ? SEM.paraIAPersonalizacao(SEM.maisParecidos(base.qa.assinatura, DNA.criativoDe(atual), SEM.vizinhos(lead, leads.all()), 2)) : '';
        const avisoSem = [baseParecida ? SEM.paraIA(base.sem) : '', vizinhos].filter(Boolean).join('\n');
        const r = await ia.projetarSiteV3(lead, { fotos: dadosFotos, semImagens: true, contexto: ctx, anterior: { criativo: atual.criativo, textos: atual.textos }, problemas, revisao: base.rev ? base.rev.resumo : '', parecido: avisoSem, motivo: 'melhoria', ...paraIA });
        custo += r.custo;
        estM = motor.criar(lead, naRegra(r.projeto), { bruto: r.bruto, ctx, origem: 'ia', restricoes });
      } else {
        const r = await ia.projetarSite(lead, { fotos: dadosFotos, semImagens: true, anterior: atual, problemas, revisao: base.rev ? base.rev.resumo : '', motivo: 'melhoria', ...(ehOdonto(lead) ? { recentes: recentes(lead) } : {}) });
        custo += r.custo;
        estM = estruturar(lead, naRegra(r.projeto), { restricoes });
      }
      atual = estM.projeto;
      origem = 'ia';
      evento(lead, 'melhorado', `${problemas.length} ponto(s) para corrigir: ${problemas.slice(0, 3).join(' | ').slice(0, 240)}`);
      for (const ev of estM.eventos || (estM.evento ? [estM.evento] : [])) evento(lead, ...ev);
    } catch (e) {
      if (FATAIS.includes(e.tipo)) fatal = e;
      avisos.push(`A melhoria do projeto falhou (${String(e.message || e).slice(0, 120)}).`);
      break;
    }
  }
  if (leads.find(lead.id) !== lead) return null;

  // A melhor rodada fica (com as capturas dela); no motor novo, a que não ficou parecida com um site anterior vem antes
  const escolhida = rodadas.reduce((m, r) => melhorRodada(m, r), null);
  const dirCapturas = path.join(fotos.pastaDaPrevia(slug), 'capturas');
  fs.rmSync(dirCapturas, { recursive: true, force: true });
  if (fs.existsSync(escolhida.pasta)) fs.renameSync(escolhida.pasta, dirCapturas);
  for (const r of rodadas) fs.rmSync(r.pasta, { recursive: true, force: true });
  // Odontologia: a página inteira legível foi só para a revisão (o celular em folhas e o computador em partes)
  if (escolhida.qa && escolhida.qa.odonto && fs.existsSync(dirCapturas)) {
    for (const f of fs.readdirSync(dirCapturas)) if (/^(celular-folha|computador-parte)-\d+\.jpg$/.test(f)) fs.rmSync(path.join(dirCapturas, f), { force: true });
  }
  const c = escolhida.qa;
  Object.assign(lead.previa, {
    projeto: escolhida.projeto,
    origem: escolhida.origem, // por rodada: a estrutura ajustada continua com a origem do projeto (IA ou padrão)
    situacao: escolhida.situacao,
    // regua: a revisão de hoje (revisao.REGUA); os sites revisados antes dela não têm (o robô refaz os que ficaram com 8)
    qualidade: { ...escolhida.qualidade, rodadas: rodadas.length, rodada: escolhida.n, semConferencia: !c.disponivel, revisaoErro: escolhida.revErro, regua: revisao.REGUA },
    conferencia: conferenciaGuardada(c),
    capturas: c.capturas || [],
    aviso: avisos.join(' '),
    custo: Math.round(custo * 1e6) / 1e6,
    // A assinatura visual (só ela, cerca de 2 KB: as imagens vencem com o site) e, no motor novo, o mais parecido
    ...(c.assinatura ? { assinatura: c.assinatura } : {}),
    ...(DNA.criativoDe(escolhida.projeto) && escolhida.sem ? { semelhanca: SEM.paraGuardar(escolhida.sem) } : {})
  });
  delete lead.previa.reconferir; // a conferência é nova
  if (escolhida.sem && escolhida.sem.parecido && DNA.criativoDe(escolhida.projeto)) {
    evento(lead, 'semelhanca', `Ficou ${SEM.texto(escolhida.sem)}. O site aparece em Aprovar com o aviso e não sai sozinho pelo envio automático.`);
  }
  storage.save('leads');

  // 6. Publicação: o link público precisa abrir de verdade
  etapa(lead, 'publicando');
  const v = await validarLink(lead);
  if (v.ok) {
    lead.previa.validadaEm = new Date().toISOString();
    evento(lead, 'publicado', `${SITUACOES[lead.previa.situacao]}. Link: ${urlPublica(lead)}`);
    evento(lead, 'link', 'A página, o estilo, o script e a capa abriram pelo link público.');
  } else {
    lead.previa.situacao = 'com_erro';
    lead.previa.linkErro = v.erro;
    evento(lead, 'link_erro', v.erro);
  }
  evento(lead, 'liberacao', textoLiberacao(lead));
  storage.save('leads');
  if (fatal) throw fatal;
  return mensagemDoSite(lead, motivo);
}

/** 7. A mensagem, já com o link (o site sem erro e a empresa ainda sem mensagem enviada). */
async function mensagemDoSite(lead, motivo) {
  if (lead.previa.situacao !== 'com_erro' && !lead.contactedAt) {
    etapa(lead, 'mensagem');
    try {
      await ia.preparar(lead, { nova: true, motivo });
      evento(lead, 'mensagem', 'Mensagem escrita com o link do site.');
    } catch (e) {
      evento(lead, 'mensagem_erro', String(e.message || e).slice(0, 200));
      if (FATAIS.includes(e.tipo)) throw e;
    }
  }
  return lead.previa;
}

// ─── Metodologia nova de qualidade (src/site/ciclo.js) ────────────────────────
/** As funções da prévia que o ciclo usa (conferir, ajustar a estrutura, validar o link, o histórico...). */
function ajudantes() {
  return {
    etapa, evento, urlLocal, urlPublica, opcoesDaConferencia, semEstiloQueQuebra, ajustarEstrutura, semelhancaDe, vizinhosParaRevisao,
    completarAssinaturas, validarLink, conferenciaGuardada, textoLiberacao, statusMontado, SITUACOES,
    // Odontologia: a avaliação compara o acabamento com o padrão de qualidade, quando há
    padraoDaRevisao: (lead) => (ehOdonto(lead) ? padraoQ.paraRevisao() : null)
  };
}

/**
 * A metodologia nova no site desta empresa (os botões do painel e o robô): "ciclo" (Avaliar e corrigir), as correções
 * focadas (Melhorar impacto visual, Corrigir versão mobile...) e "reavaliar" (só avalia). Na fila da montagem, um por
 * vez. Devolve a Promise do ciclo (a tela acompanha pela etapa). Os erros da IA de chave, créditos ou limite sobem
 * depois de a melhor versão até ali ficar publicada (o robô pausa ou espera).
 */
function qualidade(lead, { acao = 'ciclo', origem = 'manual' } = {}) {
  if (emAndamento.has(lead.id)) return Promise.reject(erro('', 'O site desta empresa está sendo montado ou corrigido agora.', 409));
  if (!ciclo.ACOES.includes(acao)) return Promise.reject(erro('', 'Ação desconhecida.', 400));
  if (!ia.configurada()) return Promise.reject(erro('config', 'Falta a chave da IA (ANTHROPIC_API_KEY) nas variáveis do Railway. Veja o README.'));
  if (!configurada()) return Promise.reject(erro('config', 'Falta o endereço público do sistema para os links dos sites (PREVIA_URL). Veja o README.'));
  const nao = ciclo.motivoParaNao(lead, acao) || (desativada(lead) ? 'O site desta empresa está desativado. Reative antes.' : !valida(lead) ? 'O site desta empresa venceu. Clique em Refazer site.' : '');
  if (nao) return Promise.reject(erro('', nao, 409));
  if (!qa.disponivel()) return Promise.reject(erro('', 'A avaliação nova precisa do navegador no servidor (Chromium), que não está instalado.', 503));
  const limite = ia.limiteAtingido();
  if (limite) return Promise.reject(erro('limite', limite));
  // O seu clique (Avaliar e corrigir, as correções focadas, Reavaliar): o site volta para o robô (sai dos separados)
  if (origem === 'manual') limparMarcasDoRobo(lead);
  etapa(lead, 'fila_qualidade');
  const p = fila.then(async () => {
    if (leads.find(lead.id) !== lead) return null; // excluída enquanto esperava
    const m = ciclo.motivoParaNao(lead, acao); // enviada ou refeita enquanto esperava
    if (m) throw erro('', m, 409);
    const r = await ciclo.executar(lead, { acao, origem }, ajudantes());
    if (r && r.fatal) throw r.fatal;
    return r;
  }).finally(() => {
    emAndamento.delete(lead.id);
    etapa(lead, null);
    if (lead.cicloQualidade) voltarDoCiclo(lead, 'parou no meio');
  });
  fila = p.catch(() => {});
  emAndamento.set(lead.id, p);
  return p;
}

/** O ciclo não terminou (erro inesperado ou o sistema reiniciou): o site volta a ser o de antes dele. */
function voltarDoCiclo(lead, motivo) {
  const c = lead.cicloQualidade;
  delete lead.cicloQualidade;
  if (c && c.projeto && lead.previa) {
    lead.previa.projeto = c.projeto;
    evento(lead, 'qualidade', `A avaliação e correção não terminou (${motivo}): o site continua como estava antes dela.`);
  }
  storage.save('leads');
}

/** As versões do site para o painel (os ciclos, as notas de cada versão, as correções e as capturas que ficaram). */
function versoes(lead) {
  // O número da versão recomeça quando o site é feito de novo: a data da versão no endereço evita a captura antiga do cache
  return ciclo.paraPainel(lead, (n, nome, v) => `/api/leads/${encodeURIComponent(lead.id)}/previa/versoes/${n}/captura/${encodeURIComponent(nome)}?e=${Date.parse(v.em) || 0}`);
}

/** Ao iniciar: prévias antigas ganham projeto (sem IA) e montagens interrompidas viram erro. */
function iniciar() {
  // Uma vez só: as fotos do Google deixam de ficar guardadas no servidor (src/migracao-fotos-google.js). Roda antes de
  // qualquer outra coisa mexer nas empresas (tudo aqui é síncrono: nenhuma alteração entra no meio)
  try {
    migracaoFotos.migrar({ pastasCopia: PASTAS_COPIA, padrao: padraoQ });
  } catch (e) {
    console.error('[fotos do Google] a migração falhou (tenta de novo no próximo início):', e.message);
  }
  // Uma vez só: os sites avaliados com a conferência errada voltam para o robô de qualidade (marcarReconferir)
  try {
    marcarReconferir();
  } catch (e) {
    console.error('[qualidade] a marca dos sites para avaliar de novo falhou:', e.message);
  }
  // Uma vez só: as pizzarias feitas antes ganham os pedidos online e voltam para o robô de qualidade (marcarPedidosOnline)
  try {
    marcarPedidosOnline();
  } catch (e) {
    console.error('[pedidos] a marca dos pedidos online nas pizzarias feitas antes falhou:', e.message);
  }
  // Uma vez só: os sites com as fotos reais feitos antes da regra perdem os desenhos no lugar de foto (marcarSoFotosReais)
  try {
    marcarSoFotosReais();
  } catch (e) {
    console.error('[fotos] a marca da regra das fotos reais nos sites feitos antes falhou:', e.message);
  }
  // Uma vez só: os sites abaixo do padrão ganham a composição da primeira dobra na tela e voltam para o robô (marcarComposicao)
  try {
    marcarComposicao();
  } catch (e) {
    console.error('[semelhança] a composição da primeira dobra nos sites feitos antes falhou:', e.message);
  }
  let mudou = false;
  const agoraIso = new Date().toISOString();
  for (const l of leads.all()) {
    // O sistema reiniciou no meio de um "refazer" do robô (o padrão novo, o motor novo ou a correção nova dos sites com 8):
    // o site anterior volta (refazerComCopia)
    for (const marca of Object.keys(REFAZER)) {
      if (l[marca] && l[marca].copia) {
        if (marca === 'segundaChance') {
          // A segunda chance não é gasta por um reinício: a cópia volta e o robô tenta de novo. Depois de 2 reinícios
          // seguidos no meio dela, conta como tentada (a própria montagem pode estar derrubando o servidor)
          const n = (l[marca].interrupcoes || 0) + 1;
          voltarCopia(l, n >= MAX_INTERRUPCOES ? `o sistema reiniciou no meio ${n} vezes seguidas` : '', marca);
          if (n < MAX_INTERRUPCOES) l[marca] = { interrupcoes: n };
        } else voltarCopia(l, 'o sistema reiniciou no meio', marca);
        mudou = true;
      }
    }
    if (l.cicloQualidade) {
      voltarDoCiclo(l, 'o sistema reiniciou no meio');
      mudou = true;
    }
    // O ciclo de qualidade do robô parou no meio por um reinício: o robô tenta de novo (até 2 reinícios seguidos)
    if (l.qualidadeRobo && l.qualidadeRobo.inicio && !l.qualidadeRobo.tentadoEm) {
      const n = (l.qualidadeRobo.interrupcoes || 0) + 1;
      l.qualidadeRobo = n >= MAX_INTERRUPCOES
        ? { tentadoEm: agoraIso, resultado: 'erro', motivo: `o sistema reiniciou no meio ${n} vezes seguidas` }
        : { interrupcoes: n };
      mudou = true;
    }
    if (l.montagem) {
      l.previaFalha = {
        em: agoraIso, inicio: l.montagem.inicio || null, etapa: '', tipo: 'interrompida',
        motivo: 'A montagem foi interrompida porque o sistema reiniciou (por exemplo, numa atualização). Nada foi enviado.'
      };
      // As interrupções seguidas (o robô tenta de novo até 2: repeticaoDevida)
      l.interrompidas = (l.interrompidas || 0) + 1;
      delete l.montagem;
      mudou = true;
    }
    const p = l.previa;
    if (!p) continue;
    if (!p.projeto) {
      try {
        p.projeto = pj.projetoDeTextos(l, p.textos, { totalFotos: (p.fotos || []).length });
        p.versao = 1;
        mudou = true;
      } catch (e) { console.error('[prévia] não consegui adaptar a prévia antiga de', l.id, e.message); }
    }
    if (p.situacao === 'montando') {
      p.situacao = 'com_erro';
      p.aviso = 'A montagem foi interrompida (o sistema reiniciou). Clique em Refazer site.';
      (p.historico || (p.historico = [])).push({ em: agoraIso, tipo: 'interrompido', detalhe: p.aviso });
      // Sem nota porque parou no meio: o robô monta de novo (repeticaoDevida)
      p.parou = { em: agoraIso, tipo: 'interrompida', motivo: p.aviso };
      delete l.previaFalha; // o próprio site já diz o que houve
      mudou = true;
    }
  }
  if (mudou) storage.save('leads');
  limparVencidas();
  const t = setInterval(limparVencidas, 6 * 3600000);
  if (t.unref) t.unref();
}

/** Apaga fotos e capturas das prévias vencidas há mais de 1 dia (a página só mostra o aviso). */
function limparVencidas(now = Date.now()) {
  let mudou = false;
  for (const l of leads.all()) {
    const p = l.previa;
    if (!p || p.arquivosApagados || Date.parse(p.expiraEm) > now - 86400000) continue;
    if (montando(l)) continue;
    fotos.apagar(p.slug);
    p.arquivosApagados = true;
    mudou = true;
  }
  if (mudou) storage.save('leads');
}

// ─── Mensagem, aprovação e ações ──────────────────────────────────────────────
/**
 * Botão "Escrever a mensagem" da ficha: com a prévia ligada e sem site pronto, monta o site
 * (em segundo plano: a mensagem sai no fim); com o site pronto, escreve só a mensagem.
 */
async function prepararTudo(lead, opts = {}) {
  if (ligada() && !lead.contactedAt && !desativada(lead) && !(lead.previa && lead.previa.versao === 2 && valida(lead))) {
    // Erros na hora (chave, limite do dia) aparecem já; a montagem segue sozinha
    const montagem = preparar(lead, { motivo: opts.motivo || 'manual' });
    await Promise.race([montagem, new Promise(r => setTimeout(r, 300))]);
    montagem.catch(e => console.error('[prévia]', lead.id, e.message));
    return { montando: true };
  }
  return ia.preparar(lead, opts);
}

const hash = (s) => crypto.createHash('sha1').update(String(s || '')).digest('hex').slice(0, 16);

/**
 * A nota que a aprovação viu: o método, a média, a menor nota, a confirmação e a rodada da avaliação guardada. Uma
 * avaliação nova do mesmo site (sem mudar a página: a reavaliação, o ciclo que só avalia) muda o carimbo.
 */
function carimboDaNota(lead) {
  const q = (lead && lead.previa && lead.previa.qualidade) || {};
  return hash(JSON.stringify([q.metodo || '', Number.isFinite(q.media) ? q.media : null, Number.isFinite(q.minima) ? q.minima : null, Boolean(q.confirmada), q.versao || 0, q.rodada || 0, q.rodadas || 0]));
}

/**
 * Aprovado e ainda vale (mesmo site e mesma mensagem da aprovação, site pronto). Abaixo do padrão, a aprovação só vale
 * para a nota que você viu ao aprovar ("Aprovar mesmo assim?"): se o site foi avaliado de novo depois dela (a mesma
 * página, outra nota), ou se você aprovou quando ele estava no padrão e a nota caiu, a aprovação deixa de valer e o
 * site volta para a sua aprovação. Assim o robô nunca manda um site com nota abaixo de 9 que você não viu.
 */
function aprovada(lead) {
  const a = lead && lead.aprovacao;
  if (!a || !lead.ia || !lead.ia.mensagem || a.mensagem !== hash(lead.ia.mensagem)) return false;
  if (!ia.pronta(lead)) return false;
  if (ligada()) {
    if (!(a.versaoSite !== null && Boolean(lead.previa) && lead.previa.versaoSite === a.versaoSite && pronta(lead))) return false;
    return noPadrao(lead) || aprovacaoDaNota(lead);
  }
  return true;
}
/**
 * A aprovação deixou de valer só pela nota (a mesma página e a mesma mensagem, mas o site está abaixo do padrão com uma
 * nota que você não aprovou): a ficha avisa e pede a aprovação de novo.
 */
function aprovacaoPerdidaPelaNota(lead) {
  const a = lead && lead.aprovacao;
  if (!a || !ligada() || !lead.ia || !lead.ia.mensagem || a.mensagem !== hash(lead.ia.mensagem) || !lead.previa) return false;
  return lead.previa.versaoSite === a.versaoSite && !noPadrao(lead) && !aprovacaoDaNota(lead);
}
/** A aprovação abaixo do padrão foi dada para a nota de agora (você viu esta nota e aprovou mesmo assim)? */
function aprovacaoDaNota(lead) {
  const a = lead && lead.aprovacao;
  return Boolean(a && a.abaixo === true && a.nota === carimboDaNota(lead));
}

/** Você aprova o site e a mensagem (texto editado na tela vira a mensagem, como está). */
function aprovar(lead, { mensagem } = {}) {
  if (lead.contactedAt) throw erro('', 'Esta empresa já recebeu mensagem.', 409);
  if (montando(lead)) throw erro('', 'O site desta empresa ainda está sendo montado.', 409);
  if (ligada()) {
    if (!lead.previa || lead.previa.versao !== 2) throw erro('', 'Esta empresa ainda não tem o site novo. Clique em Refazer site.', 409);
    if (desativada(lead)) throw erro('', 'O site desta empresa está desativado. Reative antes de aprovar.', 409);
    // Reprovado (erro crítico): não pode ser aprovado nem enviado
    if (status(lead) === 'reprovado') throw erro('', 'O site foi reprovado (erro técnico) e não pode ser enviado. Refaça o site.', 409);
    if (!pronta(lead)) throw erro('', 'O site desta empresa não está pronto (link não validado ou vencido). Valide o link ou refaça o site.', 409);
  }
  const atual = ia.pronta(lead);
  const texto = typeof mensagem === 'string' ? mensagem.replace(/\r\n/g, '\n').trim() : '';
  if (texto && texto !== String(atual || '').trim()) {
    // A mensagem editada precisa levar o link do site (é ele que a empresa vai abrir); a da barbearia, também o do painel
    const semPainel = texto.split(urlPainel(lead) || regras.TOKEN_PAINEL).join(' ');
    if (ligada() && !semPainel.includes(urlPublica(lead)) && !texto.includes(regras.TOKEN_LINK)) throw erro('', `A mensagem precisa ter o link do site, numa linha própria: ${urlPublica(lead)}`, 400);
    if (ligada() && urlPainel(lead) && !texto.includes(urlPainel(lead)) && !texto.includes(regras.TOKEN_PAINEL)) throw erro('', `A mensagem precisa ter também o link do painel, numa linha própria: ${urlPainel(lead)}`, 400);
    ia.editar(lead, texto);
  } else if (!atual) throw erro('', 'A mensagem desta empresa ainda não foi escrita.', 409);
  // A nota que você viu: abaixo do padrão, a aprovação só vale para ela (aprovada)
  lead.aprovacao = {
    em: new Date().toISOString(), versaoSite: ligada() ? lead.previa.versaoSite : null, mensagem: hash(lead.ia.mensagem),
    ...(ligada() ? { nota: carimboDaNota(lead), abaixo: !noPadrao(lead) } : {})
  };
  if (lead.refazerFotos) delete lead.refazerFotos.aprovar; // o site refeito com as fotos novas foi aprovado por você
  limparMarcasDoRobo(lead); // aprovado por você: sai dos separados
  if (lead.previa) evento(lead, 'aprovado', `Site versão ${lead.previa.versaoSite || 1} e mensagem aprovados.`);
  storage.save('leads');
  return lead.aprovacao;
}

function desaprovar(lead) {
  delete lead.aprovacao;
  storage.save('leads');
}

function desativar(lead) {
  if (!lead.previa) throw erro('', 'Esta empresa não tem site.', 404);
  if (montando(lead)) throw erro('', 'O site ainda está sendo montado.', 409);
  lead.previa.desativadaEm = new Date().toISOString();
  delete lead.aprovacao;
  evento(lead, 'desativado', 'A página passa a mostrar "demonstração indisponível".');
  return lead.previa;
}

function reativar(lead) {
  if (!lead.previa) throw erro('', 'Esta empresa não tem site.', 404);
  lead.previa.desativadaEm = null;
  evento(lead, 'reativado', 'A página voltou ao ar.');
  return lead.previa;
}

async function exportar(lead, { semFotos = false } = {}) {
  if (!lead.previa || !lead.previa.projeto) throw erro('', 'Esta empresa ainda não tem site.', 404);
  // base: o agendamento de verdade da barbearia (versão oficial); semFotos: a sua confirmação para exportar um site com
  // as fotos reais sem nenhuma foto autorizada pela empresa
  const r = await exportador.exportar(lead, { base: base(), semFotos });
  evento(lead, 'exportado', `${r.nome} (${r.arquivos.length} arquivos).`);
  return r;
}

/** Barbearia: o painel do dono aberto (contado à parte do site). */
function registrarAberturaPainel(lead) {
  const p = lead.previa;
  const agora = new Date().toISOString();
  p.aberturasPainel = (p.aberturasPainel || 0) + 1;
  if (!p.primeiraAberturaPainelEm) {
    p.primeiraAberturaPainelEm = agora;
    if (lead.contactedAt) evento(lead, 'aberto_painel', 'A empresa abriu o painel pela primeira vez.');
  }
  p.ultimaAberturaPainelEm = agora;
  storage.save('leads');
}

function registrarAbertura(lead) {
  const p = lead.previa;
  const agora = new Date().toISOString();
  p.aberturas = (p.aberturas || 0) + 1;
  if (!p.primeiraAberturaEm) {
    p.primeiraAberturaEm = agora;
    if (lead.contactedAt) evento(lead, 'aberto', 'A empresa abriu o site pela primeira vez.');
  }
  p.ultimaAberturaEm = agora;
  storage.save('leads');
}

/** Envio feito: entra no histórico do site. */
function registrarEnvio(lead) {
  if (lead.previa) evento(lead, 'enviado', `Mensagem enviada com o link ${urlPublica(lead)}.`);
}

const capturaUrl = (lead, nome) => `/api/leads/${encodeURIComponent(lead.id)}/previa/captura/${encodeURIComponent(nome)}?v=${(lead.previa && lead.previa.versaoSite) || 0}`;
/** Arquivo de uma captura (só as da lista da prévia). */
function arquivoCaptura(lead, nome) {
  const p = lead && lead.previa;
  if (!p || !(p.capturas || []).includes(nome) || !/^[a-z0-9-]+\.jpg$/.test(nome)) return '';
  const f = path.join(fotos.pastaDaPrevia(p.slug), 'capturas', nome);
  return fs.existsSync(f) ? f : '';
}

/** Resumo para a ficha, para a lista e para a aba Aprovar. */
function info(lead) {
  const p = lead && lead.previa;
  const em = lead && etapas.get(lead.id);
  const comum = {
    configurada: configurada(), ligada: ligada(), montando: montando(lead),
    etapa: em ? { id: em.etapa, texto: ETAPAS[em.etapa], rodada: em.rodada, desde: em.desde } : null,
    falha: (lead && lead.previaFalha) || null
  };
  if (!p) return { existe: false, valida: false, criando: comum.montando, status: status(lead), statusTexto: revisao.STATUS[status(lead)], ...comum };
  const pr = p.projeto || {};
  return {
    existe: true, ...comum, criando: comum.montando, versao: p.versao || 1, versaoSite: p.versaoSite || 1,
    valida: valida(lead), pronta: pronta(lead), url: urlPublica(lead), urlPainel: urlPainel(lead), criadaEm: p.criadaEm, expiraEm: p.expiraEm,
    aberturas: p.aberturas || 0, primeiraAberturaEm: p.primeiraAberturaEm || null, ultimaAberturaEm: p.ultimaAberturaEm || null,
    aberturasPainel: p.aberturasPainel || 0, primeiraAberturaPainelEm: p.primeiraAberturaPainelEm || null, ultimaAberturaPainelEm: p.ultimaAberturaPainelEm || null,
    origem: p.origem || 'ia', aviso: p.aviso || '', fotos: (p.fotos || []).length, custo: p.custo || 0,
    situacao: p.versao === 2 ? p.situacao : 'antiga', situacaoTexto: p.versao === 2 ? SITUACOES[p.situacao] || '' : 'Site do modelo antigo',
    status: status(lead), statusTexto: revisao.STATUS[status(lead)], liberacao: liberacao(lead), metaMedia: revisao.META_MEDIA,
    qualidade: p.qualidade ? {
      media: p.qualidade.media, minima: p.qualidade.minima, abaixo: p.qualidade.abaixo, resumo: p.qualidade.resumo, pontosFortes: p.qualidade.pontosFortes,
      rodadas: p.qualidade.rodadas, semConferencia: p.qualidade.semConferencia, revisaoErro: p.qualidade.revisaoErro || '',
      notas: revisao.CRITERIOS.map(c => ({ id: c.id, nome: c.nome, ...(p.qualidade.notas[c.id] || {}) })),
      // A avaliação nova (com evidências): confirmada por uma segunda avaliação? E o ciclo que a produziu
      metodo: p.qualidade.metodo || 'revisao', confirmada: Boolean(p.qualidade.confirmada), versao: p.qualidade.versao || null, ciclo: p.qualidade.ciclo || null,
      reescrever: (p.qualidade.reescrever || []).slice(0, 8), inventado: p.qualidade.inventado || []
    } : null,
    conferencia: p.conferencia ? {
      disponivel: p.conferencia.disponivel, ok: p.conferencia.ok, erros: p.conferencia.erros, avisos: p.conferencia.avisos, interacoes: p.conferencia.interacoes, medidas: p.conferencia.medidas,
      // As evidências da conferência nova (o painel mostra cada teste e as medições do celular lento)
      testes: p.conferencia.testes || null, telas: p.conferencia.telas || null, escondidos: p.conferencia.escondidos || [],
      desempenho: (p.conferencia.uso && p.conferencia.uso.desempenho) || null, carregamento: (p.conferencia.uso && p.conferencia.uso.carregamento) || null,
      rolagem: (p.conferencia.uso && p.conferencia.uso.rolagem) || null, textos: p.conferencia.textos || null
    } : null,
    // A metodologia nova: os botões (Avaliar e corrigir, as correções focadas e Reavaliar) e o robô
    metodologia: {
      nova: ciclo.metodologiaNova(), rodadas: ciclo.opcoes().rodadas, emCiclo: Boolean(lead.cicloQualidade),
      corrigir: ciclo.motivoParaNao(lead, 'ciclo'), reavaliar: ciclo.motivoParaNao(lead, 'reavaliar'),
      esperaRobo: esperaQualidade(lead),
      // A nota guardada veio da conferência errada (marcarReconferir): o site vai ser avaliado de novo
      reconferir: Boolean(p.reconferir), reconferirMotivo: (p.reconferir && p.reconferir.motivo) || ''
    },
    capturas: (p.capturas || []).map(nome => ({ nome, url: capturaUrl(lead, nome) })), capturasApagadas: Boolean(p.capturasApagadas),
    validadaEm: p.validadaEm || null, linkErro: p.linkErro || '', desativadaEm: p.desativadaEm || null,
    analise: pr.analise ? { segmento: pr.analise.segmento, publico: pr.analise.publico, dor: pr.analise.dor, acao: pr.analise.acao, posicionamento: pr.analise.posicionamento, oportunidades: pr.analise.oportunidades } : null,
    estilo: pr.direcao ? pr.direcao.estilo : '', combinacao: pj.combinacao(pr, lead),
    aprovada: aprovada(lead), aprovadaEm: lead.aprovacao ? lead.aprovacao.em : null, aprovacaoPerdidaPelaNota: aprovacaoPerdidaPelaNota(lead),
    ...(ehOdonto(lead) ? { padrao: infoPadrao(lead) } : {}),
    ...infoCriativo(lead),
    esperaMotor: esperaMotorNovo(lead),
    // Fotos reais: por que o robô vai refazer o site (novas, banco ou antes) e o site refeito com as fotos novas que
    // espera a sua aprovação
    esperaFotos: PORQUE_FOTOS[esperaFotos(lead)] || '', fotosAprovar: esperaSuaAprovacao(lead),
    // O envio automático só com site 100%: chegou ao padrão (sai sozinho), a segunda chance, o link que o robô confere
    // de novo e os separados ("Não chegaram ao padrão")
    robo: infoRobo(lead),
    // Site com as fotos reais (a marca fotos: 2): o .zip pergunta antes de sair sem nenhuma foto autorizada
    marcaFotos: fotosVivo.comFotosReais(p.projeto),
    historico: (p.historico || []).slice(-40).reverse().map(h => ({ ...h, titulo: EVENTOS[h.tipo] || h.tipo }))
  };
}

// ─── Status e liberação (o padrão de qualidade novo: src/site/revisao.js) ──────
/**
 * As condições da liberação automática do site desta empresa, cada uma com o motivo quando falha ({ ok, itens,
 * falhas }), ou null (sem site do modelo novo).
 */
function liberacao(lead) {
  const p = lead && lead.previa;
  if (!p || p.versao !== 2 || p.situacao === 'montando') return null;
  return revisao.portao({ qualidade: p.qualidade, conferencia: p.conferencia, validadaEm: p.validadaEm, linkErro: p.linkErro, situacao: p.situacao, parecido: parecidaDemais(lead) });
}
// Etapa da montagem → status (a melhoria e o ajuste da estrutura são a correção automática)
const STATUS_DA_ETAPA = {
  fila: 'aguardando_criacao', conferindo: 'em_avaliacao', revisando: 'em_avaliacao', ajustando: 'em_correcao', melhorando: 'em_correcao',
  fila_qualidade: 'em_avaliacao', avaliando: 'em_avaliacao', confirmando: 'em_avaliacao', corrigindo: 'em_correcao'
};
/**
 * Status do site (os 7 de revisao.STATUS). Montando: pela etapa. Montado: "Aprovado" (passou na liberação e pode
 * sair sozinho), "Aguardando revisão manual" (só sai com a sua aprovação) ou "Reprovado" (erro crítico: não pode ser
 * aprovado nem enviado). Site do modelo antigo: revisão manual, como antes.
 */
function status(lead) {
  if (montando(lead)) {
    const em = etapas.get(lead.id);
    return (em && STATUS_DA_ETAPA[em.etapa]) || (em ? 'em_desenvolvimento' : 'aguardando_criacao');
  }
  // Fora da montagem, a situação "montando" (o site novo entrando no lugar) fica "Em desenvolvimento" (statusMontado)
  return statusMontado(lead);
}
/** O status do site como está guardado (sem olhar a montagem em andamento: o fim da montagem usa este). */
function statusMontado(lead) {
  const p = lead && lead.previa;
  if (!p) return 'aguardando_criacao';
  if (p.versao !== 2) return 'revisao_manual';
  if (p.situacao === 'montando') return 'em_desenvolvimento';
  return revisao.statusFinal(p.situacao, liberacao(lead));
}
/** O status e o que falta para a liberação, em uma linha (histórico). */
function textoLiberacao(lead) {
  const st = statusMontado(lead);
  const lib = liberacao(lead);
  const falta = lib ? lib.falhas.map(f => f.motivo).filter(Boolean) : [];
  return `${revisao.STATUS[st]}${st === 'aprovado' ? ': passou em todas as condições e pode sair sozinho.' : falta.length ? `. ${falta.slice(0, 4).join(' ')}` : '.'}`;
}

/** Motor novo: o site ficou parecido demais com um site anterior (aparece em Aprovar com o aviso e não sai sozinho). */
function parecidaDemais(lead) {
  const p = lead && lead.previa;
  return Boolean(p && p.versao === 2 && DNA.criativoDe(p.projeto) && p.semelhanca && p.semelhanca.parecido);
}

/**
 * Motor novo, na ficha: a direção criativa (o conceito, por que combina, a paleta, as fontes, a primeira dobra e a
 * ordem das seções) e o site anterior mais parecido ({} nos sites de antes do motor novo).
 */
function infoCriativo(lead) {
  const p = lead.previa;
  const dna = DNA.criativoDe(p.projeto);
  if (!dna) return {};
  const F = require('./site/criativo/familias');
  const fontes = require('./site/criativo/fontes');
  const A = require('./site/criativo/pagina').adaptadorDe(dna.nicho);
  const tip = fontes.TIPOGRAFIAS[dna.tipografia];
  const nomeSecao = (s) => (A && A.NOME && A.NOME[s]) || s.replace(/_/g, ' ');
  const s = p.semelhanca;
  const outro = s && s.id ? leads.find(s.id) : null;
  return {
    criativo: {
      direcao: F.DIRECOES[dna.direcao].nome, conceito: dna.conceito.nome, resumo: dna.conceito.resumo, porque: dna.conceito.porque,
      paleta: { modo: dna.paleta.modo, cores: [...new Set([dna.paleta.fundo, dna.paleta.tinta, dna.paleta.marca, dna.paleta.acento].filter(c => /^#[0-9a-f]{6}$/i.test(c || '')).map(c => c.toLowerCase()))] },
      fontes: tip ? `${tip.nome} (${[tip.tit[0], tip.txt[0]].map(f => (fontes.FAMILIAS[f] || {}).css || f).join(' e ')})` : dna.tipografia,
      primeiraDobra: [F.NOMES_DOBRA[dna.primeira_dobra] || dna.primeira_dobra, require('./site/criativo/composicao').descricao(dna)].filter(Boolean).join(': '),
      ordem: (dna.plano || []).filter(x => x.secao !== 'rodape').map(x => `${nomeSecao(x.secao)} (${F.NOMES_DESENHO[x.desenho] || String(x.desenho).replace(/_/g, ' ')})`),
      origem: dna.origem === 'ia' ? 'ia' : 'padrao'
    },
    semelhanca: s ? {
      nome: s.nome, pct: SEM.pct(s), parecido: Boolean(s.parecido), iguais: s.iguais || [],
      url: outro && outro.previa && outro.previa.slug === s.slug ? urlDe(outro) : ''
    } : null
  };
}

// ─── Padrão de qualidade da odontologia (src/site/padrao.js) ──────────────────
// A primeira marcação é automática, pelo nome: o site de odontologia que o dono da GBL aprovou como referência
const NOME_PADRAO_INICIAL = 'Ortoclin';
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dataBR = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); };
let padraoEmCaptura = null; // { leadId, desde }: um por vez (só em memória)
const errosPadrao = new Map(); // id → por que a última tentativa de marcar não deu certo (só em memória)

/** Por que o site desta empresa não pode virar o padrão de qualidade agora ('' = pode). */
function motivoSemPadrao(lead) {
  const p = lead && lead.previa;
  if (!lead || !ehOdonto(lead)) return 'O padrão de qualidade é só da odontologia.';
  if (!p || p.versao !== 2) return 'Esta empresa ainda não tem o site novo.';
  if (montando(lead)) return 'O site ainda está sendo montado.';
  if (p.desativadaEm) return 'O site está desativado.';
  if (!valida(lead) || p.arquivosApagados) return `O site venceu em ${dataBR(p.expiraEm)}: o padrão precisa de um site no ar.`;
  if (p.situacao === 'com_erro') return 'O site está com erro.';
  // capturasApagadas: as capturas saíram na migração das fotos do Google (src/migracao-fotos-google.js), mas a conferência
  // no navegador aconteceu; marcar captura o site de novo
  if (!(p.capturas || []).length && !p.capturasApagadas) return 'O site ainda não tem as capturas da conferência.';
  return '';
}

/**
 * Marca o site desta empresa como o padrão de qualidade da odontologia: confere o site de novo no navegador (as capturas
 * da página inteira e as medições, no formato de hoje) e guarda uma cópia (src/site/padrao.js), que não some quando a
 * prévia vence. Lança na hora quando o site não pode ser o padrão; a captura segue em segundo plano (devolve a promessa).
 */
function marcarPadrao(lead, { automatico = false } = {}) {
  const motivo = motivoSemPadrao(lead);
  if (motivo) throw erro('', motivo, 409);
  if (padraoEmCaptura) throw erro('', 'Já há um site sendo guardado como padrão. Aguarde um pouco.', 409);
  padraoEmCaptura = { leadId: lead.id, desde: new Date().toISOString() };
  errosPadrao.delete(lead.id);
  const slug = lead.previa.slug;
  const pasta = path.join(fotos.pastaDaPrevia(slug), 'padrao-captura');
  return (async () => {
    try {
      fs.rmSync(pasta, { recursive: true, force: true });
      const conf = await qa.conferir(urlLocal(slug), { pasta, odonto: true, tempoMax: QA_TEMPO_ODONTO });
      if (!conf.disponivel) throw new Error('Sem navegador no servidor: não deu para capturar o site.');
      if (!conf.ok) throw new Error(`O site está com erro na conferência (${(conf.erros || []).slice(0, 2).join(' | ')}).`);
      if (!conf.odonto || conf.odonto.erro || !Object.keys(conf.odonto.medidas || {}).length) {
        throw new Error(`As medições do site não ficaram prontas${conf.odonto && conf.odonto.erro ? ` (${conf.odonto.erro})` : ''}.`);
      }
      if (!lead.previa || lead.previa.slug !== slug || leads.find(lead.id) !== lead) throw new Error('O site mudou durante a captura.');
      const q = lead.previa.qualidade;
      const novo = padraoQ.guardar(pasta, {
        leadId: lead.id, nome: lead.name, slug, automatico,
        nota: q ? { media: q.media, minima: q.minima } : null, medidas: conf.odonto.medidas
      });
      if (!automatico) padraoQ.registrarAutomatico({ feito: true, manual: true });
      lead.previa.foiPadrao = true; // o robô nunca refaz um site que foi o padrão (refazerComPadrao)
      evento(lead, 'padrao', `${automatico ? 'Marcado sozinho (pelo nome)' : 'Marcado'} como padrão de qualidade da odontologia: a revisão dos próximos sites compara o acabamento com este.`);
      return novo;
    } catch (e) {
      errosPadrao.set(lead.id, String(e.message || e).slice(0, 200));
      throw e;
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true });
      padraoEmCaptura = null;
    }
  })();
}

/** Tira o padrão de qualidade (só pela ficha do site que é o padrão). A revisão volta a não comparar. */
function tirarPadrao(lead) {
  const a = padraoQ.atual();
  if (!a || !lead || a.leadId !== lead.id) throw erro('', 'Este site não é o padrão de qualidade.', 409);
  padraoQ.tirar();
  padraoQ.registrarAutomatico({ feito: true, manual: true }); // a marcação automática não volta a marcar
  evento(lead, 'padrao', 'Deixou de ser o padrão de qualidade da odontologia.');
}

/**
 * A primeira marcação, sozinha (ao iniciar o sistema): sem padrão guardado, e sem você ter marcado ou tirado um antes,
 * o site de odontologia mais recente cuja empresa tem o nome do padrão inicial. Quando não dá (o site venceu, por
 * exemplo), o motivo aparece na aba Aprovar e você marca outro na ficha. Devolve a promessa da captura, ou null.
 */
function padraoAutomatico({ nome = NOME_PADRAO_INICIAL } = {}) {
  if (padraoQ.atual() || padraoEmCaptura) return null;
  // As capturas do padrão saíram (mostravam fotos do Google: src/migracao-fotos-google.js): o mesmo site é capturado de
  // novo, uma vez (a conferência mostra blocos neutros no lugar das fotos do Google)
  const rc = padraoQ.recapturar();
  if (rc) {
    padraoQ.recapturado();
    const lead = leads.find(rc.leadId);
    const motivo = !lead ? 'a empresa não está mais no sistema' : motivoSemPadrao(lead);
    const falhou = (m) => {
      padraoQ.registrarAutomatico({ feito: false, leadId: rc.leadId, nome: rc.nome || (lead && lead.name) || '', motivo: `As capturas do padrão saíram (tinham fotos do Google) e não deu para capturar o site de novo: ${m}. Marque o padrão de novo na ficha.` });
      return null;
    };
    if (motivo) return falhou(motivo);
    return marcarPadrao(lead, { automatico: rc.automatico }).then(
      (r) => { if (rc.automatico) padraoQ.registrarAutomatico({ feito: true, leadId: lead.id, nome: lead.name }); return r; },
      (e) => falhou(String(e.message || e).slice(0, 160))
    );
  }
  const est = padraoQ.automatico();
  if (est && est.feito) return null;
  const alvo = semAcento(nome);
  const lead = leads.all()
    .filter(l => ehOdonto(l) && l.previa && l.previa.versao === 2 && semAcento(l.name).includes(alvo))
    .sort((a, b) => String(b.previa.criadaEm || '').localeCompare(String(a.previa.criadaEm || '')))[0];
  if (!lead) {
    padraoQ.registrarAutomatico({ feito: false, motivo: `Nenhum site de odontologia com "${nome}" no nome.` });
    return null;
  }
  const motivo = motivoSemPadrao(lead);
  if (motivo) {
    padraoQ.registrarAutomatico({ feito: false, leadId: lead.id, nome: lead.name, motivo });
    return null;
  }
  return marcarPadrao(lead, { automatico: true }).then(
    (r) => { padraoQ.registrarAutomatico({ feito: true, leadId: lead.id, nome: lead.name }); return r; },
    (e) => { padraoQ.registrarAutomatico({ feito: false, leadId: lead.id, nome: lead.name, motivo: String(e.message || e).slice(0, 200) }); return null; }
  );
}

/** O padrão na ficha de um site de odontologia (null nos outros nichos). */
function infoPadrao(lead) {
  if (!ehOdonto(lead)) return null;
  const a = padraoQ.atual();
  return {
    atual: a ? { nome: a.nome, marcadoEm: a.marcadoEm, automatico: a.automatico } : null,
    esteSite: Boolean(a && a.leadId === lead.id),
    capturando: Boolean(padraoEmCaptura && padraoEmCaptura.leadId === lead.id),
    outroCapturando: Boolean(padraoEmCaptura && padraoEmCaptura.leadId !== lead.id),
    motivo: motivoSemPadrao(lead),
    erro: errosPadrao.get(lead.id) || ''
  };
}

/** O padrão na aba Aprovar: o atual, ou por que a marcação automática não deu certo. */
function painelPadrao(now = Date.now()) {
  const a = padraoQ.atual();
  const esperando = leads.all().filter(l => esperaPadraoNovo(l, now)).length; // sites antigos esperando ser refeitos
  if (a) return { atual: { nome: a.nome, marcadoEm: a.marcadoEm, automatico: a.automatico }, capturando: Boolean(padraoEmCaptura), esperando };
  const est = padraoQ.automatico();
  return { atual: null, capturando: Boolean(padraoEmCaptura), motivo: est && !est.feito ? est.motivo || '' : '', esperando };
}

// ─── Refazer com o padrão novo (odontologia antiga que espera aprovação) ──────
// e refazer com o motor novo (a direção criativa, nos nichos com o motor ligado). Os dois guardam uma cópia do site
// antes (a prévia, a mensagem e os arquivos), cada um com a sua marca na empresa e a sua pasta de cópias.
const PASTAS_COPIA = { refazerPadrao: 'copias-padrao', refazerCriativo: 'copias-motor', refazerNota: 'copias-nota', refazerQualidade: 'copias-qualidade', refazerFotos: 'copias-fotos', segundaChance: 'copias-segunda' };
const MAX_INTERRUPCOES = 2; // reinícios seguidos no meio da segunda chance, do ciclo do robô ou da montagem: depois, para
/** Algum "refazer" com a cópia do site guardada (em andamento ou interrompido)? */
const comCopia = (l) => Object.keys(PASTAS_COPIA).some(m => l[m] && l[m].copia);
const pastaCopia = (slug, marca = 'refazerPadrao') => path.join(storage.DATA_DIR, PASTAS_COPIA[marca], slug);
const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
/** Site de odontologia feito antes do padrão novo (sem estrutura própria)? */
const antigaOdonto = (l) => Boolean(l && ehOdonto(l) && l.previa && l.previa.versao === 2 && l.previa.projeto && !l.previa.projeto.arte);

/** É (ou já foi) o padrão de qualidade? O robô nunca refaz esse site. */
function ehOuFoiPadrao(l) {
  const a = padraoQ.atual();
  return Boolean((a && a.leadId === l.id) || l.previa.foiPadrao || semAcento(l.name).includes(semAcento(NOME_PADRAO_INICIAL)));
}

/**
 * Espera ser refeito com o padrão novo: site antigo de odontologia (sem estrutura própria) que aparece em Aprovar, no ar
 * e dentro da validade, não aprovado, não enviado, com a mensagem sem edição sua, sem falha pendente nem montagem em
 * andamento, que não é (nem foi) o padrão de qualidade e que ainda não foi tentado. Com o motor novo ligado no nicho,
 * quem cuida é o "refazer com o motor novo" (esperaMotorNovo).
 */
function esperaPadraoNovo(l, now = Date.now()) {
  if (!antigaOdonto(l) || motor.ligado(l) || l.contactedAt || l.autoSkip || l.status !== 'novo') return false;
  if (l.aprovacao || (l.ia && l.ia.editada) || l.refazerPadrao || l.previaFalha) return false;
  if (!valida(l, now) || desativada(l) || montando(l) || l.previa.situacao === 'montando') return false;
  return !ehOuFoiPadrao(l);
}

/**
 * O próximo site antigo a refazer com o padrão novo (o robô, um por vez): só com o padrão de qualidade guardado. As da
 * fila do robô vêm primeiro, na ordem dela; depois as outras que aparecem em Aprovar, das mais antigas para as novas.
 */
function proximaPadraoNovo(fila = [], now = Date.now()) {
  if (!padraoQ.atual()) return null;
  return proximaDe(fila, (l) => esperaPadraoNovo(l, now));
}
function proximaDe(fila, espera) {
  const naFila = fila.find(espera);
  if (naFila) return naFila;
  const ids = new Set(fila.map(l => l.id));
  return leads.all().filter(l => !ids.has(l.id) && espera(l))
    .sort((a, b) => String(a.previa.criadaEm || '').localeCompare(String(b.previa.criadaEm || '')))[0] || null;
}

// ─── Refazer com o motor novo ─────────────────────────────────────────────────
const REFAZER_POR_DIA = 5; // o padrão: para não gastar o limite de sites do dia nem o limite mensal da IA
const REFAZER_POR_DIA_MAX = 50;
/** "Sites corrigidos ou refeitos por dia pelo robô" (Mensagens e IA): de 1 a 50, padrão 5. */
function refazerPorDiaEscolhido() {
  const v = Math.round(Number(storage.read('settings', {}).refazerPorDia));
  return v >= 1 && v <= REFAZER_POR_DIA_MAX ? v : REFAZER_POR_DIA;
}
/**
 * Quantos sites o robô corrige ou refaz por dia: o que você escolheu (padrão 5) e no máximo metade do limite de sites
 * do dia (a outra metade fica para as empresas novas da fila). Com o limite de 1 site por dia, o robô não refaz.
 */
function refazerPorDia() {
  return Math.min(refazerPorDiaEscolhido(), Math.floor(sitesPorDia() / 2));
}
// Os "refazer" que dividem a cota do dia (refazerPorDia): o motor novo, a correção nova dos sites com 8, o ciclo da
// metodologia nova pelo robô, as fotos reais e a segunda chance
const MARCAS_DA_COTA = ['refazerCriativo', 'refazerNota', 'qualidadeRobo', 'refazerFotos', 'segundaChance'];
/**
 * Os sites refeitos (ou tentados) hoje com o motor novo ou com a correção nova dos sites com 8 (a mesma cota). Os que
 * voltam para tentar depois (crédito, chave ou limite) não contam.
 */
function refeitosHoje(now = Date.now()) {
  const ini = inicioDoDia(now);
  return leads.all().reduce((n, l) => n + MARCAS_DA_COTA.filter(m => l[m] && Date.parse(l[m].tentadoEm || l[m].inicio) >= ini).length, 0);
}

/**
 * Espera ser refeito com o motor novo: site feito antes da direção criativa num nicho com o motor novo ligado, que aparece
 * em Aprovar (no ar e dentro da validade), não aprovado, não enviado, com a mensagem sem edição sua, sem falha pendente
 * nem montagem em andamento, que não é (nem foi) o padrão de qualidade e que ainda não foi tentado com o motor novo. Os
 * que o robô refez com o padrão novo também entram (a marca é outra). Com o robô sem sites para refazer por dia (o
 * limite de 1 site por dia), ninguém espera.
 */
function esperaMotorNovo(l, now = Date.now()) {
  if (!l || !l.previa || l.previa.versao !== 2 || !l.previa.projeto || DNA.criativoDe(l.previa.projeto) || !motor.ligado(l)) return false;
  if (l.contactedAt || l.autoSkip || l.status !== 'novo' || refazerPorDia() < 1) return false;
  if (l.aprovacao || (l.ia && l.ia.editada) || l.refazerCriativo || comCopia(l) || l.cicloQualidade || l.previaFalha) return false;
  if (!valida(l, now) || desativada(l) || montando(l) || l.previa.situacao === 'montando') return false;
  return !ehOuFoiPadrao(l);
}

/**
 * Espera a correção nova (o robô refaz os sites que ficaram com 8): site do motor novo, "abaixo do padrão" com menor
 * nota 8, revisado antes da régua de hoje (qualidade.regua), num nicho com o motor ligado, que aparece em Aprovar (no ar
 * e dentro da validade), não aprovado, não enviado, com a mensagem sem edição sua, sem falha pendente nem montagem em
 * andamento, que não é (nem foi) o padrão de qualidade e que ainda não foi tentado com a correção nova. Divide a cota
 * do dia com o motor novo (refeitosHoje).
 */
function esperaNota(l, now = Date.now()) {
  const p = l && l.previa;
  // Com a metodologia nova ligada, o ciclo de qualidade (esperaQualidade) fica no lugar deste refazer
  if (!p || p.versao !== 2 || !p.projeto || !DNA.criativoDe(p.projeto) || !motor.ligado(l) || ciclo.metodologiaNova()) return false;
  const q = p.qualidade;
  if (p.situacao !== 'abaixo_do_padrao' || !q || q.completa === false || q.minima !== revisao.META - 1 || (q.regua || 0) >= revisao.REGUA) return false;
  if (l.contactedAt || l.autoSkip || l.status !== 'novo' || refazerPorDia() < 1) return false;
  if (l.aprovacao || (l.ia && l.ia.editada) || l.refazerNota || comCopia(l) || l.cicloQualidade || l.previaFalha) return false;
  if (!valida(l, now) || desativada(l) || montando(l) || p.situacao === 'montando') return false;
  return !ehOuFoiPadrao(l);
}

/** O próximo site com 8 a refazer com a correção nova (o robô, um por vez), dentro da cota do dia (a mesma do motor novo). */
function proximaNota(fila = [], now = Date.now()) {
  if (refeitosHoje(now) >= refazerPorDia()) return null;
  return proximaDe(fila, (l) => esperaNota(l, now));
}

/**
 * Espera o ciclo de qualidade pelo robô (a metodologia nova ligada em Mensagens e IA): site do motor novo, num nicho com o
 * motor ligado, que aparece em Aprovar (no ar e dentro da validade), não aprovado, não enviado, com a mensagem sem edição
 * sua, sem falha pendente nem montagem em andamento, que não é (nem foi) o padrão de qualidade, ainda sem a avaliação
 * nova e que o robô ainda não tentou. Divide a cota do dia com o motor novo (até 5).
 */
function esperaQualidade(l, now = Date.now()) {
  const p = l && l.previa;
  if (!ciclo.metodologiaNova() || !p || p.versao !== 2 || !p.projeto || !DNA.criativoDe(p.projeto) || !motor.ligado(l)) return false;
  // A avaliação feita com a conferência errada (reconferir) não conta: o robô passa o site pelo ciclo de novo, uma vez
  const rec = reconferirPeloRobo(l);
  if ((p.qualidade && p.qualidade.metodo === 'avaliador' && !rec) || p.situacao === 'com_erro') return false;
  if (l.contactedAt || l.autoSkip || l.status !== 'novo' || refazerPorDia() < 1) return false;
  // O ciclo que um reinício interrompeu (só a contagem das interrupções: iniciar) não conta como tentado
  const tentado = Boolean(l.qualidadeRobo && (l.qualidadeRobo.tentadoEm || l.qualidadeRobo.inicio));
  if (l.aprovacao || (l.ia && l.ia.editada) || (tentado && !rec) || l.cicloQualidade || comCopia(l) || l.previaFalha) return false;
  if (!valida(l, now) || desativada(l) || montando(l) || p.situacao === 'montando') return false;
  return !ehOuFoiPadrao(l);
}

/** O próximo site para o ciclo de qualidade pelo robô (um por vez), dentro da cota do dia. */
function proximaQualidade(fila = [], now = Date.now()) {
  if (refeitosHoje(now) >= refazerPorDia()) return null;
  return proximaDe(fila, (l) => esperaQualidade(l, now));
}

// ─── Conferência errada (reconferir) ──────────────────────────────────────────
// A conferência no navegador apontou problemas que não existiam: o crédito das fotos do Google "saindo da tela" no
// celular (nota 7) e contado como frase repetida, e, nos sites com as fotos reais, o endereço sem a foto da fachada com
// as laterais vazias (nota 7). Os sites avaliados com ela ficam com a marca previa.reconferir (uma vez, ao iniciar:
// marcarReconferir): a avaliação guardada não é reaproveitada (src/site/ciclo.js) e o robô passa cada um pelo ciclo de
// qualidade de novo, uma vez, na cota do dia. A marca sai quando uma conferência nova é publicada
const RECONFERIR = 'reconferirV1';
const CONF_ERRADA = [/saindo da tela.*\bgbl-/i, /Frases repetidas na página:.*(google maps|autor da foto)/i, /Laterais vazias.*\blocalizacao:/i];

/** A avaliação guardada do site foi feita com a conferência errada? (o que ela achou está nos avisos guardados) */
function conferenciaErrada(l) {
  const p = l && l.previa;
  if (!p || p.versao !== 2 || !p.projeto || !p.qualidade || p.qualidade.metodo !== 'avaliador' || !p.conferencia) return false;
  return [...(p.conferencia.avisos || []), ...(p.conferencia.erros || [])].some(t => CONF_ERRADA.some(re => re.test(String(t))));
}

/** O site tem a marca reconferir e o robô ainda não tentou depois dela? */
function reconferirPeloRobo(l) {
  const r = l && l.previa && l.previa.reconferir;
  if (!r) return false;
  const t = l.qualidadeRobo ? Date.parse(l.qualidadeRobo.tentadoEm || l.qualidadeRobo.inicio || '') : NaN;
  return !(t >= Date.parse(r.em));
}

/**
 * Uma vez (settings.migracoes.reconferirV1): a marca reconferir nos sites abaixo do padrão, não enviados e sem a sua
 * aprovação, avaliados com a conferência errada (conferenciaErrada). Devolve quantos ganharam a marca.
 */
function marcarReconferir(todas = leads.all()) {
  const s = storage.read('settings', {});
  if (s.migracoes && s.migracoes[RECONFERIR]) return 0;
  const em = new Date().toISOString();
  let n = 0;
  for (const l of todas) {
    if (l.contactedAt || l.status !== 'novo' || l.aprovacao || !l.previa || l.previa.situacao !== 'abaixo_do_padrao' || !conferenciaErrada(l)) continue;
    l.previa.reconferir = { em };
    n++;
  }
  s.migracoes = { ...(s.migracoes || {}), [RECONFERIR]: { em, empresas: n } };
  storage.save('settings');
  storage.save('leads');
  if (n) console.log(`[qualidade] ${n} site(s) avaliado(s) com a conferência errada: o robô avalia de novo (até ${refazerPorDia()} por dia).`);
  return n;
}

// ─── Pedidos online nas pizzarias feitas antes (pedidosOnline) ───────────────
// As pizzarias do motor novo feitas antes dos pedidos online (sem a marca no DNA), ainda não enviadas e sem a sua
// aprovação nem mensagem editada por você, ganham os pedidos online (a marca no DNA) uma vez, ao iniciar, e a marca
// reconferir: a avaliação guardada não vale mais (a página mudou) e o robô passa cada uma pelo ciclo de qualidade de novo,
// com a conferência do pedido no navegador, na cota do dia. Até lá, o site não sai sozinho (esperaQualidade). A mensagem
// de 1 link cai sozinha (src/ia.js faltaPainel): a nova leva os 2 links (o site e o painel de pedidos)
const PEDIDOS_ONLINE = 'pedidosOnlineV1';
function marcarPedidosOnline(todas = leads.all()) {
  const s = storage.read('settings', {});
  if (s.migracoes && s.migracoes[PEDIDOS_ONLINE]) return 0;
  const em = new Date().toISOString();
  let n = 0;
  for (const l of todas) {
    const p = l.previa;
    const dna = p && p.projeto && p.projeto.criativo;
    if (l.segment !== 'pizzaria' || !p || p.versao !== 2 || !dna || Number(dna.pedidos) >= 1) continue;
    // A pizzaria de salão montada para a reserva de mesa continua com a reserva (src/pedidos/exemplo.js temPedidos)
    if (p.projeto.analise && p.projeto.analise.acao && p.projeto.analise.acao !== 'pedido') continue;
    if (l.contactedAt || l.status !== 'novo' || l.aprovacao || (l.ia && l.ia.editada) || !valida(l) || desativada(l)) continue;
    dna.pedidos = 1;
    p.reconferir = { em, motivo: 'pedidos' };
    evento(l, 'qualidade', 'O site ganhou os pedidos online (cardápio com carrinho, finalização, acompanhamento e painel de pedidos): o robô avalia de novo, com o pedido testado no navegador, antes de qualquer envio.');
    n++;
  }
  s.migracoes = { ...(s.migracoes || {}), [PEDIDOS_ONLINE]: { em, empresas: n } };
  storage.save('settings');
  storage.save('leads');
  if (n) console.log(`[pedidos] ${n} pizzaria(s) ganharam os pedidos online: o robô avalia cada uma de novo (até ${refazerPorDia()} por dia).`);
  return n;
}

/**
 * A regra das fotos reais (absoluta): o site do motor novo montado com as fotos reais da empresa (a marca fotos: 2, sem
 * imagem de banco) e com a marca reais (nada desenhado no lugar de foto: src/site/criativo/tokens.js comReais).
 */
function soFotosReais(l) {
  const dna = l && l.previa && l.previa.versao === 2 && l.previa.projeto ? DNA.criativoDe(l.previa.projeto) : null;
  return Boolean(dna && dna.fotos === 2 && Number(dna.reais) >= 1);
}

/**
 * Uma vez, ao iniciar (settings.migracoes.soFotosReaisV1): os sites com as fotos reais feitos antes da regra ganham a
 * marca reais (a ilustração da abertura, os quadros com as iniciais e os ícones grandes no lugar de foto saem da página).
 * Os que o robô ainda pode mandar (não enviados, sem a sua aprovação, sem mensagem editada por você, no ar e dentro da
 * validade) ganham também a marca reconferir: a avaliação guardada é da página com os desenhos, e o robô confere de
 * novo antes de qualquer envio. A marca reconferir que já existe (os pedidos online) fica.
 */
const SO_FOTOS_REAIS = 'soFotosReaisV1';
function marcarSoFotosReais(todas = leads.all()) {
  const s = storage.read('settings', {});
  if (s.migracoes && s.migracoes[SO_FOTOS_REAIS]) return 0;
  const em = new Date().toISOString();
  let n = 0;
  let conferir = 0;
  for (const l of todas) {
    const p = l.previa;
    const dna = p && p.versao === 2 && p.projeto ? DNA.criativoDe(p.projeto) : null;
    if (!dna || dna.fotos !== 2 || Number(dna.reais) >= 1) continue;
    dna.reais = 1;
    n++;
    if (l.contactedAt || l.status !== 'novo' || l.aprovacao || (l.ia && l.ia.editada) || !valida(l) || desativada(l)) continue;
    if (!p.reconferir) p.reconferir = { em, motivo: 'fotos' };
    evento(l, 'qualidade', 'A regra das fotos reais: nada desenhado no lugar de foto (sem a ilustração da abertura, sem quadro com as iniciais e sem ícone grande no lugar da foto de um item). O robô confere o site de novo antes de qualquer envio.');
    conferir++;
  }
  s.migracoes = { ...(s.migracoes || {}), [SO_FOTOS_REAIS]: { em, empresas: n, conferir } };
  storage.save('settings');
  storage.save('leads');
  if (n) console.log(`[fotos] ${n} site(s) seguem a regra das fotos reais (nada desenhado no lugar de foto); ${conferir} voltam para o robô conferir de novo.`);
  return n;
}

// ─── A composição da primeira dobra nos sites feitos antes dela (composicaoV1) ──────────────────────────────────────
/**
 * Uma vez, ao iniciar (settings.migracoes.composicaoV1): os sites com as fotos reais feitos antes da composição da
 * primeira dobra na tela (src/site/criativo/composicao.js: o lado da foto no computador e o arranjo do celular) que o
 * robô ainda pode mandar e que não chegaram ao padrão (não enviados, sem a sua aprovação, sem mensagem editada por você,
 * no ar e dentro da validade) ganham o lado e o arranjo: do mais velho ao mais novo, cada um escolhido para repetir menos
 * a primeira tela dos outros, como num site novo, e as peças revistas pela avaliação de verdade (dna.pecas 3: a numeração
 * das seções, os próximos horários uma vez só, a abertura sem o horário de funcionamento e a abertura editorial). Ganham
 * também a marca reconferir: a avaliação e a comparação guardadas
 * são da página de antes, e o robô confere de novo (a semelhança e a nota) antes de qualquer envio, na cota do dia. Os
 * enviados, os aprovados por você e os que já chegaram ao padrão ficam como estavam. A marca reconferir que já existe
 * fica. Devolve quantos ganharam a composição.
 */
const COMPOSICAO = 'composicaoV1';
function marcarComposicao(todas = leads.all()) {
  const s = storage.read('settings', {});
  if (s.migracoes && s.migracoes[COMPOSICAO]) return 0;
  const C = require('./site/criativo/composicao');
  const em = new Date().toISOString();
  const lista = todas.filter((l) => {
    const p = l.previa;
    const dna = p && p.versao === 2 && p.projeto ? DNA.criativoDe(p.projeto) : null;
    if (!dna || dna.fotos !== 2 || C.tem(dna)) return false;
    if (l.contactedAt || l.status !== 'novo' || l.aprovacao || (l.ia && l.ia.editada) || !valida(l) || desativada(l)) return false;
    return !noPadrao(l);
  }).sort((a, b) => String(a.previa.criadaEm).localeCompare(String(b.previa.criadaEm)));
  for (const l of lista) {
    const dna = DNA.criativoDe(l.previa.projeto);
    const ab = (l.previa.projeto.textos || {}).abertura || {};
    // Os outros sites do motor novo (os de antes já com a composição, os mais novos ainda sem): a mesma escolha de um site novo
    const outros = motor.recentes(l);
    Object.assign(dna, C.campos(C.escolher(dna, { recentes: outros, nicho: l.segment, chave: l.previa.slug || l.id, titulo: ab.titulo || '' })));
    // E o tom do lado do texto da abertura com foto, como nos sites novos (src/site/criativo/composicao.js escolherTom)
    const tom = C.escolherTom(dna, { recentes: outros, nicho: l.segment, chave: l.previa.slug || l.id });
    if (tom) dna.dobra_tom = tom;
    // As peças revistas pela avaliação de verdade com a IA (src/site/criativo/tokens.js comPecas3), como nos sites novos
    if (!(Number(dna.pecas) >= 3)) dna.pecas = 3;
    if (!l.previa.reconferir) l.previa.reconferir = { em, motivo: 'composicao' };
    const desc = C.descricao(dna);
    evento(l, 'semelhanca', `A primeira dobra ganhou a composição na tela${desc ? ` (${desc})` : ''}, para repetir menos a dos outros sites, e as peças revistas pela avaliação (a numeração das seções, os próximos horários uma vez só e a abertura sem o horário de funcionamento). O robô confere de novo (a comparação e a nota) antes de qualquer envio.`);
  }
  s.migracoes = { ...(s.migracoes || {}), [COMPOSICAO]: { em, empresas: lista.length } };
  storage.save('settings');
  storage.save('leads');
  if (lista.length) console.log(`[semelhança] ${lista.length} site(s) abaixo do padrão ganharam a composição da primeira dobra: o robô confere cada um de novo (até ${refazerPorDia()} por dia).`);
  return lista.length;
}

/** O próximo site com a marca reconferir para o ciclo de qualidade pelo robô (antes dos outros "refazer"), na cota do dia. */
function proximaReconferir(fila = [], now = Date.now()) {
  if (refeitosHoje(now) >= refazerPorDia()) return null;
  return proximaDe(fila, (l) => reconferirPeloRobo(l) && esperaQualidade(l, now));
}

/**
 * O robô passa o site pelo ciclo de qualidade (Avaliar e corrigir). Fica a marca (uma vez por site, na cota do dia).
 * Crédito, chave ou limite: a marca sai e o robô tenta de novo depois (o erro sobe para ele).
 */
async function qualidadePeloRobo(lead) {
  const interrupcoes = (lead.qualidadeRobo && lead.qualidadeRobo.interrupcoes) || 0;
  lead.qualidadeRobo = { inicio: new Date().toISOString(), ...(interrupcoes ? { interrupcoes } : {}) };
  storage.save('leads');
  try {
    const r = await qualidade(lead, { acao: 'ciclo', origem: 'robo' });
    if (leads.find(lead.id) === lead) {
      lead.qualidadeRobo = { tentadoEm: new Date().toISOString(), resultado: r ? r.status : 'erro' };
      if (r) registrarTentativa(lead, 'ciclo');
    }
  } catch (e) {
    // Sem a avaliação nova (nenhuma, ou só a da conferência errada): o robô tenta de novo depois
    const semAvaliacao = !(lead.previa && lead.previa.qualidade && lead.previa.qualidade.metodo === 'avaliador') || Boolean(lead.previa && lead.previa.reconferir);
    if (FATAIS.includes(e.tipo) && semAvaliacao) {
      delete lead.qualidadeRobo;
      storage.save('leads');
      throw e;
    }
    lead.qualidadeRobo = { tentadoEm: new Date().toISOString(), resultado: 'erro', motivo: String(e.message || e).slice(0, 200) };
    if (FATAIS.includes(e.tipo)) { storage.save('leads'); throw e; }
  }
  storage.save('leads');
  return lead.previa;
}

/**
 * O próximo site a refazer com o motor novo (o robô, um por vez), dentro da cota do dia (até 5): as da fila do robô
 * primeiro, na ordem dela; depois as outras que aparecem em Aprovar, das mais antigas para as novas.
 */
function proximaMotorNovo(fila = [], now = Date.now()) {
  if (refeitosHoje(now) >= refazerPorDia()) return null;
  return proximaDe(fila, (l) => esperaMotorNovo(l, now));
}

// ─── Refazer com as fotos reais (a marca fotos: 2: src/site/criativo/fotos.js) ─
const ESPERA_FOTOS_MS = 30 * 60000; // fotos novas: o robô espera 30 minutos sem novidade para refazer uma vez só
const DO_DONO = ['dono', 'gbp']; // as fotos que o próprio dono mandou (a página do dono ou o Perfil da Empresa no Google)
// Por que o site espera as fotos reais (esperaFotos), para a tela
const PORQUE_FOTOS = { 1: 'novas', 2: 'banco', 3: 'antes' };

/** As fotos autorizadas que o site já considerou: a montagem dele e a última tentativa do robô. */
const vistasDe = (l) => new Set([...((l.previa && l.previa.reaisVistas) || []), ...((l.refazerFotos && l.refazerFotos.vistas) || [])]);
/** O robô já tentou refazer este site com as fotos reais hoje? (as fotos novas: no máximo 1 vez por dia por site) */
const tentouHoje = (l, now = Date.now()) => Boolean(l.refazerFotos && Date.parse(l.refazerFotos.tentadoEm || l.refazerFotos.inicio || '') >= inicioDoDia(now));

/**
 * As fotos autorizadas aprovadas que o site ainda não considerou (nem a última tentativa do robô), passados 30 minutos
 * sem novidade nas fotos da empresa (envio, análise ou revisão sua) e com nenhuma em análise. [{ id, origem }]
 */
function fotosNovas(l, now = Date.now()) {
  if (!l || !l.previa) return [];
  const n = fotosReais.novidades(l);
  if (!n.aprovadas.length || n.analisando || now - n.ultima < ESPERA_FOTOS_MS) return [];
  const vistas = vistasDe(l);
  return n.aprovadas.filter(f => !vistas.has(f.id));
}

/**
 * O site pode ser refeito pelo robô das fotos reais? Do modelo novo, nos nichos com o motor novo ligado, com a cota do dia
 * maior que zero, dentro da validade e ativo, sem falha pendente, montagem ou outro "refazer" em andamento, e nunca o
 * padrão de qualidade.
 */
function podeRefazerFotos(l, now = Date.now()) {
  const p = l && l.previa;
  if (!p || p.versao !== 2 || !p.projeto || !motor.ligado(l) || refazerPorDia() < 1) return false;
  if (l.previaFalha || comCopia(l) || l.cicloQualidade || p.situacao === 'montando' || montando(l) || desativada(l) || !valida(l, now)) return false;
  return !ehOuFoiPadrao(l);
}

/**
 * As fotos novas ficam com o robô? No site ainda não enviado, sim, menos quando quem cuida do site é você (fora da fila
 * do robô, aprovado por você ou com a mensagem editada por você: refazer fica com você). No site já enviado, só se alguma
 * foi o próprio dono que mandou (a página do dono ou o Perfil da Empresa no Google: foi ele que pediu).
 */
function novasPeloRobo(l, novas) {
  const enviada = Boolean(l.contactedAt) || l.status !== 'novo';
  return enviada ? novas.some(f => DO_DONO.includes(f.origem)) : !l.autoSkip && !l.aprovacao && !(l.ia && l.ia.editada);
}

/**
 * Por que o site espera ser refeito com as fotos reais pelo robô (refazerFotos), na ordem do robô (0: não espera):
 * 1. fotos novas (fotosNovas), no máximo uma vez por dia por site, quando ficam com o robô (novasPeloRobo);
 * 2. odontologia do motor novo feita antes da regra das fotos reais (com as imagens do banco);
 * 3. os outros sites do motor novo feitos antes da regra.
 * Só os que o robô pode refazer (podeRefazerFotos). Os de 2 e 3: só os que aparecem em Aprovar sem aprovação sua, não
 * enviados, com a mensagem sem edição sua, e uma tentativa só. Os sites de antes do motor novo ficam com o "refazer com o
 * motor novo" (esperaMotorNovo), que já sai com as fotos reais.
 */
function esperaFotos(l, now = Date.now()) {
  if (!podeRefazerFotos(l, now)) return 0;
  const p = l.previa;
  const novas = fotosNovas(l, now);
  if (novas.length && !tentouHoje(l, now) && novasPeloRobo(l, novas)) return 1;
  const enviada = Boolean(l.contactedAt) || l.status !== 'novo';
  const dna = DNA.criativoDe(p.projeto);
  if (!dna || dna.fotos === 2 || l.refazerFotos || enviada || l.autoSkip || l.aprovacao || (l.ia && l.ia.editada)) return 0;
  return ehOdonto(l) ? 2 : 3;
}

/**
 * O próximo site a refazer com as fotos reais (o robô, um por vez), dentro da cota do dia (a mesma do motor novo): as
 * fotos novas primeiro, depois a odontologia com as imagens do banco, depois os outros sites feitos antes da regra; em
 * cada grupo, os da fila do robô primeiro, na ordem dela, e depois os outros, dos mais antigos para os novos.
 */
function proximaFotos(fila = [], now = Date.now()) {
  if (refeitosHoje(now) >= refazerPorDia()) return null;
  for (const n of [1, 2, 3]) {
    const l = proximaDe(fila, (x) => esperaFotos(x, now) === n);
    if (l) return l;
  }
  return null;
}

/**
 * Refaz com as fotos reais (refazerComCopia: a cópia do site volta nos mesmos casos e quando o site novo não sai com a
 * marca). As fotos aprovadas desta tentativa ficam guardadas: as mesmas fotos não fazem o robô tentar de novo. Com
 * fotos novas, o site refeito (ainda não enviado) volta para a sua aprovação: nenhuma mensagem sai antes dela.
 */
async function refazerComFotos(lead, now = Date.now()) {
  const porque = PORQUE_FOTOS[esperaFotos(lead, now)] || 'antes';
  const vistas = fotosReais.novidades(lead).aprovadas.map(f => f.id);
  const r = await refazerComCopia(lead, 'refazerFotos');
  if (leads.find(lead.id) === lead && lead.refazerFotos) {
    Object.assign(lead.refazerFotos, { porque, vistas });
    if (porque === 'novas' && lead.refazerFotos.resultado === 'refeito' && !lead.contactedAt) lead.refazerFotos.aprovar = true;
    storage.save('leads');
  }
  return r;
}

/** Refeito pelo robô com as fotos novas: o site espera a sua aprovação (nenhuma mensagem sai sozinha antes dela). */
const esperaSuaAprovacao = (l) => Boolean(l && l.refazerFotos && l.refazerFotos.aprovar && !l.contactedAt && !aprovada(l));

/**
 * As fotos reais no site, para o bloco "Fotos da empresa" da ficha: quantas autorizadas e do Google o site usa, as
 * aprovadas que ele ainda não considerou, se espera o robô (e por quê) e a última vez que o robô refez com as fotos.
 * null sem site do modelo novo ou fora dos nichos do motor novo.
 */
function infoFotos(lead, now = Date.now()) {
  const p = lead && lead.previa;
  if (!p || p.versao !== 2 || !p.projeto || !motor.ligado(lead)) return null;
  const n = fotosReais.novidades(lead);
  const vistas = vistasDe(lead);
  const pendentes = n.aprovadas.filter(f => !vistas.has(f.id));
  const rf = lead.refazerFotos || null;
  // As fotos novas que o robô vai usar (novasPeloRobo): ele espera 30 minutos sem novidade (e nenhuma em análise) e
  // refaz no máximo 1 vez por dia. As outras ficam com você (Refazer site)
  const doRobo = pendentes.length > 0 && podeRefazerFotos(lead, now) && novasPeloRobo(lead, pendentes);
  const comEspera = Boolean(n.analisando || now - n.ultima < ESPERA_FOTOS_MS);
  return {
    marca: fotosVivo.comFotosReais(p.projeto),
    autorizadas: (p.fotos || []).filter(f => f && f.real).length,
    google: (p.fotos || []).filter(f => f && !f.real).length,
    novas: pendentes.length,
    esperandoNovidade: doRobo && comEspera,
    amanha: doRobo && !comEspera && tentouHoje(lead, now),
    espera: PORQUE_FOTOS[esperaFotos(lead, now)] || '',
    robo: rf && !rf.copia ? { resultado: rf.resultado || '', em: rf.tentadoEm || null, motivo: rf.motivo || '', porque: rf.porque || '', aprovar: esperaSuaAprovacao(lead) } : null,
    refazendo: Boolean(rf && rf.copia)
  };
}

/** O motor novo na aba Aprovar: quantos sites esperam ser refeitos e a cota do dia (null sem nenhum nicho ligado). */
function painelMotor(now = Date.now()) {
  if (!motor.LIGADOS.size) return null;
  return {
    nichos: [...motor.LIGADOS], esperando: leads.all().filter(l => esperaMotorNovo(l, now)).length,
    nota: leads.all().filter(l => esperaNota(l, now)).length, // os sites com 8 esperando a correção nova
    qualidade: leads.all().filter(l => esperaQualidade(l, now)).length, // os sites esperando o ciclo de qualidade pelo robô
    fotos: leads.all().filter(l => esperaFotos(l, now)).length, // os sites esperando ser refeitos com as fotos reais
    metodologiaNova: ciclo.metodologiaNova(),
    hoje: refeitosHoje(now), porDia: refazerPorDia()
  };
}

// O que muda entre os dois "refazer" do robô: o motivo da montagem, o registro e o que o site novo precisa ter
const REFAZER = {
  refazerPadrao: {
    motivo: 'padrao', tipo: 'padrao_novo', nome: 'o padrão novo', novo: (p) => Boolean(p.projeto.arte),
    feito: 'Refeito com o padrão novo: estrutura própria, conferência completa e revisão comparada com o padrão de qualidade. O link continua o mesmo.'
  },
  refazerCriativo: {
    motivo: 'motor', tipo: 'motor_novo', nome: 'o motor novo', novo: (p) => Boolean(DNA.criativoDe(p.projeto)),
    feito: 'Refeito com o motor novo: direção criativa própria, comparação com os sites anteriores e conferência completa. O link continua o mesmo.'
  },
  // Os sites que ficaram com 8 na revisão de antes: fica a versão nova só se for melhor (melhorQue)
  // O "Refazer site" com a metodologia nova ligada: o site de agora fica guardado e só sai se o novo ficar melhor
  refazerQualidade: {
    motivo: 'manual', tipo: 'qualidade', nome: 'a metodologia nova', novo: (p) => Boolean(p.projeto), soMelhor: true,
    feito: 'Refeito com a metodologia nova (avaliação com evidências, correção do que ficou abaixo do padrão e confirmação). O link continua o mesmo.'
  },
  // As fotos reais (a marca fotos: 2): o site novo precisa sair com a marca (só fotos da própria empresa)
  refazerFotos: {
    motivo: 'fotos', tipo: 'fotos_reais', nome: 'as fotos reais', novo: (p) => fotosVivo.comFotosReais(p.projeto),
    feito: 'Refeito com as fotos reais da empresa: só fotos da própria empresa, no lugar certo e com o crédito do Google, e nenhuma imagem de banco. O link continua o mesmo.'
  },
  refazerNota: {
    motivo: 'nota', tipo: 'nota_nova', nome: 'a correção nova', novo: (p) => Boolean(DNA.criativoDe(p.projeto)), soMelhor: true,
    feito: 'Refeito com a correção nova (a revisão compara a composição, a 3ª rodada para quem fica com 8 e a medição sem correção possível decidida pela revisão). O link continua o mesmo.'
  },
  // A segunda chance (o site que não chegou ao padrão): do zero, com outra direção e o que a 1ª tentativa ensinou; fica
  // o melhor para enviar (melhorParaEnviar: primeiro o status, depois o que falta, depois a média)
  segundaChance: {
    motivo: 'segunda', tipo: 'segunda_chance', nome: 'a segunda chance', novo: (p) => Boolean(DNA.criativoDe(p.projeto)), comparar: 'enviar',
    feito: 'Refeito do zero pela segunda chance: outra direção criativa, com o que a 1ª tentativa ensinou, e o ciclo de qualidade completo. Ficou o site novo, melhor para enviar. O link continua o mesmo.'
  }
};

/**
 * O site novo ficou melhor que o anterior? 9 em tudo (publicada), ou menor nota maior, ou a mesma menor nota com média
 * maior. Devolve '' (melhor) ou o motivo para ficar o anterior.
 */
function melhorQue(novo, antigo) {
  const a = (antigo && antigo.qualidade) || {};
  const n = (novo && novo.qualidade) || {};
  const fmt = (v) => String(v ?? '—').replace('.', ',');
  // A avaliação nova (com evidências) dos dois: menos pontos faltando para o padrão, depois a média maior. O site de antes
  // avaliado pela revisão de antes não tem as evidências para comparar: fica o novo (o com erro já ficou de fora)
  if (n.metodo === 'avaliador') {
    if (a.metodo !== 'avaliador') return '';
    const AVm = require('./site/avaliacao');
    const fn = AVm.falta(n);
    const fa = AVm.falta(a);
    if (fn < fa || (fn === fa && (n.media ?? -1) > (a.media ?? -1))) return '';
    return `o site novo não ficou melhor: média ${fmt(n.media)} e menor nota ${fmt(n.minima)}, contra ${fmt(a.media)} e ${fmt(a.minima)} do anterior`;
  }
  if (novo.situacao === 'publicada') return '';
  if ((n.minima ?? -1) > (a.minima ?? -1)) return '';
  if ((n.minima ?? -1) === (a.minima ?? -1) && (n.media ?? -1) > (a.media ?? -1)) return '';
  return `o site novo não ficou melhor: menor nota ${fmt(n.minima)} e média ${fmt(n.media)}, contra ${fmt(a.minima)} e ${fmt(a.media)} do anterior`;
}

/**
 * Refaz com o padrão novo: guarda uma cópia do site (a prévia, a mensagem e os arquivos) e monta de novo, com o mesmo
 * link (a mensagem é reescrita com ele, como no Refazer site). A cópia volta quando a montagem falha, quando a IA não
 * monta o projeto (o site anterior é melhor que o projeto padrão), quando o site novo sai com erro e quando o sistema
 * reinicia no meio (iniciar). Falta de crédito, de chave ou o limite do dia: a cópia volta e o robô tenta de novo
 * depois (o erro sobe para ele); nos outros casos, uma vez só.
 */
const refazerComPadrao = (lead) => refazerComCopia(lead, 'refazerPadrao');
/** Refaz com o motor novo, do mesmo jeito (a cópia volta nos mesmos casos e quando o site novo não sai do motor novo). */
const refazerComMotor = (lead) => refazerComCopia(lead, 'refazerCriativo');
/** Refaz um site do motor novo que ficou com 8 (a cópia volta nos mesmos casos e quando o site novo não fica melhor). */
const refazerComNota = (lead) => refazerComCopia(lead, 'refazerNota');
/**
 * O botão Refazer site (e Criar o site / Tentar de novo): com a metodologia nova ligada e um site no ar, guarda uma
 * cópia do site e só troca se o novo ficar melhor (refazerComCopia); nos outros casos, monta como sempre.
 */
function refazer(lead, { motivo = 'manual' } = {}) {
  limparMarcasDoRobo(lead); // o seu clique: o site volta para o robô (sai dos separados) e a falha recomeça a contagem
  const p = lead.previa;
  if (ciclo.metodologiaNova() && p && p.versao === 2 && p.projeto && p.situacao !== 'montando' && !lead.contactedAt && !montando(lead) && valida(lead) && !comCopia(lead)) {
    return refazerComCopia(lead, 'refazerQualidade');
  }
  return preparar(lead, { motivo });
}

async function refazerComCopia(lead, marca) {
  const R = REFAZER[marca];
  const slug = lead.previa.slug;
  const dir = pastaCopia(slug, marca);
  fs.rmSync(dir, { recursive: true, force: true });
  if (fs.existsSync(fotos.pastaDaPrevia(slug))) fs.cpSync(fotos.pastaDaPrevia(slug), dir, { recursive: true });
  // As interrupções seguidas por reinício (só a segunda chance conta: iniciar) seguem com a marca
  const interrupcoes = (lead[marca] && lead[marca].interrupcoes) || 0;
  lead[marca] = { inicio: new Date().toISOString(), copia: { previa: clone(lead.previa), ia: clone(lead.ia) }, ...(interrupcoes ? { interrupcoes } : {}) };
  storage.save('leads');
  storage.flush(); // a cópia precisa estar no disco antes de a montagem trocar o site
  let falha = null;
  try { await preparar(lead, { motivo: R.motivo }); } catch (e) { falha = e; }
  if (leads.find(lead.id) !== lead) { fs.rmSync(dir, { recursive: true, force: true }); return null; } // excluída no meio
  const n = lead.previa;
  const montado = Boolean(!falha && n && n.projeto && R.novo(n) && n.situacao !== 'montando');
  // Segunda chance: o site novo entra no registro da qualidade antes de a cópia voltar (o freio e o relatório)
  if (marca === 'segundaChance' && montado) registrarTentativa(lead, 'segunda');
  const motivo = falha ? String(falha.message || falha).slice(0, 200)
    : !montado ? 'a montagem não terminou'
      : n.origem === 'padrao' ? 'a IA não montou o projeto, e o site anterior é melhor que o projeto padrão'
        : R.comparar === 'enviar' ? melhorParaEnviar(n, lead[marca].copia.previa)
          : n.situacao === 'com_erro' ? `o site novo saiu com erro${n.linkErro ? ` (${n.linkErro})` : ''}`
            : R.soMelhor ? melhorQue(n, lead[marca].copia.previa) : '';
  if (!motivo) {
    lead[marca] = { tentadoEm: new Date().toISOString(), resultado: 'refeito' };
    fs.rmSync(dir, { recursive: true, force: true });
    evento(lead, R.tipo, R.feito);
    storage.save('leads');
    return lead.previa;
  }
  const deNovo = Boolean(falha && FATAIS.includes(falha.tipo)); // crédito, chave ou limite: tenta de novo depois
  voltarCopia(lead, deNovo ? '' : motivo, marca);
  if (deNovo) throw falha;
  return lead.previa;
}

/** Devolve o site anterior (a cópia de refazerComCopia). motivo vazio: o robô tenta de novo depois. */
function voltarCopia(lead, motivo, marca = 'refazerPadrao') {
  const c = lead[marca] && lead[marca].copia;
  if (!c || !c.previa) { delete lead[marca]; return; }
  const slug = c.previa.slug;
  const dir = pastaCopia(slug, marca);
  if (fs.existsSync(dir)) {
    fotos.apagar(slug);
    fs.mkdirSync(path.dirname(fotos.pastaDaPrevia(slug)), { recursive: true });
    fs.renameSync(dir, fotos.pastaDaPrevia(slug));
  }
  lead.previa = c.previa;
  if (c.ia === undefined) delete lead.ia; else lead.ia = c.ia;
  delete lead.previaFalha;
  delete lead.montagem;
  delete lead.aprovacao;
  if (motivo) {
    lead[marca] = { tentadoEm: new Date().toISOString(), resultado: 'mantido', motivo };
    evento(lead, REFAZER[marca].tipo, `Não deu para refazer com ${REFAZER[marca].nome} (${motivo}); o site anterior continua.`);
  } else {
    delete lead[marca];
  }
  storage.save('leads');
}

// ─── Envio automático só com site 100% ────────────────────────────────────────
// Com o robô ligado, tudo acontece sozinho e só sai site no padrão: média 9,5 ou mais, nada abaixo de 9, todas as
// condições da liberação e, com a metodologia nova ligada, a avaliação nova confirmada. O site que não chega ao padrão
// ganha uma segunda chance (do zero, com outra direção e o que a 1ª tentativa ensinou); se também não chegar, é separado
// ("Não chegaram ao padrão") e nunca sai sozinho. O link que falhou é conferido de novo (sem IA), as montagens que pararam
// ganham uma nova tentativa, o freio protege o gasto e o relatório mostra o que segura as notas.
const HORA_MS = 3600000;
const FREIO_JANELA = 10; // os últimos 10 sites novos que o robô terminou...
const FREIO_MINIMO = 3;  // ...com menos de 3 no padrão: o robô para de montar e corrigir
const LOG_QUALIDADE_DIAS = 90;

/** O site chegou ao padrão: "Aprovado" e, com a metodologia nova ligada, com a avaliação nova confirmada. */
function noPadrao(l) {
  const p = l && l.previa;
  if (!p || p.versao !== 2 || !p.projeto || p.situacao === 'montando' || statusMontado(l) !== 'aprovado') return false;
  return !ciclo.metodologiaNova() || Boolean(p.qualidade && p.qualidade.metodo === 'avaliador' && p.qualidade.confirmada);
}

/** Separado pelo robô: não chegou ao padrão e o robô não tenta mais sozinho (só com um clique seu). */
const separado = (l) => Boolean(l && l.separado);

/**
 * Pode sair sozinho (sem a sua aprovação)? O site pronto (no ar, validado, ativo e sem montagem), no padrão (noPadrao),
 * sem nenhum passo do robô ou seu esperando por ele e fora dos separados. Não olha a mensagem nem as fotos do Google do
 * dia (src/autosend.js).
 */
function saiSozinho(l, now = Date.now()) {
  if (!pronta(l, now) || montando(l) || separado(l)) return false;
  // A regra das fotos reais (absoluta): só sai sozinho o site com as fotos reais da empresa e nada desenhado no lugar de
  // foto. O motor de antes, as imagens de banco e as peças com desenho ficam para o robô refazer ou para você
  if (!soFotosReais(l)) return false;
  // A pizzaria que ganhou os pedidos online (marcarPedidosOnline), o site que perdeu os desenhos no lugar de foto
  // (marcarSoFotosReais) e o que ganhou a composição da primeira dobra (marcarComposicao) só saem sozinhos depois de uma
  // conferência nova: a marca sai quando ela é publicada
  if (l.previa && l.previa.reconferir && ['pedidos', 'fotos', 'composicao'].includes(l.previa.reconferir.motivo)) return false;
  if (esperaPadraoNovo(l, now) || esperaMotorNovo(l, now) || esperaFotos(l, now) || esperaSuaAprovacao(l) || esperaQualidade(l, now) || parecidaDemais(l)) return false;
  return noPadrao(l);
}

// ─── Segunda chance ───────────────────────────────────────────────────────────
const segundaChanceUsada = (l) => Boolean(l.segundaChance && (l.segundaChance.tentadoEm || l.segundaChance.copia));

/**
 * Espera a segunda chance (refazerSegundaChance): com a metodologia nova ligada, o site do motor novo que não sai sozinho
 * e que nenhum outro passo do robô vai cuidar. De fora, como nos outros "refazer": o site enviado, aprovado por você ou com
 * a mensagem editada por você, a empresa fora do envio automático, o padrão de qualidade, o site desativado ou vencido, a
 * cópia ou o ciclo em andamento, a falha pendente, a montagem que parou no meio (o robô monta de novo), o site que espera
 * a sua aprovação, as fotos novas ou o link, os separados e o site que já teve a segunda chance.
 */
function esperaSegundaChance(l, now = Date.now()) {
  const p = l && l.previa;
  if (!ciclo.metodologiaNova() || !p || p.versao !== 2 || !p.projeto || !DNA.criativoDe(p.projeto) || !motor.ligado(l)) return false;
  if (l.contactedAt || l.autoSkip || l.status !== 'novo' || refazerPorDia() < 1) return false;
  if (l.aprovacao || (l.ia && l.ia.editada) || separado(l) || segundaChanceUsada(l)) return false;
  if (comCopia(l) || l.cicloQualidade || l.previaFalha || p.parou) return false;
  if (!valida(l, now) || desativada(l) || montando(l) || p.situacao === 'montando' || ehOuFoiPadrao(l)) return false;
  if (esperaPadraoNovo(l, now) || esperaMotorNovo(l, now) || esperaNota(l, now) || esperaQualidade(l, now) || esperaFotos(l, now) || esperaSuaAprovacao(l) || esperaLink(l, now)) return false;
  return !saiSozinho(l, now);
}

/** A próxima segunda chance (o robô, um por vez), dentro da cota do dia: as da fila do robô primeiro, depois as outras. */
function proximaSegundaChance(fila = [], now = Date.now()) {
  if (refeitosHoje(now) >= refazerPorDia()) return null;
  return proximaDe(fila, (l) => esperaSegundaChance(l, now));
}

/** A segunda chance: monta de novo, do zero (refazerComCopia), e fica o site melhor para enviar (melhorParaEnviar). */
async function refazerSegundaChance(lead) {
  evento(lead, 'segunda_chance', 'O site não chegou ao padrão: o robô monta de novo, do zero, com outra direção criativa e com o que esta tentativa ensinou.');
  return refazerComCopia(lead, 'segundaChance');
}

/**
 * O que a 1ª tentativa ensina à segunda chance (src/site/criativo/prompt.js pedidoV3): a direção criativa dela, os critérios
 * abaixo de 9 (o problema e onde) e o que falhou na liberação (informação inventada, parecido demais, testes de uso,
 * demonstração e erros técnicos). { criativo, problemas } ou null.
 */
function licoesDe(p) {
  if (!p || !p.projeto) return null;
  const q = p.qualidade || {};
  const problemas = [];
  for (const c of revisao.CRITERIOS) {
    const n = q.notas && q.notas[c.id];
    if (!n || !Number.isFinite(n.nota) || n.nota >= revisao.META) continue;
    const t = String(n.problema || n.motivo || '').replace(/\s+/g, ' ').trim();
    problemas.push(`${c.nome} (nota ${n.nota})${t ? `: ${t}` : ''}${n.onde ? ` Onde: ${String(n.onde).trim()}.` : ''}`.slice(0, 400));
  }
  const lib = liberacao({ previa: p });
  const comErros = Boolean(p.conferencia && (p.conferencia.erros || []).length);
  for (const f of (lib ? lib.falhas : [])) {
    if (!f.motivo || !['inventado', 'parecido', 'testes', 'demonstracao', 'erros'].includes(f.id) || (f.id === 'erros' && !comErros)) continue;
    problemas.push(`${f.nome}: ${f.motivo}`.slice(0, 400));
  }
  return { criativo: DNA.criativoDe(p.projeto), problemas: problemas.slice(0, 14) };
}

/**
 * Segunda chance: o site novo é melhor para enviar que o anterior? Primeiro o status (no padrão; depois "Aprovado" sem a
 * confirmação ou "Aguardando revisão manual"; depois "Reprovado"), depois o que falta para o padrão, depois a média.
 * Assim um "Aprovado" com média menor ganha de um anterior com média maior e parecido demais. Devolve '' (fica o novo) ou
 * o motivo para ficar o anterior.
 */
function melhorParaEnviar(novo, antigo) {
  const AVm = require('./site/avaliacao');
  const resumo = (p) => {
    const l = { previa: p };
    const st = statusMontado(l);
    const q = (p && p.qualidade) || {};
    return { st, chave: [noPadrao(l) ? 2 : st === 'reprovado' ? 0 : 1, -AVm.falta(q), Number.isFinite(q.media) ? q.media : -1], media: q.media };
  };
  const n = resumo(novo);
  const a = resumo(antigo);
  for (let i = 0; i < n.chave.length; i++) {
    if (n.chave[i] === a.chave[i]) continue;
    if (n.chave[i] > a.chave[i]) return '';
    break;
  }
  const fmt = (x) => `${revisao.STATUS[x.st] || x.st}${Number.isFinite(x.media) ? `, média ${String(x.media).replace('.', ',')}` : ''}`;
  return `o site da segunda chance não ficou melhor para enviar: ${fmt(n)}, contra ${fmt(a)} do anterior`;
}

// ─── Link que falhou: conferir de novo, sem IA ────────────────────────────────
const conferindoLink = new Set(); // as conferências do link em andamento (só em memória)

/**
 * O link falhou e todo o resto passaria (o site "Reprovado" só pelo link, ou sem a validação depois de uma falha no
 * envio): o robô confere de novo, sem IA, 1 vez por hora, até o site vencer. Uma falha no link é do servidor ou da rede, e
 * um site novo não resolve. Com a metodologia nova ligada, só o site com a avaliação nova confirmada (o resto o robô refaz).
 */
function esperaLink(l, now = Date.now()) {
  const p = l && l.previa;
  if (!p || p.versao !== 2 || !p.projeto || p.validadaEm || !p.linkErro || p.situacao === 'montando' || montando(l)) return false;
  if (l.contactedAt || l.autoSkip || l.status !== 'novo' || !valida(l, now) || desativada(l)) return false;
  const q = p.qualidade || {};
  if (ciclo.metodologiaNova() && !(q.metodo === 'avaliador' && q.confirmada)) return false;
  const sit = revisao.situacao(p.conferencia, p.qualidade);
  return revisao.portao({ qualidade: p.qualidade, conferencia: p.conferencia, validadaEm: 'a conferir', linkErro: '', situacao: sit, parecido: parecidaDemais(l) }).ok;
}

/** Quando o link deste site foi conferido pela última vez (a conferência do robô ou o último registro do link). */
function ultimaConferenciaDoLink(p) {
  let t = Date.parse(p.linkConferidoEm || '') || 0;
  for (const h of p.historico || []) if (h.tipo === 'link_erro' || h.tipo === 'link') t = Math.max(t, Date.parse(h.em) || 0);
  return t;
}

/** O próximo link para conferir de novo: 1 hora depois da última conferência, e nunca dois ao mesmo tempo no mesmo site. */
function proximaLink(fila = [], now = Date.now()) {
  return proximaDe(fila, (l) => !conferindoLink.has(l.id) && esperaLink(l, now) && now - ultimaConferenciaDoLink(l.previa) >= HORA_MS);
}

/**
 * Confere o link de novo (sem IA). A hora fica guardada antes da resposta (o robô não confere duas vezes). Abriu: a
 * situação é recalculada com a conferência e as notas guardadas, e o passo de sempre escreve a mensagem que faltou.
 */
async function conferirLinkDeNovo(lead) {
  const p = lead && lead.previa;
  if (!p || conferindoLink.has(lead.id)) return null;
  conferindoLink.add(lead.id);
  p.linkConferidoEm = new Date().toISOString();
  storage.save('leads');
  try {
    const v = await validarLink(lead);
    // Mudou no meio (outra montagem, outro site ou validado por você): não mexe
    if (leads.find(lead.id) !== lead || lead.previa !== p || p.validadaEm || montando(lead) || p.situacao === 'montando') return v;
    if (v.ok) {
      p.validadaEm = new Date().toISOString();
      p.linkErro = '';
      p.situacao = revisao.situacao(p.conferencia, p.qualidade);
      evento(lead, 'link', 'O robô conferiu o link de novo e ele abriu (a página, o estilo, o script e a capa).');
      evento(lead, 'liberacao', textoLiberacao(lead));
    } else {
      p.linkErro = v.erro;
      storage.save('leads');
    }
    return v;
  } finally {
    conferindoLink.delete(lead.id);
  }
}

// ─── Montagens que pararam: nova tentativa sozinha ────────────────────────────
/**
 * A montagem que não terminou: a falha antes de a empresa ter um site no ar (previaFalha) ou a página que ficou
 * "Reprovado" sem nota porque a montagem parou no meio (previa.parou). { tipo, em, comSite } ou null.
 */
function montagemParada(l, now = Date.now()) {
  const p = l && l.previa;
  const noAr = Boolean(p && p.versao === 2 && p.projeto && valida(l, now) && p.situacao !== 'montando');
  if (l && l.previaFalha && !noAr) return { tipo: l.previaFalha.tipo || 'erro', em: l.previaFalha.em, comSite: false };
  if (p && p.versao === 2 && p.parou && p.situacao === 'com_erro' && valida(l, now)) return { tipo: p.parou.tipo || 'erro', em: p.parou.em, comSite: true };
  return null;
}

/**
 * A montagem parada ainda pode ganhar a nova tentativa sozinha (agora ou depois)? Uma vez (a marca repetirFalha); a
 * interrompida por um reinício, até 2 seguidas. Nunca com a empresa fora do envio automático, enviada ou desativada.
 */
function repeticaoPossivel(l, now = Date.now()) {
  const m = montagemParada(l, now);
  if (!m || l.autoSkip || l.contactedAt || l.status !== 'novo' || desativada(l) || montando(l)) return false;
  if (m.tipo === 'interrompida') return (l.interrompidas || 0) < MAX_INTERRUPCOES;
  return !l.repetirFalha;
}

/**
 * A nova tentativa já pode? Créditos, chave ou pedido recusado (o robô pausou): depois que você liga o robô de novo
 * (ligadoEm). O limite do dia ou do mês: quando ele libera. Os outros erros: depois de 1 hora. A interrompida: já.
 */
function repeticaoDevida(l, { ligadoEm = null, now = Date.now() } = {}) {
  if (!repeticaoPossivel(l, now)) return false;
  const m = montagemParada(l, now);
  if (m.tipo === 'interrompida') return true;
  const em = Date.parse(m.em || '') || 0;
  if (m.tipo === 'pausa' || m.tipo === 'config') return Boolean(ligadoEm) && Date.parse(ligadoEm) > em;
  if (m.tipo === 'limite') return !limiteDoDia(now) && !ia.limiteAtingido(now);
  return now - em >= HORA_MS;
}

/** A próxima montagem parada da fila do robô cuja nova tentativa já pode (repeticaoDevida). */
function proximaReconstrucao(fila = [], { ligadoEm = null, now = Date.now() } = {}) {
  return fila.find(l => repeticaoDevida(l, { ligadoEm, now })) || null;
}

/**
 * O robô monta o site de uma empresa da fila: a nova, a nova tentativa de uma montagem que parou (a marca repetirFalha:
 * uma vez) ou a interrompida por um reinício. O site que terminou entra no registro da qualidade (o freio e o relatório).
 */
async function prepararPeloRobo(lead, now = Date.now()) {
  const m = montagemParada(lead, now);
  const falhaAntes = lead.previaFalha;
  if (m && m.tipo !== 'interrompida') {
    lead.repetirFalha = { em: new Date().toISOString(), tipo: m.tipo };
    if (lead.previa) evento(lead, 'repeticao', `O robô monta de novo, uma vez, a montagem que ${m.comSite ? 'parou no meio' : 'não terminou'}.`);
    storage.save('leads');
  }
  try {
    const r = await preparar(lead, { motivo: 'envio' });
    if (r && leads.find(lead.id) === lead && lead.previa && lead.previa.situacao !== 'montando') registrarTentativa(lead, 'novo');
    return r;
  } catch (e) {
    // Não chegou a montar (a falha é a mesma de antes): a nova tentativa não foi gasta
    if (m && m.tipo !== 'interrompida' && lead.previaFalha === falhaAntes && !(lead.previa && lead.previa.parou && lead.previa.parou.em !== m.em)) {
      delete lead.repetirFalha;
      storage.save('leads');
    }
    throw e;
  }
}

// ─── Separados ("Não chegaram ao padrão") ─────────────────────────────────────
/**
 * O robô ainda vai fazer alguma coisa sozinho com o site desta empresa? (montar, corrigir, refazer, conferir o link,
 * montar de novo a que parou ou devolver a cópia)
 */
function pendenteDoRobo(l, { now = Date.now() } = {}) {
  if (montando(l) || comCopia(l) || l.cicloQualidade) return true;
  if (esperaPadraoNovo(l, now) || esperaMotorNovo(l, now) || esperaNota(l, now) || esperaQualidade(l, now) || esperaFotos(l, now) || esperaSuaAprovacao(l)) return true;
  return esperaSegundaChance(l, now) || esperaLink(l, now) || repeticaoPossivel(l, now);
}

/** Por que o site foi separado (o histórico e a lista "Não chegaram ao padrão"). */
function motivoDoSeparado(l) {
  const sc = l.segundaChance;
  const porque = sc && sc.tentadoEm ? 'A segunda chance também não chegou ao padrão.'
    : !ciclo.metodologiaNova() ? 'Não chegou ao padrão (a segunda chance vale com a metodologia nova ligada).'
      : 'Não chegou ao padrão.';
  const lib = liberacao(l);
  const falta = lib ? lib.falhas.map(f => f.motivo).filter(Boolean).slice(0, 3).join(' ') : '';
  return `${porque}${falta ? ` ${falta}` : ''}`.slice(0, 500);
}

/**
 * Separa os sites que não chegaram ao padrão e que o robô não vai mais tentar sozinho (a segunda chance já rodou, ou
 * ela não cabe: a metodologia nova desligada). O separado não ocupa vaga à frente, nunca sai sozinho e, quando vence, a
 * empresa não ganha site novo do robô. A marca sai com o seu clique (Refazer site, Avaliar e corrigir ou Aprovar).
 * Os sites que você aprovou ou cuja mensagem você editou ficam com você. Devolve quantos foram separados agora.
 */
function marcarSeparados({ now = Date.now() } = {}) {
  let n = 0;
  for (const l of leads.all()) {
    if (l.separado || l.contactedAt || l.autoSkip || l.status !== 'novo' || l.aprovacao || (l.ia && l.ia.editada)) continue;
    const p = l.previa;
    if (!p || p.versao !== 2 || !p.projeto || p.situacao === 'montando' || !valida(l, now) || desativada(l)) continue;
    if (saiSozinho(l, now) || pendenteDoRobo(l, { now })) continue;
    l.separado = { em: new Date(now).toISOString(), motivo: motivoDoSeparado(l) };
    evento(l, 'separado', `${l.separado.motivo} O robô não envia este site: ele fica em "Não chegaram ao padrão", na aba Aprovar.`);
    n++;
  }
  return n;
}

/** O seu clique (Refazer site, Avaliar e corrigir, Aprovar ou Tentar de novo): sai dos separados e a nova tentativa sozinha recomeça. */
function limparMarcasDoRobo(lead) {
  if (!lead || !(lead.separado || lead.repetirFalha || lead.interrompidas)) return;
  delete lead.separado;
  delete lead.repetirFalha;
  delete lead.interrompidas;
  storage.save('leads');
}

/** O site mostra fotos do Google? (cada foto mostrada conta no limite do dia: src/fotos-google.js) */
const comFotosDoGoogle = (l) => Boolean(l && l.previa && (l.previa.fotos || []).some(f => f && !f.real));

/** Para a ficha e a aba Aprovar: no padrão, a segunda chance, o link que o robô confere de novo, a montagem que parou e o separado. */
function infoRobo(lead, now = Date.now()) {
  const p = lead && lead.previa;
  if (!p || p.versao !== 2) return null;
  const sc = lead.segundaChance || null;
  return {
    noPadrao: noPadrao(lead),
    separado: lead.separado || null,
    segunda: esperaSegundaChance(lead, now) ? 'espera' : sc && sc.copia ? 'refazendo' : sc && sc.tentadoEm ? (sc.resultado || 'tentada') : '',
    segundaMotivo: (sc && sc.motivo) || '',
    link: esperaLink(lead, now),
    parou: Boolean(p.parou && p.situacao === 'com_erro')
  };
}

// ─── Registro da qualidade, freio e relatório ─────────────────────────────────
/**
 * O retrato da qualidade de um site (o registro e o relatório): o status, se chegou ao padrão, as notas abaixo de 9 (com
 * o problema e onde), as notas 9 ou 10 sem evidência, as limitadas pelas medições do navegador, o que falhou na liberação
 * e por que o ciclo parou.
 */
function retratoDaQualidade(lead, p = lead && lead.previa) {
  const l = { previa: p };
  const q = (p && p.qualidade) || {};
  const notas = q.notas || {};
  const lib = liberacao(l);
  const com = (id) => notas[id] && Number.isFinite(notas[id].nota);
  return {
    leadId: lead.id, segmento: lead.segment || '',
    status: statusMontado(l), noPadrao: noPadrao(l), metodo: q.metodo || (q.completa ? 'revisao' : ''), confirmada: Boolean(q.confirmada),
    media: Number.isFinite(q.media) ? q.media : null, minima: Number.isFinite(q.minima) ? q.minima : null,
    abaixo: revisao.IDS.filter(id => com(id) && notas[id].nota < revisao.META).map(id => ({
      id, nota: notas[id].nota, problema: String(notas[id].problema || notas[id].motivo || '').slice(0, 300), onde: String(notas[id].onde || '').slice(0, 120)
    })),
    semEvidencia: revisao.IDS.filter(id => com(id) && notas[id].nota >= revisao.META && notas[id].semEvidencia),
    tetos: revisao.IDS.filter(id => com(id) && Number.isFinite(notas[id].ia) && Number.isFinite(notas[id].teto) && notas[id].teto < notas[id].ia)
      .map(id => ({ id, teto: notas[id].teto, ia: notas[id].ia, problema: String(notas[id].problema || '').slice(0, 300) })),
    falhas: lib ? lib.falhas.map(f => f.id) : [],
    parada: String((q.ciclo && q.ciclo.parada) || '').slice(0, 200),
    custo: Math.round(((p && p.custo) || 0) * 1e6) / 1e6
  };
}

/**
 * Uma linha por tentativa do robô (qualidade-log): o tipo (novo, ciclo ou segunda chance) e o retrato da qualidade do site
 * que ela produziu (na segunda chance, o site novo, antes de a cópia voltar). Guarda 90 dias.
 */
function registrarTentativa(lead, tipo, p = lead && lead.previa) {
  if (!lead || !p || p.versao !== 2 || !p.projeto || p.situacao === 'montando') return null;
  const linha = { at: new Date().toISOString(), tipo, ...retratoDaQualidade(lead, p) };
  const log = storage.read('qualidade-log', []);
  log.push(linha);
  const corte = Date.now() - LOG_QUALIDADE_DIAS * 86400000;
  while (log.length && Date.parse(log[0].at) < corte) log.shift();
  if (log.length > 5000) log.splice(0, log.length - 5000);
  storage.save('qualidade-log');
  return linha;
}

/**
 * O freio de qualidade (protege o gasto): dos últimos 10 sites novos que o robô terminou (depois do último Continuar),
 * menos de 3 chegaram ao padrão. O robô para de montar e corrigir; o envio dos aprovados, a mensagem e a conferência do
 * link continuam. As segundas chances não contam. Devolve { bons, total, texto } ou null.
 */
function freio() {
  const liberado = Date.parse(storage.read('settings', {}).freioLiberadoEm || '') || 0;
  const ultimos = storage.read('qualidade-log', []).filter(e => e.tipo === 'novo' && Date.parse(e.at) > liberado).slice(-FREIO_JANELA);
  if (ultimos.length < FREIO_JANELA) return null;
  const bons = ultimos.filter(e => e.noPadrao).length;
  if (bons >= FREIO_MINIMO) return null;
  return {
    bons, total: ultimos.length,
    texto: `A maioria dos sites não está chegando ao padrão: dos últimos ${ultimos.length} sites novos, ${bons === 0 ? 'nenhum chegou' : bons === 1 ? 'só 1 chegou' : `só ${bons} chegaram`}. O robô parou de montar e corrigir (o envio dos aprovados continua). Mande o relatório da qualidade, ou clique em Continuar.`
  };
}

/** Continuar (o aviso do freio): a contagem recomeça daqui. */
function liberarFreio() {
  const s = storage.read('settings', {});
  s.freioLiberadoEm = new Date().toISOString();
  storage.save('settings');
  return s.freioLiberadoEm;
}

/**
 * O relatório da qualidade (src/site/relatorio.js): os sites em Aprovar agora, as tentativas do robô dos últimos 30 dias
 * (qualidade-log), os separados e o gasto da IA no período (ia-log, que guarda o custo de cada chamada).
 */
function relatorioQualidade(now = Date.now()) {
  const desde = now - relatorio.DIAS * 86400000;
  const agora = leads.all()
    .filter(l => !l.contactedAt && !l.autoSkip && l.status === 'novo' && l.previa && l.previa.versao === 2 && l.previa.projeto &&
      l.previa.situacao !== 'montando' && valida(l, now) && !desativada(l))
    .map(l => ({ ...retratoDaQualidade(l), separado: separado(l), noRobo: pendenteDoRobo(l, { now }), aprovadaPorVoce: aprovada(l) }));
  const gasto30 = storage.read('ia-log', []).reduce((s, e) => s + (Date.parse(e.at) >= desde && Number.isFinite(e.custo) ? e.custo : 0), 0);
  const separados30 = leads.all().filter(l => l.separado && Date.parse(l.separado.em) >= desde).length;
  return relatorio.montar({
    agora, log: storage.read('qualidade-log', []), gasto30, separados30, metodologiaNova: ciclo.metodologiaNova(), aprovarAntes: aprovarAntes(), now
  });
}

module.exports = {
  base, configurada, ligada, aprovarAntes, sitesPorDia, sitesHoje, limiteDoDia, valida, pronta, desativada, urlPublica, urlDe, urlEnviavel, urlPainel, urlPainelEnviavel, previaDoLink, previaDoLinkComMiniatura, miniaturaDoLink, porSlug, escolherFotos,
  preparar, montando, criando: montando, prepararTudo, validarLink, revalidar, iniciar, limparVencidas,
  aprovada, aprovar, desaprovar, desativar, reativar, exportar, registrarAbertura, registrarAberturaPainel, registrarEnvio, arquivoCaptura, info, evento, estruturar, recentesArte,
  status, statusMontado, liberacao, textoLiberacao,
  marcarPadrao, tirarPadrao, padraoAutomatico, infoPadrao, painelPadrao, motivoSemPadrao, esperaPadraoNovo, proximaPadraoNovo, refazerComPadrao, parecidaDemais,
  REFAZER_POR_DIA, refazerPorDia, refeitosHoje, esperaMotorNovo, proximaMotorNovo, painelMotor, refazerComMotor, limitesSemBanco,
  esperaNota, proximaNota, refazerComNota, melhorQue, RODADA_EXTRA,
  qualidade, versoes, esperaQualidade, proximaQualidade, qualidadePeloRobo, refazer, conferenciaGuardada,
  conferenciaErrada, reconferirPeloRobo, marcarReconferir, proximaReconferir, RECONFERIR, CONF_ERRADA, marcarPedidosOnline, PEDIDOS_ONLINE, marcarSoFotosReais, SO_FOTOS_REAIS, soFotosReais, marcarComposicao, COMPOSICAO,
  ESPERA_FOTOS_MS, fotosNovas, esperaFotos, proximaFotos, refazerComFotos, esperaSuaAprovacao, infoFotos,
  opcoesDaConferencia,
  // Envio automático só com site 100%
  noPadrao, saiSozinho, separado, esperaSegundaChance, proximaSegundaChance, refazerSegundaChance, licoesDe, melhorParaEnviar,
  esperaLink, proximaLink, conferirLinkDeNovo, montagemParada, repeticaoPossivel, repeticaoDevida, proximaReconstrucao, prepararPeloRobo,
  pendenteDoRobo, marcarSeparados, limparMarcasDoRobo, comFotosDoGoogle, infoRobo, retratoDaQualidade, registrarTentativa, freio, liberarFreio,
  relatorioQualidade, refazerPorDiaEscolhido, REFAZER_POR_DIA_MAX, MAX_INTERRUPCOES, FREIO_JANELA, FREIO_MINIMO,
  arquivoCapturaVersao: (lead, n, nome) => ciclo.arquivoCapturaVersao(lead, n, nome),
  pagina: (lead) => pagina.pagina(lead, { base: base() }),
  css: (lead) => pagina.css(lead),
  icone: (lead) => pagina.iconeSvg(lead),
  paginaExpirada: pagina.paginaExpirada,
  paginaDesativada: pagina.paginaDesativada,
  paginaNaoEncontrada: pagina.paginaNaoEncontrada,
  ETAPAS, SITUACOES, VALIDADE_MS, SITES_POR_DIA_PADRAO, SITES_POR_DIA_MAX
};
