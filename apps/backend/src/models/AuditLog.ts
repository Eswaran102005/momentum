import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const AuditLogSchema = new Schema(
  {
    actorId: {
      type: String,
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    resourceType: {
      type: String,
      required: true,
    },
    resourceId: {
      type: String,
      required: true,
    },
    requestId: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'audit_logs',
  }
);

export type AuditLogSchemaType = InferSchemaType<typeof AuditLogSchema>;

export const AuditLogModel: mongoose.Model<AuditLogSchemaType> =
  (mongoose.models.AuditLog as mongoose.Model<AuditLogSchemaType> | undefined) ??
  mongoose.model<AuditLogSchemaType>('AuditLog', AuditLogSchema);

