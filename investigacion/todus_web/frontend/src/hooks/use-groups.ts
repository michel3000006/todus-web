import { useEffect } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  groupsApi,
  type GroupConfigUpdate,
  type GroupCreatePayload,
} from '@/lib/api/groups';
import { DEFAULT_PAGE_SIZE } from '@/lib/constants';
import { dbEvents } from '@/lib/db/events';
import {
  groupMemberRecordToDto,
  groupRecordToDto,
  groupsRepo,
} from '@/lib/db/repositories/groups';
import { logger } from '@/lib/logger';

function warnCache(scope: string, error: unknown): void {
  logger.warn(`No se pudo actualizar la caché local de grupos (${scope})`, {
    error: error instanceof Error ? error.message : String(error),
  });
}

/** Invalida las queries de grupos cuando el repositorio local cambia (SSE, mutaciones). */
export function useGroupsLiveUpdates(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    return dbEvents.on('groups:changed', () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    });
  }, [queryClient]);
}

export function useGroupsList(limit = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: ['groups', 'list', limit],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const offset = pageParam;
      try {
        const page = await groupsApi.list({ limit, offset, enrich: true });
        try {
          await groupsRepo.saveMany(page.items, { emit: false });
        } catch (error) {
          warnCache('list', error);
        }
        return page;
      } catch (error) {
        if (offset === 0) {
          try {
            const cached = await groupsRepo.getAll();
            if (cached.length > 0) {
              return {
                items: cached.map(groupRecordToDto),
                total: cached.length,
                limit,
                offset: 0,
                next_offset: null,
              };
            }
          } catch (cacheError) {
            warnCache('list:fallback', cacheError);
          }
        }
        throw error;
      }
    },
    getNextPageParam: lastPage => lastPage.next_offset ?? undefined,
  });
}

export function useGroup(jid: string) {
  return useQuery({
    queryKey: ['groups', 'detail', jid],
    enabled: Boolean(jid),
    queryFn: async () => {
      try {
        const group = await groupsApi.get(jid);
        try {
          await groupsRepo.save(group, { emit: false });
        } catch (error) {
          warnCache('detail', error);
        }
        return group;
      } catch (error) {
        try {
          const cached = await groupsRepo.get(jid);
          if (cached) return groupRecordToDto(cached);
        } catch (cacheError) {
          warnCache('detail:fallback', cacheError);
        }
        throw error;
      }
    },
  });
}

export function useGroupMembers(jid: string) {
  return useQuery({
    queryKey: ['groups', 'members', jid],
    enabled: Boolean(jid),
    queryFn: async () => {
      try {
        const result = await groupsApi.members(jid);
        try {
          await groupsRepo.saveMembers(jid, result.items, { emit: false });
        } catch (error) {
          warnCache('members', error);
        }
        return result;
      } catch (error) {
        try {
          const cached = await groupsRepo.getMembers(jid);
          if (cached.length > 0) {
            return { items: cached.map(groupMemberRecordToDto), total: cached.length };
          }
        } catch (cacheError) {
          warnCache('members:fallback', cacheError);
        }
        throw error;
      }
    },
  });
}

/** Enlace de invitación: no reintenta para mostrar antes el 403 controlado. */
export function useGroupLink(jid: string) {
  return useQuery({
    queryKey: ['groups', 'link', jid],
    enabled: Boolean(jid),
    retry: false,
    staleTime: 15_000,
    queryFn: () => groupsApi.getLink(jid),
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: GroupCreatePayload) => groupsApi.create(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (link: string) => groupsApi.join(link),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function useGroupInfoByLink() {
  return useMutation({
    mutationFn: (link: string) => groupsApi.infoByLink(link),
  });
}

export function useLeaveGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jid: string) => groupsApi.leave(jid),
    onSuccess: async (_data, jid) => {
      try {
        await groupsRepo.remove(jid, { emit: false });
      } catch (error) {
        warnCache('leave', error);
      }
      queryClient.removeQueries({ queryKey: ['groups', 'detail', jid] });
      queryClient.removeQueries({ queryKey: ['groups', 'members', jid] });
      queryClient.removeQueries({ queryKey: ['groups', 'link', jid] });
      await queryClient.invalidateQueries({ queryKey: ['groups', 'list'] });
    },
  });
}

export function useAddGroupMembers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { jid: string; members: string[] }) =>
      groupsApi.addMembers(variables.jid, variables.members),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function useExpelGroupMembers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { jid: string; members: string[] }) =>
      groupsApi.expelMembers(variables.jid, variables.members),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function usePromoteGroupMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { jid: string; member: string }) =>
      groupsApi.promote(variables.jid, variables.member),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function useDemoteGroupMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { jid: string; member: string }) =>
      groupsApi.demote(variables.jid, variables.member),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function useSetGroupLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { jid: string; link: string }) =>
      groupsApi.setLink(variables.jid, variables.link),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

export function useUpdateGroupConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { jid: string; payload: GroupConfigUpdate }) =>
      groupsApi.updateConfig(variables.jid, variables.payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}
