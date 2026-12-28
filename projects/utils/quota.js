// Client of the daily quota, kept by the users service. Both requests carry the
// run, so they can be repeated without charging or refunding twice.
const axios = require("axios");
const { httpsAgent } = require("./httpsAgent");
const { RunError } = require("./runErrors");

const users_ms = "https://users:10001/";
const timeout = 30 * 1000;

async function charge(userId, ops, runId, signal) {
  try {
    const { data } = await axios.get(`${users_ms}${userId}/process/${ops}`, {
      httpsAgent, timeout, signal, params: { runId },
    });
    return data;
  } catch (error) {
    if (error.response?.data?.code === "QUOTA_EXCEEDED")
      throw new RunError("QUOTA_EXCEEDED", "Not enough operations", error.response.data.details);
    throw new RunError("PROCESSING_INTERRUPTED", `users did not accept the charge: ${error.message}`);
  }
}

// Operations given back; 0 when the account no longer exists
async function refund(userId, ops, runId) {
  try {
    const { data } = await axios.post(`${users_ms}${userId}/process/refund/${ops}`, { runId }, { httpsAgent, timeout });
    return data.refunded;
  } catch (error) {
    if (error.response?.status === 404) return 0;
    throw error;
  }
}

module.exports = { charge, refund };
