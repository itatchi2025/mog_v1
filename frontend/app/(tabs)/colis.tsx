import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet, RefreshControl, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Search, Package, Plus } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import ColisCard from '../../src/components/ColisCard';
import SkeletonCard from '../../src/components/SkeletonCard';
import { useColisStore } from '../../src/store/colisStore';
import { colors, fonts, radii, shadow, spacing } from '../../src/constants/theme';

const FILTERS: { key: string; statuses: string[] }[] = [
  { key: 'all', statuses: [] },
  { key: 'pending_reception', statuses: ['pending_reception'] },
  { key: 'received', statuses: ['received'] },
  { key: 'grouped', statuses: ['grouped', 'quoted'] },
  { key: 'in_transit', statuses: ['in_transit', 'loading', 'departed'] },
  { key: 'arrived', statuses: ['arrived'] },
  { key: 'delivered', statuses: ['delivered'] },
];

export default function ColisListScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colis, fetchColis, loading } = useColisStore();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { fetchColis(); }, [fetchColis]);

  const filtered = useMemo(() => {
    let list = colis;
    const f = FILTERS.find((x) => x.key === filter);
    if (f && f.statuses.length) list = list.filter((c) => f.statuses.includes(c.status));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.tracking_number.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.supplier_name.toLowerCase().includes(q)
      );
    }
    return list;
  }, [colis, filter, search]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchColis();
    setRefreshing(false);
  }, [fetchColis]);

  return (
    <SafeAreaView style={styles.container} edges={['top']} testID="colis-screen">
      <View style={styles.header}>
        <Text style={styles.title}>{t('package.title')}</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => { Haptics.selectionAsync(); router.push('/colis/nouveau'); }}
          testID="colis-add"
        >
          <Plus size={20} color="#fff" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.search}
          placeholder={t('package.search_placeholder')}
          placeholderTextColor={colors.textSecondary}
          value={search}
          onChangeText={setSearch}
          testID="colis-search"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              onPress={() => { Haptics.selectionAsync(); setFilter(f.key); }}
              style={[styles.chip, active && styles.chipActive]}
              testID={`filter-${f.key}`}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f.key === 'all' ? t('package.all') : t(`status.${f.key}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading && filtered.length === 0 ? (
        <View style={styles.list}>
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </View>
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ColisCard item={item} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Package size={64} color={colors.textSecondary} strokeWidth={1.2} />
              <Text style={styles.emptyTitle}>{t('package.no_packages')}</Text>
              <Text style={styles.emptySub}>{t('package.no_packages_sub')}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg, paddingBottom: spacing.md },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, fontFamily: fonts.heading },
  addBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadow.card },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: '#fff',
    marginHorizontal: spacing.lg, paddingHorizontal: spacing.md, height: 46, borderRadius: radii.input, ...shadow.card,
  },
  search: { flex: 1, fontSize: 15, color: colors.text },
  chips: { gap: 8, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  list: { padding: spacing.lg, paddingTop: 0, paddingBottom: 40 },
  empty: { padding: spacing.xxl, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 12 },
  emptySub: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
});
