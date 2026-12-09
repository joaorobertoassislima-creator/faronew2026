import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";

/** Niveis de acesso por modulo, do mais restrito ao mais amplo. */
export type NivelAcesso = "nenhum" | "consulta" | "operacao" | "total";
export type NivelPermissao = NivelAcesso;

export type Papel =
  | "administrador"
  | "agente_compras"
  | "almoxarife"
  | "gestor_aprovador"
  | "servidor"
  | "auditor";

export interface ModuloSistema {
  id: string;
  titulo: string;
  rota: string | null;
  descricao: string | null;
  ordem: number;
  gerenciavel?: boolean;
}

export interface PermissaoModulo {
  modulo_id: string;
  papel: Papel;
  nivel: NivelAcesso;
}

export const EVENTO_PERMISSOES_ATUALIZADAS = "faro:permissoes-atualizadas";

/**
 * Rotas de uso pessoal (perfil e notificacoes): nao pertencem a nenhum modulo
 * do sistema e ficam liberadas para qualquer usuario autenticado.
 */
export const ROTAS_PESSOAIS = ["/perfil", "/notificacoes"];

/**
 * Rotas que ja possuem pagina implementada no sistema. E a fonte unica de
 * verdade para saber se um modulo do menu fica ativo (clicavel) ou marcado
 * como "em breve". Sub-rotas (ex.: "/pca/12/itens") herdam o modulo base.
 */
export const ROTAS_IMPLEMENTADAS = new Set([
  "/",
  "/requisicoes",
  "/almoxarife",
  "/estoque",
  "/entradas",
  "/fornecedores",
  "/catalogo-produtos",
  "/contratos",
  "/pca",
  "/cip",
  "/cadastros-basicos",
  "/usuarios",
]);

/** Informa se a rota (ou sua rota base) possui pagina implementada. */
export function rotaImplementada(rota: string): boolean {
  const alvo = normalizarRota(rota);
  if (ROTAS_IMPLEMENTADAS.has(alvo)) return true;
  return [...ROTAS_IMPLEMENTADAS].some(
    (base) => base !== "/" && alvo.startsWith(`${base}/`),
  );
}

function ehRotaPessoal(rota: string): boolean {
  const alvo = normalizarRota(rota);
  return ROTAS_PESSOAIS.some((item) => normalizarRota(item) === alvo);
}

const ORDEM_NIVEIS: NivelAcesso[] = ["nenhum", "consulta", "operacao", "total"];

function maiorNivel(niveis: NivelAcesso[]): NivelAcesso {
  let maior: NivelAcesso = "nenhum";
  for (const nivel of niveis) {
    if (ORDEM_NIVEIS.indexOf(nivel) > ORDEM_NIVEIS.indexOf(maior)) {
      maior = nivel;
    }
  }
  return maior;
}

/** Normaliza rotas para comparacao ("/PCA/" -> "/pca"). */
export function normalizarRota(rota: string): string {
  const semQuery = rota.split("?")[0].split("#")[0];
  const comBarra = semQuery.startsWith("/") ? semQuery : `/${semQuery}`;
  return comBarra.length > 1 ? comBarra.replace(/\/+$/, "") : comBarra;
}

/**
 * Descobre o modulo responsavel por uma rota. Rotas exatas vencem; caso nao
 * haja correspondencia exata, usa o modulo cuja rota e o prefixo mais longo
 * (ex.: "/pca/itens" cai em "/pca" e "/contratos/123" em "/contratos").
 */
export function moduloDaRota(
  modulos: ModuloSistema[],
  rota: string,
): ModuloSistema | null {
  const alvo = normalizarRota(rota);
  const exatos = modulos.filter((modulo) => modulo.rota && normalizarRota(modulo.rota) === alvo);
  if (exatos.length > 0) return exatos[0];

  let melhor: ModuloSistema | null = null;
  for (const modulo of modulos) {
    if (!modulo.rota) continue;
    const base = normalizarRota(modulo.rota);
    if (base === "/" || alvo === base) continue;
    if (alvo.startsWith(`${base}/`)) {
      if (!melhor || normalizarRota(melhor.rota as string).length < base.length) {
        melhor = modulo;
      }
    }
  }
  return melhor;
}

export interface ValorAcessos {
  modulos: ModuloSistema[];
  permissoes: PermissaoModulo[];
  papeis: Papel[];
  carregando: boolean;
  nivelDoModulo: (moduloId: string) => NivelAcesso | null;
  nivelDaRota: (rota: string) => NivelAcesso | null;
  podeAcessarRota: (rota: string) => boolean;
  /** Verdadeiro quando o usuario pode criar/editar/excluir no modulo (ou rota). */
  podeEditarModulo: (moduloOuRota: string) => boolean;
  nivelDoPapelNoModulo: (moduloId: string, papel: Papel) => NivelAcesso | null;
  recarregar: () => Promise<void>;
}

const AcessosContexto = createContext<ValorAcessos | null>(null);
export { AcessosContexto };

function useAcessosInterno(): ValorAcessos {
  const [modulos, setModulos] = useState<ModuloSistema[]>([]);
  const [permissoes, setPermissoes] = useState<PermissaoModulo[]>([]);
  const [papeis, setPapeis] = useState<Papel[]>([]);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [modulosRes, permissoesRes, sessaoRes] = await Promise.all([
        supabase
          .from("modulos_sistema")
          .select("id, titulo, rota, descricao, ordem, gerenciavel")
          .order("ordem", { ascending: true }),
        supabase.from("permissoes_modulo").select("modulo_id, papel, nivel"),
        supabase.auth.getUser(),
      ]);

      setModulos((modulosRes.data ?? []) as ModuloSistema[]);
      setPermissoes((permissoesRes.data ?? []) as PermissaoModulo[]);

      const uid = sessaoRes.data.user?.id;
      if (uid) {
        const { data: papeisUsuario } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", uid);
        setPapeis(
          (papeisUsuario ?? [])
            .map((linha) => linha.role as Papel)
            .filter((papel): papel is Papel => Boolean(papel)),
        );
      } else {
        setPapeis([]);
      }
    } catch {
      // Mantem o ultimo estado conhecido: a interface continua utilizavel.
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // Quando a matriz de permissoes muda (tela de Usuarios), o menu e as
  // paginas liberadas sao recalculadas imediatamente.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const aoAtualizar = () => {
      void recarregar();
    };
    window.addEventListener(EVENTO_PERMISSOES_ATUALIZADAS, aoAtualizar);
    return () =>
      window.removeEventListener(EVENTO_PERMISSOES_ATUALIZADAS, aoAtualizar);
  }, [recarregar]);

  const nivelDoPapelNoModulo = useCallback(
    (moduloId: string, papel: Papel): NivelAcesso | null => {
      const registros = permissoes.filter(
        (permissao) => permissao.modulo_id === moduloId && permissao.papel === papel,
      );
      if (registros.length === 0) return null;
      return maiorNivel(registros.map((registro) => registro.nivel));
    },
    [permissoes],
  );

  const nivelDoModulo = useCallback(
    (moduloId: string): NivelAcesso | null => {
      if (papeis.length === 0) return null;
      const niveis = papeis
        .map((papel) => nivelDoPapelNoModulo(moduloId, papel))
        .filter((nivel): nivel is NivelAcesso => nivel !== null);
      if (niveis.length === 0) return null;
      return maiorNivel(niveis);
    },
    [nivelDoPapelNoModulo, papeis],
  );

  const nivelDaRota = useCallback(
    (rota: string): NivelAcesso | null => {
      if (ehRotaPessoal(rota)) return "consulta";
      const modulo = moduloDaRota(modulos, rota);
      if (!modulo) return null;
      return nivelDoModulo(modulo.id);
    },
    [modulos, nivelDoModulo],
  );

  const podeAcessarRota = useCallback(
    (rota: string): boolean => {
      if (ehRotaPessoal(rota)) return true;
      const nivel = nivelDaRota(rota);
      return nivel !== null && nivel !== "nenhum";
    },
    [nivelDaRota],
  );

  const podeEditarModulo = useCallback(
    (moduloOuRota: string): boolean => {
      const alvo = normalizarRota(moduloOuRota);
      const nivel = alvo.startsWith("/") ? nivelDaRota(alvo) : nivelDoModulo(alvo);
      return nivel === "operacao" || nivel === "total";
    },
    [nivelDaRota, nivelDoModulo],
  );

  return useMemo(
    () => ({
      modulos,
      permissoes,
      papeis,
      carregando,
      nivelDoModulo,
      nivelDaRota,
      podeAcessarRota,
      podeEditarModulo,
      nivelDoPapelNoModulo,
      recarregar,
    }),
    [
      modulos,
      permissoes,
      papeis,
      carregando,
      nivelDoModulo,
      nivelDaRota,
      podeAcessarRota,
      podeEditarModulo,
      nivelDoPapelNoModulo,
      recarregar,
    ],
  );
}

/**
 * Contexto de acessos: le modulos e permissoes do banco e expoe o nivel do
 * usuario em cada modulo. O menu lateral e montado a partir daqui, de modo que
 * um item so aparece quando o usuario tem permissao no modulo correspondente.
 */
export function useAcessos(): ValorAcessos {
  const contexto = useContext(AcessosContexto);
  const interno = useAcessosInterno();
  return contexto ?? interno;
}

/** Provider opcional: mantem o contexto disponivel para a arvore inteira. */
export function AcessosProvider({ children }: { children: ReactNode }) {
  const valor = useAcessosInterno();
  return <AcessosContexto.Provider value={valor}>{children}</AcessosContexto.Provider>;
}

/** Alias mantido para compatibilidade com importacoes antigas. */
export const usePermissoes = useAcessos;
