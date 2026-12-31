# Açaí do Morada

Landing page estática baseada no HTML e nas 17 imagens do Google Stitch. O HTML original foi mantido como `code.html`; o build com Vite gera `dist/site/index.html` para GitHub Pages. A paleta, tipografia, cards, imagens e seções seguem o protótipo mais recente. O site pode ser instalado na tela inicial (PWA) e tem um painel administrativo em `/admin/`, que usa o Supabase. A loja lê o catálogo do Supabase quando ele está configurado e, sem configuração, usa `data.js`. Configuração em `docs/supabase.md`.

## Executar localmente

Requer Node.js 20+ e npm.

```powershell
npm install
npm run dev
```

Abra `http://localhost:4173/`. `npm run build` gera a versão publicável em `dist/site/`; `npm test` executa os testes de pedidos e `npx playwright install chromium webkit` seguido de `npm run test:browser` executa os testes de navegador no Chromium e no WebKit (motor do Safari).

## Organização

- `code.html`: estrutura da landing page exportada e adaptada.
- `data.js`: dados usados sem o Supabase, com produtos, preços, tamanhos, acompanhamentos, complementos, regras do pedido e contato/WhatsApp. Use `null` em preços ainda não informados para exibir “Consulte”; não invente valores. `active: false` oculta um item sem apagá-lo. O Instagram fica desativado enquanto `instagram` estiver vazio.
- `base.css`: fontes e ícones comuns à loja e ao painel.
- `catalog.js`: decide o que está visível; `order.js`: cálculo de valores e mensagens, funções de carrinho e armazenamento local; `app.js`: renderização e interações; `effects.js`: animações.
- `remote.js`: leitura do catálogo no Supabase e última cópia salva no aparelho.
- `sw.js`, `pwa.js` e `public/manifest.webmanifest`: instalação e uso sem conexão. O build gera a lista de arquivos e a versão do cache.
- `styles.css` e `tailwind.config.cjs`: estilos e tokens do Stitch; fontes e ícones são empacotados localmente.
- `images/`: 17 imagens originais do primeiro protótipo, mantidas como arquivo e não publicadas. `public/images/*.webp`: fotos do design atual, otimizadas; `public/icons/`: ícones do aplicativo, feitos a partir da logo.
- `public/fonts/material-symbols-subset.woff2`: só os ícones usados. Ao usar um ícone novo, gere a fonte de novo e atualize `tests/icons.json`.
- `public/images/logo-acai-do-morada.png`: logomarca oficial original de 1254 × 1254 pixels, com fundo transparente, origem da versão reduzida do cabeçalho e rodapé (`logo-acai-do-morada-256.webp`), dos ícones e do favicon. `public/favicon.ico` (16, 32 e 48 px), `public/favicon.png` (32 px) e `public/apple-touch-icon.png` (180 px) foram gerados a partir dessa mesma logo sem alterar a identidade.
- `admin.html`, `admin.css` e `admin/`: painel (`rules.js` regras, `api.js` acesso ao Supabase, `app.js` telas). `npm run panel:local` abre o painel com um banco temporário e senhas sorteadas.
- `scripts/`: build, servidor local estático e imitação local do Supabase para testes; `tests/`: testes unitários e de navegador.
- `vite.config.js`: empacotamento Vite com base relativa no ambiente local e `/acai-do-morada/` no workflow de publicação.
- `.github/workflows/pages.yml`: build, testes e publicação automática na branch `main`.

Preços oficiais: 300 ml por R$ 20,00 com 3 acompanhamentos inclusos e 500 ml por R$ 30,00 com 4. Cada porção além das inclusas custa R$ 2,50 por copo, inclusive porção repetida; quando um acompanhamento tiver `price` próprio, as vagas inclusas cobrem os mais caros. Os clássicos custam o preço do tamanho, e a receita ocupa as vagas inclusas. O tamanho de 700 ml e os complementos especiais estão ocultos até a confirmação dos valores. Os pesos de 300 e 500 g são nominais (1 g/ml), não aferidos. O WhatsApp abre em nova aba e não envia o pedido automaticamente: o cliente confirma o envio no WhatsApp. Os clássicos mantêm também o link direto de WhatsApp.

Itens ocultos somem da loja e não entram em carrinhos novos. Um copo que já estava no carrinho é mantido com um aviso, fica fora do total e bloqueia a finalização até ser substituído ou removido. `applyCatalog()`, em `app.js`, troca o catálogo com a página aberta. Com o Supabase, o pedido é conferido de novo antes de abrir o WhatsApp.

O carrinho permite adicionar vários copos independentes, editar somente um item, alterar quantidades e acompanhamentos, remover e limpar. O contador soma as quantidades de copos; cada item personalizado é mantido separadamente mesmo quando iguais. O carrinho é persistido em `localStorage` (`acai-do-morada:cart:v1`) e restaurado ao abrir a página, inclusive em outras abas; os preços são recalculados a partir do catálogo, nunca confiados ao armazenamento. As funções de carrinho e armazenamento estão separadas da interface para futura integração com Supabase, sem backend nesta etapa.

## Publicação gratuita no GitHub Pages

O projeto exportado não tinha Git ou remoto. Nenhuma visibilidade de repositório foi alterada. Para publicar gratuitamente em uma conta pessoal, use um repositório **público** (Pages não é disponibilizado gratuitamente em repositórios privados de contas Free). Se a conta tiver direito a Pages privado, essa alternativa pode ser usada sem mudar visibilidade.

1. Crie um repositório no GitHub, por exemplo `acai-do-morada`, escolhendo a visibilidade adequada para sua conta. Não é necessário criar README, `.gitignore` ou licença no GitHub se vai enviar esta pasta.
2. Na pasta deste projeto, inicialize e envie os arquivos (se ainda não houver Git):

   ```powershell
   git init -b main
   # Se o Git pedir sua identidade, configure apenas neste repositório:
   git config user.name "Seu nome"
   git config user.email "SEU_EMAIL_DO_GITHUB"
   git add .
   git commit -m "Publica landing page Açaí do Morada"
   git remote add origin https://github.com/SEU_USUARIO/acai-do-morada.git
   git push -u origin main
   ```

   O Git local já foi inicializado na branch `main`; se estiver usando esta pasta, não execute `git init` novamente.

3. No GitHub, abra **Settings → Pages → Build and deployment → Source → GitHub Actions**. Se o repositório for público, essa opção é gratuita; não habilite uma hospedagem paga.
4. O workflow `Publicar no GitHub Pages` executa a cada push na `main` (ou manualmente em **Actions → Publicar no GitHub Pages → Run workflow**). Após concluir, o GitHub informa a URL, normalmente `https://SEU_USUARIO.github.io/acai-do-morada/`.

Os caminhos de imagens, JavaScript, CSS e fontes são relativos e funcionam também quando o site estiver em `/acai-do-morada/`. Não é necessário configurar um domínio personalizado.

## Aplicativo na tela inicial

No Android, use o botão “Instalar na tela inicial” do rodapé ou o menu do navegador. No iPhone, abra no Safari e toque em Compartilhar → Adicionar à Tela de Início. É preciso HTTPS (o GitHub Pages já oferece) ou `localhost`.

O painel é um aplicativo separado, instalado a partir de `/admin/`. Quem o instalou antes de ele ter manifesto ficou com um ícone genérico ("V", de "Visão geral"): remova esse atalho e instale de novo.

O Service Worker guarda apenas a página inicial, estilos, scripts, fontes, ícones e fotos. Ele ignora `/admin/`, outros domínios (Supabase, WhatsApp), requisições com credenciais e respostas `no-store` ou `private`. A página busca a rede primeiro, então novos preços aparecem assim que há conexão.
