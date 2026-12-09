# Acesso compartilhado aos dados

Decisão do usuário: todos os usuários autenticados enxergam os dados alimentados por qualquer
outro usuário (ex.: importações de CSV da CIP feitas por um usuário aparecem para os demais).
A diferenciação entre os perfis fica em: acesso à página, editar, excluir etc.

## Implementação

- Banco: a função `public.aplicar_permissoes_modulo()` foi reescrita para criar, em toda tabela
  gerenciável, uma política de SELECT `leitura_compartilhada_<tabela>` com `using (true)`
  (qualquer usuário autenticado lê). As políticas de INSERT/UPDATE/DELETE continuam por papel,
  conforme o nível da matriz `permissoes_modulo`.
- Requisições: `requisicoes_leitura` e `requisicoes_itens_leitura` passaram a `using (true)`
  (antes só o dono, gestor, almoxarife e administrador enxergavam).
- Front: novo `src/lib/acessos.tsx` (AcessosProvider) lê `modulos_sistema` + `permissoes_modulo`
  e expõe `nivelDaRota`, `nivelDoModulo` e `podeEditarModulo`. O menu lateral (AppLayout), os
  atalhos da Home e o bloqueio de rota (App.tsx) passam a seguir a matriz de acessos.
- Páginas de Contratos, ContratoDetalhe, Fornecedores, PCA, PCAItens e CIP passaram a usar
  `podeEditarModulo(...)` em vez de checar papel diretamente.

## Observação

A matriz é a fonte de verdade: `salvar_permissao_modulo` chama `aplicar_permissoes_modulo`,
então qualquer ajuste de nível na tela de Usuários refleta nas políticas do banco.
