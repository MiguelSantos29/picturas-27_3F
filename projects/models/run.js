const mongoose = require("mongoose");

// One document per run (docs/F3-contratos.md, section 6.4)
const RUN_STATUSES = [
  "starting", "processing", "merging", "finalizing",
  "completed", "completed_with_failures", "failed", "cancelled",
];

const fileSchema = new mongoose.Schema({
  imgId: { type: mongoose.Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
  mediaType: { type: String, enum: ["image", "video"], required: true },
  inList: { type: Boolean, default: false },   // in the merge list
  ops: { type: Number, default: 0 },           // operations charged for this file
  // skipped: no tool applies to it, so there is no task and no result
  state: { type: String, enum: ["missing", "ready", "failed", "skipped"], required: true },
  code: { type: String, default: null },
  jobId: { type: String, default: null },      // task in progress, or the last one
  step: { type: Number, default: 0 },          // position in the chain of image tools
  input: { type: String, default: null },
  waiting: { type: Boolean, default: false },  // the task was sent and has not answered
  percent: { type: Number, default: 0 },
  outputs: { type: Array, default: [] },       // produced files: { type, imageURI, frames }
}, { _id: false });

// The final video of a merge, which is one more task
const finalSchema = new mongoose.Schema({
  name: { type: String, required: true },
  order: { type: [String], required: true },   // the merge list
  ops: { type: Number, required: true },
  state: { type: String, enum: ["missing", "ready", "failed"], default: "missing" },
  code: { type: String, default: null },
  imgId: { type: String, default: null },      // the video that made it fail, if known
  jobId: { type: String, default: null },
  sent: { type: Boolean, default: false },     // false after a restart: it is sent again
  waiting: { type: Boolean, default: false },
  percent: { type: Number, default: 0 },
  outputs: { type: Array, default: [] },
}, { _id: false });

const runSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  startedBy: { type: String, required: true }, // started it, pays and gets the notice
  status: { type: String, enum: RUN_STATUSES, required: true },
  open: { type: Boolean, required: true },
  token: { type: Number, default: null },      // links the run to its results; null until the request is accepted
  tools: { type: Array, default: [] },
  files: { type: [fileSchema], default: [] },
  final: { type: finalSchema, default: null }, // null without a merge
  needed: { type: Number, required: true },    // operations asked for
  charged: { type: Number, default: null },    // null until the users service answers
  chargeDay: { type: String, default: null },
  refunded: { type: Number, default: 0 },
  refundOps: { type: Number, default: 0 },     // what to ask back
  refundPending: { type: Boolean, default: false },
  // paid AI tools after this run; written to the project only if they stay paid
  chargedAdvancedTools: { type: Number, default: 0 },
  percent: { type: Number, default: 0 },
  stage: { type: String, default: null },
  error: { type: String, default: null },      // failure of the start or of the saving
  hasFolder: { type: Boolean, default: true },
  startedAt: { type: Date, required: true },
  processingStartedAt: { type: Date, default: null },
  lastActivityAt: { type: Date, required: true },
  endedAt: { type: Date, default: null },
});

// MongoDB itself refuses a second open run of the same project
runSchema.index({ projectId: 1 }, { unique: true, partialFilterExpression: { open: true }, name: "one_open_run" });
runSchema.index({ projectId: 1, startedAt: -1 });
runSchema.index({ "files.jobId": 1 });
runSchema.index({ "final.jobId": 1 }, { sparse: true });

module.exports = mongoose.model("run", runSchema);
