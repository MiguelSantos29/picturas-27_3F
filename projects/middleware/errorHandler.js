const { STATUS_CODES } = require("http");

// Last handler of the service: the cause goes to the log and only a general text to whoever
// asked. The four parameters are how Express knows that it handles errors.
module.exports = function errorHandler(err, req, res, _next) {
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(`[projects] ${req.method} ${req.path}:`, err);
  // Too late for another answer: closing tells the other side that this one is not complete
  if (res.headersSent) return res.writableEnded ? undefined : res.destroy();
  return res.status(status).jsonp(status === 500 ? "Internal error" : STATUS_CODES[status]);
};
