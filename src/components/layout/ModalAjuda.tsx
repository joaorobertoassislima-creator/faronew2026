import Dialog from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Mail, Phone } from "lucide-react";

interface ModalAjudaProps {
  aberto: boolean;
  aoFechar: () => void;
}

export default function ModalAjuda({ aberto, aoFechar }: ModalAjudaProps) {
  return (
    <Dialog
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Sobre o sistema"
      largura="max-w-md"
      rodape={
        <Button variant="outline" onClick={aoFechar}>
          Fechar
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <img
          src="/logo-secretaria.png"
          alt="Secretaria Municipal de Planejamento e Finanças"
          className="max-h-24 w-auto object-contain"
        />

        <h3 className="text-base font-semibold text-foreground">
          SisPatri - Sistema de Patrimônio da Secretaria de Planejamento e Finanças
        </h3>

        <p className="text-sm text-muted-foreground">
          Desenvolvido pela Equipe da Chefia de Gestão Tributária
        </p>

        <div className="w-full space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
          <a
            href="mailto:cat@ourinhos.sp.gov.br"
            className="flex items-center justify-center gap-2 text-foreground transition-colors hover:text-primary"
          >
            <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>cat@ourinhos.sp.gov.br</span>
          </a>
          <a
            href="tel:+551433026000"
            className="flex items-center justify-center gap-2 text-foreground transition-colors hover:text-primary"
          >
            <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>(14) 3302-6000</span>
          </a>
        </div>
      </div>
    </Dialog>
  );
}
