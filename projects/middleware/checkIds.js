// What this service looks for in MongoDB, or pastes into the addresses of the users and
// storage services, has to be an identifier of MongoDB. The links of a shared project have
// identifiers of another kind, with the same rule as in the api_gateway (auth/auth.js).
const { getCallerId } = require("../utils/caller");

const isObjectId = (value) => typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);
const isShareId = (value) => typeof value === "string" && /^[\w-]+$/.test(value);

const invalid = (res) => res.status(400).jsonp("Invalid identifier");

// For router.param
const checkId = (req, res, next, id) => (isObjectId(id) ? next() : invalid(res));
const checkShareId = (req, res, next, id) => (isShareId(id) ? next() : invalid(res));

function checkCaller(req, res, next) {
  const caller = getCallerId(req);
  return caller === null || isObjectId(caller) ? next() : invalid(res);
}

// `?a[x]=1` and `?a=1&a=2` arrive as an object and as a list
function checkQuery(req, res, next) {
  const { share, owner } = req.query;
  const valid = (share === undefined || isShareId(share)) && (owner === undefined || isObjectId(owner));
  return valid ? next() : invalid(res);
}

module.exports = { checkId, checkShareId, checkCaller, checkQuery };
