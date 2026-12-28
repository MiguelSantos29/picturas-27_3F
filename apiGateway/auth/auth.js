const jwt = require("jsonwebtoken");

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
  const share = req.query?.share;
  if (typeof share === "string" && share !== "")
    return module.exports.checkSession(req, res, next);

  return module.exports.checkToken(req, res, next);
};

// Identifiers are pasted into internal addresses. One with an encoded "../" would
// reach another user's project after the session was compared (use with router.param).
module.exports.checkId = (req, res, next, id) =>
  /^[\w-]+$/.test(id) ? next() : res.status(400).jsonp("Invalid identifier");
