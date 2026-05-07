import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Copy, Plane, Ship, FileText, Receipt, MessageCircle, Box, Container } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import StatusBadge from '../../src/components/StatusBadge';
import Timeline from '../../src/components/Timeline';
import PhotoCarousel from '../../src/components/PhotoCarousel';
import { colisApi } from '../../src/api/colis';
import type { Colis } from '../../src/types';
import { colors, fonts, radii, shadow, spacing } from '../../src/constants/theme';

const PLACEHOLDER = 'https://images.pexels.com/photos/5860937/pexels-photo-5860937.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940';

export default function ColisDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [colis, setColis] = useState<Colis | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!id) return;
      try {
        const c = await colisApi.get(id);
        setColis(c);
      } catch {}
      setLoading(false);
    })();
  }, [id]);

  const onCopyTracking = async () => {
    if (!colis) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await Clipboard.setStringAsync(colis.tracking_number);
    Toast.show({ type: 'success', text1: t('package.copied') });
  };

  const onDownloadPdf = async (kind: 'quote' | 'invoice') => {
    if (!colis) return;
    Haptics.selectionAsync();
    const html = `
      <html><body style="font-family: -apple-system, sans-serif; padding: 32px; color: #1A1A1A;">
        <h1 style="color: #1B3A6B;">${kind === 'quote' ? 'Devis / Quote' : 'Facture / Invoice'}</h1>
        <p style="font-family: monospace; font-size: 16px; color: #1B3A6B;">${colis.tracking_number}</p>
        <hr/>
        <p><strong>Description:</strong> ${colis.description}</p>
        <p><strong>Supplier:</strong> ${colis.supplier_name} (${colis.platform})</p>
        <p><strong>Weight:</strong> ${colis.weight_real} kg / Volumetric: ${colis.weight_volumetric} kg</p>
        <p><strong>Dimensions:</strong> ${colis.dimensions.l} × ${colis.dimensions.w} × ${colis.dimensions.h} cm</p>
        <p><strong>Declared Value:</strong> ${colis.declared_value} ${colis.currency}</p>
        <p><strong>Transport:</strong> ${colis.transport_mode === 'air' ? 'Air' : 'Sea'}</p>
        <p><strong>Status:</strong> ${colis.status}</p>
        <p style="margin-top:48px;color:#6B7280;font-size:12px;">CargoLine — China to Cameroon Groupage</p>
      </body></html>
    `;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      }
    } catch (e: any) {
      Toast.show({ type: 'error', text1: e?.message || 'PDF error' });
    }
  };

  if (loading) {
    return (
      <View style={styles.loaderWrap}><ActivityIndicator color={colors.primary} /></View>
    );
  }
  if (!colis) {
    return (
      <View style={styles.loaderWrap}><Text>—</Text></View>
    );
  }

  const Icon = colis.transport_mode === 'air' ? Plane : Ship;

  return (
    <SafeAreaView style={styles.container} edges={['top']} testID="colis-detail-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="detail-back"><ChevronLeft size={26} color={colors.text} /></TouchableOpacity>
        <Text style={styles.headerTitle}>{t('package.title')}</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <PhotoCarousel photos={colis.photos} fallbackUrl={PLACEHOLDER} />

        <View style={[styles.card, { marginTop: spacing.lg }]}>
          <View style={styles.trackRow}>
            <Text style={styles.tracking} selectable testID="detail-tracking">{colis.tracking_number}</Text>
            <TouchableOpacity onPress={onCopyTracking} onLongPress={onCopyTracking} style={styles.copyBtn} testID="detail-copy">
              <Copy size={16} color={colors.primary} />
            </TouchableOpacity>
          </View>
          <View style={styles.titleRow}>
            <Text style={styles.desc}>{colis.description}</Text>
            <Icon size={20} color={colors.textSecondary} />
          </View>
          <StatusBadge status={colis.status} />
        </View>

        <View style={styles.grid}>
          <Info label={t('package.weight_real')} value={`${colis.weight_real} kg`} />
          <Info label={t('package.weight_vol')} value={`${colis.weight_volumetric} kg`} />
          <Info label={t('package.dimensions')} value={`${colis.dimensions.l}×${colis.dimensions.w}×${colis.dimensions.h}`} />
          <Info label={t('package.category')} value={t(`categories.${colis.category}`)} />
          <Info label={t('package.supplier')} value={colis.supplier_name} />
          <Info label={t('package.platform')} value={colis.platform} />
          <Info label={t('package.declared_value')} value={`${colis.declared_value} ${colis.currency}`} />
          <Info label={t('form.insurance')} value={colis.insurance_enabled ? t('common.yes') : t('common.no')} />
        </View>

        {colis.container_number && (
          <View style={styles.containerCard}>
            <Container size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cLabel}>{t('package.container')}</Text>
              <Text style={styles.cValue}>{colis.container_number}</Text>
              {colis.estimated_arrival && (
                <Text style={styles.cEta}>{t('package.eta')}: {new Date(colis.estimated_arrival).toLocaleDateString()}</Text>
              )}
            </View>
          </View>
        )}

        <Text style={styles.sectionTitle}>{t('package.timeline')}</Text>
        <View style={styles.card}>
          <Timeline steps={colis.timeline} />
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => onDownloadPdf('quote')} testID="detail-pdf-quote">
            <FileText size={18} color={colors.primary} />
            <Text style={styles.actionText}>{t('package.download_quote')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => onDownloadPdf('invoice')} testID="detail-pdf-invoice">
            <Receipt size={18} color={colors.primary} />
            <Text style={styles.actionText}>{t('package.download_invoice')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.support]} onPress={() => Alert.alert(t('package.contact_support'), 'WhatsApp: +237 6XX XXX XXX')} testID="detail-support">
            <MessageCircle size={18} color="#fff" />
            <Text style={[styles.actionText, { color: '#fff' }]}>{t('package.contact_support')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoBox}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  scroll: { padding: spacing.lg, paddingTop: 0, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: radii.card, padding: spacing.lg, ...shadow.card },
  trackRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  tracking: { fontFamily: fonts.mono, fontSize: 16, fontWeight: '700', color: colors.primary, letterSpacing: 0.5 },
  copyBtn: { padding: 6, backgroundColor: colors.background, borderRadius: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  desc: { fontSize: 16, fontWeight: '700', color: colors.text, flex: 1, marginRight: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  infoBox: { backgroundColor: '#fff', borderRadius: radii.card, padding: spacing.md, width: '48.5%', ...shadow.card },
  infoLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: '600', textTransform: 'uppercase' },
  infoValue: { fontSize: 14, color: colors.text, fontWeight: '700', marginTop: 4 },
  containerCard: { backgroundColor: '#fff', borderRadius: radii.card, padding: spacing.lg, marginTop: spacing.md, flexDirection: 'row', gap: spacing.md, ...shadow.card, alignItems: 'center', borderLeftWidth: 4, borderLeftColor: colors.primary },
  cLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  cValue: { color: colors.primary, fontFamily: fonts.mono, fontWeight: '700', fontSize: 14, marginTop: 2 },
  cEta: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff', paddingVertical: 14, borderRadius: radii.button, ...shadow.card },
  actionText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  support: { backgroundColor: colors.success },
});
