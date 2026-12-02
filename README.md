# Prospecção de Sites

Site particular para encontrar empresas **sem site** no Google Maps, reunir tudo sobre elas e oferecer a criação de um site. Se você ligar, ele também manda a **primeira mensagem pelo WhatsApp sozinho**, com limites para proteger o número.

Nichos: **Odontologia** (dentista, clínica odontológica), **Pizzaria** e **Lanchonete** (lanchonete, hamburgueria).

## O que ele faz

- **Busca no Google Maps** pela API oficial, cidade por cidade (ou bairro por bairro), e guarda só quem **não tem site próprio**:
  - sem site nenhum;
  - só Instagram, Facebook, WhatsApp ou link na bio;
  - só perfil em plataforma (iFood, Anota AI, Goomer, Doctoralia...).
- **Ficha completa de cada empresa**, com tudo que o Google informa:
  - até **10 fotos** (com ampliação) e até **5 avaliações** com texto, ótimas como depoimentos;
  - telefone (marca se é celular), link do WhatsApp, Instagram (quando é o link cadastrado; se não, um atalho para procurar);
  - endereço completo, bairro, CEP, coordenadas, link do Google Maps;
  - nota, número de avaliações, categoria, faixa de preço e descrição;
  - horário de funcionamento;
  - serviços (delivery, retirada, comer no local, reservas...), formas de pagamento, estacionamento e acessibilidade.
- **Prioridade** de 0 a 100 para cada empresa: sem site, celular, nota alta, muitas avaliações e fotos sobem a nota.
- **Filtros** por nicho, estado, cidade, situação do site, nota (alta ou baixa), reclamações, status, "só celular" e "só com fotos".
- **Atalho "Sem site + nota baixa + reclamações"**: mostra quem não tem site, tem nota até 4,3 e avaliações reclamando (atendimento, demora, comida fria...). As reclamações ficam destacadas em vermelho na ficha e vão para a planilha.
- **Instagram encontrado por você**: na ficha, cole o @perfil ou o link (o código `?igsh=` é removido). Ele aparece no cartão, na busca e na planilha, e não é apagado quando você atualiza os dados do Google.
- **Status e anotações**: Nova, Mensagem enviada, Respondeu, Negociando, Virou cliente, Não quer contato, Número sem WhatsApp e Descartada.
- **Exportar planilha** (CSV, abre no Excel e no Google Planilhas) com todas as informações.
- **Fotos e dados para o site**: na ficha, **Baixar fotos e dados para o site (.zip)** baixa todas as fotos em 1600 px e a ficha em texto (endereço, CEP, coordenadas, horário, link do Maps, Place ID). **Copiar dados** copia só a ficha, para colar numa conversa.
- **Atualizar dados do Google** de uma empresa quando quiser (nota, fotos e avaliações novas), sem perder suas anotações.
- **WhatsApp automático** (opcional, conectado por QR Code): envia a primeira mensagem para as empresas sem site, uma por vez, com limites, em texto, em áudio (gravado com a sua voz ou com a voz do computador), ou nos dois. Quem responde aparece para você assumir a conversa. Veja abaixo.
- O botão **WhatsApp** de cada empresa abre a conversa para você escrever do seu jeito (e tira a empresa do envio automático).

## Publicar no Railway (cerca de 10 minutos)

1. No Railway, abra o seu projeto e clique em **New → GitHub Repo → SAAS-PARA-EMPRESAS**. O Railway detecta o `Dockerfile`.
2. No serviço criado: **Volumes → Add Volume**, com Mount Path `/data`. As empresas, as fotos e a conexão do WhatsApp ficam guardadas ali.
3. Em **Variables**, adicione:

   | Variável | O que colocar |
   |---|---|
   | `ADMIN_PASSWORD` | Uma senha forte, com pelo menos 8 caracteres. É a senha para entrar no site. |
   | `GOOGLE_PLACES_API_KEY` | Sua chave do Google. Pode ser **a mesma chave do Clinova Prospecção**. |
   | `NODE_ENV` | `production` |

4. Em **Settings → Networking → Generate Domain**, gere um endereço.
5. Abra o endereço, entre com a senha, vá em **Buscar no Google** e comece.

## Chave do Google (Places API)

Se você já tem a chave do Clinova, use a mesma. Para criar uma nova:

1. Em <https://console.cloud.google.com/>, crie um projeto e **ative o faturamento** (o Google exige cartão, mas tem uma cota gratuita mensal).
2. Em **APIs e serviços → Biblioteca**, ative a **Places API (New)**.
3. Em **APIs e serviços → Credenciais → Criar credenciais → Chave de API**.
4. Na chave, em **Restrições de API**, escolha **Places API (New)**.
5. Recomendado: em **Faturamento → Orçamentos e alertas**, crie um alerta de gasto (ex.: R$ 50/mês).

### Custo

- Como o sistema pede **todos** os dados (fotos, avaliações, horário, serviços), cada consulta de busca entra na faixa mais completa da *Text Search* (Enterprise + Atmosphere). Cada consulta traz até 20 empresas.
- As fotos são cobradas à parte (*Place Photos*), **só quando você abre** a lista ou a ficha, e ficam guardadas por 30 dias para não pagar de novo.
- O sistema não repete uma busca feita nos últimos 30 dias e para no limite de consultas que você escolher em cada rodada.
- Confira os preços atuais e a cota gratuita na página de preços do Google Maps Platform.

## WhatsApp automático

> ⚠️ **Use um chip só para prospecção**, e não o WhatsApp que você usa com clientes. Mandar mensagem automática para quem não tem seu número salvo vai contra os termos de uso do WhatsApp. Os limites diminuem, mas não eliminam, o risco de o número ser bloqueado. Com um chip novo, fique em até 10 mensagens por hora e 30 por dia nas primeiras semanas.

### Como ligar

1. Aba **WhatsApp automático → Conectar WhatsApp**.
2. No celular do chip de prospecção: **⋮ Mais opções** (Android) ou **Configurações** (iPhone) → **Aparelhos conectados → Conectar um aparelho**, e leia o QR Code.
3. Em **Mensagens**, preencha **Seu nome** e confira o texto de cada nicho. **Ver como fica** mostra a mensagem pronta, com a próxima empresa da fila.
4. Escolha **quantas mensagens enviar** (máximo por hora e por dia) e confira as **Regras do envio**: horário, dias da semana, nichos, estados e cidades.
5. Clique em **Ligar envio automático**.

A sessão fica salva no volume `/data`: depois de ler o QR uma vez, o site reconecta sozinho quando reinicia. Rode **uma cópia só** do serviço no Railway, senão as duas enviam.

### Quem recebe

- Só empresas com status **Nova**, com **celular** e, por padrão, **sem site próprio**, começando pela **prioridade mais alta**.
- Ficam de fora:
  - empresas com **anotações** suas (você já está cuidando delas);
  - as marcadas com **Não enviar mensagem automática** (na ficha, ou com **Tirar da fila**);
  - as que você abriu no WhatsApp pelo sistema;
  - as que já receberam mensagem deste número, **inclusive as que você mandou pelo celular**;
  - as fechadas no Google.

### Quantas mensagens

Em **Envio automático → Quantas mensagens enviar**, você escolhe:
- o **máximo por hora**, de 1 a 60 (padrão 10);
- o **máximo por dia**, de 1 a 500 (padrão 30).

As mensagens da hora saem **espalhadas**: com 10 por hora, sai cerca de 1 a cada 6 minutos, com intervalos que variam um pouco. A tela mostra esse ritmo e quantas mensagens cabem no seu horário de envio. Também avisa quando você passa do recomendado para chip novo.

Proteção fixa: no mínimo **1 minuto entre uma mensagem e outra**. O envio só acontece no horário e nos dias escolhidos (padrão: seg. a sex., 9h às 18h, horário de Brasília).

### Proteções

- Antes de enviar, confere se o número tem WhatsApp. Se não tiver, a empresa vira **Número sem WhatsApp**.
- Mostra "digitando..." por alguns segundos antes de cada mensagem.
- Cada nicho tem 2 versões da mensagem, sorteadas a cada envio, para os textos não saírem idênticos.
- **Quem responde sai da fila** e aparece em **Respostas recebidas** (e com um número verde na aba). Responda pelo celular do chip.
- **Quem recusa ou pede para parar** ("não tenho interesse", "já temos site", "pare", "me tire da lista"...) vira **Não quer contato** e nunca mais recebe.
- 3 erros seguidos pausam o envio sozinho. Desconectar o WhatsApp também pausa.
- Sem o seu nome preenchido, o envio não começa (a mensagem sairia "Aqui é , da GBL").

### Mensagens

Variáveis:
- `{saudacao}`: Bom dia, Boa tarde ou Boa noite, pela hora de Brasília;
- `{seunome}`: o seu nome;
- `{nome}`: o nome da empresa, sem o "slogan" que algumas põem no nome do Google;
- `{cidade}`: a cidade da empresa;
- `{elogio}`: "Parabéns pela nota 4,9 no Google, com 87 avaliações!" quando a nota é 4,5 ou mais; com nota baixa, fica vazio.

Para variar, escreva versões separadas por uma linha com `---`. Uma variável escrita errado (ex.: `{nomee}`) é recusada ao salvar, para não sair com chaves para o cliente.

As mensagens padrão **pedem permissão para montar a prévia**, em vez de dizer que ela já está pronta: no envio automático, a prévia ainda não existe para cada empresa. Monte a prévia de quem responder "pode mandar".

### Áudio

Em **Envio automático → Como enviar a primeira mensagem**, escolha o formato:
- **Só texto:** a mensagem de texto do nicho, como sempre.
- **Texto curto e depois áudio** (o melhor com a sua gravação): um texto curto, com o nome da empresa e o aviso de "não quero receber", e, alguns segundos depois, o **áudio**.
- **Só áudio:** só o áudio. Se o áudio falhar, a empresa volta para a fila (3 falhas seguidas pausam o envio).

O áudio sai como os gravados na hora no WhatsApp (com "gravando áudio..." antes e a onda do som). Cada envio conta como **uma** empresa nos limites por hora e por dia.

No card **Áudio**, escolha **de onde vem o áudio**: a sua gravação (recomendado) ou a voz do computador.

#### Com a sua voz (recomendado)

Você grava uma vez e o robô manda a sua gravação para todas as empresas. A voz de verdade passa mais confiança, não depende do Google e não tem custo. Como a gravação é a mesma para todos, **não fale o nome da empresa**: ele vai no texto curto, logo antes do áudio.

1. Abra **Roteiro sugerido para gravar** e leia com calma (uns 30 segundos). Adapte do seu jeito.
2. Em **Gravação geral**, clique em **● Gravar**, permita o microfone, fale e clique em **■ Parar**. Ouça e clique em **Salvar gravação** (ou **Gravar de novo**).
   - Prefere gravar no celular? Grave no gravador do celular (ou mande um áudio para você mesmo no WhatsApp e baixe), e use **Enviar arquivo de áudio** (mp3, m4a, ogg, opus, wav...).
3. Grave **2 ou 3 versões**: o robô sorteia uma a cada envio, para não mandar sempre o mesmo arquivo.
4. Se quiser, em **Gravação diferente para um nicho**, grave uma versão só para odontologia, pizzaria ou lanchonete. Sem ela, o nicho usa a geral.
5. Use **Enviar teste** para receber no seu WhatsApp antes de ligar o envio.

O sistema converte a gravação para o formato dos áudios do WhatsApp, tira o silêncio do começo e do fim e acerta o volume. Cada gravação pode ter de 2 segundos a 2 minutos; o ideal é de 20 a 40 segundos. Sem a gravação, os formatos com áudio não ligam.

#### Com a voz do computador (alternativa)

A voz do Google fala um texto diferente para cada empresa, com o nome dela.

**Para ligar a voz (uma vez só):**
1. Em <https://console.cloud.google.com/>, no **mesmo projeto** da busca, vá em **APIs e serviços → Biblioteca** e ative a **Cloud Text-to-Speech API**.
2. Em **APIs e serviços → Credenciais**, edite a sua chave e, em **Restrições de API**, marque também a **Cloud Text-to-Speech API**.
3. Pronto: a chave da busca (`GOOGLE_PLACES_API_KEY`) serve para a voz. Se preferir outra chave, use a variável `GOOGLE_TTS_API_KEY`.

**No card Áudio, com "Voz do computador" escolhida:**
- escolha a **voz** (as "Chirp 3 HD" são as mais naturais) e a **velocidade**;
- ajuste **o que o áudio fala** em cada nicho, com as mesmas variáveis das mensagens. Escreva do jeito que se fala, sem emoji e sem link; nomes em MAIÚSCULAS são falados normalmente;
- use **▶ Ouvir exemplo** para escutar com a próxima empresa da fila;
- use **Enviar teste** para receber no seu próprio WhatsApp, antes de ligar o envio.

Se a voz falhar no formato "Texto curto e depois áudio", vai a mensagem de texto completa.

**Custo:** cada áudio tem cerca de 500 letras. O Google tem uma cota grátis por mês para a voz; confira os valores atuais na página de preços da Cloud Text-to-Speech. Cada áudio fica guardado por 30 dias: ouvir o exemplo de novo ou tentar de novo não paga outra vez.

A voz é sintética: ela fala por você, mas não é a sua voz. As regras do WhatsApp para mensagens automáticas são as mesmas do envio de texto.

## Dicas de busca

- Cada busca do Google traz no máximo 60 empresas. Em cidades grandes, acrescente bairros: `Centro, Joinville`, `América, Joinville`...
- Para buscar num estado inteiro, escolha o estado e o tamanho mínimo das cidades e clique em **Adicionar as cidades do estado**. Também dá para escrever só a sigla (`SC`) numa linha.
- "São Paulo" sozinho é a **cidade**. Para o estado, use `SP`.

## Fotos e avaliações no site do cliente

As fotos e avaliações vêm do Google Maps e pertencem a quem as publicou. Use-as para **conhecer a empresa e montar a prévia**. No site final, use fotos que o próprio cliente enviar (ou que ele autorize) e confirme com ele os depoimentos.

## Rodar no computador (opcional)

Precisa do Node 22 e, para as gravações de áudio, do **ffmpeg** (no Railway ele já vem instalado pelo Dockerfile).

```bash
npm install
```

```bash
ADMIN_PASSWORD=sua-senha-aqui GOOGLE_PLACES_API_KEY=sua-chave npm start
```

Abra <http://localhost:3000>.

## Testes

```bash
npm test
```

O teste usa um Google, uma voz do Google e um WhatsApp **simulados** (e o ffmpeg de verdade, para as gravações): não precisa de internet, não gasta cota e não envia mensagem de verdade. No teste do envio automático, o tempo corre 600 vezes mais rápido (1 hora = 6 segundos), para conferir os limites.

## Variáveis opcionais

| Variável | Para quê |
|---|---|
| `DATA_DIR` | Pasta dos dados (no Docker já é `/data`). |
| `SESSION_SECRET` | Segredo das sessões. Sem ele, o segredo é derivado da senha, e trocar a senha desconecta todo mundo. |
| `GOOGLE_TTS_API_KEY` | Chave do Google só para a voz dos áudios. Sem ela, usa a `GOOGLE_PLACES_API_KEY`. |

População por município: IBGE, Censo 2022 (dados do pacote `municipios-br`, licença CC0 — domínio público; veja `src/data/LICENSE-municipios-br.txt`).

## Sites dos clientes

Cada site fica em `sites/<cliente>/`, com o próprio README. Primeiro: [`sites/vamos-sorrir`](sites/vamos-sorrir/README.md).
