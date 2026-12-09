import { useState } from "react";
import { FileWarning, Filter, Loader2, Percent, Search, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatarMoeda } from "@/lib/format";

/**
 * CIP - Inadimplência
 *
 * Página inicial do módulo. A estrutura (filtros, indicadores e listagem)
 * já está pronta; a origem dos dados de inadimplência será conectada
 * posteriormente.
 */
export default function Cip() {
  const [termo, setTermo] = useState("");
  const [periodo, setPeriodo] = useState("todos");
  const [situacao, setSituacao] = useState("todos");
  const [consultando, setConsultando] = useState(false);

  function consultar() {
    setConsultando(true);
    window.setTimeout(() => setConsultando(false), 600);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">CIP - Inadimplência</h1>
          <p className="text-sm text-muted-foreground">
            Acompanhamento de fornecedores e contratos em situação de inadimplência.
          </p>
        </div>
        <Button onClick={consultar} disabled={consultando}>
          {consultando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          Consultar
        </Button>
      </div>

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
              <p className="text-lg font-semibold">{formatarMoeda(0)}</p>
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
              <p className="text-lg font-semibold">0</p>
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
              <p className="text-lg font-semibold">0,00%</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registros</CardTitle>
          <CardDescription>
            A listação de inadimplências será exibida aqui após a consulta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <FileWarning className="h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm text-muted-foreground">
              Nenhum registro encontrado.
            </p>
            <p className="max-w-md text-xs text-muted-foreground/80">
              O módulo está em construção: em breve os dados de inadimplência
              poderão ser consultados e exportados.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
