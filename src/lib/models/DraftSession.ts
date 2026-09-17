import mongoose, { Model, Schema } from "mongoose";
import { DraftState } from "@/lib/engine/draftEngine";

export interface IDraftSession {
  draftId: string;
  state: DraftState;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const DraftSessionSchema = new Schema<IDraftSession>(
  {
    draftId: { type: String, required: true, unique: true, index: true },
    state: { type: Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  {
    timestamps: true,
  }
);

DraftSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const DraftSession: Model<IDraftSession> =
  (mongoose.models.DraftSession as Model<IDraftSession>) ||
  mongoose.model<IDraftSession>("DraftSession", DraftSessionSchema);

export default DraftSession;
