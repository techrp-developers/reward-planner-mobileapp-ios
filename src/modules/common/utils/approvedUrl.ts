const APPROVED_HOSTS = ['rewardplanners.com', 'www.rewardplanners.com', 'api.rewardplanners.com'];

export function isApprovedHttpsUrl(value?: string | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && APPROVED_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

export default isApprovedHttpsUrl;
