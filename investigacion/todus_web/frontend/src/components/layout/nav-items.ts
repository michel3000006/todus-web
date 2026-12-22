import {
  CircleDot,
  LayoutDashboard,
  MessageCircle,
  Phone,
  Radar,
  Search,
  Settings,
  Store,
  Terminal,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { FeaturesDTO } from '@/lib/api/types';
import { es } from '@/locales/es';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Solo visible si devuelve `true`; `undefined` = siempre. */
  visible?: (features: FeaturesDTO, devEnabled: boolean) => boolean;
  /** Requiere el flag para habilitarse; si no, se muestra deshabilitado. */
  requires?: keyof FeaturesDTO;
  end?: boolean;
}

export const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: es.nav.home, icon: LayoutDashboard, end: true },
  { to: '/chats', label: es.nav.chats, icon: MessageCircle },
  { to: '/contacts', label: es.nav.contacts, icon: Users },
  { to: '/groups', label: es.nav.groups, icon: UsersRound },
];

export const SECONDARY_NAV: NavItem[] = [
  { to: '/status', label: es.nav.status, icon: CircleDot, requires: 'status_read' },
  { to: '/catalog', label: es.nav.catalog, icon: Store, requires: 'catalog' },
  { to: '/near', label: es.nav.near, icon: Radar, requires: 'nearby' },
  { to: '/search', label: es.nav.search, icon: Search },
  {
    to: '/calls',
    label: es.nav.calls,
    icon: Phone,
    visible: features => features.calls,
  },
  { to: '/settings', label: es.nav.settings, icon: Settings },
  {
    to: '/dev',
    label: es.nav.dev,
    icon: Terminal,
    visible: (features, devEnabled) => features.dev_console || devEnabled,
  },
];

export function visibleNav(items: NavItem[], features: FeaturesDTO, devEnabled: boolean): NavItem[] {
  return items.filter(item => !item.visible || item.visible(features, devEnabled));
}
