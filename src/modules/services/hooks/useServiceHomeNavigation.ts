import { useCallback, useRef } from 'react';
import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { HomeStackParamList } from '../navigation/type';
import type { HomeDestination } from '../types/ServiceHomeTypes';
import { getServiceByCategory } from '../api/ServiceAPI';
import { prefetchService } from '../utils/serviceCache';
import { isApprovedHttpsUrl } from '../../common/utils/approvedUrl';

export type ServiceHomeNavigation = NativeStackNavigationProp<HomeStackParamList>;

/** Taps within this window after an accepted tap are ignored. */
export const NAVIGATION_LOCK_MS = 800;

/** External links follow the app's approved-host policy (https, rewardplanners.com hosts). */
export const isAllowedExternalUrl = (url: string): boolean => isApprovedHttpsUrl(url);

/**
 * The Mutual Fund category, whatever the dashboard calls it ("Mutual Funds",
 * "MF Calculator", "MF Planner"…): it opens the informative MF module, not a listing.
 */
export const isMutualFundCategory = (title: string) => {
  const name = String(title || '').toLowerCase();
  return /\bmutual\s*funds?\b/.test(name) || /\bmf\b/.test(name);
};

/**
 * Opens a category the same way the Explore Services grid always has:
 * Mutual Fund opens the calculators, `direct` categories open their single
 * service, everything else opens the category listing.
 */
export async function openServiceCategory(
  navigation: ServiceHomeNavigation,
  { categoryId, displayType, title }: { categoryId: number; displayType: string; title: string },
) {
  if (isMutualFundCategory(title)) {
    navigation.navigate('MutualFundCalculators');
    return;
  }
  if (displayType.toLowerCase() === 'direct') {
    try {
      const result = await getServiceByCategory(categoryId);
      const serviceId = Number((result as { service?: { id?: unknown } })?.service?.id || 0);
      if (Number.isSafeInteger(serviceId) && serviceId > 0) {
        prefetchService(serviceId);
        navigation.navigate('ServiceDescription', { serviceId, categoryId, title });
        return;
      }
    } catch {
      // Fall through to the listing; it handles an empty category itself.
    }
  }
  navigation.navigate('Government_Document_Screen', { categoryId, title: title || undefined });
}

export type NavigateOptions = {
  /**
   * Variant behind the price a service card displayed. Only applied to a plain
   * `service` destination; explicit `variant`/`enquiry` targets keep their own.
   */
  displayed?: { service_id: number; variant_id: number | null };
};

/** Performs the navigation for one destination. Returns false when nothing was opened. */
export function navigateToDestination(
  navigation: ServiceHomeNavigation,
  destination: HomeDestination,
  title?: string,
  options: NavigateOptions = {},
): boolean {
  switch (destination.type) {
    case 'service':
      prefetchService(destination.service_id);
      navigation.navigate('ServiceDescription', {
        serviceId: destination.service_id,
        categoryId: destination.category_id,
        // The variant whose price the card showed, so details opens on the same price.
        variantId:
          options.displayed?.service_id === destination.service_id
            ? options.displayed.variant_id ?? undefined
            : undefined,
        title,
      });
      return true;
    case 'variant':
    case 'enquiry':
      // ServiceDescription preselects the variant; enquiry-only services show
      // the enquiry form there instead of cart actions.
      prefetchService(destination.service_id);
      navigation.navigate('ServiceDescription', {
        serviceId: destination.service_id,
        variantId: destination.variant_id,
        title,
      });
      return true;
    case 'service_category':
      openServiceCategory(navigation, {
        categoryId: destination.category_id,
        displayType: destination.display_type,
        title: title ?? '',
      });
      return true;
    case 'services':
      navigation.navigate('ServiceHomeSection', { serviceIds: destination.service_ids, title });
      return true;
    case 'bundle':
      navigation.navigate('PackScreen', { bundleId: destination.bundle_id, title });
      return true;
    case 'campaign':
      navigation.navigate('ServiceCampaign', { campaignId: destination.campaign_id, title });
      return true;
    case 'section':
      navigation.navigate('ServiceHomeSection', { sectionKey: destination.section_key, title });
      return true;
    case 'external_url':
      if (!isAllowedExternalUrl(destination.url)) return false;
      Linking.openURL(destination.url).catch(() => undefined);
      return true;
    default:
      return false;
  }
}

/**
 * One tap handler for every dynamic home item. Repeated taps inside
 * NAVIGATION_LOCK_MS are dropped so a double tap can't push two screens.
 */
export function useServiceHomeNavigation() {
  const navigation = useNavigation<ServiceHomeNavigation>();
  const lastTapAt = useRef(0);

  return useCallback(
    (destination: HomeDestination | null | undefined, title?: string, options?: NavigateOptions) => {
      if (!destination) return false;
      const now = Date.now();
      if (now - lastTapAt.current < NAVIGATION_LOCK_MS) return false;
      lastTapAt.current = now;
      try {
        return navigateToDestination(navigation, destination, title, options);
      } catch (error) {
        __DEV__ && console.warn('[ServiceHome] navigation failed', destination, error);
        return false;
      }
    },
    [navigation],
  );
}
