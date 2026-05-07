import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight, LogOut, MapPin, Globe, Bell, FileText, HelpCircle, Edit3, User as UserIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import LanguageSelector from '../../src/components/LanguageSelector';
import { useAuthStore } from '../../src/store/authStore';
import { colors, fonts, radii, shadow, spacing } from '../../src/constants/theme';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [notif, setNotif] = useState({ received: true, quoted: true, departed: true, delivered: true });

  const onLogout = () => {
    Alert.alert(t('profile.logout'), t('profile.logout_confirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.confirm'),
        style: 'destructive',
        onPress: async () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          await logout();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  if (!user) return null;

  return (
    <SafeAreaView style={styles.container} edges={['top']} testID="profile-screen">
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>{t('profile.title')}</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <UserIcon size={32} color="#fff" />
          </View>
          <Text style={styles.name}>{user.full_name}</Text>
          <Text style={styles.email}>{user.email}</Text>
          <Text style={styles.phone}>{user.phone}</Text>
          <View style={styles.codeChip}>
            <Text style={styles.codeLabel}>{t('profile.client_code')}</Text>
            <Text style={styles.codeValue}>{user.client_code}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('profile.language')}</Text>
          <View style={styles.langWrap}>
            <Globe size={18} color={colors.primary} />
            <LanguageSelector />
          </View>
        </View>

        <Section title={t('profile.notifications_prefs')}>
          {(['received', 'quoted', 'departed', 'delivered'] as const).map((k) => (
            <View key={k} style={styles.row} testID={`notif-${k}`}>
              <View style={styles.rowLeft}>
                <Bell size={18} color={colors.textSecondary} />
                <Text style={styles.rowText}>{t(`status.${k}`)}</Text>
              </View>
              <Switch
                value={notif[k]}
                onValueChange={(v) => setNotif({ ...notif, [k]: v })}
                trackColor={{ true: colors.primary, false: '#D1D5DB' }}
                thumbColor="#fff"
              />
            </View>
          ))}
        </Section>

        <Section title={t('profile.default_address')}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <MapPin size={18} color={colors.textSecondary} />
              <Text style={styles.rowText} numberOfLines={2}>{user.default_delivery_address || '—'}</Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </View>
        </Section>

        <View style={styles.section}>
          <ItemRow
            testID="profile-edit"
            icon={<Edit3 size={18} color={colors.textSecondary} />}
            label={t('profile.edit')}
            onPress={() => { Haptics.selectionAsync(); router.push('/profile/edit'); }}
          />
          <ItemRow
            testID="profile-docs"
            icon={<FileText size={18} color={colors.textSecondary} />}
            label={t('profile.my_documents')}
            onPress={() => Haptics.selectionAsync()}
          />
          <ItemRow
            testID="profile-faq"
            icon={<HelpCircle size={18} color={colors.textSecondary} />}
            label={t('profile.support')}
            onPress={() => { Haptics.selectionAsync(); router.push('/profile/faq'); }}
          />
        </View>

        <TouchableOpacity style={styles.logout} onPress={onLogout} testID="profile-logout">
          <LogOut size={18} color={colors.danger} />
          <Text style={styles.logoutText}>{t('profile.logout')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function ItemRow({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <TouchableOpacity style={styles.row}>
      <View style={styles.rowLeft}>{icon}<Text style={styles.rowText}>{label}</Text></View>
      <ChevronRight size={18} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, fontFamily: fonts.heading, marginBottom: spacing.lg },
  profileCard: { backgroundColor: '#fff', borderRadius: radii.card, padding: spacing.lg, alignItems: 'center', ...shadow.card, marginBottom: spacing.lg },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  email: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  phone: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  codeChip: { flexDirection: 'row', backgroundColor: colors.background, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, marginTop: spacing.md, gap: 6 },
  codeLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  codeValue: { color: colors.primary, fontSize: 11, fontWeight: '800', fontFamily: fonts.mono },
  section: { marginBottom: spacing.lg },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { backgroundColor: '#fff', borderRadius: radii.card, ...shadow.card, overflow: 'hidden' },
  langWrap: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: spacing.md, borderRadius: radii.card, ...shadow.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowText: { color: colors.text, fontSize: 14, flex: 1 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: spacing.md, backgroundColor: colors.dangerBg, borderRadius: radii.card, marginTop: spacing.md },
  logoutText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
});
