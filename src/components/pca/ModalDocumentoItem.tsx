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

/** Famílias genéricas do navegador traduzidas para fontes que o Word entende. */
const GENERICAS: Record<string, string> = {
  "sans-serif": "Arial",
  "system-ui": "Arial",
  "ui-sans-serif": "Arial",
  "-apple-system": "Arial",
  "blinkmacsystemfont": "Arial",
  serif: "Times New Roman",
  "ui-serif": "Times New Roman",
  monospace: "Courier New",
  "ui-monospace": "Courier New",
  cursive: "Comic Sans MS",
  fantasy: "Impact",
};

/**
 * Modal "Documento do Item - Copiar/Colar".
 *
 * Mostra o texto gerado para o item (nível 3 - classe/grupo) em um bloco
 * editável: o usuário pode selecionar tudo, copiar com Ctrl+C ou usar o
 * botão "Copiar". A cópia mantém a fonte, o tamanho e o negrito do texto
 * exibido, mas não leva tabela, cor de fundo nem espaçamento de parágrafo.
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
   * Descobre qual fonte da lista realmente está sendo desenhada na tela,
   * comparando a largura de um texto de amostra. O navegador devolve uma
   * pilha de fontes (por exemplo "system-ui, sans-serif") e o Word não
   * entende esses nomes genéricos.
   */
  function resolverFonte(familia: string, tamanho: string): string {
    const opcoes = familia
      .split(",")
      .map((opcao) => opcao.trim().replace(/^["']|["']$/g, ""))
      .filter(Boolean);
    const contexto = document.createElement("canvas").getContext("2d");
    if (!contexto) return "Arial";

    const amostra = "mmmmmmmmmmlliWW1234567890";
    contexto.font = `${tamanho} ${familia}`;
    const larguraExibida = contexto.measureText(amostra).width;

    for (const opcao of opcoes) {
      const generica = GENERICAS[opcao.toLowerCase()];
      if (generica) return generica;
      contexto.font = `${tamanho} "${opcao}", monospace`;
      const largura = contexto.measureText(amostra).width;
      if (Math.abs(largura - larguraExibida) < 0.5) return opcao;
    }
    return "Arial";
  }

  /** Fonte e tamanho exatamente como aparecem na tela. */
  function obterEstiloFonte(): { familia: string; tamanho: string } {
    const area = areaRef.current;
    if (!area) return { familia: "Arial", tamanho: "14px" };
    const estilo = window.getComputedStyle(area);
    return {
      familia: resolverFonte(estilo.fontFamily, estilo.fontSize),
      tamanho: estilo.fontSize,
    };
  }

  function escaparHtml(texto: string): string {
    return texto
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Converte um nó do bloco exibido em HTML enxuto: mantém só o negrito e
   * as quebras de linha. Qualquer outra formatação (tabela, cor de fundo,
   * espaçamento) é descartada.
   */
  function noParaHtml(no: Node, dentroNegrito: boolean): string {
    if (no.nodeType === Node.TEXT_NODE) {
      const texto = (no.textContent ?? "").replace(/\u00a0/g, " ");
      if (!texto) return "";
      return dentroNegrito
        ? `<strong>${escaparHtml(texto)}</strong>`
        : escaparHtml(texto);
    }
    if (no.nodeType !== Node.ELEMENT_NODE) return "";

    const elemento = no as HTMLElement;
    const tag = elemento.tagName.toUpperCase();
    if (tag === "BR") return "<br>";

    const negrito =
      dentroNegrito ||
      tag === "STRONG" ||
      tag === "B" ||
      Number(window.getComputedStyle(elemento).fontWeight) >= 600;
    const filhos = Array.from(elemento.childNodes)
      .map((filho) => noParaHtml(filho, negrito))
      .join("");

    if (tag === "P" || tag === "DIV") {
      return `<p style="margin:0;background-color:transparent;">${filhos}</p>`;
    }
    return filhos;
  }

  /**
   * Envolve o conteúdo com a fonte e o tamanho exibidos na tela e declara
   * o fundo como transparente, para o destino não herdar nenhuma cor.
   */
  function envolverComFonte(conteudo: string): string {
    const { familia, tamanho } = obterEstiloFonte();
    return `<div style="font-family:'${escaparHtml(familia)}';font-size:${escaparHtml(tamanho)};background-color:transparent;">${conteudo}</div>`;
  }

  /** HTML enxuto do documento inteiro. */
  function obterHtmlDocumento(): string {
    const area = areaRef.current;
    if (!area) return "";
    const conteudo = Array.from(area.childNodes)
      .map((filho) => noParaHtml(filho, false))
      .join("");
    return envolverComFonte(conteudo);
  }

  /** HTML enxuto do trecho selecionado pelo usuário. */
  function obterHtmlSelecionado(): string {
    const selecao = window.getSelection();
    if (!selecao || selecao.isCollapsed || selecao.rangeCount === 0) return "";
    const area = areaRef.current;
    if (!area || !area.contains(selecao.anchorNode)) return "";
    const recipiente = document.createElement("div");
    recipiente.appendChild(selecao.getRangeAt(0).cloneContents());
    const conteudo = Array.from(recipiente.childNodes)
      .map((filho) => noParaHtml(filho, false))
      .join("");
    return conteudo ? envolverComFonte(conteudo) : "";
  }

  /**
   * Copia o HTML enxuto com o comando clássico do navegador, a partir de um
   * bloco temporário fora da tela. Usado quando a API moderna de área de
   * transferência é bloqueada (permissão negada, contexto sem HTTPS ou
   * iframe restrito).
   *
   * O evento "copy" é interceptado para gravar exatamente o HTML enxuto:
   * sem isso o navegador serializa a seleção com os estilos calculados da
   * página e o fundo colorido do bloco vai junto. Retorna true quando o
   * comando foi aceito.
   */
  function copiarHtmlComComando(html: string, texto: string): boolean {
    const bloco = document.createElement("div");
    bloco.innerHTML = html;
    bloco.setAttribute("contenteditable", "true");
    bloco.setAttribute("aria-hidden", "true");
    bloco.style.position = "fixed";
    bloco.style.top = "0";
    bloco.style.left = "0";
    bloco.style.opacity = "0";
    bloco.style.pointerEvents = "none";
    bloco.style.backgroundColor = "transparent";
    document.body.appendChild(bloco);

    const selecao = window.getSelection();
    const intervalo = document.createRange();
    intervalo.selectNodeContents(bloco);
    selecao?.removeAllRanges();
    selecao?.addRange(intervalo);

    const gravarArea = (evento: Event) => {
      const area = (evento as unknown as ClipboardEvent).clipboardData;
      if (!area) return;
      evento.preventDefault();
      area.setData("text/html", html);
      area.setData("text/plain", texto);
    };
    document.addEventListener("copy", gravarArea, true);

    let copiou = false;
    try {
      copiou = document.execCommand("copy");
    } catch {
      copiou = false;
    }

    document.removeEventListener("copy", gravarArea, true);
    selecao?.removeAllRanges();
    document.body.removeChild(bloco);
    return copiou;
  }

  /**
   * Garante que o Ctrl+C manual também copie sem tabela nem cor de fundo,
   * mantendo a fonte, o tamanho e o negrito.
   */
  function aoCopiar(evento: ClipboardEvent<HTMLDivElement>) {
    const selecao = window.getSelection();
    const temSelecao = !!selecao && !selecao.isCollapsed;
    const texto = normalizarTexto(
      temSelecao ? selecao.toString() : obterTextoPuro(),
    );
    if (!texto) return;
    evento.preventDefault();
    evento.clipboardData.setData("text/plain", texto);
    const html = temSelecao ? obterHtmlSelecionado() : obterHtmlDocumento();
    if (html) evento.clipboardData.setData("text/html", html);
  }

  /** Limpa a seleção para o usuário não achar que ainda precisa copiar. */
  function limparSelecao() {
    window.getSelection()?.removeAllRanges();
  }

  /**
   * Copia o documento com a fonte, o tamanho e o negrito exibidos na tela,
   * sem tabela, cor de fundo ou espaçamento de parágrafo.
   */
  async function copiar() {
    const texto = obterTextoPuro();
    if (!texto) {
      toast("Não há texto para copiar.", "erro");
      return;
    }
    const html = obterHtmlDocumento();

    let copiou = false;

    // 1) API moderna: HTML enxuto + texto puro como alternativa.
    try {
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([texto], { type: "text/plain" }),
          }),
        ]);
        copiou = true;
      }
    } catch {
      copiou = false;
    }

    // 2) Comando clássico, também com o HTML enxuto.
    if (!copiou) copiou = copiarHtmlComComando(html, texto);

    // 3) Último recurso: somente texto puro.
    if (!copiou) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(texto);
          copiou = true;
        }
      } catch {
        copiou = false;
      }
    }

    if (copiou) {
      limparSelecao();
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
      toast("Documento copiado com a fonte, o tamanho e o negrito.", "sucesso");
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
      descricao='Selecione o texto abaixo e copie (Ctrl+C) ou clique no botão "Copiar". A cópia mantém a fonte, o tamanho e o negrito do texto exibido, sem tabela nem cor de fundo.'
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
