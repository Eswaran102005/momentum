import { describe, expect, it } from 'vitest';
import {
  CreateCaptureRequestSchema,
  CreateTaskRequestSchema,
  DARK_THEME,
  LIGHT_THEME,
  PALETTE,
  PresignUploadRequestSchema,
  SPACING,
  UpdateProfileRequestSchema,
} from '../src/index.js';

describe('@momentum/shared schemas and tokens', () => {
  it('validates CreateTaskRequest with defaults', () => {
    const parsed = CreateTaskRequestSchema.parse({
      title: 'Renew passport',
    });

    expect(parsed.title).toBe('Renew passport');
    expect(parsed.status).toBe('scheduled');
    expect(parsed.priority).toBe('medium');
    expect(parsed.sourceType).toBe('manual');
    expect(parsed.aiConfirmed).toBe(true);
  });

  it('rejects empty task title', () => {
    const result = CreateTaskRequestSchema.safeParse({
      title: '   ',
    });
    expect(result.success).toBe(false);
  });

  it('rejects empty UpdateProfileRequest', () => {
    const result = UpdateProfileRequestSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('exposes consistent design tokens on an 8-point grid', () => {
    expect(PALETTE.deepBurgundy).toBe('#800021');
    expect(PALETTE.wineRose).toBe('#881144');
    expect(PALETTE.midnightNavy).toBe('#243A66');
    expect(PALETTE.roseCrimson).toBe('#C24366');
    expect(PALETTE.softPink).toBe('#FF69B4');
    expect(PALETTE.warmCream).toBe('#FFE4D8');
    expect(LIGHT_THEME.colors.accent).toBe(PALETTE.deepBurgundy);
    expect(LIGHT_THEME.colors.surfaceCream).toBe(PALETTE.warmCream);
    expect(LIGHT_THEME.colors.info).toBe(PALETTE.midnightNavy);
    expect(DARK_THEME.colors.accent).toBe(PALETTE.roseCrimson);
    expect(SPACING.sm).toBe(8);
    expect(SPACING.md).toBe(16);
    expect(SPACING.lg).toBe(24);
  });

  it('validates PresignUploadRequest and CreateCaptureRequest boundaries', () => {
    expect(
      PresignUploadRequestSchema.safeParse({
        fileName: 'bill.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        sourceType: 'pdf',
      }).success
    ).toBe(true);

    expect(
      PresignUploadRequestSchema.safeParse({
        fileName: 'script.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
        sourceType: 'pdf',
      }).success
    ).toBe(false);

    expect(
      CreateCaptureRequestSchema.safeParse({
        sourceType: 'text',
        rawText: '   ',
      }).success
    ).toBe(false);
  });
});

