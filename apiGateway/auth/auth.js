const jwt = require("jsonwebtoken");

// Whatever a request pastes into an internal address (path, `owner`, body) must be an
// identifier: "../", "/", "?" or "#" would reach another route of the internal service.
const isId = (value) => typeof value === "string" && /^[\w-]+$/.test(value);
module.exports.isId = isId;

const refuseId = (res) => res.status(400).jsonp("Invalid identifier");

// For router.param
module.exports.checkId = (req, res, next, id) => (isId(id) ? next() : refuseId(res));

// `share` and `owner` are one identifier each: `?a[x]=1` and `?a=1&a=2` arrive as an
// object and as a list, and reach the database of the projects service as they are.
module.exports.checkQuery = (req, res, next) => {
  const sent = [req.query?.share, req.query?.owner].filter((value) => value !== undefined);
  return sent.every(isId) ? next() : refuseId(res);
};

// Verifies the session token. Answers 401 itself and returns null when it is not valid.
function verifySession(req, res) {
  const auth = req.headers["authorization"];
  const token = auth?.split(" ")[1];

  if (!token) {
    res.status(401).jsonp(`Please provide a JWT token`);
    return null;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET_KEY);
    if (!payload.id) throw new Error("token without user");
    return payload.id;
  } catch (_) {
    res.status(401).jsonp(`Invalid JWT signature or token expired.`);
    return null;
  }
}

// Only a valid session. For routes with no user in the address.
module.exports.checkSession = (req, res, next) => {
  const user_id = verifySession(req, res);
  if (!user_id) return;

  req.authUserId = user_id;
  next();
};

// The session must belong to the user in the address and, when present, to `?owner=`.
module.exports.checkToken = (req, res, next) => {
  const user_id = verifySession(req, res);
  if (!user_id) return;

  const owner = req.query?.owner;
  if (user_id !== req.params.user || (owner !== undefined && user_id !== owner)) {
    res.status(401).jsonp(`Request's user and JWT's user don't match`);
    return;
  }

  req.authUserId = user_id;
  next();
};

// Routes of one project that forward `share` to the projects service, which checks
// the link, its owner and its permission. Without `share`, same rule as checkToken.
module.exports.checkProjectAccess = (req, res, next) => {
  if (req.query?.share !== undefined) return module.exports.checkSession(req, res, next);

  return module.exports.checkToken(req, res, next);
};
