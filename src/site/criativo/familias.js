/**
 * As 14 direções criativas do motor (da lista de estilos da GBL: de luxo contemporâneo a institucional premium). Cada
 * direção descreve uma linguagem visual inteira: o que a reconhece nos dados da empresa (sinais.js usa), o padrão de
 * cada escolha (a reserva quando a IA não responde ou escolhe algo inválido) e o que NÃO combina com ela (o sistema
 * troca: luxo não usa botão chanfrado nem letra manual, minimalismo não usa textura...).
 *
 * Nenhuma direção é de um nicho: o nicho só muda o conteúdo. A afinidade (base) só desempata quando os dados da
 * empresa não dizem nada.
 *
 * sinais: começos de palavra (sem acento) no nome e na ficha; os de até 3 letras valem só como palavra inteira. Palavras
 * que todo nome do nicho tem (odontologia, clínica, sorriso, barbearia, pizzaria) não são sinal.
 */

// ─── O que o DNA pode escolher (os mesmos nomes no pedido da IA, no CSS e na comparação) ─────────────────────
const OPCOES = {
  primeira_dobra: ['ponta', 'dividida', 'editorial', 'tipografica', 'colagem', 'moldura', 'arco', 'cartao', 'panoramica', 'assimetrica', 'revista', 'letreiro'],
  cabecalho: ['barra', 'centralizado', 'minimo', 'transparente', 'faixa_info', 'flutuante'],
  barra_celular: ['botao', 'dupla', 'pilula', 'icones'],
  titulos: ['simples', 'numerado', 'lateral', 'centralizado', 'sublinhado', 'gigante'],
  botao_forma: ['pilula', 'reto', 'suave', 'chanfrado'],
  botao_preenchimento: ['solido', 'contorno', 'sublinhado'],
  botao_caixa: ['normal', 'alta'],
  separador: ['nenhum', 'linha', 'curva', 'diagonal', 'onda', 'sobreposicao'],
  ritmo: ['alternado', 'contraste', 'continuo', 'blocos'],
  respiro: ['compacto', 'medio', 'amplo'],
  grade: ['centrada', 'assimetrica', 'larga'],
  cantos: ['retos', 'suaves', 'redondos'],
  movimento: ['nenhum', 'suave', 'deslizar', 'revelar', 'escala'],
  intensidade: ['baixa', 'media'],
  foto_tratamento: ['natural', 'quente', 'frio', 'pb', 'duotono', 'contraste', 'suave'],
  foto_enquadramento: ['amplo', 'fechado', 'detalhe', 'retrato'],
  elementos: ['linhas', 'grade', 'numerais', 'geometricas', 'organicas', 'textura', 'selos', 'sublinhado', 'molduras', 'diagonais'],
  secundario: ['whatsapp', 'ligar', 'mapa', 'catalogo', 'nenhum']
};
// Os nomes das primeiras dobras, em palavras (a ficha do site)
const NOMES_DOBRA = {
  ponta: 'foto de ponta a ponta', dividida: 'dividida (texto e foto)', editorial: 'editorial (título gigante)', tipografica: 'tipográfica (sem foto)',
  colagem: 'colagem de fotos', moldura: 'foto em moldura', arco: 'foto em arco', cartao: 'cartão sobre a foto', panoramica: 'panorâmica',
  assimetrica: 'assimétrica com informações', revista: 'capa de revista', letreiro: 'letreiro em movimento'
};
// Os nomes dos desenhos das seções para a ficha (o id fica sem acento no DNA)
const NOMES_DESENHO = {
  lista: 'lista', cartoes: 'cartões', destaque: 'destaque', abas: 'abas', carrossel: 'carrossel', mosaico: 'mosaico', tabela: 'tabela',
  indice: 'índice', lado: 'lado a lado', faixa: 'faixa', manifesto: 'manifesto', colagem: 'colagem', valores: 'valores numerados',
  tipografico: 'tipográfico', placas: 'placas', retratos: 'retratos', horizontais: 'cartões horizontais', numerado: 'numerado',
  linha_tempo: 'linha do tempo', cartao: 'cartão', dividido: 'dividido', acordeao: 'acordeão', colunas: 'colunas',
  ponta: 'de ponta a ponta', compacta: 'compacta', foto: 'foto', faixa_cor: 'faixa de cor', escuro: 'escuro', claro: 'claro',
  gigante: 'nome gigante', tira: 'tira', grade: 'grade', convite: 'convite'
};
// Desenhos de cada peça das seções (o adaptador do nicho diz quais seções existem e o que cada uma comporta)
const DESENHOS = {
  oferta: ['lista', 'cartoes', 'destaque', 'abas', 'carrossel', 'mosaico', 'tabela', 'indice'],
  sobre: ['lado', 'faixa', 'manifesto', 'colagem', 'valores', 'tipografico'],
  equipe: ['placas', 'retratos', 'lista', 'horizontais'],
  processo: ['numerado', 'linha_tempo', 'cartoes', 'faixa'],
  convite: ['destaque', 'faixa', 'cartao', 'dividido', 'tipografico'],
  duvidas: ['acordeao', 'colunas', 'indice', 'cartoes'],
  local: ['cartao', 'ponta', 'dividido', 'compacta'],
  final: ['foto', 'dividido', 'cartao', 'tipografico', 'faixa_cor'],
  rodape: ['escuro', 'claro', 'gigante', 'colunas'],
  galeria: ['mosaico', 'carrossel', 'tira', 'grade']
};

/**
 * padrao: a direção completa de reserva (a primeira de cada lista). Listas com mais de um item: o motor escolhe entre
 * elas pela empresa e pelos sites recentes (nunca por sorteio). paleta: { claro, escuro? } (a reserva quando a IA não
 * traz cores; a cor da marca das fotos entra no lugar da marca).
 * proibido: o que não combina (o sistema troca pelo padrão).
 */
const DIRECOES = {
  luxo: {
    nome: 'Luxo contemporâneo', resumo: 'poucos elementos, muito respiro, contraste alto, serifa de alto contraste, detalhes finos e fotos com profundidade',
    base: { odontologia: 2, barbearia: 2, pizzaria: 1 },
    sinais: ['estetic', 'harmoniz', 'lentes', 'facetas', 'premium', 'exclusiv', 'luxo', 'boutique', 'vip', 'prime', 'select', 'gourmet', 'atelier', 'maison', 'concept'],
    padrao: {
      tipografia: ['didone_manrope', 'cormorant_dmsans', 'cormorant_manrope'], detalhe: ['', 'didone'],
      primeira_dobra: ['moldura', 'ponta', 'revista', 'arco'], cabecalho: ['centralizado', 'transparente', 'minimo'], barra_celular: ['botao', 'pilula'],
      titulos: ['centralizado', 'simples', 'lateral'], botao_forma: ['reto', 'pilula'], botao_preenchimento: ['contorno', 'solido'], botao_caixa: ['alta'],
      separador: ['nenhum', 'linha'], ritmo: ['contraste', 'continuo'], respiro: ['amplo'], grade: ['centrada', 'larga'], cantos: ['retos'],
      movimento: ['revelar', 'suave'], intensidade: ['baixa'], foto_tratamento: ['contraste', 'quente'], foto_enquadramento: ['fechado', 'retrato'],
      elementos: [['linhas', 'molduras'], ['linhas', 'numerais']],
      paleta: { escuro: { fundo: '#0F0E0D', tinta: '#F3EEE6', marca: '#C9A86A', acento: '#C9A86A', escuro: '#080707' }, claro: { fundo: '#F7F3EE', tinta: '#1B1916', marca: '#2A2420', acento: '#B08D57', escuro: '#151311' } }
    },
    proibido: { detalhe: ['manual', 'mono'], botao_forma: ['chanfrado'], separador: ['onda', 'diagonal'], elementos: ['organicas', 'textura', 'sublinhado', 'diagonais', 'selos'], movimento: ['escala'], tipografia: ['nunito_solo', 'anton_barlow', 'anton_spacegrotesk', 'oswald_barlow', 'zilla_barlow', 'youngserif_instrument', 'fraunces_nunito'] }
  },
  minimalista: {
    nome: 'Minimalismo sofisticado', resumo: 'o essencial: grade limpa, muito branco, tipografia precisa, linhas finas e quase nenhuma cor',
    base: { odontologia: 3, barbearia: 1, pizzaria: 0 },
    sinais: ['studio', 'estudio', 'essencial', 'clean', 'simples', 'puro', 'pura', 'minimal', 'design'],
    padrao: {
      tipografia: ['manrope_solo', 'instrument_solo', 'dmsans_solo', 'newsreader_instrument'], detalhe: ['serifa', '', 'didone'],
      primeira_dobra: ['tipografica', 'panoramica', 'editorial', 'assimetrica'], cabecalho: ['minimo', 'barra'], barra_celular: ['botao', 'pilula'],
      titulos: ['lateral', 'simples', 'numerado'], botao_forma: ['reto', 'suave'], botao_preenchimento: ['solido', 'sublinhado'], botao_caixa: ['normal'],
      separador: ['nenhum', 'linha'], ritmo: ['continuo', 'alternado'], respiro: ['amplo'], grade: ['assimetrica', 'centrada'], cantos: ['retos', 'suaves'],
      movimento: ['suave', 'revelar'], intensidade: ['baixa'], foto_tratamento: ['natural', 'suave'], foto_enquadramento: ['amplo', 'detalhe'],
      elementos: [['linhas'], ['linhas', 'numerais'], ['grade']],
      paleta: { claro: { fundo: '#FAFAF8', tinta: '#141414', marca: '#1F1F1F', acento: '#6B7F8E', escuro: '#121212' } }
    },
    proibido: { detalhe: ['manual'], botao_forma: ['chanfrado', 'pilula'], separador: ['onda', 'diagonal', 'curva'], elementos: ['textura', 'organicas', 'selos', 'sublinhado', 'diagonais', 'molduras'], movimento: ['escala'], ritmo: ['blocos'], tipografia: ['anton_barlow', 'anton_spacegrotesk', 'oswald_barlow', 'youngserif_instrument', 'zilla_barlow', 'bricolage_figtree', 'fraunces_nunito'] }
  },
  editorial: {
    nome: 'Design editorial', resumo: 'como uma revista: títulos grandes, colunas assimétricas, números, legendas e fotos em destaque',
    base: { odontologia: 1, barbearia: 1, pizzaria: 2 },
    sinais: ['atelie', 'casa', 'journal', 'revista', 'cultura', 'cafe', 'bistro', 'livraria'],
    padrao: {
      tipografia: ['didone_newsreader', 'newsreader_instrument', 'fraunces_jakarta', 'newsreader_solo'], detalhe: ['', 'serifa'],
      primeira_dobra: ['editorial', 'revista', 'colagem', 'panoramica'], cabecalho: ['barra', 'centralizado'], barra_celular: ['botao', 'dupla'],
      titulos: ['numerado', 'lateral', 'gigante'], botao_forma: ['reto'], botao_preenchimento: ['sublinhado', 'solido'], botao_caixa: ['normal', 'alta'],
      separador: ['linha', 'nenhum'], ritmo: ['continuo', 'alternado'], respiro: ['medio', 'amplo'], grade: ['assimetrica'], cantos: ['retos'],
      movimento: ['revelar', 'deslizar'], intensidade: ['baixa'], foto_tratamento: ['natural', 'contraste'], foto_enquadramento: ['amplo', 'retrato'],
      elementos: [['linhas', 'numerais'], ['numerais', 'molduras']],
      paleta: { claro: { fundo: '#F4F1EA', tinta: '#1A1714', marca: '#9E3B26', acento: '#9E3B26', escuro: '#1A1714' } }
    },
    proibido: { detalhe: ['manual'], botao_forma: ['chanfrado', 'pilula'], separador: ['onda'], elementos: ['organicas', 'textura', 'diagonais'], movimento: ['escala'], tipografia: ['nunito_solo', 'anton_spacegrotesk'] }
  },
  moderna: {
    nome: 'Estética moderna', resumo: 'clara e atual: grotesca firme, cantos arredondados, cartões leves, cor viva na medida e movimento suave',
    base: { odontologia: 3, barbearia: 1, pizzaria: 1 },
    sinais: ['digital', 'smart', 'express', 'center', 'new', 'nova', 'novo', 'up', 'plus', 'one'],
    padrao: {
      tipografia: ['outfit_solo', 'jakarta_solo', 'bricolage_figtree', 'spacegrotesk_solo'], detalhe: ['', 'mono'],
      primeira_dobra: ['dividida', 'cartao', 'assimetrica', 'arco'], cabecalho: ['flutuante', 'barra'], barra_celular: ['pilula', 'dupla'],
      titulos: ['simples', 'sublinhado', 'centralizado'], botao_forma: ['pilula', 'suave'], botao_preenchimento: ['solido'], botao_caixa: ['normal'],
      separador: ['curva', 'sobreposicao', 'nenhum'], ritmo: ['alternado', 'blocos'], respiro: ['medio'], grade: ['centrada', 'larga'], cantos: ['redondos', 'suaves'],
      movimento: ['deslizar', 'escala'], intensidade: ['media'], foto_tratamento: ['natural', 'frio'], foto_enquadramento: ['amplo', 'fechado'],
      elementos: [['geometricas'], ['geometricas', 'grade']],
      paleta: { claro: { fundo: '#F6F9FB', tinta: '#0F1E2A', marca: '#0A6FD6', acento: '#FF8A4C', escuro: '#0B1A26' }, colorido: { fundo: '#DCEBF7', tinta: '#0C1A26', marca: '#0B5FB3', acento: '#FF7A45', escuro: '#0B1A26' } }
    },
    proibido: { detalhe: ['didone'], separador: ['diagonal'], elementos: ['textura', 'molduras'], tipografia: ['didone_newsreader', 'newsreader_solo', 'playfair_sourcesans'] }
  },
  classica: {
    nome: 'Estilo clássico', resumo: 'tradição e simetria: serifa clássica, composição centrada, molduras e filetes, cores profundas e creme',
    base: { odontologia: 1, barbearia: 3, pizzaria: 3 },
    sinais: ['tradicional', 'tradicao', 'classic', 'classico', 'desde', 'familia', 'filhos', 'antiga', 'cantina', 'vintage', 'old', 'real', 'imperial', 'nobre', 'cavalheiro'],
    padrao: {
      tipografia: ['playfair_sourcesans', 'dmserif_dmsans', 'newsreader_solo', 'zilla_sourcesans'], detalhe: [''],
      primeira_dobra: ['moldura', 'dividida', 'panoramica', 'arco'], cabecalho: ['centralizado', 'faixa_info'], barra_celular: ['botao', 'dupla'],
      titulos: ['centralizado', 'simples'], botao_forma: ['suave', 'reto'], botao_preenchimento: ['solido', 'contorno'], botao_caixa: ['alta', 'normal'],
      separador: ['linha', 'nenhum'], ritmo: ['alternado', 'contraste'], respiro: ['medio'], grade: ['centrada'], cantos: ['suaves', 'retos'],
      movimento: ['suave'], intensidade: ['baixa'], foto_tratamento: ['quente', 'natural'], foto_enquadramento: ['amplo', 'retrato'],
      elementos: [['molduras', 'linhas'], ['linhas', 'selos']],
      paleta: { claro: { fundo: '#F8F3E9', tinta: '#221A14', marca: '#5B1F24', acento: '#B48A3C', escuro: '#1D1612' }, escuro: { fundo: '#14110F', tinta: '#F1E9DC', marca: '#C79B52', acento: '#C79B52', escuro: '#0B0908' } }
    },
    proibido: { detalhe: ['mono'], botao_forma: ['chanfrado'], separador: ['diagonal', 'onda', 'sobreposicao'], elementos: ['diagonais', 'geometricas', 'grade'], movimento: ['escala', 'deslizar'], tipografia: ['anton_spacegrotesk', 'spacegrotesk_solo', 'plexmono_instrument', 'bricolage_figtree'] }
  },
  urbana: {
    nome: 'Identidade urbana', resumo: 'energia de rua: condensada em maiúsculas, contraste forte, diagonais, blocos de cor e movimento marcado',
    base: { odontologia: 0, barbearia: 3, pizzaria: 2 },
    sinais: ['street', 'urban', 'underground', 'black', 'hype', 'rock', 'skate', 'tattoo', 'bros', 'brothers', 'barber', 'burger', 'smash', 'delivery', 'house', 'squad', 'crew', 'city', 'mob'],
    padrao: {
      tipografia: ['anton_barlow', 'oswald_barlow', 'anton_spacegrotesk', 'bricolage_figtree'], detalhe: ['', 'mono'],
      primeira_dobra: ['letreiro', 'ponta', 'revista', 'colagem'], cabecalho: ['barra', 'transparente'], barra_celular: ['dupla', 'icones'],
      titulos: ['gigante', 'numerado'], botao_forma: ['reto', 'chanfrado'], botao_preenchimento: ['solido'], botao_caixa: ['alta'],
      separador: ['diagonal', 'nenhum'], ritmo: ['blocos', 'contraste'], respiro: ['compacto', 'medio'], grade: ['larga'], cantos: ['retos'],
      movimento: ['deslizar', 'escala'], intensidade: ['media'], foto_tratamento: ['contraste', 'pb'], foto_enquadramento: ['fechado', 'detalhe'],
      elementos: [['diagonais', 'numerais'], ['diagonais', 'textura']],
      paleta: { escuro: { fundo: '#111111', tinta: '#F4F1EA', marca: '#F2C230', acento: '#F05A3C', escuro: '#050505' }, colorido: { fundo: '#F2C230', tinta: '#111111', marca: '#111111', acento: '#D7263D', escuro: '#111111' } }
    },
    proibido: { detalhe: ['didone', 'serifa', 'manual'], separador: ['onda', 'curva'], elementos: ['organicas', 'molduras'], tipografia: ['cormorant_manrope', 'cormorant_dmsans', 'didone_newsreader', 'fraunces_figtree', 'fraunces_nunito', 'nunito_solo'] }
  },
  tecnologica: {
    nome: 'Design tecnológico', resumo: 'precisão: grotesca técnica, detalhes em monoespaçada, grade aparente, linhas finas e cor elétrica pontual',
    base: { odontologia: 2, barbearia: 0, pizzaria: 0 },
    sinais: ['tech', 'digital', 'scan', '3d', 'laser', 'invisalign', 'guiad', 'lab', 'labs', 'tecnolog', 'inova', 'futur', 'precis', 'robot'],
    padrao: {
      tipografia: ['spacegrotesk_solo', 'plexmono_instrument', 'jakarta_solo', 'anton_spacegrotesk'], detalhe: ['mono', ''],
      primeira_dobra: ['assimetrica', 'tipografica', 'dividida', 'panoramica'], cabecalho: ['flutuante', 'minimo', 'barra'], barra_celular: ['pilula', 'icones'],
      titulos: ['numerado', 'lateral'], botao_forma: ['reto', 'suave'], botao_preenchimento: ['solido', 'contorno'], botao_caixa: ['normal'],
      separador: ['linha', 'nenhum'], ritmo: ['contraste', 'continuo'], respiro: ['medio'], grade: ['assimetrica', 'larga'], cantos: ['retos', 'suaves'],
      movimento: ['revelar', 'deslizar'], intensidade: ['media'], foto_tratamento: ['frio', 'pb'], foto_enquadramento: ['detalhe', 'amplo'],
      elementos: [['grade', 'numerais'], ['linhas', 'geometricas']],
      paleta: { escuro: { fundo: '#0C1116', tinta: '#E8EEF3', marca: '#36D1C4', acento: '#7C8CFF', escuro: '#05080B' }, claro: { fundo: '#F5F7F9', tinta: '#0D141B', marca: '#0059FF', acento: '#00B3A4', escuro: '#0A1016' } }
    },
    proibido: { detalhe: ['manual', 'didone'], botao_forma: ['pilula'], separador: ['onda', 'curva'], elementos: ['organicas', 'textura', 'sublinhado', 'molduras', 'selos'], tipografia: ['youngserif_instrument', 'fraunces_figtree', 'fraunces_nunito', 'playfair_sourcesans', 'cormorant_manrope', 'cormorant_dmsans', 'didone_newsreader'] }
  },
  humanizada: {
    nome: 'Estética humanizada', resumo: 'acolhimento: cores quentes, letras arredondadas, formas suaves, gente nas fotos e linguagem próxima',
    base: { odontologia: 3, barbearia: 0, pizzaria: 2 },
    sinais: ['famil', 'crianc', 'kids', 'infantil', 'baby', 'bebe', 'cuidado', 'amor', 'bem estar', 'bem-estar', 'acolh', 'carinho', 'afeto', 'vida', 'mae', 'nonna', 'vovo', 'casa da'],
    padrao: {
      tipografia: ['fraunces_figtree', 'nunito_solo', 'fraunces_nunito', 'outfit_solo'], detalhe: ['', 'manual'],
      primeira_dobra: ['arco', 'dividida', 'cartao', 'colagem'], cabecalho: ['barra', 'flutuante'], barra_celular: ['pilula', 'botao'],
      titulos: ['sublinhado', 'simples', 'centralizado'], botao_forma: ['pilula'], botao_preenchimento: ['solido'], botao_caixa: ['normal'],
      separador: ['curva', 'onda'], ritmo: ['alternado', 'blocos'], respiro: ['medio'], grade: ['centrada'], cantos: ['redondos'],
      movimento: ['suave', 'escala'], intensidade: ['baixa'], foto_tratamento: ['quente', 'natural'], foto_enquadramento: ['retrato', 'fechado'],
      elementos: [['organicas', 'sublinhado'], ['organicas', 'selos']],
      paleta: { claro: { fundo: '#FFF8F1', tinta: '#2A1E17', marca: '#C8553D', acento: '#2E8B78', escuro: '#2A1E17' }, colorido: { fundo: '#FBE3D0', tinta: '#2A1A12', marca: '#B4452E', acento: '#1E7F6E', escuro: '#2A1A12' } }
    },
    proibido: { detalhe: ['mono', 'didone'], botao_forma: ['chanfrado', 'reto'], separador: ['diagonal'], elementos: ['grade', 'diagonais'], tipografia: ['anton_barlow', 'anton_spacegrotesk', 'oswald_barlow', 'plexmono_instrument', 'didone_manrope', 'didone_newsreader'] }
  },
  organica: {
    nome: 'Design orgânico', resumo: 'natureza: tons de terra e folha, formas orgânicas, texturas leves, serifa suave e ritmo calmo',
    base: { odontologia: 2, barbearia: 0, pizzaria: 1 },
    sinais: ['natural', 'bio', 'verde', 'flor', 'raiz', 'terra', 'holist', 'integrativ', 'organic', 'vegan', 'jardim', 'folha', 'botan', 'zen', 'equilibrio', 'leve'],
    padrao: {
      tipografia: ['cormorant_manrope', 'fraunces_figtree', 'fraunces_jakarta', 'nunito_solo'], detalhe: ['', 'serifa', 'manual'],
      primeira_dobra: ['arco', 'colagem', 'moldura', 'dividida'], cabecalho: ['barra', 'centralizado'], barra_celular: ['pilula', 'botao'],
      titulos: ['simples', 'centralizado', 'sublinhado'], botao_forma: ['pilula', 'suave'], botao_preenchimento: ['solido', 'contorno'], botao_caixa: ['normal'],
      separador: ['onda', 'curva'], ritmo: ['alternado', 'continuo'], respiro: ['amplo', 'medio'], grade: ['centrada', 'assimetrica'], cantos: ['redondos', 'suaves'],
      movimento: ['suave', 'revelar'], intensidade: ['baixa'], foto_tratamento: ['quente', 'suave'], foto_enquadramento: ['amplo', 'detalhe'],
      elementos: [['organicas', 'textura'], ['organicas', 'linhas']],
      paleta: { claro: { fundo: '#F3F1E8', tinta: '#1F261E', marca: '#4C6B4F', acento: '#B9734A', escuro: '#1C231C' }, colorido: { fundo: '#E3E7D3', tinta: '#1A2118', marca: '#3F5E43', acento: '#B5643B', escuro: '#1A2118' } }
    },
    proibido: { detalhe: ['mono'], botao_forma: ['chanfrado'], separador: ['diagonal'], elementos: ['grade', 'diagonais', 'geometricas'], movimento: ['escala'], tipografia: ['anton_barlow', 'anton_spacegrotesk', 'oswald_barlow', 'plexmono_instrument', 'spacegrotesk_solo'] }
  },
  industrial: {
    nome: 'Estilo industrial', resumo: 'matéria-prima à mostra: serifa grossa ou condensada, cinza de concreto, ferrugem, bordas pesadas e grade aparente',
    base: { odontologia: 0, barbearia: 3, pizzaria: 1 },
    sinais: ['garage', 'garagem', 'fabrica', 'factory', 'oficina', 'galpao', 'forge', 'steel', 'aco', 'ferro', 'metal', 'cervej', 'brew', 'chopp', 'workshop'],
    padrao: {
      tipografia: ['zilla_barlow', 'oswald_barlow', 'plexmono_instrument', 'anton_barlow'], detalhe: ['mono', ''],
      primeira_dobra: ['assimetrica', 'ponta', 'letreiro', 'revista'], cabecalho: ['barra', 'faixa_info'], barra_celular: ['dupla', 'icones'],
      titulos: ['numerado', 'gigante'], botao_forma: ['reto', 'chanfrado'], botao_preenchimento: ['solido', 'contorno'], botao_caixa: ['alta'],
      separador: ['linha', 'diagonal'], ritmo: ['contraste', 'blocos'], respiro: ['compacto', 'medio'], grade: ['larga'], cantos: ['retos'],
      movimento: ['deslizar', 'revelar'], intensidade: ['media'], foto_tratamento: ['contraste', 'pb'], foto_enquadramento: ['detalhe', 'fechado'],
      elementos: [['grade', 'numerais'], ['linhas', 'textura']],
      paleta: { escuro: { fundo: '#1A1A19', tinta: '#ECE8E1', marca: '#D9622B', acento: '#D9622B', escuro: '#0D0D0C' }, claro: { fundo: '#E9E7E3', tinta: '#1B1B1A', marca: '#B4471C', acento: '#3E4A52', escuro: '#1B1B1A' } }
    },
    proibido: { detalhe: ['didone', 'manual'], botao_forma: ['pilula'], separador: ['onda', 'curva'], elementos: ['organicas', 'sublinhado'], tipografia: ['cormorant_manrope', 'cormorant_dmsans', 'didone_manrope', 'didone_newsreader', 'fraunces_figtree', 'fraunces_nunito', 'nunito_solo'] }
  },
  artesanal: {
    nome: 'Identidade artesanal', resumo: 'feito à mão: serifa gorducha, papel, carimbos, sublinhado à mão, tons de forno, farinha e oliva',
    base: { odontologia: 0, barbearia: 2, pizzaria: 3 },
    sinais: ['artesan', 'lenha', 'forno', 'caseir', 'nonna', 'mamma', 'fermenta', 'napolitan', 'rustic', 'vovo', 'emporio', 'feito a mao', 'tradicional', 'quintal', 'roca', 'sitio'],
    padrao: {
      tipografia: ['youngserif_instrument', 'zilla_sourcesans', 'fraunces_jakarta', 'fraunces_nunito'], detalhe: ['', 'manual'],
      primeira_dobra: ['colagem', 'moldura', 'arco', 'dividida'], cabecalho: ['barra', 'centralizado'], barra_celular: ['dupla', 'botao'],
      titulos: ['sublinhado', 'centralizado', 'simples'], botao_forma: ['suave', 'pilula'], botao_preenchimento: ['solido'], botao_caixa: ['normal'],
      separador: ['onda', 'linha'], ritmo: ['alternado', 'blocos'], respiro: ['medio'], grade: ['centrada'], cantos: ['suaves'],
      movimento: ['suave', 'escala'], intensidade: ['baixa'], foto_tratamento: ['quente', 'natural'], foto_enquadramento: ['detalhe', 'fechado'],
      elementos: [['textura', 'selos'], ['sublinhado', 'molduras']],
      paleta: { claro: { fundo: '#F7EFE2', tinta: '#2A1E16', marca: '#A3401E', acento: '#5E7136', escuro: '#2A1E16' }, colorido: { fundo: '#F0D9B5', tinta: '#2A1A10', marca: '#9A3B1A', acento: '#4F6B2E', escuro: '#2A1A10' } }
    },
    proibido: { detalhe: ['mono'], botao_forma: ['chanfrado'], separador: ['diagonal'], elementos: ['grade', 'geometricas', 'diagonais'], tipografia: ['plexmono_instrument', 'spacegrotesk_solo', 'anton_spacegrotesk', 'jakarta_solo'] }
  },
  imersiva: {
    nome: 'Design imersivo', resumo: 'a foto manda: imagens de ponta a ponta, fundo escuro, texto curto sobre a imagem e revelação ao rolar',
    base: { odontologia: 1, barbearia: 2, pizzaria: 1 },
    sinais: ['lounge', 'night', 'noite', 'experience', 'experiencia', 'club', 'bar', 'sensa', 'universo', 'mundo'],
    padrao: {
      tipografia: ['instrument_solo', 'dmsans_solo', 'anton_barlow', 'didone_manrope'], detalhe: ['', 'serifa'],
      primeira_dobra: ['ponta', 'cartao', 'revista', 'letreiro'], cabecalho: ['transparente', 'minimo'], barra_celular: ['pilula', 'botao'],
      titulos: ['gigante', 'lateral'], botao_forma: ['pilula', 'reto'], botao_preenchimento: ['solido', 'contorno'], botao_caixa: ['normal', 'alta'],
      separador: ['sobreposicao', 'nenhum'], ritmo: ['contraste'], respiro: ['amplo'], grade: ['larga'], cantos: ['retos', 'suaves'],
      movimento: ['revelar', 'escala'], intensidade: ['media'], foto_tratamento: ['contraste', 'natural'], foto_enquadramento: ['amplo'],
      elementos: [['linhas'], ['numerais']],
      paleta: { escuro: { fundo: '#0E0F11', tinta: '#F1F1EF', marca: '#E8E2D6', acento: '#D4A15A', escuro: '#060708' } }
    },
    proibido: { detalhe: ['manual'], separador: ['onda'], elementos: ['textura', 'selos', 'sublinhado', 'organicas'], tipografia: ['youngserif_instrument', 'fraunces_nunito', 'nunito_solo'] }
  },
  fotografica: {
    nome: 'Composição fotográfica', resumo: 'as fotos reais em primeiro plano: grades de imagem, legendas, tipografia neutra e cor discreta',
    base: { odontologia: 1, barbearia: 1, pizzaria: 2 },
    sinais: ['foto', 'studio', 'galeria', 'arte', 'atelie', 'view', 'vista'],
    padrao: {
      tipografia: ['instrument_solo', 'dmsans_solo', 'newsreader_instrument', 'cormorant_dmsans'], detalhe: ['serifa', ''],
      primeira_dobra: ['colagem', 'panoramica', 'ponta', 'assimetrica'], cabecalho: ['barra', 'minimo'], barra_celular: ['botao', 'dupla'],
      titulos: ['lateral', 'simples'], botao_forma: ['reto', 'suave'], botao_preenchimento: ['solido', 'sublinhado'], botao_caixa: ['normal'],
      separador: ['nenhum'], ritmo: ['continuo', 'alternado'], respiro: ['medio'], grade: ['larga', 'assimetrica'], cantos: ['retos'],
      movimento: ['revelar', 'suave'], intensidade: ['baixa'], foto_tratamento: ['natural'], foto_enquadramento: ['amplo', 'detalhe'],
      elementos: [['molduras', 'linhas'], ['linhas']],
      paleta: { claro: { fundo: '#F5F4F1', tinta: '#161616', marca: '#2F2F2F', acento: '#8A6E4B', escuro: '#151515' } }
    },
    proibido: { detalhe: ['manual'], separador: ['onda', 'diagonal', 'curva'], elementos: ['organicas', 'textura', 'diagonais', 'selos'], movimento: ['escala'], ritmo: ['blocos'], tipografia: ['anton_spacegrotesk', 'youngserif_instrument', 'nunito_solo'] }
  },
  institucional: {
    nome: 'Estética institucional premium', resumo: 'confiança e organização: grade estruturada, informação clara (horários, endereço, equipe), cores sóbrias e acabamento cuidadoso',
    base: { odontologia: 3, barbearia: 0, pizzaria: 0 },
    sinais: ['instituto', 'centro', 'integrad', 'rede', 'grupo', 'associados', 'especialidades', 'multi', 'policlinica', 'unidade', 'corporat'],
    padrao: {
      tipografia: ['jakarta_solo', 'dmserif_dmsans', 'zilla_sourcesans', 'manrope_solo'], detalhe: ['', 'serifa'],
      primeira_dobra: ['assimetrica', 'dividida', 'panoramica', 'moldura'], cabecalho: ['faixa_info', 'barra'], barra_celular: ['dupla', 'botao'],
      titulos: ['simples', 'lateral', 'numerado'], botao_forma: ['suave', 'reto'], botao_preenchimento: ['solido'], botao_caixa: ['normal'],
      separador: ['linha', 'nenhum'], ritmo: ['alternado', 'contraste'], respiro: ['medio'], grade: ['centrada', 'larga'], cantos: ['suaves'],
      movimento: ['suave'], intensidade: ['baixa'], foto_tratamento: ['natural', 'frio'], foto_enquadramento: ['amplo', 'fechado'],
      elementos: [['linhas', 'selos'], ['grade', 'linhas']],
      paleta: { claro: { fundo: '#F6F8FA', tinta: '#101C2A', marca: '#14406E', acento: '#1E8C93', escuro: '#0C1724' } }
    },
    proibido: { detalhe: ['manual', 'didone'], botao_forma: ['chanfrado'], separador: ['onda', 'diagonal'], elementos: ['textura', 'organicas', 'diagonais', 'sublinhado'], movimento: ['escala'], tipografia: ['anton_barlow', 'anton_spacegrotesk', 'oswald_barlow', 'youngserif_instrument', 'bricolage_figtree'] }
  }
};

/**
 * Os desenhos de seção que mais combinam com cada direção (em ordem): a reserva quando a IA não pede um desenho, pede
 * um que a empresa não comporta ou quando a comparação pede outro. A IA pode escolher qualquer desenho da família.
 */
const PREFERE = {
  luxo: { oferta: ['indice', 'lista', 'destaque', 'carrossel'], sobre: ['manifesto', 'faixa', 'tipografico'], processo: ['numerado', 'linha_tempo'], equipe: ['lista', 'retratos'], galeria: ['mosaico', 'tira'], convite: ['tipografico', 'dividido', 'cartao'], duvidas: ['indice', 'acordeao'], local: ['dividido', 'compacta'], final: ['cartao', 'foto', 'tipografico'], rodape: ['gigante', 'escuro'] },
  minimalista: { oferta: ['lista', 'tabela', 'indice'], sobre: ['tipografico', 'lado', 'valores'], processo: ['numerado', 'linha_tempo'], equipe: ['lista', 'placas'], galeria: ['grade', 'tira'], convite: ['cartao', 'tipografico'], duvidas: ['acordeao', 'colunas'], local: ['compacta', 'dividido'], final: ['tipografico', 'faixa_cor'], rodape: ['claro', 'colunas'] },
  editorial: { oferta: ['indice', 'lista', 'mosaico'], sobre: ['manifesto', 'colagem', 'faixa'], processo: ['numerado', 'linha_tempo'], equipe: ['lista', 'retratos'], galeria: ['mosaico', 'tira'], convite: ['tipografico', 'dividido'], duvidas: ['indice', 'colunas'], local: ['dividido', 'ponta'], final: ['tipografico', 'dividido', 'foto'], rodape: ['gigante', 'colunas'] },
  moderna: { oferta: ['cartoes', 'carrossel', 'abas', 'mosaico'], sobre: ['lado', 'faixa', 'colagem'], processo: ['cartoes', 'faixa'], equipe: ['placas', 'horizontais'], galeria: ['carrossel', 'grade'], convite: ['dividido', 'destaque', 'cartao'], duvidas: ['acordeao', 'cartoes'], local: ['cartao', 'dividido'], final: ['dividido', 'foto', 'faixa_cor'], rodape: ['escuro', 'colunas'] },
  classica: { oferta: ['lista', 'destaque', 'tabela'], sobre: ['lado', 'valores', 'manifesto'], processo: ['numerado', 'linha_tempo'], equipe: ['placas', 'lista'], galeria: ['grade', 'mosaico'], convite: ['destaque', 'cartao'], duvidas: ['acordeao', 'colunas'], local: ['dividido', 'cartao'], final: ['foto', 'cartao'], rodape: ['colunas', 'escuro'] },
  urbana: { oferta: ['mosaico', 'carrossel', 'tabela'], sobre: ['colagem', 'tipografico', 'faixa'], processo: ['faixa', 'cartoes'], equipe: ['retratos', 'horizontais'], galeria: ['tira', 'mosaico'], convite: ['tipografico', 'dividido'], duvidas: ['cartoes', 'colunas'], local: ['ponta', 'compacta'], final: ['faixa_cor', 'tipografico', 'foto'], rodape: ['gigante', 'escuro'] },
  tecnologica: { oferta: ['tabela', 'abas', 'cartoes'], sobre: ['valores', 'lado', 'tipografico'], processo: ['linha_tempo', 'numerado', 'cartoes'], equipe: ['horizontais', 'placas'], galeria: ['grade', 'carrossel'], convite: ['dividido', 'cartao'], duvidas: ['indice', 'colunas'], local: ['compacta', 'dividido'], final: ['faixa_cor', 'dividido'], rodape: ['colunas', 'escuro'] },
  humanizada: { oferta: ['cartoes', 'carrossel', 'destaque'], sobre: ['lado', 'colagem', 'faixa'], processo: ['cartoes', 'linha_tempo'], equipe: ['retratos', 'placas'], galeria: ['carrossel', 'mosaico'], convite: ['cartao', 'destaque'], duvidas: ['cartoes', 'acordeao'], local: ['cartao', 'dividido'], final: ['cartao', 'foto'], rodape: ['claro', 'escuro'] },
  organica: { oferta: ['cartoes', 'mosaico', 'carrossel'], sobre: ['colagem', 'lado', 'faixa'], processo: ['cartoes', 'linha_tempo'], equipe: ['retratos', 'horizontais'], galeria: ['mosaico', 'carrossel'], convite: ['cartao', 'dividido'], duvidas: ['acordeao', 'cartoes'], local: ['cartao', 'ponta'], final: ['foto', 'cartao'], rodape: ['claro', 'colunas'] },
  industrial: { oferta: ['tabela', 'mosaico', 'lista'], sobre: ['tipografico', 'faixa', 'valores'], processo: ['numerado', 'faixa'], equipe: ['horizontais', 'lista'], galeria: ['tira', 'grade'], convite: ['tipografico', 'destaque'], duvidas: ['colunas', 'indice'], local: ['ponta', 'compacta'], final: ['faixa_cor', 'foto'], rodape: ['gigante', 'escuro'] },
  artesanal: { oferta: ['lista', 'cartoes', 'destaque'], sobre: ['colagem', 'lado', 'manifesto'], processo: ['linha_tempo', 'numerado'], equipe: ['placas', 'retratos'], galeria: ['mosaico', 'tira'], convite: ['cartao', 'destaque'], duvidas: ['acordeao', 'cartoes'], local: ['cartao', 'dividido'], final: ['foto', 'cartao'], rodape: ['colunas', 'claro'] },
  imersiva: { oferta: ['carrossel', 'mosaico', 'indice'], sobre: ['faixa', 'colagem', 'manifesto'], processo: ['faixa', 'cartoes'], equipe: ['retratos', 'horizontais'], galeria: ['tira', 'carrossel', 'mosaico'], convite: ['dividido', 'destaque'], duvidas: ['acordeao', 'indice'], local: ['ponta', 'cartao'], final: ['foto', 'cartao'], rodape: ['escuro', 'gigante'] },
  fotografica: { oferta: ['mosaico', 'carrossel', 'cartoes'], sobre: ['faixa', 'lado', 'colagem'], processo: ['cartoes', 'faixa'], equipe: ['retratos', 'horizontais'], galeria: ['mosaico', 'tira', 'grade'], convite: ['dividido', 'cartao'], duvidas: ['colunas', 'acordeao'], local: ['ponta', 'dividido'], final: ['foto', 'dividido'], rodape: ['claro', 'gigante'] },
  institucional: { oferta: ['abas', 'cartoes', 'tabela', 'destaque'], sobre: ['valores', 'lado', 'faixa'], processo: ['numerado', 'cartoes'], equipe: ['placas', 'lista'], galeria: ['grade', 'carrossel'], convite: ['destaque', 'dividido'], duvidas: ['colunas', 'acordeao'], local: ['dividido', 'cartao'], final: ['dividido', 'faixa_cor'], rodape: ['colunas', 'escuro'] }
};

/** A escolha da lista que combina com a direção (o padrão quando o pedido não combina). */
function permitido(direcao, campo, valor) {
  const d = DIRECOES[direcao];
  if (!d) return true;
  return !((d.proibido[campo] || []).includes(valor));
}

/**
 * A jornada de cada direção: a ordem das famílias de seção depois da primeira dobra (o argumento comercial de cada uma).
 * É a ordem do plano quando a IA não manda plano (sem IA) e a posição das seções que o plano da IA não citou; a IA vê o
 * porquê no catálogo e monta a ordem dela pela empresa. A oferta fica sempre entre as 3 primeiras e o convite nunca
 * logo antes do final.
 */
const NARRATIVA = {
  luxo: { ordem: ['sobre', 'oferta', 'galeria', 'equipe', 'convite', 'processo', 'duvidas', 'local', 'final'], porque: 'a experiência antes da lista: o lugar, a oferta e o ambiente' },
  minimalista: { ordem: ['oferta', 'sobre', 'convite', 'processo', 'equipe', 'galeria', 'duvidas', 'local', 'final'], porque: 'direto ao ponto: o que faz, quem é e como agendar' },
  editorial: { ordem: ['sobre', 'equipe', 'oferta', 'processo', 'galeria', 'duvidas', 'convite', 'local', 'final'], porque: 'a história primeiro: o lugar e as pessoas, depois a oferta' },
  moderna: { ordem: ['oferta', 'processo', 'convite', 'sobre', 'equipe', 'galeria', 'duvidas', 'local', 'final'], porque: 'a oferta e o convite logo no começo, o resto depois' },
  classica: { ordem: ['oferta', 'equipe', 'sobre', 'processo', 'galeria', 'convite', 'duvidas', 'local', 'final'], porque: 'confiança: a oferta, quem atende e a trajetória' },
  urbana: { ordem: ['oferta', 'convite', 'galeria', 'sobre', 'processo', 'equipe', 'local', 'duvidas', 'final'], porque: 'rápida: a oferta, o convite e o ambiente' },
  tecnologica: { ordem: ['oferta', 'galeria', 'processo', 'sobre', 'equipe', 'convite', 'duvidas', 'local', 'final'], porque: 'precisão: a oferta, a estrutura e como funciona' },
  humanizada: { ordem: ['processo', 'oferta', 'equipe', 'sobre', 'convite', 'galeria', 'duvidas', 'local', 'final'], porque: 'o cliente primeiro: cada momento dele, a oferta e quem cuida' },
  organica: { ordem: ['sobre', 'processo', 'oferta', 'galeria', 'equipe', 'convite', 'duvidas', 'local', 'final'], porque: 'o lugar e o cuidado: o espaço, cada momento e a oferta' },
  industrial: { ordem: ['oferta', 'galeria', 'equipe', 'convite', 'sobre', 'processo', 'local', 'duvidas', 'final'], porque: 'o essencial e a estrutura: a oferta, o ambiente e a equipe' },
  artesanal: { ordem: ['sobre', 'oferta', 'processo', 'convite', 'equipe', 'galeria', 'duvidas', 'local', 'final'], porque: 'o cuidado feito à mão: o lugar, a oferta e como é cada atendimento' },
  imersiva: { ordem: ['sobre', 'galeria', 'oferta', 'equipe', 'processo', 'convite', 'local', 'duvidas', 'final'], porque: 'o ambiente em primeiro plano: o lugar, as fotos e a oferta' },
  fotografica: { ordem: ['galeria', 'oferta', 'sobre', 'equipe', 'processo', 'convite', 'local', 'duvidas', 'final'], porque: 'as fotos contam a história: o ambiente, a oferta e o lugar' },
  institucional: { ordem: ['oferta', 'equipe', 'galeria', 'sobre', 'duvidas', 'processo', 'convite', 'local', 'final'], porque: 'credenciais: a oferta organizada, a equipe e a estrutura' }
};

/** O resumo das direções para as instruções da IA (com a jornada de cada uma). */
function catalogoParaIA() {
  return Object.entries(DIRECOES).map(([id, d]) => `- ${id} (${d.nome}): ${d.resumo}. Jornada: ${NARRATIVA[id].porque}`).join('\n');
}

module.exports = { OPCOES, NOMES_DOBRA, NOMES_DESENHO, DESENHOS, DIRECOES, PREFERE, NARRATIVA, permitido, catalogoParaIA };
