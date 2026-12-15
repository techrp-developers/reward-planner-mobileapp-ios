import { useTranslation } from 'react-i18next';
import React, { useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    Image,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    ActivityIndicator,
    Dimensions,
    Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import RenderHtml from 'react-native-render-html';
import { getSectionContent, type MFArticleDetails } from '../../api/MutualFundAPI';
import type { HomeStackParamList } from '../../navigation/type';
import { useServicesTheme } from '../../utils/useServicesTheme';
import { RetryState } from './UIComponents';

const { width } = Dimensions.get('window');

type ArticleDetailsRouteProp = RouteProp<HomeStackParamList, 'ArticleDetails'>;

function ArticleDetails() {
    const route = useRoute<ArticleDetailsRouteProp>();
    const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
    const { t: translateUi } = useTranslation('common');
    const servicesTheme = useServicesTheme();
    const { bottom } = useSafeAreaInsets();
    const { articleId, sectionId } = route.params;

    const [article, setArticle] = useState<MFArticleDetails | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setFailed(false);
        getSectionContent(sectionId)
            .then(content => {
                if (active) setArticle(content.articles.find(a => a.id === articleId) ?? null);
            })
            .catch(() => {
                if (active) setFailed(true);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [articleId, sectionId, reloadKey]);

    const themedHtmlStyles = useMemo(() => ({
        h2: { ...htmlTagStyles.h2, color: servicesTheme.colors.textStrong },
        h3: { ...htmlTagStyles.h3, color: servicesTheme.colors.text },
        p: { ...htmlTagStyles.p, color: servicesTheme.colors.muted },
        li: { ...htmlTagStyles.li, color: servicesTheme.colors.muted },
        strong: { ...htmlTagStyles.strong, color: servicesTheme.colors.textStrong },
        em: { ...htmlTagStyles.em, color: servicesTheme.colors.subtle },
    }), [servicesTheme.colors.muted, servicesTheme.colors.subtle, servicesTheme.colors.text, servicesTheme.colors.textStrong]);

    return (
        <SafeAreaView style={[styles.safe, { backgroundColor: servicesTheme.colors.background }]} edges={['top']}>
            <StatusBar barStyle={servicesTheme.isDark ? "light-content" : "dark-content"} backgroundColor={servicesTheme.colors.surface} />

            <View style={[styles.header, { backgroundColor: servicesTheme.colors.surface, borderBottomColor: servicesTheme.colors.divider, shadowColor: servicesTheme.colors.shadow }]}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={[styles.backBtn, { backgroundColor: servicesTheme.colors.surfaceAlt }]}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                    <Text style={[styles.backIcon, { color: servicesTheme.colors.text }]}>‹</Text>
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: servicesTheme.colors.textStrong }]} numberOfLines={1}>
                    {article ? article.title : 'Article'}
                </Text>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={servicesTheme.colors.primary} />
                </View>
            ) : failed ? (
                <View style={styles.errorWrap}>
                    <RetryState
                        message={translateUi('common:errors.network')}
                        retryLabel={translateUi('common:actions.retry')}
                        onRetry={() => setReloadKey(key => key + 1)}
                    />
                </View>
            ) : !article ? (
                <View style={styles.center}>
                    <Text style={[styles.errorText, { color: servicesTheme.colors.muted }]}>Article not found.</Text>
                </View>
            ) : (
                <ScrollView
                    contentContainerStyle={{ paddingBottom: bottom + 24 }}
                    showsVerticalScrollIndicator={false}
                >
                    <Image
                        source={{ uri: article.banner_image }}
                        style={[styles.banner, { backgroundColor: servicesTheme.colors.surfaceAlt }]}
                        resizeMode="contain"
                    />

                    <View style={styles.content}>
                        <Text style={[styles.title, { color: servicesTheme.colors.textStrong }]}>{article.title}</Text>
                        <Text style={[styles.shortDesc, { color: servicesTheme.colors.muted }]}>{article.short_description}</Text>
                        <View style={[styles.divider, { backgroundColor: servicesTheme.colors.divider }]} />

                        <RenderHtml
                            contentWidth={width - 32}
                            source={{ html: article.article_content }}
                            tagsStyles={themedHtmlStyles}
                            renderersProps={{
                                img: { enableExperimentalPercentWidth: true },
                            }}
                        />

                        {!!article.cta_text && (
                            <View style={[styles.ctaNote, { backgroundColor: servicesTheme.colors.surfaceAlt, borderColor: servicesTheme.colors.border }]}>
                                <Text style={[styles.ctaText, { color: servicesTheme.colors.primary }]}>{article.cta_text}</Text>
                            </View>
                        )}
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

export default ArticleDetails;

const htmlTagStyles = {
    h2: {
        fontSize: 16,
        fontWeight: '700' as const,
        color: '#1F2937',
        marginTop: 20,
        marginBottom: 8,
    },
    h3: {
        fontSize: 14,
        fontWeight: '700' as const,
        color: '#374151',
        marginTop: 14,
        marginBottom: 6,
    },
    p: {
        fontSize: 14,
        color: '#4B5563',
        lineHeight: 22,
        marginBottom: 10,
    },
    li: {
        fontSize: 14,
        color: '#4B5563',
        lineHeight: 22,
    },
    strong: {
        fontWeight: '700' as const,
        color: '#1F2937',
    },
    em: {
        fontSize: 12,
        color: '#9CA3AF',
    },
};

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F0F0F0',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.06,
                shadowRadius: 4,
            },
            android: { elevation: 2 },
        }),
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F5F5F5',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    backIcon: {
        fontSize: 26,
        color: '#1F2937',
        lineHeight: 30,
        marginTop: -2,
    },
    headerTitle: {
        flex: 1,
        fontSize: 15,
        fontWeight: '700',
        color: '#1F2937',
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    errorText: {
        fontSize: 14,
        color: '#6B7280',
    },
    errorWrap: {
        padding: 16,
    },
    // CMS banners are 16:9; a flexible frame avoids grey letterbox bands.
    banner: {
        width: '100%',
        aspectRatio: 16 / 9,
    },
    content: {
        padding: 16,
    },
    title: {
        fontSize: 19,
        fontWeight: '800',
        color: '#111827',
        lineHeight: 26,
        marginBottom: 10,
    },
    shortDesc: {
        fontSize: 14,
        color: '#6B7280',
        lineHeight: 21,
        marginBottom: 14,
    },
    divider: {
        height: 1,
        backgroundColor: '#F0F0F0',
        marginBottom: 16,
    },
    // cta_text has no destination in the API, so it is shown as a note, not a button.
    ctaNote: {
        marginTop: 16,
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    ctaText: {
        fontSize: 15,
        lineHeight: 20,
        fontWeight: '700',
        textAlign: 'center',
    },
});
