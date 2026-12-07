import {
  MAX_CAPTURE_UPLOAD_BYTES,
  SPACING,
  TYPOGRAPHY,
  type AllowedUploadMimeType,
  type CaptureItem,
  type SmartCaptureSourceType,
} from '@momentum/shared';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { CheckCircle2, Clock } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { AiConsentModal } from '../components/capture/AiConsentModal';
import { CaptureInput } from '../components/capture/CaptureInput';
import { CaptureReviewModal } from '../components/capture/CaptureReviewModal';
import { AppHeader } from '../components/ui/AppHeader';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton';
import { ScreenContainer } from '../components/ui/ScreenContainer';
import { SecondaryButton } from '../components/ui/SecondaryButton';
import { StatusBadge } from '../components/ui/StatusBadge';
import {
  useAcceptAiConsent,
  useCaptures,
  useCreateCapture,
} from '../hooks/useCaptures';
import { apiClient, ApiClientError } from '../services/apiClient';
import { useAppStore, type OfflinePendingCapture } from '../stores/appStore';
import { useTheme } from '../theme/ThemeProvider';

type PendingAction =
  | { kind: 'text'; rawText: string }
  | {
      kind: 'media';
      sourceType: Exclude<SmartCaptureSourceType, 'text'>;
      uri: string;
      fileName: string;
      mimeType: AllowedUploadMimeType;
      sizeBytes: number;
    };

export default function CaptureStackScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const userProfile = useAppStore((s) => s.userProfile);
  const offlineCaptures = useAppStore((s) => s.offlineCaptures);
  const addOfflineCapture = useAppStore((s) => s.addOfflineCapture);
  const removeOfflineCapture = useAppStore((s) => s.removeOfflineCapture);
  const setIsOffline = useAppStore((s) => s.setIsOffline);

  const { data, isLoading, isRefetching, refetch } = useCaptures();
  const createCapture = useCreateCapture();
  const acceptConsent = useAcceptAiConsent();

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [rawText, setRawText] = useState('');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [reviewCapture, setReviewCapture] = useState<CaptureItem | null>(null);
  const [consentAction, setConsentAction] = useState<PendingAction | null>(null);

  const persistCaptureOffline = (action: PendingAction) => {
    const id = `offline-cap-${Date.now()}`;
    if (action.kind === 'text') {
      addOfflineCapture({
        id,
        sourceType: 'text',
        rawText: action.rawText,
        createdAt: new Date().toISOString(),
      });
      setRawText('');
      return;
    }

    let localUri = action.uri;
    try {
      const safeName = `${id}-${action.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const src = new File(action.uri);
      const dest = new File(Paths.document, safeName);
      src.copy(dest);
      localUri = dest.uri;
    } catch {
      // Keep original URI if copy fails
    }

    addOfflineCapture({
      id,
      sourceType: action.sourceType,
      localUri,
      fileName: action.fileName,
      mimeType: action.mimeType,
      sizeBytes: action.sizeBytes,
      createdAt: new Date().toISOString(),
    });
  };

  const executePendingAction = async (action: PendingAction, offlineIdToClear?: string) => {
    try {
      setErrorBanner(null);
      if (action.kind === 'text') {
        setBusyMessage('Extracting structured tasks...');
        const res = await createCapture.mutateAsync({
          sourceType: 'text',
          rawText: action.rawText,
        });
        setRawText('');
        if (offlineIdToClear) removeOfflineCapture(offlineIdToClear);
        setIsOffline(false);
        setReviewCapture(res.capture);
        return;
      }

      setBusyMessage('Requesting secure upload URL...');
      const presign = await apiClient.presignUpload({
        fileName: action.fileName,
        mimeType: action.mimeType,
        sizeBytes: action.sizeBytes,
        sourceType: action.sourceType,
      });

      setBusyMessage('Uploading to server...');
      await apiClient.uploadToPresignedUrl(presign, action.uri, action.mimeType);

      setBusyMessage('Analyzing capture with AI...');
      const res = await createCapture.mutateAsync({
        sourceType: action.sourceType,
        objectKey: presign.objectKey,
        mimeType: action.mimeType,
        fileName: action.fileName,
        sizeBytes: action.sizeBytes,
      });

      if (offlineIdToClear) removeOfflineCapture(offlineIdToClear);
      setIsOffline(false);
      setReviewCapture(res.capture);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'AI_CONSENT_REQUIRED') {
        setConsentAction(action);
        return;
      }
      if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
        setIsOffline(true);
        if (!offlineIdToClear) {
          persistCaptureOffline(action);
        }
        setErrorBanner(
          'Offline mode: capture saved locally. Retry AI Extract when online or add a manual task.'
        );
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : 'Unable to process capture right now.');
    } finally {
      setBusyMessage(null);
    }
  };

  const retryOfflineCapture = (item: OfflinePendingCapture) => {
    if (item.sourceType === 'text' && item.rawText) {
      void executePendingAction({ kind: 'text', rawText: item.rawText }, item.id);
      return;
    }
    if (item.localUri && item.fileName && item.mimeType && item.sizeBytes) {
      void executePendingAction(
        {
          kind: 'media',
          sourceType: item.sourceType as Exclude<SmartCaptureSourceType, 'text'>,
          uri: item.localUri,
          fileName: item.fileName,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
        },
        item.id
      );
    }
  };

  const runWithConsent = (action: PendingAction) => {
    if (!userProfile?.aiConsentAcceptedAt) {
      setConsentAction(action);
      return;
    }
    void executePendingAction(action);
  };

  const handleExtractText = () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setErrorBanner('Enter or paste a note, message, or task list first.');
      return;
    }
    runWithConsent({ kind: 'text', rawText: trimmed });
  };

  const handleToggleRecording = async () => {
    if (recorderState.isRecording) {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        setErrorBanner('Recording could not be saved. Please try again.');
        return;
      }
      const file = new File(uri);
      const sizeBytes = file.size ?? 0;
      if (sizeBytes <= 0 || sizeBytes > MAX_CAPTURE_UPLOAD_BYTES) {
        setErrorBanner('Recording is empty or exceeds the 15 MB upload limit.');
        return;
      }
      runWithConsent({
        kind: 'media',
        sourceType: 'voice',
        uri,
        fileName: `voice-memo-${Date.now()}.m4a`,
        mimeType: 'audio/m4a',
        sizeBytes,
      });
      return;
    }

    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Microphone Permission Needed',
        'MOMENTUM only uses the microphone when you tap Record to transcribe voice memos into tasks.'
      );
      return;
    }

    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
    });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  const handlePickImage = async (fromCamera: boolean) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission Needed',
          'MOMENTUM uses the camera only when you choose to scan notes or receipts.'
        );
        return;
      }
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const file = new File(asset.uri);
    const sizeBytes = asset.fileSize ?? file.size ?? 0;

    if (sizeBytes <= 0 || sizeBytes > MAX_CAPTURE_UPLOAD_BYTES) {
      setErrorBanner('Image exceeds the 15 MB limit.');
      return;
    }

    const mime: AllowedUploadMimeType =
      asset.mimeType === 'image/png'
        ? 'image/png'
        : asset.mimeType === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';

    runWithConsent({
      kind: 'media',
      sourceType: 'image',
      uri: asset.uri,
      fileName: asset.fileName ?? `capture-${Date.now()}.jpg`,
      mimeType: mime,
      sizeBytes,
    });
  };

  const handlePickPdf = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf'],
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const file = new File(asset.uri);
    const sizeBytes = asset.size ?? file.size ?? 0;

    if (sizeBytes <= 0 || sizeBytes > MAX_CAPTURE_UPLOAD_BYTES) {
      setErrorBanner('PDF is empty or exceeds the 15 MB upload limit.');
      return;
    }

    runWithConsent({
      kind: 'media',
      sourceType: 'pdf',
      uri: asset.uri,
      fileName: asset.name || `document-${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes,
    });
  };

  const handleAcceptConsent = async () => {
    const pending = consentAction;
    try {
      await acceptConsent.mutateAsync();
      setConsentAction(null);
      if (pending) {
        await executePendingAction(pending);
      }
    } catch (err) {
      setConsentAction(null);
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save consent preference.');
    }
  };

  const isWorking = Boolean(busyMessage) || createCapture.isPending;

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={theme.colors.accent}
        />
      }
    >
      <AppHeader
        showBack
        eyebrow="AI Capture"
        title="Smart Capture"
        subtitle="Capture voice, text, images, or PDFs. Nothing saves without your confirmation."
      />

      <CaptureInput
        value={rawText}
        onChangeText={setRawText}
        onExtractText={handleExtractText}
        onToggleVoice={() => void handleToggleRecording()}
        onScanCamera={() => void handlePickImage(true)}
        onPickImage={() => void handlePickImage(false)}
        onPickPdf={() => void handlePickPdf()}
        isRecording={recorderState.isRecording}
        isWorking={isWorking}
        busyLabel={busyMessage}
      />

      {errorBanner ? (
        <Card
          style={[
            styles.errorCard,
            {
              backgroundColor: theme.colors.warningSurface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={[styles.errorText, { color: theme.colors.warning }]}>{errorBanner}</Text>
          <SecondaryButton
            label="Create Manual Task Instead"
            onPress={() => router.push('/task/new')}
          />
        </Card>
      ) : null}

      {offlineCaptures.length > 0 ? (
        <View style={styles.list}>
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Saved Offline ({offlineCaptures.length})
          </Text>
          {offlineCaptures.map((item) => (
            <Card key={item.id} style={styles.historyCard}>
              <View style={styles.historyTop}>
                <StatusBadge label={`${item.sourceType} • offline`} tone="warning" />
                <Pressable onPress={() => removeOfflineCapture(item.id)}>
                  <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>Remove</Text>
                </Pressable>
              </View>
              <Text
                numberOfLines={2}
                style={[styles.historyBody, { color: theme.colors.textPrimary }]}
              >
                {item.rawText ?? item.fileName ?? 'Saved capture'}
              </Text>
              <SecondaryButton
                label="Retry AI Extract"
                onPress={() => retryOfflineCapture(item)}
                disabled={isWorking}
              />
            </Card>
          ))}
        </View>
      ) : null}

      <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
        Recent Captures
      </Text>

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : (data?.captures.length ?? 0) === 0 ? (
        <EmptyState
          title="No captures yet"
          description="Try capturing a note, voice memo, photo, or PDF above."
        />
      ) : (
        <View style={styles.list}>
          {data?.captures.map((item) => {
            const pending = item.status === 'pending_review';
            const confirmed = item.status === 'confirmed';
            return (
              <Pressable
                key={item.id}
                onPress={() => {
                  if (pending) setReviewCapture(item);
                }}
              >
                <Card style={styles.historyCard}>
                  <View style={styles.historyTop}>
                    <StatusBadge
                      label={item.sourceType}
                      tone={pending ? 'crimson' : confirmed ? 'success' : 'neutral'}
                    />
                    <View style={styles.statusRow}>
                      {confirmed ? (
                        <CheckCircle2 size={14} color={theme.colors.success} />
                      ) : (
                        <Clock size={14} color={theme.colors.textMuted} />
                      )}
                      <Text style={[styles.statusText, { color: theme.colors.textMuted }]}>
                        {item.status.replace('_', ' ')}
                      </Text>
                    </View>
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[styles.historyBody, { color: theme.colors.textPrimary }]}
                  >
                    {item.summary ?? item.rawText ?? item.fileName ?? 'Captured item'}
                  </Text>
                  {pending ? (
                    <Text style={[styles.tapHint, { color: theme.colors.accent }]}>
                      Tap to review {item.suggestions.length} suggestion(s)
                    </Text>
                  ) : null}
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}

      <AiConsentModal
        visible={Boolean(consentAction)}
        loading={acceptConsent.isPending}
        onAccept={() => void handleAcceptConsent()}
        onDecline={() => setConsentAction(null)}
      />

      <CaptureReviewModal capture={reviewCapture} onClose={() => setReviewCapture(null)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  errorCard: {
    gap: SPACING.sm,
  },
  errorText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  sectionTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.lg,
    marginTop: SPACING.xs,
  },
  list: {
    gap: SPACING.sm,
  },
  historyCard: {
    gap: SPACING.xs,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'capitalize',
  },
  historyBody: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  tapHint: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

