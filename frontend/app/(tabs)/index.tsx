import React, { useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Bell, Package, Warehouse, Truck, CheckCircle2, Plus, Plane, Ship } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import KPICard from '../../src/components/KPICard';
import ColisCard from '../../src/components/ColisCard';
import SkeletonCard from '../../src/components/SkeletonCard';
import { useAuthStore } from '../../src/store/authStore';
import { useColisStore } from '../../src/store/colisStore';
import { colors, fonts, radii, shadow, spacing } from '../../src/constants/theme';

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { colis, kpi, fetchAll, loading, groupages, unreadCount } = useColisStore();
  const [refreshing, setRefreshing] = React.useState(false);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchAll();
    setRefreshing(false);
  }, [fetchAll]);

  const recent = colis.slice(0, 3);
  const sea = groupages.find((g) => g.mode === 'sea');
  const air = groupages.find((g) => g.mode === 'air');
  const unread = unreadCount();

  const onShip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/colis/nouveau');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']} testID="home-screen">
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>{t('home.greeting')}, 👋</Text>
            <Text style={styles.userName}>{user?.full_name?.split(' ')[0] || ''}</Text>
          </View>
          <TouchableOpacity
            style={styles.bellWrap}
            onPress={() => router.push('/notifications')}
            testID="home-bell"
          >
            <Bell size={22} color={colors.text} strokeWidth={2} />
            {unread > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpis}>
          <KPICard testID="kpi-pending" label={t('home.pending')} count={kpi.pending} color="#6B7280" icon={<Package size={20} color="#6B7280" />} />
          <KPICard testID="kpi-warehouse" label={t('home.warehouse')} count={kpi.warehouse} color="#C2410C" icon={<Warehouse size={20} color="#C2410C" />} />
          <KPICard testID="kpi-transit" label={t('home.transit')} count={kpi.transit} color={colors.primary} icon={<Truck size={20} color={colors.primary} />} />
          <KPICard testID="kpi-delivered" label={t('home.delivered')} count={kpi.delivered} color={colors.success} icon={<CheckCircle2 size={20} color={colors.success} />} />
        </ScrollView>

        <TouchableOpacity style={styles.cta} onPress={onShip} testID="home-cta-ship">
          <Plus size={20} color="#fff" strokeWidth={2.5} />
          <Text style={styles.ctaText}>{t('home.ship_package')}</Text>
        </TouchableOpacity>

        {(sea || air) && (
          <View style={styles.banners}>
            {sea && (
              <View style={[styles.banner, { borderLeftColor: colors.secondary }]}>
                <Ship size={20} color={colors.secondary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerLabel}>{t('home.next_sea')}</Text>
                  <Text style={styles.bannerValue}>{new Date(sea.departure_date).toLocaleDateString()}</Text>
                </View>
              </View>
            )}
            {air && (
              <View style={[styles.banner, { borderLeftColor: colors.accent }]}>
                <Plane size={20} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerLabel}>{t('home.next_air')}</Text>
                  <Text style={styles.bannerValue}>{new Date(air.departure_date).toLocaleDateString()}</Text>
                </View>
              </View>
            )}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('home.recent_activity')}</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/colis')}>
            <Text style={styles.seeAll}>{t('home.see_all')}</Text>
          </TouchableOpacity>
        </View>

        {loading && colis.length === 0 ? (
          <>
            <SkeletonCard /><SkeletonCard /><SkeletonCard />
          </>
        ) : recent.length === 0 ? (
          <View style={styles.empty}>
            <Package size={48} color={colors.textSecondary} strokeWidth={1.4} />
            <Text style={styles.emptyText}>{t('home.no_recent')}</Text>
          </View>
        ) : (
          recent.map((c) => <ColisCard key={c.id} item={c} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  greeting: { fontSize: 14, color: colors.textSecondary },
  userName: { fontSize: 24, fontWeight: '800', color: colors.text, fontFamily: fonts.heading },
  bellWrap: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', ...shadow.card,
  },
  badge: {
    position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  kpis: { flexDirection: 'row', gap: spacing.md, paddingRight: spacing.lg, marginBottom: spacing.lg },
  cta: {
    backgroundColor: colors.accent, borderRadius: radii.button, paddingVertical: 16, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: spacing.lg,
    ...shadow.floating,
  },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  banners: { gap: spacing.sm, marginBottom: spacing.lg },
  banner: {
    backgroundColor: '#fff', borderRadius: radii.card, padding: spacing.md, flexDirection: 'row', alignItems: 'center',
    gap: spacing.md, borderLeftWidth: 4, ...shadow.card,
  },
  bannerLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  bannerValue: { fontSize: 14, color: colors.text, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md, marginTop: spacing.sm },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, fontFamily: fonts.heading },
  seeAll: { color: colors.secondary, fontWeight: '600', fontSize: 13 },
  empty: { padding: spacing.xl, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
});
