import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export type NivelAcesso = "total" | "operacao" | "consulta" | "nenhum";

/**
 * Evento disparado quando a matriz de permissoes muda no banco.
 * O provider escuta este evento e recarrega a matriz, para que o menu e as
 * telas reflitam a nova configuracao sem exigir novo login.
 */
export const EVENTO_PERMISSOES_ATUALIZADAS = "faro:permissoes-atualizadas";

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
  atualizarPermissoes: () => Promise<void>;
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

  async function carregarMatriz() {
    setCarregando(true);
    try {
      const [listaModulos, listaPermissoes] = await Promise.all([
        supabase
          .from("modulos_sistema")
          .select("id, titulo, rota")
          .order("ordem", { ascending: true }),
        supabase.from("permissoes_modulo").select("modulo_id, papel, nivel"),
      ]);

      if (listaModulos.data) {
        setModulos(listaModulos.data as ModuloSistema[]);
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
      setPermissoes({});
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregarMatriz();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chavePapeis]);

  // Recarrega a matriz quando ela muda no banco (ex.: admin ajusta permissoes).
  useEffect(() => {
    function aoAlterarPermissoes() {
      void carregarMatriz();
    }
    window.addEventListener(EVENTO_PERMISSOES_ATUALIZADAS, aoAlterarPermissoes);
    return () => window.removeEventListener(EVENTO_PERMISSOES_ATUALIZADAS, aoAlterarPermissoes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chavePapeis]);

  const valor = useMemo<AcessosContexto>(() => {
    const nivelDoModulo = (moduloId: string): NivelAcesso | null => {
      // Módulo inexistente na matriz: não há regra, então o acesso é livre.
      if (!modulos.some((modulo) => modulo.id === moduloId)) return null;
      const porPapel = permissoes[moduloId] ?? {};
      const niveis = papeis
        .map((papel) => porPapel[papel])
        .filter((nivel): nivel is NivelAcesso => Boolean(nivel));
      // Módulo cadastrado na matriz, mas sem nenhuma regra para os papeis do
      // usuário: o usuário não tem acesso a ele.
      if (niveis.length === 0) return "nenhum";
      return nivelMaisAlto(niveis);
    };

    const nivelDaRota = (rota: string): NivelAcesso | null => {
      // A rota pode ser a de um módulo ou uma sub-rota dele (ex.: /contratos/123).
      const modulo = modulos
        .filter(
          (item) =>
            typeof item.rota === "string" &&
            item.rota.length > 0 &&
            (rota === item.rota || rota.startsWith(`${item.rota}/`)),
        )
        .sort((a, b) => (b.rota ?? "").length - (a.rota ?? "").length)[0];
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
      atualizarPermissoes: carregarMatriz,
    };
  }, [modulos, permissoes, carregando, papeis]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAcessos() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useAcessos precisa estar dentro de AcessosProvider");
  return ctx;
}
