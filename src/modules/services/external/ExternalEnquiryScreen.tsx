import { visualColors } from './tokens';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { launchImageLibrary, type Asset } from 'react-native-image-picker';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useAuth } from '../../common/auth/context/AuthContext';
import api from '../../common/auth/api/axios';
import type { HomeStackParamList } from '../navigation/type';
import {
  getCategoryForm,
  getCustomerEnquiries,
  getExternalServiceProvider,
  getExternalServicesError,
  getProviders,
  getProviderTypes,
  getProviderCategories,
  submitEnquiry,
  uploadEnquiryPhoto,
  type Answer,
  type FormField,
} from './api';
import { localFields } from './catalogue';
import CategoryArtwork from './CategoryArtwork';
import { CARE, ErrorBanner, Page, PrimaryButton, styles as common } from './shared';
import { prettyLabel, elevation, footerContentPadding } from './tokens';

type Props = NativeStackScreenProps<HomeStackParamList, 'ExternalEnquiry'>;
type Address = {
  address_id: string | number;
  address1?: string;
  city?: string;
  zipcode?: string;
  address_type?: string;
};
type PhotoDraft = {
  id: string;
  asset: Asset;
  status: 'uploading' | 'uploaded' | 'failed' | 'local-only';
  reference?: string;
  error?: string;
};
type ItemDraft = {
  itemName: string;
  quantity: string;
  answers: Record<string, Answer>;
  notes: string;
  photos: PhotoDraft[];
};

const TREATMENT_DESCRIPTIONS: Record<string, string> = { DEEP_CLEANING: 'A thorough clean, inside and out.', STAIN_REMOVAL: 'Target marks with careful treatment.', ODOUR_REMOVAL: 'Refresh and reduce unwanted odours.', REPAIR: 'Care for wear and damage.', CONDITIONING: 'Nourish and protect the finish.', COLOUR_RESTORATION: 'Refresh faded colour and finish.' };

const EMPTY_ITEM = (): ItemDraft => ({ itemName: '', quantity: '1', answers: {}, notes: '', photos: [] });
const hasValue = (value: Answer | undefined) =>
  value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0);

function isTreatmentField(field: FormField) {
  return field.fieldGroup?.toUpperCase() === 'TREATMENT' || field.fieldKey.toLowerCase() === 'treatment';
}

function validateAnswer(field: FormField, value: Answer | undefined): string | undefined {
  if (!hasValue(value)) return field.isRequired ? 'This field is required.' : undefined;
  if (field.inputType === 'NUMBER' && (typeof value !== 'string' && typeof value !== 'number' || !Number.isFinite(Number(value)))) return 'Enter a valid number.';
  if (field.inputType === 'TEXT' && typeof value === 'string' && value.length > 1000) return 'Enter at most 1000 characters.';
  return undefined;
}

export function validateEnquiry(input: {
  itemName: string;
  quantity: string;
  name: string;
  mobile: string;
  city: string;
  pin: string;
  consent: boolean;
  answers: Record<string, Answer>;
  fields: FormField[];
}) {
  const errors: Record<string, string> = {};
  if (!input.itemName.trim() || input.itemName.trim().length > 150) errors.itemName = 'Enter an item name (up to 150 characters).';
  if (!/^\d+$/.test(input.quantity) || Number(input.quantity) < 1 || Number(input.quantity) > 99) errors.quantity = 'Enter a quantity from 1 to 99.';
  if (!input.name.trim() || input.name.trim().length > 150) errors.name = 'Enter your name (up to 150 characters).';
  if (!/^[6-9]\d{9}$/.test(input.mobile.trim())) errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  if (!input.city.trim() || input.city.trim().length > 150) errors.city = 'Enter your city or area.';
  if (!/^\d{6}$/.test(input.pin.trim())) errors.pin = 'Enter a six-digit PIN code.';
  if (!input.consent) errors.consent = 'Please agree to share your details.';
  input.fields.forEach(field => {
    const error = validateAnswer(field, input.answers[field.fieldKey]);
    if (error) errors[field.fieldKey] = error;
  });
  return errors;
}

export default function ExternalEnquiryScreen({ navigation, route }: Props) {
  const { providerId: initialProviderId, providerName, serviceType, category } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const form = useQuery({
    queryKey: ['external-services', 'form', String(category.id)],
    queryFn: () => getCategoryForm(String(category.id)),
    enabled: !!initialProviderId,
    retry: false,
  });
  const fields = initialProviderId ? form.data : localFields(serviceType.code, category.code);
  const treatmentFields = fields?.filter(isTreatmentField) || [];
  const detailFields = fields?.filter(field => !isTreatmentField(field)) || [];
  const addresses = useQuery({
    queryKey: ['external-services', 'addresses'],
    queryFn: async () => {
      const response = await api.get('/v1/auth/addresses');
      return (Array.isArray(response.data?.data) ? response.data.data : []) as Address[];
    },
    retry: false,
  });
  const [step, setStep] = React.useState(0);
  const [footerHeight, setFooterHeight] = React.useState(0);
  const [focusedInput, setFocusedInput] = React.useState('');
  const [currentItem, setCurrentItem] = React.useState<ItemDraft>(EMPTY_ITEM);
  const [savedItems, setSavedItems] = React.useState<ItemDraft[]>([]);
  const [name, setName] = React.useState(user?.name ?? '');
  const [mobile, setMobile] = React.useState(() => (user?.phone || '').replace(/[^\d]/g, '').slice(-10));
  const [city, setCity] = React.useState('');
  const [pin, setPin] = React.useState('');
  const [addressId, setAddressId] = React.useState('');
  const [pickup, setPickup] = React.useState(true);
  const [consent, setConsent] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [message, setMessage] = React.useState('');
  const [pending, setPending] = React.useState(false);
  const [photoUploadsAvailable, setPhotoUploadsAvailable] = React.useState(true);
  const pendingRef = React.useRef(false);
  const [uncertain, setUncertain] = React.useState(false);
  const [checked, setChecked] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [recent, setRecent] = React.useState<Awaited<ReturnType<typeof getCustomerEnquiries>> | null>(null);
  const scrollRef = React.useRef<ScrollView>(null);
  const inputRefs = React.useRef<Record<string, TextInput | null>>({});
  const fieldPositions = React.useRef<Record<string, number>>({});
  const firstItemInput = React.useRef<TextInput>(null);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  const setItemValue = (key: keyof ItemDraft, value: ItemDraft[keyof ItemDraft]) =>
    setCurrentItem(previous => ({ ...previous, [key]: value }));
  const setAnswer = (key: string, value: Answer) =>
    setCurrentItem(previous => ({ ...previous, answers: { ...previous.answers, [key]: value } }));
  const errorText = (key: string) => errors[key] ? <View style={styles.inlineError}><MaterialCommunityIcons name="alert-circle-outline" size={16} color={CARE.error} /><Text accessibilityRole="alert" style={common.error}>{errors[key]}</Text></View> : null;
  const revealFirstError = (nextErrors: Record<string, string>) => {
    const first = Object.keys(nextErrors)[0];
    if (first) scrollRef.current?.scrollTo({ y: Math.max((fieldPositions.current[first] || 0) - 24, 0), animated: true });
  };
  const setFieldPosition = (key: string, y: number) => { fieldPositions.current[key] = y; };
  const scrollToField = (key: string) => {
    scrollRef.current?.scrollTo({ y: Math.max((fieldPositions.current[key] || 0) - 24, 0), animated: true });
  };
  const validateSingle = (key: string) => {
    const value = currentItem.answers[key];
    const field = fields?.find(item => item.fieldKey === key);
    let error: string | undefined;
    if (field) error = validateAnswer(field, value);
    else if (key === 'itemName' && !currentItem.itemName.trim()) error = 'Enter an item name.';
    else if (key === 'quantity' && (!/^\d+$/.test(currentItem.quantity) || Number(currentItem.quantity) < 1 || Number(currentItem.quantity) > 99)) error = 'Enter a quantity from 1 to 99.';
    else if (key === 'name' && !name.trim()) error = 'Enter your name.';
    else if (key === 'mobile' && !/^[6-9]\d{9}$/.test(mobile.trim())) error = 'Enter a valid 10-digit Indian mobile number.';
    else if (key === 'city' && !city.trim()) error = 'Enter your city or area.';
    else if (key === 'pin' && !/^\d{6}$/.test(pin.trim())) error = 'Enter a six-digit PIN code.';
    setErrors(previous => {
      const next = { ...previous };
      if (error) next[key] = error;
      else delete next[key];
      return next;
    });
  };

  const validateTreatments = () => {
    const next: Record<string, string> = {};
    treatmentFields.forEach(field => {
      const error = validateAnswer(field, currentItem.answers[field.fieldKey]);
      if (error) next[field.fieldKey] = error;
    });
    setErrors(next);
    if (Object.keys(next).length) revealFirstError(next);
    return Object.keys(next).length === 0;
  };
  const validateItem = () => {
    const next: Record<string, string> = {};
    if (!currentItem.itemName.trim() || currentItem.itemName.trim().length > 150) next.itemName = 'Enter an item name (up to 150 characters).';
    if (!/^\d+$/.test(currentItem.quantity) || Number(currentItem.quantity) < 1 || Number(currentItem.quantity) > 99) next.quantity = 'Enter a quantity from 1 to 99.';
    detailFields.forEach(field => {
      const error = validateAnswer(field, currentItem.answers[field.fieldKey]);
      if (error) next[field.fieldKey] = error;
    });
    if (currentItem.notes.length > 4000) next.notes = 'Enter at most 4000 characters.';
    setErrors(next);
    if (Object.keys(next).length) revealFirstError(next);
    return Object.keys(next).length === 0;
  };
  const validateContact = () => {
    const next: Record<string, string> = {};
    if (!name.trim() || name.trim().length > 150) next.name = 'Enter your name (up to 150 characters).';
    if (!/^[6-9]\d{9}$/.test(mobile.trim())) next.mobile = 'Enter a valid 10-digit Indian mobile number.';
    if (!city.trim() || city.trim().length > 150) next.city = 'Enter your city or area.';
    if (!/^\d{6}$/.test(pin.trim())) next.pin = 'Enter a six-digit PIN code.';
    if (!consent) next.consent = 'Please agree to share your details.';
    setErrors(next);
    if (Object.keys(next).length) revealFirstError(next);
    return Object.keys(next).length === 0;
  };

  const addAnotherItem = () => {
    if (currentItem.photos.some(photo => photo.status === 'uploading' || photo.status === 'failed')) {
      setMessage('Retry or remove each photo that has not uploaded before adding another item.');
      return;
    }
    if (!validateItem()) return;
    setSavedItems(previous => [...previous, currentItem]);
    const treatmentAnswers = Object.fromEntries(treatmentFields
      .filter(field => currentItem.answers[field.fieldKey] !== undefined)
      .map(field => [field.fieldKey, currentItem.answers[field.fieldKey]]));
    setCurrentItem({ ...EMPTY_ITEM(), answers: treatmentAnswers });
    setErrors({});
    setTimeout(() => firstItemInput.current?.focus(), 100);
  };

  const toggleOption = (field: FormField, code: string) => {
    const current = currentItem.answers[field.fieldKey];
    if (field.inputType === 'MULTI_SELECT' || field.fieldGroup?.toUpperCase() === 'CONDITION') {
      const previous = Array.isArray(current) ? current : [];
      setAnswer(field.fieldKey, previous.includes(code) ? previous.filter(value => value !== code) : [...previous, code]);
    } else {
      setAnswer(field.fieldKey, code);
    }
    setErrors(previous => { const next = { ...previous }; delete next[field.fieldKey]; return next; });
  };

  const updatePhoto = (id: string, update: Partial<PhotoDraft>) => {
    setCurrentItem(previous => ({
      ...previous,
      photos: previous.photos.map(photo => photo.id === id ? { ...photo, ...update } : photo),
    }));
  };

  const uploadPhoto = async (photo: PhotoDraft): Promise<boolean> => {
    if (!photoUploadsAvailable) {
      updatePhoto(photo.id, { status: 'local-only' });
      return false;
    }
    updatePhoto(photo.id, { status: 'uploading', error: undefined });
    try {
      const asset = photo.asset;
      const mimeType = asset.type || 'image/jpeg';
      if (asset.fileSize !== undefined && asset.fileSize > 5 * 1024 * 1024) {
        updatePhoto(photo.id, { status: 'failed', error: 'Choose a photo under 5 MB.' });
        return true;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        updatePhoto(photo.id, { status: 'failed', error: 'Choose a PNG, JPEG, or WebP photo.' });
        return true;
      }
      const fileName = asset.fileName || `enquiry-photo-${Date.now()}.jpg`;
      const uploaded = await uploadEnquiryPhoto(asset.uri || '', fileName, mimeType);
      updatePhoto(photo.id, { status: 'uploaded', reference: uploaded.reference });
      return true;
    } catch (error) {
      if (getExternalServicesError(error).status === 404) {
        setPhotoUploadsAvailable(false);
        const asLocalOnly = (item: ItemDraft): ItemDraft => ({
          ...item,
          photos: item.photos.map(entry => ({ ...entry, status: 'local-only', reference: undefined })),
        });
        setCurrentItem(asLocalOnly);
        setSavedItems(items => items.map(asLocalOnly));
        return false;
      }
      updatePhoto(photo.id, { status: 'failed', reference: undefined });
      return true;
    }
  };

  const addPhotos = async () => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: Math.max(1, 5 - currentItem.photos.length),
        quality: 0.8,
      });
      if (result.didCancel) return;
      if (result.errorCode) {
        setMessage('Photos could not be opened. You can continue without them.');
        return;
      }
      const picked = (result.assets || []).filter(asset => !!asset.uri);
      const additions = picked.slice(0, Math.max(0, 5 - currentItem.photos.length)).map((asset, index): PhotoDraft => ({
        id: `${Date.now()}-${index}-${asset.uri}`,
        asset,
        status: photoUploadsAvailable ? 'uploading' : 'local-only',
      }));
      setItemValue('photos', [...currentItem.photos, ...additions]);
      for (const photo of additions) {
        if (photoUploadsAvailable && !(await uploadPhoto(photo))) break;
      }
    } catch {
      setMessage('Photos could not be opened. You can continue without them.');
    }
  };

  const checkEnquiries = async () => {
    setChecking(true);
    try {
      setRecent(await getCustomerEnquiries());
      setChecked(true);
      setMessage('');
    } catch {
      setMessage('Could not load your enquiries. Please try again before resubmitting.');
    } finally {
      setChecking(false);
    }
  };

  const submit = async () => {
    if (pendingRef.current || !fields || form.isFetching || form.isError || (uncertain && !checked) ||
      [...savedItems, currentItem].some(item => item.photos.some(photo => photo.status === 'uploading'))) return;
    if (!validateContact()) return;
    pendingRef.current = true;
    setPending(true);
    setMessage('');
    let sent = false;
    try {
      let resolvedProvider = initialProviderId;
      let resolvedType = String(serviceType.id);
      let resolvedCategory = String(category.id);
      if (!resolvedProvider) {
        const provider = getExternalServiceProvider(await getProviders());
        if (!provider || provider.isAcceptingEnquiries === false) {
          navigation.replace('ExternalComingSoon', { providerName: provider?.name || providerName, availability: 'unavailable' });
          return;
        }
        resolvedProvider = String(provider.id);
        const type = (await getProviderTypes(resolvedProvider)).find(item => item.code === serviceType.code);
        if (!type) throw new Error('This service is not available for enquiries right now.');
        resolvedType = String(type.id);
        const match = (await getProviderCategories(resolvedProvider, resolvedType)).find(item => item.code === category.code);
        if (!match) throw new Error('This category is not available for enquiries right now.');
        resolvedCategory = String(match.id);
      }

      const serverFields = initialProviderId ? fields : await getCategoryForm(resolvedCategory);
      const allItems = [...savedItems, currentItem];
      const payloadItems = allItems.map(item => {
        const payloadAnswers: Record<string, Answer> = {};
        serverFields.forEach(field => {
          const value = item.answers[field.fieldKey];
          if (hasValue(value)) payloadAnswers[field.fieldKey] = field.inputType === 'NUMBER' ? Number(value) : value;
        });
        return {
          categoryId: resolvedCategory,
          itemName: item.itemName.trim(),
          quantity: Number(item.quantity),
          answers: payloadAnswers,
          ...(item.photos.some((photo): photo is PhotoDraft & { reference: string } => photo.status === 'uploaded' && !!photo.reference)
            ? { photos: item.photos.filter((photo): photo is PhotoDraft & { reference: string } => photo.status === 'uploaded' && !!photo.reference).map(photo => photo.reference) }
            : {}),
          ...(item.notes.trim() ? { itemNotes: item.notes.trim() } : {}),
        };
      });
      sent = true;
      const result = await submitEnquiry({
        providerId: resolvedProvider,
        serviceTypeId: resolvedType,
        customerName: name.trim(),
        customerMobile: mobile.trim(),
        cityArea: city.trim(),
        pincode: pin.trim(),
        ...(addressId ? { addressId } : {}),
        pickupRequired: pickup,
        partnerShareConsent: consent,
        items: payloadItems,
      });
      navigation.replace('ExternalConfirmation', {
        enquiryNo: result.enquiryNo,
        serviceType,
        category,
      });
    } catch (error) {
      const serviceError = getExternalServicesError(error);
      if (serviceError.status === 503 && serviceError.code === 'EXTERNAL_SERVICES_NOT_CONFIGURED') {
        setMessage('This service is temporarily unavailable. Your details are still saved on this screen.');
      } else if (serviceError.status === 400 && serviceError.errors) {
        const aliases: Record<string, string> = {
          customerName: 'name',
          customerMobile: 'mobile',
          cityArea: 'city',
          pincode: 'pin',
          'items.0.itemName': 'itemName',
          'items.0.quantity': 'quantity',
          'items.0.itemNotes': 'notes',
        };
        const mapped: Record<string, string> = {};
        Object.entries(serviceError.errors).forEach(([key, value]) => {
          const field = aliases[key] || key.replace(/^items\.\d+\.answers\./, '');
          mapped[field] = String(value);
        });
        setErrors(previous => ({ ...previous, ...mapped }));
        revealFirstError(mapped);
        setMessage(serviceError.message || 'Please check the highlighted details and try again.');
      } else if (sent && !serviceError.status) {
        setUncertain(true);
        setChecked(false);
        setMessage('We could not confirm whether your enquiry was received. Check your enquiries before submitting again.');
      } else {
        setMessage('We could not send your enquiry. Your details are still here. Please try again.');
      }
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const keyboardFields = detailFields.filter(field =>
    (field.inputType === 'TEXT' || field.inputType === 'NUMBER') &&
    field.fieldGroup?.toUpperCase() !== 'CONDITION' &&
    !field.fieldKey.toLowerCase().includes('condition'),
  );
  const renderField = (field: FormField) => {
    const value = currentItem.answers[field.fieldKey];
    const isCondition = field.fieldGroup?.toUpperCase() === 'CONDITION' || field.fieldKey.toLowerCase().includes('condition');
    const isTreatment = isTreatmentField(field);
    const fieldIndex = keyboardFields.findIndex(input => input.fieldKey === field.fieldKey);
    const nextKeyboardField = fieldIndex >= 0 ? keyboardFields[fieldIndex + 1]?.fieldKey : undefined;
    const options = field.options || [];
    return (
      <View
        key={field.fieldKey}
        onLayout={event => setFieldPosition(field.fieldKey, event.nativeEvent.layout.y)}
        style={styles.field}
      >
        {!isTreatment && <Text style={common.label}>{field.label}{field.isRequired ? ' *' : ''}</Text>}
        {(field.inputType === 'TEXT' && !isCondition) && (
          <TextInput
            ref={ref => { inputRefs.current[field.fieldKey] = ref; }}
            accessibilityLabel={field.label}
            style={[common.input, focusedInput === field.fieldKey && styles.inputFocused, !!errors[field.fieldKey] && styles.inputError]}
            value={typeof value === 'string' ? value : ''}
            onChangeText={text => setAnswer(field.fieldKey, text)}
            onBlur={() => { setFocusedInput(''); validateSingle(field.fieldKey); }}
            returnKeyType={nextKeyboardField ? 'next' : 'done'}
            onSubmitEditing={() => nextKeyboardField && inputRefs.current[nextKeyboardField]?.focus()}
            onFocus={() => { setFocusedInput(field.fieldKey); scrollToField(field.fieldKey); }}
            onLayout={event => setFieldPosition(field.fieldKey, event.nativeEvent.layout.y)}
          />
        )}
        {field.inputType === 'NUMBER' && !isCondition && (
          <View style={styles.stepper}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Decrease ${field.label}`} style={styles.stepperButton} onPress={() => setAnswer(field.fieldKey, String(Math.max(0, Number(value || 0) - 1)))}>
              <MaterialCommunityIcons name="minus" size={20} color={CARE.text} />
            </TouchableOpacity>
            <TextInput
              ref={ref => { inputRefs.current[field.fieldKey] = ref; }}
              accessibilityLabel={field.label}
              style={[common.input, styles.stepperInput]}
              value={value === undefined ? '' : String(value)}
              keyboardType="number-pad"
              onChangeText={text => setAnswer(field.fieldKey, text.replace(/[^\d]/g, ''))}
              onBlur={() => { setFocusedInput(''); validateSingle(field.fieldKey); }}
              onLayout={event => setFieldPosition(field.fieldKey, event.nativeEvent.layout.y)}
              onFocus={() => { setFocusedInput(field.fieldKey); scrollToField(field.fieldKey); }}
              returnKeyType={nextKeyboardField ? 'next' : 'done'}
              onSubmitEditing={() => nextKeyboardField && inputRefs.current[nextKeyboardField]?.focus()}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Increase ${field.label}`} style={styles.stepperButton} onPress={() => setAnswer(field.fieldKey, String(Number(value || 0) + 1))}>
              <MaterialCommunityIcons name="plus" size={20} color={CARE.text} />
            </TouchableOpacity>
          </View>
        )}
        {field.inputType === 'BOOLEAN' && !isCondition && (
          <View style={styles.switchRow}>
            <Text style={common.text}>{value === true ? 'Yes' : value === false ? 'No' : 'Choose yes or no'}</Text>
            <Switch
              accessibilityLabel={field.label}
              value={value === true}
              onValueChange={selected => setAnswer(field.fieldKey, selected)}
              trackColor={{ false: visualColors.cD5D2C9, true: CARE.accent }}
            />
          </View>
        )}
        {(field.inputType === 'SELECT' || field.inputType === 'MULTI_SELECT' || isCondition) && (
          <View style={isTreatment ? styles.treatmentOptions : styles.optionList}>
            {options.map(option => {
              const selected = Array.isArray(value) ? value.includes(option.code) : value === option.code;
              return (
                <TouchableOpacity
                  key={option.code}
                  accessibilityRole={field.inputType === 'MULTI_SELECT' || isCondition ? 'checkbox' : 'radio'}
                  accessibilityLabel={option.label}
                  accessibilityState={field.inputType === 'MULTI_SELECT' || isCondition ? { checked: selected } : { selected }}
                  onPress={() => toggleOption(field, option.code)}
                  style={[styles.option, isTreatment && styles.treatmentOption, selected && styles.optionSelected]}
                >
                  {isCondition && selected && <MaterialCommunityIcons name="check" size={16} color={CARE.text} />}
                  <View style={isTreatment ? styles.treatmentCopy : undefined}><Text style={[styles.optionText, selected && styles.optionTextSelected]}>{isCondition ? prettyLabel(option.code, option.label) : option.label}</Text>
                    {isTreatment && !!TREATMENT_DESCRIPTIONS[option.code] && <Text style={styles.treatmentDescription}>{TREATMENT_DESCRIPTIONS[option.code]}</Text>}</View>
                  {isTreatment && <MaterialCommunityIcons name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={selected ? visualColors.c755A16 : CARE.muted} />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {!!field.helpText && !(isTreatment && field.helpText.trim().toLowerCase() === 'select the service needed.') && <Text style={common.muted}>{field.helpText}</Text>}
        {errorText(field.fieldKey)}
      </View>
    );
  };

  const renderTreatmentStep = () => (
    <>
      <View style={styles.categorySummary}>
        <CategoryArtwork item={category} size={44} />
        <View style={styles.categoryCopy}>
          <Text style={styles.categoryName}>{category.name}</Text>
          
        </View>
      </View>
      <Text style={common.title}>What does it need?</Text>
      <Text style={common.muted}>Select one or more treatments for your {category.name.toLowerCase()}.</Text>
      {treatmentFields.length
        ? treatmentFields.map(renderField)
        : <Text style={common.muted}>Treatment options will be confirmed by our service team.</Text>}
    </>
  );

  const renderItemStep = () => (
    <>
      {!!savedItems.length && (
        <View style={styles.savedItems}>
          <Text style={styles.savedItemsTitle}>Added items</Text>
          {savedItems.map((item, index) => (
            <View key={`${item.itemName}-${index}`} style={styles.savedItemRow}>
              <MaterialCommunityIcons name="check-circle-outline" size={18} color={CARE.success} />
              <Text style={styles.savedItemText}>{item.itemName} · Qty {item.quantity}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={common.title}>About your item</Text>
      <Text style={common.label}>Item name *</Text>
      <TextInput
        ref={firstItemInput}
        accessibilityLabel="Item name"
        testID="item-name"
        style={[common.input, focusedInput === 'itemName' && styles.inputFocused, !!errors.itemName && styles.inputError]}
        value={currentItem.itemName}
        onChangeText={text => setItemValue('itemName', text)}
        onBlur={() => { setFocusedInput(''); validateSingle('itemName'); }}
        onLayout={event => setFieldPosition('itemName', event.nativeEvent.layout.y)}
        onFocus={() => { setFocusedInput('itemName'); scrollToField('itemName'); }}
        placeholder="For example, leather handbag"
        maxLength={150}
        returnKeyType="next"
        onSubmitEditing={() => inputRefs.current.quantity?.focus()}
      />
      {errorText('itemName')}
      <Text style={common.label}>Quantity *</Text>
      <View style={styles.stepper} onLayout={event => setFieldPosition('quantity', event.nativeEvent.layout.y)}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Decrease quantity" style={styles.stepperButton} onPress={() => setItemValue('quantity', String(Math.max(1, Number(currentItem.quantity || 1) - 1)))}>
          <MaterialCommunityIcons name="minus" size={20} color={CARE.text} />
        </TouchableOpacity>
        <TextInput
          ref={ref => { inputRefs.current.quantity = ref; }}
          accessibilityLabel="Quantity"
          testID="item-quantity"
          style={[common.input, styles.stepperInput]}
          value={currentItem.quantity}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={text => setItemValue('quantity', text.replace(/[^\d]/g, ''))}
          onBlur={() => validateSingle('quantity')}
          onFocus={() => scrollToField('quantity')}
          returnKeyType="next"
          onSubmitEditing={() => inputRefs.current[keyboardFields[0]?.fieldKey || '']?.focus()}
        />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Increase quantity" style={styles.stepperButton} onPress={() => setItemValue('quantity', String(Math.min(99, Number(currentItem.quantity || 0) + 1)))}>
          <MaterialCommunityIcons name="plus" size={20} color={CARE.text} />
        </TouchableOpacity>
      </View>
      {errorText('quantity')}
      {!!detailFields.filter(field => field.fieldGroup?.toUpperCase() === 'CONDITION' || field.fieldKey.toLowerCase().includes('condition')).length && <><Text style={common.title}>Condition</Text>{detailFields.filter(field => field.fieldGroup?.toUpperCase() === 'CONDITION' || field.fieldKey.toLowerCase().includes('condition')).map(renderField)}</>}
      {!!detailFields.filter(field => field.fieldGroup?.toUpperCase() !== 'CONDITION' && !field.fieldKey.toLowerCase().includes('condition')).length && <><Text style={common.title}>Details</Text>{detailFields.filter(field => field.fieldGroup?.toUpperCase() !== 'CONDITION' && !field.fieldKey.toLowerCase().includes('condition')).map(renderField)}</>}
      <Text style={common.label}>Notes (optional)</Text>
      <TextInput
        accessibilityLabel="Item notes"
        style={[common.input, styles.notes]}
        value={currentItem.notes}
        onChangeText={text => setItemValue('notes', text)}
        onBlur={() => currentItem.notes.length > 4000 && setErrors(previous => ({ ...previous, notes: 'Enter at most 4000 characters.' }))}
        onLayout={event => setFieldPosition('notes', event.nativeEvent.layout.y)}
        onFocus={() => scrollToField('notes')}
        multiline
        placeholder="Anything else we should know?"
        maxLength={4000}
      />
      {errorText('notes')}
      <View style={styles.photoHeading}>
        <Text style={common.label}>Photos (optional)</Text>
        <Text style={common.muted}>{currentItem.photos.length}/5</Text>
      </View>
      <Text style={styles.photoHint}>Clear photos help us give a faster quote.</Text>
      {!photoUploadsAvailable && <Text style={styles.photoLocalNote}>Photos will stay on this device and won’t be sent with the enquiry.</Text>}
      <View style={styles.photoRow}>
        {currentItem.photos.map((photo, index) => (
          <View key={photo.id} style={styles.photoItem}>
            <View style={styles.photoThumb}>
              <Image source={{ uri: photo.asset.uri }} style={styles.photo} accessibilityLabel={`Selected item photo ${index + 1}`} />
              {photo.status === 'uploading' && <ActivityIndicator accessibilityLabel="Uploading photo" style={styles.photoProgress} color={visualColors.cFFFFFF} />}
              {photo.status === 'uploaded' && <View style={styles.uploadedBadge}><MaterialCommunityIcons name="check" size={14} color={CARE.surface} /></View>}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${index + 1}`}
              style={styles.removePhoto}
              hitSlop={8}
              onPress={() => setItemValue('photos', currentItem.photos.filter(entry => entry.id !== photo.id))}
            >
              <MaterialCommunityIcons name="close" size={14} color={visualColors.cFFFFFF} />
            </TouchableOpacity>
            </View>
            <Text style={styles.photoStatus}>
              {photo.status === 'uploading' ? 'Uploading…' : photo.status === 'uploaded' ? 'Uploaded' : photo.status === 'failed' ? photo.error || 'Upload failed' : 'On this device'}
            </Text>
            {photo.status === 'failed' && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Retry photo ${index + 1} upload`} onPress={() => uploadPhoto(photo)} style={styles.photoRetry}>
                <Text style={styles.photoRetryText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
        {currentItem.photos.length < 5 && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add a photo" onPress={() => addPhotos()} style={styles.addPhoto}>
            <MaterialCommunityIcons name="camera-plus-outline" size={22} color={CARE.text} />
            <Text style={styles.addPhotoText}>Add up to 5 photos</Text>
          </TouchableOpacity>
        )}
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add another item" onPress={addAnotherItem} style={styles.addItem}>
        <MaterialCommunityIcons name="plus-circle-outline" size={20} color={CARE.text} />
        <Text style={styles.addItemText}>Add another item</Text>
      </TouchableOpacity>
    </>
  );

  const renderContactStep = () => (
    <>
      <Text style={common.title}>Your details</Text>
      <Text style={common.muted}>We’ll use these details to follow up about your enquiry.</Text>
      <Text style={common.label}>Name *</Text>
      <TextInput
        accessibilityLabel="Name"
        testID="customer-name"
        ref={ref => { inputRefs.current.name = ref; }}
        style={[common.input, focusedInput === 'name' && styles.inputFocused, !!errors.name && styles.inputError]}
        value={name}
        onChangeText={setName}
        onBlur={() => { setFocusedInput(''); validateSingle('name'); }}
        onLayout={event => setFieldPosition('name', event.nativeEvent.layout.y)}
        onFocus={() => { setFocusedInput('name'); scrollToField('name'); }}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => inputRefs.current.mobile?.focus()}
      />
      {errorText('name')}
      <Text style={common.label}>Mobile number *</Text>
      <TextInput
        accessibilityLabel="Mobile number"
        testID="customer-mobile"
        ref={ref => { inputRefs.current.mobile = ref; }}
        style={[common.input, focusedInput === 'mobile' && styles.inputFocused, !!errors.mobile && styles.inputError]}
        value={mobile}
        onChangeText={text => setMobile(text.replace(/[^\d]/g, '').slice(0, 10))}
        onBlur={() => { setFocusedInput(''); validateSingle('mobile'); }}
        onLayout={event => setFieldPosition('mobile', event.nativeEvent.layout.y)}
        onFocus={() => { setFocusedInput('mobile'); scrollToField('mobile'); }}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={10}
        returnKeyType="next"
        onSubmitEditing={() => inputRefs.current.city?.focus()}
      />
      {errorText('mobile')}
      {!!addresses.data?.length && (
        <>
          <Text style={common.label}>Saved address (optional)</Text>
          <View style={styles.addressList}>
            <TouchableOpacity
              accessibilityRole="radio"
              accessibilityLabel="None, enter address manually"
              accessibilityState={{ selected: !addressId }}
              onPress={() => setAddressId('')}
              style={[styles.addressCard, !addressId && styles.optionSelected]}
            ><Text style={styles.optionText}>Use a different address</Text></TouchableOpacity>
            {addresses.data.map(address => (
              <TouchableOpacity
                key={String(address.address_id)}
                accessibilityRole="radio"
                accessibilityLabel={`${address.address_type || 'Saved address'}${address.address1 ? `, ${address.address1}` : ''}`}
                accessibilityState={{ selected: addressId === String(address.address_id) }}
                onPress={() => {
                  setAddressId(String(address.address_id));
                  setCity(address.city || '');
                  setPin(address.zipcode || '');
                }}
                style={[styles.addressCard, addressId === String(address.address_id) && styles.optionSelected]}
              >
                <MaterialCommunityIcons name={address.address_type?.toLowerCase() === "work" ? "briefcase-outline" : "home-outline"} size={20} color={CARE.text} /><Text style={styles.addressText}>{address.address_type || 'Saved address'}{address.address1 ? ` · ${address.address1}` : ''}{address.city ? `, ${address.city}` : ''}{address.zipcode ? ` - ${address.zipcode}` : ''}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {!!addressId && <Text style={styles.prefillHint}>City and PIN were filled from this address. You can edit either field.</Text>}
        </>
      )}
      <Text style={common.label}>City / area *</Text>
      <TextInput
        accessibilityLabel="City or area"
        testID="customer-city"
        ref={ref => { inputRefs.current.city = ref; }}
        style={[common.input, focusedInput === 'city' && styles.inputFocused, !!errors.city && styles.inputError]}
        value={city}
        onChangeText={setCity}
        onBlur={() => { setFocusedInput(''); validateSingle('city'); }}
        onLayout={event => setFieldPosition('city', event.nativeEvent.layout.y)}
        onFocus={() => { setFocusedInput('city'); scrollToField('city'); }}
        autoComplete="address-line2"
        textContentType="addressCity"
        returnKeyType="next"
        onSubmitEditing={() => inputRefs.current.pin?.focus()}
      />
      {errorText('city')}
      <Text style={common.label}>PIN code *</Text>
      <TextInput
        accessibilityLabel="PIN code"
        testID="customer-pin"
        ref={ref => { inputRefs.current.pin = ref; }}
        style={[common.input, focusedInput === 'pin' && styles.inputFocused, !!errors.pin && styles.inputError]}
        value={pin}
        onChangeText={text => setPin(text.replace(/[^\d]/g, '').slice(0, 6))}
        onBlur={() => { setFocusedInput(''); validateSingle('pin'); }}
        onLayout={event => setFieldPosition('pin', event.nativeEvent.layout.y)}
        onFocus={() => { setFocusedInput('pin'); scrollToField('pin'); }}
        keyboardType="number-pad"
        textContentType="postalCode"
        autoComplete="postal-code"
        maxLength={6}
        returnKeyType="done"
      />
      {errorText('pin')}
      <Text style={common.label}>Pickup preference</Text>
      <View style={styles.segmented}>
        {[{ label: 'Pickup needed', value: true }, { label: 'I’ll drop it off', value: false }].map(option => (
          <TouchableOpacity
            key={option.label}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: pickup === option.value }}
            onPress={() => setPickup(option.value)}
            style={[styles.segment, pickup === option.value && styles.segmentSelected]}
          >
            <MaterialCommunityIcons name={option.value ? "truck-outline" : "store-outline"} size={20} color={CARE.text} /><Text style={[styles.segmentText, pickup === option.value && styles.segmentTextSelected]}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity
        testID="consent"
        accessibilityRole="checkbox"
        accessibilityLabel={`I agree to share my details with ${providerName} for service-related communication`}
        accessibilityState={{ checked: consent }}
        onPress={() => { setConsent(!consent); if (!consent) setErrors(previous => { const next = { ...previous }; delete next.consent; return next; }); }}
        onLayout={event => setFieldPosition('consent', event.nativeEvent.layout.y)}
        style={styles.consent}
      >
        <View style={[styles.checkbox, consent && styles.checkboxSelected]}>
          {consent && <MaterialCommunityIcons name="check" size={18} color={CARE.text} />}
        </View>
        <Text style={styles.consentText}>I agree to share my details with {providerName} for service-related updates.</Text>
      </TouchableOpacity>
      {errorText('consent')}
      <Text style={[common.title, styles.reviewHeading]}>Review your enquiry</Text>
      <View style={styles.reviewCard}>
        <Text style={styles.reviewLabel}>{serviceType.name} · {category.name}</Text>
        {[...savedItems, currentItem].map((item, index) => (
          <View key={`${item.itemName}-${index}`} style={styles.reviewItem}>
            <Text style={styles.reviewItemName}>{item.itemName || 'Your item'} · Qty {item.quantity}</Text>
            <Text style={common.muted}>{item.photos.length} photo{item.photos.length === 1 ? '' : 's'}</Text>
          </View>
        ))}
        {treatmentFields.map(field => {
          const selected = currentItem.answers[field.fieldKey];
          const codes = Array.isArray(selected) ? selected : selected ? [String(selected)] : [];
          const labels = codes.map(code => field.options?.find(option => option.code === code)?.label || code);
          return labels.length ? <View key={field.fieldKey} style={styles.reviewChips}>{labels.map(label => <View key={label} style={styles.reviewChip}><Text style={styles.reviewChipText}>{label}</Text></View>)}</View> : null;
        })}
        <View style={styles.reviewDivider} /><Text style={common.muted}>Pickup: {pickup ? 'Requested' : 'Not requested'}</Text>
      </View>
      {uncertain && (
        <View style={styles.uncertainCard}>
          <Text style={common.text}>Before trying again, check whether we received your enquiry.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => checkEnquiries()} disabled={checking} style={styles.checkButton}>
            {checking ? <ActivityIndicator color={CARE.text} /> : <Text style={styles.addItemText}>Check my enquiries</Text>}
          </TouchableOpacity>
          {recent && (recent.length ? (
            <View style={styles.recentList}>
              {recent.map(item => (
                <Text key={item.id} style={styles.recentLine}>
                  {item.enquiryNo} · {item.status}{typeof item.itemCount === 'number' ? ` · ${item.itemCount} item${item.itemCount === 1 ? '' : 's'}` : ''}
                </Text>
              ))}
              <Text style={common.muted}>If your request is listed, do not submit it again.</Text>
            </View>
          ) : <Text style={common.muted}>No recent enquiries found.</Text>)}
        </View>
      )}
    </>
  );

  const continueStep = () => {
    setMessage('');
    if (step === 0 && validateTreatments()) {
      setErrors({});
      setStep(1);
    } else if (step === 1 && validateItem()) {
      setErrors({});
      setStep(2);
    } else if (step === 2) {
      submit();
    }
  };
  const footerLabel = step < 2 ? 'Next' : 'Submit enquiry';
  const isFormLoading = !!initialProviderId && form.isLoading;
  const uploadsInProgress = [...savedItems, currentItem].some(item => item.photos.some(photo => photo.status === 'uploading'));
  const footerDisabled = pending || isFormLoading || !!form.isError || uploadsInProgress || (uncertain && !checked);

  return (
    <Page
      title={step === 0 ? 'Choose treatment' : step === 1 ? 'Item details' : 'Your details & review'}
      progress={`Step ${step + 1} of 3`}
      back={() => step === 0 ? navigation.goBack() : setStep(current => current - 1)}
    >
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[common.body, styles.formBody, { paddingBottom: footerContentPadding(footerHeight) }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          {isFormLoading
            ? <View accessibilityLabel="Loading enquiry form" style={styles.formSkeleton}><ActivityIndicator color={visualColors.c8A6A1C} /><View style={styles.skeletonBlock} /><View style={styles.skeletonBlock} /></View>
            : form.isError
              ? <View style={styles.formError}><Text style={common.text}>We couldn’t load the item details.</Text><TouchableOpacity accessibilityRole="button" onPress={() => form.refetch()} style={styles.checkButton}><Text style={styles.addItemText}>Try again</Text></TouchableOpacity></View>
              : step === 0 ? renderTreatmentStep() : step === 1 ? renderItemStep() : renderContactStep()}
        </ScrollView>
        <View onLayout={event => setFooterHeight(event.nativeEvent.layout.height)} style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {message ? <ErrorBanner message={message} /> : null}
          {step === 2 && <Text style={styles.footerSummary}>{savedItems.length + 1} item{savedItems.length ? 's' : ''} · {pickup ? 'Pickup requested' : 'Drop-off'}</Text>}
          {step === 2 ? (
            <PrimaryButton testID="submit-enquiry" label={footerLabel} loading={pending} disabled={footerDisabled} onPress={continueStep} />
          ) : (
            <PrimaryButton label={footerLabel} disabled={footerDisabled} onPress={continueStep} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inputFocused: { borderWidth: 2, borderColor: CARE.accent },
  inputError: { borderWidth: 2, borderColor: CARE.error },
  sectionCard: { backgroundColor: CARE.surfaceSoft, padding: 16, borderRadius: 18, marginBottom: 16 },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  formBody: { paddingTop: 16, paddingBottom: 32 },
  categorySummary: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: CARE.accentSoft, borderRadius: 999, padding: 4, paddingRight: 16, marginBottom: 24 },
  categoryCopy: { flexShrink: 1, marginLeft: 10 },
  categoryName: { color: CARE.text, fontSize: 17, fontWeight: '700', marginBottom: 3 },
  field: { marginTop: 4 },
  optionList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: CARE.border, backgroundColor: CARE.surface, paddingHorizontal: 14, paddingVertical: 9 },
  optionSelected: { backgroundColor: CARE.accentSoft, borderColor: visualColors.cFFCC43 },
  optionText: { color: CARE.text, fontSize: 14 },
  optionTextSelected: { fontWeight: '700' },
  treatmentOptions: { gap: 10, marginTop: 16, marginBottom: 16 },
  treatmentCopy: { flex: 1, paddingRight: 12 },
  treatmentDescription: { color: CARE.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  treatmentOption: { width: '100%', minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, paddingHorizontal: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepperButton: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, borderColor: CARE.border, alignItems: 'center', justifyContent: 'center' },
  stepperInput: { flex: 1, textAlign: 'center' },
  switchRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  notes: { minHeight: 88, textAlignVertical: 'top', paddingTop: 14 },
  photoHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  photoHint: { color: CARE.muted, fontSize: 13, marginTop: -4, marginBottom: 10 },
  photoLocalNote: { color: CARE.muted, fontSize: 12, lineHeight: 17, marginTop: -6, marginBottom: 10 },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoItem: { width: 76, alignItems: 'center' },
  photoThumb: { width: 76, height: 76, borderRadius: 14, overflow: 'visible' },
  photo: { width: 76, height: 76, borderRadius: 14, backgroundColor: CARE.surfaceSoft },
  uploadedBadge: { position: 'absolute', bottom: 4, left: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: CARE.success, alignItems: 'center', justifyContent: 'center' },
  photoProgress: { position: 'absolute', bottom: 8, alignSelf: 'center', backgroundColor: visualColors.c333333AA, borderRadius: 14, padding: 5 },
  removePhoto: { position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: visualColors.c333333, alignItems: 'center', justifyContent: 'center' },
  photoStatus: { color: CARE.muted, fontSize: 10, textAlign: 'center', marginTop: 4 },
  photoRetry: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  photoRetryText: { color: CARE.text, fontSize: 12, fontWeight: '700' },
  addPhoto: { minWidth: 150, minHeight: 76, borderWidth: 1, borderStyle: 'dashed', borderColor: visualColors.cAAA69C, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4 },
  addPhotoText: { color: CARE.text, fontSize: 11, fontWeight: '600' },
  addItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  addItemText: { color: CARE.text, fontWeight: '700', fontSize: 14 },
  savedItems: { padding: 12, borderRadius: 14, backgroundColor: CARE.surfaceSoft, marginBottom: 12 },
  savedItemsTitle: { color: CARE.text, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  savedItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  savedItemText: { color: CARE.text, fontSize: 13 },
  segmented: { flexDirection: 'row', gap: 8, marginTop: 2 },
  segment: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: CARE.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentSelected: { backgroundColor: CARE.accentSoft, borderColor: visualColors.cFFCC43 },
  segmentText: { color: CARE.muted, fontSize: 13, textAlign: 'center' },
  segmentTextSelected: { color: CARE.text, fontWeight: '700' },
  addressText: { flex: 1, color: CARE.text, fontSize: 14 },
  addressList: { gap: 8 },
  addressCard: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: CARE.border, backgroundColor: CARE.surface },
  prefillHint: { color: visualColors.c596C51, fontSize: 13, marginTop: 8 },
  consent: { flexDirection: 'row', alignItems: 'center', marginTop: 20, minHeight: 48 },
  checkbox: { width: 26, height: 26, borderWidth: 1.5, borderColor: visualColors.c8D8981, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { backgroundColor: CARE.accent, borderColor: CARE.accent },
  consentText: { flex: 1, color: CARE.text, fontSize: 14, lineHeight: 20, marginLeft: 12 },
  reviewHeading: { marginTop: 24 },
  reviewCard: { padding: 16, borderRadius: 18, backgroundColor: CARE.surfaceSoft, gap: 8 },
  reviewChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reviewChip: { borderRadius: 999, backgroundColor: CARE.accentSoft, paddingVertical: 6, paddingHorizontal: 10 },
  reviewChipText: { color: CARE.text, fontSize: 12, fontWeight: '600' },
  reviewDivider: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: CARE.border, marginVertical: 6 },
  reviewLabel: { color: CARE.text, fontSize: 15, fontWeight: '700' },
  reviewItem: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: CARE.border, paddingTop: 8, gap: 2 },
  reviewItemName: { color: CARE.text, fontWeight: '600' },
  uncertainCard: { marginTop: 16, borderRadius: 16, padding: 14, backgroundColor: CARE.accentSoft, gap: 8 },
  recentList: { gap: 8 },
  recentLine: { color: CARE.text, fontSize: 13, lineHeight: 19 },
  checkButton: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 8 },
  footer: { paddingTop: 12, paddingHorizontal: 20, backgroundColor: CARE.surface, ...elevation.footer },
  footerSummary: { color: CARE.muted, textAlign: 'center', marginBottom: 8, fontSize: 12 },
  formSkeleton: { minHeight: 280, justifyContent: 'center', gap: 16 },
  skeletonBlock: { height: 80, borderRadius: 16, backgroundColor: visualColors.cF1F0EC },
  formError: { padding: 18, borderRadius: 16, backgroundColor: CARE.surfaceSoft, gap: 8 },
});
