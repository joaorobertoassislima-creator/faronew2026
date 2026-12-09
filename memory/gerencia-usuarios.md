# Gerência de usuários

- Criação, edição e redefinição de senha de usuários acontecem na Edge Function `gerenciar-usuarios` (verify_jwt ligado).
- A senha nunca trafega para o navegador: o front chama a função e a função usa a API administrativa do Auth.
- O front (src/lib/usuarios.ts) sempre tenta a Edge Function primeiro; se ela estiver indisponível (rede/function caída), cai para o RPC `atualizar_usuario` do banco, que também é SECURITY DEFINER e só aceita administrador.
- A função aceita nomes de campo tolerantes: acao/action, usuario_id/user_id, papeis/roles, senha/password.
- `profiles.departamento_id` é UUID: o front só envia o ID quando o valor tem formato de UUID válido, senão envia null (evita erro de tipo na gravação).
- A senha mínima exigida é de 8 caracteres.
- `auth.users` não tem coluna `full_name`: o nome do usuário fica em `public.profiles.nome` e em `raw_user_meta_data ->> 'nome'`. Os gatilhos do banco (`fn_criar_notificacoes_novo_usuario` e `handle_novo_usuario`) leem o nome de `raw_user_meta_data` para não quebrar a gravação de papéis com "column full_name does not exist".
