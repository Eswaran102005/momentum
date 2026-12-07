import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { Camera, FileText, Image as ImageIcon, Mic, Sparkles, Square } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Card } from '../ui/Card';
import { PrimaryButton } from '../ui/PrimaryButton';

interface CaptureInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onExtractText: () => void;
  onToggleVoice: () => void;
  onScanCamera: () => void;
  onPickImage: () => void;
  onPickPdf: () => void;
  isRecording: boolean;
  isWorking: boolean;
  busyLabel?: string | null;
}

export function CaptureInput({
  value,
  onChangeText,
  onExtractText,
  onToggleVoice,
  onScanCamera,
  onPickImage,
  onPickPdf,
  isRecording,
  isWorking,
  busyLabel,
}: CaptureInputProps) {
  const { theme } = useTheme();

  return (
    <View style={styles.wrapper}>
      <Card style={styles.composerCard}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          Capture Note or Message
        </Text>
        <TextInput
          multiline
          numberOfLines={4}
          placeholder="Paste meeting notes, errands, or deadlines (e.g., Renew passport Friday and call Priya at 3 PM)..."
          placeholderTextColor={theme.colors.textMuted}
          value={value}
          onChangeText={onChangeText}
          style={[
            styles.textArea,
            {
              color: theme.colors.textPrimary,
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.border,
            },
          ]}
        />
        <PrimaryButton
          label={busyLabel ?? 'Extract Tasks with AI'}
          icon={<Sparkles size={17} color={theme.colors.accentContrast} />}
          onPress={onExtractText}
          loading={isWorking}
        />
      </Card>

      <View style={styles.mediaGrid}>
        <Pressable
          disabled={isWorking}
          onPress={onToggleVoice}
          style={[
            styles.mediaTile,
            {
              backgroundColor: isRecording
                ? theme.colors.dangerSurface
                : theme.colors.surface,
              borderColor: isRecording ? theme.colors.danger : theme.colors.border,
            },
          ]}
        >
          {isRecording ? (
            <Square size={20} color={theme.colors.danger} />
          ) : (
            <Mic size={20} color={theme.colors.accent} />
          )}
          <Text style={[styles.mediaTitle, { color: theme.colors.textPrimary }]}>
            {isRecording ? 'Stop Voice' : 'Voice Memo'}
          </Text>
        </Pressable>

        <Pressable
          disabled={isWorking}
          onPress={onScanCamera}
          style={[
            styles.mediaTile,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <Camera size={20} color={theme.colors.secondaryAccent} />
          <Text style={[styles.mediaTitle, { color: theme.colors.textPrimary }]}>Scan Photo</Text>
        </Pressable>

        <Pressable
          disabled={isWorking}
          onPress={onPickImage}
          style={[
            styles.mediaTile,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <ImageIcon size={20} color={theme.colors.info} />
          <Text style={[styles.mediaTitle, { color: theme.colors.textPrimary }]}>Pick Image</Text>
        </Pressable>

        <Pressable
          disabled={isWorking}
          onPress={onPickPdf}
          style={[
            styles.mediaTile,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <FileText size={20} color={theme.colors.highlight} />
          <Text style={[styles.mediaTitle, { color: theme.colors.textPrimary }]}>Import PDF</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACING.md,
  },
  composerCard: {
    gap: SPACING.sm,
    borderRadius: RADII.cardLarge,
  },
  label: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  textArea: {
    minHeight: 104,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    textAlignVertical: 'top',
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.md,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  mediaTile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 52,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  mediaTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
});

