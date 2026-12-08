# Yahoo!Core

Buscador com cara de portal de 2009. O site é estático; a busca é uma função Node.js em `api/search.js`.

## Rodar localmente

```sh
npm start
```

Abra <http://127.0.0.1:3000>. O servidor entrega os arquivos do site e executa a mesma função de busca de `api/search.js`.

Para usar outra porta:

```sh
set PORT=3001 && npm start
```

`npx vercel dev` também funciona, mas exige a CLI e o login da Vercel. Abrir o `index.html` direto no navegador não funciona: a busca precisa do servidor.

## Como a busca funciona

`GET /api/search?q=termo` tenta as fontes nesta ordem e devolve a primeira que responder:

1. Serper, se `SERPER_API_KEY` estiver configurada
2. Brave, se `BRAVE_API_KEY` estiver configurada
3. Tavily
4. DuckDuckGo
5. Marginalia
6. Wikipédia

As variáveis são opcionais. Sem chave, a busca cai para Tavily, DuckDuckGo, Marginalia ou Wikipédia.

## Estrutura

- `index.html` — página inicial, resultados e diretório
- `style.css` — grade de três colunas, tipografia e cores
- `app.js` — busca, histórico local, diretório e paginação
- `dev-server.js` — servidor local para o site e a busca
- `api/search.js` — função serverless da Vercel
- `logo.png` — marca do projeto
- `favicon.svg` — ícone da aba

Projeto de fã, sem vínculo com o Yahoo.
