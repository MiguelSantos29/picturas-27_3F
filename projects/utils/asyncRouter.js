// A router whose handlers cannot leave an error without an answer. Express 4 does not wait
// for async functions: what they throw would be an unhandled rejection, which stops the
// service for everybody.
const express = require("express");

const METHODS = ["use", "get", "post", "put", "patch", "delete", "all"];

// Hands to `next` whatever the handler throws, now or later
function guard(handler) {
  if (typeof handler !== "function" || handler.length === 4) return handler;
  return async function guarded(req, res, next) {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error ?? new Error("rejected without a reason"));
    }
  };
}

function asyncRouter() {
  const router = express.Router();
  for (const method of METHODS) {
    const register = router[method].bind(router);
    router[method] = (...args) => register(...args.flat(Infinity).map(guard));
  }
  return router;
}

module.exports = { asyncRouter };
