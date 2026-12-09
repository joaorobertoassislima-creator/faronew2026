import { supabase } from "@/lib/supabase";
import type { Papel } from "@/lib/auth";

export type NivelAcesso = "total" | "operacao" | "consulta" | "nenhum";

export const NIVEL_Acesso: NivelAcesso[] = ["total", "operacao", "consulta", "nenhum"];

export const ROTULOS_NIVEL: Record<NivelAcesso, string> = {
  total: "Total",
  operacao: "Operação",
  consulta: "Consulta",
  nenhum: "Sem acesso",
};

export const ROTULOS_PAPEIS: Record<string, string> = {
  administrador: "Administrador",
  agente_compras: "Agente de Compras",
  almoxarife: "Almoxarife",
  gestor_aprovador: "Gestor Aprovador",
  auditor: "Auditor",
  servidor: "Servidor",
};

export const DESCRICOES_PAPEIS: Record<string, string> = {
  administrador:
    "Acesso total a todas as áreas do sistema, incluindo usuários, permissões e configurações.",
  agente_compras:
    "Contratos, fornecedores, PCA, catálogo de produtos e análise da inadimplência (CIP).",
  almoxarife:
    "Painel de atendimento de requisições, estoque, entradas de produtos e consulta de contratos.",
  gestor_aprovador:
    "Análise e aprovação de requisições de material e consulta de cadastros e catálogo.",
  auditor:
    "Consulta de contratos, PCA, CIP, requisições e estoque, sem alterar registros.",
  servidor: "Abertura de requisições de material e consulta de catálogo e cadastros.",
};

export const ROTULOS_COMANDO: Record<string, string> = {
  SELECT: "Leitura",
  INSERT: "Inserção",
  UPDATE: "Atualização",
  DELETE: "Exclusão",
  ALL: "Tudo",
};

export interface LinhaMatriz {
  id: string;
  titulo: string;
  rota: string | null;
  descricao: string | null;
  ordem: number;
  gerenciavel: boolean;
  niveis: Record<string, NivelAcesso>;
}

export interface AcessoUsuario {
  moduloId: string;
  titulo: string;
  rota: string | null;
  descricao: string | null;
  nivel: NivelAcesso;
}

interface ModuloRow {
  id: string;
  titulo: string;
  rota: string | null;
  descricao: string | null;
  ordem: number;
  gerenciavel: boolean;
}

interface PermissaoRow {
  modulo_id: string;
  papel: Papel | string;
  nivel: NivelAcesso;
}

function nivelValido(valor: unknown): NivelAcesso {
  if (valor === "total" || valor === "operacao" || valor === "consulta" || valor === "nenhum") {
    return valor;
  }
  return "nenhum";
}

export async function listarMatriz(): Promise<LinhaMatriz[]> {
  const [modulos, permissoes] = await Promise.all([
    supabase
      .from("modulos_sistema")
      .select("id, titulo, rota, descricao, ordem, gerenciavel")
      .order("ordem", { ascending: true }),
    supabase.from("permissoes_modulo").select("modulo_id, papel, nivel"),
  ]);

  if (modulos.error) throw modulos.error;
  if (permissoes.error) throw permissoes.error;

  const linhas = (modulos.data ?? []) as ModuloRow[];
  const regras = (permissoes.data ?? []) as PermissaoRow[];

  return linhas.map((modulo) => {
    const niveis: Record<string, NivelAcesso> = {};
    for (const regra of regras) {
      if (regra.modulo_id !== modulo.id) continue;
      niveis[String(regra.papel)] = nivelValido(regra.nivel);
    }
    return {
      id: modulo.id,
      titulo: modulo.titulo,
      rota: modulo.rota,
      descricao: modulo.descricao,
      ordem: modulo.ordem,
      gerenciavel: modulo.gerenciavel,
      niveis,
    };
  });
}

export async function salvarPermissao(
  moduloId: string,
  papel: Papel,
  nivel: NivelAcesso,
): Promise<string | null> {
  const { error } = await supabase.rpc("salvar_permissao_modulo", {
    p_modulo_id: moduloId,
    p_papel: papel,
    p_nivel: nivel,
  });

  if (error) return error.message;
  return null;
}

export async function listarAcessosUsuario(
  usuarioId: string,
  papeis: string[],
): Promise<AcessoUsuario[]> {
  void usuarioId;

  const [modulos, permissoes] = await Promise.all([
    supabase
      .from("modulos_sistema")
      .select("id, titulo, rota, descricao, ordem, gerenciavel")
      .order("ordem", { ascending: true }),
    supabase.from("permissoes_modulo").select("modulo_id, papel, nivel"),
  ]);

  if (modulos.error) throw modulos.error;
  if (permissoes.error) throw permissoes.error;

  const linhas = (modulos.data ?? []) as ModuloRow[];
  const regras = (permissoes.data ?? []) as PermissaoRow[];
  const papeisUsuario = new Set(papeis);

  return linhas
    .map((modulo) => {
      const niveis = regras
        .filter((regra) => regra.modulo_id === modulo.id && papeisUsuario.has(String(regra.papel)))
        .map((regra) => nivelValido(regra.nivel));

      const melhor = niveis.includes("total")
        ? "total"
        : niveis.includes("operacao")
          ? "operacao"
          : niveis.includes("consulta")
            ? "consulta"
            : "nenhum";

      return {
        moduloId: modulo.id,
        titulo: modulo.titulo,
        rota: modulo.rota,
        descricao: modulo.descricao,
        nivel: melhor as NivelAcesso,
      };
    })
    .filter((acesso) => acesso.nivel !== "nenhum");
}
