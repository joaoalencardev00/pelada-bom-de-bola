# Pelada Bom de Bola! — servidor básico (Supabase), admins e login normal

Com o servidor ligado, o app ganha:

- **Dados sincronizados entre aparelhos**: elenco com estrelas, partidas, peladas, histórico, ranking e presença.
- **Conferência de pagamento na presença**: bolinha verde ao lado do nome para quem já pagou, com contador "X de Y pagaram" e lista de quem confirmou e ainda não pagou. Só admin aprovado marca; é só conferência, sem valor nem cobrança.
- **Presença com três estados**: confirmado, sem resposta e **ausente** (faltou, marcado pelo admin na hora do jogo; quem está ausente não entra na seleção nem no sorteio, e volta com um toque em "Chegou" se aparecer atrasado).
- **Login normal** (aba **Login**): qualquer pessoa cria conta com e-mail/senha, vincula o próprio nome do elenco, vê "minhas stats" (jogos, gols, assistências, vitórias, pontos e estrelas) e confirma a própria presença.
- **Pedir para ser admin**: dois amigos podem pedir na tela **Admin**; o organizador aprova ou recusa ali mesmo. Limite de **3 admins aprovados** no total. Pedido pendente ou recusado não escreve nada.
- **Agendar pelada**: o admin agenda a próxima com data, hora, local e observação. Ela aparece em destaque na home e na lista de peladas, a presença e o pagamento valem para ela (a tela de presença mostra o dia, a hora e o local), e dá para mandar no WhatsApp com o link de presença. No dia, o admin toca em "Começar esta pelada" e cai no fluxo de confirmações → definição das equipes → sorteio, com nome e data aproveitados.
- **Leitura pública**: a galera vê tudo sem conta. Login é opção, não barreira.

Papéis, resumindo: **visitante** vê tudo e confirma presença pelo link; **conta normal logada** vê as estatísticas e confirma a própria presença; **admin pendente** aguarda aprovação; **admin aprovado** cadastra/edita jogadores e estrelas, marca ausência, confere quem pagou e aprova pedidos.

Sem configurar nada, o app continua funcionando 100% local neste aparelho, como antes (sem login normal nem pedido de admin, que precisam do servidor). O servidor é opcional e gratuito no plano básico do Supabase.

## Se o servidor já está no ar (migração desta versão)

1. No **SQL Editor** do Supabase, rode os arquivos nesta ordem, um de cada vez:
   1. `supabase/migracao-ausente.sql` — presença com estado "ausente".
   2. `supabase/migracao-admins.sql` — admins aprovados, pedidos e limite de 3.
   3. `supabase/migracao-login.sql` — login normal e vínculo com o jogador.
   4. `supabase/migracao-pagamento.sql` — bolinha de quem pagou na presença (só admin marca).
   5. `supabase/migracao-cronometro.sql` — cronômetro de 10 minutos sincronizado pelo servidor.
   6. `supabase/migracao-agendamento.sql` — agendar pelada com data, hora e local.
   
   Ou rode `supabase/schema.sql` inteiro de uma vez, que já inclui todas. Tudo é idempotente: pode rodar de novo sem apagar dados.
2. Publique o site atualizado (suba o código e faça redeploy no Vercel).
3. Abra o site, entre em **Admin** com a sua conta de sempre e toque em **"Ativar meu admin"**. Isso registra você como o primeiro admin aprovado. Faça isso logo depois de rodar o SQL: enquanto não houver admin aprovado, a primeira conta conectada pode se ativar.
4. No painel do Supabase, em **Authentication > Sign In / Providers > Email**, deixe **"Allow new users to sign up" LIGADO**. Com o fluxo de aprovação, o cadastro de contas precisa ficar ligado para os amigos criarem conta e pedirem admin (e para o login normal). A proteção agora é a aprovação: conta nova nasce sem poder nenhum.
5. Mande o link do site para os dois amigos: eles tocam em **Admin > Pedir para ser admin**, criam a conta, e o pedido aparece na sua tela de Admin para aprovar ou recusar com um toque.

## Passo a passo do zero

### 1. Criar o projeto no Supabase

1. Entre em [supabase.com](https://supabase.com) e crie sua conta (pode ser com o GitHub).
2. Clique em **New project**, dê um nome (ex.: `pelada-bom-de-bola`), crie uma senha forte para o banco e guarde essa senha — ela é do banco de dados, não é a senha do admin do app.
3. Escolha a região mais perto (ex.: South America / São Paulo, se aparecer) e crie o projeto. Leva um ou dois minutos para ficar pronto.

### 2. Criar as tabelas e a segurança

1. No painel do projeto, abra **SQL Editor** no menu lateral.
2. Abra o arquivo `supabase/schema.sql` deste projeto, copie o conteúdo inteiro e cole no editor.
3. Clique em **Run**. Deve aparecer uma mensagem de sucesso. Pode rodar de novo sem medo: não apaga dados.

Isso cria as tabelas (elenco, partidas, peladas, presença com ausência, ajustes de estrelas, admins e vínculos de login) e liga a segurança (RLS): leitura pública; escrita de elenco/partidas/estrelas/ausência só para admin aprovado; presença pelo link para visitante e só do próprio nome para conta vinculada.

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

### 5. Criar a sua conta e ativar o primeiro admin

1. Abra o site publicado no seu celular e toque em **Admin**.
2. Toque em **"Pedir para ser admin"**, informe seu e-mail e crie a senha. Se o Supabase pedir confirmação, abra o link enviado ao seu e-mail e depois entre na tela de Admin.
3. Toque em **"Ativar meu admin"**. Você vira o primeiro admin aprovado; depois disso ninguém mais se aprova sozinho.
4. Deixe **"Allow new users to sign up" ligado** no Supabase Auth (**Authentication > Sign In / Providers > Email**): é o que permite aos amigos criar conta, pedir admin e usar o login normal. Conta nova não tem poder nenhum até você aprovar.

Se você já tinha elenco e histórico salvos no seu celular, eles **sobem para o servidor automaticamente** na primeira vez que você abrir o site já conectado como admin aprovado (migração suave, nada se perde). Se abrir sem estar conectado, os dados ficam guardados no aparelho e sobem assim que você entrar.

### 6. Amigos pedindo admin e login normal da galera

- **Pedir admin**: o amigo abre **Admin > Pedir para ser admin**, cria a conta e aguarda. O pedido aparece na sua tela de Admin, com **Aprovar** e **Recusar**. Aprovado, ele já pode cadastrar jogadores e estrelas. São no máximo **3 admins** no total; o limite vale no banco, não só na tela.
- **Login normal**: qualquer pessoa toca em **Login**, cria conta e vincula o próprio nome do elenco para ver "minhas stats" e confirmar a própria presença. Conta normal não cadastra ninguém e não vira admin sozinha.

### 7. Testar em dois aparelhos

1. No seu celular (admin aprovado), cadastre um jogador de teste no elenco.
2. Abra o site em outro aparelho ou janela anônima: o jogador aparece sem login.
3. Nesse aparelho, abra **Presença** e confirme um nome; no seu, marque outro como **Faltou** e confira que ele sai da seleção ao montar os times.
4. Crie uma conta normal na aba **Login**, vincule um nome e confira "minhas stats".
5. Peça admin com uma conta de teste e aprove na sua tela de Admin; confira que ela passa a cadastrar.
6. Apague o jogador de teste e confira que ele some do outro aparelho ao recarregar.

## Como a sincronização funciona (resumo honesto)

- Ao abrir o app, os dados vêm do servidor. Ao alterar algo, o app envia para o servidor em seguida. Se dois aparelhos editarem ao mesmo tempo, vale o último a salvar.
- **Agendamentos** sincronizam na tabela `scheduled_peladas` (migração `supabase/migracao-agendamento.sql`): leitura pública, só admin aprovado agenda, edita e cancela. Sem a migração, o agendamento fica no aparelho do admin e sobe depois, sem quebrar o resto. A presença e o pagamento são uma lista só, valendo para o agendamento mais próximo; ao limpar a lista para a próxima pelada, confirmações, ausências e pagamentos zeram juntos, como antes.
- O **jogo em andamento** (ao vivo) sincroniza na tabela `live_match` (migração `supabase/migracao-cronometro.sql`): o cronômetro de 10 minutos guarda os marcos no servidor (iniciado em, pausado, acumulado), corrigidos pelo relógio do servidor, então qualquer aparelho mostra o mesmo tempo restante e fechar o celular não perde o tempo. Só admin aprovado controla o cronômetro e registra o jogo; a galera acompanha. Sem a migração, o jogo ao vivo continua só no aparelho, com os marcos salvos localmente. Ao encerrar, a partida entra no histórico e sincroniza.
- Se o servidor estiver inacessível (sem internet, por exemplo), o app segue funcionando local e sincroniza depois. Na tela inicial aparece um aviso discreto do estado da sincronização.
- **Presença por link é confiança entre amigos**: quem tem o link pode confirmar ou desconfirmar qualquer nome do elenco, porque não há como provar quem é quem sem login. Ausência, não: só admin aprovado marca ou desfaz. Conta logada com nome vinculado só confirma a própria presença.
- **Vínculo do login normal também é confiança**: a pessoa escolhe o próprio nome numa lista. Cada jogador só aceita uma conta; se alguém vincular o nome errado, a pessoa desvincula no site ou o admin desfaz na tabela `profiles` do Supabase.
- **Plano gratuito do Supabase**: projetos gratuitos podem ser **pausados depois de um período sem uso** (geralmente cerca de uma semana). Se acontecer, o site volta ao modo local e os dados continuam no seu aparelho; para religar, entre no painel do Supabase e restaure/reative o projeto. Usar o app toda semana evita a pausa.
