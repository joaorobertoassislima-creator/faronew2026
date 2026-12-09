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
 * CIP - Inadimplência
 *
 * Os registros chegam por importação de CSV: o arquivo é lido de forma
 * genérica (primeira linha = campos, demais linhas = dados) e os indicadores
 * são calculados a partir dos dados importados.
 */
export default function Cip() {
  const { toast } = useToast();

  const [importacoes, setImportacoes] = useState<ImportacaoCip[]>([]);
  const [selecionadaId, setSelecionadaId] = useState<string>("");
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [registros, setRegistros] = useState<Record<string, string>[]>([]);
  const [carregandoRegistros, setCarregandoRegistros] = useState(false);

  const [termo, setTermo] = useState("");
  const [periodo, setPeriodo] = useState("todos");
  const [situacao, setSituacao] = useState("todos");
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
    void carregarRegistrosCip(selecionada.id)
      .then((dados) => {
        if (!cancelado) setRegistros(dados);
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
    const busca = termo.trim().toLowerCase();
    const limite =
      periodo === "todos" ? null : new Date(Date.now() - Number(periodo) * 86400000);

    return registros.filter((registro) => {
      if (busca) {
        const alvo = [
          colunaFornecedor ? registro[colunaFornecedor.chave] : "",
          colunaDocumento ? registro[colunaDocumento.chave] : "",
          colunaContrato ? registro[colunaContrato.chave] : "",
          ...Object.values(registro),
        ]
          .join(" ")
          .toLowerCase();
        if (!alvo.includes(busca)) return false;
      }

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
  }, [
    registros,
    termo,
    periodo,
    situacao,
    colunaVencimento,
    colunaFornecedor,
    colunaDocumento,
    colunaContrato,
    situacaoRegistro,
  ]);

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

  const indicadores = useMemo(() => {
    let total = 0;
    let emAberto = 0;
    let inadimplentes = 0;

    for (const registro of filtrados) {
      const valor = colunaValor ? valorNumerico(registro[colunaValor.chave] ?? "") ?? 0 : 0;
      total += valor;

      const situacaoAtual = situacaoRegistro(registro);
      if (situacaoAtual !== "quitado") {
        inadimplentes += 1;
        emAberto += valor;
      }
    }

    const indice = total > 0 ? (emAberto / total) * 100 : 0;
    return { total, emAberto, inadimplentes, indice };
  }, [filtrados, colunaValor, situacaoRegistro]);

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

      <ImportadorCip onImportado={carregar} />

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
            <Button
              variant="outline"
              size="sm"
              onClick={() => selecionadaId && void excluir(selecionadaId)}
              disabled={!selecionadaId}
            >
              <Trash2 className="h-4 w-4" />
              Remover importação
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="h-4 w-4" />
            Filtros da consulta
          </CardTitle>
          <CardDescription>
            Informe o fornecedor, o contrato ou o período para localizar os registros.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="cip-busca">Fornecedor, CNPJ ou contrato</Label>
            <Input
              id="cip-busca"
              value={termo}
              onChange={(evento) => setTermo(evento.target.value)}
              placeholder="Buscar..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cip-periodo">Período</Label>
            <Select
              id="cip-periodo"
              value={periodo}
              onChange={(evento) => setPeriodo(evento.target.value)}
            >
              <option value="todos">Todo o período</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
              <option value="180">Últimos 6 meses</option>
              <option value="365">Últimos 12 meses</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cip-situacao">Situação</Label>
            <Select
              id="cip-situacao"
              value={situacao}
              onChange={(evento) => setSituacao(evento.target.value)}
            >
              <option value="todos">Todas as situações</option>
              <option value="aberto">Em aberto</option>
              <option value="vencido">Vencido</option>
              <option value="quitado">Quitado</option>
            </Select>
          </div>
        </CardContent>
      </Card>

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
              ? `Registros de ${selecionada.nome_arquivo}, categorizados pelo documento do cliente (Doc.Cliente) com a soma dos valores.`
              : "Importe um arquivo CSV para listar as inadimplências."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {carregandoRegistros ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Carregando registros da importação...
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
                <Badge variant="outline">{filtrados.length} de {registros.length} registro(s)</Badge>
                <Badge variant="outline">{grupos.length} cliente(s)</Badge>
                <span>Total carregado: {formatarMoeda(indicadores.total)}</span>
              </div>
              <div className="max-h-[480px] overflow-auto rounded-md border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-muted/50">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">Cliente</th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">Documento</th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">Registros</th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">Total</th>
                      <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Análise</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grupos.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                          Nenhum cliente encontrado com os filtros aplicados.
                        </td>
                      </tr>
                    ) : (
                      grupos.map((grupo) => (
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
