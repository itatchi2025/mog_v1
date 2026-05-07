import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Plane, Ship, Calendar, MapPin } from 'lucide-react-native';
import StatusBadge from '../../src/components/StatusBadge';
import { useColisStore } from '../../src/store/colisStore';
import { colors, fonts, radii, shadow, spacing } from '../../src/constants/theme';

export default function ExpeditionsScreen() {
  const { t } = useTranslation();
  const { groupages, colis, fetchGroupages } = useColisStore();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { fetchGroupages(); }, [fetchGroupages]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchGroupages();
    setRefreshing(false);
  }, [fetchGroupages]);

  return (
    <SafeAreaView style={styles.container} edges={['top']} testID="expeditions-screen">
      <View style={styles.header}>
        <Text style={styles.title}>{t('shipment.title')}</Text>
      </View>
      <FlatList
        contentContainerStyle={styles.list}
        data={groupages}
        keyExtractor={(g) => g.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        renderItem={({ item }) => {
          const Icon = item.mode === 'air' ? Plane : Ship;
          const count = colis.filter((c) => c.groupage_id === item.id).length;
          const stages = ['loading', 'departed', 'in_transit', 'arrived'];
          const idx = stages.indexOf(item.status);
          return (
            <View style={styles.card} testID={`groupage-${item.id}`}>
              <View style={styles.cardHeader}>
                <View style={styles.iconWrap}>
                  <Icon size={22} color={colors.primary} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.containerNum}>{item.container_number}</Text>
                  <Text style={styles.mode}>{t(`transport.${item.mode}`)}</Text>
                </View>
                <StatusBadge status={item.status as any} small />
              </View>

              <View style={styles.row}>
                <MapPin size={14} color={colors.textSecondary} />
                <Text style={styles.rowText}>
                  {item.origin_port} → {item.destination_port}
                </Text>
              </View>
              <View style={styles.row}>
                <Calendar size={14} color={colors.textSecondary} />
                <Text style={styles.rowText}>
                  {t('shipment.departure')}: {new Date(item.departure_date).toLocaleDateString()}
                </Text>
              </View>
              <View style={styles.row}>
                <Calendar size={14} color={colors.textSecondary} />
                <Text style={styles.rowText}>
                  {t('shipment.eta')}: {new Date(item.estimated_arrival).toLocaleDateString()}
                </Text>
              </View>

              <Text style={styles.count}>{t('shipment.packages_count', { count })}</Text>

              <View style={styles.progressBar}>
                {stages.map((_, i) => (
                  <View key={i} style={[styles.segment, i <= idx && styles.segmentActive]} />
                ))}
              </View>
              <View style={styles.progressLabels}>
                {stages.map((s, i) => (
                  <Text key={s} style={[styles.progressLabel, i <= idx && styles.progressLabelActive]} numberOfLines={1}>
                    {t(`steps.${s}`)}
                  </Text>
                ))}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ship size={56} color={colors.textSecondary} strokeWidth={1.2} />
            <Text style={styles.emptyText}>{t('shipment.no_shipments')}</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.lg, paddingBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, fontFamily: fonts.heading },
  list: { padding: spacing.lg, paddingTop: 0, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: radii.card, padding: spacing.lg, marginBottom: spacing.md, ...shadow.card },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  iconWrap: { width: 44, height: 44, borderRadius: radii.input, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  containerNum: { fontFamily: fonts.mono, fontSize: 14, fontWeight: '700', color: colors.primary },
  mode: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 6 },
  rowText: { color: colors.text, fontSize: 13 },
  count: { color: colors.secondary, fontWeight: '600', marginTop: spacing.sm, fontSize: 13 },
  progressBar: { flexDirection: 'row', gap: 4, marginTop: spacing.md },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E5E7EB' },
  segmentActive: { backgroundColor: colors.primary },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  progressLabel: { fontSize: 10, color: colors.textSecondary, flex: 1, textAlign: 'center' },
  progressLabelActive: { color: colors.primary, fontWeight: '700' },
  empty: { padding: spacing.xxl, alignItems: 'center', gap: 12 },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
});
