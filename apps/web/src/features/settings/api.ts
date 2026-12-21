import type { SettingKey, SettingValueMap } from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export function useSettings(slug: string) {
  return useQuery({
    queryKey: queryKeys.branch(slug).settings,
    queryFn: () => api.epSet01(),
    staleTime: FIVE_MINUTES_MS,
    enabled: Boolean(slug),
  });
}

export interface SaveSettingVars<K extends SettingKey = SettingKey> {
  key: K;
  value: SettingValueMap[K];
}

export function useSaveSetting(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: SaveSettingVars) =>
      api.epSet02(args.key, args.value as never),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.branch(slug).settings });
    },
  });
}
