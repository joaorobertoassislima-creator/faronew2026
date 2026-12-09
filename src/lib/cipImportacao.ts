import { supabase } from "@/lib/supabase";
import { converterNumero, decodificarArquivo, parsearCsv } from "@/lib/pcaImportacao";
import { formatarDataISO, formatarMoeda } from "@/lib/format";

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
  | "lancamento"
  | "parcela"
  | "situacao"
  | "nota"
  | "descricao"
  | "exercicio"
  | "periodo"
  | "instalacao"
  | "classe"
  | "classe2"
  | "endereco"
  | "bairro";

/** Opções de papel oferecidas na tela de mapeamento. */
export const OPCOES_PAPEL: { valor: PapelColuna; rotulo: string }[] = [
  { valor: "nenhum", rotulo: "Sem papel" },
  { valor: "fornecedor", rotulo: "Fornecedor / cliente" },
  { valor: "cnpj", rotulo: "CNPJ/CPF do cliente" },
  { valor: "contrato", rotulo: "Conta do contrato" },
  { valor: "valor", rotulo: "Valor" },
  { valor: "vencimento", rotulo: "Data de vencimento" },
  { valor: "lancamento", rotulo: "Data de lançamento" },
  { valor: "parcela", rotulo: "Parcela negociável" },
  { valor: "nota", rotulo: "Referência / nota" },
  { valor: "descricao", rotulo: "Descrição" },
  { valor: "situacao", rotulo: "Situação" },
  { valor: "exercicio", rotulo: "Exercício" },
  { valor: "periodo", rotulo: "Período de faturamento" },
  { valor: "instalacao", rotulo: "Instalação" },
  { valor: "classe", rotulo: "Classe" },
  { valor: "classe2", rotulo: "Classe 2" },
  { valor: "endereco", rotulo: "Endereço" },
  { valor: "bairro", rotulo: "Bairro" },
];

/**
 * Campos do arquivo de inadimplência da CIP, na ordem em que aparecem no
 * layout oficial. Servem para reconhecer automaticamente o papel de cada
 * coluna e para avisar quando algum campo esperado não veio no arquivo.
 */
export const CAMPOS_CIP: { campo: string; papel: PapelColuna; rotulo: string }[] = [
  { campo: "ParcNeg.", papel: "parcela", rotulo: "Parcela negociável" },
  { campo: "Referência", papel: "nota", rotulo: "Referência do documento" },
  { campo: "Instalação", papel: "instalacao", rotulo: "Instalação" },
  { campo: "Classe", papel: "classe", rotulo: "Classe" },
  { campo: "Classe2", papel: "classe2", rotulo: "Classe 2" },
  { campo: "Cta.contr.", papel: "contrato", rotulo: "Conta do contrato" },
  { campo: "Cliente3", papel: "fornecedor", rotulo: "Cliente (fornecedor)" },
  { campo: "Doc.Cliente", papel: "cnpj", rotulo: "Documento do cliente" },
  { campo: "Endereco", papel: "endereco", rotulo: "Endereço" },
  { campo: "Bairro", papel: "bairro", rotulo: "Bairro" },
  { campo: "Valor Original", papel: "valor", rotulo: "Valor original" },
  { campo: "Dt.Lcto", papel: "lancamento", rotulo: "Data de lançamento" },
  { campo: "Dt.Vcto", papel: "vencimento", rotulo: "Data de vencimento" },
  { campo: "Exercicio", papel: "exercicio", rotulo: "Exercício" },
  { campo: "PeriodoFat", papel: "periodo", rotulo: "Período de faturamento" },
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

/**
 * Reconhece o papel de uma coluna pelo nome oficial do campo da CIP.
 * Retorna "nenhum" quando o cabeçalho não corresponde a nenhum campo conhecido.
 */
export function mapearCampoOficial(rotulo: string): PapelColuna {
  const normalizado = normalizarChave(rotulo);
  if (!normalizado) return "nenhum";
  const oficial = CAMPOS_CIP.find((campo) => normalizarChave(campo.campo) === normalizado);
  return oficial ? oficial.papel : "nenhum";
}

/** Descobre o papel semântico de uma coluna pelo nome do cabeçalho. */
export function detectarPapel(rotulo: string, tipo: TipoColuna): PapelColuna {
  const normalizado = normalizarChave(rotulo);
  if (!normalizado) return "nenhum";

  const oficial = mapearCampoOficial(rotulo);
  if (oficial !== "nenhum") return oficial;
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

  const camposEncontrados = new Set(
    cabecalhoBruto.map((celula) => normalizarChave(celula.trim())),
  );
  const ausentes = CAMPOS_CIP.filter(
    (campo) => !camposEncontrados.has(normalizarChave(campo.campo)),
  ).map((campo) => campo.campo);
  if (ausentes.length > 0) {
    avisos.push(
      `Campo(s) do layout da CIP não encontrado(s) no arquivo: ${ausentes.join(", ")}.`,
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

/** Gera um CSV de exemplo com os campos do layout oficial da CIP. */
export function gerarModeloCip(): string {
  const cabecalho = CAMPOS_CIP.map((campo) => campo.campo);
  const exemplos = [
    [
      "1",
      "NF 12345",
      "SECRETARIA",
      "3",
      "1",
      "205/2019",
      "Construtora Exemplo Ltda",
      "12.345.678/0001-90",
      "Av. das Palmeiras, 100",
      "Centro",
      "87090,00",
      "01/02/2025",
      "10/03/2025",
      "2025",
      "03/2025",
    ],
    [
      "2",
      "NF 67890",
      "SECRETARIA",
      "3",
      "1",
      "118/2024",
      "Materiales Beta S/A",
      "98.765.432/0001-10",
      "Rua das Acácias, 45",
      "Jardim Aurora",
      "15400,50",
      "15/01/2025",
      "02/02/2025",
      "2025",
      "02/2025",
    ],
  ];
  return [cabecalho.join(";"), ...exemplos.map((linha) => linha.join(";"))].join("\n");
}

/** Quantidade de linhas gravadas por lote na tabela de registros. */
export const LOTE_GRAVACAO_CIP = 500;

/**
 * Grava a importação (cabeçalho e dados) no banco.
 *
 * Arquivos grandes (dezenas de milhares de linhas) não cabem em um único
 * insert: o banco cancela a instrução por tempo limite. Por isso o cabeçalho
 * vai para `cip_importacoes` e os dados são gravados em lotes na tabela
 * `cip_registros`.
 */
export async function salvarImportacaoCip(
  nomeArquivo: string,
  cabecalhos: ColunaCip[],
  linhas: string[][],
  aoProgredir?: (enviados: number, total: number) => void,
): Promise<{ dados: ImportacaoCip | null; erro: string | null }> {
  const registros = linhasParaRegistros(cabecalhos, linhas);

  const { data: cabecalho, error: erroCabecalho } = await supabase
    .from("cip_importacoes")
    .insert({
      nome_arquivo: nomeArquivo,
      cabecalhos,
      linhas: [],
      total_linhas: registros.length,
    })
    .select("id,nome_arquivo,cabecalhos,total_linhas,criado_em")
    .single();

  if (erroCabecalho) return { dados: null, erro: erroCabecalho.message };

  const importacaoId = (cabecalho as { id: string }).id;
  let enviados = 0;

  for (let inicio = 0; inicio < registros.length; inicio += LOTE_GRAVACAO_CIP) {
    const lote = registros.slice(inicio, inicio + LOTE_GRAVACAO_CIP).map((registro, indice) => ({
      importacao_id: importacaoId,
      ordem: inicio + indice,
      dados: registro,
    }));

    const { error: erroLote } = await supabase.from("cip_registros").insert(lote);

    if (erroLote) {
      // Importação incompleta: remove o que já foi gravado.
      await supabase.from("cip_registros").delete().eq("importacao_id", importacaoId);
      await supabase.from("cip_importacoes").delete().eq("id", importacaoId);
      return { dados: null, erro: erroLote.message };
    }

    enviados += lote.length;
    aoProgredir?.(enviados, registros.length);
  }

  return {
    dados: { ...(cabecalho as ImportacaoCip), linhas: [] },
    erro: null,
  };
}

/**
 * Carrega os registros (linhas) de uma importação, lendo a tabela em
 * páginas para não estourar o limite de linhas por requisição.
 */
export async function carregarRegistrosCip(
  importacaoId: string,
  totalEsperado?: number,
  aoProgredir?: (carregados: number, total: number) => void,
): Promise<Record<string, string>[]> {
  const pagina = 1000;
  const registros: Record<string, string>[] = [];
  let inicio = 0;
  const total = totalEsperado && totalEsperado > 0 ? totalEsperado : 0;

  for (;;) {
    const { data, error } = await supabase
      .from("cip_registros")
      .select("dados")
      .eq("importacao_id", importacaoId)
      .order("ordem", { ascending: true })
      .range(inicio, inicio + pagina - 1);

    if (error) throw new Error(error.message);

    const lote = (data ?? []) as { dados: Record<string, string> }[];
    registros.push(...lote.map((item) => item.dados));

    aoProgredir?.(registros.length, total || registros.length);

    if (lote.length < pagina) break;
    inicio += pagina;
  }

  if (registros.length === 0) {
    // Importações gravadas antes da tabela cip_registros: usa o campo antigo.
    const { data: legado, error: erroLegado } = await supabase
      .from("cip_importacoes")
      .select("linhas")
      .eq("id", importacaoId)
      .maybeSingle();

    if (erroLegado) throw new Error(erroLegado.message);
    return ((legado?.linhas ?? []) as Record<string, string>[]);
  }

  return registros;
}

/** Lista as importações já gravadas, da mais recente para a mais antiga. */
export async function listarImportacoesCip(): Promise<ImportacaoCip[]> {
  const { data, error } = await supabase
    .from("cip_importacoes")
    .select("id,nome_arquivo,cabecalhos,total_linhas,criado_em")
    .order("criado_em", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((item) => ({ ...(item as ImportacaoCip), linhas: [] }));
}

/** Remove uma importação já gravada. */
export async function removerImportacaoCip(id: string): Promise<string | null> {
  const { error } = await supabase.from("cip_importacoes").delete().eq("id", id);
  return error ? error.message : null;
}

/** Formata CNPJ/CPF sem formatação para exibição em tabela. */
export function formatarDocumento(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 14) {
    return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
  }
  if (digitos.length === 11) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
  }
  return valor;
}

/**
 * Formata uma célula do CSV para exibição, respeitando o papel semântico
 * (valor, documento) e o tipo inferido da coluna.
 */
export function formatarCelulaCip(valor: string, tipo: TipoColuna, papel: PapelColuna): string {
  // Campos de identificação (parcela, referência, instalação e conta do
  // contrato) são exibidos exatamente como vieram do arquivo, sem separador
  // de milhar ou qualquer outra máscara.
  if (papel === "parcela" || papel === "nota" || papel === "instalacao" || papel === "contrato") {
    return valor || "—";
  }
  if (papel === "valor") {
    const numero = valorNumerico(valor);
    return numero === null ? valor || "—" : formatarMoeda(numero);
  }
  if (papel === "cnpj") return valor ? formatarDocumento(valor) : "—";
  if (tipo === "moeda") {
    const numero = valorNumerico(valor);
    return numero === null ? valor || "—" : formatarMoeda(numero);
  }
  if (tipo === "data") {
    const iso = dataIso(valor);
    return iso ? formatarDataISO(iso) : valor || "—";
  }
  if (tipo === "documento") return valor ? formatarDocumento(valor) : "—";
  if (tipo === "numero") {
    const numero = valorNumerico(valor);
    return numero === null ? valor || "—" : numero.toLocaleString("pt-BR");
  }
  return valor || "—";
}

/** Registro do CSV com sua posição original na importação. */
export interface RegistroCip {
  registro: Record<string, string>;
  indice: number;
}

/** Agrupamento de registros pelo documento do cliente (Doc.Cliente). */
export interface GrupoCip {
  /** Chave de agrupamento (documento sem pontuação). */
  chave: string;
  /** Documento do cliente como veio no CSV. */
  documento: string;
  /** Documento formatado (CNPJ/CPF) para exibição. */
  documentoFormatado: string;
  /** Nome do cliente (fornecedor) identificado no grupo. */
  nome: string;
  /** Registros que pertencem ao grupo. */
  registros: RegistroCip[];
  /** Soma dos valores do grupo. */
  total: number;
  /** Quantidade de registros do grupo. */
  quantidade: number;
}

/**
 * Categoriza os registros pelo documento do cliente: registros com o mesmo
 * "Doc.Cliente" formam um grupo e os valores são somados.
 */
export function agruparPorDocumento(
  cabecalhos: ColunaCip[],
  registros: Record<string, string>[],
  opcoes: {
    colunaValor?: ColunaCip;
    colunaFornecedor?: ColunaCip;
    colunaDocumento?: ColunaCip;
    colunaContrato?: ColunaCip;
  } = {},
): GrupoCip[] {
  const { colunaValor, colunaFornecedor, colunaDocumento, colunaContrato } = opcoes;

  const grupos = new Map<string, GrupoCip>();

  registros.forEach((registro, indice) => {
    const documentoBruto = colunaDocumento ? (registro[colunaDocumento.chave] ?? "").trim() : "";
    const digitos = documentoBruto.replace(/\D/g, "");
    const chave = digitos || documentoBruto.toLowerCase() || "sem-documento";

    let grupo = grupos.get(chave);
    if (!grupo) {
      grupo = {
        chave,
        documento: documentoBruto,
        documentoFormatado: documentoBruto
          ? formatarDocumento(documentoBruto)
          : "Sem documento",
        nome:
          (colunaFornecedor ? (registro[colunaFornecedor.chave] ?? "").trim() : "") ||
          (documentoBruto ? documentoBruto : "Cliente não identificado"),
        registros: [],
        total: 0,
        quantidade: 0,
      };
      grupos.set(chave, grupo);
    }

    if (grupo.nome === "Cliente não identificado" && colunaFornecedor) {
      const nome = (registro[colunaFornecedor.chave] ?? "").trim();
      if (nome) grupo.nome = nome;
    }

    const valor = colunaValor ? valorNumerico(registro[colunaValor.chave] ?? "") ?? 0 : 0;
    grupo.total += valor;
    grupo.quantidade += 1;
    grupo.registros.push({ registro, indice });
  });

  const lista = [...grupos.values()];

  // Registros sem documento são agrupados pelo contrato, quando existir.
  if (!colunaDocumento && colunaContrato) {
    const porContrato = new Map<string, GrupoCip>();
    for (const grupo of lista) {
      const contrato = grupo.registros[0]?.registro[colunaContrato.chave] ?? "";
      const chave = contrato.trim().toLowerCase() || grupo.chave;
      const existente = porContrato.get(chave);
      if (existente) {
        existente.total += grupo.total;
        existente.quantidade += grupo.quantidade;
        existente.registros.push(...grupo.registros);
      } else {
        porContrato.set(chave, { ...grupo, chave });
      }
    }
    return [...porContrato.values()];
  }

  return lista.sort((a, b) => b.total - a.total);
}

/** Decodifica um arquivo binário respeitando a codificação original. */
export function decodificarCsv(conteudo: ArrayBuffer): string {
  return decodificarArquivo(conteudo);
}
