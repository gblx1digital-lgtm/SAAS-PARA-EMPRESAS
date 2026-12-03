/**
 * Onde a demonstração guarda os dados: só no próprio aparelho (localStorage), separados por empresa
 * ("gbl-agenda:<código do site>"). Nenhuma requisição leva nome, WhatsApp ou agendamento para o servidor.
 * A página de agendamento e o painel do dono usam a mesma chave: o que um faz, o outro vê (até em outra aba).
 * Sem localStorage (modo privado bloqueado), tudo funciona na memória da página.
 */
(function (raiz) {
  'use strict';
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  function criar(base) {
    var chave = 'gbl-agenda:' + base.slug;
    var persistente = true;
    var memoria = null;
    function ler() {
      try {
        var s = window.localStorage.getItem(chave);
        return s ? JSON.parse(s) : null;
      } catch (e) { persistente = false; return null; }
    }
    function gravar(db) {
      db.salvoEm = Date.now();
      memoria = db;
      try { window.localStorage.setItem(chave, JSON.stringify(db)); persistente = true; } catch (e) { persistente = false; }
    }
    function novo() { var db = copia(base); db.alterado = false; gravar(db); return db; }
    /**
     * Os dados atuais: o que está guardado neste aparelho (se for desta versão e, sem mudanças do dono,
     * do mesmo dia) ou o exemplo novo do dia.
     */
    function carregar() {
      var salvo = ler() || memoria;
      var valido = salvo && salvo.versao === base.versao && salvo.slug === base.slug && Array.isArray(salvo.agendamentos) &&
        Array.isArray(salvo.servicos) && Array.isArray(salvo.profissionais) && salvo.config;
      if (valido && (salvo.alterado || salvo.geradoEm === base.geradoEm)) return salvo;
      return novo();
    }
    return {
      chave: chave,
      carregar: carregar,
      /** Grava uma mudança (fica marcada: o exemplo do dia seguinte não apaga o que foi feito). */
      salvar: function (db) { db.alterado = true; gravar(db); },
      restaurar: novo,
      persistente: function () { return persistente; },
      /** Avisa quando outra aba (o painel ou o agendamento) mudou os dados. */
      aoMudar: function (fn) {
        window.addEventListener('storage', function (e) { if (e.key === chave) fn(carregar()); });
      }
    };
  }
  raiz.AgendaLoja = { criar: criar };
})(typeof self !== 'undefined' ? self : this);
