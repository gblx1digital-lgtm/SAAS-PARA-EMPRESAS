/**
 * Prévia automática do site de cada empresa: uma página no próprio sistema, com link próprio
 * (ex.: https://<endereço>/p/pizzaria-bella-massa-7k2q9x), feita para ir junto da 1ª mensagem.
 *
 * - Textos escritos pela IA a partir da ficha do Google (se a IA falhar, entram textos padrão do nicho).
 * - Fotos do Google (primeiro as publicadas pela própria empresa), com o crédito do autor.
 * - Vale 30 dias (o mesmo prazo em que as fotos ficam guardadas). Depois, a página avisa que expirou.
 * - Aberturas contadas pelo pedido do CSS da página: robôs que só leem o HTML (como o do cartão do
 *   link no WhatsApp) e você mesmo, com login, não contam.
 *
 * Endereço dos links: PREVIA_URL (ex.: https://previa.seudominio.com.br) ou, sem ela, o domínio
 * público que o Railway cria (RAILWAY_PUBLIC_DOMAIN).
 */
const crypto = require('crypto');
const storage = require('./storage');
const leads = require('./leads');
const ia = require('./ia');
const regras = require('./ia-regras');
const pagina = require('./previa-pagina');
const whatsapp = require('./whatsapp');
const google = require('./google');

const VALIDADE_MS = 30 * 86400000;
const MAX_FOTOS = 8;
const SLUG = /^[a-z0-9-]{3,90}$/;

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
function valida(lead, now = Date.now()) {
  const p = lead && lead.previa;
  return Boolean(p && p.slug && Date.parse(p.expiraEm) > now);
}
function urlDe(lead) { return valida(lead) && base() ? `${base()}/p/${lead.previa.slug}` : ''; }

function porSlug(slug) {
  if (!SLUG.test(String(slug || ''))) return null;
  return leads.all().find(l => l.previa && l.previa.slug === slug) || null;
}

function novoSlug(lead) {
  const nome = regras.semAcento(regras.nomeCurto(lead.name)).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'empresa';
  const sorte = crypto.randomBytes(6).toString('base64').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 6).padEnd(6, 'x');
  return `${nome}-${sorte}`;
}

/** Até 8 fotos: primeiro as publicadas pela própria empresa, depois as dos clientes. */
function escolherFotos(lead) {
  const nomes = [regras.semAcento(lead.name), regras.semAcento(regras.nomeCurto(lead.name))];
  const fotos = (lead.photos || []).map((p, i) => {
    const autor = (p.authors || []).map(a => a.name).filter(Boolean).join(', ');
    const daEmpresa = (p.authors || []).some(a => a.name && nomes.includes(regras.semAcento(a.name)));
    return { i, autor, daEmpresa };
  });
  return [...fotos.filter(f => f.daEmpresa), ...fotos.filter(f => !f.daEmpresa)].slice(0, MAX_FOTOS).map(({ i, autor }) => ({ i, autor }));
}

/** Quem prospecta (para o botão "Gostou? Fale com..."): seu nome e o número do chip conectado. */
function contato() {
  const s = storage.read('settings', {});
  const digits = String(whatsapp.status().phone || '').replace(/\D/g, '');
  return { nome: String(s.senderName || '').trim(), wa: digits.length >= 10 && digits.length <= 11 ? `55${digits}` : '' };
}

const emAndamento = new Map(); // id → Promise
function criando(lead) { return Boolean(lead && emAndamento.has(lead.id)); }

/**
 * Cria (ou refaz) a prévia da empresa. Ao refazer, o link continua o mesmo (quem já recebeu
 * continua abrindo). Erros da IA de chave, créditos ou limite sobem; outros viram textos padrão.
 */
function criar(lead, { motivo = 'previa' } = {}) {
  if (emAndamento.has(lead.id)) return emAndamento.get(lead.id);
  const p = (async () => {
    let textos;
    let origem = 'ia';
    let custo = 0;
    let aviso = '';
    try {
      const r = await ia.escreverTextosPrevia(lead, { motivo });
      textos = r.textos;
      custo = r.custo;
    } catch (e) {
      if (['pausa', 'config', 'limite'].includes(e.tipo)) throw e;
      textos = pagina.textosPadrao(lead);
      origem = 'padrao';
      aviso = e.message;
    }
    if (leads.find(lead.id) !== lead) return null; // excluída no meio
    const antes = lead.previa || {};
    const agora = new Date();
    lead.previa = {
      slug: antes.slug || novoSlug(lead),
      criadaEm: agora.toISOString(),
      expiraEm: new Date(agora.getTime() + VALIDADE_MS).toISOString(),
      textos, origem, aviso, custo,
      fotos: escolherFotos(lead),
      contato: contato(),
      aberturas: antes.aberturas || 0,
      primeiraAberturaEm: antes.primeiraAberturaEm || null,
      ultimaAberturaEm: antes.ultimaAberturaEm || null
    };
    storage.save('leads');
    // Já deixa a 1ª foto guardada: é a imagem do cartão do link no WhatsApp (precisa sair rápido)
    const capa = lead.previa.fotos[0] && (lead.photos || [])[lead.previa.fotos[0].i];
    if (capa) google.photo(capa.name, 1200).catch(() => {});
    return lead.previa;
  })().finally(() => emAndamento.delete(lead.id));
  emAndamento.set(lead.id, p);
  return p;
}

/**
 * Prévia (se estiver ligada e a empresa ainda não tiver uma válida) e depois a mensagem.
 * Se a prévia não sair, a mensagem sai sem o link (oferecendo a demonstração, como antes).
 */
async function prepararTudo(lead, opts = {}) {
  if (ligada() && !valida(lead) && !lead.contactedAt) {
    try { await criar(lead, { motivo: opts.motivo }); } catch (e) {
      if (['pausa', 'config', 'limite'].includes(e.tipo)) throw e;
    }
  }
  return ia.preparar(lead, opts);
}

function registrarAbertura(lead) {
  const p = lead.previa;
  const agora = new Date().toISOString();
  p.aberturas = (p.aberturas || 0) + 1;
  if (!p.primeiraAberturaEm) p.primeiraAberturaEm = agora;
  p.ultimaAberturaEm = agora;
  storage.save('leads');
}

/** Resumo para a ficha e para a lista. */
function info(lead) {
  const p = lead && lead.previa;
  if (!p) return { existe: false, valida: false, criando: criando(lead), configurada: configurada() };
  return {
    existe: true, valida: valida(lead), url: base() ? `${base()}/p/${p.slug}` : '', criadaEm: p.criadaEm, expiraEm: p.expiraEm,
    aberturas: p.aberturas || 0, primeiraAberturaEm: p.primeiraAberturaEm, ultimaAberturaEm: p.ultimaAberturaEm,
    origem: p.origem, fotos: (p.fotos || []).length, criando: criando(lead), configurada: configurada()
  };
}

module.exports = {
  base, configurada, ligada, valida, urlDe, porSlug, criar, criando, prepararTudo, registrarAbertura, info, escolherFotos,
  pagina: (lead) => pagina.pagina(lead, { base: base() }),
  paginaExpirada: pagina.paginaExpirada,
  paginaNaoEncontrada: pagina.paginaNaoEncontrada,
  css: pagina.css,
  recursos: pagina.recursos,
  VALIDADE_MS
};
