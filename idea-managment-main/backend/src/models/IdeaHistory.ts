import mongoose, { Document, Schema } from 'mongoose';

export type IdeaHistoryAction =
  | 'create'
  | 'update'
  | 'payment_update'
  | 'import_update'
  | 'odoo_sync'
  | 'gsheet_sync'
  | 'delete'
  | 'a3_update';

export type IdeaHistorySource =
  | 'public_submit'
  | 'admin_create'
  | 'admin_edit'
  | 'payment_toggle'
  | 'excel_import'
  | 'odoo_sync'
  | 'gsheet_sync'
  | 'admin_delete'
  | 'a3_report';

export interface IIdeaHistoryActor {
  userId?: mongoose.Types.ObjectId;
  username: string;
  role?: 'admin' | 'viewer' | 'public' | 'system';
  ip?: string;
}

export interface IIdeaHistoryChange {
  field: string;
  label: string;
  oldValue: any;
  newValue: any;
}

export interface IIdeaHistoryMetadata {
  fileName?: string;
  importSessionId?: string;
  importMode?: 'patch' | 'overwrite';
  voucherName?: string;
  a3ReportId?: string;
  snapshot?: Record<string, any>;
}

export interface IIdeaHistory extends Document {
  ideaId: mongoose.Types.ObjectId;
  ideaCode: string;
  action: IdeaHistoryAction;
  source: IdeaHistorySource;
  actor: IIdeaHistoryActor;
  changes: IIdeaHistoryChange[];
  summary: string;
  metadata?: IIdeaHistoryMetadata;
  createdAt: Date;
}

const IdeaHistoryChangeSchema = new Schema<IIdeaHistoryChange>(
  {
    field: { type: String, required: true },
    label: { type: String, required: true },
    oldValue: { type: Schema.Types.Mixed, default: null },
    newValue: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const IdeaHistoryActorSchema = new Schema<IIdeaHistoryActor>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: false },
    username: { type: String, required: true },
    role: { type: String, enum: ['admin', 'viewer', 'public', 'system'], required: false },
    ip: { type: String, required: false },
  },
  { _id: false }
);

const IdeaHistorySchema = new Schema<IIdeaHistory>({
  ideaId: { type: Schema.Types.ObjectId, ref: 'Idea', required: true },
  ideaCode: { type: String, required: true },
  action: {
    type: String,
    enum: ['create', 'update', 'payment_update', 'import_update', 'odoo_sync', 'gsheet_sync', 'delete', 'a3_update'],
    required: true,
  },
  source: {
    type: String,
    enum: ['public_submit', 'admin_create', 'admin_edit', 'payment_toggle', 'excel_import', 'odoo_sync', 'gsheet_sync', 'admin_delete', 'a3_report'],
    required: true,
  },
  actor: { type: IdeaHistoryActorSchema, required: true },
  changes: { type: [IdeaHistoryChangeSchema], default: [] },
  summary: { type: String, required: true },
  metadata: { type: Schema.Types.Mixed, required: false },
  createdAt: { type: Date, default: Date.now },
});

IdeaHistorySchema.index({ ideaId: 1, createdAt: -1 });
IdeaHistorySchema.index({ ideaCode: 1, createdAt: -1 });
IdeaHistorySchema.index({ createdAt: -1 });

export default mongoose.model<IIdeaHistory>('IdeaHistory', IdeaHistorySchema);
