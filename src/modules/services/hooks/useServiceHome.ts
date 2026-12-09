import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getServiceHome } from '../api/ServiceAPI';
import { parseServiceHomeLayout } from '../utils/serviceHomeLayout';

export const SERVICE_HOME_QUERY_KEY = ['service-home'];

/**
 * Matches the server's 60 s cache: a manager's publish shows up on the next
 * focus, foreground or pull-to-refresh after that. HomeScreen drives those
 * refetches; child sections only read the shared cache, so there is one
 * request per refresh however many sections are on screen.
 */
export const SERVICE_HOME_STALE_TIME = 60 * 1000;

export const useServiceHome = () => {
  return useQuery({
    queryKey: SERVICE_HOME_QUERY_KEY,
    queryFn: getServiceHome,
    staleTime: SERVICE_HOME_STALE_TIME,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: 1,
  });
};

/** The validated dynamic layout, or null when the legacy screen should be used. */
export const useServiceHomeLayout = () => {
  const query = useServiceHome();
  const layout = useMemo(() => parseServiceHomeLayout(query.data?.layout), [query.data]);
  return { ...query, layout };
};
