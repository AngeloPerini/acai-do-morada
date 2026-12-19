# Açaí do Morada

Landing page estática baseada no HTML e nas 17 imagens do Google Stitch. O HTML original foi mantido como `code.html`; o build com Vite gera `dist/site/index.html` para GitHub Pages. A paleta, tipografia, cards, imagens e seções seguem o protótipo. Não há backend, autenticação, banco de dados ou serviços pagos.

## Executar localmente

Requer Node.js 20+ e npm.

```powershell
npm install
npm run dev
```

Abra `http://localhost:4173/`. `npm run build` gera a versão publicável em `dist/site/`; `npm test` executa os testes de pedidos e `npx playwright install chromium webkit` seguido de `npm run test:browser` executa os testes de navegador no Chromium e no WebKit (motor do Safari).

## Organização

- `code.html`: estrutura da landing page exportada e adaptada.
- `data.js`: único arquivo de dados com produtos, preços, tamanhos, acompanhamentos, complementos, regras do pedido e contato/WhatsApp. Use `null` em preços ainda não informados para exibir “Consulte”; não invente valores. O Instagram fica desativado enquanto `instagram` estiver vazio.
- `order.js`: cálculo de valores e mensagens, funções de carrinho e armazenamento local; `app.js`: renderização e interações.
- `styles.css` e `tailwind.config.cjs`: estilos e tokens do Stitch; fontes e ícones são empacotados localmente.
- `images/`: 17 imagens originais do Stitch, sem substituições.
- `public/images/logo-acai-do-morada.png`: logomarca oficial original de 1254 × 1254 pixels, com fundo transparente, usada no cabeçalho, rodapé e favicon. `public/favicon.ico` (16, 32 e 48 px), `public/favicon.png` (32 px) e `public/apple-touch-icon.png` (180 px) foram gerados a partir dessa mesma logo sem alterar a identidade.
- `scripts/`: build e servidor local estático; `tests/`: testes unitários e de navegador.
- `vite.config.js`: empacotamento Vite com base relativa no ambiente local e `/acai-do-morada/` no workflow de publicação.
- `.github/workflows/pages.yml`: build, testes e publicação automática na branch `main`.

As regras de personalização reproduzem o protótipo: 3 acompanhamentos inclusos, extras a R$ 2,50 cada, complementos com valores próprios e quantidade de 1 a 20. Cada porção adicional do mesmo acompanhamento também conta como um extra; os extras e complementos são cobrados por copo. Os clássicos usam o preço original de 500 ml e incluem os ingredientes da própria receita (até 4 no Especial); outros tamanhos aplicam a diferença do tamanho sobre o preço do clássico. Os pesos nominais dos tamanhos são 300, 500 e 700 g (referência de 1 g/ml, não peso aferido), configuráveis em `data.js`. O WhatsApp abre em nova aba e não envia o pedido automaticamente: o cliente confirma o envio no WhatsApp. Os clássicos mantêm também o link direto de WhatsApp.

O carrinho permite adicionar vários copos independentes, editar somente um item, alterar quantidades e acompanhamentos, remover e limpar. O contador soma as quantidades de copos; cada item personalizado é mantido separadamente mesmo quando iguais. O carrinho é persistido em `localStorage` (`acai-do-morada:cart:v1`) e restaurado ao abrir a página, inclusive em outras abas; os preços são recalculados a partir de `data.js`, nunca confiados ao armazenamento. As funções de carrinho e armazenamento estão separadas da interface para futura integração com Supabase, sem backend nesta etapa.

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
