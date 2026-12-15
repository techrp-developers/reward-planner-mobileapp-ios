import React, { memo, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutAnimation,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
  useWindowDimensions,
  Animated as RNAnimated,
} from 'react-native';
import LinearGradient from '../common/ServiceGradient';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import { useServicesTheme } from '../../utils/useServicesTheme';
import type { DetailsDocument, HowItWorks, InfoBlock, VariantPrice } from '../../utils/serviceDetailsContent';
import type { FAQItem } from '../../types/ServiceTypes';
import type { ServicePricing } from '../../types/ServiceHomeTypes';
import ServicePriceDisplay, { RpPriceTag, RP_PRICE_COLOR } from '../common/ServicePriceDisplay';
import ServiceCardPressable from '../common/ServiceCardPressable';
import { useKeyboardHiddenFooter } from '../../hooks/useKeyboardHiddenFooter';
import { useServiceSupport } from '../../utils/serviceSupport';
import { getServicePriceDisplay } from '../../utils/servicePriceDisplay';
import { SERVICE_RADIUS, SERVICE_SPACE, SERVICE_TYPE, useCategoryTheme } from '../../theme/serviceTheme';
import { useEnquiryLabels } from '../../hooks/useEnquiryLabels';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export const DETAILS_MARGIN = SERVICE_SPACE.page;
/** Short ease for accordions and variant changes (LayoutAnimation honours the OS reduce-motion setting). */
const animate = () => LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'));

/** Lists longer than this show their first items and a "View all" toggle. */
const LIST_PREVIEW = 4;
/** More variants than this collapse to the first few plus "Show all". */
const VARIANT_PREVIEW = 4;
/** Labels up to this length fit the side-by-side variant cards. */
const SHORT_VARIANT_LABEL = 22;

/* ── Hero ─────────────────────────────────────────────────────────────── */

/**
 * Compact service introduction on the category's soft gradient: name, overview
 * and processing time on the left, the service artwork (≈96 dp, never cropped
 * or stretched) on the right.
 */
export const DetailsHero = memo(function DetailsHero({
  uri, title, overview, processingTime, rating,
}: {
  uri?: string;
  title: string;
  overview: string | null;
  processingTime: string | null;
  rating: { value: number; count: number } | null;
}) {
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const longOverview = Boolean(overview && overview.length > 140);

  useEffect(() => { setFailed(false); }, [uri]);

  return (
    <LinearGradient
      colors={[theme.background, theme.highlight]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.hero, { borderColor: theme.border }]}
    >
      <View style={styles.heroCopy}>
        <Text style={[styles.heroTitle, { color: colors.text }]} accessibilityRole="header">{title}</Text>
        {overview ? (
          <Text
            style={[styles.heroOverview, { color: colors.muted }]}
            numberOfLines={longOverview && !expanded ? 3 : undefined}
          >
            {overview}
          </Text>
        ) : null}
        {longOverview ? (
          <TouchableOpacity
            onPress={() => { animate(); setExpanded(v => !v); }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
          >
            <Text style={[styles.moreLink, { color: theme.accentText }]}>{expanded ? 'Show less' : 'Read more'}</Text>
          </TouchableOpacity>
        ) : null}
        {processingTime || rating ? (
          <View style={styles.heroChips}>
            {processingTime ? (
              <View style={[styles.chip, { backgroundColor: isDark ? theme.iconBg : 'rgba(255,255,255,0.8)' }]}>
                <MaterialIcons name="schedule" size={13} color={theme.primary} />
                <Text style={[styles.chipText, { color: colors.text }]}>{processingTime}</Text>
              </View>
            ) : null}
            {rating ? (
              <View style={[styles.chip, { backgroundColor: isDark ? theme.iconBg : 'rgba(255,255,255,0.8)' }]}>
                <MaterialIcons name="star" size={13} color="#F5A524" />
                <Text style={[styles.chipText, { color: colors.text }]}>
                  {rating.value.toFixed(1)} ({rating.count} review{rating.count === 1 ? '' : 's'})
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={[styles.heroArt, { backgroundColor: isDark ? theme.iconBg : 'rgba(255,255,255,0.72)' }]}>
        {uri && !failed ? (
          <Image
            source={{ uri }}
            style={styles.heroImage}
            resizeMode="contain"
            onError={() => setFailed(true)}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <MaterialCommunityIcons name="file-document-outline" size={40} color={theme.primary} />
        )}
      </View>
    </LinearGradient>
  );
});

/* ── Variant selector ─────────────────────────────────────────────────── */

export type VariantOption = {
  id: number;
  label: string;
  planTitle: string | null;
  price: string | null;
  /** This variant's own customer_pricing (MRP, price and RP Price are never mixed across variants). */
  pricing?: ServicePricing | null;
};

/** Side-by-side card for short variant names. */
function VariantCard({ option, selected, showPrices, onSelect }: {
  option: VariantOption; selected: boolean; showPrices: boolean; onSelect: (id: number) => void;
}) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const display = option.pricing ? getServicePriceDisplay(option.pricing) : null;
  const price = display?.kind === 'price' ? display : null;
  const amount = price ? (price.payableAsMrp ? null : price.payable) : option.price;
  return (
    <ServiceCardPressable
      containerStyle={styles.variantCardWrap}
      onPress={() => onSelect(option.id)}
      style={[
        styles.variantCard,
        {
          borderColor: selected ? theme.selectedBorder : colors.border,
          backgroundColor: selected ? theme.selectedBg : colors.surface,
        },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${option.label}${option.price ? `, ${option.price}` : ''}`}
    >
      <MaterialIcons
        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
        size={16}
        color={selected ? theme.primary : colors.subtle}
        style={styles.variantCardRadio}
      />
      <Text style={[styles.variantCardLabel, { color: colors.text }]} numberOfLines={2}>{option.label}</Text>
      {showPrices && amount ? (
        <Text style={[styles.variantCardPrice, { color: selected ? theme.accentText : colors.text }]}>{amount}</Text>
      ) : null}
      {showPrices && price?.payableAsMrp ? (
        <Text style={[styles.variantCardMrp, { color: colors.muted }]}>
          MRP <Text style={styles.struck}>{price.payable}</Text>
        </Text>
      ) : null}
      {showPrices && price?.rp ? <RpPriceTag rp={price.rp} showCondition={false} /> : null}
    </ServiceCardPressable>
  );
}

/** Full-width compact row for longer names or plan titles. */
function VariantRow({ option, selected, showPrices, onSelect }: {
  option: VariantOption; selected: boolean; showPrices: boolean; onSelect: (id: number) => void;
}) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  return (
    <ServiceCardPressable
      onPress={() => onSelect(option.id)}
      style={[
        styles.variant,
        {
          borderColor: selected ? theme.selectedBorder : colors.border,
          backgroundColor: selected ? theme.selectedBg : colors.surface,
        },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${option.label}${option.price ? `, ${option.price}` : ''}`}
    >
      <MaterialIcons name={selected ? 'radio-button-checked' : 'radio-button-unchecked'} size={18} color={selected ? theme.primary : colors.subtle} />
      <View style={styles.variantBody}>
        <Text style={[styles.variantLabel, { color: colors.text }]}>{option.label}</Text>
        {option.planTitle ? <Text style={[styles.variantPlan, { color: colors.muted }]}>{option.planTitle}</Text> : null}
      </View>
      {showPrices && option.pricing ? (
        <ServicePriceDisplay pricing={option.pricing} mode="variant" textColor={selected ? theme.accentText : colors.text} />
      ) : showPrices && option.price ? (
        <Text style={[styles.variantPrice, { color: selected ? theme.accentText : colors.text }]}>{option.price}</Text>
      ) : null}
    </ServiceCardPressable>
  );
}

export const VariantSelector = memo(function VariantSelector({
  options, selectedId, onSelect, showPrices,
}: { options: VariantOption[]; selectedId: number | null; onSelect: (id: number) => void; showPrices: boolean }) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const { fontScale } = useWindowDimensions();
  const [showAll, setShowAll] = useState(false);

  // Short names sit side by side (2-3 per row); long names, plan titles or large text use rows.
  const asCards = options.length >= 2 && options.length <= 3 && fontScale <= 1.2
    && options.every(o => !o.planTitle && o.label.length <= SHORT_VARIANT_LABEL);
  const selectedIndex = options.findIndex(o => o.id === selectedId);
  const collapsible = !asCards && options.length > VARIANT_PREVIEW + 1;
  const visible = collapsible && !showAll && selectedIndex < VARIANT_PREVIEW ? options.slice(0, VARIANT_PREVIEW) : options;
  const select = (id: number) => { if (id !== selectedId) animate(); onSelect(id); };

  return (
    <View style={styles.block} accessibilityRole="radiogroup">
      <View style={styles.blockHead}>
        <Text style={[styles.blockTitle, { color: colors.text }]}>Select Service Type</Text>
        <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
          <Text style={[styles.badgeText, { color: theme.badgeText }]}>{options.length} options</Text>
        </View>
      </View>
      {asCards ? (
        <View style={styles.variantCards}>
          {options.map(option => (
            <VariantCard key={option.id} option={option} selected={option.id === selectedId} showPrices={showPrices} onSelect={select} />
          ))}
        </View>
      ) : (
        visible.map(option => (
          <VariantRow key={option.id} option={option} selected={option.id === selectedId} showPrices={showPrices} onSelect={select} />
        ))
      )}
      {collapsible ? (
        <TouchableOpacity
          onPress={() => { animate(); setShowAll(v => !v); }}
          style={styles.toggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: showAll }}
        >
          <Text style={[styles.toggleText, { color: theme.accentText }]}>
            {showAll ? 'Show fewer options' : `Show all ${options.length} options`}
          </Text>
          <MaterialIcons name={showAll ? 'expand-less' : 'expand-more'} size={18} color={theme.accentText} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

/* ── Selected variant summary ─────────────────────────────────────────── */

/**
 * One tinted panel for the selected variant: its price block (MRP, RP Price,
 * earning, GST and fee notes), its own description and its conditions. The
 * variant name is not repeated: the selector above already shows it.
 */
export const PriceCard = memo(function PriceCard({
  description, price, pricing, isEnquiryOnly,
}: {
  /** Kept for callers; the selected variant is shown by the selector. */
  variantName?: string | null;
  description: string | null;
  price: VariantPrice;
  /** Selected variant's customer_pricing: Service Price, MRP, RP Price, earning, GST, fees. */
  pricing?: ServicePricing | null;
  /** Kept for callers; processing time now sits in the hero. */
  processingTime?: string | null;
  isEnquiryOnly: boolean;
}) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const enquiryLabels = useEnquiryLabels();
  return (
    <View style={[styles.summary, { backgroundColor: theme.highlight, borderColor: theme.border }]}>
      {isEnquiryOnly ? (
        <Text style={[styles.priceEnquiry, { color: colors.text }]} numberOfLines={1}>{enquiryLabels.quoteOnRequest}</Text>
      ) : pricing ? (
        <ServicePriceDisplay pricing={pricing} mode="details" />
      ) : price.price ? (
        <View style={styles.priceRow}>
          <Text style={[styles.priceAmount, { color: colors.text }]} accessibilityLabel={`Price ${price.price}`}>{price.price}</Text>
          {price.regular ? <Text style={[styles.priceRegular, { color: colors.subtle }]}>{price.regular}</Text> : null}
        </View>
      ) : null}
      {description ? <Text style={[styles.priceDesc, { color: colors.text }]}>{description}</Text> : null}
      {!isEnquiryOnly ? (
        <View style={styles.inlineRow}>
          <MaterialIcons name="info-outline" size={13} color={colors.subtle} />
          <Text style={[styles.priceNote, { color: colors.muted }]}>Final amount, taxes, fees and any RP coins are confirmed on Review & Pay.</Text>
        </View>
      ) : null}
    </View>
  );
});

/* ── Collapsible section shell ────────────────────────────────────────── */

const AMBER = { light: { bg: '#FFF8E7', border: '#F6E1A8', icon: '#B45309' }, dark: { bg: '#2A2313', border: '#4A3B17', icon: '#FBBF24' } };

export function DetailsSection({
  title, badge, children, initiallyOpen = true, collapsible = true, tone = 'plain', icon,
}: {
  title: string;
  badge?: string | null;
  children: React.ReactNode;
  initiallyOpen?: boolean;
  collapsible?: boolean;
  /** 'amber' for important notices. */
  tone?: 'plain' | 'amber';
  /** MaterialIcons name shown before the title. */
  icon?: string;
}) {
  const { colors, isDark } = useServicesTheme();
  const theme = useCategoryTheme();
  const [open, setOpen] = useState(initiallyOpen);
  const amber = isDark ? AMBER.dark : AMBER.light;
  const shell = tone === 'amber'
    ? { backgroundColor: amber.bg, borderColor: amber.border }
    : { backgroundColor: colors.surface, borderColor: isDark ? colors.border : theme.border };
  return (
    <View style={[styles.card, shell]}>
      <TouchableOpacity
        disabled={!collapsible}
        onPress={() => { animate(); setOpen(v => !v); }}
        style={styles.sectionHead}
        accessibilityRole={collapsible ? 'button' : 'header'}
        accessibilityState={collapsible ? { expanded: open } : undefined}
      >
        {icon ? <MaterialIcons name={icon} size={18} color={tone === 'amber' ? amber.icon : theme.primary} /> : null}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
            <Text style={[styles.badgeText, { color: theme.badgeText }]}>{badge}</Text>
          </View>
        ) : null}
        {collapsible ? <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={colors.muted} /> : null}
      </TouchableOpacity>
      {open ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

/** "View all N" / "Show less" under a long list. */
function ListToggle({ open, total, onPress }: { open: boolean; total: number; onPress: () => void }) {
  const theme = useCategoryTheme();
  return (
    <TouchableOpacity onPress={onPress} style={styles.toggle} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <Text style={[styles.toggleText, { color: theme.accentText }]}>{open ? 'Show less' : `View all ${total}`}</Text>
      <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={18} color={theme.accentText} />
    </TouchableOpacity>
  );
}

export const IncludedList = memo(function IncludedList({ items }: { items: string[] }) {
  const { colors, isDark } = useServicesTheme();
  const [all, setAll] = useState(false);
  const long = items.length > LIST_PREVIEW + 1;
  const shown = long && !all ? items.slice(0, LIST_PREVIEW) : items;
  return (
    <>
      {shown.map(item => (
        <View key={item} style={styles.checkRow}>
          <View style={[styles.checkDot, { backgroundColor: isDark ? '#1F3B2C' : '#E7F8EE' }]}>
            <MaterialIcons name="check" size={12} color={colors.success} />
          </View>
          <Text style={[styles.checkText, { color: colors.text }]}>{item}</Text>
        </View>
      ))}
      {long ? <ListToggle open={all} total={items.length} onPress={() => { animate(); setAll(v => !v); }} /> : null}
    </>
  );
});

const DOC_META = {
  mandatory: { tag: 'Required', icon: 'file-document-outline' },
  optional: { tag: 'Optional', icon: 'file-outline' },
  conditional: { tag: 'If applicable', icon: 'file-question-outline' },
} as const;

export const DocumentsList = memo(function DocumentsList({ documents, conditional }: { documents: DetailsDocument[]; conditional: boolean }) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  return (
    <>
      {documents.map((doc, index) => {
        const meta = DOC_META[doc.requirement];
        const required = doc.requirement === 'mandatory';
        return (
          <View key={doc.key} style={[styles.docRow, index > 0 && { borderTopColor: colors.divider, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={[styles.docIcon, { backgroundColor: theme.iconBg }]}>
              <MaterialCommunityIcons name={meta.icon} size={16} color={theme.primary} />
            </View>
            <View style={styles.docBody}>
              <Text style={[styles.docName, { color: colors.text }]}>{doc.name}</Text>
              {doc.note ? <Text style={[styles.docNote, { color: colors.muted }]}>{doc.note}</Text> : null}
            </View>
            <View style={[styles.docTag, { backgroundColor: required ? theme.badgeBg : 'transparent', borderColor: required ? 'transparent' : colors.border }]}>
              <Text style={[styles.docTagText, { color: required ? theme.badgeText : colors.muted }]}>{meta.tag}</Text>
            </View>
          </View>
        );
      })}
      <View style={styles.inlineRow}>
        <MaterialCommunityIcons name="cloud-upload-outline" size={14} color={colors.muted} />
        <Text style={[styles.docFoot, { color: colors.muted }]}>
          {conditional
            ? 'Some documents depend on the answers in your booking details. '
            : ''}
          You'll upload documents after a successful payment. Nothing is needed now.
        </Text>
      </View>
    </>
  );
});

export const HowItWorksTimeline = memo(function HowItWorksTimeline({ data }: { data: HowItWorks }) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  return (
    <>
      {data.steps.map((step, index) => (
        <View key={`${index}-${step.title}`} style={styles.stepRow}>
          <View style={styles.stepRail}>
            <View style={[styles.stepDot, { backgroundColor: theme.button }]}>
              <Text style={[styles.stepNumber, { color: theme.buttonText }]}>{index + 1}</Text>
            </View>
            {index < data.steps.length - 1 ? <View style={[styles.stepLine, { backgroundColor: theme.border }]} /> : null}
          </View>
          <View style={[styles.stepBody, index === data.steps.length - 1 && styles.stepBodyLast]}>
            <Text style={[styles.stepTitle, { color: colors.text }]}>{step.title}</Text>
            {step.detail ? <Text style={[styles.stepDetail, { color: colors.muted }]}>{step.detail}</Text> : null}
          </View>
        </View>
      ))}
    </>
  );
});

export const InfoBlocks = memo(function InfoBlocks({ blocks }: { blocks: InfoBlock[] }) {
  const { colors } = useServicesTheme();
  return (
    <>
      {blocks.map(block => (
        <View key={`${block.title}-${block.points[0]}`} style={styles.infoBlock}>
          {block.title ? <Text style={[styles.infoTitle, { color: colors.text }]}>{block.title}</Text> : null}
          {block.points.map(point => (
            <Text key={point} style={[styles.infoPoint, { color: colors.textStrong }]}>{block.points.length > 1 ? `• ${point}` : point}</Text>
          ))}
        </View>
      ))}
    </>
  );
});

export const FaqAccordion = memo(function FaqAccordion({ faqs }: { faqs: FAQItem[] }) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <>
      {faqs.map((faq, index) => {
        const open = openIndex === index;
        return (
          <View key={faq.question} style={[styles.faq, index > 0 && { borderTopColor: colors.divider, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <TouchableOpacity
              onPress={() => { animate(); setOpenIndex(open ? null : index); }}
              style={styles.faqHead}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
            >
              <Text style={[styles.faqQ, { color: colors.text }]}>{faq.question}</Text>
              <MaterialIcons name={open ? 'remove' : 'add'} size={20} color={theme.accentText} />
            </TouchableOpacity>
            {open ? <Text style={[styles.faqA, { color: colors.muted }]}>{faq.answer}</Text> : null}
          </View>
        );
      })}
    </>
  );
});

/**
 * Support for this service from the dashboard-approved contact (service → category →
 * default). With nothing approved the card offers the in-app help request instead of
 * an unverified number; it never claims the team is online.
 */
export const SupportCard = memo(function SupportCard({ serviceId, onHelp }: { serviceId: number; onHelp: () => void }) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  const support = useServiceSupport({ serviceId });
  const open = (url: string | null) => { if (url) Linking.openURL(url).catch(() => undefined); };
  const button = [styles.supportBtn, { backgroundColor: theme.button }];
  return (
    <View style={[styles.card, { backgroundColor: theme.highlight, borderColor: theme.border }]}>
      <View style={styles.supportTop}>
        <View style={[styles.supportIcon, { backgroundColor: theme.iconBg }]}>
          <MaterialCommunityIcons name="headset" size={22} color={theme.primary} />
        </View>
        <View style={styles.supportCopy}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{support?.heading ?? 'Need Assistance?'}</Text>
          <Text style={[styles.supportText, { color: colors.muted }]}>
            {support ? support.message ?? 'Talk to our team about this service.' : 'Send us your question and our team will get back to you.'}
          </Text>
          {support?.workingHours ? (
            <View style={styles.inlineRow}>
              <MaterialIcons name="schedule" size={13} color={colors.muted} />
              <Text style={[styles.inlineText, { color: colors.muted }]}>{support.workingHours}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.supportRow}>
        {support?.callUrl ? (
          <TouchableOpacity
            style={button}
            onPress={() => open(support.callUrl)}
            accessibilityRole="button"
            accessibilityLabel={support.callDisplay ? `Call us on ${support.callDisplay}` : 'Call us'}
          >
            <MaterialIcons name="call" size={16} color={theme.buttonText} />
            <Text style={[styles.supportBtnText, { color: theme.buttonText }]}>Call Us</Text>
          </TouchableOpacity>
        ) : null}
        {support?.whatsappUrl ? (
          <TouchableOpacity
            style={[styles.supportBtn, styles.whatsapp]}
            onPress={() => open(support.whatsappUrl)}
            accessibilityRole="button"
            accessibilityLabel="Chat with us on WhatsApp"
          >
            <MaterialCommunityIcons name="whatsapp" size={17} color="#FFFFFF" />
            <Text style={styles.supportBtnText}>WhatsApp</Text>
          </TouchableOpacity>
        ) : null}
        {support?.emailUrl && !(support.callUrl && support.whatsappUrl) ? (
          <TouchableOpacity
            style={button}
            onPress={() => open(support.emailUrl)}
            accessibilityRole="button"
            accessibilityLabel="Email us"
          >
            <MaterialIcons name="mail-outline" size={16} color={theme.buttonText} />
            <Text style={[styles.supportBtnText, { color: theme.buttonText }]}>Email</Text>
          </TouchableOpacity>
        ) : null}
        {!support ? (
          <TouchableOpacity
            style={button}
            onPress={onHelp}
            accessibilityRole="button"
            accessibilityLabel="Get help with this service"
          >
            <MaterialIcons name="support-agent" size={17} color={theme.buttonText} />
            <Text style={[styles.supportBtnText, { color: theme.buttonText }]}>Get Help</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
});

/* ── Sticky booking bar ───────────────────────────────────────────────── */

export const BookingBar = memo(function BookingBar({
  price, rpPrice = null, isEnquiryOnly, showAddToCart, addingToCart, onAddToCart, onBook, onEnquire, bottomOffset, onLayout, bookable = true,
}: {
  price: string | null;
  /** Conditional RP Price of the selected variant; always shown with its condition. */
  rpPrice?: string | null;
  /** customer_pricing.purchasable: false keeps the price visible but blocks booking. */
  bookable?: boolean;
  isEnquiryOnly: boolean;
  showAddToCart: boolean;
  addingToCart: boolean;
  onAddToCart: () => void;
  onBook: () => void;
  onEnquire: () => void;
  bottomOffset: number;
  onLayout?: (event: import('react-native').LayoutChangeEvent) => void;
}) {
  const { colors } = useServicesTheme();
  const theme = useCategoryTheme();
  // Out of the way while the enquiry form is being typed into.
  const footer = useKeyboardHiddenFooter();
  const enquiryLabels = useEnquiryLabels();
  return (
    <RNAnimated.View
      onLayout={onLayout}
      style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.divider, paddingBottom: 8 + bottomOffset, opacity: footer.opacity }, footer.hidden && styles.barHidden]}
    >
      {isEnquiryOnly ? (
        <>
          <View style={styles.barPrice}>
            <Text style={[styles.barEnquiryValue, { color: colors.text }]} numberOfLines={1}>{enquiryLabels.quoteOnRequest}</Text>
            <Text style={[styles.barPriceLabel, { color: colors.muted }]} numberOfLines={1}>{enquiryLabels.noUpfrontPayment}</Text>
          </View>
          <ServiceCardPressable containerStyle={styles.barAction} style={[styles.barPrimary, { backgroundColor: theme.button }]} onPress={onEnquire}>
            <View style={styles.barButtonContent}>
              <Text style={[styles.barPrimaryText, { color: theme.buttonText }]}>Enquire Now</Text>
            </View>
          </ServiceCardPressable>
        </>
      ) : (
        <>
          <View style={styles.barPrice}>
            <Text style={[styles.barPriceValue, { color: colors.text }]}>{price ?? '—'}</Text>
            {rpPrice ? (
              <Text
                style={styles.barRp}
                accessibilityLabel={`RP Price ${rpPrice} with eligible RP coin redemption`}
              >
                RP {rpPrice} <Text style={[styles.barRpCond, { color: colors.muted }]}>with eligible RP coins</Text>
              </Text>
            ) : (
              <Text style={[styles.barPriceLabel, { color: colors.muted }]}>Service price</Text>
            )}
          </View>
          {showAddToCart ? (
            <ServiceCardPressable
              style={[styles.barCart, { borderColor: theme.selectedBorder, backgroundColor: theme.selectedBg }, !bookable && styles.barDisabled]}
              onPress={onAddToCart}
              disabled={addingToCart || !bookable}
              accessibilityState={{ disabled: addingToCart || !bookable, busy: addingToCart }}
              accessibilityLabel="Add to cart"
            >
              {addingToCart ? <ActivityIndicator size="small" color={theme.primary} /> : <MaterialIcons name="add-shopping-cart" size={20} color={theme.accentText} />}
            </ServiceCardPressable>
          ) : null}
          <ServiceCardPressable
            containerStyle={styles.barAction}
            style={[styles.barPrimary, { backgroundColor: theme.button }, !bookable && styles.barDisabled]}
            onPress={onBook}
            disabled={!bookable}
            accessibilityState={{ disabled: !bookable }}
          >
            <View style={styles.barButtonContent}>
              <Text style={[styles.barPrimaryText, { color: theme.buttonText }]}>Book Now</Text>
            </View>
          </ServiceCardPressable>
        </>
      )}
    </RNAnimated.View>
  );
});

const styles = StyleSheet.create({
  barHidden: { display: 'none' },
  struck: { textDecorationLine: 'line-through' },
  // hero
  hero: {
    marginHorizontal: DETAILS_MARGIN, marginTop: 8, borderRadius: SERVICE_RADIUS.card, borderWidth: 1,
    padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  heroCopy: { flex: 1 },
  heroTitle: { fontSize: 19, lineHeight: 24, fontWeight: '800', letterSpacing: -0.2 },
  heroOverview: { fontSize: SERVICE_TYPE.body, lineHeight: 19, marginTop: 4 },
  moreLink: { fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, maxWidth: '100%' },
  chipText: { fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  heroArt: { width: 96, height: 96, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroImage: { width: 84, height: 84 },
  // variants
  block: { marginHorizontal: DETAILS_MARGIN, marginTop: 14, gap: 6 },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  blockTitle: { flex: 1, fontSize: 15.5, fontWeight: '700' },
  variantCards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantCardWrap: { flexGrow: 1, flexBasis: 132 },
  variantCard: {
    flexGrow: 1, minHeight: 64, borderWidth: 1.5, borderRadius: SERVICE_RADIUS.small, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 8, gap: 3,
  },
  variantCardRadio: { marginBottom: 1 },
  variantCardLabel: { fontSize: 13, lineHeight: 17, fontWeight: '700' },
  variantCardPrice: { fontSize: 14.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  variantCardMrp: { fontSize: 11.5, fontWeight: '500' },
  variant: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1.5, borderRadius: SERVICE_RADIUS.small,
    paddingHorizontal: 10, paddingVertical: 8,
  },
  variantBody: { flex: 1 },
  variantLabel: { fontSize: 14, fontWeight: '600' },
  variantPlan: { fontSize: 12, marginTop: 1 },
  variantPrice: { fontSize: 14, fontWeight: '700', maxWidth: '42%' },
  toggle: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, minHeight: 36 },
  toggleText: { fontSize: 13, fontWeight: '700' },
  // summary
  summary: { marginHorizontal: DETAILS_MARGIN, marginTop: 10, borderRadius: SERVICE_RADIUS.card, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 2 },
  priceAmount: { fontSize: 22, fontWeight: '800' },
  priceRegular: { fontSize: 14, textDecorationLine: 'line-through' },
  priceEnquiry: { fontSize: 17, fontWeight: '700' },
  priceDesc: { fontSize: 13.5, lineHeight: 19, marginTop: 8 },
  priceNote: { flex: 1, fontSize: 11.5, lineHeight: 15 },
  inlineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8 },
  inlineText: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  // sections
  card: { marginHorizontal: DETAILS_MARGIN, marginTop: 10, borderRadius: SERVICE_RADIUS.card, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  sectionTitle: { flex: 1, fontSize: 15.5, fontWeight: '700' },
  sectionBody: { marginTop: 6 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: SERVICE_TYPE.badge, fontWeight: '700' },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 7 },
  checkDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  checkText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  docIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  docBody: { flex: 1 },
  docName: { fontSize: 13.5, fontWeight: '600' },
  docNote: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  docTag: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 2 },
  docTagText: { fontSize: 11, fontWeight: '700' },
  docFoot: { flex: 1, fontSize: 12, lineHeight: 16 },
  stepRow: { flexDirection: 'row', gap: 10 },
  stepRail: { alignItems: 'center', width: 22 },
  stepDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stepNumber: { fontSize: 11.5, fontWeight: '800' },
  stepLine: { width: 2, flex: 1, marginVertical: 2 },
  stepBody: { flex: 1, paddingBottom: 12 },
  stepBodyLast: { paddingBottom: 2 },
  stepTitle: { fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  stepDetail: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  infoBlock: { marginTop: 2, marginBottom: 6 },
  infoTitle: { fontSize: 13.5, fontWeight: '700', marginBottom: 3 },
  infoPoint: { fontSize: 13, lineHeight: 19 },
  faq: { paddingVertical: 1 },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  faqQ: { flex: 1, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  faqA: { fontSize: 13, lineHeight: 19, paddingBottom: 10 },
  // support
  supportTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  supportIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  supportCopy: { flex: 1 },
  supportText: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  supportRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  supportBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: SERVICE_RADIUS.button },
  whatsapp: { backgroundColor: '#1A8D4C' },
  supportBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  // bar
  barRp: { color: RP_PRICE_COLOR, fontSize: 11.5, fontWeight: '800', marginTop: 1 },
  barRpCond: { fontSize: 10.5, fontWeight: '500' },
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: DETAILS_MARGIN, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth,
  },
  barPrice: { flex: 1 },
  barPriceLabel: { fontSize: 11.5, marginTop: 1 },
  barPriceValue: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  barEnquiryValue: { fontSize: 16, lineHeight: 21, fontWeight: '800' },
  barCart: { width: 48, height: 48, borderRadius: SERVICE_RADIUS.button, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  barPrimary: { minHeight: 48, borderRadius: SERVICE_RADIUS.button, alignItems: 'stretch', justifyContent: 'center' },
  barButtonContent: { minHeight: 48, paddingHorizontal: 20, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  barAction: { maxWidth: '48%', flexShrink: 1 },
  barDisabled: { opacity: 0.45 },
  barPrimaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
