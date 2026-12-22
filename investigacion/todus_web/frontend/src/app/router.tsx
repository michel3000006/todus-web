import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { LoadingState } from '@/components/ui/states';
import { AuthGuard, GuestGuard } from './guards';
const LoginPage = lazy(() =>
  import('@/pages/login/LoginPage').then(module => ({ default: module.LoginPage }))
);
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'));
const ChatsPage = lazy(() => import('@/pages/chats/ChatsPage'));
const ChatPage = lazy(() => import('@/pages/chats/ChatPage'));
const ContactsPage = lazy(() => import('@/pages/contacts/ContactsPage'));
const GroupsPage = lazy(() => import('@/pages/groups/GroupsPage'));
const GroupPage = lazy(() => import('@/pages/groups/GroupPage'));
const StatusPage = lazy(() => import('@/pages/status/StatusPage'));
const CatalogPage = lazy(() => import('@/pages/catalog/CatalogPage'));
const ProductPage = lazy(() => import('@/pages/catalog/ProductPage'));
const CertifiedPage = lazy(() => import('@/pages/certified/CertifiedPage'));
const NearPage = lazy(() => import('@/pages/near/NearPage'));
const CallsPage = lazy(() => import('@/pages/calls/CallsPage'));
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage'));
const PrivacyPage = lazy(() => import('@/pages/settings/privacy/PrivacyPage'));
const BlocksPage = lazy(() => import('@/pages/settings/blocks/BlocksPage'));
const SearchPage = lazy(() => import('@/pages/search/SearchPage'));
const DevPage = lazy(() => import('@/pages/dev/DevPage'));
const NotFoundPage = lazy(() => import('@/pages/not-found/NotFoundPage'));

function suspense(node: ReactNode): ReactNode {
  return <Suspense fallback={<LoadingState />}>{node}</Suspense>;
}

export const router = createBrowserRouter([
  {
    element: <GuestGuard />,
    children: [{ path: '/login', element: suspense(<LoginPage />) }],
  },
  {
    element: <AuthGuard />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: suspense(<DashboardPage />) },
          { path: 'chats', element: suspense(<ChatsPage />) },
          { path: 'chats/:jid', element: suspense(<ChatPage />) },
          { path: 'contacts', element: suspense(<ContactsPage />) },
          { path: 'groups', element: suspense(<GroupsPage />) },
          { path: 'groups/:jid', element: suspense(<GroupPage />) },
          { path: 'status', element: suspense(<StatusPage />) },
          { path: 'catalog', element: suspense(<CatalogPage />) },
          { path: 'catalog/:todusId/:productId', element: suspense(<ProductPage />) },
          { path: 'certified/:uid', element: suspense(<CertifiedPage />) },
          { path: 'near', element: suspense(<NearPage />) },
          { path: 'calls', element: suspense(<CallsPage />) },
          { path: 'settings', element: suspense(<SettingsPage />) },
          { path: 'settings/privacy', element: suspense(<PrivacyPage />) },
          { path: 'settings/blocks', element: suspense(<BlocksPage />) },
          { path: 'search', element: suspense(<SearchPage />) },
          { path: 'dev', element: suspense(<DevPage />) },
          { path: '*', element: suspense(<NotFoundPage />) },
        ],
      },
    ],
  },
]);
