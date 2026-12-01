# Site — Dra. Emili (cirurgiã-dentista, Porto Alegre/RS)

Site de uma página (mais a política de privacidade) para transformar visitas em pedidos de avaliação pelo WhatsApp, com foco em **facetas em resina** e **clareamento**, dentro das regras de publicidade odontológica.

Usa o mesmo motor do site da Vamos Sorrir (`sites/vamos-sorrir`), sem textos fixos de clínica:
- nome, cores do logo e textos como "a clínica" ou "o consultório" vêm do `conteudo.json` (`marca`, `textos`, `rodapeTexto`);
- cores do site no começo de `src/styles.css` (rosé, grafite e marfim).

## O que tem

- **Topo:** título com a busca que a paciente faz ("Facetas em resina e clareamento dental em Porto Alegre"), aviso "Aberto agora", botões de WhatsApp e ligar, nota 5,0 do Google, foto da doutora.
- **Agendar é simples:** 3 passos.
- **O que você quer melhorar no seu sorriso?** Cartões (facetas, clareamento, avaliação, outros cuidados) que abrem o WhatsApp com a mensagem pronta.
- **Sobre a Dra. Emili**, **avaliações do Google**, **resultados** (galeria com ampliação), **localização** com rota no Maps e no Waze, **perguntas frequentes** (sem preço, como o CFO exige) e **formulário** que monta a mensagem de agendamento.
- Celular com barra fixa de WhatsApp e Ligar; logo em vetor com o nome; SEO local; LGPD; cabeçalhos de segurança.

## Pendências antes de mostrar

Procure por `PENDENTE` no `conteudo.json`:
1. Endereço, CEP, coordenadas, link do Google Maps e Place ID.
2. Horários de atendimento.
3. Fotos na pasta `fotos/` com os nomes usados no `conteudo.json` (`dra-emili.jpg`, `dra-emili-2.jpg`, `consultorio.jpg`, `resultado-1.jpg` a `resultado-4.jpg`).
4. Instagram (campo `clinica.instagram`).

## Antes de sair da prévia

1. Nome completo e **CRO/RS** da dentista (o build se recusa a gerar a versão final sem eles).
2. **Fotos de pacientes só com autorização por escrito de cada um** (Resolução CFO-196/2019).
3. Texto de "Sobre" revisado por ela.
4. Domínio definitivo em `site.url`, `"previa": false`, `npm test`, `npm run build` e publicar.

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
