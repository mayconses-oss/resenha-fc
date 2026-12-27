# Resenha FC — versão para Netlify (do zero)

Aplicativo de sorteio, placar, pagamentos e caixa da pelada Resenha FC — Paraíso do Tocantins (TO).
Começa **do zero**: plantel vazio, pagamentos zerados, placar zerado. Nada do aplicativo antigo foi importado.

## O que tem dentro

- **Sorteio:** embaralha (Fisher-Yates) + snake draft, equilibrado, usa todos os confirmados. Times completos primeiro (ex.: 13 jogadores = 5 + 5 + 3; 17 = 5 + 5 + 5 + 2).
- **Tamanho do time:** 4 a 10 jogadores por time, padrão 5.
- **Regra dos ADMs:** marque os ADMs no plantel. Nunca 2 ADMs no mesmo time quando há times suficientes; com 3+ times, sempre fica 1 ADM de próximo organizando o horário; com 2 times, todos jogam e os ADMs se dividem.
- **Rodízio da sobra:** time incompleto (1 a 4 jogadores) nunca joga sozinho. Quem perde completa a sobra na ordem da lista até fechar o time; o que sobrar do perdedor forma o próximo time (Time 8, 9...), e repete.
- **Plantel:** ordem alfabética A–Z, adicionar/editar/excluir, habilidade 1–5 (padrão 5), Confirmar/Ausente, colar lista de nomes de uma vez.
- **Pagamentos:** valor por jogador (padrão R$ 20), Pix / Dinheiro / Cartão, quem pagou / quem não pagou, totais por forma, marcar todos, desmarcar todos também zera pagamentos (pede confirmação), relatório para WhatsApp (totais por forma mostram só o valor, sem quantidade de jogadores).
- **Financeiro:** entradas = pagamentos dos atletas (automáticas); saídas = aluguel do campo, árbitro, bola, apito etc.; outras entradas; saldo em caixa, histórico agrupado por dia, filtros (mês, mês passado, 30 dias, tudo / entrada/saída / busca), editar/excluir, exportar CSV, resumo no WhatsApp.
- **Placar e artilharia:** placar ao vivo, + Gol por jogador, gol contra, desfazer gol, encerrar com confirmação (em empate, escolhe quem fica), ranking de artilheiro (hoje / mês / geral), histórico de resultados, excluir resultado.
- **Visual:** escudo do Resenha FC no topo e paleta verde-esmeralda profundo + dourado em todas as telas. Interface limpa, sem textos longos de instrução.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `index.html` | O aplicativo (abre no navegador) |
| `app.js` | Toda a lógica: sorteio, ADMs, rodízio, pagamentos, financeiro, placar |
| `config.js` | **Onde você cola a URL e a chave do Supabase** |
| `assets/escudo-resenha-fc.jpg` | Escudo do Resenha FC |
| `supabase-schema.sql` | Cria a tabela no Supabase |
| `netlify.toml` | Configuração do Netlify (publicar a pasta) |
| `.env.example` | Exemplo das chaves (não use em produção, use `config.js`) |

## Passo 1 — Criar o banco compartilhado no Supabase (grátis, 5 min)

Dá para fazer pelo celular, no navegador.

1. Abra https://supabase.com e crie uma conta (pode entrar com GitHub ou Google).
2. Clique em **New project** (Novo projeto). Dê o nome `resenha-fc`, escolha uma senha forte para o banco e anote-a. Região: escolha a mais perto do Brasil (ex.: South America).
3. Espere o projeto ficar pronto (1–2 minutos).
4. No menu esquerdo, clique em **SQL Editor** > **New query**.
5. Abra o arquivo `supabase-schema.sql` deste pacote, copie tudo, cole no editor e clique em **Run**. Tem que aparecer "Success".
6. No menu esquerdo, clique em **Settings** (engrenagem) > **API**.
7. Copie 2 coisas e guarde: **Project URL** (ex.: `https://xxxx.supabase.co`) e **anon public** (a chave longa que começa com `eyJ...`).
8. Opcional, para atualização ao vivo: **Database** > **Replication** > ative a tabela `app_state` na publicação `supabase_realtime`. Se não fizer, o app funciona igual — os outros ADMs veem a mudança ao recarregar a página.

## Passo 2 — Colocar as chaves no aplicativo

1. Abra o arquivo `config.js` e troque:
   - `SEU_SUPABASE_URL_AQUI` pela **Project URL**
   - `SUA_SUPABASE_ANON_KEY_AQUI` pela chave **anon public**
2. Salve. **Não** use a chave `service_role` (secreta) — só a `anon public`.

Sem preencher, o app **ainda funciona**, mas só neste aparelho (modo local) e mostra o aviso amarelo "Modo local". Com as chaves preenchidas, aparece "Modo compartilhado ativo".

## Passo 3 — Subir no GitHub (pelo celular ou computador)

1. No GitHub, crie um repositório novo, ex.: `resenha-fc` (pode ser público ou privado).
2. Suba **todos os arquivos desta pasta** (index.html, app.js, config.js, assets/, supabase-schema.sql, netlify.toml, .env.example).
   - Pelo computador: arraste a pasta para o GitHub, ou use `git push`.
   - Pelo celular: aplicativo GitHub > repositório > Add file > Upload files (suba arquivo por arquivo; a pasta `assets/` precisa ser criada com o escudo dentro).

## Passo 4 — Publicar no Netlify (grátis, 5 min)

1. Abra https://app.netlify.com e entre com a conta do GitHub.
2. **Add new site** > **Import an existing project** > escolha **GitHub** e o repositório `resenha-fc`.
3. Deixe o resto como está (Build command vazio, Publish directory `.`) e clique em **Deploy**.
4. Pronto: o Netlify dá um link, ex.: `https://resenha-fc.netlify.app`.
5. **Se quiser usar o link antigo** (`harmonious-dragon-223445.netlify.app`): no Netlify, abra o site antigo > **Site settings** > **Build & deploy** > **Link repository** e ligue ao repositório novo, ou, em **Domain management**, troque o subdomínio. Se o Netlify já estava com deploy automático no GitHub, basta dar `push` no repositório ligado a ele que o site atualiza sozinho.
6. Mande o link no grupo do WhatsApp dos ADMs. Ninguém precisa ter o Muse instalado — abre no navegador do celular.

## Testar antes de mandar para os ADMs

1. Abra o link do Netlify no seu celular.
2. Adicione 2–3 jogadores de teste, confirme, sorteie, marque um gol, marque um pagamento e lance uma despesa.
3. Abra o mesmo link em outro celular/navegador: os jogadores e os dados devem aparecer iguais (modo compartilhado).
4. Se aparecer o aviso "Modo local", volte ao Passo 2 — as chaves do Supabase não foram salvas ou o deploy não atualizou.
5. Depois do teste, exclua os jogadores de teste (o app começa do zero mesmo).

## Segurança — leia isto

- A chave `anon public` é feita para ficar no aplicativo, mas as regras do arquivo `supabase-schema.sql` deixam **qualquer pessoa com o link ler e escrever** no banco. Isso é aceitável para começar com 4 ADMs de confiança.
- Para o futuro (SaaS): troque por login (Supabase Auth) e políticas por usuário, e não deixe o banco aberto. Não coloque dados sensíveis (CPF, senhas) neste banco.
- Faça backup de vez em quando: no Supabase, **Table Editor** > `app_state` > exporte, ou use o CSV do caixa dentro do app.

## Se algo der errado

- **Página em branco:** confira se `index.html`, `app.js` e `config.js` estão na mesma pasta e se o `config.js` não tem erro de aspas.
- **"Modo local" mesmo com chaves:** limpe o cache / recarregue, confira se o deploy do Netlify terminou e se a URL/chave foram coladas sem espaço.
- **Erro no SQL:** rode o `supabase-schema.sql` de novo; ele usa `if not exists` e pode ser rodado mais de uma vez.
- **Dados de um ADM não aparecem para o outro:** os dois precisam abrir o **mesmo link** do Netlify e o Supabase precisa estar configurado. Recarregue a página.
