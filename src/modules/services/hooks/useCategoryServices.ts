import { useEffect, useState } from 'react';
import {
  getCategoryServices,
  getCachedCategoryServices,
  type CategoryMeta,
  type CategoryServiceItem,
  type CategoryServicesResult,
} from '../services/categoryServices';

type UseCategoryServicesState = {
  loading: boolean;
  error: string | null;
  services: CategoryServiceItem[];
  directServiceId: number | null;
  directTitle?: string;
  /** Name, icon, description and theme fields of the category (when the API sends them). */
  category: CategoryMeta | null;
};

const fromResult = (result: CategoryServicesResult): UseCategoryServicesState =>
  result.kind === 'direct'
    ? {
        loading: false,
        error: null,
        services: [],
        directServiceId: result.serviceId,
        directTitle: result.title,
        category: result.category ?? null,
      }
    : {
        loading: false,
        error: null,
        services: result.services,
        directServiceId: null,
        category: result.category ?? null,
      };

export function useCategoryServices(categoryId: number): UseCategoryServicesState {
  const [state, setState] = useState<UseCategoryServicesState>(() => {
    const cached =
      Number.isFinite(categoryId) && categoryId > 0
        ? getCachedCategoryServices(categoryId)
        : null;

    if (cached) return fromResult(cached);

    return {
      loading: true,
      error: null,
      services: [],
      directServiceId: null,
      category: null,
    };
  });

  useEffect(() => {
    let cancelled = false;

    if (!Number.isFinite(categoryId) || categoryId <= 0) {
      setState({
        loading: false,
        error: 'Invalid category.',
        services: [],
        directServiceId: null,
        category: null,
      });
      return;
    }

    const cached = getCachedCategoryServices(categoryId);
    if (cached) {
      setState(fromResult(cached));
      return;
    }

    setState(prev => ({ ...prev, loading: true, error: null }));

    getCategoryServices(categoryId)
      .then(result => {
        if (cancelled) return;
        setState(fromResult(result));
      })
      .catch(() => {
        if (cancelled) return;
        setState({
          loading: false,
          error: 'Failed to load services. Please try again.',
          services: [],
          directServiceId: null,
          category: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  return state;
}
