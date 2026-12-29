const Project = require("../controllers/project");

async function requireProjectVersion(req, res, next) {
  const expected = Number(req.headers["x-project-version"]);
  if (!Number.isFinite(expected)) {
    return res.status(428).jsonp("Missing X-Project-Version header");
  }

  const project = req.sharedProject || (await Project.getOne(req.params.user, req.params.project));
  if (!project) return res.status(404).jsonp("Project not found");

  req.projectDoc = project;
  req.expectedVersion = expected;

  next();
}

// For the tools: with an old version, the rules would be checked against tools that whoever asked
// has not seen, and the answer would be about them. Saving compares the version again.
function refuseOldVersion(req, res, next) {
  const { version } = req.projectDoc;
  if (version === req.expectedVersion) return next();
  return res.status(409).jsonp({ message: "Project version conflict", serverVersion: version ?? null });
}

module.exports = { requireProjectVersion, refuseOldVersion };
