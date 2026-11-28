import { queryClient } from '../../../../query/queryClient';
import { fetchActiveFeaturedCampaign } from '../../api/FeaturedCampaignApi';

export const prefetchFeaturesProductSection = () =>
  queryClient.prefetchQuery({
    queryKey: ['ecommerce', 'home', 'featured-campaign'],
    queryFn: fetchActiveFeaturedCampaign,
    staleTime: 5 * 60 * 1000,
  });

export { default } from './FeaturedCampaignSection';
