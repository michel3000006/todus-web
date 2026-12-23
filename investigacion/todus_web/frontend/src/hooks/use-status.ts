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
      return statusApi.publish(content);
    },
    [features.status_publish],
  );

  const deleteStatus = useCallback(
    async (statusId: string): Promise<boolean> => {
      if (!features.status_publish) {
        logger.warn('Borrar estados no disponible (status_publish=false)');
        return false;
      }
      await statusApi.delete(statusId);
      return true;
    },
    [features.status_publish],
  );

  const getStatus = useCallback(
    async (uid: string): Promise<StatusDTO | null> => {
      if (!features.status_read) {
        logger.warn('Leer estados no disponible (status_read=false)');
        return null;
      }
      return statusApi.get(uid);
    },
    [features.status_read],
  );

  const followGet = useCallback(async (uid: string): Promise<StatusFollowResponse | null> => {
    return statusApi.followGet(uid);
  }, []);

  const follow = useCallback(async (uid: string): Promise<boolean> => {
    await statusApi.follow(uid);
    return true;
  }, []);

  const unfollow = useCallback(async (uid: string): Promise<boolean> => {
    await statusApi.unfollow(uid);
    return true;
  }, []);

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
