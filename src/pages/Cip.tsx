import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  FileWarning,
  Filter,
  Loader2,
  Percent,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { useAcessos } from "@/lib/acessos";
import ImportadorCip from "@/components/cip/ImportadorCip";
import ModalDetalheCip from "@/components/cip/ModalDetalheCip";
import {
  agruparPorDocumento,
  carregarRegistrosCip,
  colunaPorPapel,
  dataIso,
  listarImportacoesCip,
  removerImportacaoCip,
  type GrupoCip,
  type ImportacaoCip,
  valorNumerico,
} from "@/lib/cipImportacao";
import { formatarDataISO, formatarMoeda } from "@/lib/format";

/** Informa se a situação indica registro quitado. */
function situacaoQuitada(valor: string): boolean {
  return /liquid|quitado|pago|cancelad/i.test(valor ?? "");
}

/**
 * Caixinha de filtro por coluna, no mesmo esquema do painel do almoxarifado:
 * ícone de funil que abre um balão com o campo "Contém:".
 */
function FiltroColuna({
  ativo,
  onAplicar,
  onLimpar,
}: {
  ativo: boolean;
  onAplicar: (valor: string) => void;
  onLimpar: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");

  function aplicar() {
    onAplicar(texto.trim());
    setAberto(false);
  }

  function limpar() {
    setTexto("");
    onLimpar();
    setAberto(false);
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label="Filtrar coluna"
        onClick={(evento) => {
          evento.stopPropagation();
          setAberto((valor) => !valor);
        }}
        className={`ml-1 transition-colors ${
          ativo ? "text-primary" : "text-muted-foreground hover:text-primary"
        }`}
      >
        <Filter className="h-3.5 w-3.5" />
      </button>
      {aberto && (
        <span
          onClick={(evento) => evento.stopPropagation()}
          className="absolute left-0 top-full z-30 mt-1 w-56 cursor-default rounded-md border border-border bg-card p-3 text-left shadow-lg"
        >
          <span className="block text-xs font-semibold text-foreground">Filtrar</span>
          <label className="mt-2 block text-xs text-muted-foreground">Contém:</label>
          <Input
            autoFocus
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === "Enter") aplicar();
            }}
            className="mt-1 h-8 text-xs"
          />
          <span className="mt-3 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={limpar}
            >
              Limpar
            </Button>
            <Button type="button" size="sm" className="h-7 px-2 text-xs" onClick={aplicar}>
              Aplicar
            </Button>
          </span>
        </span>
      )}
    </span>
  );
}

/** Balão de filtro por faixa de valores (mínimo e máximo). */
function FiltroNumero({
  ativo,
  minimo,
  maximo,
  onAplicar,
  onLimpar,
}: {
  ativo: boolean;
  minimo: string;
  maximo: string;
  onAplicar: (minimo: string, maximo: string) => void;
  onLimpar: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [min, setMin] = useState(minimo);
  const [max, setMax] = useState(maximo);

  function aplicar() {
    onAplicar(min.trim(), max.trim());
    setAberto(false);
  }

  function limpar() {
    setMin("");
    setMax("");
    onLimpar();
    setAberto(false);
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label="Filtrar coluna"
        onClick={(evento) => {
          evento.stopPropagation();
          setAberto((valor) => !valor);
        }}
        className={`ml-1 transition-colors ${
          ativo ? "text-primary" : "text-muted-foreground hover:text-primary"
        }`}
      >
        <Filter className="h-3.5 w-3.5" />
      </button>
      {aberto && (
        <span
          onClick={(evento) => evento.stopPropagation()}
          className="absolute left-0 top-full z-30 mt-1 w-56 cursor-default rounded-md border border-border bg-card p-3 text-left shadow-lg"
        >
          <span className="block text-xs font-semibold text-foreground">Filtrar</span>
          <label className="mt-2 block text-xs text-muted-foreground">Mínimo:</label>
          <Input
            autoFocus
            value={min}
            onChange={(evento) => setMin(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === "Enter") aplicar();
            }}
            className="mt-1 h-8 text-xs"
          />
          <label className="mt-2 block text-xs text-muted-foreground">Máximo:</label>
          <Input
            value={max}
            onChange={(evento) => setMax(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === "Enter") aplicar();
            }}
            className="mt-1 h-8 text-xs"
          />
          <span className="mt-3 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={limpar}
            >
              Limpar
            </Button>
            <Button type="button" size="sm" className="h-7 px-2 text-xs" onClick={aplicar}>
              Aplicar
            </Button>
          </span>
        </span>
      )}
    </span>
  );
}

/**
 * CIP - Inadimplência
 *
 * Os registros chegam por importação de CSV: o arquivo é lido de forma
 * genérica (primeira linha = campos, demais linhas = dados) e os indicadores
 * são calculados a partir dos dados importados.
 */
export default function Cip() {
  const { podeEditarModulo } = useAcessos();
  // Importar e remover importações é uma operação do módulo CIP: apenas
  // quem tem o nível de edição na matriz de acessos consegue hacerlo.
  const podeEditar = podeEditarModulo("cip");
  const { toast } = useToast();

  const [importacoes, setImportacoes] = useState<ImportacaoCip[]>([]);
  const [selecionadaId, setSelecionadaId] = useState<string>("");
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [registros, setRegistros] = useState<Record<string, string>[]>([]);
  const [carregandoRegistros, setCarregandoRegistros] = useState(false);
  /** Percentual (0 a 100) do carregamento dos registros da importação. */
  const [progresso, setProgresso] = useState(0);

  const [periodo, setPeriodo] = useState("todos");
  const [situacao, setSituacao] = useState("todos");
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroDocumento, setFiltroDocumento] = useState("");
  const [filtroRegistros, setFiltroRegistros] = useState({ minimo: "", maximo: "" });
  const [filtroTotal, setFiltroTotal] = useState({ minimo: "", maximo: "" });
  const [grupoAberto, setGrupoAberto] = useState<GrupoCip | null>(null);

  const carregar = useCallback(async () => {
    try {
      const dados = await listarImportacoesCip();
      setImportacoes(dados);
      setSelecionadaId((atual) =>
        atual && dados.some((item) => item.id === atual) ? atual : (dados[0]?.id ?? ""),
      );
      setErroCarga(null);
    } catch (erro) {
      setErroCarga(erro instanceof Error ? erro.message : "Falha ao carregar as importações.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const selecionada = useMemo(
    () => importacoes.find((item) => item.id === selecionadaId) ?? importacoes[0] ?? null,
    [importacoes, selecionadaId],
  );

  const cabecalhos = selecionada?.cabecalhos ?? [];

  /**
   * As linhas da importação são carregadas sob demanda (em páginas), pois
   * arquivos grandes têm dezenas de milhares de registros.
   */
  useEffect(() => {
    let cancelado = false;

    if (!selecionada) {
      setRegistros([]);
      return;
    }

    setCarregandoRegistros(true);
    setProgresso(0);
    void carregarRegistrosCip(
      selecionada.id,
      selecionada.total_linhas,
      (carregados, total) => {
        if (cancelado) return;
        const percentual = total > 0 ? Math.min(100, Math.round((carregados / total) * 100)) : 0;
        setProgresso(percentual);
      },
    )
      .then((dados) => {
        if (!cancelado) {
          setRegistros(dados);
          setProgresso(100);
        }
      })
      .catch((erro) => {
        if (!cancelado) {
          setRegistros([]);
          setErroCarga(erro instanceof Error ? erro.message : "Falha ao carregar os registros.");
        }
      })
      .finally(() => {
        if (!cancelado) setCarregandoRegistros(false);
      });

    return () => {
      cancelado = true;
    };
  }, [selecionada]);

  const colunaValor = colunaPorPapel(cabecalhos, "valor");
  const colunaVencimento = colunaPorPapel(cabecalhos, "vencimento");
  const colunaSituacao = colunaPorPapel(cabecalhos, "situacao");
  const colunaFornecedor = colunaPorPapel(cabecalhos, "fornecedor");
  const colunaDocumento = colunaPorPapel(cabecalhos, "cnpj");
  const colunaContrato = colunaPorPapel(cabecalhos, "contrato");

  /**
   * Situação do registro: quando o arquivo não traz uma coluna de situação
   * (layout oficial da CIP), ela é deduzida pela data de vencimento.
   */
  const situacaoRegistro = useCallback(
    (registro: Record<string, string>): "quitado" | "vencido" | "aberto" => {
      if (colunaSituacao) {
        const texto = registro[colunaSituacao.chave] ?? "";
        if (situacaoQuitada(texto)) return "quitado";
        if (/vencid/i.test(texto)) return "vencido";
        return "aberto";
      }
      const vencimento = colunaVencimento
        ? dataIso(registro[colunaVencimento.chave] ?? "")
        : null;
      if (vencimento && new Date(`${vencimento}T23:59:59`) < new Date()) return "vencido";
      return "aberto";
    },
    [colunaSituacao, colunaVencimento],
  );

  const filtrados = useMemo(() => {
    const limite =
      periodo === "todos" ? null : new Date(Date.now() - Number(periodo) * 86400000);

    return registros.filter((registro) => {
      if (limite && colunaVencimento) {
        const vencimento = dataIso(registro[colunaVencimento.chave] ?? "");
        if (!vencimento) return false;
        if (new Date(`${vencimento}T23:59:59`) < limite) return false;
      }

      if (situacao !== "todos") {
        const atual = situacaoRegistro(registro);
        if (situacao === "aberto" && atual !== "aberto") return false;
        if (situacao === "vencido" && atual !== "vencido") return false;
        if (situacao === "quitado" && atual !== "quitado") return false;
      }

      return true;
    });
  }, [registros, periodo, situacao, colunaVencimento, situacaoRegistro]);

  /**
   * Categorização inteligente: os registros são agrupados pelo documento do
   * cliente (Doc.Cliente) e os valores de cada grupo são somados.
   */
  const grupos = useMemo(
    () =>
      agruparPorDocumento(cabecalhos, filtrados, {
        colunaValor,
        colunaFornecedor,
        colunaDocumento,
        colunaContrato,
      }),
    [cabecalhos, filtrados, colunaValor, colunaFornecedor, colunaDocumento, colunaContrato],
  );

  /**
   * Filtros por coluna da tabela de clientes: o nome e o documento usam
   * busca "contém" e os campos numéricos aceitam mínimo e máximo.
   */
  const gruposFiltrados = useMemo(() => {
    const nome = filtroCliente.trim().toLowerCase();
    const documento = filtroDocumento.trim().toLowerCase();
    const registrosMin = filtroRegistros.minimo.trim() ? Number(filtroRegistros.minimo) : null;
    const registrosMax = filtroRegistros.maximo.trim() ? Number(filtroRegistros.maximo) : null;
    const totalMin = filtroTotal.minimo.trim() ? Number(filtroTotal.minimo) : null;
    const totalMax = filtroTotal.maximo.trim() ? Number(filtroTotal.maximo) : null;

    return grupos.filter((grupo) => {
      if (nome && !grupo.nome.toLowerCase().includes(nome)) return false;
      if (
        documento &&
        !grupo.documentoFormatado.toLowerCase().includes(documento) &&
        !grupo.documento.toLowerCase().includes(documento)
      ) {
        return false;
      }
      if (registrosMin !== null && !Number.isNaN(registrosMin) && grupo.quantidade < registrosMin) {
        return false;
      }
      if (registrosMax !== null && !Number.isNaN(registrosMax) && grupo.quantidade > registrosMax) {
        return false;
      }
      if (totalMin !== null && !Number.isNaN(totalMin) && grupo.total < totalMin) return false;
      if (totalMax !== null && !Number.isNaN(totalMax) && grupo.total > totalMax) return false;
      return true;
    });
  }, [grupos, filtroCliente, filtroDocumento, filtroRegistros, filtroTotal]);

  const indicadores = useMemo(() => {
    let total = 0;
    let emAberto = 0;
    let inadimplentes = 0;

    for (const grupo of gruposFiltrados) {
      for (const item of grupo.registros) {
        const registro = item.registro;
        const valor = colunaValor ? valorNumerico(registro[colunaValor.chave] ?? "") ?? 0 : 0;
        total += valor;

        const situacaoAtual = situacaoRegistro(registro);
        if (situacaoAtual !== "quitado") {
          inadimplentes += 1;
          emAberto += valor;
        }
      }
    }

    const indice = total > 0 ? (emAberto / total) * 100 : 0;
    return { total, emAberto, inadimplentes, indice };
  }, [gruposFiltrados, colunaValor, situacaoRegistro]);

  const registrosFiltrados = useMemo(
    () => gruposFiltrados.reduce((soma, grupo) => soma + grupo.quantidade, 0),
    [gruposFiltrados],
  );

  /** Resumo dos filtros aplicados, exibido como etiquetas no topo da tabela. */
  const filtrosAtivos = useMemo(() => {
    const lista: { rotulo: string; valor: string }[] = [];

    if (filtroCliente.trim()) lista.push({ rotulo: "Cliente", valor: filtroCliente.trim() });
    if (filtroDocumento.trim()) lista.push({ rotulo: "Documento", valor: filtroDocumento.trim() });
    if (filtroRegistros.minimo.trim() || filtroRegistros.maximo.trim()) {
      lista.push({
        rotulo: "Registros",
        valor: `${filtroRegistros.minimo.trim() || "0"} a ${filtroRegistros.maximo.trim() || "∞"}`,
      });
    }
    if (filtroTotal.minimo.trim() || filtroTotal.maximo.trim()) {
      lista.push({
        rotulo: "Total",
        valor: `${filtroTotal.minimo.trim() || "0"} a ${filtroTotal.maximo.trim() || "∞"}`,
      });
    }
    if (periodo !== "todos") lista.push({ rotulo: "Período", valor: `${periodo} dias` });
    if (situacao !== "todos") lista.push({ rotulo: "Situação", valor: situacao });

    return lista;
  }, [filtroCliente, filtroDocumento, filtroRegistros, filtroTotal, periodo, situacao]);

  const limparFiltros = useCallback(() => {
    setFiltroCliente("");
    setFiltroDocumento("");
    setFiltroRegistros({ minimo: "", maximo: "" });
    setFiltroTotal({ minimo: "", maximo: "" });
    setPeriodo("todos");
    setSituacao("todos");
  }, []);

  const excluir = useCallback(
    async (id: string) => {
      const erro = await removerImportacaoCip(id);
      if (erro) {
        toast(erro, "erro");
        return;
      }
      toast("Importação removida", "sucesso");
      await carregar();
    },
    [carregar, toast],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">CIP - Inadimplência</h1>
          <p className="text-sm text-muted-foreground">
            Acompanhamento de fornecedores e contratos em situação de inadimplência.
          </p>
        </div>
        {carregando && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
      </div>

      {podeEditar && <ImportadorCip onImportado={carregar} />}

      {erroCarga && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{erroCarga}</p>
        </div>
      )}

      {importacoes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Importações realizadas</CardTitle>
            <CardDescription>Escolha o arquivo carregado que deve ser exibido abaixo.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select value={selecionadaId} onChange={(evento) => setSelecionadaId(evento.target.value)}>
              {importacoes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome_arquivo} · {item.total_linhas} linha(s) ·{" "}
                  {formatarDataISO(item.criado_em)}
                </option>
              ))}
            </Select>
            {podeEditar && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => selecionadaId && void excluir(selecionadaId)}
                disabled={!selecionadaId}
              >
                <Trash2 className="h-4 w-4" />
                Remover importação
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Total em aberto
              </p>
              <p className="text-lg font-semibold">{formatarMoeda(indicadores.emAberto)}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-destructive/10 text-destructive">
              <FileWarning className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Registros inadimplentes
              </p>
              <p className="text-lg font-semibold">{indicadores.inadimplentes}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Percent className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Índice de inadimplência
              </p>
              <p className="text-lg font-semibold">
                {indicadores.indice.toLocaleString("pt-BR", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                %
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Clientes inadimplentes</CardTitle>
          <CardDescription>
            {selecionada
              ? `Registros de ${selecionada.nome_arquivo}, categorizados pelo documento do cliente (Doc.Cliente) com a soma dos valores. Use o funil nas colunas para filtrar.`
              : "Importe um arquivo CSV para listar as inadimplências."}
          </CardDescription>
          <div className="flex flex-wrap items-end gap-2 pt-2">
            <div className="space-y-1">
              <Label htmlFor="cip-periodo" className="text-xs">
                Período
              </Label>
              <Select
                id="cip-periodo"
                value={periodo}
                onChange={(evento) => setPeriodo(evento.target.value)}
                className="h-8 w-[170px] text-xs"
              >
                <option value="todos">Todo o período</option>
                <option value="30">Últimos 30 dias</option>
                <option value="90">Últimos 90 dias</option>
                <option value="180">Últimos 6 meses</option>
                <option value="365">Últimos 12 meses</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="cip-situacao" className="text-xs">
                Situação
              </Label>
              <Select
                id="cip-situacao"
                value={situacao}
                onChange={(evento) => setSituacao(evento.target.value)}
                className="h-8 w-[170px] text-xs"
              >
                <option value="todos">Todas as situações</option>
                <option value="aberto">Em aberto</option>
                <option value="vencido">Vencido</option>
                <option value="quitado">Quitado</option>
              </Select>
            </div>
            {filtrosAtivos.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs text-muted-foreground">Filtros:</span>
                {filtrosAtivos.map((filtro) => (
                  <Badge key={filtro.rotulo} variant="outline">
                    {filtro.rotulo}: {filtro.valor}
                  </Badge>
                ))}
              </div>
            )}
            <Button type="button" variant="outline" size="sm" onClick={limparFiltros}>
              Limpar filtros
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {carregandoRegistros ? (
            <div className="rounded-lg border border-border bg-muted/30 p-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <div>
                    <p className="text-base font-semibold">Carregando Registros</p>
                    <p className="text-sm text-muted-foreground">
                      Lendo os registros da importação, isso pode levar alguns instantes.
                    </p>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
                    style={{ width: `${progresso}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Progresso</span>
                  <span className="font-semibold tabular-nums">{progresso}%</span>
                </div>
              </div>
            </div>
          ) : registros.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <FileWarning className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm text-muted-foreground">Nenhum registro encontrado.</p>
              <p className="max-w-md text-xs text-muted-foreground/80">
                Envie um arquivo CSV com a primeira linha contendo os campos e as demais linhas
                os dados. O importador detecta o separador, os tipos e o papel de cada campo.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="outline">
                  {registrosFiltrados} de {registros.length} registro(s)
                </Badge>
                <Badge variant="outline">
                  {gruposFiltrados.length} de {grupos.length} cliente(s)
                </Badge>
                <span>Total carregado: {formatarMoeda(indicadores.total)}</span>
              </div>
              <div className="max-h-[480px] overflow-auto rounded-md border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-muted/50">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Cliente
                        <FiltroColuna
                          ativo={filtroCliente !== ""}
                          onAplicar={setFiltroCliente}
                          onLimpar={() => setFiltroCliente("")}
                        />
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Documento
                        <FiltroColuna
                          ativo={filtroDocumento !== ""}
                          onAplicar={setFiltroDocumento}
                          onLimpar={() => setFiltroDocumento("")}
                        />
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Registros
                        <FiltroNumero
                          ativo={filtroRegistros.minimo !== "" || filtroRegistros.maximo !== ""}
                          minimo={filtroRegistros.minimo}
                          maximo={filtroRegistros.maximo}
                          onAplicar={(minimo, maximo) => setFiltroRegistros({ minimo, maximo })}
                          onLimpar={() => setFiltroRegistros({ minimo: "", maximo: "" })}
                        />
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Total
                        <FiltroNumero
                          ativo={filtroTotal.minimo !== "" || filtroTotal.maximo !== ""}
                          minimo={filtroTotal.minimo}
                          maximo={filtroTotal.maximo}
                          onAplicar={(minimo, maximo) => setFiltroTotal({ minimo, maximo })}
                          onLimpar={() => setFiltroTotal({ minimo: "", maximo: "" })}
                        />
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Análise</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gruposFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                          Nenhum cliente encontrado com os filtros aplicados.
                        </td>
                      </tr>
                    ) : (
                      gruposFiltrados.map((grupo) => (
                        <tr key={grupo.chave} className="border-t border-border">
                          <td className="max-w-[280px] truncate px-3 py-2 font-medium">
                            {grupo.nome}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">{grupo.documentoFormatado}</td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <Badge variant="muted">{grupo.quantidade}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-semibold">
                            {formatarMoeda(grupo.total)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              aria-label={`Consultar dados analíticos de ${grupo.nome}`}
                              title="Consultar dados analíticos"
                              onClick={() => setGrupoAberto(grupo)}
                            >
                              <Search className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <ModalDetalheCip
        aberto={grupoAberto !== null}
        aoFechar={() => setGrupoAberto(null)}
        grupo={grupoAberto}
        cabecalhos={cabecalhos}
      />
    </div>
  );
}
