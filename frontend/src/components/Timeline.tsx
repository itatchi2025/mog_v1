import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react-native';
import { colors, fonts, spacing } from '../constants/theme';
import type { TimelineStep } from '../types';

export default function Timeline({ steps }: { steps: TimelineStep[] }) {
  const { t } = useTranslation();
  return (
    <View style={styles.wrap} testID="timeline">
      {steps.map((s, idx) => {
        const isDone = s.status === 'done';
        const isCurrent = s.status === 'current';
        const isLast = idx === steps.length - 1;
        return (
          <View key={s.step} style={styles.row}>
            <View style={styles.left}>
              <View
                style={[
                  styles.node,
                  isDone && styles.nodeDone,
                  isCurrent && styles.nodeCurrent,
                ]}
              >
                {isDone && <Check size={10} color="#fff" strokeWidth={3} />}
              </View>
              {!isLast && (
                <View style={[styles.line, (isDone || isCurrent) && styles.lineDone]} />
              )}
            </View>
            <View style={styles.content}>
              <Text style={[styles.label, (isDone || isCurrent) && styles.labelActive]}>
                {t(`steps.${s.step}`)}
              </Text>
              {s.completed_at && (isDone || isCurrent) && (
                <Text style={styles.date}>
                  {new Date(s.completed_at).toLocaleDateString()}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    minHeight: 48,
  },
  left: {
    width: 28,
    alignItems: 'center',
  },
  node: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#D1D5DB',
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  nodeDone: {
    backgroundColor: colors.success,
  },
  nodeCurrent: {
    backgroundColor: colors.primary,
  },
  line: {
    position: 'absolute',
    top: 18,
    bottom: -8,
    left: 13,
    width: 2,
    backgroundColor: '#E5E7EB',
  },
  lineDone: {
    backgroundColor: colors.primary,
  },
  content: {
    flex: 1,
    paddingLeft: spacing.md,
    paddingBottom: spacing.md,
  },
  label: {
    fontSize: 14,
    color: colors.textSecondary,
    fontFamily: fonts.body,
  },
  labelActive: {
    color: colors.text,
    fontWeight: '600',
  },
  date: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
});
