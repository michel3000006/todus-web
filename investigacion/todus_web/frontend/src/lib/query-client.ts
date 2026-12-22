import { QueryClient } from '@tanstack/react-query';

/** Cliente único de TanStack Query; se limpia al cerrar sesión. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
