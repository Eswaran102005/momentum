import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

const PendingRegistrationSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    otpHash: {
      type: String,
      default: null,
      select: false,
    },
    otpSalt: {
      type: String,
      default: null,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    resendAvailableAt: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    resendCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'expired', 'locked'],
      default: 'pending',
    },
    verificationTokenHash: {
      type: String,
      default: null,
      select: false,
      index: true,
    },
    verificationTokenExpiresAt: {
      type: Date,
      default: null,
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
    cleanupAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'pending_registrations',
  }
);

PendingRegistrationSchema.index({ cleanupAt: 1 }, { expireAfterSeconds: 0 });

export type PendingRegistrationSchemaType = InferSchemaType<typeof PendingRegistrationSchema>;
export type PendingRegistrationDocument = HydratedDocument<PendingRegistrationSchemaType>;

export const PendingRegistrationModel: mongoose.Model<PendingRegistrationSchemaType> =
  (mongoose.models.PendingRegistration as mongoose.Model<PendingRegistrationSchemaType> | undefined) ??
  mongoose.model<PendingRegistrationSchemaType>(
    'PendingRegistration',
    PendingRegistrationSchema
  );

