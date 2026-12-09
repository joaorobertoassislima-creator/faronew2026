import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import Dialog from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  colunaPorPapel,
  dataIso,
  formatarCelulaCip,
  type ColunaCip,
  type GrupoCip,
} from "@/lib/cipImportacao";
import { formatarDataISO, formatarMoeda } from "@/lib/format";

interface Props {
  /** Abre/fecha a modal. */
  aberto: boolean;
  /** Callback de fechamento. */
  aoFechar: () => void;
  /** Grupo (cliente) analisado. */
  grupo: GrupoCip | null;
  /** Cabeçalhos do CSV, usados para exibir a tabela completa. */
  cabecalhos: ColunaCip[];
}

/**
 * Modal com os dados analíticos do cliente: resumo dos valores consolidados
 * e a tabela completa com todas as colunas do CSV importado.
 */
export default function ModalDetalheCip({ aberto, aoFechar, grupo, cabecalhos }: Props) {
  const [busca, setBusca] = useState("");

  const colunaValor = colunaPorPapel(cabecalhos, "valor");
  const colunaVencimento = colunaPorPapel(cabecalhos, "vencimento");
  const colunaDocumento = colunaPorPapel(cabecalhos, "cnpj");
  const colunaFornecedor = colunaPorPapel(cabecalhos, "fornecedor");
  const colunaContrato = colunaPorPapel(cabecalhos, "contrato");
  const colunaEndereco = colunaPorPapel(cabecalhos, "endereco");
  const colunaBairro = colunaPorPapel(cabecalhos, "bairro");
  const colunaInstalacao = colunaPorPapel(cabecalhos, "instalacao");
  const colunaClasse = colunaPorPapel(cabecalhos, "classe");
  const colunaExercicio = colunaPorPapel(cabecalhos, "exercicio");
  const colunaPeriodo = colunaPorPapel(cabecalhos, "periodo");

  const resumo = useMemo(() => {
    if (!grupo) return null;
    const valores = grupo.registros
      .map((item) => (colunaValor ? Number(item.registro[colunaValor.chave] ?? 0) || 0 : 0))
      .filter((valor) => Number.isFinite(valor));

    const vencimentos = grupo.registros
      .map((item) =>
        colunaVencimento ? dataIso(item.registro[colunaVencimento.chave] ?? "") : null,
      )
      .filter((data): data is string => !!data)
      .sort();

    const primeiro = grupo.registros[0]?.registro ?? {};
    const ler = (coluna?: ColunaCip) =>
      coluna ? (primeiro[coluna.chave] ?? "").trim() || "—" : "—";

    return {
      quantidade: grupo.quantidade,
      total: grupo.total,
      maiorValor: valores.length ? Math.max(...valores) : 0,
      media: valores.length ? grupo.total / valores.length : 0,
      vencimentoInicial: vencimentos[0] ?? null,
      vencimentoFinal: vencimentos[vencimentos.length - 1] ?? null,
      fornecedor: ler(colunaFornecedor),
      documento: colunaDocumento
        ? primeiro[colunaDocumento.chave] ?? grupo.documentoFormatado
        : grupo.documentoFormatado,
      contrato: ler(colunaContrato),
      endereco: ler(colunaEndereco),
      bairro: ler(colunaBairro),
      instalacao: ler(colunaInstalacao),
      classe: ler(colunaClasse),
      exercicio: ler(colunaExercicio),
      periodo: ler(colunaPeriodo),
    };
  }, [grupo, colunaValor, colunaVencimento, colunaDocumento, colunaFornecedor, colunaContrato, colunaEndereco, colunaBairro, colunaInstalacao, colunaClasse, colunaExercicio, colunaPeriodo]);

  const linhasFiltradas = useMemo(() => {
    if (!grupo) return [];
    const termo = busca.trim().toLowerCase();
    if (!termo) return grupo.registros;
    return grupo.registros.filter((item) =>
      Object.values(item.registro).join(" ").toLowerCase().includes(termo),
    );
  }, [grupo, busca]);

  if (!grupo || !resumo) return null;

  return (
    <Dialog
      aberto={aberto}
      titulo={`Análise do cliente · ${grupo.nome}`}
      descricao={`${grupo.documentoFormatado} · ${grupo.quantidade} registro(s) consolidados no arquivo importado.`}
      aoFechar={aoFechar}
      largura="max-w-6xl"
      rodape={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {linhasFiltradas.length} de {grupo.quantidade} registro(s) · Total{" "}
            {formatarMoeda(grupo.total)}
          </span>
          <Badge variant="outline">{grupo.documentoFormatado}</Badge>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-border p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total consolidado</p>
            <p className="text-lg font-semibold">{formatarMoeda(resumo.total)}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Quantidade de registros</p>
            <p className="text-lg font-semibold">{resumo.quantidade}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Maior registro</p>
            <p className="text-lg font-semibold">{formatarMoeda(resumo.maiorValor)}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Ticket médio</p>
            <p className="text-lg font-semibold">{formatarMoeda(resumo.media)}</p>
          </div>
        </div>

        <div className="grid gap-3 rounded-md border border-border p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Cliente</p>
            <p className="font-medium">{resumo.fornecedor}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Documento</p>
            <p className="font-medium">{grupo.documentoFormatado}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Contrato</p>
            <p className="font-medium">{resumo.contrato}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Instalação</p>
            <p className="font-medium">{resumo.instalacao}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Endereço</p>
            <p className="font-medium">{resumo.endereco}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Bairro</p>
            <p className="font-medium">{resumo.bairro}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Classe</p>
            <p className="font-medium">{resumo.classe}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Exercício / Período</p>
            <p className="font-medium">
              {resumo.exercicio} / {resumo.periodo}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Vencimento inicial</p>
            <p className="font-medium">
              {resumo.vencimentoInicial ? formatarDataISO(resumo.vencimentoInicial) : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Vencimento final</p>
            <p className="font-medium">
              {resumo.vencimentoFinal ? formatarDataISO(resumo.vencimentoFinal) : "—"}
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar nos dados do cliente..."
          />
        </div>

        <div className="max-h-[420px] overflow-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-muted/50">
              <tr>
                {cabecalhos.map((coluna) => (
                  <th key={coluna.chave} className="whitespace-nowrap px-3 py-2 font-medium">
                    {coluna.rotulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhasFiltradas.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(cabecalhos.length, 1)}
                    className="px-3 py-6 text-center text-muted-foreground"
                  >
                    Nenhum registro encontrado para a busca.
                  </td>
                </tr>
              ) : (
                linhasFiltradas.map((item) => (
                  <tr key={item.indice} className="border-t border-border">
                    {cabecalhos.map((coluna) => (
                      <td
                        key={coluna.chave}
                        className="max-w-[260px] truncate whitespace-nowrap px-3 py-2"
                      >
                        {formatarCelulaCip(
                          item.registro[coluna.chave] ?? "",
                          coluna.tipo,
                          coluna.papel,
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Dialog>
  );
}
