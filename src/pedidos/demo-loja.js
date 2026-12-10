/**
 * Onde a demonstração dos pedidos guarda os dados: só no próprio aparelho (localStorage), separados por pizzaria
 * ("gbl-pedidos:<código do site>"). Nenhuma requisição leva nome, WhatsApp, endereço ou pedido para o servidor.
 * O cardápio, a finalização, o acompanhamento e o painel usam a mesma chave: o pedido feito no cardápio aparece no
 * painel, e a situação que o painel muda aparece no acompanhamento (até em outra aba).
 * Sem localStorage (modo privado bloqueado), tudo funciona na memória da página.
 *
 * Interface (a mesma que a loja da versão oficial terá): carregar(), executar(acao, dados) → promessa { ok, erros, db },
 * buscar(codigo, whats), aoMudar(fn); e o carrinho deste aparelho: carrinho.ler() / gravar(c) / limpar().
 */
(function (raiz) {
  'use strict';
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  var CARRINHO_DIAS = 3;
  function area() { try { return window.localStorage; } catch (e) { return null; } }
  function lerChave(chave) { try { var a = area(); var s = a && a.getItem(chave); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function gravarChave(chave, v) { try { var a = area(); if (!a) return false; a.setItem(chave, JSON.stringify(v)); return true; } catch (e) { return false; } }

  /** opcoes.dono: o painel (pode mudar cardápio, preços e situação dos pedidos); sem ele, o cliente. */
  function criar(base, opcoes) {
    var dono = !!(opcoes && opcoes.dono);
    var chave = 'gbl-pedidos:' + base.slug;
    var chaveCarrinho = 'gbl-carrinho:' + base.slug;
    var memoria = null;
    var memCarrinho = null;
    var persistente = true;
    function gravar(db) {
      db.salvoEm = Date.now();
      memoria = db;
      persistente = gravarChave(chave, db);
    }
    function novo() { var db = copia(base); db.alterado = false; gravar(db); return db; }
    /**
     * Os dados atuais: o que está guardado neste aparelho (se for desta versão e, sem pedido nem mudança feita aqui, do
     * mesmo dia) ou o exemplo novo do dia.
     */
    function carregar() {
      var salvo = lerChave(chave) || memoria;
      var valido = salvo && salvo.versao === base.versao && salvo.slug === base.slug && Array.isArray(salvo.pedidos) &&
        Array.isArray(salvo.produtos) && Array.isArray(salvo.tamanhos) && salvo.config;
      if (valido && (salvo.alterado || salvo.geradoEm === base.geradoEm)) return salvo;
      return novo();
    }
    function salvar(db) { db.alterado = true; gravar(db); }
    var carrinho = {
      ler: function () {
        var c = lerChave(chaveCarrinho) || memCarrinho;
        if (!c || !Array.isArray(c.itens) || c.slug !== base.slug || !(Date.now() - (Number(c.em) || 0) < CARRINHO_DIAS * 86400000)) return { slug: base.slug, itens: [], cupom: '', em: Date.now() };
        return c;
      },
      gravar: function (c) { c.slug = base.slug; c.em = Date.now(); memCarrinho = c; gravarChave(chaveCarrinho, c); return c; },
      limpar: function () { memCarrinho = null; try { var a = area(); if (a) a.removeItem(chaveCarrinho); } catch (e) { /* sem armazenamento */ } }
    };
    return {
      chave: chave,
      oficial: false,
      carregar: carregar,
      salvar: salvar,
      restaurar: novo,
      carrinho: carrinho,
      persistente: function () { return persistente; },
      /**
       * Aplica uma ação do motor sobre os dados mais recentes deste aparelho (outra aba pode ter mudado algo) e grava.
       * A demonstração aceita pedido com a pizzaria fechada (demo: true): o dono testa a qualquer hora.
       */
      executar: function (acao, dados) {
        var M = raiz.PedidosMotor;
        var A = raiz.AgendaMotor;
        var db = carregar();
        var r;
        try {
          r = M.executar(db, acao, dados, { agora: A.agoraNoFuso((db.config && db.config.fuso) || 'America/Sao_Paulo'), porDono: dono, demo: true, origem: dono ? 'painel' : 'site' });
        } catch (e) { r = { ok: false, erros: ['Não foi possível salvar. Recarregue a página e tente de novo.'] }; }
        if (r.ok) salvar(db);
        r.db = r.ok ? db : carregar();
        return Promise.resolve(r);
      },
      /** O pedido pelo código e pelo WhatsApp (os dois precisam bater). */
      buscar: function (codigo, whats) {
        var db = carregar();
        var p = raiz.PedidosMotor.buscarPedido(db, codigo, whats);
        return Promise.resolve(p ? { ok: true, pedido: p, db: db } : { ok: false, erros: ['Não encontramos um pedido com esse código e esse WhatsApp. Confira os dois.'], db: db });
      },
      /** Avisa quando outra aba (o painel, o cardápio ou o acompanhamento) mudou os dados. */
      aoMudar: function (fn) {
        window.addEventListener('storage', function (e) { if (e.key === chave) fn(carregar()); });
      }
    };
  }
  raiz.PedidosLoja = { criar: criar };
})(typeof self !== 'undefined' ? self : this);
