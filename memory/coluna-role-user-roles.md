# Coluna de papel em `public.user_roles`

- A tabela `public.user_roles` tem as colunas `id`, `user_id`, `role` (tipo `user_role`) e `criado_em`.
- **Não existe** coluna `papel` nessa tabela. Ler `select("papel")` falha e, como o erro é engolido
  no carregamento dos acessos, o app fica sem nenhum papel: o menu lateral não mostra itens e a rota
  "/" responde "Acesso não liberado" — mesmo para administradores com papel correto no banco.
- Leitura correta (usada em `src/lib/auth.tsx` e `src/lib/acessos.tsx`):
  `supabase.from("user_roles").select("role").eq("user_id", uid)`.
- A função de banco `has_role(uid, papel)` também usa `ur.role`.
- Ao editar papéis pela tela de Usuários, o papel é gravado pela Edge Function `gerenciar-usuarios`.
