# Como ligar o Várzea Tech ao banco de dados (Supabase)

1. Crie uma conta grátis em https://supabase.com e clique em **New project** (região: São Paulo).
2. No projeto, abra **SQL Editor → New query**, cole todo o arquivo `banco.sql` e clique em **Run**.
3. Em **Authentication → Sign In / Providers → Email**, desligue **Confirm email**
   (assim a pessoa entra logo depois de se cadastrar; se deixar ligado, ela precisa clicar no link do e-mail).
4. Em **Authentication → URL Configuration**:
   - **Site URL**: o endereço do site (ex.: `https://seu-site.netlify.app`)
   - **Redirect URLs**: adicione `https://seu-site.netlify.app/**`
5. Em **Project Settings → API** (ou no botão **Connect**), copie a **Project URL** e a **anon / publishable key**
   e cole no arquivo `varzea-tech/config.js`.
6. Publique a pasta `varzea-tech` de novo no Netlify.

Pronto: o que uma pessoa cria aparece para todo mundo, em qualquer aparelho.
