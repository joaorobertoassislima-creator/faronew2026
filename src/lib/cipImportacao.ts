import { supabase } from "@/lib/supabase";
import { converterNumero, decodificarArquivo, parsearCsv } from "@/lib/pcaImportacao";

/**
 * Importador inteligente de CSV para o módulo CIP - Inadimplência.
 *
 * O arquivo é lido de forma genérica: a primeira linha traz os campos
 * (cabeçalho) e as linhas seguintes são os dados. O separador é detectado
 * automaticamente, o tipo de cada coluna é inferido pelo conteúdo e cada
 * coluna recebe um papel semântico (fornecedor, contrato, valor, ...),
 * também detectado pelo nome do campo.
 */

/** Tipo de dado inferido para uma coluna do CSV. */
export type TipoColuna = "texto" | "numero" | "moeda" | "data" | "documento";

/** Papel semântico que a coluna pode assumir no módulo de inadimplência. */
export type PapelColuna =
  | "nenhum"
  | "fornecedor"
  | "cnpj"
  | "contrato"
  | "valor"
  | "vencimento"
  | "situacao"
  | "nota"
  | "descricao";

/** Opções de papel oferecidas na tela de mapeamento. */
export const OPCOES_PAPEL: { valor: PapelColuna; rotulo: string }[] = [
  { valor: "nenhum", rotulo: "Sem papel" },
  { valor: "fornecedor", rotulo: "Fornecedor" },
  { valor: "cnpj", rotulo: "CNPJ/CPF" },
  { valor: "contrato", rotulo: "Contrato" },
  { valor: "valor", rotulo: "Valor" },
  { valor: "vencimento", rotulo: "Vencimento" },
  { valor: "situacao", rotulo: "Situação" },
  { valor: "nota", rotulo: "Nota fiscal" },
  { valor: "descricao", rotulo: "Descrição" },
];

export interface ColunaCip {
  /** Chave normalizada, usada como chave do registro. */
  chave: string;
  /** Cabeçalho original do arquivo. */
  rotulo: string;
  /** Tipo inferido pelo conteúdo das células. */
  tipo: TipoColuna;
  /** Papel semântico atribuído (detectado ou escolhido pelo usuário). */
  papel: PapelColuna;
}

export interface AnaliseCip {
  separador: string;
  cabecalhos: ColunaCip[];
  /** Linhas de dados (valores brutos, sem o cabeçalho). */
  linhas: string[][];
  avisos: string[];
  totalLinhas: number;
}

export interface ImportacaoCip {
  id: string;
  nome_arquivo: string;
  cabecalhos: ColunaCip[];
  linhas: Record<string, string>[];
  total_linhas: number;
  criado_em: string;
}

const SEPARADORES = [",", ";", "\t", "|"];

/** Normaliza um cabeçalho: minúsculas, sem acentos, apenas letras/números. */
export function normalizarChave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Detecta o separador do CSV comparando quantos campos cada linha possui
 * para os separadores mais comuns e escolhendo o mais consistente.
 */
export function detectarSeparadorInteligente(texto: string): {
  separador: string;
  matriz: string[][];
} {
  const limpo = texto.replace(/^\uFEFF/, "");
  let melhor = { separador: ",", matriz: parsearCsv(limpo, ",") };
  let melhorNota = -1;

  for (const separador of SEPARADORES) {
    const matriz = parsearCsv(limpo, separador);
    if (matriz.length === 0) continue;

    const contagens = new Map<number, number>();
    for (const linha of matriz.slice(0, 30)) {
      contagens.set(linha.length, (contagens.get(linha.length) ?? 0) + 1);
    }
    let modo = 0;
    let frequencia = 0;
    for (const [quantidade, ocorrencias] of contagens) {
      if (ocorrencias > frequencia || (ocorrencias === frequencia && quantidade > modo)) {
        modo = quantidade;
        frequencia = ocorrencias;
      }
    }
    if (modo < 2) continue;

    const nota = frequencia * 1000 + modo;
    if (nota > melhorNota) {
      melhorNota = nota;
      melhor = { separador, matriz };
    }
  }

  return melhor;
}

/** Infere o tipo da coluna a partir de uma amostra dos valores. */
export function inferirTipo(valores: string[]): TipoColuna {
  const limpos = valores.map((valor) => valor.trim()).filter((valor) => valor !== "");
  if (limpos.length === 0) return "texto";
  const amostra = limpos.slice(0, 80);

  const regexData = /^(\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}|\d{4}[/\-]\d{1,2}[/\-]\d{1,2})$/;
  if (amostra.every((valor) => regexData.test(valor))) return "data";

  const regexMoeda = /R\$|,\d{1,2}$|^\d{1,3}(\.\d{3})+,\d{2}$/;
  if (amostra.every((valor) => regexMoeda.test(valor))) return "moeda";

  if (amostra.every((valor) => /^-?\d+$/.test(valor))) {
    const tamanhos = new Set(amostra.map((valor) => valor.length));
    if (tamanhos.size === 1 && [11, 14].includes([...tamanhos][0])) return "documento";
    return "numero";
  }

  if (amostra.every((valor) => /^-?\d+[.,]\d{1,4}$/.test(valor))) return "numero";

  return "texto";
}

/** Regras de detecção do papel semântico a partir do nome do campo. */
const REGRAS_PAPEL: { papel: PapelColuna; termos: string[] }[] = [
  { papel: "cnpj", termos: ["cnpj", "cpf", "cnpjcpf"] },
  { papel: "contrato", termos: ["contrato", "ncontrato", "numerodocontrato", "processo"] },
  { papel: "valor", termos: ["valor", "valortotal", "total", "saldo", "atraso", "debito", "divida", "montante"] },
  { papel: "vencimento", termos: ["vencimento", "datavencimento", "vence", "data", "prazo"] },
  { papel: "situacao", termos: ["situacao", "status"] },
  { papel: "nota", termos: ["nota", "numeronota", "documento", "nfiscal"] },
  { papel: "descricao", termos: ["descricao", "historico", "observacao", "discriminacao", "objeto"] },
  { papel: "fornecedor", termos: ["fornecedor", "credor", "razaosocial", "razao", "prestador", "nome"] },
];

/** Descobre o papel semântico de uma coluna pelo nome do cabeçalho. */
export function detectarPapel(rotulo: string, tipo: TipoColuna): PapelColuna {
  const normalizado = normalizarChave(rotulo);
  if (!normalizado) return "nenhum";
  for (const regra of REGRAS_PAPEL) {
    if (regra.termos.some((termo) => normalizado === termo || normalizado.includes(termo))) {
      if (regra.papel === "valor" && tipo === "data") continue;
      return regra.papel;
    }
  }
  return "nenhum";
}

/**
 * Lê o arquivo: a primeira linha com campos vira o cabeçalho e o restante
 * são os dados. Detecta separador, tipos e papéis, apontando divergências.
 */
export function analisarArquivoCip(texto: string): AnaliseCip {
  const { separador, matriz } = detectarSeparadorInteligente(texto);
  const avisos: string[] = [];

  const linhasPreenchidas = matriz.filter((linha) => linha.some((celula) => celula.trim() !== ""));
  const cabecalhoBruto = linhasPreenchidas[0] ?? [];

  if (cabecalhoBruto.length === 0) {
    return { separador, cabecalhos: [], linhas: [], avisos: ["O arquivo está vazio."], totalLinhas: 0 };
  }

  const cabecalhos: ColunaCip[] = [];
  const usadas = new Map<string, number>();
  cabecalhoBruto.forEach((celula, indice) => {
    const rotulo = celula.trim() || `coluna_${indice + 1}`;
    let chave = normalizarChave(rotulo) || `coluna_${indice + 1}`;
    if (usadas.has(chave)) {
      const repeticoes = (usadas.get(chave) ?? 0) + 1;
      usadas.set(chave, repeticoes);
      chave = `${chave}_${repeticoes}`;
    } else {
      usadas.set(chave, 1);
    }
    cabecalhos.push({ chave, rotulo, tipo: "texto", papel: "nenhum" });
  });

  const corpo = linhasPreenchidas.slice(1);
  const linhas: string[][] = [];
  let divergentes = 0;

  corpo.forEach((celulas, posicao) => {
    const valores = cabecalhos.map((_, indice) => (celulas[indice] ?? "").trim());
    if (celulas.length !== cabecalhos.length) divergentes += 1;
    linhas.push(valores);
    void posicao;
  });

  if (divergentes > 0) {
    avisos.push(
      `${divergentes} linha(s) têm quantidade de colunas diferente do cabeçalho e foram ajustadas.`,
    );
  }

  cabecalhos.forEach((coluna, indice) => {
    const valores = linhas.map((linha) => linha[indice] ?? "");
    coluna.tipo = inferirTipo(valores);
    coluna.papel = detectarPapel(coluna.rotulo, coluna.tipo);
  });

  return { separador, cabecalhos, linhas, avisos, totalLinhas: linhas.length };
}

/** Converte as linhas brutas em registros indexados pela chave das colunas. */
export function linhasParaRegistros(
  cabecalhos: ColunaCip[],
  linhas: string[][],
): Record<string, string>[] {
  return linhas.map((valores) => {
    const registro: Record<string, string> = {};
    cabecalhos.forEach((coluna, indice) => {
      registro[coluna.chave] = valores[indice] ?? "";
    });
    return registro;
  });
}

/** Encontra a coluna que tem o papel semântico informado. */
export function colunaPorPapel(
  cabecalhos: ColunaCip[],
  papel: PapelColuna,
): ColunaCip | undefined {
  return cabecalhos.find((coluna) => coluna.papel === papel);
}

/** Converte um valor monetário/numérico do CSV para número. */
export function valorNumerico(valor: string): number | null {
  if (!valor || !valor.trim()) return null;
  return converterNumero(valor);
}

/** Converte datas em dd/mm/aaaa, aaaa-mm-dd ou ISO para aaaa-mm-dd. */
export function dataIso(valor: string): string | null {
  const texto = valor?.trim();
  if (!texto) return null;

  const iso = texto.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }

  const br = texto.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (br) {
    return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  }

  const tempo = Date.parse(texto);
  if (!Number.isNaN(tempo)) return new Date(tempo).toISOString().slice(0, 10);
  return null;
}

/** Gera um CSV de exemplo com os campos esperados pelo módulo. */
export function gerarModeloCip(): string {
  const cabecalho = [
    "fornecedor",
    "cnpj",
    "contrato",
    "valor",
    "vencimento",
    "situacao",
  ];
  const exemplos = [
    ["Construtora Exemplo Ltda", "12.345.678/0001-90", "205/2019", "87090,00", "10/03/2025", "Em aberto"],
    ["Materiales Beta S/A", "98.765.432/0001-10", "118/2024", "15400,50", "02/02/2025", "Vencido"],
  ];
  return [cabecalho.join(";"), ...exemplos.map((linha) => linha.join(";"))].join("\n");
}

/** Grava a importação (cabeçalho e dados) no banco. */
export async function salvarImportacaoCip(
  nomeArquivo: string,
  cabecalhos: ColunaCip[],
  linhas: string[][],
): Promise<{ dados: ImportacaoCip | null; erro: string | null }> {
  const registros = linhasParaRegistros(cabecalhos, linhas);
  const { data, error } = await supabase
    .from("cip_importacoes")
    .insert({
      nome_arquivo: nomeArquivo,
      cabecalhos,
      linhas: registros,
      total_linhas: registros.length,
    })
    .select("id,nome_arquivo,cabecalhos,linhas,total_linhas,criado_em")
    .single();

  if (error) return { dados: null, erro: error.message };
  return { dados: data as ImportacaoCip, erro: null };
}

/** Lista as importações já gravadas, da mais recente para a mais antiga. */
export async function listarImportacoesCip(): Promise<ImportacaoCip[]> {
  const { data, error } = await supabase
    .from("cip_importacoes")
    .select("id,nome_arquivo,cabecalhos,linhas,total_linhas,criado_em")
    .order("criado_em", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as ImportacaoCip[];
}

/** Remove uma importação já gravada. */
export async function removerImportacaoCip(id: string): Promise<string | null> {
  const { error } = await supabase.from("cip_importacoes").delete().eq("id", id);
  return error ? error.message : null;
}

/** Decodifica um arquivo binário respeitando a codificação original. */
export function decodificarCsv(conteudo: ArrayBuffer): string {
  return decodificarArquivo(conteudo);
}
