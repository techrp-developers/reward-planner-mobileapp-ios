import { useQuery } from '@tanstack/react-query';

import api from '../../common/auth/api/axios';

/**
 * Dashboard-approved support contact (contract service_support_config.v1), resolved by the
 * backend service → category → default. `null` means nothing is approved: the app shows no
 * phone/WhatsApp numbers and offers the in-app help request instead. There is no live
 * availability source, so the app never claims the team is "online".
 */
export type ServiceSupport = {
  heading: string;
  message: string | null;
  /** tel: URL, only when the call channel is enabled. */
  callUrl: string | null;
  callDisplay: string | null;
  /** https://wa.me/<digits>, only when the WhatsApp channel is enabled. */
  whatsappUrl: string | null;
  /** mailto: URL, only when the email channel is enabled. */
  emailUrl: string | null;
  workingHours: string | null;
};

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const digits = (value: unknown) => {
  const d = String(value ?? '').replace(/\D/g, '');
  return d.length >= 10 && d.length <= 15 ? d : null;
};

export function parseServiceSupport(raw: unknown): ServiceSupport | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const channels = (s.channels && typeof s.channels === 'object' ? s.channels : {}) as Record<string, unknown>;
  const call = channels.call === true ? digits(s.call_number) : null;
  const whatsapp = channels.whatsapp === true ? digits(s.whatsapp_number) : null;
  const email = channels.email === true ? text(s.email) : null;
  if (!call && !whatsapp && !email) return null;
  return {
    heading: text(s.heading) ?? 'Need help?',
    message: text(s.message),
    callUrl: call ? `tel:+${call}` : null,
    callDisplay: call ? text(s.call_number) : null,
    whatsappUrl: whatsapp ? `https://wa.me/${whatsapp}` : null,
    emailUrl: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${email}` : null,
    workingHours: text(s.working_hours),
  };
}

export async function getServiceSupportConfig(params: { serviceId?: number; categoryId?: number }) {
  const res = await api.get('/v1/service/support-config', {
    params: {
      ...(params.serviceId ? { service_id: params.serviceId } : {}),
      ...(params.categoryId ? { category_id: params.categoryId } : {}),
    },
  });
  return parseServiceSupport(res?.data?.data?.support);
}

/** Support contact for a service or category; null while loading, on error or when none is approved. */
export function useServiceSupport(params: { serviceId?: number; categoryId?: number }, enabled = true) {
  const query = useQuery({
    queryKey: ['service-support-config', params.serviceId ?? 0, params.categoryId ?? 0],
    queryFn: () => getServiceSupportConfig(params),
    enabled: enabled && Boolean(params.serviceId || params.categoryId),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  return query.data ?? null;
}

export type ServiceWalletCapabilities = { earningEnabled: boolean; redemptionEnabled: boolean };

/**
 * Live service wallet capability (support-config wallet_capabilities). Orders store the
 * configured earn amount even while earning is off, so screens gate earning text on this.
 * null while loading or on error: treat as "not enabled".
 */
export function useServiceWalletCapabilities(enabled = true): ServiceWalletCapabilities | null {
  const query = useQuery({
    queryKey: ['service-wallet-capabilities'],
    queryFn: async () => {
      const res = await api.get('/v1/service/support-config');
      const caps = res?.data?.data?.wallet_capabilities;
      if (!caps || typeof caps !== 'object') return null;
      return { earningEnabled: caps.earning_enabled === true, redemptionEnabled: caps.redemption_enabled === true };
    },
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  return query.data ?? null;
}
