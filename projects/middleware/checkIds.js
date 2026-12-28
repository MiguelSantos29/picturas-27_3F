// What this service pastes into the addresses of the users and storage services has
// to be an identifier. Same rule as the api_gateway (apiGateway/auth/auth.js).
const isId = (value) => typeof value === "string" && /^[\w-]+$/.test(value);

const invalid = (res) => res.status(400).jsonp("Invalid identifier");

// For router.param
const checkId = (req, res, next, id) => (isId(id) ? next() : invalid(res));

function checkCaller(req, res, next) {
  const caller = req.headers["x-caller-id"];
  return caller === undefined || isId(caller) ? next() : invalid(res);
}

module.exports = { checkId, checkCaller };
