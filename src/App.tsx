import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useAcessos } from "@/lib/acessos";
import Login from "@/pages/Login";
import CadastroAdministrador from "@/pages/CadastroAdministrador";
import RedefinirSenha from "@/pages/RedefinirSenha";
import Home from "@/pages/Home";
import Contratos from "@/pages/Contratos";
import ContratoDetalhe from "@/pages/ContratoDetalhe";
import Fornecedores from "@/pages/Fornecedores";
import PCA from "@/pages/PCA";
import PCAItens from "@/pages/PCAItens";
import PCAImportar from "@/pages/PCAImportar";
import Perfil from "@/pages/Perfil";
import Notificacoes from "@/pages/Notificacoes";
import CadastrosBasicos from "@/pages/CadastrosBasicos";
import CatalogoProdutos from "@/pages/CatalogoProdutos";
import Estoque from "@/pages/Estoque";
import Entradas from "@/pages/Entradas";
import Requisicoes from "@/pages/Requiacoes";
import Almoxarife from "@/pages/Almoxarife";
import Usuarios from "@/pages/Usuarios";
import Cip from "@/pages/Cip";
import { NotificacoesProvider } from "@/lib/notificacoesContexto";
import AppLayout from "@/components/layout/AppLayout";
import { ToastProvider } from "@/components/ui/toast";

function RotaProtegida({ children }: { children: ReactNode }) {
  const { sessao, carregando } = useAuth();
  const { podeAcessarRota, carregando: carregandoAcessos } = useAcessos();
  const local = useLocation();

  if (carregando || carregandoAcessos) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Carregando…</p>
      </div>
    );
  }

  if (!sessao) {
    return <Navigate to="/login" replace />;
  }

  // A matriz de permissoes define quem alcanca cada pagina do sistema.
  if (!podeAcessarRota(local.pathname)) {
    // Sem acesso nem a pagina inicial, evita redirecionar em laco.
    if (local.pathname === "/") {
      return (
        <AppLayout>
          <div className="rounded-lg border border-border bg-card p-6">
            <h1 className="text-lg font-semibold">Acesso não liberado</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Seu usuário não possui permissão para acessar nenhuma área do
              sistema no momento. Procure o Administrador do SisPatri.
            </p>
          </div>
        </AppLayout>
      );
    }
    return <Navigate to="/" replace />;
  }

  return <AppLayout>{children}</AppLayout>;
}

function RotasPublicas({ children }: { children: ReactNode }) {
  const { sessao, carregando } = useAuth();

  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Carregando…</p>
      </div>
    );
  }

  if (sessao) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ToastProvider>
      <NotificacoesProvider>
      <Routes>
      <Route
        path="/login"
        element={
          <RotasPublicas>
            <Login />
          </RotasPublicas>
        }
      />
      <Route
        path="/cadastro-administrador"
        element={
          <RotasPublicas>
            <CadastroAdministrador />
          </RotasPublicas>
        }
      />
      <Route
        path="/redefinir-senha"
        element={
          <RotasPublicas>
            <RedefinirSenha />
          </RotasPublicas>
        }
      />
      <Route
        path="/"
        element={
          <RotaProtegida>
            <Home />
          </RotaProtegida>
        }
      />
      <Route
        path="/contratos"
        element={
          <RotaProtegida>
            <Contratos />
          </RotaProtegida>
        }
      />
      <Route
        path="/contratos/:id"
        element={
          <RotaProtegida>
            <ContratoDetalhe />
          </RotaProtegida>
        }
      />
      <Route
        path="/fornecedores"
        element={
          <RotaProtegida>
            <Fornecedores />
          </RotaProtegida>
        }
      />
      <Route
        path="/pca"
        element={
          <RotaProtegida>
            <PCA />
          </RotaProtegida>
        }
      />
      <Route
        path="/pca/:catalogoId/itens"
        element={
          <RotaProtegida>
            <PCAItens />
          </RotaProtegida>
        }
      />
      <Route
        path="/pca/:catalogoId/importar"
        element={
          <RotaProtegida>
            <PCAImportar />
          </RotaProtegida>
        }
      />
      <Route
        path="/cadastros-basicos"
        element={
          <RotaProtegida>
            <CadastrosBasicos />
          </RotaProtegida>
        }
      />
      <Route
        path="/catalogo-produtos"
        element={
          <RotaProtegida>
            <CatalogoProdutos />
          </RotaProtegida>
        }
      />
      <Route
        path="/estoque"
        element={
          <RotaProtegida>
            <Estoque />
          </RotaProtegida>
        }
      />
      <Route
        path="/entradas"
        element={
          <RotaProtegida>
            <Entradas />
          </RotaProtegida>
        }
      />
      <Route
        path="/requisicoes"
        element={
          <RotaProtegida>
            <Requisicoes />
          </RotaProtegida>
        }
      />
      <Route
        path="/almoxarife"
        element={
          <RotaProtegida>
            <Almoxarife />
          </RotaProtegida>
        }
      />
      <Route
        path="/usuarios"
        element={
          <RotaProtegida>
            <Usuarios />
          </RotaProtegida>
        }
      />
      <Route
        path="/cip"
        element={
          <RotaProtegida>
            <Cip />
          </RotaProtegida>
        }
      />
      <Route
        path="/perfil"
        element={
          <RotaProtegida>
            <Perfil />
          </RotaProtegida>
        }
      />
      <Route
        path="/notificacoes"
        element={
          <RotaProtegida>
            <Notificacoes />
          </RotaProtegida>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </NotificacoesProvider>
    </ToastProvider>
  );
}
