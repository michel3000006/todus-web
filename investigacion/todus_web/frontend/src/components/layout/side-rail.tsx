import { NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import { env } from '@/lib/env';
import { useSessionStore } from '@/stores/session';
import { PRIMARY_NAV, SECONDARY_NAV, visibleNav, type NavItem } from './nav-items';

function RailLink({ item }: { item: NavItem }) {
  const features = useSessionStore(state => state.features);
  const Icon = item.icon;
  const disabled = item.requires ? !features[item.requires] : false;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={item.label}
      aria-disabled={disabled || undefined}
      className={({ isActive }) =>
        clsx(
          'relative flex h-12 w-12 flex-col items-center justify-center rounded-xl text-[var(--muted)] transition-colors',
          'hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
          isActive && 'bg-[var(--surface-2)] text-[var(--primary-strong)]',
          disabled && 'opacity-50'
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              aria-hidden="true"
              className="absolute left-0 h-6 w-1 rounded-r bg-[var(--primary)]"
            />
          ) : null}
          <Icon size={20} aria-hidden="true" />
          <span className="mt-0.5 text-[10px] leading-none">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

export function SideRail() {
  const features = useSessionStore(state => state.features);
  return (
    <nav
      aria-label="Navegación principal"
      className="hidden w-[76px] shrink-0 flex-col items-center gap-1 border-r border-[var(--border)] bg-[var(--surface)] py-3 md:flex"
    >
      <div className="flex flex-1 flex-col items-center gap-1">
        {visibleNav([...PRIMARY_NAV, ...SECONDARY_NAV], features, env.enableDev).map(item => (
          <RailLink key={item.to} item={item} />
        ))}
      </div>
      <p className="px-1 text-center text-[9px] leading-tight text-[var(--muted)]">v0.1</p>
    </nav>
  );
}
