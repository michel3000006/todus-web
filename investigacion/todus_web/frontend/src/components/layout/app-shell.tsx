import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { initNotifications } from '@/lib/notifications';
import { useRealtime } from '@/lib/realtime/use-realtime';
import { AppHeader } from './app-header';
import { MobileNav } from './mobile-nav';
import { SideRail } from './side-rail';

/** Armazón responsive: rail + contenido en escritorio, barra inferior en móvil. */
export function AppShell() {
  // Mantiene la conexión SSE activa en toda la app, no solo dentro de un chat.
  useRealtime();

  useEffect(() => {
    void initNotifications();
  }, []);

  return (
    <div className="flex min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <SideRail />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main id="contenido" className="min-h-0 flex-1 overflow-y-auto pb-20 md:pb-0">
          <Outlet />
        </main>
        <MobileNav />
      </div>
    </div>
  );
}
