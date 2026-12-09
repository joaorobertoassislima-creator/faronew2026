# Menu lateral por permissões

## Como funciona

- O menu lateral não é mais uma lista fixa no front: ele é montado a partir de
  `public.modulos_sistema` (coluna `rota` = endereço do item) e das permissões em
  `public.permissoes_modulo` (`modulo_id`, `papel`, `nivel`).
- Um item só aparece para o usuário quando algum papel dele tem nível diferente
  de `nenhum` naquele módulo. Nível `consulta` = somente leitura da página,
  `operacao` = pode criar/editar, `total` = pode excluir e gerenciar permissões.
- O cálculo do nível por módulo está em `src/lib/acessos.tsx`
  (`nivelDoModulo`, `nivelDaRota`, `podeAcessarRota`, `podeEditarModulo`); o layout
  consome esses valores em `src/components/layout/AppLayout.tsx`.
- Sub-rotas (`/pca/itens`, `/contratos/123`, `/cadastros-basicos`) são resolvidas
  pelo módulo pai cadastrado no banco.

## Banco

- `modulos_sistema`: módulos sem página pronta (`movimentacoes`, `atas`,
  `licitacoes`, `auditoria`) continuam cadastrados, mas aparecem no menu somente
  se o usuário tiver permissão; como ainda não há página, a rota é apenas acessada
  por quem tem permissão.
- `permissoes_modulo`: foi garantida uma linha para cada combinação
  módulo × papel (papéis: administrador, agente_compras, almoxarife,
  gestor_aprovador, servidor, auditor). Combinações sem acesso ficam com
  `nivel = 'nenhum'`, que não gera item de menu.
- Alterar permissões pela tela de Usuários é imediato: a matriz salva via
  `salvar_permissao_modulo` e o front recalcula o menu na hora (evento
  `faro:permissoes-atualizadas`, em `src/lib/acessos.tsx`).
- A tela inicial (`src/pages/Home.tsx`) segue a mesma regra: os cards de
  atalho são montados a partir de `modulos_sistema` e só aparecem para quem
  tem nível diferente de `nenhum` no módulo. Antes ela usava uma lista fixa
  por papel, o que ignorava a matriz.

## Ajustes de matriz (2026-12)

- `administrador` passou a `total` em todos os módulos (inclusive `atas`,
  `licitacoes`, `movimentacoes`, `cadastros` e `usuarios`).
- `movimentacoes`: `total` para `administrador` e `almoxarife`.
- `cadastros`: `consulta` para `gestor_aprovador` e `servidor`.
- `contratos`: o `almoxarife` mantém leitura compartilhada, mas perdeu as
  políticas de escrita (INSERT/UPDATE/DELETE) — o nível no módulo é
  `consulta`.

## Regra de dados

- Todos os usuários autenticados enxergam os dados cadastrados por qualquer
  pessoa (leitura compartilhada). A diferença entre os perfis é o nível de
  ação: acessar a página, operar (criar/editar) ou excluir.
