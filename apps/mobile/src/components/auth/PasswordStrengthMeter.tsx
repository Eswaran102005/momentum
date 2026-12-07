import { RADII, SPACING, TYPOGRAPHY, type PasswordStrengthResult } from '@momentum/shared';
import { Check, Circle } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface PasswordStrengthMeterProps {
  strength: PasswordStrengthResult;
  visible: boolean;
}

export function PasswordStrengthMeter({ strength, visible }: PasswordStrengthMeterProps) {
  const { theme } = useTheme();
  if (!visible) return null;

  const activeColor =
    strength.score <= 1
      ? theme.colors.danger
      : strength.score === 2
        ? theme.colors.warning
        : strength.score === 3
          ? theme.colors.info
          : theme.colors.success;

  const rules = [
    { key: 'len', label: '8+ chars', ok: strength.checks.minLength },
    { key: 'upper', label: 'Uppercase', ok: strength.checks.uppercase },
    { key: 'lower', label: 'Lowercase', ok: strength.checks.lowercase },
    { key: 'num', label: 'Number', ok: strength.checks.number },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={[styles.caption, { color: theme.colors.textSecondary }]}>
          Password strength
        </Text>
        <Text style={[styles.label, { color: activeColor }]}>{strength.label}</Text>
      </View>

      <View style={styles.barsRow}>
        {[1, 2, 3, 4].map((segment) => {
          const filled = strength.score >= segment;
          return (
            <View
              key={segment}
              style={[
                styles.barSegment,
                {
                  backgroundColor: filled ? activeColor : theme.colors.border,
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.rulesRow}>
        {rules.map((rule) => (
          <View key={rule.key} style={styles.ruleItem}>
            {rule.ok ? (
              <Check size={12} color={theme.colors.success} />
            ) : (
              <Circle size={12} color={theme.colors.textMuted} />
            )}
            <Text
              style={[
                styles.ruleText,
                { color: rule.ok ? theme.colors.success : theme.colors.textMuted },
              ]}
            >
              {rule.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.xs,
    marginTop: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  caption: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  label: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
  barsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  barSegment: {
    flex: 1,
    height: 4,
    borderRadius: RADII.pill,
  },
  rulesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: 2,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ruleText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

