import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export type NivelAcesso = "total" | "operacao" | "consulta" | "nenhum";

interface ModuloSistema {
  id: string;
  titulo: string;
  rota: string | null;
}

type NivelPorPapel = Record<string, NivelAcesso>;

interface AcessosContexto {
  modulos: ModuloSistema[];
  permissoes: Record<string, NivelPorPapel>;
  carregando: boolean;
  nivelDoModulo: (moduloId: string) => NivelAcesso | null;
  nivelDaRota: (rota: string) => NivelAcesso | null;
  podeAcessarRota: (rota: string) => boolean;
  podeEditarModulo: (moduloId: string) => boolean;
}

const Contexto = createContext<AcessosContexto | null>(null);

const ORDEM_NIVEIS: NivelAcesso[] = ["nenhum", "consulta", "operacao", "total"];

function nivelMaisAlto(niveis: NivelAcesso[]): NivelAcesso | null {
  let melhor: NivelAcesso | null = null;
  for (const nivel of niveis) {
    if (melhor === null || ORDEM_NIVEIS.indexOf(nivel) > ORDEM_NIVEIS.indexOf(melhor)) {
      melhor = nivel;
    }
  }
  return melhor;
}

export function AcessosProvider({ children }: { children: ReactNode }) {
  const { papeis } = useAuth();
  const [modulos, setModulos] = useState<ModuloSistema[]>([]);
  const [permissoes, setPermissoes] = useState<Record<string, NivelPorPapel>>({});
  const [carregando, setCarregando] = useState(true);

  const chavePapeis = papeis.join(",");

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      setCarregando(true);
      try {
        const [listaModulos, listaPermissoes] = await Promise.all([
          supabase
            .from("modulos_sistema")
            .select("id, titulo, rota")
            .order("ordem", { ascending: true }),
          supabase.from("permissoes_modulo").select("modulo_id, papel, nivel"),
        ]);

        if (cancelado) return;

        if (listaModulos.data) {
          setModulos(
            (listaModulos.data as ModuloSistema[]).filter(
              (modulo) => typeof modulo.rota === "string" && modulo.rota.length > 0,
            ),
          );
        }

        if (listaPermissoes.data) {
          const agrupado: Record<string, NivelPorPapel> = {};
          for (const linha of listaPermissoes.data as {
            modulo_id: string;
            papel: string;
            nivel: NivelAcesso;
          }[]) {
            if (!agrupado[linha.modulo_id]) agrupado[linha.modulo_id] = {};
            agrupado[linha.modulo_id][linha.papel] = linha.nivel;
          }
          setPermissoes(agrupado);
        }
      } catch {
        // Sem permissões carregadas, o acesso fica liberado e a edição fechada.
        if (!cancelado) setPermissoes({});
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    void carregar();
    return () => {
      cancelado = true;
    };
  }, [chavePapeis]);

  const valor = useMemo<AcessosContexto>(() => {
    const nivelDoModulo = (moduloId: string): NivelAcesso | null => {
      const porPapel = permissoes[moduloId];
      // Módulo sem nenhuma linha na matriz: não há regra, então o acesso é livre.
      if (!porPapel) return null;
      const niveis = papeis
        .map((papel) => porPapel[papel])
        .filter((nivel): nivel is NivelAcesso => Boolean(nivel));
      if (niveis.length === 0) return null;
      return nivelMaisAlto(niveis);
    };

    const nivelDaRota = (rota: string): NivelAcesso | null => {
      const modulo = modulos.find((item) => item.rota === rota);
      if (!modulo) return null;
      return nivelDoModulo(modulo.id);
    };

    const podeAcessarRota = (rota: string): boolean => {
      const nivel = nivelDaRota(rota);
      if (nivel === null) return true;
      return nivel !== "nenhum";
    };

    const podeEditarModulo = (moduloId: string): boolean => {
      const nivel = nivelDoModulo(moduloId);
      if (nivel === null) return false;
      return nivel === "total" || nivel === "operacao";
    };

    return {
      modulos,
      permissoes,
      carregando,
      nivelDoModulo,
      nivelDaRota,
      podeAcessarRota,
      podeEditarModulo,
    };
  }, [modulos, permissoes, carregando, papeis]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAcessos() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useAcessos precisa estar dentro de AcessosProvider");
  return ctx;
}
