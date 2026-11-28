import api from '../../common/auth/api/axios';

export type CatalogueItem = {
  id: string;
  code: string;
  name: string;
  imageKey?: string | null;
  iconKey?: string | null;
  shortDescription?: string | null;
  isAcceptingEnquiries?: boolean;
  sort_order?: number;
};
export type FormField = {
  fieldKey: string;
  label: string;
  inputType: 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'SELECT' | 'MULTI_SELECT';
  isRequired: boolean;
  options: { code: string; label: string }[] | null;
  fieldGroup?: string | null;
  helpText?: string | null;
};
export type Answer = string | number | boolean | string[];
export type EnquiryPayload = { providerId: string; serviceTypeId: string; customerName: string; customerMobile: string; cityArea: string; pincode: string; addressId?: string; pickupRequired: boolean; partnerShareConsent: boolean; items: { categoryId: string; itemName: string; quantity: number; answers: Record<string, Answer>; itemNotes?: string; photos?: string[] }[] };
export type EnquiryResult = { enquiryId: string; enquiryNo: string; status: string; createdAt: string };
export type CustomerEnquiry = {
  id: string;
  enquiryNo: string;
  status: string;
  statusLabel?: string;
  createdAt: string;
  itemCount?: number;
};
export type CustomerEnquiryDetail = {
  id: string;
  enquiryNo: string;
  status: string;
  statusLabel?: string;
  createdAt: string;
  customerName: string;
  customerMobile: string;
  cityArea: string;
  pincode: string;
  pickupRequired: boolean;
  customerNotes?: string | null;
  addressSnapshot?: Record<string, unknown> | null;
  providerName?: string;
  serviceTypeName?: string;
  items: {
    id: string;
    categoryName: string;
    itemName: string;
    quantity: number;
    notes?: string | null;
    answers: Record<string, { label: string; type: string; value: Answer; valueLabels?: string[] }>;
    photos: { url: string }[];
  }[];
};
export type UploadedPhoto = { reference: string; url: string };
const root = '/v1/external-services';
export const EXTERNAL_SERVICES_PROVIDER_CODE = 'UNITED_SHINE';
const segment = (id: string) => encodeURIComponent(id);
async function getList<T>(path: string, params?: object): Promise<T[]> {
  const response = await api.get(path, { params });
  if (response.data?.success !== true || !Array.isArray(response.data.data)) throw new Error('Invalid service response');
  return response.data.data;
}
export const getProviders = () => getList<CatalogueItem>(`${root}/providers`);
export const getProviderTypes = (providerId: string) => getList<CatalogueItem>(`${root}/providers/${segment(providerId)}/types`);
export const getProviderCategories = (providerId: string, typeId: string) => getList<CatalogueItem>(`${root}/providers/${segment(providerId)}/types/${segment(typeId)}/categories`);
export const getCategoryForm = (categoryId: string) => getList<FormField>(`${root}/categories/${segment(categoryId)}/form`);
export const getCustomerEnquiries = () => getList<CustomerEnquiry>(`${root}/enquiries`, { page: 1, limit: 20 });
export async function getCustomerEnquiry(id: string): Promise<CustomerEnquiryDetail> {
  const response = await api.get(`${root}/enquiries/${segment(id)}`);
  if (response.data?.success !== true || !response.data?.data || typeof response.data.data !== 'object') throw new Error('Invalid service response');
  return response.data.data;
}
export async function uploadEnquiryPhoto(uri: string, fileName: string, mimeType: string): Promise<UploadedPhoto> {
  const form = new FormData() as FormData & {
    append(name: string, value: { uri: string; name: string; type: string }): void;
  };
  form.append('photo', { uri, name: fileName, type: mimeType });
  const response = await api.post(`${root}/photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  const photo = response.data?.data;
  if (response.status !== 201 || response.data?.success !== true || !photo?.reference || !photo?.url) throw new Error('Unexpected photo upload response');
  return photo;
}
export function getExternalServiceProvider(providers: CatalogueItem[]): CatalogueItem | undefined {
  const provider = providers.find(item => item.code === EXTERNAL_SERVICES_PROVIDER_CODE);
  if (providers.length > 0 && !provider && __DEV__) {
    console.warn(`External services catalogue did not include provider ${EXTERNAL_SERVICES_PROVIDER_CODE}.`);
  }
  return provider;
}
export function getExternalServicesError(error: unknown): {
  status?: number;
  code?: string;
  message?: string;
  errors?: Record<string, unknown>;
} {
  const candidate = error as {
    response?: { status?: number; data?: { code?: string; message?: string; errors?: Record<string, unknown> } };
    code?: string;
    message?: string;
  };
  return {
    status: candidate?.response?.status,
    code: candidate?.response?.data?.code,
    message: candidate?.response?.data?.message || candidate?.message,
    errors: candidate?.response?.data?.errors,
  };
}
export async function submitEnquiry(payload: EnquiryPayload): Promise<EnquiryResult> {
  const response = await api.post(`${root}/enquiries`, payload);
  if (response.status !== 201 || response.data?.success !== true || !response.data?.data?.enquiryNo || !response.data?.data?.enquiryId) throw new Error('Unexpected enquiry response');
  return response.data.data;
}
