import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import ServiceDetailSkeleton from '../constant/ServiceDetailSkeleton';
import DynamicEnquiryForm from '../constant/DynamicEnquiryForm';
import KeyboardAwareForm, { type KeyboardAwareFormHandle } from '../common/KeyboardAwareForm';
import YouMayNeedServicesCarousel from '../constant/YouMayNeedServicesCarousel';
import {
  BookingBar,
  DetailsHero,
  DetailsSection,
  DocumentsList,
  FaqAccordion,
  HowItWorksTimeline,
  IncludedList,
  InfoBlocks,
  PriceCard,
  SupportCard,
  VariantSelector,
  type VariantOption,
} from '../details/ServiceDetailsParts';
import { createServiceEnquiry } from '../../api/ServiceAPI';
import { getBookingForm } from '../../api/ServiceBookingAPI';
import { addServiceToCart } from '../../api/CartAPI';
import { fetchUserInfo } from '../../../common/auth/api/AuthAPI';
import { useAuth } from '../../../common/auth/context/AuthContext';
import { useServiceDetails } from '../../hooks/useServiceDetails';
import HeaderCartButton from '../common/HeaderCartButton';
import type { HomeStackParamList } from '../../navigation/type';
import { SERVICE_CART_QUERY_KEY, SERVICE_CHECKOUT_QUERY_KEY } from '../../constant/queryKeys';
import { useStickyBottomCTA } from '../../../../bottombar/hooks/useStickyBottomCTA';
import { getServiceImageUrl } from '../../utils/serviceImage';
import { useServicesTheme } from '../../utils/useServicesTheme';
import {
  resolveDocuments,
  selectServiceVariant,
  resolveServiceDetails,
  variantLabel,
  variantPrice,
} from '../../utils/serviceDetailsContent';
import type { NormalizedVariant } from '../../types/ServiceTypes';
import { getServicePriceDisplay } from '../../utils/servicePriceDisplay';
import { ServiceThemeProvider, useCategoryDescriptor, type CategoryDescriptor } from '../../theme/serviceTheme';

type DetailsRoute = RouteProp<HomeStackParamList, 'ServiceDescription'>;
type Nav = NativeStackNavigationProp<HomeStackParamList>;

const NAME_FIELDS = ['name', 'user_name', 'full_name', 'username'];
const EMAIL_FIELDS = ['email', 'email_id', 'email_address'];
const CONTACT_FIELDS = ['mobile_number', 'phone', 'mobile', 'contact', 'phone_number'];
const CITY_FIELDS = ['city', 'town'];
const NOTES_FIELDS = ['additional_notes', 'notes', 'description', 'message', 'remarks'];
const TAP_LOCK_MS = 700;

function findFieldValue(values: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const v = values[alias];
    if (v && v.trim()) return v.trim();
  }
  return '';
}

/** Insurance products use their own quote journeys and can't go in the service cart. */
function insuranceRoute(serviceId: number, serviceName?: string | null): 'Health' | 'SuperTopUp' | 'PersonalAccident' | null {
  const name = String(serviceName || '').toLowerCase();
  if (serviceId === 12 || name.includes('health insurance')) return 'Health';
  if (serviceId === 18 || name.includes('super top-up') || name.includes('super top up')) return 'SuperTopUp';
  if (serviceId === 19 || name.includes('personal accident')) return 'PersonalAccident';
  return null;
}

function ServiceDescription() {
  const route = useRoute<DetailsRoute>();
  const navigation = useNavigation<Nav>();
  const { colors } = useServicesTheme();
  // The booking bar hides while typing (enquiry form), so it never rides the keyboard.
  const stickyCTA = useStickyBottomCTA({ keyboardAware: false, tabBarAware: false });
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useAuth();
  const serviceId = Number(route?.params?.serviceId ?? 0);
  const scrollRef = useRef<KeyboardAwareFormHandle>(null);
  const enquiryFormY = useRef(0);
  const lastTap = useRef(0);
  const { data: serviceData, loading, error } = useServiceDetails(serviceId, route?.params?.serviceData);

  const [submitting, setSubmitting] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  // Account contact details: the enquiry falls back to them when the configured form has no such field.
  const [profileContact, setProfileContact] = useState({ name: '', email: '', mobile: '' });

  const activeVariant: NormalizedVariant | null = selectServiceVariant(
    serviceData?.variants ?? [], selectedId, route.params.variantId,
  );
  const content = useMemo(
    () => (serviceData ? resolveServiceDetails(serviceData, activeVariant) : null),
    [activeVariant, serviceData],
  );
  const currentServiceId = Number(serviceData?.service?.id || serviceId || 0);
  const insurance = insuranceRoute(currentServiceId, serviceData?.service?.name);
  const isEnquiryOnly = Boolean(content?.isEnquiryOnly);
  // Conditional RP Price of the selected variant for the sticky bar (never unconditional).
  const activeRpPrice = useMemo(() => {
    if (!activeVariant?.pricing) return null;
    const d = getServicePriceDisplay(activeVariant.pricing);
    return d?.kind === 'price' ? d.rp?.amount ?? null : null;
  }, [activeVariant]);

  // The booking form's preview is the variant's effective document list (and
  // warms the same cache Booking Details reads next).
  const bookingFormQuery = useQuery({
    queryKey: ['service-booking', 'form', user?.userId ?? user?.user_id ?? 0, currentServiceId, activeVariant?.id ?? 0],
    queryFn: () => getBookingForm(currentServiceId, Number(activeVariant?.id)),
    enabled: isAuthenticated && !isEnquiryOnly && !insurance && Boolean(activeVariant?.id) && currentServiceId > 0,
    staleTime: 60 * 1000,
    retry: false,
  });
  const documents = useMemo(
    () => resolveDocuments(bookingFormQuery.data?.documents_preview, serviceData?.documents ?? []),
    [bookingFormQuery.data, serviceData?.documents],
  );
  const hasConditionalDocs = documents.some(doc => doc.requirement === 'conditional');

  const variantOptions = useMemo<VariantOption[]>(
    () => (serviceData?.variants ?? []).map(v => ({ id: v.id, ...variantLabel(v), price: variantPrice(v).price, pricing: v.pricing })),
    [serviceData],
  );
  const price = useMemo(() => (activeVariant ? variantPrice(activeVariant) : { price: null, regular: null }), [activeVariant]);
  // The service's category colours this whole page (and the header while it loads).
  const categoryName = serviceData?.service?.category_name ?? null;
  const knownCategory = useMemo<CategoryDescriptor>(() => (categoryName ? { name: categoryName } : null), [categoryName]);
  const themeCategory = useCategoryDescriptor(serviceData?.service?.category_id ?? route.params.categoryId, knownCategory);

  // Every service with a dashboard-configured enquiry form shows it (fixed price and
  // enquiry only alike); prefill it from the profile.
  const enquiryFields = useMemo(() => (insurance ? [] : serviceData?.enquiry_fields ?? []), [insurance, serviceData?.enquiry_fields]);
  useEffect(() => {
    const fields = enquiryFields;
    if (!fields.length || !isAuthenticated) return;
    let active = true;
    fetchUserInfo().then((info) => {
      if (!info || !active) return;
      const u = info.user ?? {};
      const values: Record<string, string> = {};
      const name = String(info.name || u.name || u.full_name || '').trim();
      setProfileContact({ name, email: String(u.email || '').trim(), mobile: String(u.phone || '').trim() });
      for (const field of fields) {
        const fn = field.field_name;
        if (NAME_FIELDS.includes(fn) && name) values[fn] = name;
        else if (EMAIL_FIELDS.includes(fn) && u.email) values[fn] = String(u.email).trim();
        else if (CONTACT_FIELDS.includes(fn) && u.phone) values[fn] = String(u.phone).trim();
        else if (fn === 'city' && u.city) values[fn] = String(u.city).trim();
        else if (fn === 'state' && u.state) values[fn] = String(u.state).trim();
        else if (['pincode', 'zip', 'zipcode'].includes(fn) && u.pincode) values[fn] = String(u.pincode).trim();
      }
      if (Object.keys(values).length) setFormValues(prev => ({ ...values, ...prev }));
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [enquiryFields, isAuthenticated]);

  const tapLocked = () => {
    const now = Date.now();
    if (now - lastTap.current < TAP_LOCK_MS) return true;
    lastTap.current = now;
    return false;
  };

  const handleEnquire = useCallback(() => {
    if (insurance) {
      navigation.navigate(insurance);
      return;
    }
    scrollRef.current?.scrollTo(enquiryFormY.current - 12);
  }, [insurance, navigation]);

  const handleBook = useCallback(() => {
    if (tapLocked()) return;
    if (insurance) {
      navigation.navigate(insurance);
      return;
    }
    if (!currentServiceId || !activeVariant?.id) {
      Alert.alert('Unable to proceed', 'Service or variant details are missing.');
      return;
    }
    // Booking Details collects who it's for; nothing is ordered until Review & Pay.
    navigation.navigate('BookingDetails', {
      mode: 'buy_now',
      serviceId: currentServiceId,
      variantId: activeVariant.id,
      title: content?.title,
    });
  }, [activeVariant?.id, content?.title, currentServiceId, insurance, navigation]);

  const handleAddToCart = useCallback(async () => {
    if (addingToCart || tapLocked()) return;
    if (!currentServiceId || !activeVariant?.id) {
      Alert.alert('Unable to add item', 'Service or variant details are missing.');
      return;
    }
    setAddingToCart(true);
    try {
      const response = await addServiceToCart({ service_id: currentServiceId, variant_id: activeVariant.id });
      if (!response?.success) throw new Error(response?.message || 'Could not add this service to cart.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: SERVICE_CART_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: SERVICE_CHECKOUT_QUERY_KEY }),
      ]);
      navigation.navigate('CartScreen');
    } catch (addErr) {
      Alert.alert('Add To Cart Failed', addErr instanceof Error ? addErr.message : 'Something went wrong while adding to cart.');
    } finally {
      setAddingToCart(false);
    }
  }, [activeVariant?.id, addingToCart, currentServiceId, navigation, queryClient]);

  const submitEnquiry = useCallback(async () => {
    if (!serviceData || submitting) return;
    // The enquiry API needs a name and mobile; email is optional. Forms without
    // those fields use the account's details.
    const email = findFieldValue(formValues, EMAIL_FIELDS) || profileContact.email;
    const mobile = findFieldValue(formValues, CONTACT_FIELDS) || profileContact.mobile;
    if (!mobile) {
      Alert.alert('Missing Info', 'Please add a mobile number so our team can reach you.');
      return;
    }
    const enquiryData: Record<string, unknown> = {};
    enquiryFields.forEach((field) => {
      enquiryData[field.field_name] = formValues[field.field_name] ?? '';
    });
    const city = findFieldValue(formValues, CITY_FIELDS);
    setSubmitting(true);
    try {
      const response = await createServiceEnquiry({
        service_id: currentServiceId,
        variant_id: Number(activeVariant?.id || 0),
        name: findFieldValue(formValues, NAME_FIELDS) || profileContact.name || 'User',
        ...(city ? { city } : {}),
        mobile,
        email,
        enquiry_data: {
          ...enquiryData,
          description: findFieldValue(formValues, NOTES_FIELDS) || `Service request for ${serviceData.service.name}`,
        },
      });
      if (!response?.success) throw new Error(response?.message || 'Unable to submit enquiry right now.');
      setFormValues({});
      const enquiryRef = String(response?.data?.enquiry_ref || '').trim();
      navigation.navigate('SubmittedSuccessful', {
        statusText: 'Enquiry Confirmed',
        title: 'Enquiry Submitted Successfully',
        description: 'Our team will review the details and get back to you shortly.',
        // Only a real reference from the server is ever shown.
        enquiryId: enquiryRef || undefined,
      });
    } catch (submitErr) {
      Alert.alert('Submission Failed', submitErr instanceof Error ? submitErr.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [activeVariant?.id, currentServiceId, enquiryFields, formValues, navigation, profileContact, serviceData, submitting]);

  const header = (
    <ScreenHeader
      title="Service Details"
      onBackPress={() => navigation.goBack()}
      rightAction={<HeaderCartButton onPress={() => navigation.navigate('CartScreen')} />}
      compact
    />
  );

  if (loading) return <ServiceThemeProvider category={themeCategory}><ServiceDetailSkeleton /></ServiceThemeProvider>;

  if (error || !serviceData || !content) {
    return (
      <ServiceThemeProvider category={themeCategory}>
        <View style={[styles.root, { backgroundColor: colors.background }]}>
          {header}
          <View style={styles.center}>
            <Text style={[styles.centerText, { color: colors.muted }]}>{error ?? 'This service is unavailable right now.'}</Text>
          </View>
        </View>
      </ServiceThemeProvider>
    );
  }

  const heroUri = serviceData.service?.service_image ? getServiceImageUrl(serviceData.service.service_image, 'large') : undefined;
  const showVariants = variantOptions.length > 1;

  return (
    <ServiceThemeProvider category={themeCategory}>
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {header}
      <KeyboardAwareForm
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        footerInset={stickyCTA.ctaHeight + 12}
      >
        {/* Title, one overview and the processing time, shown once. */}
        <DetailsHero
          uri={heroUri}
          title={content.title}
          overview={content.overview}
          processingTime={content.processingTime}
          rating={content.rating}
        />

        {showVariants ? (
          <VariantSelector options={variantOptions} selectedId={activeVariant?.id ?? null} onSelect={setSelectedId} showPrices={!isEnquiryOnly} />
        ) : null}

        <PriceCard
          description={content.variantDescription}
          price={price}
          pricing={activeVariant?.pricing ?? null}
          isEnquiryOnly={isEnquiryOnly}
        />

        {content.included.length ? (
          <DetailsSection title="What's Included" icon="verified" collapsible={false}>
            <IncludedList items={content.included} />
          </DetailsSection>
        ) : null}

        {documents.length ? (
          <DetailsSection title="Required Documents" icon="description" badge={String(documents.length)} initiallyOpen={false}>
            <DocumentsList documents={documents} conditional={hasConditionalDocs} />
          </DetailsSection>
        ) : null}

        {content.howItWorks ? (
          <DetailsSection title="How It Works" icon="timeline" initiallyOpen={false}>
            <HowItWorksTimeline data={content.howItWorks} />
          </DetailsSection>
        ) : null}

        {content.important.length ? (
          <DetailsSection title="Important Information" icon="info-outline" tone="amber" initiallyOpen={false}>
            <InfoBlocks blocks={content.important} />
          </DetailsSection>
        ) : null}

        {content.faqs.length ? (
          <DetailsSection title="FAQs" icon="help-outline" badge={String(content.faqs.length)} collapsible={false}>
            <FaqAccordion faqs={content.faqs} />
          </DetailsSection>
        ) : null}

        {/* The dashboard-configured enquiry form, before Need Assistance. Fixed-price
            services keep Book Now / Add to Cart alongside it; enquiry-only services
            enquire instead of booking. */}
        {enquiryFields.length ? (
          <View style={styles.enquiry} onLayout={event => { enquiryFormY.current = event.nativeEvent.layout.y; }}>
            <DynamicEnquiryForm
              title={isEnquiryOnly ? 'Send an Enquiry' : 'Have a question? Enquire'}
              description={isEnquiryOnly
                ? 'Share your details and our team will get back to you.'
                : 'Not ready to book? Share your details and our team will call you back.'}
              fields={enquiryFields}
              values={formValues}
              onChange={(field, value) => setFormValues(prev => ({ ...prev, [field]: value }))}
              onSubmit={submitEnquiry}
              isSubmitting={submitting}
            />
          </View>
        ) : null}

        <SupportCard
          serviceId={currentServiceId}
          onHelp={() => navigation.navigate('HelpForm', {
            context: 'services',
            // The ticket form shows (and the ticket carries) the service being viewed.
            subject: {
              kind: 'service',
              id: currentServiceId,
              name: content.title,
              option: showVariants ? variantOptions.find(option => option.id === activeVariant?.id)?.label ?? null : null,
              category: categoryName,
              price: isEnquiryOnly ? null : price.price,
              enquiryOnly: isEnquiryOnly,
              image: heroUri ?? null,
            },
          })}
        />

        <YouMayNeedServicesCarousel excludeServiceId={currentServiceId} />
      </KeyboardAwareForm>

      <BookingBar
        price={price.price}
        rpPrice={activeRpPrice}
        isEnquiryOnly={isEnquiryOnly}
        bookable={activeVariant?.pricing ? activeVariant.pricing.purchasable : true}
        showAddToCart={!insurance}
        addingToCart={addingToCart}
        onAddToCart={handleAddToCart}
        onBook={handleBook}
        onEnquire={handleEnquire}
        bottomOffset={stickyCTA.bottomOffset}
        onLayout={stickyCTA.onCtaLayout}
      />
    </View>
    </ServiceThemeProvider>
  );
}

export default ServiceDescription;

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  centerText: { fontSize: 14, textAlign: 'center' },
  enquiry: { marginTop: 8 },
});
