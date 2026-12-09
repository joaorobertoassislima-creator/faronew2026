import { useCallback, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
  analisarArquivoCip,
  CAMPOS_CIP,
  decodificarCsv,
  gerarModeloCip,
  mapearCampoOficial,
  normalizarChave,
  OPCOES_PAPEL,
  salvarImportacaoCip,
  type AnaliseCip,
  type ColunaCip,
  type PapelColuna,
} from "@/lib/cipImportacao";

interface ImportadorCipProps {
  /** Executado após a gravação da importação. */
  onImportado: () => void | Promise<void>;
}

const ROTULOS_TIPO: Record<string, string> = {
  texto: "Texto",
  numero: "Número",
  moeda: "Moeda",
  data: "Data",
  documento: "CNPJ/CPF",
};

/**
 * Importador inteligente de CSV da CIP: lê a primeira linha como campos e o
 * restante como dados, detectando separador, tipos e o papel de cada coluna.
 */
export default function ImportadorCip({ onImportado }: ImportadorCipProps) {
  const { toast } = useToast();
  const inputArquivo = useRef<HTMLInputElement>(null);

  const [nomeArquivo, setNomeArquivo] = useState("");
  const [tamanhoArquivo, setTamanhoArquivo] = useState(0);
  const [analise, setAnalise] = useState<AnaliseCip | null>(null);
  const [cabecalhos, setCabecalhos] = useState<ColunaCip[]>([]);
  const [processando, setProcessando] = useState(false);
  const [progresso, setProgresso] = useState<{ enviados: number; total: number } | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [concluido, setConcluido] = useState(false);

  const limpar = useCallback(() => {
    setNomeArquivo("");
    setTamanhoArquivo(0);
    setAnalise(null);
    setCabecalhos([]);
    setConcluido(false);
    if (inputArquivo.current) inputArquivo.current.value = "";
  }, []);

  const receberArquivo = useCallback(
    async (arquivo: File | undefined) => {
      if (!arquivo) return;
      const extensao = arquivo.name.toLowerCase();
      if (!extensao.endsWith(".csv") && !extensao.endsWith(".txt")) {
        toast("Formato inválido. Selecione um arquivo .csv", "erro");
        return;
      }
      const conteudo = await arquivo.arrayBuffer();
      const texto = decodificarCsv(conteudo);
      const resultado = analisarArquivoCip(texto);

      if (resultado.cabecalhos.length === 0) {
        toast("Não foi possível ler o cabeçalho do arquivo", "erro");
        return;
      }

      setNomeArquivo(arquivo.name);
      setTamanhoArquivo(arquivo.size);
      setAnalise(resultado);
      setCabecalhos(resultado.cabecalhos);
      setConcluido(false);
      toast(
        `Arquivo lido: ${resultado.cabecalhos.length} campo(s) e ${resultado.totalLinhas} linha(s)`,
        "sucesso",
      );
    },
    [toast],
  );

  const alterarPapel = useCallback((chave: string, papel: PapelColuna) => {
    setCabecalhos((atuais) =>
      atuais.map((coluna) => (coluna.chave === chave ? { ...coluna, papel } : coluna)),
    );
  }, []);

  const baixarModelo = useCallback(() => {
    const blob = new Blob(["\uFEFF" + gerarModeloCip()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo_cip_inadimplencia.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const importar = useCallback(async () => {
    if (!analise || cabecalhos.length === 0) return;
    if (analise.totalLinhas === 0) {
      toast("O arquivo não possui linhas de dados", "erro");
      return;
    }
    setProcessando(true);
    setProgresso(null);
    const { dados, erro } = await salvarImportacaoCip(
      nomeArquivo,
      cabecalhos,
      analise.linhas,
      (enviados, total) => setProgresso({ enviados, total }),
    );
    setProcessando(false);
    setProgresso(null);

    if (erro || !dados) {
      toast(erro ?? "Falha ao gravar a importação", "erro");
      return;
    }

    setConcluido(true);
    toast(`Importação concluída: ${dados.total_linhas} linha(s) gravada(s)`, "sucesso");
    await onImportado();
  }, [analise, cabecalhos, nomeArquivo, onImportado, toast]);

  const formatarTamanho = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const preview = analise?.linhas.slice(0, 6) ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CloudUpload className="h-4 w-4 text-primary" />
          Importar arquivo CSV
        </CardTitle>
        <CardDescription>
          A primeira linha do arquivo traz os campos e as linhas seguintes são os dados. O layout
          oficial da CIP (ParcNeg., Referência, Cta.contr., Cliente3, Valor Original, Dt.Vcto...)
          é reconhecido automaticamente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!nomeArquivo ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputArquivo.current?.click()}
            onKeyDown={(evento) => {
              if (evento.key === "Enter" || evento.key === " ") inputArquivo.current?.click();
            }}
            onDragOver={(evento) => {
              evento.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(evento) => {
              evento.preventDefault();
              setArrastando(false);
              void receberArquivo(evento.dataTransfer.files?.[0]);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition ${
              arrastando
                ? "border-primary bg-primary/5"
                : "border-border bg-muted/20 hover:border-primary/60"
            }`}
          >
            <CloudUpload className="mb-3 h-9 w-9 text-muted-foreground" />
            <p className="font-medium">Arraste o arquivo aqui</p>
            <p className="text-sm text-muted-foreground">ou clique para selecionar</p>
            <p className="mt-2 text-xs text-muted-foreground">
              Formatos aceitos: .csv e .txt (separador e codificação detectados automaticamente)
            </p>
            <input
              ref={inputArquivo}
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(evento) => void receberArquivo(evento.target.files?.[0])}
            />
          </div>
        ) : (
          <div
            className={`flex items-center gap-3 rounded-lg border p-4 ${
              concluido
                ? "border-emerald-300 bg-emerald-50"
                : "border-border bg-muted/20"
            }`}
          >
            <FileSpreadsheet
              className={`h-6 w-6 ${concluido ? "text-emerald-600" : "text-muted-foreground"}`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{nomeArquivo}</p>
              <p className="text-xs text-muted-foreground">
                {formatarTamanho(tamanhoArquivo)}
                {analise
                  ? ` · separador "${analise.separador}" · ${analise.cabecalhos.length} campo(s) · ${analise.totalLinhas} linha(s)`
                  : ""}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={limpar}>
              <X className="h-4 w-4" />
              Remover
            </Button>
          </div>
        )}

        {analise && analise.avisos.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-400/60 bg-amber-50 p-3 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="space-y-1">
              {analise.avisos.map((aviso) => (
                <li key={aviso}>{aviso}</li>
              ))}
            </ul>
          </div>
        )}

        {analise && cabecalhos.length > 0 && (
          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium">Campos detectados</p>
              <p className="text-xs text-muted-foreground">
                O papel de cada campo foi sugerido pelo nome da coluna; ajuste se necessário.
              </p>
            </div>

            <div className="rounded-md border border-border bg-muted/20 p-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Layout oficial da CIP
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CAMPOS_CIP.map((campo) => {
                  const presente = cabecalhos.some(
                    (coluna) => normalizarChave(coluna.rotulo) === normalizarChave(campo.campo),
                  );
                  return (
                    <span
                      key={campo.campo}
                      title={campo.rotulo}
                      className={`rounded-full border px-2 py-0.5 text-xs ${
                        presente
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-dashed border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {presente ? "✓" : "•"} {campo.campo}
                    </span>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Campos com ✓ foram encontrados no arquivo; os demais não vieram na importação.
              </p>
            </div>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 font-medium">Campo</th>
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-3 py-2 font-medium">Papel no módulo</th>
                  </tr>
                </thead>
                <tbody>
                  {cabecalhos.map((coluna) => (
                    <tr key={coluna.chave} className="border-t border-border">
                      <td className="px-3 py-2 font-medium">
                        {coluna.rotulo}
                        {mapearCampoOficial(coluna.rotulo) !== "nenhum" && (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-normal text-primary">
                            oficial
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {ROTULOS_TIPO[coluna.tipo] ?? coluna.tipo}
                      </td>
                      <td className="px-3 py-2">
                        <Select
                          value={coluna.papel}
                          onChange={(evento) =>
                            alterarPapel(coluna.chave, evento.target.value as PapelColuna)
                          }
                          className="h-9 w-full"
                        >
                          {OPCOES_PAPEL.map((opcao) => (
                            <option key={opcao.valor} value={opcao.valor}>
                              {opcao.rotulo}
                            </option>
                          ))}
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium">Prévia dos dados</p>
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50">
                      <tr>
                        {cabecalhos.map((coluna) => (
                          <th key={coluna.chave} className="whitespace-nowrap px-3 py-2 font-medium">
                            {coluna.rotulo}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((linha, indice) => (
                        <tr key={indice} className="border-t border-border">
                          {linha.map((valor, posicao) => (
                            <td
                              key={cabecalhos[posicao]?.chave ?? posicao}
                              className="max-w-[220px] truncate px-3 py-2"
                            >
                              {valor || "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button
            onClick={() => void importar()}
            disabled={processando || !analise || analise.totalLinhas === 0}
          >
            {processando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {processando ? "Importando..." : "Importar dados"}
          </Button>
          {progresso && (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Gravando {progresso.enviados.toLocaleString("pt-BR")} de{" "}
              {progresso.total.toLocaleString("pt-BR")} linha(s)...
            </span>
          )}
          <Button variant="outline" onClick={baixarModelo}>
            <Download className="h-4 w-4" />
            Baixar modelo CSV
          </Button>
          {concluido && (
            <Button variant="ghost" onClick={limpar}>
              <RefreshCw className="h-4 w-4" />
              Importar outro arquivo
            </Button>
          )}
        </div>

        {concluido && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Arquivo importado. Os registros já aparecem na listagem abaixo.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
