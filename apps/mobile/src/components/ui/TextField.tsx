import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { Eye, EyeOff } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  isPassword?: boolean;
}

export function TextField({ label, error, isPassword = false, style, ...rest }: TextFieldProps) {
  const { theme } = useTheme();
  const [obscured, setObscured] = useState(isPassword);

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: theme.colors.surface,
            borderColor: error ? theme.colors.danger : theme.colors.border,
          },
        ]}
      >
        <TextInput
          placeholderTextColor={theme.colors.textMuted}
          secureTextEntry={obscured}
          style={[styles.input, { color: theme.colors.textPrimary }, style]}
          {...rest}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={obscured ? 'Show password' : 'Hide password'}
            onPress={() => setObscured((prev) => !prev)}
            hitSlop={8}
          >
            {obscured ? (
              <Eye size={18} color={theme.colors.textMuted} />
            ) : (
              <EyeOff size={18} color={theme.colors.textMuted} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={[styles.error, { color: theme.colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACING.xs,
  },
  label: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  inputRow: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.md,
    paddingVertical: SPACING.sm,
  },
  error: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
  },
});

