import { Menu } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import { Modal } from '@/components/ui/modal';
import { env } from '@/lib/env';
import { useSessionStore } from '@/stores/session';
import { useUiStore } from '@/stores/ui';
import { PRIMARY_NAV, SECONDARY_NAV, visibleNav } from './nav-items';

export function MobileNav() {
  const features = useSessionStore(state => state.features);
  const open = useUiStore(state => state.mobileNavOpen);
  const setOpen = useUiStore(state => state.toggleMobileNav);
  const secondary = visibleNav(SECONDARY_NAV, features, env.enableDev);

  return (
    <>
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PRIMARY_NAV.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px]',
                  isActive ? 'text-[var(--primary-strong)]' : 'text-[var(--muted)]'
                )
              }
            >
              <Icon size={20} aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] text-[var(--muted)]"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <Menu size={20} aria-hidden="true" />
          Más
        </button>
      </nav>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Más secciones"
        footer={
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[13px]"
          >
            Cerrar
          </button>
        }
      >
        <ul className="grid grid-cols-2 gap-2">
          {secondary.map(item => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-[13px] hover:bg-[var(--surface-2)]"
                >
                  <Icon size={16} aria-hidden="true" />
                  {item.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </Modal>
    </>
  );
}
