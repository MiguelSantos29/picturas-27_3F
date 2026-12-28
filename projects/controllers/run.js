// Every change is one conditional update of one document (DA-02): MongoDB has no
// replicas here, so there are no transactions. Null means someone else got there first.
const Run = require("../models/run");

const update = (filter, change, options) =>
  Run.findOneAndUpdate(filter, change, { new: true, ...options }).exec();

// Null when the project already has an open run
module.exports.create = async (run) => {
  await Run.init(); // the unique index must exist before the first insert
  try {
    return await Run.create(run);
  } catch (error) {
    if (error.code === 11000) return null;
    throw error;
  }
};

module.exports.discard = (id) => Run.deleteOne({ _id: id, status: "starting" }).exec();

module.exports.get = (id) => Run.findById(id).exec();
module.exports.getOpen = (projectId) => Run.findOne({ projectId, open: true }).exec();
module.exports.getLatest = (projectId) => Run.findOne({ projectId }).sort({ startedAt: -1, _id: -1 }).exec();
module.exports.find = (filter) => Run.find(filter).exec();
module.exports.getByJob = (jobId) => 
  Run.findOne({ $or: [{ "files.jobId": jobId }, { "final.jobId": jobId }] }).exec();

// `change` is a normal MongoDB update, applied only in one of the `from` states
module.exports.update = (id, from, change, options) =>
  update({ _id: id, status: { $in: from } }, change, options);

// Only while nobody changed the state or the charge read before
module.exports.updateIfCharge = (id, status, charged, change) =>
  update({ _id: id, status, charged }, change);

module.exports.set = (id, fields) => update({ _id: id }, { $set: fields });

const FILE_STATES = ["starting", "processing", "merging"];

// First task of a file, registered before it is sent
module.exports.registerJob = (id, { imgId, jobId, input }) =>
  update(
    { _id: id, status: "starting", "files.imgId": imgId },
    { $set: { "files.$.jobId": jobId, "files.$.input": input, "files.$.waiting": true } }
  );

// The copy of a file that needs no task, ready since the start
module.exports.setCopy = (id, imgId, output) =>
  update(
    { _id: id, status: "starting", "files.imgId": imgId },
    { $set: { "files.$.input": output.imageURI, "files.$.outputs": [output] } }
  );

// T5. Registered before it is sent, so that a fast answer finds it
module.exports.startMerge = (id, jobId, now) =>
  update(
    { _id: id, status: "processing", "final.state": "missing" },
    { $set: { status: "merging", stage: "merge", "final.jobId": jobId, "final.waiting": true, lastActivityAt: now } }
  );

// Change of the final video, while the answer of its task still counts
module.exports.updateFinal = (id, change) =>
  update({ _id: id, status: "merging", "final.state": "missing" }, change);

// Change of the file whose current task is `jobId`, while its answer still counts
module.exports.updateFile = (id, jobId, change) =>
  update(
    { _id: id, status: { $in: FILE_STATES }, files: { $elemMatch: { jobId, state: "missing" } } },
    change
  );

// The task answered, whatever the state of the run
module.exports.markAnswered = async (id, jobId) =>
  (await update(
    { _id: id, files: { $elemMatch: { jobId, waiting: true } } },
    { $set: { "files.$.waiting": false } }
  )) || update({ _id: id, "final.jobId": jobId, "final.waiting": true }, { $set: { "final.waiting": false } });

// Tasks that never reached the queue will not answer
module.exports.markUnsent = (id, jobIds) =>
  update(
    { _id: id },
    { $set: { "files.$[file].waiting": false } },
    { arrayFilters: [{ "file.jobId": { $in: jobIds } }] }
  );

// Expiry: what is still missing fails. `run` must not have moved since it was read.
module.exports.expire = (run, code, now) =>
  update(
    { _id: run._id, status: run.status, lastActivityAt: run.lastActivityAt },
    { $set: {
      "files.$[file].state": "failed", "files.$[file].code": code, lastActivityAt: now,
      ...(run.status === "merging" && run.final.state === "missing" && { "final.state": "failed", "final.code": code }),
    } },
    { arrayFilters: [{ "file.state": "missing" }] }
  );
