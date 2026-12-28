// Daily operations quota. Each run is charged at most once and refunded at most
// once, both on the day of the charge, so projects can safely repeat a request.
// Every change is one conditional update of one document: MongoDB runs without
// replicas here and has no transactions.
const User = require("../models/user");

const utcDay = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const label = (day) => new Date(day).toISOString().slice(0, 10);

module.exports.utcDay = utcDay;

// The charge of a run, whatever the day, or null
function findRun(user, runId) {
  for (const entry of user.operations) {
    const run = (entry.runs || []).find((r) => r.runId === runId);
    if (run) return { day: entry.day, charged: run.charged, refunded: run.refunded };
  }
  return null;
}

const load = (userId) => User.findOne({ _id: userId }).lean().exec();

const addDay = (userId, day) =>
  User.updateOne(
    { _id: userId, "operations.day": { $ne: day } },
    { $push: { operations: { day, processed: 0, runs: [] } } }
  ).exec();

// Returns { status: "charged", charged, day }, { status: "refused", available }
// or null when the account does not exist.
module.exports.charge = async (userId, ops, runId, freeLimit, now = new Date()) => {
  const day = utcDay(now);
  for (;;) {
    const user = await load(userId);
    if (!user) return null;

    const previous = findRun(user, runId);
    if (previous) return { status: "charged", charged: previous.charged, day: label(previous.day) };
    if (user.type === "premium" || ops === 0) return { status: "charged", charged: 0, day: label(day) };

    const limit = user.type === "free" ? freeLimit : 0;
    const used = user.operations.find((o) => +o.day === +day)?.processed ?? 0;
    if (used + ops > limit) return { status: "refused", available: Math.max(0, limit - used) };

    await addDay(userId, day);
    const { modifiedCount } = await User.updateOne(
      {
        _id: userId,
        "operations.runs.runId": { $ne: runId },
        operations: { $elemMatch: { day, processed: { $lte: limit - ops } } },
      },
      {
        $inc: { "operations.$[today].processed": ops },
        $push: { "operations.$[today].runs": { runId, charged: ops, refunded: null } },
      },
      { arrayFilters: [{ "today.day": day }] }
    ).exec();
    if (modifiedCount === 1) return { status: "charged", charged: ops, day: label(day) };
    // Another request changed the account in between: decide again
  }
};

// Returns { refunded } or null when the account does not exist. A run that was not
// charged yet is closed, so a charge that arrives later takes nothing.
module.exports.refund = async (userId, ops, runId, now = new Date()) => {
  const day = utcDay(now);
  for (;;) {
    const user = await load(userId);
    if (!user) return null;

    const run = findRun(user, runId);
    if (run && run.refunded !== null) return { refunded: run.refunded };

    if (run) {
      const refunded = Math.min(ops, run.charged);
      const { modifiedCount } = await User.updateOne(
        { _id: userId, operations: { $elemMatch: { day: run.day, runs: { $elemMatch: { runId, refunded: null } } } } },
        {
          $inc: { "operations.$[charged].processed": -refunded },
          $set: { "operations.$[charged].runs.$[run].refunded": refunded },
        },
        { arrayFilters: [{ "charged.day": run.day }, { "run.runId": runId }] }
      ).exec();
      if (modifiedCount === 1) return { refunded };
    } else {
      await addDay(userId, day);
      const { modifiedCount } = await User.updateOne(
        { _id: userId, "operations.runs.runId": { $ne: runId } },
        { $push: { "operations.$[today].runs": { runId, charged: 0, refunded: 0 } } },
        { arrayFilters: [{ "today.day": day }] }
      ).exec();
      if (modifiedCount === 1) return { refunded: 0 };
    }
  }
};
