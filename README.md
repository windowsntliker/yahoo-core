# Yahoo! Core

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

## Yahoo! Core Games

A aba **Games** leva a `/games/`. Por enquanto só existe o **Yahoo! Core Chess** (`/games/chess.html`): xadrez contra o bot, tabuleiro roxo, em três dificuldades (Fácil, Médio, Difícil).

- Regras completas: roque, en passant, promoção, xeque-mate, afogamento, 50 lances, repetição e material insuficiente.
- Clique na peça e na casa de destino, ou arraste.
- O bot roda num Web Worker (`chess-worker.js`), então a página não trava enquanto ele pensa.
- Tudo roda no navegador. Não precisa de servidor nem de chave.

## Estrutura

- `index.html` — página inicial, resultados e diretório
- `style.css` — grade de três colunas, tipografia e cores
- `app.js` — busca, histórico local, diretório e paginação
- `dev-server.js` — servidor local para o site e a busca
- `api/search.js` — função serverless da Vercel
- `logo.png` — marca do projeto
- `favicon.svg` — ícone da aba
- `games/index.html` — lista de jogos
- `games/chess.html`, `games/chess.js`, `games/games.css` — tela do Chess
- `games/chess-engine.js` — regras do xadrez e inteligência do bot
- `games/chess-worker.js` — roda o bot em segundo plano

Projeto de fã, sem vínculo com o Yahoo.
