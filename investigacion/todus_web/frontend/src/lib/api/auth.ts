import { apiRequest } from './client';
import type {
  HealthDTO,
  LoginResponseDTO,
  MeResponseDTO,
  ReconnectResponseDTO,
  SessionStatusDTO,
} from './types';

export interface LoginInput {
  phone: string;
  password: string;
  remember: boolean;
}

/**
 * Llamadas de autenticación del BFF.
 *
 * El token ToDus nunca viaja al navegador: solo la cookie HttpOnly y el CSRF
 * opaco de la respuesta.
 */
export const authApi = {
  login: (input: LoginInput): Promise<LoginResponseDTO> =>
    apiRequest<LoginResponseDTO>('/auth/login', {
      method: 'POST',
      body: input,
      skipAuthHandler: true,
    }),

  me: (): Promise<MeResponseDTO> =>
    apiRequest<MeResponseDTO>('/auth/me', { skipAuthHandler: true }),

  logout: (): Promise<void> => apiRequest<void>('/auth/logout', { method: 'POST' }),

  health: (): Promise<HealthDTO> => apiRequest<HealthDTO>('/health', { skipAuthHandler: true }),
};

export const sessionApi = {
  info: () => apiRequest<SessionStatusDTO>('/session'),
  ping: () => apiRequest<{ ok: boolean; latency_ms: number | null; at: string }>('/session/ping', {
    method: 'POST',
  }),
  reconnect: () => apiRequest<ReconnectResponseDTO>('/session/reconnect', { method: 'POST' }),
  close: () => apiRequest<void>('/session/close', { method: 'POST' }),
};
