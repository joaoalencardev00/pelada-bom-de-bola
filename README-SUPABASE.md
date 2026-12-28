# Pelada Bom de Bola! — ligando o servidor básico (Supabase)

Com o servidor ligado, o app ganha:

- **Dados sincronizados entre aparelhos**: elenco com estrelas, partidas, peladas, histórico, ranking e presença.
- **Login de admin de verdade** (e-mail + senha), com recuperação de senha pelo e-mail.
- **Presença por link**: você manda o link da tela de presença no grupo e cada um confirma tocando no próprio nome, sem login.
- **Leitura pública**: a galera vê tudo sem conta. Cadastrar/editar/excluir jogador e mexer nas estrelas continua sendo só do admin.

Sem configurar nada, o app continua funcionando 100% local neste aparelho, como antes. O servidor é opcional e gratuito no plano básico do Supabase.

## Passo a passo

### 1. Criar o projeto no Supabase

1. Entre em [supabase.com](https://supabase.com) e crie sua conta (pode ser com o GitHub).
2. Clique em **New project**, dê um nome (ex.: `pelada-bom-de-bola`), crie uma senha forte para o banco e guarde essa senha — ela é do banco de dados, não é a senha do admin do app.
3. Escolha a região mais perto (ex.: South America / São Paulo, se aparecer) e crie o projeto. Leva um ou dois minutos para ficar pronto.

### 2. Criar as tabelas e a segurança

1. No painel do projeto, abra **SQL Editor** no menu lateral.
2. Abra o arquivo `supabase/schema.sql` deste projeto, copie o conteúdo inteiro e cole no editor.
3. Clique em **Run**. Deve aparecer uma mensagem de sucesso. Pode rodar de novo sem medo: não apaga dados.

Isso cria as tabelas (elenco, partidas, peladas, presença e ajustes de estrelas) e liga a segurança (RLS): leitura pública, escrita só para o admin conectado, e presença liberada para quem tem o link.

### 3. Pegar a URL e a chave pública

1. No painel do Supabase, vá em **Settings > API** (em alguns painéis: **Project Settings > API Keys**).
2. Copie a **Project URL** (algo como `https://abcdefgh.supabase.co`).
3. Copie a chave **anon** (também chamada de **publishable**). É essa, e só essa, que vai para o site.

> **Avisos importantes**
>
> - A chave **anon/publishable é pública** e segura: ela aparece no navegador de qualquer visitante, e quem protege os dados são as regras de segurança do banco que você criou no passo 2.
> - **Nunca** coloque a chave **service_role** (ou "secret") no site, no GitHub ou em variável do Vercel com `NEXT_PUBLIC_`. Ela ignora todas as regras de segurança e dá acesso total ao banco.

### 4. Colocar as variáveis no Vercel e publicar

1. Suba este código atualizado para o seu repositório/GitHub, como você já faz.
2. No painel do **Vercel**, abra o projeto do site e vá em **Settings > Environment Variables**.
3. Adicione as duas variáveis (ambiente **Production**, e Preview se quiser):
   - `NEXT_PUBLIC_SUPABASE_URL` = a Project URL do passo 3
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = a chave anon do passo 3
4. Faça um **redeploy** (Deployments > menu do último deploy > Redeploy), porque variável nova só vale em publicação nova.

### 5. Criar a sua conta de admin

1. Abra o site publicado no seu celular e toque em **Admin**.
2. Toque em **"Primeira vez: criar conta de admin"**, informe seu e-mail e crie a senha.
3. Se o Supabase pedir confirmação, abra o link enviado ao seu e-mail e depois entre na tela de Admin.
4. **Logo em seguida**, volte ao painel do Supabase em **Authentication > Sign In / Providers > Email** e desligue **"Allow new users to sign up"**. Isso é essencial: qualquer conta criada vira admin pelas regras do banco, então novos cadastros precisam ficar fechados depois que a sua conta existe. Você continua entrando normalmente com e-mail e senha, e a recuperação de senha pelo e-mail continua funcionando.

Se você já tinha elenco e histórico salvos no seu celular, eles **sobem para o servidor automaticamente** na primeira vez que você abrir o site já conectado como admin (migração suave, nada se perde). Se abrir sem estar conectado, os dados ficam guardados no aparelho e sobem assim que você entrar.

### 6. Testar a sincronização em dois aparelhos

1. No seu celular (admin conectado), cadastre um jogador de teste no elenco.
2. Abra o site em outro aparelho ou numa janela anônima: o jogador deve aparecer no elenco, sem login.
3. Nesse outro aparelho, abra **Presença**, toque num nome para confirmar.
4. Volte ao seu celular e recarregue a tela de presença: a confirmação deve estar lá.
5. Apague o jogador de teste e confira que ele some do outro aparelho ao recarregar.

## Como a sincronização funciona (resumo honesto)

- Ao abrir o app, os dados vêm do servidor. Ao alterar algo, o app envia para o servidor em seguida. Se dois aparelhos editarem ao mesmo tempo, vale o último a salvar.
- O **jogo em andamento** (ao vivo) continua só no aparelho de quem está registrando. Ao encerrar, a partida entra no histórico e sincroniza.
- Se o servidor estiver inacessível (sem internet, por exemplo), o app segue funcionando local e sincroniza depois. Na tela inicial aparece um aviso discreto do estado da sincronização.
- **Presença por link é confiança entre amigos**: quem tem o link pode confirmar ou desconfirmar qualquer nome do elenco, porque não há como provar quem é quem sem login. Quem tem o link não consegue mexer em mais nada: elenco, partidas e estrelas são só do admin.
- **Plano gratuito do Supabase**: projetos gratuitos podem ser **pausados depois de um período sem uso** (geralmente cerca de uma semana). Se acontecer, o site volta ao modo local e os dados continuam no seu aparelho; para religar, entre no painel do Supabase e restaure/reative o projeto. Usar o app toda semana evita a pausa.
