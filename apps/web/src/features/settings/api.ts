import { ApiError, type SettingKey, type SettingValueMap } from '@pulikkal/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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

/**
 * Fetches the branch's UPI QR picture (EP-SET-03) only when settings.payment_qr.file_key is set.
 * Returns null on 404 or when unset (BR-FEE-16, D-073).
 */
export function usePaymentQr(slug: string): { url: string | null; isLoading: boolean } {
  const settingsQuery = useSettings(slug);
  const fileKey = settingsQuery.data?.payment_qr?.file_key ?? null;

  const qrQuery = useQuery({
    queryKey: queryKeys.branch(slug).paymentQr(fileKey ?? ''),
    queryFn: async (): Promise<Blob | null> => {
      try {
        return await api.epSet03();
      } catch (err) {
        if (err instanceof ApiError && err.code === 'NOT_FOUND') {
          return null;
        }
        throw err;
      }
    },
    enabled: Boolean(slug) && Boolean(fileKey),
    staleTime: FIVE_MINUTES_MS,
    retry: false,
  });

  const blob = fileKey ? (qrQuery.data ?? null) : null;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return {
    url,
    isLoading: Boolean(fileKey) && qrQuery.isLoading,
  };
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
