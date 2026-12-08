/**
 * A página onde o dono da empresa manda as fotos para o site (/p/<site>/fotos?t=...): o link vem da GBL (ficha da
 * empresa: "Copiar link para o dono"), vale 14 dias e pode ser cancelado. Celular primeiro, fora dos buscadores
 * (noindex), com o aviso de autorização e de como as fotos são usadas (LGPD).
 * O dono escolhe as fotos, informa o nome, marca a autorização (e, se aparecem pessoas, a autorização delas) e envia;
 * cada foto sobe sozinha (src/site/fotos-dono.js) e aparece na lista com o status. Com o Perfil da Empresa no Google
 * configurado (src/gbp.js), ele também pode importar as fotos publicadas pela empresa.
 */
const regras = require('../ia-regras');
const { esc } = require('./pagina');
const { AUTORIZACAO, LIMITES } = require('../fotos-reais');
const { MAX_BYTES } = require('../fotos-reais-sharp');

const dataBR = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); };

function cabeca(titulo) {
  return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer"><meta name="color-scheme" content="light dark">
<title>${esc(titulo)}</title><link rel="stylesheet" href="/p/arquivos/fotos-dono.css"></head>`;
}

/**
 * A página do dono. token: o do link (vai nos envios); expira: ISO; gbp: o Perfil da Empresa no Google está configurado;
 * mensagem: um aviso no topo (ex.: a volta da importação do Perfil da Empresa).
 */
function paginaFotosDono(lead, { token, expira, gbp = false, mensagem = null } = {}) {
  const n = regras.nomeCurto(lead.name) || 'sua empresa';
  const slug = lead.previa.slug;
  const aviso = mensagem && mensagem.texto
    ? `<p class="fd-aviso ${mensagem.tipo === 'erro' ? 'fd-aviso-erro' : 'fd-aviso-ok'}" role="status">${esc(mensagem.texto)}</p>` : '';
  return `${cabeca(`${n} · Fotos para o site`)}
<body>
<main class="fd" id="fd" data-slug="${esc(slug)}" data-t="${esc(token)}" data-max="${MAX_BYTES}">
  <header class="fd-topo">
    <p class="fd-marca">GBL · Site da empresa</p>
    <h1>Fotos da ${esc(n)} para o site</h1>
    <p class="fd-intro">Mande fotos reais da empresa: a fachada, o ambiente, a equipe, os produtos e os serviços. As melhores entram no site, cada uma no lugar certo.</p>
  </header>
  ${aviso}
  <section class="fd-bloco" aria-labelledby="fd-dicas">
    <h2 id="fd-dicas">Dicas para as fotos ficarem bonitas</h2>
    <ul class="fd-lista">
      <li>De preferência na horizontal, com boa luz e sem filtros.</li>
      <li>Uma foto de cada coisa: fotos quase iguais ficam de fora.</li>
      <li>Clientes só com a autorização deles. Crianças, só com a dos responsáveis.</li>
      <li>Nada de documentos, telas com dados ou placas de carro à mostra.</li>
    </ul>
  </section>
  <form class="fd-bloco fd-form" id="fd-form" novalidate>
    <h2>Enviar fotos</h2>
    <label class="fd-arquivo" for="fd-fotos">
      <span class="fd-arquivo-titulo">Escolher fotos</span>
      <span class="fd-arquivo-sub">JPEG, PNG ou WebP, até ${Math.round(MAX_BYTES / 1048576)} MB cada. Até ${LIMITES.donoPorDia} fotos por dia.</span>
      <input type="file" id="fd-fotos" name="fotos" accept="image/jpeg,image/png,image/webp" multiple>
    </label>
    <p class="fd-escolhidas" id="fd-escolhidas" aria-live="polite"></p>
    <label class="fd-campo" for="fd-nome">Seu nome
      <input type="text" id="fd-nome" name="nome" autocomplete="name" maxlength="80" required>
    </label>
    <label class="fd-check"><input type="checkbox" id="fd-autorizo" name="autorizo" required> <span>${esc(AUTORIZACAO.dono)}</span></label>
    <label class="fd-check"><input type="checkbox" id="fd-pessoas" name="pessoas"> <span>${esc(AUTORIZACAO.pessoas)} <em>(marque só se for verdade; fotos com pessoas sem esta autorização passam pela revisão da GBL)</em></span></label>
    <p class="fd-erro" id="fd-erro" role="alert"></p>
    <button type="submit" class="fd-botao" id="fd-enviar">Enviar fotos</button>
  </form>
  ${gbp ? `<section class="fd-bloco" aria-labelledby="fd-gbp">
    <h2 id="fd-gbp">Ou importe do Perfil da Empresa no Google</h2>
    <p>Se você é dono ou gerente do perfil da empresa no Google, pode trazer as fotos publicadas pela empresa (nunca as dos clientes). O acesso vale só durante a importação.</p>
    <p><a class="fd-botao fd-botao-2" href="/p/${esc(slug)}/fotos/gbp?t=${esc(token)}">Conectar o Perfil da Empresa</a></p>
  </section>` : ''}
  <section class="fd-bloco" aria-labelledby="fd-enviadas">
    <h2 id="fd-enviadas">Fotos enviadas</h2>
    <ul class="fd-fotos" id="fd-lista" aria-live="polite"><li class="fd-vazio">Nenhuma foto enviada ainda.</li></ul>
  </section>
  <section class="fd-bloco fd-lgpd" aria-labelledby="fd-uso">
    <h2 id="fd-uso">Como as fotos são usadas</h2>
    <p>As fotos ficam guardadas só para o site da ${esc(n)}, sem a localização e os dados da câmera. Antes de entrar no site, cada foto é conferida por um sistema de inteligência artificial (qualidade, o que aparece nela e se mostra dados pessoais) e pela GBL. Você pode pedir a remoção de qualquer foto a qualquer momento, falando com a GBL.</p>
    <p class="fd-validade">Este link vale até ${esc(dataBR(expira))} e aceita até ${LIMITES.porEmpresa} fotos.</p>
  </section>
</main>
<script src="/p/arquivos/fotos-dono.js" defer></script>
</body></html>`;
}

/** Link vencido, cancelado ou errado (textoProprio: outro texto, como a volta vencida do Google). */
function paginaLinkInvalido(lead, vencido, textoProprio = '') {
  const n = lead ? regras.nomeCurto(lead.name) : '';
  const titulo = vencido ? 'Este link venceu' : 'Link não encontrado';
  const texto = textoProprio || (vencido
    ? 'O link para mandar as fotos venceu ou foi cancelado. Peça um link novo para a GBL.'
    : 'Confira o link que você recebeu, ou peça um link novo para a GBL.');
  return `${cabeca(n ? `${n} · ${titulo}` : titulo)}
<body><main class="fd fd-aviso-pagina"><p class="fd-marca">GBL · Site da empresa</p><h1>${esc(titulo)}</h1><p>${esc(texto)}</p></main></body></html>`;
}

module.exports = { paginaFotosDono, paginaLinkInvalido };
