import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NormalizedServiceData } from '../types/ServiceTypes';
import type { BundleEnquiryField } from '../api/BundleAPI';

export type HomeStackParamList = {
  Home: undefined;
  ServiceSearch: undefined;
  ExternalCategories: { providerId?: string; providerName: string };
  ExternalComingSoon: { providerName: string; availability: 'unavailable' | 'could-not-check' } | undefined;
  ExternalEnquiry: { providerId: string; providerName: string; serviceType: import('../external/api').CatalogueItem; category: import('../external/api').CatalogueItem };
  ExternalConfirmation: { enquiryNo: string; serviceType: import('../external/api').CatalogueItem; category: import('../external/api').CatalogueItem };
  MyEnquiries: undefined;
  ExternalEnquiryDetail: { enquiryId: string };
  MutualFundCalculators: undefined;
  CommonQuestions: undefined;
  FAQListing: { categoryId: string; categoryTitle: string };
  SIPCalculator: undefined;
  GoalSIPCalculator: undefined;
  SmartGoalCalculator: undefined;
  InflationCalculator: undefined;
  CostOfDelayCalculator: undefined;
  LumpsumCalculator: undefined;
  RetirementCalculator: undefined;
  StepUpSIPCalculator: undefined;
  SWPCalculator: undefined;
  ServiceDescription: {
    serviceId: number;
    categoryId?: number;
    title?: string;
    serviceData?: NormalizedServiceData;
  };
  Health: undefined;
  SuperTopUp: undefined;
  PersonalAccident: undefined;
  Government_Document_Screen: {
    categoryId: number;
  };
  DocumentUpload: {
    order_id: number;
    parent_order_id: string;
  };
  PackScreen: {
    packType?: 'home' | 'married' | 'job';
    bundleId?: number;
    categoryId?: number;
    title?: string;
  };
  PackEnquiryForm: {
    bundleId?: number;
    title?: string;
    description?: string;
    price?: string;
    image?: string;
    oldPrice?: string;
    offerPrice?: string;
    coins?: string;
    days?: string;
    enquiryFields?: BundleEnquiryField[];
    safetyTitle?: string;
    safetyText?: string;
  };
  SubmittedSuccessful?: {
    statusText?: string;
    title?: string;
    description?: string;
    enquiryId?: string;
    /** When true, auto-navigates to the Services home screen after redirectDelayMs. */
    redirectToHome?: boolean;
    redirectDelayMs?: number;
  };
  CartScreen: undefined;
  Profile: { context?: 'services' } | undefined;
  MyOrder: undefined;
  ServiceOrderDetail: { parent_order_id: string };
  ServiceCancellationRequest: {
    service_order_id: number;
    parent_order_id: string;
    order_ref: string;
    service_name: string;
    variant_name?: string;
    image_url?: string | null;
  };
  ServiceCancellationDetails: {
    service_order_id: number;
    parent_order_id: string;
    service_id?: number | null;
  };
  ServiceFeedback: {
    service_order_id: number;
    parent_order_id: string;
    order_ref: string;
    service_name: string;
    variant_name?: string;
    image_url?: string | null;
  };
  WalletHistory: undefined;
  TodoList: undefined;
  AddAddressMap: { fromCart?: boolean; manageOnly?: boolean } | undefined;
  PrivacyPolicy: undefined;
  TermsAndConditions: undefined;
  HelpForm: { context?: 'dashboard' | 'ecommerce' | 'services' | 'bbps' | 'step_counter' } | undefined;
  MyTickets: undefined;
  OrderConfirmedScreen: { order_id?: number } | undefined;
  CommonQuestionsScreen: undefined;
  ArticleDetails: { articleId: number; sectionId: number };
  MFInvestorsDetail: { categoryId: number };
  MFSectionArticles: { sectionId: number; sectionTitle: string };
  AddressSelect: { fromCart?: boolean; manageOnly?: boolean } | undefined;
  AddressDetails:
    | undefined
    | {
        mode?: "add" | "edit";
        addressId?: number;
        manageOnly?: boolean;
        initialData?: {
          saveAs?: "Home" | "Work" | "Other";
          flatHouseBuilding?: string;
          areaLocality?: string;
          landmark?: string;
          name?: string;
          phone?: string;
          pincode?: string;
          city?: string;
          state?: string;
          state_id?: number;
          isDefault?: boolean;
        };
      };

  ServiceCheckoutScreen: {
    mode?: 'buy_now' | 'cart';
    service_id?: number;
    variant_id?: number;
    bundle_id?: number; 
    selected_items?: number[];
    previewData?: any; 
    redeem_coins?: number;
  };
};

export type ServicePreviewItem = {
  id: number | string;
  service_id: number | null;
  variant_id: number | null;

  service_name: string;
  variant_name: string;
  description: string;

  price: number;
  mrp: number;

  documents: string[];

  isBundle?: boolean;
  bundle_items?: any[];
};

export type MainTabParamList = {
  HomeTab: NavigatorScreenParams<HomeStackParamList>;
  Profile: undefined;
};

export type ServiceItem = {
  service_id: number;
  variant_id: number;
  name: string;
  title?: string;
  description?: string;
  enquiry?: boolean | number;
  rating?: number;
  review_count?: number;
  total_orders?: number;
  price: number;
  mrp?: number;
  discount_percent?: number;
  coins?: number;
  service_image?: string | null;
  variant_image?: string | null;
  image?: string | null; // For backward compatibility
};

export type BannerItem = {
  banner_id: number;
  title: string;
  image_url: string;
  redirect_type: 'service' | 'url' | 'category' | 'bundle';
  redirect_id?: number | null;
  redirect_url?: string | null;
};

export type SectionItem = ServiceItem | BannerItem;

export type ServiceSection = {
  section_id: number;
  title: string;
  section_key: string;
  layout_type: 'horizontal' | 'vertical' | 'grid' | 'carousel';
  section_type: 'services' | 'bundles' | 'promotions' | 'banners';
  items: SectionItem[];
};

export type ServiceHomeResponse = {
  success: boolean;
  data?: ServiceSection[];
  message?: string;
};
