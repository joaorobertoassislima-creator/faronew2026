import { Info, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  NIVEL_Acesso,
  ROTULOS_NIVEL,
  ROTULOS_PAPEIS,
  type LinhaMatriz,
  type NivelAcesso,
} from "@/lib/permissoes";
import type { Papel } from "@/lib/auth";

interface Props {
  matriz: LinhaMatriz[];
  aoSalvar: (moduloId: string, papel: Papel, nivel: NivelAcesso) => void | Promise<void>;
  salvando: boolean;
}

const PAPEIS_MATRIZ: Papel[] = [
  "administrador",
  "agente_compras",
  "almoxarife",
  "gestor_aprovador",
  "auditor",
  "servidor",
];

export default function MatrizPermissoes({ matriz, aoSalvar, salvando }: Props) {
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-2 p-4 sm:p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">Matriz de acessos por módulo</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Cada combinação de módulo e papel define o nível de operação no banco de dados.
            Total = leitura, inclusão, alteração e exclusão; Operação = leitura e alteração;
            Consulta = somente leitura; Sem acesso = nenhuma permissão na tabela.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {NIVEL_Acesso.map((nivel) => (
              <Badge key={nivel} variant="muted">
                {ROTULOS_NIVEL[nivel]}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {matriz.length === 0 ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando a matriz de acessos...
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-3 font-medium">Módulo</th>
                {PAPEIS_MATRIZ.map((papel) => (
                  <th key={papel} className="px-3 py-3 font-medium">
                    {ROTULOS_PAPEIS[papel] ?? papel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matriz.map((modulo) => (
                <tr key={modulo.id} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div>
                        <div className="font-medium">{modulo.titulo}</div>
                        {modulo.descricao ? (
                          <div className="text-xs text-muted-foreground">{modulo.descricao}</div>
                        ) : null}
                      </div>
                      {!modulo.gerenciavel ? (
                        <Badge variant="outline" title="Módulo com regras de acesso específicas">
                          <Lock className="mr-1 h-3 w-3" />
                          fixo
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  {PAPEIS_MATRIZ.map((papel) => {
                    const nivel = modulo.niveis[papel] ?? "nenhum";
                    return (
                      <td key={papel} className="px-3 py-3">
                        <select
                          aria-label={`Nível de ${ROTULOS_PAPEIS[papel] ?? papel} em ${modulo.titulo}`}
                          value={nivel}
                          disabled={salvando || !modulo.gerenciavel}
                          onChange={(evento) =>
                            void aoSalvar(
                              modulo.id,
                              papel,
                              evento.target.value as NivelAcesso,
                            )
                          }
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {NIVEL_Acesso.map((opcao) => (
                            <option key={opcao} value={opcao}>
                              {ROTULOS_NIVEL[opcao]}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Módulos marcados como fixos possuem regras próprias (por exemplo, requisições e
        cadastros) e não são alterados por esta matriz.
      </p>
    </div>
  );
}
