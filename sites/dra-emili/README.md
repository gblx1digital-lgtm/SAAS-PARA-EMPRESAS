# Site — Lepper Odontologia (Dra. Emili Lopes, cirurgiã-dentista, Porto Alegre/RS)

Site de uma página (mais a política de privacidade) para transformar visitas em pedidos de avaliação pelo WhatsApp, com destaque para **facetas em resina** e **clareamento**, e com todos os atendimentos que ela faz (alinhadores invisíveis, urgências, restaurações, canal, extrações, adultos e crianças), dentro das regras de publicidade odontológica.

Dados e fotos vieram da ficha dela no sistema de prospecção (perfil do Google "Dentista Emili Lopes", fotos publicadas por ela) e da arte "Procedimentos que realizo" do Instagram @lepper.odontologia.

Usa o mesmo motor do site da Vamos Sorrir (`sites/vamos-sorrir`), sem textos fixos de clínica:
- nome, cores do logo e textos como "a clínica" ou "o consultório" vêm do `conteudo.json` (`marca`, `textos`, `rodapeTexto`);
- cores do site no começo de `src/styles.css` (vinho do logo dela, nude e grafite).

## O que tem

- **Topo:** título com a busca que a paciente faz ("Facetas em resina e clareamento dental em Porto Alegre"), aviso "Aberto agora", botões de WhatsApp e ligar, nota 5,0 do Google, foto do consultório com vista para a cidade.
- **Agendar é simples:** 3 passos.
- **Do que você precisa?** Cartões (facetas em resina, clareamento, alinhadores invisíveis, urgências, restaurações/canal/extrações, adultos e crianças) que abrem o WhatsApp com a mensagem pronta.
- **Sobre a Dra. Emili**, **avaliações do Google**, **resultados** (galeria com ampliação), **localização** com rota no Maps e no Waze, **perguntas frequentes** (sem preço, como o CFO exige) e **formulário** que monta a mensagem de agendamento.
- Celular com barra fixa de WhatsApp e Ligar; logo em vetor no estilo do dela (dente formando o L de LEPPER); SEO local; LGPD; cabeçalhos de segurança.

## Fotos

Na pasta `fotos/`: `consultorio.jpg` (topo), `sorriso.jpg`, `planejamento.jpg`, `atendendo.jpg` (recorte da arte do Instagram, só a parte de cima), `clareamento.jpg` e `resultado-1.jpg` a `resultado-4.jpg`. A foto com três etapas de um mesmo tratamento ficou de fora: o CFO não permite mostrar o "durante".

## Antes de sair da prévia

1. Número do **CRO/RS** da dentista (o build se recusa a gerar a versão final sem ele).
2. Arquivo oficial do logo (hoje o logo é redesenhado em vetor a partir da arte do Instagram).
3. **Fotos de pacientes só com autorização por escrito de cada um** (Resolução CFO-196/2019).
4. Texto de "Sobre" revisado por ela.
5. Domínio definitivo em `site.url`, `"previa": false`, `npm test`, `npm run build` e publicar.

## Comandos

```bash
npm install
```

```bash
npm run build
```

```bash
npm test
```

`npm run build` gera a pasta `dist/`. Para a Netlify, compacte o **conteúdo** da pasta `dist` num .zip e arraste no painel.
