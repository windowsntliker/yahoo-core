# Yahoo!Core

Motor de busca com visual de portal de 2009. Projeto de fã, sem ligação com o Yahoo!.

## Como funciona

- `index.html`, `style.css`, `app.js`: o site.
- `api/search.js`: função serverless que faz a busca de verdade.
  Ordem das fontes: Brave (se existir a variável `BRAVE_API_KEY`), DuckDuckGo, Wikipédia.
- `logo.png`: o logo do projeto. Troque o arquivo para mudar o logo.

## Rodar no seu PC

Precisa do Node 18 ou mais novo.

```bash
npx vercel dev
```

Abra o endereço que aparecer (normalmente http://localhost:3000). Abrir o `index.html` direto no navegador não funciona, porque a busca precisa da pasta `api`.

## Colocar no GitHub

1. Crie o repositório vazio em https://github.com/new (nome: `yahoo-core`, sem README, sem .gitignore).
2. Na pasta do projeto:

```bash
git init
git add .
git commit -m "Yahoo!Core v0.1"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/yahoo-core.git
git push -u origin main
```

## Publicar na Vercel

1. Entre em https://vercel.com com a conta do GitHub.
2. Clique em Add New, depois Project, e escolha o repositório `yahoo-core`.
3. Não mude nada: Framework Preset "Other", sem build command. Clique em Deploy.
4. Cada `git push` novo atualiza o site sozinho.

## Brave Search (opcional, mais estável)

O DuckDuckGo pode bloquear servidores de vez em quando. Se isso acontecer, o site usa a Wikipédia como reserva. Para ter resultados melhores:

1. Crie uma chave da API em https://brave.com/search/api/.
2. Na Vercel: Settings, Environment Variables, nome `BRAVE_API_KEY`, valor = sua chave.
3. Faça Redeploy.
"# yahoo-core" 
"# yahoo-core" 
"# yahoo-core" 
"# yahoo-core" 
"# yahoo-core" 
"# yahoo-core" 
