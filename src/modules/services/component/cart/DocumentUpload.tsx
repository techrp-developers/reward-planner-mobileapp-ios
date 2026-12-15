import { useTranslation } from 'react-i18next';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  TextInput,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from '../constant/navbar/ScreenHeaderColor';
import LinearGradient from '../common/ServiceGradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, type Asset as PickerAsset } from 'react-native-image-picker';
import type { HomeStackParamList } from '../../navigation/type';
import ReturnHomeButton from '../../../common/order/ReturnHomeButton';
import {
  fetchParentOrderDocuments,
  isSubmissionOutcomeUnknown,
  submitParentOrderDocuments,
  type ServiceDocument,
  type SubmitDocumentPayload,
} from '../../api/DocumentAPI';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { useCategoryTheme } from '../../theme/serviceTheme';
import BookingProgress from '../booking/BookingProgress';
import { formatDateInput } from '../booking/DynamicBookingForm';
import { isValidIsoDate, todayIst } from '../../utils/bookingForm';
import { DOCUMENT_ALLOWED_HINT, DOCUMENT_MAX_BYTES } from '../../api/DocumentAPI';
import {
  documentId,
  groupDocumentsByApplicant,
  isMandatoryDocument,
  isSlotMode,
  servicesLine,
  uploadField,
} from '../../utils/documentSlots';

// ─── Navigation ───────────────────────────────────────────────────────────────
type NavProps = NativeStackNavigationProp<HomeStackParamList>;
type RouteT = RouteProp<HomeStackParamList, 'DocumentUpload'>;

// ─── Local Types ──────────────────────────────────────────────────────────────
type LocalDoc = ServiceDocument & {
  localUri?: string;
  localName?: string;
  localType?: string;
  // runtime state
  uploadState: 'idle' | 'picking' | 'ready' | 'uploading' | 'done' | 'error';
  /** Typed in this session for the file being uploaded (sent as document_number_<key> / expiry_date_<key>). */
  numberInput?: string;
  expiryInput?: string;
  /** Message for this document from the client check or the server. */
  message?: string;
};

const MAX_FILE_SIZE_BYTES = DOCUMENT_MAX_BYTES;

/** Mandatory when the order's (frozen) requirement says so; older servers only send is_mandatory. */
const isMandatory = (doc: ServiceDocument) => isMandatoryDocument(doc);

/** Same requirement? slot_ref on multi-applicant orders, document_key on legacy ones. */
const sameDoc = (a: ServiceDocument, id: string) => documentId(a) === id;

const isRejected = (doc: ServiceDocument) => doc.verification_status === 'rejected';

/** Client check of a picked file's metadata, mirroring the server's submit rules. */
const metadataError = (doc: LocalDoc): string | null => {
  if (!doc.localUri) return null;
  if (doc.requires_document_number && !String(doc.numberInput ?? '').trim()) {
    return `Enter the ${doc.number_label || 'document number'}.`;
  }
  if (doc.is_expirable) {
    const expiry = String(doc.expiryInput ?? '').trim();
    if (!expiry) return 'Enter the expiry date (YYYY-MM-DD).';
    if (!isValidIsoDate(expiry)) return 'Enter a valid expiry date (YYYY-MM-DD).';
    if (expiry < todayIst()) return 'This document has expired. Upload a valid one.';
  }
  return null;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const getReadableError = (err: any, fallback: string) =>
  String(err?.response?.data?.message || err?.message || err?.error || fallback);

/** A document's server state; a change after a failed submit means that submit was saved. */
const serverFingerprint = (doc: ServiceDocument) =>
  `${doc.uploaded ? 1 : 0}|${doc.verification_status ?? ''}|${doc.uploaded_at ?? ''}`;

/** Customer-facing order references listed on slot documents (legacy lists carry none). */
const orderRefsOf = (documents: ServiceDocument[]) =>
  [...new Set(documents.flatMap(doc => (doc.service_orders ?? []).map(o => o.order_ref)).filter(Boolean) as string[])];

// True only when already submitted to server — used for card visuals (green bg, X button)
const isDocReady = (doc: LocalDoc) =>
  doc.uploadState === 'done' || (doc.uploaded && !!doc.file_url && !isRejected(doc));

// True when a file is picked locally OR already uploaded — used for the submit gate
const isDocFulfilled = (doc: LocalDoc) =>
  isDocReady(doc) || (doc.uploadState === 'ready' && !metadataError(doc));

// ─── Sub-component: DocCard ───────────────────────────────────────────────────
type DocCardProps = {
  doc: LocalDoc;
  index: number;
  onPick: (doc: LocalDoc) => void;
  onRemove: (key: string) => void;
  onMetaChange: (key: string, patch: Partial<Pick<LocalDoc, 'numberInput' | 'expiryInput'>>) => void;
  disabled: boolean;
};

const VERIFICATION = {
  pending: { label: 'Pending review', color: '#B45309', bg: '#FFFBEB' },
  verified: { label: 'Verified', color: '#15803D', bg: '#F0FDF4' },
  rejected: { label: 'Rejected', color: '#B91C1C', bg: '#FEF2F2' },
} as const;

const DocCard = ({ doc, index, onPick, onRemove, onMetaChange, disabled }: DocCardProps) => {
  const { t: translateUi } = useTranslation('common');
  const servicesTheme = useServicesTheme();
  // Category accent (falls back to the brand purple outside a category journey).
  const accent = servicesTheme.colors.primaryDark;
  const accentSoft = servicesTheme.colors.iconBg;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 280,
        delay: index * 60,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 280,
        delay: index * 60,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim, index]);

  const ready = isDocReady(doc);
  const isUploading = doc.uploadState === 'uploading';
  const isPicking = doc.uploadState === 'picking';
  const hasError = doc.uploadState === 'error';

  const rejected = isRejected(doc) && !doc.localUri;
  const statusColor = ready
    ? '#16A34A'
    : hasError || rejected
    ? '#DC2626'
    : isMandatory(doc)
    ? accent
    : '#6B7280';
  const verification = doc.uploaded && !doc.localUri && doc.verification_status ? VERIFICATION[doc.verification_status] : null;
  const needsMeta = Boolean(doc.localUri) && (doc.requires_document_number || doc.is_expirable);

  const cardBorderColor = ready ? '#BBF7D0' : hasError || rejected ? '#FECACA' : servicesTheme.colors.border;
  const cardBg = ready
    ? (servicesTheme.isDark ? '#102016' : '#F0FDF4')
    : hasError || rejected
      ? (servicesTheme.isDark ? '#261314' : '#FEF2F2')
      : servicesTheme.colors.surface;

  const displayName =
    doc.localName ||
    (doc.file_url ? doc.file_url.split('/').pop() : null) ||
    null;

  // Preview thumbnail for local images
  const showThumb =
    doc.localUri &&
    (doc.localType?.startsWith('image/') || doc.localUri.match(/\.(jpg|jpeg|png|webp)$/i));
  const isPersistedUpload = doc.uploaded && !doc.localUri;

  return (
    <Animated.View
      style={[
        styles.card,
        { backgroundColor: cardBg, borderColor: cardBorderColor },
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {/* Left icon / thumb */}
      <View style={[styles.iconBox, { backgroundColor: accentSoft }, ready && styles.iconBoxDone, hasError && styles.iconBoxError]}>
        {showThumb ? (
          <Image source={{ uri: doc.localUri }} style={styles.thumbImg} />
        ) : (
          <MaterialCommunityIcons
            name={
              ready
                ? 'check-circle'
                : hasError
                ? 'alert-circle'
                : 'file-document-outline'
            }
            size={22}
            color={statusColor}
          />
        )}
      </View>

      {/* Text block */}
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <Text style={[styles.docName, { color: servicesTheme.colors.textStrong }]} numberOfLines={1}>
            {doc.document_name}
          </Text>
          {isMandatory(doc) && (
            <View style={[styles.mandatoryBadge, { backgroundColor: accentSoft }]}>
              <Text style={[styles.mandatoryText, { color: accent }]}>{translateUi('common:services.required')}</Text>
            </View>
          )}
        </View>

        {/* Applicant slots always say which services need this upload; legacy only when shared. */}
        {(doc.slot_ref || (doc.for_services?.length ?? 0) > 1) && servicesLine(doc) ? (
          <Text style={[styles.forServices, { color: servicesTheme.colors.muted }]} numberOfLines={2}>
            {servicesLine(doc)}
          </Text>
        ) : null}
        {doc.instructions ? (
          <Text style={[styles.instructions, { color: servicesTheme.colors.muted }]}>{doc.instructions}</Text>
        ) : null}
        {doc.condition_note ? (
          <Text style={[styles.instructions, { color: servicesTheme.colors.subtle }]}>{doc.condition_note}</Text>
        ) : null}
        {verification ? (
          <View style={[styles.verifyChip, { backgroundColor: verification.bg }]}>
            <Text style={[styles.verifyText, { color: verification.color }]}>{verification.label}</Text>
          </View>
        ) : null}
        {rejected && doc.rejection_reason ? (
          <Text style={styles.rejectReason}>Reason: {doc.rejection_reason}</Text>
        ) : null}

        {/* Expiry info */}
        {doc.is_expirable && !needsMeta && (
          <Text style={styles.expiryHint}>
            {doc.expiry_date
              ? `Expires: ${new Date(doc.expiry_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
              : 'Expiry date required'}
          </Text>
        )}

        {/* Document number info */}
        {doc.document_number && (
          <Text style={[styles.docNumberText, { color: servicesTheme.colors.muted }]}>#{doc.document_number}</Text>
        )}

        {/* File name or status */}
        {ready ? (
          <Text style={styles.uploadedLabel} numberOfLines={1}>
            {displayName || 'Uploaded'}
          </Text>
        ) : rejected ? (
          <Text style={styles.errorLabel}>Please upload a new copy</Text>
        ) : hasError ? (
          <Text style={styles.errorLabel}>{doc.message || 'Upload failed — tap to retry'}</Text>
        ) : doc.localName ? (
          <Text style={[styles.selectedLabel, { color: accent }]} numberOfLines={1}>
            {doc.localName}
          </Text>
        ) : (
          <Text style={[styles.hintText, { color: servicesTheme.colors.subtle }]}>{DOCUMENT_ALLOWED_HINT}</Text>
        )}

        {needsMeta ? (
          <View style={styles.metaBox}>
            {doc.requires_document_number ? (
              <TextInput
                editable={!disabled}
                value={doc.numberInput ?? ''}
                onChangeText={text => onMetaChange(documentId(doc), { numberInput: text })}
                placeholder={doc.number_label || 'Document number'}
                placeholderTextColor={servicesTheme.colors.subtle}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[styles.metaInput, { color: servicesTheme.colors.text, borderColor: servicesTheme.colors.border }]}
                accessibilityLabel={doc.number_label || 'Document number'}
              />
            ) : null}
            {doc.is_expirable ? (
              <TextInput
                editable={!disabled}
                value={doc.expiryInput ?? ''}
                onChangeText={text => onMetaChange(documentId(doc), { expiryInput: formatDateInput(text) })}
                placeholder="Expiry date (YYYY-MM-DD)"
                placeholderTextColor={servicesTheme.colors.subtle}
                keyboardType="number-pad"
                maxLength={10}
                style={[styles.metaInput, { color: servicesTheme.colors.text, borderColor: servicesTheme.colors.border }]}
                accessibilityLabel="Expiry date"
              />
            ) : null}
            {doc.uploadState === 'ready' && metadataError(doc) ? (
              <Text style={styles.metaError}>{metadataError(doc)}</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Right action */}
      <View style={styles.cardRight}>
        {isUploading || isPicking ? (
          <ActivityIndicator size="small" color={accent} />
        ) : ready ? (
          isPersistedUpload ? (
            <View style={styles.persistedUpload}>
              <Ionicons name="checkmark-circle" size={22} color="#16A34A" />
            </View>
          ) : (
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => onRemove(documentId(doc))}
              disabled={disabled}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={22} color="#9CA3AF" />
            </TouchableOpacity>
          )
        ) : (
          <TouchableOpacity
            style={[styles.uploadBtn, { backgroundColor: accentSoft }]}
            onPress={() => onPick(doc)}
            disabled={disabled}
            activeOpacity={0.75}
          >
            <Ionicons name="cloud-upload-outline" size={18} color={accent} />
            <Text style={[styles.uploadBtnText, { color: accent }]}>
              {doc.localName ? 'Change' : rejected ? 'Replace' : 'Upload'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
};

// ─── Progress Bar ─────────────────────────────────────────────────────────────
const ProgressBar = ({
  done,
  total,
  isUploading,
  uploadFraction,
}: {
  done: number;
  total: number;
  isUploading: boolean;
  /** 0–1 while a submission is uploading. */
  uploadFraction: number;
}) => {
  const servicesTheme = useServicesTheme();
  const pct = isUploading
    ? Math.round(uploadFraction * 100)
    : total === 0 ? 100 : Math.round((done / total) * 100);
  const animWidth = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animWidth, {
      toValue: pct,
      duration: isUploading ? 900 : 400,
      useNativeDriver: false,
    }).start();
  }, [pct, isUploading, animWidth]);

  const fillColors: [string, string] = pct === 100 && !isUploading
    ? ['#22C55E', '#16A34A']
    : [servicesTheme.colors.primary, servicesTheme.colors.primaryDark];

  return (
    <View style={[styles.progressWrap, { backgroundColor: servicesTheme.colors.surface, shadowColor: servicesTheme.colors.shadow }]}>
      <View style={styles.progressRow}>
        <Text style={[styles.progressLabel, { color: servicesTheme.colors.text }]}>
          {isUploading
            ? 'Uploading documents…'
            : total === 0
              ? 'No required documents'
              : `${done} of ${total} required documents ready`}
        </Text>
        <Text style={[styles.progressPct, { color: servicesTheme.colors.primary }]}>{pct}%</Text>
      </View>
      <View style={[styles.progressTrack, { backgroundColor: servicesTheme.colors.divider }]}>
        <Animated.View
          style={[
            styles.progressFillWrap,
            {
              width: animWidth.interpolate({
                inputRange: [0, 100],
                outputRange: ['0%', '100%'],
              }),
            },
          ]}
        >
          <LinearGradient
            colors={fillColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.progressFill}
          />
        </Animated.View>
      </View>
    </View>
  );
};

// ─── Main Screen ──────────────────────────────────────────────────────────────
type DocumentUploadProps = {
  embedded?: boolean;
  routeParams?: HomeStackParamList['DocumentUpload'];
};

const DocumentUpload = ({ embedded = false, routeParams }: DocumentUploadProps = {}) => {
  const { t: translateUi } = useTranslation('common');
  const navigation = useNavigation<NavProps>();
  const categoryTheme = useCategoryTheme();
  const servicesTheme = useServicesTheme();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteT>();
  const params = routeParams ?? route.params;
  const parentOrderId = String(params?.parent_order_id ?? '');

  const [docs, setDocs] = useState<LocalDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [canSubmit, setCanSubmit] = useState(false);
  const [slotMode, setSlotMode] = useState(false);
  const [error, setError] = useState('');
  const [filePickerDoc, setFilePickerDoc] = useState<LocalDoc | null>(null);
  const [uploadFraction, setUploadFraction] = useState(0);
  const submitLock = useRef(false);
  // Server state of each document when the list was loaded (documentId -> fingerprint).
  const loadedState = useRef(new Map<string, string>());

  // ── Load docs ──
  const loadDocs = useCallback(async () => {
    if (!parentOrderId) {
      setError('Invalid order. Please go back and try again.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const res = await fetchParentOrderDocuments(parentOrderId);
      setCanSubmit(res.data.can_submit);
      setSlotMode(isSlotMode(res.data));
      loadedState.current = new Map(res.data.documents.map(doc => [documentId(doc), serverFingerprint(doc)]));
      setDocs(
        res.data.documents.map(doc => ({
          ...doc,
          is_mandatory: isMandatory(doc),
          // A rejected document must be uploaded again.
          uploadState: doc.uploaded && !isRejected(doc) ? 'done' : 'idle',
        }))
      );
    } catch (err: any) {
      setError(getReadableError(err, 'Could not load required documents.'));
    } finally {
      setLoading(false);
    }
  }, [parentOrderId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  // ── Derived counts ──
  // Progress follows the required documents only (a rejected one counts as missing).
  const { totalDocs, uploadedDocs, pendingMandatory, pickedCount } = useMemo(() => {
    const mandatory = docs.filter(isMandatory);
    const ready = mandatory.filter(isDocFulfilled).length;
    return {
      totalDocs: mandatory.length,
      uploadedDocs: ready,
      pendingMandatory: mandatory.length - ready,
      pickedCount: docs.filter(d => d.localUri).length,
    };
  }, [docs]);

  const anyUploading = docs.some(d => d.uploadState === 'uploading');

  // ── Pick file ──
  const handlePickMedia = useCallback(async (doc: LocalDoc) => {
    // Guard against double-taps opening the picker twice for the same doc —
    // the second call resolving (e.g. as cancelled) could stomp the first
    // call's successfully-picked file.
    if (doc.uploadState === 'picking' || doc.uploadState === 'uploading') {
      return;
    }

    setDocs(prev =>
      prev.map(d =>
        sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'picking' } : d
      )
    );

    const result = await launchImageLibrary({
      mediaType: 'mixed',
      selectionLimit: 1,
      quality: 0.8,
    });

    if (result.didCancel || !result.assets?.[0]) {
      setDocs(prev =>
        prev.map(d =>
          sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'idle' } : d
        )
      );
      return;
    }

    if (result.errorMessage) {
      Alert.alert('Picker Error', result.errorMessage);
      setDocs(prev =>
        prev.map(d =>
          sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'idle' } : d
        )
      );
      return;
    }

    const file = result.assets[0] as PickerAsset;

    if (!file.uri) {
      Alert.alert('Selection Failed', 'Could not read the selected file. Please try again.');
      setDocs(prev =>
        prev.map(d =>
          sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'idle' } : d
        )
      );
      return;
    }

    if (file.fileSize && file.fileSize > MAX_FILE_SIZE_BYTES) {
      Alert.alert('File Too Large', 'Maximum allowed size is 10 MB. Please choose a smaller file.');
      setDocs(prev =>
        prev.map(d =>
          sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'idle' } : d
        )
      );
      return;
    }

    // Store locally — actual upload happens on Submit
    setDocs(prev =>
      prev.map(d =>
        sameDoc(d, documentId(doc))
          ? {
              ...d,
              localUri: file.uri,
              localName: file.fileName || `${doc.document_key}.jpg`,
              localType: file.type || 'image/jpeg',
              uploadState: 'ready',
              uploaded: false, // mark as not-yet-submitted
            }
          : d
      )
    );
  }, []);

  const handlePickDocument = useCallback(async (doc: LocalDoc) => {
    if (doc.uploadState === 'picking' || doc.uploadState === 'uploading') return;

    setDocs(prev => prev.map(d =>
      sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'picking' } : d
    ));

    const resetPicking = () => setDocs(prev => prev.map(d =>
      sameDoc(d, documentId(doc)) ? { ...d, uploadState: 'idle' } : d
    ));

    try {
      // Load on demand so the native picker cannot delay app startup.
      const { pick, types } = require('@react-native-documents/picker');
      const result = await pick({
        type: [
          types.pdf, types.doc, types.docx, types.xls, types.xlsx,
          types.ppt, types.pptx, types.csv, types.plainText,
        ],
        allowMultiSelection: false,
        mode: 'import',
      });
      const file = result[0];
      if (!file?.uri) {
        resetPicking();
        return;
      }
      if (file.size && file.size > MAX_FILE_SIZE_BYTES) {
        Alert.alert('File Too Large', 'Maximum allowed size is 10 MB. Please choose a smaller file.');
        resetPicking();
        return;
      }
      setDocs(prev => prev.map(d =>
        sameDoc(d, documentId(doc))
          ? {
              ...d,
              localUri: file.uri,
              localName: file.name || `${doc.document_key}.pdf`,
              localType: file.type || 'application/octet-stream',
              uploadState: 'ready',
              uploaded: false,
            }
          : d
      ));
    } catch (error: any) {
      resetPicking();
      if (error?.code !== 'OPERATION_CANCELED') {
        Alert.alert('Picker Error', 'Could not select this document. Please try again.');
      }
    }
  }, []);

  const handlePick = useCallback((doc: LocalDoc) => {
    setFilePickerDoc(doc);
  }, []);

  const choosePickerType = useCallback((type: 'media' | 'document') => {
    const doc = filePickerDoc;
    setFilePickerDoc(null);
    if (!doc) return;

    setTimeout(() => {
      if (type === 'media') handlePickMedia(doc);
      else handlePickDocument(doc);
    }, 180);
  }, [filePickerDoc, handlePickDocument, handlePickMedia]);

  const handleMetaChange = useCallback((key: string, patch: Partial<Pick<LocalDoc, 'numberInput' | 'expiryInput'>>) => {
    setDocs(prev => prev.map(d => (sameDoc(d, key) ? { ...d, ...patch, message: undefined } : d)));
  }, []);

  // ── Remove / re-pick ──
  const handleRemove = useCallback((key: string) => {
    setDocs(prev =>
      prev.map(d =>
        sameDoc(d, key)
          ? {
              ...d,
              localUri: undefined,
              localName: undefined,
              localType: undefined,
              uploadState: 'idle',
              uploaded: false,
              file_url: null,
              numberInput: undefined,
              expiryInput: undefined,
              message: undefined,
            }
          : d
      )
    );
  }, []);

  // ── Submit (final) or Save & Upload Later (partial=true) ──
  const submit = useCallback(async (partial: boolean) => {
    if (submitLock.current) return;

    const picked = docs.filter(d => d.localUri && d.localName && d.localType);
    const invalid = picked.filter(d => metadataError(d));
    if (invalid.length) {
      setDocs(prev => prev.map(d => (metadataError(d) ? { ...d, uploadState: 'ready', message: metadataError(d) ?? undefined } : d)));
      Alert.alert('Check document details', metadataError(invalid[0]) ?? 'Some details are missing.');
      return;
    }
    if (!partial && pendingMandatory > 0) {
      Alert.alert('Documents Missing', `Please add all required documents (${pendingMandatory} remaining).`);
      return;
    }
    if (partial && picked.length === 0) {
      // Nothing new to save: just continue later from the order.
      navigation.navigate('ServiceOrderDetail', { parent_order_id: parentOrderId });
      return;
    }
    if (!partial && picked.length === 0 && !canSubmit) {
      Alert.alert('Nothing to Submit', 'Please select at least one document to upload.');
      return;
    }

    // Only new files are sent; documents already accepted stay on the server.
    const toUpload: SubmitDocumentPayload[] = picked.map(d => ({
      field: uploadField(d),
      document_number: d.requires_document_number ? String(d.numberInput ?? '').trim() : undefined,
      expiry_date: d.is_expirable ? String(d.expiryInput ?? '').trim() : undefined,
      file: { uri: d.localUri!, name: d.localName!, type: d.localType! },
    }));

    // Saved on the server: final submission -> success screen; otherwise continue from the order.
    const finish = (status: string, message: string | undefined, refs: string[]) => {
      setDocs(prev => prev.map(d => (d.uploadState === 'uploading'
        ? { ...d, uploadState: 'done', uploaded: true, verification_status: 'pending', localUri: undefined }
        : d)));

      if (!partial && status === 'documents_uploaded') {
        // Submitted for review, not verified: the copy says exactly that.
        navigation.reset({
          index: 1,
          routes: [
            { name: 'Home' },
            {
              name: 'SubmittedSuccessful',
              params: {
                statusText: 'Documents Submitted',
                title: 'Documents Submitted Successfully',
                description: 'Our team will review your documents and update your booking. We\u2019ll let you know if anything else is needed.',
                // The customer-facing order reference(s); the internal id only as a fallback.
                enquiryId: refs.length ? refs.join(', ') : parentOrderId,
                referenceLabel: 'Booking ID',
                redirectToHome: false,
                parentOrderId,
                documentStatus: 'Under Review',
              },
            },
          ],
        });
        return;
      }

      // Partial save (or the server still needs something): continue from the order.
      Alert.alert(
        'Documents saved',
        message || 'Upload the remaining required documents to start your service.',
      );
      navigation.navigate('ServiceOrderDetail', { parent_order_id: parentOrderId });
    };

    /**
     * The request failed without a reliable answer (gateway error, timeout, lost connection),
     * but the server may have saved it. Read the order's documents: when every file sent now
     * shows a new server state, the submission went through. Returns true when handled.
     */
    const recoverSavedSubmission = async (): Promise<boolean> => {
      try {
        const { data } = await fetchParentOrderDocuments(parentOrderId);
        const byId = new Map(data.documents.map(doc => [documentId(doc), doc]));
        const allSaved = picked.every(d => {
          const server = byId.get(documentId(d));
          return !!server && server.uploaded && !isRejected(server)
            && serverFingerprint(server) !== loadedState.current.get(documentId(d));
        });
        if (!allSaved) return false;
        finish(data.can_submit ? 'documents_uploaded' : 'documents_pending', undefined, orderRefsOf(data.documents));
        return true;
      } catch {
        return false; // Still unreachable: let the customer retry (the server ignores duplicates).
      }
    };

    submitLock.current = true;
    try {
      setSubmitting(true);
      setUploadFraction(0);
      setDocs(prev => prev.map(d => (d.localUri ? { ...d, uploadState: 'uploading', message: undefined } : d)));

      const res = toUpload.length
        ? await submitParentOrderDocuments(parentOrderId, toUpload, { partial, onProgress: setUploadFraction })
        : { success: true, data: { status: 'documents_uploaded' } };
      finish(String(res?.data?.status ?? ''), res?.message, res?.data?.booking_references ?? []);
    } catch (err: any) {
      if (isSubmissionOutcomeUnknown(err) && (await recoverSavedSubmission())) return;
      const body = err?.response?.data ?? {};
      const failedSlot = body.slot_ref as string | undefined;
      const failedKey = body.document_key as string | undefined;
      const code = String(body.code ?? '');
      const message = getReadableError(err, 'Could not submit documents. Please try again.');
      const isFailed = (d: LocalDoc) =>
        failedSlot ? d.slot_ref === failedSlot : failedKey ? d.document_key === failedKey : true;
      // Not confirmed as saved: keep every picked file for a retry (an identical retry is a no-op on the server).
      setDocs(prev => prev.map(d => (d.uploadState === 'uploading'
        ? { ...d, uploadState: 'error', message: isFailed(d) ? message : undefined }
        : d)));
      if (code === 'DOCUMENT_SLOT_AMBIGUOUS' || code === 'DOCUMENT_SLOT_CLOSED') {
        // The order's requirements changed under us (or this list is stale): reload them.
        // Picked files are dropped so nothing is sent against the wrong applicant.
        Alert.alert('Documents updated', message, [{ text: 'OK', onPress: () => { loadDocs(); } }]);
        return;
      }
      Alert.alert('Submission Failed', message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
      setUploadFraction(0);
    }
  }, [docs, pendingMandatory, parentOrderId, canSubmit, navigation, loadDocs]);

  const handleSubmit = useCallback(() => submit(false), [submit]);
  const handleSaveLater = useCallback(() => submit(true), [submit]);

  // ── Groups: one per applicant on multi-applicant orders, one untitled group otherwise ──
  const groups = useMemo(() => groupDocumentsByApplicant(docs, slotMode), [docs, slotMode]);
  const showApplicantHeaders = slotMode && groups.length > 0 && groups.some(g => g.title);

  // ─────────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <View style={[styles.container, { backgroundColor: servicesTheme.colors.background }]}>
      {!embedded ? (
        <ScreenHeader
          title="Upload Documents"
          onBackPress={() => navigation.goBack()}
          rightAction={<ReturnHomeButton />}
        />
      ) : null}

      {loading ? (
        <View style={styles.centeredWrap}>
          <ActivityIndicator size="large" color={servicesTheme.colors.primary} />
          <Text style={[styles.loadingText, { color: servicesTheme.colors.muted }]}>Loading documents…</Text>
        </View>
      ) : error ? (
        <View style={styles.centeredWrap}>
          <MaterialCommunityIcons name="alert-circle-outline" size={48} color="#DC2626" />
          <Text style={[styles.errorText, { color: '#F87171' }]}>{error}</Text>
          <TouchableOpacity style={[styles.retryBtn, { backgroundColor: categoryTheme.button }]} onPress={loadDocs}>
            <Text style={styles.retryBtnText}>{translateUi('common:actions.tryAgain')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {!embedded ? <BookingProgress step={3} /> : null}
          {/* Sticky progress — stays visible while scrolling the document list */}
          <View style={[styles.stickyProgress, { backgroundColor: servicesTheme.colors.background }]}>
            <ProgressBar done={uploadedDocs} total={totalDocs} isUploading={submitting || anyUploading} uploadFraction={uploadFraction} />
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            {/* Helper */}
            <Text style={[styles.helperText, { color: servicesTheme.colors.muted }]}>
              {showApplicantHeaders
                ? 'Each person on this booking uploads their own documents. Add a file for each required one, then submit, or save what you have and finish later.'
                : 'Add a file for each required document, then submit. You can also save what you have and upload the rest later.'}
            </Text>

            {groups.map((group, groupIndex) => {
              const required = group.documents.filter(isMandatory);
              const optional = group.documents.filter(d => !isMandatory(d));
              const disabled = submitting || anyUploading;
              const baseIndex = groups.slice(0, groupIndex).reduce((n, g) => n + g.documents.length, 0);
              return (
                <View key={group.key} style={groupIndex > 0 ? styles.groupGap : undefined}>
                  {showApplicantHeaders ? (
                    <View
                      style={[styles.applicantHeader, { backgroundColor: servicesTheme.colors.surface, borderColor: servicesTheme.colors.border }]}
                      accessibilityRole="header"
                    >
                      <View style={[styles.applicantAvatar, { backgroundColor: servicesTheme.colors.iconBg }]}>
                        <Ionicons name={group.isSelf ? 'person' : 'people'} size={18} color={servicesTheme.colors.primary} />
                      </View>
                      <View style={styles.applicantBody}>
                        <Text style={[styles.applicantName, { color: servicesTheme.colors.textStrong }]} numberOfLines={1}>
                          {group.title}
                          {group.subtitle ? <Text style={[styles.applicantSub, { color: servicesTheme.colors.muted }]}>{'  ·  '}{group.subtitle}</Text> : null}
                        </Text>
                        {group.services.length ? (
                          <Text style={[styles.applicantServices, { color: servicesTheme.colors.muted }]} numberOfLines={2}>
                            {group.services.join(', ')}
                          </Text>
                        ) : null}
                      </View>
                      <View style={[styles.applicantBadge, { backgroundColor: group.outstanding ? '#FFFBEB' : '#F0FDF4' }]}>
                        <Text style={[styles.applicantBadgeText, { color: group.outstanding ? '#B45309' : '#15803D' }]}>
                          {group.outstanding ? `${group.outstanding} needed` : 'Done'}
                        </Text>
                      </View>
                    </View>
                  ) : null}

                  {required.length > 0 && (
                    <>
                      <View style={styles.sectionHeader}>
                        <View style={[styles.sectionDot, { backgroundColor: servicesTheme.colors.primary }]} />
                        <Text style={[styles.sectionTitle, { color: servicesTheme.colors.textStrong }]}>{translateUi('common:services.requiredDocuments')}</Text>
                      </View>
                      {required.map((doc, i) => (
                        <DocCard
                          key={documentId(doc)}
                          doc={doc}
                          index={baseIndex + i}
                          onPick={handlePick}
                          onRemove={handleRemove}
                          onMetaChange={handleMetaChange}
                          disabled={disabled}
                        />
                      ))}
                    </>
                  )}

                  {optional.length > 0 && (
                    <>
                      <View style={[styles.sectionHeader, required.length > 0 && styles.sectionGap]}>
                        <View style={[styles.sectionDot, styles.sectionDotOptional]} />
                        <Text style={[styles.sectionTitle, { color: servicesTheme.colors.textStrong }]}>Optional Documents</Text>
                      </View>
                      {optional.map((doc, i) => (
                        <DocCard
                          key={documentId(doc)}
                          doc={doc}
                          index={baseIndex + required.length + i}
                          onPick={handlePick}
                          onRemove={handleRemove}
                          onMetaChange={handleMetaChange}
                          disabled={disabled}
                        />
                      ))}
                    </>
                  )}
                </View>
              );
            })}

            <View style={{ height: 100 }} />
          </ScrollView>

          {/* Sticky footer */}
          <View style={[styles.footer, { backgroundColor: servicesTheme.colors.background, borderTopColor: servicesTheme.colors.divider, paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            {pendingMandatory > 0 && (
              <Text style={styles.footerHint}>
                {pendingMandatory} required document{pendingMandatory > 1 ? 's' : ''} still needed
              </Text>
            )}
            <TouchableOpacity
              style={[
                styles.submitBtn,
                { backgroundColor: categoryTheme.button, shadowColor: categoryTheme.button },
                (submitting || anyUploading || pendingMandatory > 0) && styles.submitBtnDisabled,
              ]}
              onPress={handleSubmit}
              disabled={submitting || anyUploading || pendingMandatory > 0}
              activeOpacity={0.85}
            >
              {submitting || anyUploading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={18} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.submitBtnText}>
                    {pendingMandatory > 0
                      ? `${pendingMandatory} Document${pendingMandatory > 1 ? 's' : ''} Pending`
                      : 'Submit Documents'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
            {totalDocs > 0 || pickedCount > 0 ? (
              <TouchableOpacity
                style={styles.laterBtn}
                onPress={handleSaveLater}
                disabled={submitting || anyUploading}
                accessibilityRole="button"
              >
                <Text style={[styles.laterBtnText, { color: servicesTheme.colors.primary }]}>
                  {pickedCount > 0 ? 'Save & Upload Later' : "I'll Upload Later"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </>
      )}

      <Modal
        visible={Boolean(filePickerDoc)}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setFilePickerDoc(null)}
      >
        <View style={styles.pickerOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            accessibilityLabel="Close file options"
            onPress={() => setFilePickerDoc(null)}
          />
          <View style={[styles.pickerSheet, { backgroundColor: servicesTheme.colors.surface }]}>
            <View style={styles.pickerHandle} />
            <View style={styles.pickerHeader}>
              <View style={[styles.pickerHeaderIcon, { backgroundColor: servicesTheme.colors.iconBg }]}>
                <MaterialCommunityIcons name="cloud-upload-outline" size={25} color={servicesTheme.colors.primaryDark} />
              </View>
              <View style={styles.pickerHeaderCopy}>
                <Text style={[styles.pickerTitle, { color: servicesTheme.colors.textStrong }]}>Upload document</Text>
                <Text style={[styles.pickerSubtitle, { color: servicesTheme.colors.muted }]} numberOfLines={1}>
                  {filePickerDoc?.document_name || 'Choose a file source'}
                </Text>
              </View>
              <TouchableOpacity style={styles.pickerClose} onPress={() => setFilePickerDoc(null)}>
                <Ionicons name="close" size={22} color={servicesTheme.colors.muted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.pickerOption, { borderColor: servicesTheme.colors.border }]}
              activeOpacity={0.82}
              onPress={() => choosePickerType('media')}
            >
              <View style={[styles.pickerOptionIcon, { backgroundColor: servicesTheme.colors.iconBg }]}>
                <Ionicons name="images-outline" size={24} color={servicesTheme.colors.primaryDark} />
              </View>
              <View style={styles.pickerOptionCopy}>
                <Text style={[styles.pickerOptionTitle, { color: servicesTheme.colors.textStrong }]}>Photo or video</Text>
                <Text style={[styles.pickerOptionText, { color: servicesTheme.colors.muted }]}>JPG, PNG, WebP, HEIC, MP4, MOV or WebM</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={servicesTheme.colors.primary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pickerOption, { borderColor: servicesTheme.colors.border }]}
              activeOpacity={0.82}
              onPress={() => choosePickerType('document')}
            >
              <View style={[styles.pickerOptionIcon, { backgroundColor: '#E0F2FE' }]}>
                <Ionicons name="document-text-outline" size={24} color="#0284C7" />
              </View>
              <View style={styles.pickerOptionCopy}>
                <Text style={[styles.pickerOptionTitle, { color: servicesTheme.colors.textStrong }]}>Browse documents</Text>
                <Text style={[styles.pickerOptionText, { color: servicesTheme.colors.muted }]}>PDF, Word, Excel, PowerPoint, CSV or text</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#38BDF8" />
            </TouchableOpacity>

            <View style={[styles.pickerSecurity, { backgroundColor: servicesTheme.colors.primarySoft }]}>
              <MaterialCommunityIcons name="shield-check-outline" size={17} color={servicesTheme.colors.primaryDark} />
              <Text style={[styles.pickerSecurityText, { color: servicesTheme.colors.muted }]}>Secure upload · Maximum file size 10 MB</Text>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  groupGap: { marginTop: 24 },
  sectionGap: { marginTop: 20 },
  sectionDotOptional: { backgroundColor: '#9CA3AF' },
  applicantHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12,
  },
  applicantAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  applicantBody: { flex: 1 },
  applicantName: { fontSize: 15, fontWeight: '700' },
  applicantSub: { fontSize: 13, fontWeight: '500' },
  applicantServices: { fontSize: 12.5, marginTop: 2 },
  applicantBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  applicantBadgeText: { fontSize: 12, fontWeight: '700' },
  laterBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  laterBtnText: { fontSize: 14.5, fontWeight: '700' },
  forServices: { fontSize: 11.5, marginTop: 2 },
  instructions: { fontSize: 12, lineHeight: 16, marginTop: 4 },
  verifyChip: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, marginTop: 6 },
  verifyText: { fontSize: 11, fontWeight: '700' },
  rejectReason: { fontSize: 12, color: '#B91C1C', marginTop: 4, lineHeight: 16 },
  metaBox: { marginTop: 8, gap: 6 },
  metaInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  metaError: { fontSize: 11.5, color: '#B91C1C', fontWeight: '500' },
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  scroll: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },

  // Sticky progress (always visible, sits below ScreenHeader)
  stickyProgress: {
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },

  // Progress
  progressWrap: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 4,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  progressLabel: { fontSize: 13.5, color: '#374151', fontWeight: '700' },
  progressPct: { fontSize: 13.5, color: '#7C3AED', fontWeight: '800' },
  progressTrack: { height: 8, backgroundColor: '#F1EFFF', borderRadius: 99, overflow: 'hidden' },
  progressFillWrap: { height: 8 },
  progressFill: { flex: 1, borderRadius: 99 },

  // Helper
  helperText: { fontSize: 13, color: '#6B7280', marginTop: 14, marginBottom: 16, lineHeight: 19 },

  // Section
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#7C3AED', marginRight: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#374151', letterSpacing: 0.4, textTransform: 'uppercase' },

  // Card
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    shadowColor: '#1F2937',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F3E8FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  iconBoxDone: { backgroundColor: '#DCFCE7' },
  iconBoxError: { backgroundColor: '#FEE2E2' },
  thumbImg: { width: 44, height: 44, borderRadius: 10 },

  cardBody: { flex: 1, marginRight: 8 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 3 },
  docName: { fontSize: 14, fontWeight: '700', color: '#111827', flexShrink: 1 },

  mandatoryBadge: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  mandatoryText: { fontSize: 10, fontWeight: '700', color: '#7C3AED' },

  expiryHint: { fontSize: 11, color: '#F59E0B', fontWeight: '500', marginBottom: 2 },
  docNumberText: { fontSize: 11, color: '#6B7280', marginBottom: 2 },
  hintText: { fontSize: 12, color: '#9CA3AF' },
  uploadedLabel: { fontSize: 12, color: '#16A34A', fontWeight: '600' },
  selectedLabel: { fontSize: 12, color: '#7C3AED', fontWeight: '600' },
  errorLabel: { fontSize: 12, color: '#DC2626', fontWeight: '500' },

  cardRight: { alignItems: 'center', justifyContent: 'center' },
  removeBtn: { padding: 4 },
  persistedUpload: { padding: 4 },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 4,
  },
  uploadBtnText: { fontSize: 12, fontWeight: '700', color: '#7C3AED' },

  pickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
  },
  pickerSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 18,
  },
  pickerHandle: { width: 42, height: 5, borderRadius: 99, backgroundColor: '#D1D5DB', alignSelf: 'center', marginBottom: 18 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  pickerHeaderIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3E8FF' },
  pickerHeaderCopy: { flex: 1, marginLeft: 12 },
  pickerTitle: { fontSize: 18, fontWeight: '800' },
  pickerSubtitle: { fontSize: 12, marginTop: 4 },
  pickerClose: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(148,163,184,0.12)' },
  pickerOption: { minHeight: 78, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 17, padding: 13, marginBottom: 11 },
  pickerOptionIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pickerOptionCopy: { flex: 1, marginHorizontal: 12 },
  pickerOptionTitle: { fontSize: 14, fontWeight: '800' },
  pickerOptionText: { fontSize: 11, lineHeight: 17, marginTop: 4 },
  pickerSecurity: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, padding: 11, marginTop: 3 },
  pickerSecurityText: { fontSize: 11, fontWeight: '600' },

  // Footer
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#F9FAFB',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  footerHint: { fontSize: 12, color: '#EF4444', fontWeight: '500', textAlign: 'center', marginBottom: 8 },
  submitBtn: {
    flexDirection: 'row',
    backgroundColor: '#7C3AED',
    borderRadius: 14,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 5,
  },
  submitBtnDisabled: { opacity: 0.5, shadowOpacity: 0, elevation: 0 },
  submitBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },

  // States
  centeredWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  loadingText: { marginTop: 12, fontSize: 14, color: '#6B7280' },
  errorText: { fontSize: 14, color: '#B91C1C', textAlign: 'center', marginTop: 12, marginBottom: 16, lineHeight: 20 },
  retryBtn: { backgroundColor: '#7C3AED', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  retryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
});

export default DocumentUpload;
