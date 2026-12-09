type CampaignNavigationPoster = {
  campaign_id: number;
  title?: string;
  redirect_type?: string | null;
  redirect_id?: number | null;
  redirect_url?: string | null;
  module?: 'product' | 'service';
};

export function openCampaignPoster(navigation: any, poster: CampaignNavigationPoster) {
  if (poster.redirect_type === 'campaign' && poster.redirect_id) {
    navigation.navigate(poster.module === 'service' ? 'ServiceCampaign' : 'Campaign', {
      campaignId: poster.redirect_id,
      title: poster.title,
    });
    return;
  }

  if (poster.redirect_type === 'content' && poster.redirect_id) {
    navigation.navigate(poster.module === 'service' ? 'ServiceCampaign' : 'CampaignProducts', {
      contentId: poster.redirect_id,
      campaignId: poster.campaign_id,
      title: poster.title,
    });
    return;
  }

  if (poster.redirect_url) {
    navigation.navigate(poster.module === 'service' ? 'ServiceCampaign' : 'CampaignProducts', {
      campaignId: poster.campaign_id,
      title: poster.title,
    });
  }
}
