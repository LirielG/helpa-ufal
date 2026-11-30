# Helpa — Backend

API REST do **Helpa** construída com Node.js, Express, TypeScript e Prisma (PostgreSQL).

## Pré-requisitos

- **Node.js** 22+
- **PostgreSQL** 15+

---

## Executando em Produção

Em um servidor com Node.js, PostgreSQL e um arquivo `.env` (ou variáveis de ambiente do host) configurado:

```bash
# 1. Instala as dependências de forma reprodutível (e roda `prisma generate` via postinstall)
npm ci

# 2. Compila o TypeScript para `dist/` (excluindo testes) e resolve os aliases `@/`
npm run build

# 3. Aplica todas as migrations pendentes no banco de dados
npm run db:migrate

# 4. Cria (ou atualiza) apenas o usuário gestor inicial a partir de ADMIN_*
npx prisma db seed

# 5. Inicia o servidor HTTP compilado (`node dist/server.js`)
npm run start
```

> **Nota sobre o seed:** `npx prisma db seed` cria exclusivamente a conta do gestor (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`, `ADMIN_REGISTRATION_CODE`, `ADMIN_CNDB` e opcionalmente `ADMIN_COURSE`). O `upsert` do gestor **não sobrescreve a senha** (`passwordHash`) se o usuário com `ADMIN_EMAIL` já existir no banco (atualiza apenas nome, perfil de gestor e dados docentes); portanto, alterar `ADMIN_PASSWORD` e rodar o seed novamente não muda a senha de um gestor já criado. As atividades fictícias de demonstração ficam no script `npm run db:seed:demo`, que se recusa a rodar quando `NODE_ENV=production`.
>
> O seed valida o ambiente com o mesmo [`src/config/env.ts`](src/config/env.ts) do servidor. Por isso, com `NODE_ENV=production`, ele também exige `MAIL_FROM` e, sem as variáveis `GMAIL_*`, `SMTP_HOST`, `SMTP_USER` e `SMTP_PASS`, mesmo sem enviar e-mail: rode-o com as mesmas variáveis do servidor.

---

## Desenvolvimento Local

```bash
# Instalar dependências
npm install

# Aplicar migrations em desenvolvimento
npx prisma migrate dev

# Criar gestor + 5 atividades futuras de demonstração (apenas fora de produção)
npm run db:seed:demo

# Iniciar servidor em modo watch
npm run dev
```

### Testes

```bash
# Testes unitários
npm test

# Subir banco de testes de integração (Docker) e rodar testes de integração
npm run test:db:up
npm run test:integration
```

---

## Variáveis de Ambiente

Todas as variáveis são validadas na inicialização em [`src/config/env.ts`](src/config/env.ts). Se alguma variável obrigatória estiver ausente ou inválida, o servidor falha imediatamente no boot.

| Variável                  | Obrigatória?                      | Default                                                                   | O que muda em produção / Observações                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| :------------------------ | :-------------------------------- | :------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                | Não                               | `"development"`                                                           | Definir como **`production`**. Ativa `secure: true` no cookie de sessão (exigindo HTTPS). Aceita `development`, `test` ou `production`.                                                                                                                                                                                                                                                                                                                                                                           |
| `PORT`                    | Não                               | `3333`                                                                    | Porta HTTP na qual a API escuta (ou a porta injetada pelo provedor de hospedagem).                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `DATABASE_URL`            | **Sim**                           | —                                                                         | URL de conexão com o banco PostgreSQL de produção (`postgresql://USER:PASSWORD@HOST:5432/DB?schema=public`).                                                                                                                                                                                                                                                                                                                                                                                                      |
| `JWT_SECRET`              | **Sim**                           | —                                                                         | Segredo para assinar tokens JWT (mínimo de **32 caracteres**). Em produção, deve ser um valor aleatório forte e exclusivo.                                                                                                                                                                                                                                                                                                                                                                                        |
| `JWT_EXPIRES_IN`          | Não                               | `"1d"`                                                                    | Tempo de validade do JWT e `maxAge` do cookie de sessão (formato `ms`, ex.: `"1d"`, `"12h"`).                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `CORS_ORIGIN`             | Não                               | `"http://localhost:5173"`                                                 | Em produção, definir com a origem pública do frontend (`https://seu-frontend.dominio.br`). Validada como URL `http(s)` e normalizada para `scheme://host[:port]`.                                                                                                                                                                                                                                                                                                                                                 |
| `APP_PUBLIC_URL`          | Não                               | `"http://localhost:5173"`                                                 | Em produção, definir com a URL pública do frontend (`https://seu-frontend.dominio.br`), usada para montar o link de validação impresso no QR Code dos certificados em PDF. Deve ser só a origem: remove barra final e recusa path, usuário e senha, query string ou fragmento (`#`).                                                                                                                                                                                                                              |
| `COOKIE_SAME_SITE`        | Não                               | `"strict"`                                                                | Política `SameSite` do cookie de sessão (`strict`, `lax` ou `none`). Em produção, se o frontend e a API estiverem em **sites/domínios diferentes**, deve ser **`none`**, que só funciona sobre **HTTPS** (`NODE_ENV=production` liga o atributo `secure` do cookie).                                                                                                                                                                                                                                              |
| `SIGAA_SYNC_ENABLED`      | Não                               | `true`                                                                    | Habilita (`true`) ou desabilita (`false`) a sincronização de ações de extensão públicas do SIGAA.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `SIGAA_BASE_URL`          | Não                               | `"https://sigaa.sig.ufal.br/sigaa/public/extensao/consulta_extensao.jsf"` | URL da página pública de consulta de ações de extensão do SIGAA.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `SIGAA_CACHE_TTL_HOURS`   | Não                               | `12`                                                                      | Tempo de vida (em horas, inteiro positivo) do cache das atividades sincronizadas do SIGAA.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `ADMIN_EMAIL`             | **Sim no seed** (opcional na API) | —                                                                         | E-mail válido do gestor inicial criado por `npx prisma db seed`. Se faltar no momento do seed, o script falha com erro claro.                                                                                                                                                                                                                                                                                                                                                                                     |
| `ADMIN_PASSWORD`          | **Sim no seed** (opcional na API) | —                                                                         | Senha do gestor inicial (mínimo de **8 caracteres**) usada na criação por `npx prisma db seed` (não sobrescreve a senha se o gestor já existir).                                                                                                                                                                                                                                                                                                                                                                  |
| `ADMIN_FULL_NAME`         | **Sim no seed** (opcional na API) | —                                                                         | Nome completo do gestor inicial (1 a 120 caracteres) usado por `npx prisma db seed`.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `ADMIN_REGISTRATION_CODE` | **Sim no seed** (opcional na API) | —                                                                         | Matrícula/SIAPE docente do gestor inicial usada por `npx prisma db seed`.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `ADMIN_CNDB`              | **Sim no seed** (opcional na API) | —                                                                         | Código CNDB docente do gestor inicial usado por `npx prisma db seed`.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ADMIN_COURSE`            | Não (opcional no seed e na API)   | —                                                                         | Curso vinculado ao registro docente do gestor inicial (se omitida no seed, fica `null`).                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `SMTP_HOST`               | **Sim em produção sem Gmail API** | —                                                                         | Servidor SMTP do provedor de e-mail. Ignorada quando as variáveis `GMAIL_*` estão definidas. Em produção, é recusado se apontar para `ethereal.email` (o Ethereal nunca entrega). Em `development`/`test`, sem ela os e-mails vão para uma conta de teste Ethereal criada no primeiro envio, e a URL de visualização de cada e-mail aparece no log.                                                                                                                                                               |
| `SMTP_PORT`               | Não                               | `587`                                                                     | Porta do servidor SMTP.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `SMTP_SECURE`             | Não                               | `true` com `SMTP_PORT=465`, `false` nas outras portas                     | `true` para TLS direto (porta 465); `false` usa STARTTLS. Se omitida, segue a porta.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `SMTP_USER`               | **Sim em produção sem Gmail API** | —                                                                         | Login SMTP. Fora de produção, se omitida com `SMTP_HOST` definido, o envio é feito sem autenticação.                                                                                                                                                                                                                                                                                                                                                                                                              |
| `SMTP_PASS`               | **Sim em produção sem Gmail API** | —                                                                         | Senha SMTP.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `MAIL_FROM`               | **Sim em produção**               | —                                                                         | Remetente dos e-mails (ex.: `Helpa <no-reply@dominio>`). Separado de `SMTP_USER`: com Brevo, por exemplo, o login é um endereço interno e o remetente precisa ser um endereço verificado. Com a Gmail API, use o endereço da conta autenticada (ex.: `Helpa <helpa.ufal@gmail.com>`): o Gmail troca qualquer outro pelo da conta, a menos que seja um alias "Enviar como" verificado. Fora de produção, se omitida, o remetente é `Helpa <no-reply@helpa.local>` (com o Ethereal ou com um `SMTP_HOST` definido). |
| `GMAIL_CLIENT_ID`         | Não                               | —                                                                         | ID do cliente OAuth do Google Cloud. As três `GMAIL_*` vão juntas: definir só parte delas é recusado. Com as três, os e-mails saem por HTTPS pela Gmail API, e as `SMTP_*` são ignoradas; em produção, elas substituem `SMTP_HOST`, `SMTP_USER` e `SMTP_PASS`. Ver [Envio pela Gmail API](#envio-pela-gmail-api).                                                                                                                                                                                                 |
| `GMAIL_CLIENT_SECRET`     | Não                               | —                                                                         | Segredo do cliente OAuth.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GMAIL_REFRESH_TOKEN`     | Não                               | —                                                                         | Refresh token da conta remetente, com o escopo `gmail.send`. A App Password do Gmail não serve aqui.                                                                                                                                                                                                                                                                                                                                                                                                              |

### Envio pela Gmail API

Use quando a hospedagem bloqueia as portas SMTP de saída. O envio passa a ser feito por HTTPS, pela própria conta do Gmail, então o remetente e a reputação de entrega continuam os do Gmail.

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative a **Gmail API**.
2. Em **Google Auth Platform**, configure a tela de consentimento como **External**, adicione o escopo `https://www.googleapis.com/auth/gmail.send` e **publique o app** (status "In production"). Em "Testing", o refresh token expira em 7 dias. Para uso só da própria conta, o app não precisa passar pela verificação do Google: ao autorizar, basta seguir pelo aviso de app não verificado.
3. Em **Clients**, crie um cliente OAuth do tipo **Web application** com `https://developers.google.com/oauthplayground` como URI de redirecionamento. Guarde o ID e o segredo.
4. No [OAuth 2.0 Playground](https://developers.google.com/oauthplayground), abra a engrenagem, marque **Use your own OAuth credentials** e informe o ID e o segredo. Autorize o escopo `https://www.googleapis.com/auth/gmail.send` logado na conta remetente e clique em **Exchange authorization code for tokens**. O **refresh token** gerado é o `GMAIL_REFRESH_TOKEN`.
5. Defina `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` e `MAIL_FROM` com o endereço da conta. As variáveis `SMTP_*` podem ser removidas.

Trocar a senha da conta ou remover o acesso do app em [myaccount.google.com/permissions](https://myaccount.google.com/permissions) revoga o refresh token. Os envios passam a falhar com `invalid_grant` no log, e é preciso repetir o passo 4. Uma conta Gmail comum envia até cerca de 500 destinatários por dia.

### Regra do Cookie de Sessão (`COOKIE_SAME_SITE` e HTTPS)

A autenticação utiliza um cookie `httpOnly` configurado em [`src/config/auth-cookie.ts`](src/config/auth-cookie.ts):

- **Mesmo site (same-site):** Quando o frontend e a API compartilham o mesmo domínio registrável (ex.: `helpa.ufal.br` e `api.helpa.ufal.br`), `COOKIE_SAME_SITE=strict` (default) ou `lax` funciona normalmente.
- **Sites diferentes (cross-site):** Quando o frontend e a API estão hospedados em domínios distintos (ex.: frontend em `helpa.vercel.app` e API em `helpa-api.onrender.com`), o navegador bloqueia o envio do cookie em requisições `fetch`/`XHR` com `credentials: "include"` a menos que `COOKIE_SAME_SITE=none` seja configurado.
- **Exigência de HTTPS:** Os navegadores rejeitam cookies com `SameSite=None` se não tiverem o atributo `Secure`. A API ativa `secure: true` automaticamente quando `NODE_ENV=production`; portanto, `COOKIE_SAME_SITE=none` exige `NODE_ENV=production` e tráfego via **HTTPS**.
