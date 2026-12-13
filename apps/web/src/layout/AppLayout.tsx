import { useCallback, useRef } from "react";
import { Outlet } from "react-router-dom";
import { IncidentOverlay } from "@/incidents/IncidentOverlay";
import { MaintenanceBanner } from "@/incidents/MaintenanceBanner";
import { Toaster } from "@/realtime/Toaster";
import { Footer } from "./Footer";
import { Header } from "./Header";

export function AppLayout() {
  const raiz = useRef<HTMLDivElement>(null);

  // Direto no DOM (o React 18 não conhece `inert`), e na hora: o foco só volta à página depois disso.
  const bloquear = useCallback((bloqueado: boolean) => {
    raiz.current
      ?.querySelectorAll(":scope > header, :scope > main, :scope > footer")
      .forEach((el) => el.toggleAttribute("inert", bloqueado));
  }, []);

  return (
    <div ref={raiz} className="flex min-h-screen flex-col bg-slate-900 text-slate-100">
      <MaintenanceBanner />
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <IncidentOverlay onBloqueio={bloquear}>
          <Outlet />
        </IncidentOverlay>
      </main>
      <Footer />
      <Toaster />
    </div>
  );
}
