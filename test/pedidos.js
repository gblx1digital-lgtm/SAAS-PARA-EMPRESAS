/**
 * Testes dos pedidos online das pizzarias (src/pedidos), sem navegador, sem internet e sem IA:
 * 1. O motor (src/pedidos/motor.js): o preço de cada pizza pelas regras da pizzaria (tamanho, meio a meio pelo sabor
 *    mais caro e pela média, massa, borda por tamanho, adicionais, ingredientes que dá para tirar), o combo, as bebidas,
 *    as combinações recusadas (sabor que não existe no tamanho, indisponível, sabores demais, ingrediente que não sai);
 * 2. O carrinho: a taxa por bairro, a entrega grátis acima de um valor, o pedido mínimo e os cupons (porcentagem, valor,
 *    entrega grátis só na entrega, mínimo, inativo e inexistente);
 * 3. O pedido: a conferência (endereço, bairro, WhatsApp, pagamento aceito, troco, horário: a versão oficial recusa com a
 *    pizzaria fechada ou pausada; a demonstração deixa testar), o preço recalculado no envio (o total da tela não vale),
 *    o número e o código, a confirmação manual ou automática, as etapas de cada forma de receber, o cancelamento (o
 *    cliente só enquanto aguarda, com o código e o WhatsApp), o pagamento recebido (nada é cobrado), a consulta e o
 *    pedido como o cliente vê (sem o WhatsApp);
 * 4. Os números do painel: previsto, confirmado e recebido separados, e as vendas dos últimos dias;
 * 5. Os cadastros do painel (produtos, disponibilidade, categorias, tamanhos e cobrança, combos, cupons, entrega e
 *    pagamento, horários) e as permissões (o cliente só pede e cancela);
 * 6. A demonstração (src/pedidos/exemplo.js): o cardápio do site (a mesma ordem e as mesmas etiquetas), as bebidas de
 *    exemplo, entrega e retirada pela ficha, os bairros só reais, o pagamento pela ficha, os pedidos fictícios (os mesmos
 *    no mesmo dia, sem telefone de ninguém);
 * 7. As páginas (cardápio, finalização, acompanhamento e painel): a demonstração identificada, nada em linha (a política
 *    de segurança), os pacotes, nenhum WhatsApp de verdade;
 * 8. O site da pizzaria com os pedidos online: os convites levam ao cardápio, o "Pedir" de cada sabor, nenhuma frase
 *    mandando pedir pelo WhatsApp, nenhum preço na página, sem o formulário, e o site oficial (.zip) como antes;
 * 9. A mensagem de 2 links da pizzaria e a conferência dela; a marca dos pedidos online nas pizzarias feitas antes
 *    (uma vez, só as não enviadas e sem a sua aprovação) e o envio automático esperando a conferência nova.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
delete process.env.ANTHROPIC_BASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pedidos-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9';
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const A = require('../src/agenda/motor');
const P = require('../src/pedidos/motor');
const ex = require('../src/pedidos/exemplo');
const paginas = require('../src/pedidos/paginas');
const AP = require('../src/agenda/paginas');
const pj = require('../src/site/projeto');
const pagina = require('../src/site/pagina');
const PZ = require('../src/site/criativo/pizzaria');
const regras = require('../src/ia-regras');
const fx = require('./fixtures/sites');
const { CASOS, leadDe } = require('./fixtures/criativo-casos-pizzaria');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const AGORA = new Date('2026-12-09T23:00:00Z'); // quarta-feira, 20:00 em São Paulo (aberto: 18:00 às 23:30)

// ─── Um banco de teste (a demonstração da pizzaria de exemplo, com regras conhecidas) ───────────────────────────
function leadPizzaria(caso = CASOS[0]) { return leadDe(caso, { agora: AGORA }).lead; }
function banco(extra = {}) {
  const db = ex.demonstracao(leadPizzaria(), { agora: AGORA, bairros: ['Moema', 'Paraíso', 'Saúde'] });
  db.pedidos = [];
  db.seq = 101;
  return Object.assign(db, extra);
}
const agora = A.agoraNoFuso('America/Sao_Paulo', AGORA);
const pizza = (db, nome) => db.produtos.find(p => p.nome === nome);
const pz = (db, sabores, o = {}) => ({ tipo: 'pizza', tamanho: o.tamanho || 'grande', sabores: sabores.map(n => pizza(db, n).id), massa: o.massa || null, borda: o.borda || null, adicionais: o.adicionais || [], sem: o.sem || {}, obs: o.obs || '', qtd: o.qtd || 1 });

// ─── 1. O motor: o preço de cada item ─────────────────────────────────────────
{
  const db = banco();
  const cal = pizza(db, 'Calabresa');
  const qq = pizza(db, 'Quatro queijos');
  check('motor: o sabor tem preço em cada tamanho (exemplo)', P.precoDoSabor(cal, 'broto') === 32.9 && P.precoDoSabor(cal, 'grande') === 54.9 && P.precoDoSabor(qq, 'grande') === 61.9, JSON.stringify([cal.precos, qq.precos]));
  let r = P.precoDaLinha(db, pz(db, ['Calabresa']));
  check('motor: pizza de um sabor custa o preço do sabor no tamanho', r.ok && r.unitario === 54.9 && r.total === 54.9 && /Pizza grande/.test(r.titulo), JSON.stringify(r));
  r = P.precoDaLinha(db, pz(db, ['Calabresa', 'Quatro queijos']));
  check('motor: meio a meio pelo sabor mais caro (o padrão)', r.ok && r.unitario === 61.9 && /meio a meio/.test(r.titulo) && /½ Calabresa · ½ Quatro queijos/.test(r.detalhes[0]), JSON.stringify(r));
  db.config.cobranca = 'media';
  r = P.precoDaLinha(db, pz(db, ['Calabresa', 'Quatro queijos']));
  check('motor: meio a meio pela média dos sabores (centavos exatos)', r.ok && r.unitario === 58.4, String(r.unitario));
  r = P.precoDaLinha(db, pz(db, ['Calabresa', 'Quatro queijos', 'Margherita'], { tamanho: 'familia' }));
  check('motor: três sabores na família, pela média (centavos arredondados)', r.ok && r.unitario === P.reais(Math.round((6990 + 7790 + 6990) / 3)) && /⅓/.test(r.detalhes[0]), JSON.stringify([r.unitario, r.detalhes]));
  db.config.cobranca = 'maior';
  r = P.precoDaLinha(db, pz(db, ['Calabresa'], { borda: 'catupiry', massa: 'integral', adicionais: ['bacon', 'azeitona'], qtd: 2 }));
  check('motor: borda pelo tamanho, massa e adicionais somam, e a quantidade multiplica', r.ok && r.unitario === 54.9 + 12 + 6 + 7 + 3 && r.total === Math.round((54.9 + 12 + 6 + 7 + 3) * 2 * 100) / 100, JSON.stringify([r.unitario, r.total]));
  check('motor: a massa de sempre não aparece no item; a borda e os adicionais aparecem', !P.precoDaLinha(db, pz(db, ['Calabresa'], { massa: 'tradicional' })).detalhes.some(d => /Massa/.test(d)) && r.detalhes.some(d => /Massa integral/.test(d)) && r.detalhes.some(d => /Borda de catupiry/.test(d)) && r.detalhes.some(d => /Bacon, Azeitonas/.test(d)), JSON.stringify(r.detalhes));
  r = P.precoDaLinha(db, pz(db, ['Calabresa'], { sem: { [cal.id]: ['cebola'] } }));
  check('motor: tirar um ingrediente removível', r.ok && r.detalhes.includes('Sem cebola'), JSON.stringify(r));
  r = P.precoDaLinha(db, pz(db, ['Calabresa'], { sem: { [cal.id]: ['calabresa fatiada'] } }));
  check('motor: o ingrediente principal não sai', !r.ok && /Não dá para tirar/.test(r.erros[0]), JSON.stringify(r.erros));
  r = P.precoDaLinha(db, pz(db, ['Calabresa', 'Quatro queijos'], { tamanho: 'broto' }));
  check('motor: o broto é de um sabor só', !r.ok && /um sabor só/.test(r.erros.join(' ')), JSON.stringify(r.erros));
  r = P.precoDaLinha(db, pz(db, ['Calabresa', 'Calabresa']));
  check('motor: o mesmo sabor duas vezes é recusado', !r.ok && /duas vezes/.test(r.erros.join(' ')));
  delete qq.precos.broto;
  r = P.precoDaLinha(db, pz(db, ['Quatro queijos'], { tamanho: 'broto' }));
  check('motor: sabor que não é feito no tamanho é recusado', !r.ok && /não é feita no tamanho Broto/.test(r.erros.join(' ')), JSON.stringify(r.erros));
  qq.disponivel = false;
  r = P.precoDaLinha(db, pz(db, ['Calabresa', 'Quatro queijos']));
  check('motor: sabor indisponível é recusado', !r.ok && /indisponível/.test(r.erros.join(' ')));
  check('motor: o sabor indisponível sai da lista de sabores', !P.saboresPara(db, 'grande').includes(qq) && P.saboresPara(db, 'grande').includes(cal));
  qq.disponivel = true;
  r = P.precoDaLinha(db, pz(db, ['Calabresa'], { borda: 'nao-existe' }));
  check('motor: borda que não existe é recusada', !r.ok && /borda/.test(r.erros.join(' ')));
  r = P.precoDaLinha(db, pz(db, ['Calabresa'], { qtd: 21 }));
  check('motor: quantidade acima de 20 é recusada', !r.ok && /quantidade/.test(r.erros.join(' ')));
  r = P.precoDaLinha(db, pz(db, ['Calabresa'], { obs: 'x'.repeat(141) }));
  check('motor: observação longa demais é recusada', !r.ok && /observação/.test(r.erros.join(' ')));
  // Bebida e combo
  const refri = db.produtos.find(p => p.tipo === 'outro' && p.opcoes.some(o => o.id === '2l'));
  r = P.precoDaLinha(db, { tipo: 'outro', produto: refri.id, opcao: '2l', qtd: 3 });
  check('motor: a bebida pela opção escolhida', r.ok && r.unitario === 14.9 && r.total === 44.7 && /2 litros/.test(r.titulo), JSON.stringify(r));
  r = P.precoDaLinha(db, { tipo: 'outro', produto: refri.id, qtd: 1 });
  check('motor: bebida com mais de uma opção pede a opção', !r.ok && /Escolha a opção/.test(r.erros[0]));
  const k = db.combos[0];
  check('motor: o combo de exemplo existe (pizza grande + refrigerante 2 litros)', k && k.tamanho === 'grande' && k.inclui[0].opcao === '2l', JSON.stringify(k));
  r = P.precoDaLinha(db, { tipo: 'combo', combo: k.id, sabores: [cal.id, qq.id], borda: 'catupiry', adicionais: [], sem: {}, qtd: 1 });
  check('motor: o combo tem preço fechado e soma só a borda', r.ok && r.unitario === Math.round((k.preco + 12) * 100) / 100 && r.detalhes.some(d => /2 litros/.test(d)), JSON.stringify(r));
  const doce = db.produtos.find(p => p.tipo === 'pizza' && /Banana/.test(p.nome));
  r = P.precoDaLinha(db, { tipo: 'combo', combo: k.id, sabores: [doce.id], qtd: 1 });
  check('motor: sabor fora das categorias do combo é recusado', !r.ok && /não faz parte deste combo/.test(r.erros.join(' ')), JSON.stringify(r.erros));
}

// ─── 2. O carrinho: entrega, mínimo e cupons ──────────────────────────────────
{
  const db = banco();
  const itens = [pz(db, ['Calabresa'])];
  let t = P.totais(db, { itens, recebimento: 'entrega', bairro: 'z1' });
  check('carrinho: a taxa do bairro entra no total', t.subtotal === 54.9 && t.taxa === 5 && t.total === 59.9, JSON.stringify(t));
  t = P.totais(db, { itens, recebimento: 'retirada' });
  check('carrinho: a retirada não tem taxa', t.taxa === 0 && t.total === 54.9);
  db.config.entrega.gratisAcima = 50;
  t = P.totais(db, { itens, recebimento: 'entrega', bairro: 'z2' });
  check('carrinho: a entrega grátis acima de um valor', t.taxa === 0 && t.gratis && t.total === 54.9, JSON.stringify(t));
  db.config.entrega.gratisAcima = null;
  db.config.entrega.minimo = 60;
  t = P.totais(db, { itens, recebimento: 'entrega', bairro: 'z1' });
  check('carrinho: o pedido mínimo da entrega diz quanto falta', t.minimo && t.minimo.falta === 5.1, JSON.stringify(t.minimo));
  check('carrinho: o mínimo não vale na retirada', !P.totais(db, { itens, recebimento: 'retirada' }).minimo);
  db.config.entrega.minimo = 30;
  const dois = [pz(db, ['Calabresa'], { qtd: 1 }), pz(db, ['Margherita'])];
  t = P.totais(db, { itens: dois, recebimento: 'entrega', bairro: 'z1', cupom: 'bemvindo10' });
  check('carrinho: o cupom de porcentagem desconta do subtotal (código sem diferenciar maiúscula)', t.cupom.ok && t.desconto === 10.98 && t.total === Math.round((109.8 + 5 - 10.98) * 100) / 100, JSON.stringify(t));
  t = P.totais(db, { itens: [pz(db, ['Calabresa'], { tamanho: 'broto' })], recebimento: 'retirada', cupom: 'BEMVINDO10' });
  check('carrinho: o cupom confere o pedido mínimo dele', t.cupom && !t.cupom.ok && /a partir de R\$\s?50,00/.test(t.cupom.motivo), JSON.stringify(t.cupom));
  t = P.totais(db, { itens: dois, recebimento: 'entrega', bairro: 'z3', cupom: 'FRETEGRATIS' });
  check('carrinho: a entrega grátis do cupom tira a taxa', t.cupom.ok && t.desconto === t.taxa && t.total === t.subtotal, JSON.stringify(t));
  t = P.totais(db, { itens: dois, recebimento: 'retirada', cupom: 'FRETEGRATIS' });
  check('carrinho: o cupom de entrega grátis não vale na retirada', !t.cupom.ok && /só na entrega/.test(t.cupom.motivo));
  t = P.totais(db, { itens, cupom: 'NAOEXISTE' });
  check('carrinho: o cupom que não existe é avisado', t.cupom && !t.cupom.ok && /não encontrado/.test(t.cupom.motivo));
  P.salvarCupom(db, { codigo: 'MENOS100', tipo: 'valor', valor: 100 });
  t = P.totais(db, { itens, recebimento: 'retirada', cupom: 'MENOS100' });
  check('carrinho: o desconto em reais não passa do subtotal', t.cupom.ok && t.desconto === 54.9 && t.total === 0, JSON.stringify(t));
  db.cupons.find(c => c.codigo === 'MENOS100').ativo = false;
  check('carrinho: o cupom desativado não vale', !P.totais(db, { itens, cupom: 'MENOS100' }).cupom.ok);
  const fora = P.totais(db, { itens, recebimento: 'entrega', bairro: 'zz' });
  check('carrinho: o bairro fora da lista não tem taxa (e avisa)', fora.taxaErro && /bairro/.test(fora.taxaErro));
}

// ─── 3. O pedido ──────────────────────────────────────────────────────────────
{
  const db = banco();
  const base = () => ({
    itens: [pz(db, ['Calabresa', 'Quatro queijos'], { borda: 'cheddar' }), { tipo: 'outro', produto: db.produtos.find(p => p.opcoes && p.opcoes.some(o => o.id === '2l')).id, opcao: '2l', qtd: 1 }],
    recebimento: 'entrega', endereco: { rua: 'Rua das Acácias', numero: '45', complemento: 'Apto 3', bairro: 'z2', referencia: '' },
    cliente: { nome: 'Cliente Teste', whats: '(11) 98765-4321' }, pagamento: { forma: 'dinheiro', trocoPara: '100' }
  });
  let v = P.validarPedido(db, base(), { agora, demo: false });
  check('pedido: o pedido completo passa na conferência', v.ok, JSON.stringify(v.erros));
  let p = base(); p.endereco.rua = '';
  v = P.validarPedido(db, p, { agora });
  check('pedido: a entrega pede a rua', !v.ok && v.campos['endereco.rua']);
  p = base(); p.endereco.bairro = 'zz';
  v = P.validarPedido(db, p, { agora });
  check('pedido: o bairro precisa ser um dos atendidos', !v.ok && v.campos['endereco.bairro']);
  p = base(); p.cliente.whats = '123';
  v = P.validarPedido(db, p, { agora });
  check('pedido: o WhatsApp precisa ser válido', !v.ok && v.campos['cliente.whats']);
  p = base(); p.pagamento = { forma: 'vale' };
  v = P.validarPedido(db, p, { agora });
  check('pedido: só as formas de pagamento que a pizzaria aceita', !v.ok && v.campos['pagamento.forma']);
  p = base(); p.pagamento = { forma: 'dinheiro', trocoPara: '50' };
  v = P.validarPedido(db, p, { agora });
  check('pedido: o troco precisa ser para um valor maior que o total', !v.ok && v.campos['pagamento.trocoPara'], JSON.stringify(v.erros));
  p = base(); p.recebimento = 'delivery';
  check('pedido: a forma de receber precisa ser uma das oferecidas', !P.validarPedido(db, p, { agora }).ok);
  // Horário: fechado (segunda-feira) e pausado
  const segunda = A.agoraNoFuso('America/Sao_Paulo', new Date('2026-12-07T23:00:00Z'));
  v = P.validarPedido(db, base(), { agora: segunda });
  check('pedido: a versão oficial não recebe com a pizzaria fechada (e diz quando abre)', !v.ok && /fechada agora/.test(v.erros.join(' ')) && /abre/.test(v.erros.join(' ')), JSON.stringify(v.erros));
  check('pedido: a demonstração deixa testar com a pizzaria fechada', P.validarPedido(db, base(), { agora: segunda, demo: true }).ok);
  db.config.pausado = true;
  check('pedido: com os pedidos pausados, a versão oficial não recebe', /pausou/.test(P.validarPedido(db, base(), { agora }).erros.join(' ')));
  check('pedido: a situação da pizzaria diz que está pausada', P.textoDaLoja(P.situacaoDaLoja(db, agora)).startsWith('Pedidos pausados'));
  db.config.pausado = false;
  check('pedido: "Aberto agora · até 23:30" na quarta às 20:00', P.textoDaLoja(P.situacaoDaLoja(db, agora)) === 'Aberto agora · até 23:30', P.textoDaLoja(P.situacaoDaLoja(db, agora)));
  check('pedido: fechado na segunda, abre na terça às 18:00', P.textoDaLoja(P.situacaoDaLoja(db, segunda)) === 'Fechado agora · abre amanhã às 18:00', P.textoDaLoja(P.situacaoDaLoja(db, segunda)));
  // Gravar: o preço é recalculado (o que a tela mandou não vale)
  const comTotalFalso = { ...base(), total: 1, subtotal: 1 };
  comTotalFalso.itens[0].total = 0.01;
  let r = P.criarPedido(db, comTotalFalso, { agora, instante: '2026-12-09T23:00:00.000Z', aleatorio: () => 0.42 });
  const esperado = P.totais(db, { itens: base().itens, recebimento: 'entrega', bairro: 'z2' });
  check('pedido: gravado com o preço recalculado pelo motor', r.ok && r.pedido.total === esperado.total && r.pedido.total > 1 && r.pedido.itens[0].total === esperado.linhas[0].total, JSON.stringify([r.erros, r.pedido && r.pedido.total, esperado.total]));
  check('pedido: número, código de 6 letras e situação "aguardando" (confirmação manual)', r.pedido.numero === 101 && /^[A-Z0-9]{6}$/.test(r.pedido.codigo) && r.pedido.status === 'aguardando' && r.pedido.pago === false, JSON.stringify(r.pedido));
  check('pedido: o WhatsApp é guardado só com os dígitos e o troco em número', r.pedido.cliente.whats === '11987654321' && r.pedido.pagamento.trocoPara === 100);
  const p1 = r.pedido;
  db.config.confirmacao = 'automatica';
  r = P.criarPedido(db, base(), { agora, aleatorio: () => 0.42 });
  check('pedido: com a confirmação automática, o pedido já chega confirmado (e o código não repete)', r.ok && r.pedido.status === 'confirmado' && r.pedido.numero === 102 && r.pedido.codigo !== p1.codigo, JSON.stringify(r.pedido && [r.pedido.status, r.pedido.codigo, p1.codigo]));
  const p2 = r.pedido;
  db.config.confirmacao = 'manual';
  // Etapas
  check('pedido: as etapas da entrega', P.fluxo(p1).join(',') === 'aguardando,confirmado,preparo,saiu,entregue');
  check('pedido: as etapas da retirada (e o "Retirado")', P.fluxo({ recebimento: 'retirada' }).join(',') === 'aguardando,confirmado,preparo,pronto,entregue' && P.textoStatus({ recebimento: 'retirada', status: 'entregue' }) === 'Retirado');
  check('pedido: no salão, "Pronto para servir"', P.textoStatus({ recebimento: 'local', status: 'pronto' }) === 'Pronto para servir');
  r = P.mudarStatus(db, { id: p1.id, status: 'saiu' });
  check('pedido: a pizzaria avança a etapa (pode pular para a seguinte do fluxo)', r.ok && p1.status === 'saiu');
  r = P.mudarStatus(db, { id: p1.id, status: 'confirmado' });
  check('pedido: não volta etapa', !r.ok && /já passou/.test(r.erros[0]));
  r = P.mudarStatus(db, { id: p1.id, status: 'pronto' });
  check('pedido: "pronto" não é etapa da entrega', !r.ok);
  P.mudarStatus(db, { id: p1.id, status: 'entregue' });
  check('pedido: entregue encerra o pedido', !P.mudarStatus(db, { id: p1.id, status: 'cancelado' }).ok && p1.status === 'entregue');
  // Cancelamento pelo cliente: só aguardando, com o código e o WhatsApp
  const p3 = P.criarPedido(db, base(), { agora, aleatorio: () => 0.77 }).pedido;
  check('pedido: o cliente não cancela com o WhatsApp errado', !P.cancelarPedido(db, { id: p3.id, codigo: p3.codigo, whats: '11911112222' }, {}).ok);
  check('pedido: o cliente cancela enquanto aguarda (com o código e o WhatsApp)', P.cancelarPedido(db, { id: p3.id, codigo: P.codigoTexto(p3.codigo), whats: '(11) 98765-4321' }, {}).ok && p3.status === 'cancelado');
  check('pedido: o cliente não cancela o que a pizzaria já confirmou', !P.cancelarPedido(db, { id: p2.id, codigo: p2.codigo, whats: '11987654321' }, {}).ok && p2.status === 'confirmado');
  check('pedido: a pizzaria cancela com o motivo', P.cancelarPedido(db, { id: p2.id, motivo: 'Um sabor acabou' }, { porDono: true }).ok && p2.status === 'cancelado' && p2.motivo === 'Um sabor acabou');
  check('pedido: pedido cancelado não recebe pagamento', !P.marcarPagamento(db, { id: p2.id, pago: true }).ok);
  check('pedido: o pagamento recebido é marcado pela pizzaria', P.marcarPagamento(db, { id: p1.id, pago: true }).ok && p1.pago === true);
  // Consulta e o que o cliente vê
  check('pedido: a consulta pelo código e pelo WhatsApp', P.buscarPedido(db, P.codigoTexto(p1.codigo), '11 98765-4321') === p1 && !P.buscarPedido(db, p1.codigo, '11900000000'));
  const vis = P.paraCliente(db, p1);
  check('pedido: o cliente vê as etapas, sem o WhatsApp no retorno', vis.etapas.length === 5 && vis.etapas.every(e => e.feito) && !JSON.stringify(vis.cliente).includes('98765'), JSON.stringify(vis.cliente));
}

// ─── 4. Os números do painel ──────────────────────────────────────────────────
{
  const db = banco();
  const fazer = (status, pago, total) => db.pedidos.push({ id: `t${db.pedidos.length}`, numero: 200 + db.pedidos.length, codigo: 'AAAAA' + db.pedidos.length, data: agora.data, min: 1200, itens: [], subtotal: total, taxa: 0, desconto: 0, total, status, pago, recebimento: 'retirada', cliente: { nome: 'X', whats: '' }, pagamento: { forma: 'pix' } });
  fazer('aguardando', false, 50); fazer('preparo', false, 60); fazer('entregue', true, 70); fazer('cancelado', false, 80);
  const n = P.numerosDoDia(db, agora.data);
  check('painel: previsto (sem cancelados), confirmado (sem os que aguardam) e recebido (só os marcados) separados', n.pedidos === 3 && n.previsto === 180 && n.confirmado === 130 && n.recebido === 70 && n.cancelados === 1 && n.abertos === 2 && n.aguardando === 1 && n.ticket === 60, JSON.stringify(n));
  const v = P.vendas(db, { agora, dias: 7 });
  check('painel: as vendas dos últimos 7 dias, com o dia de hoje por último', v.dias.length === 7 && v.dias[6].data === agora.data && v.total.previsto === 180, JSON.stringify(v.total));
}

// ─── 5. Os cadastros do painel e as permissões ────────────────────────────────
{
  const db = banco();
  const catPizza = db.categorias.find(c => c.tipo === 'pizza');
  let r = P.executar(db, 'produto', { nome: 'Pizza nova', categoria: catPizza.id, precos: { grande: 'R$ 59,90' }, ingredientes: 'mussarela, tomate e manjericão', removiveis: 'tomate' }, { porDono: true, agora });
  check('painel: produto novo de pizza (preço em reais com vírgula, ingredientes da frase)', r.ok && r.produto.precos.grande === 59.9 && r.produto.ingredientes.join('|') === 'mussarela|tomate|manjericão' && r.produto.removiveis.join('|') === 'tomate', JSON.stringify(r));
  check('painel: o produto novo já aparece entre os sabores da grande e não da broto', P.saboresPara(db, 'grande').includes(r.produto) && !P.saboresPara(db, 'broto').includes(r.produto));
  r = P.executar(db, 'produto', { nome: 'Sem preço', categoria: catPizza.id, precos: {} }, { porDono: true, agora });
  check('painel: pizza sem preço nenhum é recusada', !r.ok && /preço/.test(r.erros[0]));
  r = P.executar(db, 'produto', { nome: 'X', categoria: catPizza.id }, { agora });
  check('painel: o cliente não muda o cardápio', !r.ok && /Só a pizzaria/.test(r.erros[0]));
  const cal = pizza(db, 'Calabresa');
  P.executar(db, 'disponivel', { id: cal.id, disponivel: false }, { porDono: true, agora });
  check('painel: indisponível reflete no cardápio (sai dos sabores)', !P.saboresPara(db, 'grande').includes(cal));
  r = P.executar(db, 'opcoes', { cobranca: 'media', tamanhos: db.tamanhos.map(t => ({ ...t, ativo: t.id !== 'broto' })) }, { porDono: true, agora });
  check('painel: tamanhos e a cobrança pela média', r.ok && db.config.cobranca === 'media' && !db.tamanhos.find(t => t.id === 'broto').ativo);
  r = P.executar(db, 'opcoes', { tamanhos: db.tamanhos.map(t => ({ ...t, ativo: false })) }, { porDono: true, agora });
  check('painel: pelo menos um tamanho ativo', !r.ok);
  r = P.executar(db, 'cupom', { codigo: 'bemvindo10', tipo: 'percentual', valor: 5 }, { porDono: true, agora });
  check('painel: cupom com código repetido é recusado', !r.ok && /Já existe/.test(r.erros[0]));
  r = P.executar(db, 'atendimento', { entrega: { ativa: false }, retirada: { ativa: false }, local: { ativa: false } }, { porDono: true, agora });
  check('painel: pelo menos uma forma de receber', !r.ok);
  r = P.executar(db, 'atendimento', { bairros: [{ nome: 'Vila Mariana', taxa: '4,50' }, { nome: 'vila mariana', taxa: 9 }, { nome: 'Centro', taxa: '8' }], minimo: '25', pagamentos: { pix: true } }, { porDono: true, agora });
  check('painel: bairros (sem repetir o mesmo bairro), mínimo e pagamentos', r.ok && db.config.entrega.bairros.length === 2 && db.config.entrega.bairros[0].taxa === 4.5 && db.config.entrega.minimo === 25 && P.formasDePagamento(db).join() === 'pix', JSON.stringify(db.config.entrega));
  r = P.executar(db, 'funcionamento', { funcionamento: { 1: [['18:00', '23:00']], 5: [['18:00', '24:00']] } }, { porDono: true, agora });
  check('painel: horários por dia', r.ok && db.config.funcionamento[1][0][0] === 1080 && db.config.funcionamento[5][0][1] === 1440 && !db.config.funcionamento[3].length);
  check('painel: o cliente só pede e cancela', P.ACOES.filter(a => !P.executar(banco(), a, {}, { agora }).erros.join('').includes('Só a pizzaria')).sort().join() === 'cancelar,pedir');
}

// ─── 6. A demonstração ────────────────────────────────────────────────────────
{
  const lead = leadPizzaria();
  const db = ex.demonstracao(lead, { agora: AGORA, bairros: ['Moema', 'Paraíso', '  ', 'Moema'] });
  const itensSite = lead.previa.projeto.textos.catalogo.itens;
  check('demonstração: os itens do site, na mesma ordem e com a mesma etiqueta "exemplo"', itensSite.every((i, k) => db.produtos[k] && db.produtos[k].nome === i.nome && db.produtos[k].exemplo === (i.origem === 'exemplo')), JSON.stringify(db.produtos.map(p => [p.nome, p.exemplo])));
  check('demonstração: as pizzas salgadas e as doces têm tamanhos; as bebidas, opções', db.produtos.filter(p => p.tipo === 'pizza').length >= 5 && db.produtos.filter(p => p.tipo === 'outro').every(p => p.opcoes.length >= 1));
  check('demonstração: os preços são de exemplo (marcados)', db.exemplo.precos === true && db.exemplo.pedidos === true);
  check('demonstração: os bairros são o da pizzaria e os conhecidos da cidade, sem repetir nem inventar', db.config.entrega.bairros.map(b => b.nome).join('|') === 'Vila Mariana|Moema|Paraíso', JSON.stringify(db.config.entrega.bairros));
  check('demonstração: o pagamento pela ficha (cartões) e, de exemplo, Pix e dinheiro', db.config.pagamentos.credito && db.config.pagamentos.debito && db.exemplo.pagamentos.includes('dinheiro'));
  check('demonstração: o horário do Google (fechado na segunda)', !db.config.funcionamento[1].length && db.config.funcionamento[3][0][0] === 1080);
  const sem = leadDe(CASOS.find(c => c.semDelivery), { agora: AGORA }).lead;
  const dbSem = ex.demonstracao(sem, { agora: AGORA });
  check('demonstração: sem delivery na ficha, a demonstração não oferece entrega', !dbSem.config.entrega.ativa && P.recebimentos(dbSem).join() === 'retirada,local', P.recebimentos(dbSem).join());
  const db2 = ex.demonstracao(lead, { agora: new Date(AGORA.getTime() + 60000), bairros: ['Moema', 'Paraíso'] });
  check('demonstração: os pedidos fictícios são os mesmos no mesmo dia', JSON.stringify(db.pedidos.map(p => [p.numero, p.total, p.status])) === JSON.stringify(db2.pedidos.map(p => [p.numero, p.total, p.status])));
  check('demonstração: pedidos fictícios marcados, sem telefone, com o endereço "de exemplo"', db.pedidos.length > 20 && db.pedidos.every(p => p.origem === 'exemplo' && !p.cliente.whats && (!p.endereco || /exemplo/.test(p.endereco.rua))));
  check('demonstração: há pedidos em andamento para o dono testar os botões', ['aguardando', 'confirmado', 'preparo'].every(s => db.pedidos.some(p => p.status === s)) && db.pedidos.some(p => ['saiu', 'pronto'].includes(p.status)));
  check('demonstração: os totais dos pedidos fictícios saem do motor', db.pedidos.every(p => P.totais(db, { itens: p.itens, recebimento: p.recebimento, bairro: p.endereco && p.endereco.bairro, cupom: p.cupom && p.cupom.codigo }).total === p.total));
  check('demonstração: nenhum pedido fictício no futuro', db.pedidos.every(p => p.data < db.geradoEm || (p.data === db.geradoEm && p.min <= A.agoraNoFuso(db.config.fuso, AGORA).min)));
  const semBebida = copia(lead);
  semBebida.previa.projeto.textos.catalogo.itens = semBebida.previa.projeto.textos.catalogo.itens.filter(i => i.icone !== 'bebida');
  const dbB = ex.demonstracao(semBebida, { agora: AGORA });
  check('demonstração: sem bebida no site, entram as bebidas de exemplo (marcadas)', dbB.produtos.some(p => p.tipo === 'outro' && p.exemplo && /Refrigerante/.test(p.nome)));
  check('demonstração: ingredientes da descrição e o principal não sai', JSON.stringify(ex.ingredientesDe('Calabresa fatiada, cebola e azeitonas, na massa fininha.')) === '["calabresa fatiada","cebola","azeitonas"]' && ex.removiveisDe(['calabresa fatiada', 'cebola']).join() === 'cebola');
  check('demonstração: temPedidos só com a marca no DNA', ex.temPedidos(lead) && !ex.temPedidos({ ...lead, previa: { ...lead.previa, projeto: { ...lead.previa.projeto, criativo: { ...lead.previa.projeto.criativo, pedidos: undefined } } } }));
}

// ─── 7. As páginas ────────────────────────────────────────────────────────────
{
  const lead = leadPizzaria();
  const html = {
    cardapio: paginas.paginaCardapio(lead, { agora: AGORA }), finalizar: paginas.paginaFinalizar(lead, { agora: AGORA }),
    acompanhar: paginas.paginaAcompanhar(lead, { agora: AGORA }), painel: paginas.paginaPainel(lead, { agora: AGORA })
  };
  for (const [nome, h] of Object.entries(html)) {
    const dados = JSON.parse(/<script type="application\/json" id="agenda-dados">([\s\S]*?)<\/script>/.exec(h)[1]);
    check(`páginas (${nome}): é desta prévia, fora do Google e identificada como demonstração`, h.includes(`data-previa="${lead.previa.slug}"`) && /noindex/.test(h) && /class="gbl"/.test(h) && /Demonstração|demonstração/.test(h));
    check(`páginas (${nome}): nada em linha (só o bloco de dados e scripts com src)`, !/\sstyle="/.test(h) && !/<script(?![^>]*(src=|type="application\/json"))[^>]*>/.test(h) && !/\son[a-z]+="/.test(h));
    check(`páginas (${nome}): os dados da demonstração e os ícones`, dados.base && dados.base.nicho === 'pizzaria' && dados.icones.carrinho && dados.rotas.painel === `/p/${lead.previa.slug}/painel`);
    check(`páginas (${nome}): nenhum WhatsApp nem telefone de verdade`, !/wa\.me|tel:/.test(h));
  }
  check('páginas: o painel é separado e pede a página do painel (abertura contada à parte)', /pedidos-painel\.js/.test(html.painel) && /tema\.css\?pg=painel/.test(html.painel) && !/pedidos-painel\.js/.test(html.cardapio));
  for (const nome of ['pedidos.js', 'pedidos-painel.js', 'pedidos.css']) check(`páginas: o pacote ${nome} existe`, AP.pacote(nome) && AP.pacote(nome).conteudo.length > 1000);
  check('páginas: o pacote do cliente leva o motor dos pedidos e a loja do aparelho', /PedidosMotor/.test(AP.pacote('pedidos.js').conteudo) && /gbl-pedidos:/.test(AP.pacote('pedidos.js').conteudo));
}

// ─── 7b. As fotos dos sabores: só as autorizadas, quando a análise viu o sabor ──
{
  const FR = require('../src/fotos-reais');
  const FV = require('../src/site/fotos-vivo');
  const antes = { aprovadas: FR.aprovadas, doSite: FV.doSite };
  const lead = leadPizzaria();
  const foto = (id, extra) => ({ id, categoria: 'produtos', funcao: 'cardapio', alt: '', larguras: [480, 800, 1200], w: 1200, h: 900, analise: { qualidade: { nota: 8 }, ve: [] }, ...extra });
  FR.aprovadas = () => [
    foto('aaaaaaaaaaa1', { alt: 'Pizza com fatias de calabresa e cebola', analise: { qualidade: { nota: 8 }, ve: [{ item: 'pizza de calabresa', confianca: 'alta' }] } }),
    foto('aaaaaaaaaaa2', { alt: 'Pizza com queijo derretido', analise: { qualidade: { nota: 9 }, ve: [{ item: 'quatro tipos de queijo', confianca: 'baixa' }] } }),
    foto('aaaaaaaaaaa3', { categoria: 'interno', funcao: 'sobre', alt: 'Salão com mesas e margherita no quadro' }),
    foto('aaaaaaaaaaa4', { alt: 'Pizza margherita com manjericão', analise: { qualidade: { nota: 4 }, ve: [{ item: 'pizza margherita', confianca: 'alta' }] } }),
    foto('aaaaaaaaaaa5', { alt: 'Pizza margherita com manjericão', analise: { qualidade: { nota: 9 }, ve: [{ item: 'pizza margherita', confianca: 'alta' }] } })
  ];
  FV.doSite = () => ['aaaaaaaaaaa1', 'aaaaaaaaaaa2', 'aaaaaaaaaaa3', 'aaaaaaaaaaa4'].map(real => ({ real }));
  const prods = ex.demonstracao(lead, { agora: AGORA }).produtos;
  const r = paginas.fotosDosSabores(lead, prods);
  const deNome = (n) => r[prods.find(p => p.nome === n).id];
  check('fotos dos sabores: a foto autorizada em que a análise viu o sabor vai no sabor (Calabresa), pela rota das autorizadas',
    deNome('Calabresa') && deNome('Calabresa').src === `/p/${lead.previa.slug}/a/aaaaaaaaaaa1-480.webp` && /800w/.test(deNome('Calabresa').srcset), JSON.stringify(r));
  check('fotos dos sabores: sem o sabor visto com clareza, nenhuma foto (nada de foto de outro sabor)', !deNome('Quatro queijos') && !deNome('Margherita') && Object.keys(r).length === 1, JSON.stringify(Object.keys(r)));
  FR.aprovadas = antes.aprovadas;
  FV.doSite = antes.doSite;
  check('fotos dos sabores: sem fotos autorizadas, nenhuma foto no cardápio', !Object.keys(paginas.fotosDosSabores(lead, prods)).length);
}

// ─── 8. O site da pizzaria com os pedidos online ──────────────────────────────
{
  const textoVisivel = (h) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, '\n').replace(/&[a-z#0-9]+;/gi, ' ');
  for (const caso of CASOS) {
    const lead = leadDe(caso, { agora: AGORA }).lead;
    const h = pagina.pagina(lead, { agora: AGORA, base: 'https://exemplo.com.br' });
    const slug = lead.previa.slug;
    const convites = [...h.matchAll(/<a [^>]*>/g)].map(m => m[0]).filter(a => /\sdata-agendar[\s>]/.test(a)).map(a => (/href="([^"]*)"/.exec(a) || [])[1]);
    check(`site (${caso.id}): a marca dos pedidos e a classe da página`, lead.previa.projeto.criativo.pedidos === 1 && /class="[^"]*\bcom-pedidos\b/.test(h));
    check(`site (${caso.id}): todos os convites levam ao cardápio do pedido`, convites.length >= 2 && convites.every(u => u === `/p/${slug}/cardapio`), JSON.stringify(convites));
    check(`site (${caso.id}): o "Pedir" de cada sabor abre o cardápio nele`, (h.match(new RegExp(`/p/${slug}/cardapio\\?item=p\\d+`, 'g')) || []).length === lead.previa.projeto.textos.catalogo.itens.length);
    check(`site (${caso.id}): sem o formulário do WhatsApp`, !/id="form-acao"/.test(h));
    const frases = textoVisivel(h).split('\n').map(s => s.trim()).filter(Boolean);
    const errada = frases.find(f => PZ.pedePeloWhats(f));
    check(`site (${caso.id}): nenhuma frase manda pedir pelo WhatsApp`, !errada, errada);
    check(`site (${caso.id}): nenhum preço no site (os preços ficam no cardápio do pedido)`, !/R\$\s?\d/.test(textoVisivel(h)));
    check(`site (${caso.id}): o acompanhamento de exemplo e o link para acompanhar`, /Acompanhe cada etapa/.test(h) && h.includes(`/p/${slug}/acompanhar`));
    // O site oficial (.zip): sem os pedidos online (o formulário de sempre)
    const of = pagina.pagina(lead, { agora: AGORA, modo: 'oficial', rotas: pagina.rotasOficial ? pagina.rotasOficial() : undefined });
    check(`site (${caso.id}): o site oficial continua com o formulário, sem o cardápio do pedido`, /id="form-acao"/.test(of) && !/\/cardapio/.test(of) && !/com-pedidos/.test(of));
  }
  // A pizzaria de salão que a IA montou para a reserva de mesa: continua com a reserva (sem os pedidos online)
  const reserva = leadDe(CASOS[0], { agora: AGORA }).lead;
  reserva.previa.projeto.analise.acao = 'reserva';
  const hr = pagina.pagina(reserva, { agora: AGORA });
  check('site: a pizzaria da reserva de mesa continua com a reserva (sem o cardápio do pedido nem o painel)', !ex.temPedidos(reserva) && /data-acao="reserva"/.test(hr) && !/\/cardapio/.test(hr) && !/com-pedidos/.test(hr));
  // A pizzaria feita antes (sem a marca): a página de sempre
  const antiga = leadDe(CASOS[0], { agora: AGORA }).lead;
  delete antiga.previa.projeto.criativo.pedidos;
  const h0 = pagina.pagina(antiga, { agora: AGORA });
  check('site: a pizzaria sem a marca continua com o formulário e sem o cardápio do pedido', /id="form-acao"/.test(h0) && !/\/cardapio/.test(h0) && !/com-pedidos/.test(h0));
  // Os textos: as frases de pedir pelo WhatsApp viram as do pedido online; as dúvidas no WhatsApp ficam
  const t = PZ.textosDoPedidoOnline({ abertura: { subtitulo: 'Forno a lenha. Monte o pedido e mande pelo WhatsApp.' }, perguntas: { itens: [{ pergunta: 'Dúvidas?', resposta: 'É só chamar no WhatsApp.' }] } });
  check('site: a frase de pedir pelo WhatsApp vira a do pedido online; a de dúvidas fica', t.abertura.subtitulo === 'Forno a lenha. Monte o pedido aqui no site, sem aplicativo no meio.' && t.perguntas.itens[0].resposta === 'É só chamar no WhatsApp.', JSON.stringify(t));
}

// ─── 9. A mensagem, a marca nas pizzarias feitas antes e o envio automático ──
{
  const lead = leadPizzaria();
  const pedidoIa = regras.pedido(lead, { remetente: 'Gabriel', saudacao: 'Boa noite', comPrevia: true, doisLinks: true });
  check('mensagem: a pizzaria com os pedidos online tem o modelo de 2 links (site e painel de pedidos)', pedidoIa.includes(regras.ROTULO_SITE_PZ) && pedidoIa.includes(regras.ROTULO_PAINEL_PZ) && pedidoIa.includes(regras.TOKEN_PAINEL) && !/barbearia/i.test(pedidoIa));
  const msg = `Boa noite! Tudo bem? Aqui é Gabriel, da GBL.\n\nDesenvolvi uma demonstração personalizada para a ${regras.nomeCurto(lead.name)}, com um site profissional e um sistema de pedidos online, onde seus clientes escolhem os sabores e finalizam direto pelo celular.\n\nTambém preparei um painel para você ver como receberia os pedidos.\n\n${regras.ROTULO_SITE_PZ}\n${regras.TOKEN_LINK}\n\n${regras.ROTULO_PAINEL_PZ}\n${regras.TOKEN_PAINEL}\n\nVocê pode testar os dois gratuitamente e sem compromisso. Caso não tenha interesse, fique à vontade para me avisar.\n\nO que você achou?`;
  const prob = regras.conferir({ mensagem: msg, frase_saida: 'Caso não tenha interesse, fique à vontade para me avisar.' }, lead, 'Gabriel', { comPrevia: true, doisLinks: true });
  check('mensagem: o modelo da pizzaria passa na conferência (2 emojis, os 2 links)', !prob.length, JSON.stringify(prob));
  const ruim = msg.replace('escolhem os sabores e finalizam direto pelo celular', 'fazem o pedido pelo WhatsApp');
  check('mensagem: "pedido pelo WhatsApp" é recusado na pizzaria com os pedidos online', regras.conferir({ mensagem: ruim, frase_saida: 'Caso não tenha interesse, fique à vontade para me avisar.' }, lead, 'Gabriel', { comPrevia: true, doisLinks: true }).some(p => /pedido é feito no site/.test(p)));
  check('mensagem: o que o site tem (para a mensagem de 1 link) fala do pedido online', /pedido online/.test(pj.recursos(lead.previa.projeto, lead)));

  // A marca nas pizzarias feitas antes (uma vez, ao iniciar)
  const leads = require('../src/leads');
  const storage = require('../src/storage');
  const previa = require('../src/previa');
  const fazer = (id, extra = {}) => {
    const l = leadDe(CASOS[1], { agora: new Date() }).lead;
    l.id = id; l.previa.slug = `${id}-slug`; l.status = 'novo';
    delete l.previa.projeto.criativo.pedidos;
    l.previa.criadaEm = new Date(Date.now() - 86400000).toISOString();
    l.previa.expiraEm = new Date(Date.now() + 20 * 86400000).toISOString();
    return Object.assign(l, extra);
  };
  const lista = [fazer('pz-livre'), fazer('pz-aprovada', { aprovacao: { em: new Date().toISOString() } }), fazer('pz-enviada', { contactedAt: new Date().toISOString() }), fazer('pz-editada', { ia: { editada: true } })];
  const todas = storage.read('leads', []);
  todas.splice(0, todas.length, ...lista);
  storage.save('leads');
  const n = previa.marcarPedidosOnline(leads.all());
  const por = (id) => leads.all().find(l => l.id === id);
  check('migração: só a pizzaria não enviada, sem a sua aprovação e sem mensagem editada ganha os pedidos online', n === 1 && por('pz-livre').previa.projeto.criativo.pedidos === 1 && !por('pz-aprovada').previa.projeto.criativo.pedidos && !por('pz-enviada').previa.projeto.criativo.pedidos && !por('pz-editada').previa.projeto.criativo.pedidos, String(n));
  check('migração: a marca reconferir (o robô avalia de novo, com o pedido testado)', por('pz-livre').previa.reconferir && por('pz-livre').previa.reconferir.motivo === 'pedidos');
  check('migração: roda uma vez só', previa.marcarPedidosOnline(leads.all()) === 0);
  check('envio automático: a pizzaria que ganhou os pedidos online não sai sozinha antes da conferência nova', !previa.saiSozinho(por('pz-livre')));
  check('mensagem: a pizzaria com os pedidos online pede o link do painel de pedidos', /\/painel$/.test(previa.urlPainel(por('pz-livre'))) && !previa.urlPainel(por('pz-aprovada')));
}

console.log(`\n${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
