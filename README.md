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

## Conta e Respostas

A aba **Respostas** (`/respostas.html`) tem perguntas, respostas e votos, com autenticação pelo Supabase. A conta é opcional: a busca e os jogos continuam funcionando sem cadastro.

O login e o cadastro ficam em `base.html`, um fragmento carregado por `base.js` em todas as páginas. A barra de conta aparece no topo da home, do Respostas e dos jogos, e usa a mesma conta do Supabase. O modal compartilhado permite entrar ou criar conta sem sair da página.

A mesma barra tem o botão de modo escuro. A preferência fica salva neste navegador (`yc_theme`) e, na primeira visita, segue o tema do sistema. O script no `<head>` de cada página aplica o tema antes da pintura para não piscar.

Na home, **Favoritos** começa com 4 sites (YouTube, Onood News, GitHub e DuckDuckGo). Dá para remover qualquer um pelo `×` e adicionar outro endereço pelo formulário; a lista fica salva neste navegador (`yc_favorites`) e usa o favicon do site como ícone.

## Yahoo! Core Games

A aba **Games** leva a `/games/`. Existem dois jogos:

- **Yahoo! Core Chess** (`/games/chess.html`): xadrez contra o bot, tabuleiro roxo, em três dificuldades (Fácil, Médio, Difícil).
- **Yahoo! Core Checkers** (`/games/checkers.html`): damas contra o bot, também em três dificuldades.

No Chess:

- Regras completas: roque, en passant, promoção, xeque-mate, afogamento, 50 lances, repetição e material insuficiente.
- Clique na peça e na casa de destino, ou arraste.
- O bot roda num Web Worker (`chess-worker.js`), então a página não trava enquanto ele pensa.
- Tudo roda no navegador. Não precisa de servidor nem de chave.

## Estrutura

- `index.html` — página inicial, resultados e diretório
- `style.css` — grade de três colunas, tipografia e cores
- `base.html` — fragmento compartilhado da barra de conta e do modal de login/cadastro
- `base.css` — estilos da conta e do modal compartilhado
- `base.js` — injeta o `base.html` e mantém a sessão do Supabase em todas as páginas
- `app.js` — busca, histórico local, diretório e paginação
- `dev-server.js` — servidor local para o site e a busca
- `api/search.js` — função serverless da Vercel
- `logo.png` — marca do projeto
- `favicon.svg` — ícone da aba
- `respostas.html`, `respostas.css`, `respostas.js` — perguntas e respostas
- `supabase/respostas.sql` — tabelas e políticas do Respostas no Supabase
- `games/index.html` — lista de jogos
- `games/chess.html`, `games/chess.js`, `games/games.css` — tela do Chess
- `games/chess-engine.js` — regras do xadrez e inteligência do bot
- `games/chess-worker.js` — roda o bot em segundo plano
- `games/checkers.html`, `games/checkers.js`, `games/checkers.css` — tela do Checkers

Projeto de fã, sem vínculo com o Yahoo.

## Busca (api/search.js)

- Todas as fontes são chamadas ao mesmo tempo; a melhor que responder vence e, se trouxer poucos resultados, a próxima completa a lista. Continua sem precisar de chave.
- `GET /api/search?type=suggest&q=...` devolve sugestões ao digitar (Google Suggest, com Wikipédia de reserva). Campo vazio mostra as buscas recentes.
- Respostas diretas sem internet: contas (`2+2*3`, `quanto é (10+5)/3`) e hora/data.
- Painel de resumo da Wikipédia quando a busca é um assunto (por exemplo "albert einstein") e "Você quis dizer".
- No máximo 3 resultados por site, para a lista não ficar repetida.

## Xadrez

- Dificuldades: Iniciante, Fácil (padrão), Médio e Difícil. Os níveis foram suavizados.
- Capturas: a peça comida se quebra em círculos que voam, com um anel de impacto.
- Classificação dos lances (opção "Classificar lances"): `!!` Brilhante, ★ Melhor lance, ✓✓ Muito bom, ✓ Bom, `?!` Imprecisão, ⚠ Chance perdida, X Erro, XX Gafe. Aparece no lance, no selo do tabuleiro e no resumo do fim da partida. A análise roda em segundo plano (`chess-worker.js`) e compara o lance com o melhor da posição.
