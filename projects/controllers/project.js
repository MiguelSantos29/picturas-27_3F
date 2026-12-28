var Project = require("../models/project");
const ProjectModel = require("../models/project");

// DELETE condicional por versão. Returns the deleted project, or null
module.exports.deleteIfVersion = (user_id, project_id, expectedVersion) =>
  Project.findOneAndDelete({ user_id, _id: project_id, version: expectedVersion }).exec();

// Adicionar share link (atómico + versão)
module.exports.addShareLinkIfVersion = async (
  user_id,
  project_id,
  newLink,
  expectedVersion
) => {
  return await Project.findOneAndUpdate(
    { user_id: user_id, _id: project_id, version: expectedVersion },
    { $push: { sharedLinks: newLink }, $inc: { version: 1 } },
    { new: true }
  ).exec();
};

// Revogar share link (atómico + versão)
module.exports.revokeShareLinkIfVersion = async (
  user_id,
  project_id,
  shareId,
  expectedVersion
) => {
  return await Project.findOneAndUpdate(
    {
      user_id: user_id,
      _id: project_id,
      version: expectedVersion,
      "sharedLinks.id": shareId,
    },
    { $set: { "sharedLinks.$.revoked": true }, $inc: { version: 1 } },
    { new: true }
  ).exec();
};

module.exports.getAll = async (user_id) => {
  return await Project.find({ user_id: user_id }).sort({ _id: 1 }).exec();
};

module.exports.getOne = async (user_id, project_id) => {
  return await Project.findOne({ user_id: user_id, _id: project_id }).exec();
};

module.exports.create = async (project) => {
  return await Project.create(project);
};

module.exports.update = (user_id, project_id, project) => {
  return Project.updateOne({ user_id: user_id, _id: project_id }, project);
};

module.exports.delete = (user_id, project_id) => {
  return Project.findOneAndDelete({ user_id: user_id, _id: project_id }).exec();
};

// Devolve o projeto que contém este shareId
module.exports.getOneByShareId = (shareId) =>
  Project.findOne({ "sharedLinks.id": shareId }).exec();

const RUN_FIELDS = [
  "activeToken", "committedToken", "resultsToken", "committedTools",
  "prevCommittedToken", "prevCommittedTools", "chargedAdvancedTools", "pendingAdvancedOps",
];

const DIRTY_FIELDS = ["dirty", "dirtyUpdatedAt", "dirtyBy"];

// `dropped` has the audios that the new tools no longer use: both change together
module.exports.updateIfVersion = async (user_id, project_id, project, expectedVersion, dropped = []) => {
  const raw = project.toObject ? project.toObject() : project;

  // remove campos que não se quer "setar"
  const { _id, user_id: _uid, version, __v, sharedLinks, ...rest } = raw;
  // These have their own updates. Writing back the values read before would undo what
  // a run published, or the mark of unsaved changes, while the project was being edited.
  for (const field of [...RUN_FIELDS, ...DIRTY_FIELDS, "audios"]) delete rest[field];

  return await Project.findOneAndUpdate(
    { user_id: user_id, _id: project_id, version: expectedVersion },
    { $set: { ...rest, ...(dropped.length > 0 && { "audios.$[audio].discarded": true }) }, $inc: { version: 1 } },
    // devolve documento já com versão incrementada
    { new: true, ...(dropped.length > 0 && { arrayFilters: [{ "audio._id": { $in: dropped } }] }) }
  ).exec();
};

module.exports.updateRaw = async (user_id, project_id, update) => {
  return await ProjectModel.updateOne(
    { user_id, _id: project_id },
    update
  ).exec();
};


// Characteristics of a video added before they were all stored
module.exports.setVideoInfo = (project_id, img_id, video) =>
  ProjectModel.updateOne({ _id: project_id, "imgs._id": img_id }, { $set: { "imgs.$.video": video } }).exec();

// Null when the project no longer exists
module.exports.addAudio = (user_id, project_id, audio) =>
  Project.findOneAndUpdate({ user_id, _id: project_id }, { $push: { audios: audio } }, { new: true }).exec();

module.exports.removeAudio = (project_id, audio_id) =>
  Project.updateOne({ _id: project_id }, { $pull: { audios: { _id: audio_id } } }).exec();

module.exports.withDiscardedAudios = () => Project.find({ "audios.discarded": true }).exec();

// Commit only if cancellation/new processing has not changed the active run.
module.exports.commitRunIfActive = async (user_id, project_id, token, tools) => {
  return Project.findOneAndUpdate(
    { user_id, _id: project_id, activeToken: token },
    { $set: { committedToken: token, resultsToken: token, committedTools: tools } },
    { new: true }
  ).exec();
};

// ---- Changes made by the runs. None of them changes the project version.

module.exports.exists = async (user_id, project_id) =>
  Boolean(await Project.exists({ user_id, _id: project_id }));

// Number that links a run to its results
module.exports.nextToken = async (user_id, project_id) => {
  const project = await Project.findOneAndUpdate(
    { user_id, _id: project_id }, { $inc: { activeToken: 1 } }, { new: true }
  ).exec();
  return project?.activeToken ?? 0;
};

module.exports.isPublished = async (user_id, project_id, token) =>
  Boolean(await Project.exists({ user_id, _id: project_id, committedToken: token }));

// The results of `token` replace the previous ones. Safe to repeat.
module.exports.publishRun = async (user_id, project_id, token, tools) => {
  const project = await module.exports.getOne(user_id, project_id);
  if (!project) throw new Error("the project no longer exists");
  if (project.committedToken === token) return project;

  await module.exports.updateRaw(user_id, project_id, {
    $set: {
      prevCommittedToken: project.committedToken || 0,
      // without earlier results, going back means the same tools
      prevCommittedTools: project.committedTools?.length > 0 ? project.committedTools : tools,
    },
  });
  const committed = await module.exports.commitRunIfActive(user_id, project_id, token, tools);
  if (!committed) throw new Error("the project was changed by another run");
  return committed;
};

// Undo: back to the results before `token`, if they are still the ones shown
module.exports.rollbackRun = (user_id, project_id, token, { prevCommittedToken, prevCommittedTools }) =>
  Project.updateOne(
    { user_id, _id: project_id, committedToken: token },
    { $set: { committedToken: prevCommittedToken, resultsToken: prevCommittedToken, committedTools: prevCommittedTools } }
  ).exec();

module.exports.setChargedAdvancedTools = (project_id, chargedAdvancedTools) =>
  Project.updateOne({ _id: project_id }, { $set: { chargedAdvancedTools } }).exec();
