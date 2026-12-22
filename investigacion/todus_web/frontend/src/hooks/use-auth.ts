import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { authApi, type LoginInput } from '@/lib/api/auth';
import { isApiError } from '@/lib/api/errors';
import { accountsRepo } from '@/lib/db/repositories/account';
import { metaRepo } from '@/lib/db/repositories/app-meta';
import { logger } from '@/lib/logger';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/ui';

let bootstrapRequest: ReturnType<typeof authApi.me> | null = null;

/**
 * Restaura la sesión desde la cookie HttpOnly al arrancar la SPA.
 * Se ejecuta una sola vez aunque React StrictMode monte el efecto dos veces.
 */
export function useSessionBootstrap(): void {
  const initialized = useSessionStore(state => state.initialized);
  const setAuth = useSessionStore(state => state.setAuth);
  const clear = useSessionStore(state => state.clear);
  const markInitialized = useSessionStore(state => state.markInitialized);

  useEffect(() => {
    if (initialized) return;
    let alive = true;
    const request = bootstrapRequest ?? authApi.me();
    bootstrapRequest = request;

    request
      .then(me => {
        if (!alive) return;
        setAuth({
          account: me.account,
          csrf: me.csrf_token,
          features: me.features,
          session: me.session,
        });
      })
      .catch(error => {
        if (!alive) return;
        if (!(isApiError(error) && error.status === 401)) {
          logger.warn('No se pudo restaurar la sesión', { code: isApiError(error) ? error.code : 'UNKNOWN' });
        }
        clear();
      })
      .finally(() => {
        if (bootstrapRequest === request) bootstrapRequest = null;
        if (alive) markInitialized();
      });

    return () => {
      alive = false;
    };
  }, [initialized, setAuth, clear, markInitialized]);
}

export function useLogin(): {
  login: (input: LoginInput) => Promise<void>;
  pending: boolean;
} {
  const setAuth = useSessionStore(state => state.setAuth);
  const [pending, setPending] = useState(false);

  const login = async (input: LoginInput): Promise<void> => {
    setPending(true);
    try {
      const response = await authApi.login(input);
      let me: Awaited<ReturnType<typeof authApi.me>> | null = null;
      try {
        me = await authApi.me();
      } catch (error) {
        logger.warn('No se pudo consultar el estado de sesión tras el login', {
          code: isApiError(error) ? error.code : 'UNKNOWN',
        });
      }
      setAuth({
        account: me?.account ?? response.account,
        csrf: me?.csrf_token ?? response.csrf_token,
        features: me?.features ?? response.features,
        session: me?.session ?? null,
      });

      // Persistencia local no bloqueante: si IndexedDB falla, la sesión ya está abierta.
      const now = new Date().toISOString();
      void Promise.all([
        accountsRepo.save({
          username: response.account.username,
          jid: response.account.jid,
          todusId: response.account.todus_id,
          displayName: response.account.display_name,
          avatarUrl: response.account.avatar_url,
          phoneHint: input.remember ? response.account.username : null,
          lastLoginAt: now,
        }),
        metaRepo.set('lastLoginAt', now),
        metaRepo.set('phoneHint', input.remember ? response.account.username : null),
      ]).catch(error => {
        logger.warn('No se pudo guardar la cuenta en IndexedDB', {
          code: isApiError(error) ? error.code : 'DB_ERROR',
        });
      });
    } finally {
      setPending(false);
    }
  };

  return { login, pending };
}

export function useLogout(): () => Promise<void> {
  const clear = useSessionStore(state => state.clear);
  const queryClient = useQueryClient();

  return async () => {
    try {
      await authApi.logout();
    } catch (error) {
      // La cookie puede haber caducado ya; cerramos igualmente la sesión local.
      logger.warn('Logout remoto falló', { code: isApiError(error) ? error.code : 'UNKNOWN' });
    } finally {
      clear();
      queryClient.clear();
      toast('info', 'Sesión cerrada.');
    }
  };
}
