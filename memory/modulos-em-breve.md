# Regra dos módulos "Em breve" do menu e dos atalhos

## Regra
Um item de menu (ou card de atalho na Home) só fica **clicável** quando a rota do
módulo tem página implementada. A fonte única de verdade é
`ROTAS_IMPLEMENTADAS` / `rotaImplementada()` em `src/lib/acessos.tsx`.
Módulos sem página ficam inativos, com o selo **"Em breve"** e o tooltip
"Módulo ainda não disponível".

## Rotas com página implementada (App.tsx)
`/`, `/requisicoes`, `/almoxarife`, `/estoque`, `/entradas`, `/fornecedores`,
`/catalogo-produtos`, `/contratos`, `/pca`, `/cip`, `/cadastros-basicos`,
`/usuarios` (mais `/perfil` e `/notificacoes`, de uso pessoal).
Sub-rotas (`/contratos/:id`, `/pca/:catalogoId/itens`, `/pca/:catalogoId/importar`)
herdam o módulo base.

## Módulos ainda sem página (permanecem "Em breve")
`movimentacoes` (`/movimentacoes`), `atas` (`/atas`), `licitacoes` (`/licitacoes`)
e `auditoria` (`/auditoria`). No banco, `modulos_sistema.descricao` desses módulos
deve dizer "Módulo previsto para as próximas versões." — não usar "Módulo em
construção", para não confundir com indisponibilidade por permissão.

## Cuidado (erro já cometido)
A flag `disponivel` do item do menu **não** pode ser herdada de metadados
estáticos com comparação invertida (`metadados?.disponivel === false`), o que
marcava justamente as páginas existentes como "Em breve". Sempre calcular com
`rotaImplementada(rota)`.

## Onde é usado
- `src/components/layout/AppLayout.tsx` → menu lateral (item inativo + selo "Em breve").
- `src/pages/Home.tsx` → cards de atalho ("Acessar módulo" x "Em breve").

Permissão e disponibilidade são coisas distintas:
- **permissão** (matriz `permissoes_modulo`) define *quem* enxerga o item;
- **disponibilidade** (`ROTAS_IMPLEMENTADAS`) define se o item é clicável.
