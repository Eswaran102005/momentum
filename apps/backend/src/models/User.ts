import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from 'mongoose';
import type { UserProfile } from '@momentum/shared';

const NotificationPreferencesSubSchema = new Schema(
  {
    pushEnabled: { type: Boolean, default: true },
    dailyDigestEnabled: { type: Boolean, default: true },
    dailyDigestHour: { type: Number, default: 8, min: 0, max: 23 },
    quietHoursEnabled: { type: Boolean, default: true },
    quietHoursStartHour: { type: Number, default: 22, min: 0, max: 23 },
    quietHoursEndHour: { type: Number, default: 7, min: 0, max: 23 },
  },
  { _id: false }
);

const UserSchema = new Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    authProvider: {
      type: String,
      enum: ['firebase', 'local'],
      default: 'firebase',
    },
    email: {
      type: String,
      default: null,
      lowercase: true,
      trim: true,
      index: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    passwordHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    fullName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    timezone: {
      type: String,
      default: 'UTC',
      trim: true,
      maxlength: 64,
    },
    locale: {
      type: String,
      default: 'en',
      trim: true,
      maxlength: 16,
    },
    themePreference: {
      type: String,
      enum: ['system', 'light', 'dark'],
      default: 'system',
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    aiConsentAcceptedAt: {
      type: Date,
      default: null,
    },
    subscriptionTier: {
      type: String,
      enum: ['free', 'pro'],
      default: 'free',
    },
    notificationPreferences: {
      type: NotificationPreferencesSubSchema,
      default: () => ({}),
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

export type UserSchemaType = InferSchemaType<typeof UserSchema>;
export type UserDocument = HydratedDocument<UserSchemaType>;

export const UserModel: mongoose.Model<UserSchemaType> =
  (mongoose.models.User as mongoose.Model<UserSchemaType> | undefined) ??
  mongoose.model<UserSchemaType>('User', UserSchema);

export function toUserProfile(doc: UserDocument): UserProfile {
  const prefs = doc.notificationPreferences ?? {
    pushEnabled: true,
    dailyDigestEnabled: true,
    dailyDigestHour: 8,
    quietHoursEnabled: true,
    quietHoursStartHour: 22,
    quietHoursEndHour: 7,
  };

  return {
    id: doc._id.toString(),
    firebaseUid: doc.firebaseUid,
    email: doc.email ?? null,
    emailVerified: Boolean(doc.emailVerified),
    displayName: doc.displayName,
    timezone: doc.timezone,
    locale: doc.locale,
    themePreference: doc.themePreference,
    onboardingCompleted: doc.onboardingCompleted,
    aiConsentAcceptedAt: doc.aiConsentAcceptedAt ? doc.aiConsentAcceptedAt.toISOString() : null,
    subscriptionTier: doc.subscriptionTier,
    notificationPreferences: {
      pushEnabled: prefs.pushEnabled,
      dailyDigestEnabled: prefs.dailyDigestEnabled,
      dailyDigestHour: prefs.dailyDigestHour,
      quietHoursEnabled: prefs.quietHoursEnabled,
      quietHoursStartHour: prefs.quietHoursStartHour,
      quietHoursEndHour: prefs.quietHoursEndHour,
    },
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

