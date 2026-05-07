import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, radii, shadow, fonts, spacing } from '../constants/theme';

interface Props {
  label: string;
  count: number;
  icon: React.ReactNode;
  color: string;
  testID?: string;
}

export default function KPICard({ label, count, icon, color, testID }: Props) {
  return (
    <View style={[styles.card, { borderLeftColor: color }]} testID={testID}>
      <View style={[styles.iconWrap, { backgroundColor: `${color}1A` }]}>{icon}</View>
      <Text style={styles.count}>{count}</Text>
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    padding: spacing.md,
    width: 140,
    minHeight: 120,
    borderLeftWidth: 4,
    ...shadow.card,
    justifyContent: 'space-between',
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    fontFamily: fonts.heading,
    marginTop: 4,
  },
  label: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
