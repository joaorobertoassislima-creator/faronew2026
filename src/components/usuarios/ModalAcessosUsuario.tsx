import { Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ROTULOS_NIVEL,
  ROTULOS_PAPEIS,
  type AcessoUsuario,
  type NivelAcesso,
} from "@/lib/permissoes";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  nomeUsuario: string;
  papeis: string[];
  acessos: AcessoUsuario[];
  carregando: boolean;
}

const VARIANTE_NIVEL: Record<NivelAcesso, "success" | "outline" | "muted"> = {
  total: "success",
  operacao: "outline",
  consulta: "muted",
  nenhum: "muted",
};

export default function ModalAcessosUsuario({
  aberto,
  aoFechar,
  nomeUsuario,
  papeis,
  acessos,
  carregando,
}: Props) {
  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-border bg-background shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">Acessos de {nomeUsuario}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {papeis.length === 0
                ? "Usuário sem papel atribuído."
                : papeis.map((papel) => ROTULOS_PAPEIS[papel] ?? papel).join(" • ")}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={aoFechar} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Calculando acessos...
            </div>
          ) : acessos.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Este usuário não possui acesso a nenhum módulo do sistema.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Módulo</th>
                  <th className="px-2 py-2 font-medium">Nível</th>
                </tr>
              </thead>
              <tbody>
                {acessos.map((acesso) => (
                  <tr key={acesso.moduloId} className="border-b border-border/60 last:border-0">
                    <td className="px-2 py-2">
                      <div className="font-medium">{acesso.titulo}</div>
                      {acesso.descricao ? (
                        <div className="text-xs text-muted-foreground">{acesso.descricao}</div>
                      ) : null}
                    </td>
                    <td className="px-2 py-2">
                      <Badge variant={VARIANTE_NIVEL[acesso.nivel]}>
                        {ROTULOS_NIVEL[acesso.nivel]}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex justify-end border-t border-border px-5 py-3">
          <Button variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}
