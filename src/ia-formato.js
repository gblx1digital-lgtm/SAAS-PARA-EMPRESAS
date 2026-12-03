/**
 * Plano B do formato da resposta da IA.
 *
 * Normalmente o pedido vai com o schema (structured outputs) e a resposta já vem num JSON válido.
 * A API compila o schema numa gramática com limite de tamanho; se recusar o schema, o pedido é
 * repetido sem ele, com a instrução e um molde do JSON no fim da mensagem, e a resposta é lida
 * com tolerância. A conferência de cada resposta (mensagem, projeto, revisão) é a mesma.
 * Não acessa arquivos nem a internet (dá para testar sozinho).
 */

/** Molde do JSON pedido, gerado do schema: texto vira a descrição do campo (ou ""), número vira 0. */
function moldeDe(s) {
  if (!s || typeof s !== 'object') return '';
  if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, moldeDe(v)]));
  if (s.type === 'array') return [moldeDe(s.items)];
  if (s.type === 'integer' || s.type === 'number') return 0;
  if (s.type === 'boolean') return false;
  return s.description || '';
}

/** A instrução que vai no fim da mensagem, quando o pedido segue sem o schema. */
function instrucaoJson(schema) {
  return 'Formato da resposta: responda só com um objeto JSON válido, sem nenhum texto antes ou depois e sem ```. ' +
    'Use exatamente estes campos, todos obrigatórios e nesta estrutura (os valores do molde só indicam o tipo de cada campo):\n' +
    JSON.stringify(moldeDe(schema));
}

/** A mensagem do pedido (texto ou blocos) com a instrução do JSON no fim. */
function comInstrucaoJson(user, schema) {
  const texto = instrucaoJson(schema);
  return Array.isArray(user) ? [...user, { type: 'text', text: texto }] : `${user}\n\n${texto}`;
}

/** Lê o JSON da resposta: direto, de dentro das cercas ``` ou do primeiro { ao último }. null se não der. */
function lerJson(texto) {
  const t = String(texto || '').trim();
  const tentativas = [t];
  const cerca = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (cerca) tentativas.push(cerca[1].trim());
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i >= 0 && j > i) tentativas.push(t.slice(i, j + 1));
  for (const x of tentativas) {
    try {
      const v = JSON.parse(x);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    } catch (e) { /* tenta a próxima forma */ }
  }
  return null;
}

/** A API recusou o schema do pedido? (gramática grande demais, schema complexo ou recurso não aceito) */
function formatoRecusado(status, mensagem) {
  return status === 400 && /grammar|schema|compil/i.test(String(mensagem || ''));
}

module.exports = { moldeDe, instrucaoJson, comInstrucaoJson, lerJson, formatoRecusado };
