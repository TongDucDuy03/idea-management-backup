import mongoose, { Document, Schema } from 'mongoose';

export type RaceDataSourceMode = 'auto' | 'mongodb' | 'gsheet';
export type RaceUnitCategory = 'Trực tiếp' | 'Gián tiếp';

export interface RaceUnitConfigItem {
  name: string;
  hc: number;
  target: number;
  cat: RaceUnitCategory;
  aliases: string[];
  active: boolean;
}

export interface RaceScaleTierItem {
  maxHc: number | null;
  factor: number;
}

export interface RacePrizeTierItem {
  unit: number;
  ind: number;
  indMin: number;
}

export interface RaceAuthorAliasItem {
  from: string;
  to: string;
}

export interface IRaceConfig extends Document {
  key: string;
  dataSource: RaceDataSourceMode;
  regulationName: string;
  cutoffDay: number;
  refreshIntervalSeconds: number;
  excludedKpiStatuses: string[];
  prizes: {
    month: RacePrizeTierItem;
    quarter: RacePrizeTierItem;
    year: RacePrizeTierItem;
  };
  scaleTiers: RaceScaleTierItem[];
  units: RaceUnitConfigItem[];
  authorAliases: RaceAuthorAliasItem[];
  gsheetCsvUrl: string;
  gsheetCacheTtlSeconds: number;
  updatedAt?: Date;
  updatedBy?: string;
}

const RaceUnitSchema = new Schema<RaceUnitConfigItem>(
  {
    name: { type: String, required: true, trim: true },
    hc: { type: Number, required: true, min: 1 },
    target: { type: Number, required: true, min: 0 },
    cat: { type: String, enum: ['Trực tiếp', 'Gián tiếp'], required: true },
    aliases: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const RaceScaleTierSchema = new Schema<RaceScaleTierItem>(
  {
    maxHc: { type: Number, default: null },
    factor: { type: Number, required: true, min: 0.01 },
  },
  { _id: false }
);

const RacePrizeTierSchema = new Schema<RacePrizeTierItem>(
  {
    unit: { type: Number, required: true, min: 0 },
    ind: { type: Number, required: true, min: 0 },
    indMin: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const RaceAuthorAliasSchema = new Schema<RaceAuthorAliasItem>(
  {
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const RaceConfigSchema = new Schema<IRaceConfig>({
  key: { type: String, default: 'default', unique: true, required: true },
  dataSource: {
    type: String,
    enum: ['auto', 'mongodb', 'gsheet'],
    default: 'auto',
  },
  regulationName: {
    type: String,
    default: 'CT.QĐ.01 (hiệu lực 05/11/2026)',
    trim: true,
  },
  cutoffDay: { type: Number, default: 6, min: 1, max: 28 },
  refreshIntervalSeconds: { type: Number, default: 60, min: 15, max: 3600 },
  excludedKpiStatuses: { type: [String], default: ['KHONG_PHU_HOP'] },
  prizes: {
    month: { type: RacePrizeTierSchema, default: () => ({ unit: 1000000, ind: 500000, indMin: 200000 }) },
    quarter: { type: RacePrizeTierSchema, default: () => ({ unit: 2000000, ind: 1000000, indMin: 400000 }) },
    year: { type: RacePrizeTierSchema, default: () => ({ unit: 4000000, ind: 2000000, indMin: 800000 }) },
  },
  scaleTiers: { type: [RaceScaleTierSchema], default: [] },
  units: { type: [RaceUnitSchema], default: [] },
  authorAliases: { type: [RaceAuthorAliasSchema], default: [] },
  gsheetCsvUrl: { type: String, default: '', trim: true },
  gsheetCacheTtlSeconds: { type: Number, default: 120, min: 10, max: 3600 },
  updatedAt: { type: Date, default: Date.now },
  updatedBy: { type: String, default: '' },
});

export default mongoose.model<IRaceConfig>('RaceConfig', RaceConfigSchema);
