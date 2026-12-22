/** Hook de Estados: publicar, seguir/dejar de seguir, leer estado. */
import { useCallback } from 'react';
import { useSessionStore } from '@/stores/session';
import { statusApi } from '@/lib/api/status';
import { logger } from '@/lib/logger';
import type { components } from '@/lib/api/schema';

type StatusDTO = components['schemas']['StatusDTO'];
type StatusPublishResponse = components['schemas']['StatusPublishResponse'];
type StatusFollowResponse = components['schemas']['StatusFollowResponse'];

export function useStatus() {
  const features = useSessionStore(state => state.features);

  const publish = useCallback(
    async (content: string): Promise<StatusPublishResponse | null> => {
      if (!features.status_publish) {
        logger.warn('Publicar estados no disponible (status_publish=false)');
        return null;
      }
      try {
        return await statusApi.publish(content);
      } catch (error) {
        logger.error('Error publicando estado', { error: String(error) });
        return null;
      }
    },
    [features.status_publish],
  );

  const deleteStatus = useCallback(
    async (statusId: string): Promise<boolean> => {
      if (!features.status_publish) {
        logger.warn('Borrar estados no disponible (status_publish=false)');
        return false;
      }
      try {
        await statusApi.delete(statusId);
        return true;
      } catch (error) {
        logger.error('Error borrando estado', { error: String(error) });
        return false;
      }
    },
    [features.status_publish],
  );

  const getStatus = useCallback(
    async (uid: string): Promise<StatusDTO | null> => {
      if (!features.status_read) {
        logger.warn('Leer estados no disponible (status_read=false)');
        return null;
      }
      try {
        return await statusApi.get(uid);
      } catch (error) {
        logger.error('Error obteniendo estado', { error: String(error) });
        return null;
      }
    },
    [features.status_read],
  );

  const followGet = useCallback(
    async (uid: string): Promise<StatusFollowResponse | null> => {
      try {
        return await statusApi.followGet(uid);
      } catch (error) {
        logger.error('Error obteniendo seguimiento', { error: String(error) });
        return null;
      }
    },
    [],
  );

  const follow = useCallback(
    async (uid: string): Promise<boolean> => {
      try {
        await statusApi.follow(uid);
        return true;
      } catch (error) {
        logger.error('Error siguiendo usuario', { error: String(error) });
        return false;
      }
    },
    [],
  );

  const unfollow = useCallback(
    async (uid: string): Promise<boolean> => {
      try {
        await statusApi.unfollow(uid);
        return true;
      } catch (error) {
        logger.error('Error dejando de seguir usuario', { error: String(error) });
        return false;
      }
    },
    [],
  );

  return {
    features,
    publish,
    deleteStatus,
    getStatus,
    followGet,
    follow,
    unfollow,
  };
}