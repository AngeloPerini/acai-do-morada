# Configuração do Supabase

Guia para criar o banco do Açaí do Morada e os acessos ao painel. A loja e o painel (`/admin/`) usam o Supabase quando as duas variáveis da seção 6 estão preenchidas. Sem elas, a loja lê `data.js` e o painel fica desativado.

> Este repositório é público. Não escreva senhas, chaves secretas nem e-mails de administradores em nenhum arquivo.

## 1. Criar os projetos

Crie dois projetos em <https://supabase.com/dashboard>: um de **testes** e um de **produção**. Faça todos os passos primeiro no de testes.

1. Escolha a região mais próxima dos clientes (São Paulo, se disponível).
2. Gere uma senha forte para o banco e guarde em um gerenciador de senhas.

No plano gratuito, projetos com pouca atividade por uma semana [são pausados](https://supabase.com/docs/guides/platform/free-project-pausing) e não há backup automático. Decida isso antes de abrir a loja.

## 2. Criar as tabelas

> No projeto oficial (São Paulo), as seis migrations foram aplicadas em 30/12/2026, e os nomes dos arquivos seguem o histórico do banco. **Não as execute de novo nele.** Mudanças futuras entram em um arquivo novo. O teste pgTAP cria contas temporárias: rode só em banco local ou de testes.

Escolha **um** dos caminhos e use sempre o mesmo no projeto. Misturar os dois faz a CLI tentar aplicar de novo o que já existe.

### Opção A: linha de comando (recomendada)

Não precisa de Docker. O `init` cria `supabase/config.toml` e não altera as migrations.

```powershell
npx supabase login
npx supabase init
npx supabase link --project-ref <REF_DO_PROJETO>
npx supabase db push --dry-run
npx supabase db push
```

O `--dry-run` só lista o que será aplicado. Confira a lista e o projeto antes do último comando.

### Opção B: SQL Editor

Abra cada arquivo de `supabase/migrations/`, cole no SQL Editor e execute, nesta ordem:

1. `20261230192301_schema.sql`: tabelas, chaves, restrições e índices.
2. `20261230192331_functions_triggers.sql`: funções de acesso e triggers.
3. `20261230192353_rls.sql`: permissões e políticas RLS.
4. `20261230192409_storage.sql`: buckets de imagens.
5. `20261230192433_initial_data.sql`: catálogo atual e preços oficiais.
6. `20261230192449_store_catalog.sql`: função pública que entrega o catálogo visível à loja.

Se um arquivo falhar, pare e resolva antes de seguir. Não conecte o site com a migration 3 pendente.

## 3. Configurar o login

Em **Authentication**:

1. **Desligue o cadastro público** ("Allow new users to sign up").
2. Mantenha o provedor de e-mail e senha ligado e os demais desligados.
3. Defina senha mínima de 12 caracteres.
4. Em URL Configuration, use como Site URL **e** em Redirect URLs o endereço do painel: `https://angeloperini.github.io/acai-do-morada/admin/`. Sem isso, o link de recuperação de senha não volta para o painel.
5. Para o envio de e-mails de recuperação, configure um SMTP próprio. O serviço de e-mail padrão do Supabase é limitado e serve só para testes.

Em **Settings > API**, confirme que o schema `private` **não** está entre os schemas expostos.

## 4. Criar os dois ADMIN

Repita para cada pessoa:

1. Vá em **Authentication > Users > Add user > Create new user**.
2. Informe o e-mail, digite a senha ali mesmo e confirme o e-mail automaticamente.
3. No **SQL Editor**, vincule a conta ao painel:

```sql
select private.register_admin('<EMAIL>', '<NOME COMPLETO>');
```

4. Entregue a senha por um canal seguro. A pessoa poderá trocá-la no painel.

Os dois ficam com permissões iguais. A senha nunca passa por SQL, código ou arquivo. Não salve no SQL Editor a consulta preenchida.

Conferência (deve mostrar duas linhas `ADMIN` / `ACTIVE`):

```sql
select full_name, role, status from public.admin_users;
```

Criar a conta em Authentication sem o passo 3 não dá acesso ao painel.

### Desativar um ADMIN enquanto não há OWNER

```sql
update public.admin_users set status = 'INACTIVE'
where user_id = (select id from auth.users where lower(email) = lower('<EMAIL>'))
returning full_name, status;
```

Confira se voltou exatamente uma linha. Sem linha no resultado, ninguém foi desativado.

O acesso ao banco cai na hora, mesmo com a sessão aberta. Para reativar, use `'ACTIVE'`.

## 5. OWNER: reservado, ninguém definido

A função existe, mas nenhuma conta a recebe agora. Até lá, ficam bloqueados na API para todos:

- gerenciar administradores;
- alterar nome, logo, WhatsApp, endereço e Instagram da loja.

Quem administra o projeto Supabase ainda consegue mudar esses dados pelo SQL Editor. Exemplo:

```sql
update public.store_settings set instagram = '<PERFIL SEM @>';
```

Quando houver um proprietário, crie a conta (seção 4, passos 1 e 2) ou use uma existente e execute uma única vez:

```sql
select private.bootstrap_owner('<EMAIL>', '<NOME COMPLETO>');
```

O comando falha se já existir um OWNER. Depois disso, o banco não deixa remover, rebaixar ou desativar o último OWNER ativo, nem pela tela do Supabase.

## 6. Variáveis de ambiente

Os valores ficam em **Settings > API Keys** e na URL do projeto.

- `VITE_SUPABASE_URL`: endereço do projeto. Público.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: chave `sb_publishable_...`. Pública.
- Chave `sb_secret_...` ou `service_role`: **nunca** no site, no `.env` deste projeto nem no GitHub. Ela ignora o RLS.

**No computador:** copie `.env.example` para `.env.local` e preencha. O arquivo já é ignorado pelo Git.

**No GitHub Pages:** cadastre as duas em **Settings > Secrets and variables > Actions > Variables**. O workflow já as lê. Elas entram no site no próximo build: **cadastrar as variáveis e publicar é o que liga a loja ao Supabase**. Para voltar a `data.js`, apague as duas e publique de novo.

## 7. Estrutura do banco

- `categories`: grupos de produtos e adicionais.
- `sizes`: volume, gramas, preço e quantidade de acompanhamentos inclusos.
- `products`: copos prontos. O preço vem do tamanho escolhido.
- `addons`: acompanhamentos e complementos, com preço por porção.
- `product_addons`: receita de cada copo pronto.
- `admin_users`: quem acessa o painel, com função e status.
- `store_settings`: dados da loja, em uma única linha.

Preço vazio significa "Consulte"; zero significa grátis.

### Ocultar e reativar

`is_active = false` retira o item da loja e mantém o registro. Vale para `categories`, `sizes`, `products` e `addons`.

- Ocultar uma categoria esconde também seus produtos e adicionais.
- Reativar a categoria não reativa o que foi oculto individualmente.
- Um tamanho só pode ser ativado com preço e inclusos preenchidos.
- Se um ingrediente de receita estiver oculto, a loja recebe só o `addon_id` dele e deve mostrar o copo como indisponível.
- Categoria em uso e adicional presente em receita não podem ser excluídos.

### Permissões

- **Visitante:** lê itens ativos e dados da loja.
- **ADMIN ativo:** gerencia catálogo, preços, visibilidade, imagens do catálogo, horário e prazo de entrega.
- **OWNER ativo:** tudo do ADMIN, mais dados da loja, logo e administradores.
- **Conta sem cadastro ou desativada:** igual ao visitante.
- **Incluir ou remover administradores:** só pelo SQL Editor, até existirem as Edge Functions.

## 8. Dados pendentes

A carga inicial não inventa valores. Falta confirmar:

- **700 ml:** preço e inclusos. Está oculto.
- **300, 500 e 700 ml:** peso real do açaí. A carga usa os valores que o site já mostra (300, 500 e 700 g); altere em Tamanhos e porções.
- **Acompanhamentos:** tamanho da porção. O preço extra é R$ 2,50 por enquanto.
- **Complementos** (creme de avelã, leite em pó, morango e kit): preços. Estão ocultos.
- **Categorias:** nenhuma cadastrada.
- **Loja:** Instagram, horário e prazo de entrega.
- **Imagens:** as fotos do site são usadas até o envio de outras pelo painel.

## 9. Verificar

**Testes automáticos:** `supabase/tests/database/` cobre permissões e visibilidade com pgTAP e desfaz tudo no final. Com Docker instalado:

```powershell
npx supabase start
npx supabase test db
```

Nunca rode esses testes no projeto de produção.

**Conferência manual como visitante** (PowerShell, sem salvar em arquivo):

```powershell
$url = '<URL_DO_PROJETO>'; $key = '<CHAVE_PUBLICA>'
Invoke-RestMethod "$url/rest/v1/sizes?select=slug,price,included_addons" -Headers @{ apikey = $key }
Invoke-RestMethod "$url/rest/v1/rpc/get_store_catalog" -Headers @{ apikey = $key }
Invoke-RestMethod "$url/rest/v1/admin_users?select=*" -Headers @{ apikey = $key }
```

A primeira chamada deve trazer só 300 e 500 ml. A segunda, o catálogo que a loja mostra. A terceira deve falhar com erro de permissão.

Confira também os avisos em **Advisors > Security**. É esperado um aviso sobre `accept_admin_invite` ser `SECURITY DEFINER`: ela só registra o aceite da própria conta.

## 10. Alterar o banco depois

Não edite uma migration já aplicada. Crie um arquivo novo com `npx supabase migration new <nome>`, teste no projeto de testes e só então aplique em produção.

## 11. Painel administrativo

Endereço: `/admin/`, dentro do site. Não há link para ele na loja nem cadastro público.

- **Sessão:** fica só na aba e termina quando ela é fechada. O domínio `github.io` é compartilhado com outros sites da conta, por isso o login não é guardado de forma permanente.
- **Permissões:** o banco decide a cada operação. Uma conta desativada perde o acesso na próxima ação.
- **Dois administradores ao mesmo tempo:** se um item mudou enquanto o outro editava, o painel avisa em vez de sobrescrever.
- **Preços:** a página Preços reúne tamanhos, acompanhamentos e complementos. Produto não tem preço próprio: vale o do tamanho escolhido.
- **Instalar no celular:** abra `/admin/` e instale por ali. O painel tem manifesto próprio (`admin/painel.webmanifest`) e vira um aplicativo separado da loja.
- **Fotos:** são reduzidas no navegador para até 1200 px, sem os metadados do celular.
- **Ainda não faz:** trocar a logo e convidar administradores. As contas são criadas pela seção 4.

### Experimentar no computador, sem Supabase

```powershell
npm run panel:local
```

O comando aplica as migrations em um banco temporário na memória, mostra duas contas com senhas sorteadas e abre o painel em `http://127.0.0.1:4173/admin/`. Tudo some ao encerrar.

## 12. Como a loja usa o Supabase

- **Leitura:** uma chamada a `get_store_catalog()`, com a chave pública e sempre como visitante. Traz só itens visíveis, em um único instante.
- **Atualização:** ao abrir a página, ao voltar para a aba, a cada minuto e sempre ao finalizar.
- **Ao finalizar:** a loja confere o pedido de novo. Se preço ou item mudou, o WhatsApp não abre e o cliente revê o carrinho.
- **Supabase fora do ar:** a loja mostra a última cópia salva no aparelho (até 7 dias) com um aviso. O pedido segue com uma linha dizendo que os preços não foram conferidos; **confirme os valores antes de aceitar**. Sem cópia, aparece uma tela de erro com nova tentativa e WhatsApp.
- **Vêm do banco:** produtos, receitas, tamanhos, pesos, adicionais, categorias, fotos, WhatsApp, endereço, Instagram, horário e prazo de entrega.
- **Continuam no código:** nome e logo da loja, textos da página, acompanhamentos pré-selecionados e limite de 20 por item.
