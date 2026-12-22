import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { authApi } from '@/lib/api/auth';
import { setCsrfRefreshHandler, setUnauthorizedHandler } from '@/lib/api/client';
import { useSessionBootstrap } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { useSessionStore } from '@/stores/session';
import { Toaster } from '@/components/ui/toaster';
import { ImageLightbox } from '@/components/ui/image-lightbox';
import { PwaUpdatePrompt } from '@/components/feedback/pwa-update';
import { ErrorBoundary } from './error-boundary';
import { Splash } from './guards';
import { AppProviders } from './providers';
import { router } from './router';
import { queryClient } from '@/lib/query-client';
import { outboxWorker } from '@/lib/outbox/worker';

export function App() {
  useTheme();
  useSessionBootstrap();
  const initialized = useSessionStore(state => state.initialized);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      useSessionStore.getState().clear();
      queryClient.clear();
    });

    setCsrfRefreshHandler(async () => {
      try {
        const me = await authApi.me();
        useSessionStore.getState().setAuth({
          account: me.account,
          csrf: me.csrf_token,
          features: me.features,
          session: me.session,
        });
        return true;
      } catch {
        return false;
      }
    });

    if (initialized) {
      outboxWorker.start();
    }

    return () => {
      setUnauthorizedHandler(null);
      setCsrfRefreshHandler(null);
      outboxWorker.stop();
    };
  }, [initialized]);

  return (
    <ErrorBoundary>
      <AppProviders>
        {initialized ? (
          <>
            <RouterProvider router={router} />
            <Toaster />
            <ImageLightbox />
            <PwaUpdatePrompt />
          </>
        ) : (
          <Splash />
        )}
      </AppProviders>
    </ErrorBoundary>
  );
}
