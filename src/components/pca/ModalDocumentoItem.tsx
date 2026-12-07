import { useRef, useState, type ClipboardEvent } from "react";
import { Copy, Check } from "lucide-react";
import Dialog from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export interface DadosDocumentoItem {
  /** ID PCA no PNCP. */
  idPca: string;
  /** Data de publicação do catálogo no PNCP. */
  dataPublicacao: string;
  /** ID do item no PCA (PNCP do item específico). */
  idItemPncp: string;
  /** Descrição do item específico (nível 2). */
  descricaoEspecifico: string;
  /** Código da classe/grupo (nível 3). */
  codigoClasse: string;
  /** Descrição da classe/grupo (nível 3). */
  descricaoClasse: string;
  /** ID do Documento de Formalização de Demanda Aprovado. */
  idDocumentoDemanda: string;
  /** Valor total do catálogo informado. */
  valorEspecifico: string;
}

interface ModalDocumentoItemProps {
  aberto: boolean;
  dados: DadosDocumentoItem | null;
  aoFechar: () => void;
}

/**
 * Modal "Documento do Item - Copiar/Colar".
 *
 * Mostra o texto gerado para o item (nível 3 - classe/grupo) em um bloco
 * editável: o usuário pode selecionar tudo, copiar com Ctrl+C ou usar o
 * botão "Copiar". A cópia é sempre em texto puro (sem HTML): não vai
 * tabela, negrito, parágrafos com espaçamento nem cor de fundo. Ao colar,
 * o texto assume a fonte e o tamanho do destino (por exemplo, o Word).
 */
export default function ModalDocumentoItem({
  aberto,
  dados,
  aoFechar,
}: ModalDocumentoItemProps) {
  const [copiado, setCopiado] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  if (!dados) return null;

  const linhas = [
    {
      rotulo: "I) ID PCA no PNCP:",
      valor: dados.idPca,
    },
    {
      rotulo: "II) Data de publicação no PNCP:",
      valor: dados.dataPublicacao,
    },
    {
      rotulo: "III) Id do item no PCA:",
      valor: `${dados.idItemPncp} – ${dados.descricaoEspecifico}`,
    },
    {
      rotulo: "IV) Classe/Grupo:",
      valor: `${dados.codigoClasse} - ${dados.descricaoClasse}`,
    },
    {
      rotulo: "V) ID do Documento de Formalização de Demanda Aprovado:",
      valor: dados.idDocumentoDemanda,
    },
    {
      rotulo: "VI) Valor Total do Catálogo Informado:",
      valor: dados.valorEspecifico,
    },
  ];

  /** Seleciona o conteúdo do documento para permitir a cópia manual. */
  function selecionarConteudo() {
    const area = areaRef.current;
    if (!area) return;
    const selecao = window.getSelection();
    if (!selecao) return;
    const intervalo = document.createRange();
    intervalo.selectNodeContents(area);
    selecao.removeAllRanges();
    selecao.addRange(intervalo);
  }

  /**
   * Monta o texto puro do documento a partir do conteúdo exibido:
   * uma linha por item, sem linhas em branco, sem tabulações e sem
   * espaços duplicados.
   */
  function normalizarTexto(bruto: string): string {
    return bruto
      .replace(/\u00a0/g, " ")
      .split(/\r?\n/)
      .map((linha) => linha.replace(/[ \t]+/g, " ").trim())
      .filter((linha) => linha.length > 0)
      .join("\n");
  }

  /** Texto puro do documento inteiro (uma linha por item). */
  function obterTextoPuro(): string {
    const area = areaRef.current;
    if (!area) return "";
    return normalizarTexto(area.innerText);
  }

  /**
   * Copia texto puro com o comando clássico do navegador, a partir de um
   * campo temporário. Usado quando a API moderna de área de transferência
   * é bloqueada (permissão negada, contexto sem HTTPS ou iframe restrito).
   * Retorna true quando o comando foi aceito.
   */
  function copiarTextoComComando(texto: string): boolean {
    const campo = document.createElement("textarea");
    campo.value = texto;
    campo.setAttribute("readonly", "");
    campo.setAttribute("aria-hidden", "true");
    campo.style.position = "fixed";
    campo.style.top = "0";
    campo.style.left = "0";
    campo.style.opacity = "0";
    campo.style.pointerEvents = "none";
    document.body.appendChild(campo);
    campo.focus();
    campo.select();
    let copiou = false;
    try {
      copiou = document.execCommand("copy");
    } catch {
      copiou = false;
    }
    document.body.removeChild(campo);
    return copiou;
  }

  /**
   * Garante que o Ctrl+C manual também copie apenas texto puro,
   * em vez do HTML do bloco (negrito, parágrafos e cor de fundo).
   */
  function aoCopiar(evento: ClipboardEvent<HTMLDivElement>) {
    const selecao = window.getSelection();
    const selecionado =
      selecao && !selecao.isCollapsed ? selecao.toString() : "";
    const texto = normalizarTexto(selecionado || obterTextoPuro());
    if (!texto) return;
    evento.preventDefault();
    evento.clipboardData.setData("text/plain", texto);
  }

  /** Limpa a seleção para o usuário não achar que ainda precisa copiar. */
  function limparSelecao() {
    window.getSelection()?.removeAllRanges();
  }

  /** Copia o documento apenas como texto puro, sem nenhuma formatação. */
  async function copiar() {
    const texto = obterTextoPuro();
    if (!texto) {
      toast("Não há texto para copiar.", "erro");
      return;
    }

    let copiou = false;

    // 1) API moderna: somente texto puro (nenhum HTML vai para a área de transferência).
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
        copiou = true;
      }
    } catch {
      copiou = false;
    }

    // 2) Comando clássico, também com texto puro.
    if (!copiou) copiou = copiarTextoComComando(texto);

    if (copiou) {
      limparSelecao();
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
      toast("Documento copiado como texto puro.", "sucesso");
      return;
    }

    // Nenhum método funcionou: deixa selecionado para o Ctrl+C manual.
    selecionarConteudo();
    toast(
      "Não foi possível copiar automaticamente. O texto foi selecionado: pressione Ctrl+C.",
      "erro",
    );
  }

  return (
    <Dialog
      aberto={aberto}
      titulo="Documento do Item - Copiar/Colar"
      descricao='Selecione o texto abaixo e copie (Ctrl+C) ou clique no botão "Copiar". É copiado apenas o texto puro, sem formatação, tabela ou cor de fundo.'
      aoFechar={aoFechar}
      largura="max-w-2xl"
      rodape={
        <>
          <Button variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
          <Button onClick={copiar}>
            {copiado ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copiado ? "Copiado!" : "Copiar"}
          </Button>
        </>
      }
    >
      <div
        ref={areaRef}
        contentEditable
        suppressContentEditableWarning
        onCopy={aoCopiar}
        className="rounded-md border border-border bg-background p-5 font-sans text-sm leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {linhas.map((linha) => (
          <p key={linha.rotulo} className="mb-2 last:mb-0">
            <strong className="whitespace-nowrap">{linha.rotulo}</strong>{" "}
            {linha.valor}
          </p>
        ))}
      </div>
    </Dialog>
  );
}
