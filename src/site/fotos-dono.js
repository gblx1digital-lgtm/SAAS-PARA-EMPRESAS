/* A página do dono para mandar as fotos do site (src/site/pagina-fotos-dono.js): envia uma foto de cada vez e mostra
   o status de cada uma (em análise, aprovada, em revisão, recusada ou repetida). Sem dependências. */
(function () {
  'use strict';
  var raiz = document.getElementById('fd');
  var form = document.getElementById('fd-form');
  if (!raiz || !form) return;
  var slug = raiz.getAttribute('data-slug');
  var token = raiz.getAttribute('data-t');
  var max = Number(raiz.getAttribute('data-max')) || 20971520;
  var entrada = document.getElementById('fd-fotos');
  var escolhidas = document.getElementById('fd-escolhidas');
  var erro = document.getElementById('fd-erro');
  var botao = document.getElementById('fd-enviar');
  var lista = document.getElementById('fd-lista');
  var base = '/p/' + encodeURIComponent(slug) + '/fotos';
  var TIPOS = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1 };
  var STATUS = {
    analisando: ['Em análise', ''], aprovada: ['Aprovada', 'fd-selo-ok'], revisar: ['Em revisão pela GBL', ''],
    recusada: ['Não vai para o site', 'fd-selo-erro'], duplicada: ['Repetida', 'fd-selo-erro']
  };
  var enviando = [];
  var espera = null;

  function tipoDe(arq) {
    if (arq.type) return arq.type.toLowerCase();
    var n = String(arq.name || '').toLowerCase();
    if (/\.jpe?g$/.test(n)) return 'image/jpeg';
    if (/\.png$/.test(n)) return 'image/png';
    if (/\.webp$/.test(n)) return 'image/webp';
    if (/\.hei[cf]$/.test(n)) return 'image/heic';
    return '';
  }
  function problemaDe(arq) {
    var t = tipoDe(arq);
    if (/^image\/hei[cf]/.test(t)) return 'Foto em HEIC não é aceita. No iPhone, mande em JPEG (Ajustes › Câmera › Formatos › "Mais compatível").';
    if (!TIPOS[t]) return 'Envie a foto em JPEG, PNG ou WebP.';
    if (arq.size > max) return 'A foto passa de ' + Math.round(max / 1048576) + ' MB. Envie uma versão menor.';
    return '';
  }
  function item(nome, img) {
    var li = document.createElement('li');
    li.className = 'fd-foto';
    var figura = document.createElement(img ? 'img' : 'span');
    if (img) {
      var local = /^blob:/.test(img);
      figura.src = img; figura.alt = ''; figura.width = 64; figura.height = 64; figura.loading = 'lazy'; figura.decoding = 'async';
      figura.addEventListener('load', function () { if (local) URL.revokeObjectURL(img); });
      // O navegador não abre a foto (arquivo com defeito): fica o quadro neutro, sem ícone de imagem quebrada
      figura.addEventListener('error', function () {
        if (local) URL.revokeObjectURL(img);
        var neutro = document.createElement('span');
        neutro.className = 'fd-miniatura';
        if (figura.parentNode) figura.parentNode.replaceChild(neutro, figura);
      });
    }
    figura.className = img ? '' : 'fd-miniatura';
    var texto = document.createElement('span');
    texto.className = 'fd-foto-texto';
    var n = document.createElement('span');
    n.className = 'fd-foto-nome';
    n.textContent = nome;
    var selo = document.createElement('span');
    selo.className = 'fd-selo';
    var motivo = document.createElement('span');
    motivo.className = 'fd-motivo';
    texto.appendChild(n); texto.appendChild(selo); texto.appendChild(motivo);
    li.appendChild(figura); li.appendChild(texto);
    return { li: li, selo: selo, motivo: motivo };
  }
  function marcar(it, rotulo, classe, motivo) {
    it.selo.textContent = rotulo;
    it.selo.className = 'fd-selo' + (classe ? ' ' + classe : '');
    it.motivo.textContent = motivo || '';
  }
  function dataCurta(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  entrada.addEventListener('change', function () {
    var n = entrada.files ? entrada.files.length : 0;
    escolhidas.textContent = n ? (n === 1 ? '1 foto escolhida' : n + ' fotos escolhidas') : '';
    erro.textContent = '';
  });

  function atualizarLista() {
    return fetch(base + '/lista?t=' + encodeURIComponent(token), { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !Array.isArray(d.fotos)) return;
        lista.textContent = '';
        enviando.forEach(function (it) { lista.appendChild(it.li); });
        if (!d.fotos.length && !enviando.length) {
          var vazio = document.createElement('li');
          vazio.className = 'fd-vazio';
          vazio.textContent = 'Nenhuma foto enviada ainda.';
          lista.appendChild(vazio);
        }
        var analisando = false;
        d.fotos.forEach(function (f) {
          var it = item((f.origem === 'gbp' ? 'Do Perfil da Empresa · ' : 'Enviada em ') + dataCurta(f.em), base + '/f/' + encodeURIComponent(f.id) + '?t=' + encodeURIComponent(token));
          var s = STATUS[f.status] || [f.rotuloStatus || f.status, ''];
          marcar(it, s[0], s[1], f.motivo);
          lista.appendChild(it.li);
          if (f.status === 'analisando') analisando = true;
        });
        clearTimeout(espera);
        if (analisando) espera = setTimeout(atualizarLista, 5000);
      })
      .catch(function () { /* tenta de novo no próximo envio */ });
  }

  function enviar(arq, nome, pessoas) {
    // A miniatura local só para os formatos aceitos (o navegador não mostra HEIC)
    var p = problemaDe(arq);
    var it = item(arq.name || 'foto', !p && window.URL && URL.createObjectURL ? URL.createObjectURL(arq) : '');
    enviando.unshift(it);
    lista.insertBefore(it.li, lista.firstChild);
    var vazio = lista.querySelector('.fd-vazio');
    if (vazio) vazio.remove();
    if (p) { marcar(it, 'Não enviada', 'fd-selo-erro', p); return Promise.resolve(true); }
    marcar(it, 'Enviando…', '', '');
    // O nome vai num cabeçalho (não no endereço)
    var q = '?t=' + encodeURIComponent(token) + '&autorizo=1&pessoas=' + (pessoas ? '1' : '0');
    return fetch(base + '/enviar' + q, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': tipoDe(arq), 'X-Fotos-Nome': encodeURIComponent(nome) }, body: arq })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (r.ok) { marcar(it, 'Recebida · em análise', '', ''); enviando.splice(enviando.indexOf(it), 1); return true; }
          marcar(it, 'Não enviada', 'fd-selo-erro', (d && d.error) || 'Não deu para enviar agora. Tente de novo.');
          return r.status !== 429 && r.status !== 410 && r.status !== 403;
        });
      })
      .catch(function () { marcar(it, 'Não enviada', 'fd-selo-erro', 'Sem conexão. Tente de novo.'); return true; });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    erro.textContent = '';
    var arquivos = entrada.files ? Array.prototype.slice.call(entrada.files) : [];
    var nome = String(document.getElementById('fd-nome').value || '').replace(/\s+/g, ' ').trim();
    var autorizo = document.getElementById('fd-autorizo').checked;
    var pessoas = document.getElementById('fd-pessoas').checked;
    if (!arquivos.length) { erro.textContent = 'Escolha as fotos.'; entrada.focus(); return; }
    if (nome.length < 2) { erro.textContent = 'Escreva o seu nome.'; document.getElementById('fd-nome').focus(); return; }
    if (!autorizo) { erro.textContent = 'Marque a autorização para enviar.'; document.getElementById('fd-autorizo').focus(); return; }
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    var i = 0;
    function proxima(continuar) {
      if (!continuar || i >= arquivos.length) {
        botao.disabled = false;
        botao.textContent = 'Enviar fotos';
        entrada.value = '';
        escolhidas.textContent = '';
        return atualizarLista();
      }
      return enviar(arquivos[i++], nome, pessoas).then(proxima);
    }
    proxima(true);
  });

  atualizarLista();
})();
