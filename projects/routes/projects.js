
var express = require("express");
var router = express.Router();
const axios = require("axios");
const sharp = require("sharp");

const multer = require("multer");
const FormData = require("form-data");

const fs = require("fs");
const fs_extra = require("fs-extra");
const path = require("path");
const mime = require("mime-types");

const JSZip = require("jszip");

const { v4: uuidv4 } = require('uuid');

const {
  send_msg_tool,
  send_msg_video,
  send_msg_client_preview,
  send_msg_client_preview_error,
  read_msg,
  send_msg_project_op,   
} = require("../utils/project_msg");

const Project = require("../controllers/project");
const Process = require("../controllers/process");
const Result = require("../controllers/result");
const Preview = require("../controllers/preview");
const jwt = require("jsonwebtoken");
const { getCallerId } = require("../utils/caller");
const { ensureEditorSlot, releaseEditorSlot } = require("../utils/presence");
const { extractImageFeatures } = require("../utils/imageFeatures");
const PreviewCache = require("../controllers/previewCache");
const { makePreviewCacheKey, makeToolsFingerprint } = require("../utils/cacheKey");

const {
  get_image_internal_url,
  get_image_public_url,
  post_image,
  delete_image,
  copy_image,
} = require("../utils/imageStorage");

const {
  checkSharePermission,
  requireEditPermission
} = require("../middleware/shareAuth");

const { requireProjectVersion } = require("../middleware/projectVersion");

// Video support
const {
  VIDEO_LIMITS,
  isVideoFile,
  isVideoMedia,
  videoOutputName,
  probeVideoBuffer,
  validateVideo,
  imageTools,
  videoPipeline,
  unsupportedVideoTools,
  validateFrameExtraction,
  insertPipelineTool,
} = require("../utils/video");
const {
  RuleError, checkProfile, prepareTools, hasF3, mergeOf, videoAdded, videoRemoved, presetTools,
  audioOf, audioField, audioIds, dropWithoutTarget, droppedAudios, finalOperations, operationsOf, planMerge, adjustments, mergeDiskBytes, finalName, sizeExceeded,
  videoConversion, appliesToSomething, estimateVideos,
} = require("../utils/toolRules");
const { AUDIO_LIMITS_MB, uploadAudio, readAudio } = require("../utils/audio");
const audioFiles = require("../utils/audioFiles");
const runManager = require("../utils/runs");
const { toolErrorCode } = require("../utils/runErrors");

const storage = multer.memoryStorage();
var upload = multer({ storage: storage });

const key = fs.readFileSync(__dirname + "/../certs/selfsigned.key");
const cert = fs.readFileSync(__dirname + "/../certs/selfsigned.crt");

const https = require("https");
const httpsAgent = new https.Agent({
  rejectUnauthorized: false, // (NOTE: this will disable client verification)
  cert: cert,
  key: key,
});

const users_ms = "https://users:10001/";

const enforcePresenceLimit = require("../middleware/enforcePresenceLimit");
const { checkId, checkCaller } = require("../middleware/checkIds");

router.use(checkCaller);
for (const name of ["user", "owner", "project", "img", "tool", "shareId"]) router.param(name, checkId);

const advanced_tools = [
  "cut_ai",
  "upgrade_ai",
  "bg_remove_ai",
  "text_ai",
  "obj_ai",
  "people_ai",
  "expand_ai",
];

// Conta quantas ferramentas avançadas existem neste projeto (independente de imagens)
function count_advanced_tools(project) {
  const tools = project.tools || [];
  return tools.filter((t) => advanced_tools.includes(t.procedure)).length;
}

const profileOf = async (userId) => (await axios.get(users_ms + `${userId}/type`, { httpsAgent })).data.type;

// The base refuses some pipelines with a text, without a code
class BaseRefusal extends Error {}

// What a route answers when it fails: the code of a broken rule, or its own error
function answerError(res, err, status, message) {
  if (err instanceof BaseRefusal) return res.status(400).jsonp(err.message);
  if (err instanceof RuleError) return res.status(err.status).jsonp({ code: err.code, details: err.details });
  console.error(message, err);
  return res.status(status).jsonp(message);
}

// The profile only matters to the phase 3 tools: the others do not ask for it here
async function checkToolProfile(req, tools) {
  if (hasF3(tools)) checkProfile(tools, await profileOf(getCallerId(req)));
}

function requireOwner(req, res, next) {
  const caller = getCallerId(req);
  if (String(caller) !== String(req.params.user)) {
    return res.status(403).jsonp("Not allowed");
  }
  next();
}

function requireAuth(req, res, next) {
  const caller = getCallerId(req);
  if (!caller) return res.status(401).jsonp("Authentication required");
  next();
}

/**
 * Calcula quantas operações avançadas vão ser usadas *nesta execução*.
 * - totalAdv: nº total de tools avançadas atualmente no projeto
 * - charged: nº de tools avançadas já “pagas” (clamped para nunca ser > totalAdv)
 * - newTools: nº de tools avançadas novas desde a última vez que foram pagas
 * - adv_ops: nº de operações a debitar no users-ms (= newTools * nº de imagens)
 */
function advanced_tool_num(project) {
  const totalAdv = count_advanced_tools(project);
  let charged = project.chargedAdvancedTools || 0;

  // Se o utilizador apagou tools avançadas depois de pagar, 
  // garantimos que charged nunca é maior que o total atual.
  if (charged > totalAdv) charged = totalAdv;

  const newTools = totalAdv - charged;
  const adv_ops = newTools > 0 ? newTools * project.imgs.length : 0;

  return { totalAdv, charged, newTools, adv_ops };
}

function toolsEqual(a, b) {
  const A = Array.isArray(a) ? a.slice() : [];
  const B = Array.isArray(b) ? b.slice() : [];
  if (A.length !== B.length) return false;

  const norm = (t) => ({
    procedure: t.procedure,
    position: t.position,
    params: t.params ?? {},
  });

  // comparar por posição (a tua pipeline é ordenada)
  A.sort((x, y) => (x.position ?? 0) - (y.position ?? 0));
  B.sort((x, y) => (x.position ?? 0) - (y.position ?? 0));

  for (let i = 0; i < A.length; i++) {
    const x = norm(A[i]);
    const y = norm(B[i]);
    if (x.procedure !== y.procedure) return false;
    if ((x.position ?? 0) !== (y.position ?? 0)) return false;

    // comparação estável de params
    if (JSON.stringify(x.params) !== JSON.stringify(y.params)) return false;
  }
  return true;
}


const previewFolder = (ownerId, projectId, previewId = "") =>
  `./images/users/${ownerId}/projects/${projectId}/preview/${previewId}`;

function removePreviewFolder(preview) {
  const folder = path.resolve(__dirname, "..", path.dirname(preview.new_img_uri));
  // Only the folder of one preview, never the whole volume
  if (path.basename(path.dirname(folder)) !== "preview") return;
  fs.rmSync(folder, { recursive: true, force: true });
}

const MAINTENANCE_MS = 60 * 1000;

// Answers of the tools and activity of the video worker. First, what the previous
// process of this service left unfinished.
async function process_msg() {
  const startedAt = new Date();
  for (;;) {
    try {
      await runManager.recover(startedAt);
      break;
    } catch (err) {
      console.error("[process_msg] could not recover the runs:", err);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  setInterval(() => {
    runManager.maintain().catch((err) => console.error("[process_msg] maintenance:", err));
    audioFiles.retryDiscarded().catch((err) => console.error("[process_msg] audios:", err));
  }, MAINTENANCE_MS);

  read_msg(async (msg) => {
    let content;
    try {
      content = JSON.parse(msg.content.toString());
    } catch (err) {
      console.error("[process_msg] invalid message discarded:", err.message);
      return;
    }
    if (content.type === "activity") return runManager.handleActivity(content);
    if (await runManager.handleReply(content)) return;

    const preview = await Process.getOneByMsgId(content.correlationId);
    if (preview) await processPreviewReply(preview, content);
  });
}

async function processPreviewReply(process, reply) {
  const { user_id: ownerId, project_id: projectId, img_id } = process;
  const runnerId = process.runner_id || ownerId;
  const fail = (code, cause) => {
    console.error(`[PREVIEW] msg=${process.msg_id} project=${projectId} img=${img_id} cause=${cause}`);
    send_msg_client_preview_error(`update-client-preview-${uuidv4()}`, new Date().toISOString(), runnerId, code);
  };

  await Process.delete(ownerId, projectId, process._id);
  let sentNext = false;
  try {
    if (reply.status === "cancelled") return;
    const project = await Project.getOne(ownerId, projectId);
    const img = project?.imgs.find((i) => String(i._id) === String(img_id));
    if (!img) return;
    if (reply.status === "error") return fail(toolErrorCode(reply.error, isVideoMedia(img)), reply.error?.message);

    const { type, imageURI } = reply.output;
    // The video worker answers once, for the whole pipeline
    const tools = imageTools(project);
    const next_pos = process.cur_pos + 1;
    const chainEnd = isVideoMedia(img) || next_pos >= tools.length;
    if (type === "text" || chainEnd) await storePreview(project, process, type, imageURI, runnerId);
    if (chainEnd) return;

    const tool = tools[next_pos];
    const next = {
      user_id: ownerId,
      runner_id: runnerId,
      project_id: projectId,
      img_id,
      msg_id: `preview-${uuidv4()}`,
      cur_pos: next_pos,
      og_img_uri: type === "text" ? process.og_img_uri : imageURI,
      new_img_uri: process.new_img_uri,
      cache_key: process.cache_key,
      token: process.token,
    };
    // Making sure database entry is created before sending message to avoid conflicts
    const created = await Process.create(next);
    try {
      await send_msg_tool(next.msg_id, new Date().toISOString(), next.og_img_uri, next.new_img_uri, tool.procedure, tool.params);
      sentNext = true;
    } catch (err) {
      await Process.delete(ownerId, projectId, created._id);
      throw err;
    }
  } catch (err) {
    fail("PROCESSING_FAILED", err.message);
  } finally {
    if (!sentNext) removePreviewFolder(process);
  }
}

// Stores one preview output and sends the browser what the preview has so far
async function storePreview(project, process, type, output_file_uri, runnerId) {
  const { user_id: ownerId, project_id: projectId, img_id } = process;
  const file_path = path.resolve(__dirname, "..", output_file_uri);
  const data = new FormData();
  data.append("file", fs.createReadStream(file_path), path.basename(file_path), mime.lookup(file_path));
  const resp = await post_image(ownerId, projectId, "preview", data);

  await Preview.create({
    type,
    file_name: path.basename(file_path),
    img_key: resp.data.data.imageKey.split("/").pop(),
    img_id,
    project_id: projectId,
    user_id: ownerId,
  });

  const previews = await Preview.getAll(ownerId, projectId);
  const urls = { imageUrl: "", textResults: [] };
  for (const p of previews) {
    // Copied from the volatile stage (preview) to the persistent one (preview_cache)
    try {
      await copy_image(ownerId, projectId, "preview", "preview_cache", p.img_key);
    } catch (e) {
      console.error(`[T-03][CACHE-COPY][FAIL] file=${p.img_key} err=${e.message}`);
    }
    const { data: { url } } = await get_image_public_url(ownerId, projectId, "preview_cache", p.img_key);
    if (p.type === "text") urls.textResults.push(url);
    else {
      urls.imageUrl = url;
      if (p.type === "video") urls.mediaType = "video";
    }
  }

  if (process.cache_key) {
    await PreviewCache.upsert({
      user_id: ownerId,
      project_id: projectId,
      img_id,
      cache_key: process.cache_key,
      img_sha256: project.imgs.find((i) => String(i._id) === String(img_id))?.og_sha256 ?? "",
      image_key: previews.find((p) => p.type !== "text")?.img_key ?? "",
      text_keys: previews.filter((p) => p.type === "text").map((p) => p.img_key),
      duration_ms: process.createdAt ? Date.now() - new Date(process.createdAt).getTime() : null,
    });
  }

  send_msg_client_preview(`update-client-preview-${uuidv4()}`, new Date().toISOString(), runnerId, JSON.stringify(urls));
}

// Previews still being processed: their answers no longer matter
async function dropPreviews(ownerId, projectId) {
  for (const p of await Process.getProject(ownerId, projectId)) {
    await Process.delete(p.user_id, p.project_id, p._id);
    removePreviewFolder(p);
  }
}

// What phase 3 adds to deleting a project: the run stops, and its files and the
// replacement audios go away
async function stopDeletedProject(project) {
  await runManager.cancelOpen(project._id);
  await dropPreviews(project.user_id, project._id);
  await audioFiles.removeAll(project);
}

async function deleteProjectAndResources(userId, projectId) {
  // The project goes first, so that a run that is saving finds it deleted
  const project = await Project.delete(userId, projectId);
  if (!project) return;
  await stopDeletedProject(project);

  const remove = (stage, img_key) =>
    delete_image(userId, projectId, stage, img_key).catch((err) => {
      console.error(`Error deleting ${stage}/${img_key}:`, err.message);
    });

  // apagar imagens
  for (const img of project.imgs) await remove("src", img.og_img_key);

  // apagar resultados
  for (const r of await Result.getAll(userId, projectId)) {
    await remove("out", r.img_key);
    await Result.deleteById(userId, projectId, r._id);
  }

  // apagar previews
  for (const p of await Preview.getAll(userId, projectId)) {
    await remove("preview", p.img_key);
    await Preview.delete(p.user_id, p.project_id, p.img_id);
  }
}

// ================== SHARING / LINKS ==================

// listar links de partilha de um projeto (para o dono)
router.get("/:user/:project/share", requireOwner, async (req, res) => {
  try {
    const project = await Project.getOne(req.params.user, req.params.project);
    if (!project) return res.status(404).jsonp("Project not found");

    const sharedLinks = (project.sharedLinks || []).map((l) => ({
      id: l.id,
      permission: l.permission,
      createdAt: l.createdAt,
      revoked: l.revoked,
    }));

    return res.status(200).jsonp(sharedLinks);
  } catch (err) {
    console.error("Error listing shared links:", err);
    return res.status(500).jsonp("Error listing shared links");
  }
});

// criar um novo link de partilha
router.post("/:user/:project/share", requireOwner, enforcePresenceLimit, requireProjectVersion, async (req, res) => {
  try {
    const permission = req.body.permission === "edit" ? "edit" : "read";

    const newLink = {
      id: uuidv4(),
      permission,
      createdAt: new Date(),
      revoked: false,
    };

    const project = await Project.getOne(req.params.user, req.params.project);
      if (!project) return res.status(404).jsonp("Project not found");

      if (project.dirty) {
        return res.status(409).jsonp({
          message: "Project has unsaved changes",
          code: "UNSAVED_CHANGES",
          serverVersion: project.version ?? null,
        });
      }

    const updated = await Project.addShareLinkIfVersion(
      req.params.user,
      req.params.project,
      newLink,
      req.expectedVersion
    );

    if (!updated) {
      const fresh = await Project.getOne(req.params.user, req.params.project);
      if (!fresh) return res.status(404).jsonp("Project not found");
      return res.status(409).jsonp({
        message: "Project version conflict",
        serverVersion: fresh?.version ?? null,
      });
    }

    res.set("X-Project-Version", String(updated.version));

    const frontendBase = process.env.FRONTEND_BASE_URL || "http://localhost:8080";
    const url = `${frontendBase}/share/${newLink.id}`;

    return res.status(201).jsonp({ ...newLink, url });
  } catch (err) {
    console.error("Error creating shared link:", err);
    return res.status(500).jsonp("Error creating shared link");
  }
});


// resolver um link de partilha (usado por convidados)
router.get("/share/:shareId", async (req, res) => {
  try {
    const project = await Project.getOneByShareId(req.params.shareId);

    if (!project) {
      return res.status(404).jsonp("Share link not found");
    }

    const link = (project.sharedLinks || []).find(
      (l) => l.id === req.params.shareId,
    );

    if (!link) {
      return res.status(404).jsonp("Share link not found");
    }

    if (link.revoked) {
      return res.status(410).jsonp("Share link revoked");
    }

    return res.status(200).jsonp({
      projectId: project._id,
      ownerId: project.user_id,
      permission: link.permission,
      projectName: project.name,

    });
  } catch (err) {
    console.error("Error resolving share link:", err);
    return res.status(500).jsonp("Error resolving share link");
  }
});

// devolver projeto completo (imgs + tools) via shareId, sem precisar do owner
router.get("/share/:shareId/project", requireAuth,async (req, res) => {
  try {
    const project = await Project.getOneByShareId(req.params.shareId);

    if (!project) {
      return res.status(404).jsonp("Share link not found");
    }

    const link = (project.sharedLinks || []).find(
      (l) => l.id === req.params.shareId,
    );

    if (!link) {
      return res.status(404).jsonp("Share link not found");
    }

    if (link.revoked) {
      return res.status(410).jsonp("Share link revoked");
    }

    // estrutura semelhante ao GET "/:user/:project"
    const response = {
      _id: project._id,
      user_id: project.user_id,
      name: project.name,
      tools: project.tools,
      imgs: [],
      permission: link.permission,
      version: project.version, 

    };

    // tentar usar resultados mais recentes
    const committed = project.committedToken || 0;
    const results = await Result.getAllByToken(project.user_id, project._id, committed);
    const imageResults = results.filter((r) => r.type !== "text");

    if (imageResults.length > 0) {
      // usar imagens editadas
      for (const r of imageResults) {
        try {
          const resp = await get_image_public_url(
            r.user_id,
            r.project_id,
            "out",
            r.img_key,
          );
          const url = resp.data.url;

          response.imgs.push({
            _id: String(r._id),
            result_id: String(r._id),
            og_img_id: r.img_id,
            media_type: ["video", "audio"].includes(r.type) ? r.type : "image",
            name: r.file_name,
            url,
          });
        } catch (err) {
          console.error("Error getting result image url for shared project:", err);
          return res.status(500).jsonp("Error getting image url");
        }
      }
    } else {
      // fallback: imagens originais
      for (const img of project.imgs) {
        try {
          const resp = await get_image_public_url(
            project.user_id,
            project._id,
            "src",
            img.og_img_key,
          );
          const url = resp.data.url;

          response.imgs.push({
            _id: img._id,
            name: path.basename(img.og_uri),
            media_type: img.media_type || "image",
            video: img.video,
            url,
          });
        } catch (err) {
          console.error("Error getting image url for shared project:", err);
          return res.status(500).jsonp("Error getting image url");
        }
      }
    }

    return res.status(200).jsonp(response);
  } catch (err) {
    console.error("Error getting shared project:", err);
    return res.status(500).jsonp("Error getting shared project");
  }
});

// revogar um link de partilha
router.delete("/:user/:project/share/:shareId", requireOwner, enforcePresenceLimit, requireProjectVersion, async (req, res) => {
  try {
    const { user, project, shareId } = req.params;
    const expected = req.expectedVersion;

    //  valida que o link existe no projeto carregado
    const link = req.projectDoc?.sharedLinks?.find((l) => l.id === shareId);
    if (!link) return res.status(404).jsonp("Share link not found");
    if (link.revoked) return res.status(410).jsonp("Share link revoked");

    const updated = await Project.revokeShareLinkIfVersion(user, project, shareId, expected);

    if (!updated) {
      const fresh = await Project.getOne(user, project);
      if (!fresh) return res.status(404).jsonp("Project not found");

      // conflito de versão
      if (fresh.version !== expected) {
        return res.status(409).jsonp({
          message: "Project version conflict",
          serverVersion: fresh.version,
        });
      }

      // mesma versão mas não atualizou -> link não existe / já revogado
      return res.status(404).jsonp("Share link not found");
    }

    res.set("X-Project-Version", String(updated.version));
    return res.sendStatus(204);
  } catch (err) {
    console.error("Error revoking share link:", err);
    return res.status(500).jsonp("Error revoking share link");
  }
});


// ================== FIM SHARING ==================

// Get list of all projects from a user
router.get("/:user", (req, res, next) => {
  Project.getAll(req.params.user)
    .then((projects) => {
      const ans = [];

      for (let p of projects) {
        ans.push({
          _id: p._id,
          name: p.name,
          version: p.version
        });
      }

      res.status(200).jsonp(ans);
    })
    .catch((_) => res.status(500).jsonp("Error acquiring user's projects"));
});

// Get a specific user's project
router.get("/:user/:project", checkSharePermission, async (req, res, next) => {
  try {
    // só conta como “colaborador” se puder editar (dono ou share edit)
    const canEdit = !req.sharedPermission || req.sharedPermission === "edit";

    if (canEdit) {
      const ownerId = req.params.user;
      const projectId = req.params.project;
      console.log("[GET /:user/:project headers]", {
        hasAuth: !!req.headers.authorization,
        authStart: req.headers.authorization?.slice(0, 20),
        caller: getCallerId(req),
      });

      const callerId = getCallerId(req);
      if (!callerId) {
        return res.status(401).jsonp("Authentication required");
      }

      const result = await ensureEditorSlot({ ownerId, projectId, callerId });
      if (!result.ok) {
        return res.status(429).jsonp({
          message: "Too many active editors for this project",
          active: result.active,
          limit: result.limit,
        });
      }
    }

    return next();
  } catch (e) {
    console.error("Presence limit error on GET /:user/:project:", e);
    return res.status(500).jsonp("Error checking presence limit");
  }
}, (req, res, next) => {
  Project.getOne(req.params.user, req.params.project)
    .then(async (project) => {
      const response = {
        _id: project._id,
        name: project.name,
        tools: project.tools,
        imgs: [],
        // For the name of the file in the screen
        audios: project.audios
          .filter(({ _id }) => audioIds(project.tools).includes(String(_id)))
          .map(({ _id, name, duration }) => ({ _id, name, duration })),
        version: project.version,
      };

      for (let img of project.imgs) {
        try {
          const resp = await get_image_public_url(
            req.params.user,
            req.params.project,
            "src",
            img.og_img_key
          );
          const url = resp.data.url;

          response["imgs"].push({
            _id: img._id,
            name: path.basename(img.og_uri),
            media_type: img.media_type || "image",
            video: img.video,
            url: url,
          });
        } catch (_) {
          res.status(404).jsonp(`Error acquiring image's url`);
          return;
        }
      }

      res.status(200).jsonp(response);
    })
    .catch((_) => res.status(501).jsonp(`Error acquiring user's project`));
});

// Get a specific project's image
router.get("/:user/:project/img/:img", checkSharePermission, async (req, res, next) => {
  Project.getOne(req.params.user, req.params.project)
    .then(async (project) => {
      try {
        const img = project.imgs.filter((i) => i._id == req.params.img)[0];
        const resp = await get_image_public_url(
          req.params.user,
          req.params.project,
          "src",
          img.og_img_key
        );
        res.status(200).jsonp({
          _id: img._id,
          name: path.basename(img.og_uri),
            media_type: img.media_type || "image",
            video: img.video,
          url: resp.data.url,
        });
      } catch (_) {
        res.status(404).jsonp("No image with such id.");
      }
    })
    .catch((_) => res.status(501).jsonp(`Error acquiring user's project`));
});

// Get project images
router.get("/:user/:project/imgs", checkSharePermission, async (req, res, next) => {
  Project.getOne(req.params.user, req.params.project)
    .then(async (project) => {
      try {
        const ans = [];

        for (let img of project.imgs) {
          try {
            const resp = await get_image_public_url(
              req.params.user,
              req.params.project,
              "src",
              img.og_img_key
            );
            const url = resp.data.url;

            ans.push({
              _id: img._id,
              name: path.basename(img.og_uri),
            media_type: img.media_type || "image",
            video: img.video,
              url: url,
            });
          } catch (_) {
            res.status(404).jsonp(`Error acquiring image's url`);
            return;
          }
        }
        res.status(200).jsonp(ans);
      } catch (_) {
        res.status(404).jsonp("No image with such id.");
      }
    })
    .catch((_) => res.status(501).jsonp(`Error acquiring user's project`));
});

// Get results of processing a project
router.get("/:user/:project/process", checkSharePermission, (req, res, next) => {
  // Getting last processed request from project in order to get their result's path
  Project.getOne(req.params.user, req.params.project)
    .then(async (_) => {
      const zip = new JSZip();
      const project = await Project.getOne(req.params.user, req.params.project);
      const committed = project.committedToken || 0;
      const results = await Result.getAllByToken(req.params.user, req.params.project, committed);

      const result_path = `/../images/users/${req.params.user}/projects/${req.params.project}/tmp`;

      fs.mkdirSync(path.join(__dirname, result_path), { recursive: true });

      for (let r of results) {
        const res_path = path.join(__dirname, result_path, r.file_name);

        const resp = await get_image_internal_url(
          r.user_id,
          r.project_id,
          "out",
          r.img_key
        );
        const url = resp.data.url;

        const file_resp = await axios.get(url, { responseType: "stream" });
        const writer = fs.createWriteStream(res_path);

        // Use a Promise to handle the stream completion
        await new Promise((resolve, reject) => {
          writer.on("finish", resolve);
          writer.on("error", reject);
          file_resp.data.pipe(writer); // Pipe AFTER setting up the event handlers
        });

        const fs_res = fs.readFileSync(res_path);
        zip.file(r.file_name, fs_res);
      }

      fs.rmSync(path.join(__dirname, result_path), {
        recursive: true,
        force: true,
      });

      const ans = await zip.generateAsync({ type: "blob" });

      res.type(ans.type);
      res.set(
        "Content-Disposition",
        `attachment; filename=user_${req.params.user}_project_${req.params.project}_results.zip`
      );
      const b = await ans.arrayBuffer();
      res.status(200).send(Buffer.from(b));
    })
    .catch((_) =>
      res.status(601).jsonp(`Error acquiring project's processing result`)
    );
});


// Get results of processing a project
router.get("/:user/:project/process/url", checkSharePermission, async (req, res) => {
  try {
    const project = await Project.getOne(req.params.user, req.params.project);
    const committed = project.committedToken || 0;

    const results = await Result.getAllByToken(req.params.user, req.params.project, committed);

    const ans = { imgs: [], texts: [] };
    for (const r of results) {
      const resp = await get_image_public_url(r.user_id, r.project_id, "out", r.img_key);
      const url = resp.data.url;

      if (r.type === "text") ans.texts.push({ og_img_id: r.img_id, name: r.file_name, url });
      else ans.imgs.push({ result_id: String(r._id), og_img_id: r.img_id, name: r.file_name, url, type: r.type });
    }

    return res.status(200).jsonp(ans);
  } catch (e) {
    return res.status(601).jsonp("Error acquiring project's processing result");
  }
});



// Last run of a project
router.get("/:user/:project/process/run", checkSharePermission, async (req, res) => {
  try {
    if (!(await Project.exists(req.params.user, req.params.project))) return res.status(404).jsonp("Project not found");
    return res.status(200).jsonp(await runManager.latest(req.params.project, getCallerId(req)));
  } catch (err) {
    console.error("Error getting the last run:", err);
    return res.status(500).jsonp("Error getting the last run");
  }
});

// Get number of advanced tools used in a project
router.get("/:user/:project/advanced_tools", checkSharePermission, (req, res, next) => {
  Project.getOne(req.params.user, req.params.project)
    .then((project) => {
      const { adv_ops } = advanced_tool_num(project);
      // nº de operações avançadas que ESTA execução iria gastar
      res.status(200).jsonp(adv_ops);
    })
    .catch((_) => res.status(501).jsonp(`Error acquiring user's project`));
});

// Create new project
router.post("/:user", (req, res, next) => {
  const project = {
    name: req.body.name,
    user_id: req.params.user,
    imgs: [],
    tools: [],
  };

  Project.create(project)
    .then((project) => res.status(201).jsonp(project))
    .catch((_) => res.status(502).jsonp(`Error creating new project`));
});

// Preview an image
router.post("/:user/:project/preview/:img", checkSharePermission, requireEditPermission, enforcePresenceLimit, (req, res, next) => {
  const ownerId = req.params.user;
  const runnerUserId = getCallerId(req);

  Project.getOne(ownerId, req.params.project)
    .then(async (project) => {
      if (project.tools.length === 0) {
        return res.status(400).jsonp("No tools selected");
      }

      const pipelineError = validateFrameExtraction(project.tools);
      if (pipelineError) return res.status(400).jsonp(pipelineError);

      const previewImg = project.imgs.filter((i) => i._id == req.params.img)[0];
      if (!previewImg) {
        return res.status(404).jsonp("No image with such id.");
      }
      const previewIsVideo = isVideoMedia(previewImg);

      if (previewIsVideo) {
        const bad = unsupportedVideoTools(project);
        if (bad.length > 0) {
          return res
            .status(400)
            .jsonp(`Effects not available for video: ${[...new Set(bad)].join(", ")}`);
        }
      }

      // video: the whole pipeline goes in one message to the video worker,
      // which only processes the initial excerpt
      const tool = previewIsVideo ? { procedure: "video" } : imageTools(project)[0];
      if (!tool) {
        return res.status(400).jsonp("No tools selected");
      }

      const tool_name = tool.procedure;
      const params = tool.params;

      const img = project.imgs.filter((i) => i._id == req.params.img)[0];

      const orderedTools = [...project.tools].sort((a,b) => a.position - b.position);
      // The merge, the audio of the final video and the conversion do not change the preview of a video
      const cacheKey = makePreviewCacheKey(img.og_sha256,
        orderedTools.filter((tool) => !["merge", "convert"].includes(tool.procedure) && tool.params?.target !== "final"));
      // Extracting shows the video with its own sound (REQ-F3-COM-020)
      const own = previewIsVideo ? audioOf(orderedTools, img) : null;
      const audioTool = own?.procedure === "audio_extract" ? null : own;

      console.log(
        `[T-03][PREVIEW] req user=${ownerId} project=${req.params.project} img=${req.params.img} key=${cacheKey.slice(0,8)} tools=${orderedTools.length}`
      );

      const cached = await PreviewCache.getByKey(ownerId, cacheKey);
      if (cached) {
        // gerar URLs atuais (assinadas) a partir das keys guardadas
        const urls = { imageUrl: "", textResults: [] };
        if (previewIsVideo && !project.tools.some((tool) => tool.procedure === "extract_frames")) {
          urls.mediaType = "video";
        }
        if (cached.image_key) {
          const u = await get_image_public_url(ownerId, req.params.project, "preview_cache", cached.image_key);
          urls.imageUrl = u.data.url;
        }
        for (const tk of cached.text_keys || []) {
          const u = await get_image_public_url(ownerId, req.params.project, "preview_cache", tk);
          urls.textResults.push(u.data.url);
        }

        await PreviewCache.touchHit(ownerId, cacheKey);

        console.log(
          `[T-03][PREVIEW][HIT] key=${cacheKey.slice(0,8)} imgSha=${img.og_sha256?.slice(0,8)}`
        );

        // envia imediatamente para o runner (cumpre performance)
        send_msg_client_preview(
          `update-client-preview-${uuidv4()}`,
          new Date().toISOString(),
          runnerUserId,
          JSON.stringify(urls)
        );
        return res.sendStatus(200);
      }

      console.log(
        `[T-03][PREVIEW][MISS] key=${cacheKey.slice(0,8)} -> processing`
      );

      const prev_preview = await Preview.getAll(
        ownerId,
        req.params.project
      );

      console.log(
        `[T-03][PREVIEW][CLEAN] deleting previous previews count=${prev_preview.length}`
      );

      for (let p of prev_preview) {
        console.log(`[T-03][PREVIEW][CLEAN] delete key=${p.img_key}`);
        await delete_image(
          ownerId,
          req.params.project,
          "preview",
          p.img_key
        );
        await Preview.delete(
          ownerId,
          req.params.project,
          p.img_id
        );
      }

      // Each preview has its own folder, apart from any run
      const previewId = uuidv4();
      const msg_id = `preview-${previewId}`;
      const timestamp = new Date().toISOString();
      const folder = previewFolder(ownerId, req.params.project, previewId);
      fs.mkdirSync(path.resolve(__dirname, "..", folder, "src"), { recursive: true });
      const og_img_uri = `${folder}/src/${path.basename(img.og_uri)}`;
      const img_id = img._id;

      const resp = await get_image_internal_url(
        ownerId,
        req.params.project,
        "src",
        img.og_img_key
      );
      const url = resp.data.url;

      const img_resp = await axios.get(url, { responseType: "stream" });
      const writer = fs.createWriteStream(path.resolve(__dirname, "..", og_img_uri));

      await new Promise((resolve, reject) => {
        writer.on("finish", resolve);
        writer.on("error", reject);
        img_resp.data.on("error", reject);
        img_resp.data.pipe(writer);
      });

      const new_img_uri = `${folder}/${path.basename(img.new_uri)}`;

      const audio = audioField(audioTool, () => `${folder}/src/audio`);
      if (audio.audio?.uri) {
        try {
          await audioFiles.copyAudio(project, audioTool.params.audioId, audio.audio.uri);
        } catch (err) {
          console.error(`[PREVIEW] project=${req.params.project} audio cannot be copied:`, err.message);
          removePreviewFolder({ new_img_uri });
          return res.status(503).jsonp({ code: "SOURCE_UNAVAILABLE" });
        }
      }

      const process = {
        user_id: ownerId,        
        runner_id: runnerUserId,  
        project_id: req.params.project,
        img_id: img_id,
        msg_id: msg_id,
        cur_pos: 0,
        og_img_uri: og_img_uri,
        new_img_uri: new_img_uri,
        cache_key: cacheKey,
        token: project.activeToken || 0,
      };

      Process.create(process)
        .then(async () => {
          if (previewIsVideo) {
            await send_msg_video(msg_id, {
              mode: "effects", preview: true, previewId, jobId: msg_id, imgId: req.params.img,
              input: og_img_uri,
              tools: videoPipeline(project, req.params.img), ...audio,
              output: { format: "mp4", quality: "medium", allowCopy: false, uri: new_img_uri },
              progress: { user: runnerUserId, projectId: req.params.project, imgId: req.params.img },
            });
          } else {
            await send_msg_tool(msg_id, timestamp, og_img_uri, new_img_uri, tool_name, params);
          }
          res.sendStatus(201);
        })
        .catch((err) => {
          console.error("[PREVIEW][Process.create] error:", err);
          removePreviewFolder(process);
          return res.status(500).jsonp("Error creating preview process request");
        });
    })
    .catch((err) => {
      console.error("[PREVIEW] error:", err);
      res.status(501).jsonp(`Error acquiring user's project`);
    });
});

// Shared upload logic for project media (images and videos).
// `kind` is "image" or "video"; each endpoint only accepts its own kind.
function addProjectMedia(kind) {
  return async (req, res) => {
    console.log(`PROJECTS-MS /:user/:project/${kind === "video" ? "video" : "img"} HIT, file =`, !!req.file);
    if (!req.file) {
      res.status(400).jsonp("No file found");
      return;
    }

    const fileIsVideo = isVideoFile(req.file.originalname, req.file.mimetype);
    if (kind === "image" && fileIsVideo) {
      return res.status(400).jsonp("Videos must be uploaded through the /video endpoint.");
    }
    if (kind === "video" && !fileIsVideo) {
      return res.status(400).jsonp("Only video files (.mp4, .mov, .webm) can be uploaded here.");
    }

    Project.getOne(req.params.user, req.params.project)
      .then(async (project) => {
        const same_name_img = project.imgs.filter(
          (i) => path.basename(i.og_uri) == req.file.originalname
        );

        if (same_name_img.length > 0) {
          res
            .status(400)
            .jsonp(`This project already has ${kind === "video" ? "a video" : "an image"} with that name.`);
          return;
        }

        // Validate the video before storing it
        const isVideo = kind === "video";
        let videoMeta = null;
        if (isVideo) {
          let userType = "anonymous";
          try {
            const r = await axios.get(users_ms + `${getCallerId(req)}/type`, { httpsAgent });
            userType = r.data.type;
          } catch (_) {}

          try {
            videoMeta = await probeVideoBuffer(req.file.buffer, req.file.originalname);
          } catch (e) {
            return res.status(400).jsonp(e.message);
          }

          const reason = validateVideo(videoMeta, req.file.originalname, req.file.mimetype, userType);
          if (reason) {
            return res.status(400).jsonp(reason);
          }
        }

        try {
          const data = new FormData();
          data.append("file", req.file.buffer, {
            filename: req.file.originalname,
            contentType: req.file.mimetype,
          });
          const resp = await post_image(
            req.params.user,
            req.params.project,
            "src",
            data
          );

          const og_key_tmp = resp.data.data.imageKey.split("/");
          const og_key = og_key_tmp[og_key_tmp.length - 1];

          try {
            const og_uri = `./images/users/${req.params.user}/projects/${req.params.project}/src/${req.file.originalname}`;
            // the edited video is always MP4
            const out_name = isVideo ? videoOutputName(req.file.originalname) : req.file.originalname;
            const new_uri = `./images/users/${req.params.user}/projects/${req.params.project}/out/${out_name}`;

            const crypto = require("crypto");
            const sha = crypto.createHash("sha256").update(req.file.buffer).digest("hex");

            // Insert new image
            project["imgs"].push({
              og_uri: og_uri,
              new_uri: new_uri,
              og_img_key: og_key,
              og_sha256: sha,
              media_type: isVideo ? "video" : "image",
              size_bytes: isVideo ? undefined : req.file.size,
              video: videoMeta || undefined,
            });
            if (isVideo) videoAdded(project.tools, project.imgs.at(-1)._id);

            const updated = await Project.updateIfVersion(
              req.params.user,
              req.params.project,
              project,
              req.expectedVersion
            );

            if (!updated) {
              const fresh = await Project.getOne(req.params.user, req.params.project);
              return res.status(409).jsonp({
                message: "Project version conflict",
                serverVersion: fresh?.version ?? null,
              });
            }

            res.set("X-Project-Version", String(updated.version));
            return res.sendStatus(204);

          } catch (_) {
            res.status(501).jsonp(`Updating project information`);
          }
        } catch (_) {
          res.status(501).jsonp(`Error storing image`);
        }
      })
      .catch((_) => res.status(501).jsonp(`Error acquiring user's project`));
  };
}

// Add new image to a project
router.post(
  "/:user/:project/img", checkSharePermission, requireEditPermission, enforcePresenceLimit, requireProjectVersion, upload.single("image"),
  addProjectMedia("image")
);

// Add new video to a project
router.post(
  "/:user/:project/video", checkSharePermission, requireEditPermission, enforcePresenceLimit, requireProjectVersion, upload.single("video"),
  addProjectMedia("video")
);

// Size limit of who uploads, known before the file is read
async function limitAudio(req, res, next) {
  try {
    const profile = await profileOf(getCallerId(req));
    if (!AUDIO_LIMITS_MB[profile]) throw new RuleError("PROFILE_NOT_ALLOWED");
    req.maxAudioMB = AUDIO_LIMITS_MB[profile];
    req.maxAudioBytes = req.maxAudioMB * 1024 * 1024;
    return next();
  } catch (err) {
    return answerError(res, err, 500, "Error checking the profile");
  }
}

// Replacement audio, for the tool that is added afterwards. It does not change the
// project, so it needs no version. Nothing reads it back (REQ-F3-AUDIO-026).
router.post(
  "/:user/:project/audio", checkSharePermission, requireEditPermission, enforcePresenceLimit, limitAudio,
  (req, res, next) => uploadAudio(req, res, (err) => (err ? res.status(400).jsonp({ code: "INVALID_PARAMETERS" }) : next())),
  async (req, res) => {
    const { user, project } = req.params;
    try {
      if (!(await Project.exists(user, project))) return res.status(404).jsonp("Project not found");
      if (!req.file) throw new RuleError("UNSUPPORTED_AUDIO");
      const { size } = req.file;
      if (size > req.maxAudioBytes) throw sizeExceeded(size, req.maxAudioMB);
      const audio = await readAudio(req.file.path);
      if (!audio) throw new RuleError("UNSUPPORTED_AUDIO");

      // multer reads the name as latin1
      const name = path.basename(Buffer.from(req.file.originalname, "latin1").toString("utf8")).slice(0, 200);
      const data = new FormData();
      data.append("file", fs.createReadStream(req.file.path), { filename: "audio", contentType: audio.mime });
      const stored = await post_image(user, project, "audio", data);
      const key = stored.data.data.imageKey.split("/").pop();
      const updated = await Project.addAudio(user, project, { name, key, duration: audio.duration, size_bytes: size })
        .catch(async (err) => { await delete_image(user, project, "audio", key).catch(() => {}); throw err; });
      if (!updated) { // deleted meanwhile
        await delete_image(user, project, "audio", key);
        return res.status(404).jsonp("Project not found");
      }
      const { _id } = updated.audios.find((a) => a.key === key);
      return res.status(201).jsonp({ audioId: String(_id), name, duration: audio.duration, size_bytes: size });
    } catch (err) {
      return answerError(res, err, 500, "Error storing the audio");
    } finally {
      if (req.file) fs.rmSync(req.file.path, { force: true });
    }
  }
);

// Add new tool to a project
router.post("/:user/:project/tool", checkSharePermission, requireEditPermission, enforcePresenceLimit, requireProjectVersion, (req, res, next) => {
  // Reject posts to tools that don't fullfil the requirements
  if (!req.body.procedure || !req.body.params) {
    res
      .status(400)
      .jsonp(`A tool should have a procedure and corresponding parameters`);
    return;
  }

  let required_types = ["free", "premium"];

  if (!advanced_tools.includes(req.body.procedure))
    required_types.push("anonymous");

  const callerId = getCallerId(req);

  axios
    .get(users_ms + `${callerId}/type`, { httpsAgent })
    .then((resp) => {
      // Check user type before proceeding
      if (!required_types.includes(resp.data.type)) {
        return res.status(403).jsonp(`User type can't use this tool`);
      }

      // Get project and insert new tool
      Project.getOne(req.params.user, req.params.project)
        .then(async (project) => {
          const tool = { procedure: req.body.procedure, params: req.body.params };
          const tools = prepareTools(insertPipelineTool(project.tools, tool), project.imgs, project.tools, project.audios);
          await checkToolProfile(req, tools);
          const pipelineError = validateFrameExtraction(tools);
          if (pipelineError) return res.status(400).jsonp(pipelineError);
          project.tools = tools;

          const updated = await Project.updateIfVersion(
            req.params.user,
            req.params.project,
            project,
            req.expectedVersion
          );

          if (!updated) {
            const fresh = await Project.getOne(req.params.user, req.params.project);
            return res.status(409).jsonp({
              message: "Project version conflict",
              serverVersion: fresh?.version ?? null,
            });
          }

          await runManager.cancelOpen(req.params.project);
          res.set("X-Project-Version", String(updated.version));

          // evento para co-edição
          send_msg_project_op({
            projectId: req.params.project,
            ownerId: req.params.user,
            op: {
              opId: req.headers["x-op-id"] || null,
              type: "TOOL_ADDED",
              actorId: getCallerId(req),
              baseVersion: req.expectedVersion,
              newVersion: updated.version,
              payload: { tools: updated.tools }, // insertion may move the terminal extractor
            },
          });

          return res.sendStatus(204);
        })
        .catch((err) => answerError(res, err, 501, `Error acquiring user's project`));
    })
    .catch(() => res.status(401).jsonp(`Error accessing users-ms`));
});

// Reorder tools of a project
router.post(
  "/:user/:project/reorder",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  requireProjectVersion,
  (req, res) => {
    Project.getOne(req.params.user, req.params.project)
      .then(async (project) => {
        // A list has the tools of this project; a preset brings them from another one
        const isPreset = req.body?.source === "preset";
        const sent = isPreset ? req.body.tools : req.body;
        if (!Array.isArray(sent)) return res.status(400).jsonp("Tools must be an array");
        const { tools: kept, omitted } = isPreset ? presetTools(sent) : { tools: sent };
        if (isPreset && kept.length === 0) {
          res.set("X-Project-Version", String(project.version));
          return res.status(200).jsonp({ omitted, applied: false });
        }
        const tools = prepareTools(kept.map((tool, position) => ({ ...tool, position })), project.imgs, project.tools, project.audios);
        await checkToolProfile(req, tools);
        const pipelineError = validateFrameExtraction(tools);
        if (pipelineError) return res.status(400).jsonp(pipelineError);
        const dropped = droppedAudios(project.tools, tools);
        project.tools = tools;

        const updated = await Project.updateIfVersion(
          req.params.user,
          req.params.project,
          project,
          req.expectedVersion,
          dropped
        );

        if (!updated) {
          const fresh = await Project.getOne(req.params.user, req.params.project);
          return res.status(409).jsonp({
            message: "Project version conflict",
            serverVersion: fresh?.version ?? null,
          });
        }

        await runManager.cancelOpen(req.params.project);
        await audioFiles.removeDiscarded(updated);
        res.set("X-Project-Version", String(updated.version));

        send_msg_project_op({
          projectId: req.params.project,
          ownerId: req.params.user,
          op: {
            opId: req.headers["x-op-id"] || null,
            type: "TOOLS_REORDERED",
            actorId: getCallerId(req),
            baseVersion: req.expectedVersion,
            newVersion: updated.version,
            payload: { tools: project.tools }, // já com positions
          },
        });

        return isPreset ? res.status(200).jsonp({ omitted, applied: true }) : res.sendStatus(204);
      })
      .catch((err) => answerError(res, err, 501, `Error acquiring user's project`));
  }
);

// Videos added before phase 3 have no rotation stored, and their size may be wrong
async function readMissingVideoInfo(project) {
  for (const img of project.imgs.filter((i) => isVideoMedia(i) && i.video?.rotation === undefined)) {
    try {
      const { data } = await get_image_internal_url(project.user_id, project._id, "src", img.og_img_key);
      const file = await axios.get(data.url, { responseType: "arraybuffer" });
      img.video = await probeVideoBuffer(Buffer.from(file.data), path.basename(img.og_uri));
    } catch (error) {
      console.error(`[RULES] could not read video ${img._id}:`, error.message);
      throw new RuleError("SOURCE_UNAVAILABLE", undefined, 503);
    }
    await Project.setVideoInfo(project._id, img._id, img.video);
  }
}

// What a run of `project` with these tools does, or the reason to refuse it. The run and
// its estimate share it: the same checks and the same number of operations.
async function planRun(project, callerId) {
  const { tools } = project;
  const pipelineError = validateFrameExtraction(tools);
  if (pipelineError) throw new BaseRefusal(pipelineError);
  const profile = hasF3(tools) ? await profileOf(callerId) : null;
  checkProfile(tools, profile);
  if (mergeOf(tools) || videoConversion(tools)) await readMissingVideoInfo(project);
  const merge = planMerge(tools, project.imgs, profile);

  if (project.imgs.some(isVideoMedia)) {
    const bad = unsupportedVideoTools(project);
    if (bad.length > 0) throw new BaseRefusal(`Effects not available for video: ${[...new Set(bad)].join(", ")}`);
  }
  if (hasF3(tools)) {
    if (!appliesToSomething(tools, project.imgs)) throw new RuleError("INSUFFICIENT_INPUTS");
  } else if (!project.imgs.some(isVideoMedia) && imageTools(project).length === 0) {
    throw new BaseRefusal("The pipeline only has video effects and the project has no videos");
  }
  // Each effect applied to a video counts as one operation; an AI tool is paid once
  const { adv_ops, charged, newTools } = advanced_tool_num(project);
  return { merge, charged, newTools, operations: adv_ops + operationsOf(tools, project.imgs) };
}

// What a run would cost and do, without charging or saving anything. `tools` is a
// configuration not saved yet; without it, the one of the project is used.
router.post("/:user/:project/process/estimate", checkSharePermission, requireEditPermission, async (req, res) => {
  try {
    const project = await Project.getOne(req.params.user, req.params.project);
    if (!project) return res.status(404).jsonp("Project not found");
    const sent = req.body?.tools;
    if (sent !== undefined && !Array.isArray(sent)) return res.status(400).jsonp("Tools must be an array");
    if (sent?.some((tool) => typeof tool?.procedure !== "string")) return res.status(400).jsonp("Invalid tool");

    const callerId = getCallerId(req);
    const profile = await profileOf(callerId);
    const { maxDurationS = null, maxSizeMB = null } = VIDEO_LIMITS[profile] ?? {};
    const limits = { durationS: maxDurationS, sizeMB: maxSizeMB, audioMB: AUDIO_LIMITS_MB[profile] ?? null };
    const stored = project.tools.map((tool) => tool.toObject());
    // In the order they are listed. Without tools it only gives the limits.
    const tools = prepareTools(sent?.map((tool, position) => ({ ...tool, position })) ?? stored, project.imgs, stored, project.audios);
    if (tools.length === 0) return res.status(200).jsonp({ operations: 0, limits });

    const { user_id, _id, imgs, chargedAdvancedTools } = project;
    const { merge, operations } = await planRun({ user_id, _id, imgs, chargedAdvancedTools, tools }, callerId);
    const videos = estimateVideos(tools, imgs, merge);
    return res.status(200).jsonp({
      operations, limits,
      ...(videos && { videos }),
      ...(merge && { totalDuration: merge.totalDuration, totalBytes: merge.totalBytes, adjustments: adjustments(merge) }),
    });
  } catch (err) {
    return answerError(res, err, 500, "Error estimating the run");
  }
});

// Process a specific project
router.post("/:user/:project/process", checkSharePermission, requireEditPermission, enforcePresenceLimit, requireProjectVersion, async (req, res) => {
  const ownerId = req.params.user;

  try {
    const project = await Project.getOne(ownerId, req.params.project);
    if (!project) return res.status(404).jsonp("Project not found");
    if (project.tools.length === 0) return res.status(400).jsonp("No tools selected");

    const { merge, charged, newTools, operations } = await planRun(project, getCallerId(req));
    // T-03 short-circuit: no worker events will follow, so the answer says it is done
    if (operations === 0 && (await runManager.nothingChanged(project, makeToolsFingerprint))) {
      res.set("X-Project-Version", String(project.version));
      return res.status(201).json({ completed: true });
    }

    const { status, body, version } = await runManager.start({
      ownerId,
      projectId: req.params.project,
      startedBy: getCallerId(req),
      expectedVersion: req.expectedVersion,
      aiOpsPerImage: newTools,
      chargedAdvancedTools: charged + newTools,
      project,
      ...(merge && {
        final: { name: finalName(project.name, videoConversion(project.tools)?.format), order: merge.videos.map(({ img }) => String(img._id)), ops: finalOperations(project.tools, project.imgs) },
        diskBytes: mergeDiskBytes(project.tools, project.imgs, merge, project.audios),
      }),
    });
    if (version !== undefined) res.set("X-Project-Version", String(version));
    return res.status(status).jsonp(body);
  } catch (err) {
    return answerError(res, err, 500, "Error processing project");
  }
});

// Update a specific project
router.put(
  "/:user/:project",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  requireProjectVersion,
  (req, res) => {
    Project.getOne(req.params.user, req.params.project)
      .then(async (project) => {
        project.name = req.body.name || project.name;

        const updated = await Project.updateIfVersion(
          req.params.user,
          req.params.project,
          project,
          req.expectedVersion
        );

        if (!updated) {
          const fresh = await Project.getOne(req.params.user, req.params.project);
          return res.status(409).jsonp({
            message: "Project version conflict",
            serverVersion: fresh?.version ?? null,
          });
        }

        res.set("X-Project-Version", String(updated.version));
        return res.sendStatus(204);
      })
      .catch(() => res.status(501).jsonp(`Error acquiring user's project`));
  }
);

// Update a tool from a specific project
router.put(
  "/:user/:project/tool/:tool",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  requireProjectVersion,
  (req, res) => {
    Project.getOne(req.params.user, req.params.project)
      .then(async (project) => {
        try {
          const tool_pos = project.tools.findIndex((i) => i._id == req.params.tool);
          const prev_tool = project.tools[tool_pos];
          const before = project.tools.map((tool) => tool.toObject());

          project.tools[tool_pos] = {
            position: prev_tool.position,
            procedure: prev_tool.procedure,
            params: req.body.params,
            _id: prev_tool._id,
          };

          const tools = prepareTools(project.tools.map((tool) => tool.toObject()), project.imgs, before, project.audios);
          await checkToolProfile(req, tools);
          const pipelineError = validateFrameExtraction(tools);
          if (pipelineError) return res.status(400).jsonp(pipelineError);
          project.tools = tools;
          const { params } = tools.find((i) => i._id == req.params.tool);

          const updated = await Project.updateIfVersion(
            req.params.user,
            req.params.project,
            project,
            req.expectedVersion,
            droppedAudios(before, tools)
          );

          if (!updated) {
            const fresh = await Project.getOne(req.params.user, req.params.project);
            return res.status(409).jsonp({
              message: "Project version conflict",
              serverVersion: fresh?.version ?? null,
            });
          }

          await runManager.cancelOpen(req.params.project);
          await audioFiles.removeDiscarded(updated);
          res.set("X-Project-Version", String(updated.version));

          send_msg_project_op({
            projectId: req.params.project,
            ownerId: req.params.user,
            op: {
              opId: req.headers["x-op-id"] || null,
              type: "TOOL_UPDATED",
              actorId: getCallerId(req),
              baseVersion: req.expectedVersion,
              newVersion: updated.version,
              payload: {
                toolId: req.params.tool,
                params,
              },
            },
          });

          return res.sendStatus(204);
        } catch (err) {
          return answerError(res, err, 599, `Error updating tool. Make sure such tool exists`);
        }
      })
      .catch(() => res.status(501).jsonp(`Error acquiring user's project`));
  }
);

// Delete a project
router.delete( "/:user/:project", checkSharePermission, requireEditPermission, enforcePresenceLimit, requireProjectVersion, async (req, res) => {

    const deleted = await Project.deleteIfVersion(req.params.user, req.params.project, req.expectedVersion);
    if (!deleted) {
      const fresh = await Project.getOne(req.params.user, req.params.project);
      return res.status(409).jsonp({ message: "Project version conflict", serverVersion: fresh?.version ?? null });
    }
    await stopDeletedProject(deleted);
    return res.sendStatus(204);
  }
);


// Delete ALL projects from a user (used when deleting an account)
router.delete("/:user", async (req, res, next) => {
  const userId = req.params.user;

  try {
    const projects = await Project.getAll(userId);

    for (const p of projects) {
      await deleteProjectAndResources(userId, p._id);
    }

    return res.sendStatus(204);
  } catch (err) {
    console.error("Error deleting all projects from user:", err);
    return res.status(504).jsonp(`Error deleting user's projects`);
  }
});


// Delete an image from a project
router.delete("/:user/:project/img/:img", checkSharePermission, requireEditPermission, enforcePresenceLimit, requireProjectVersion, (req, res, next) => {
  // Get project and delete specified image
  Project.getOne(req.params.user, req.params.project)
    .then(async (project) => {
      try {
        const img = project["imgs"].filter((i) => i._id == req.params.img)[0];
        if (!img) throw new Error("No image with such id");
        project["imgs"].remove(img);
        videoRemoved(project.tools, img._id);
        const before = project.tools.map((tool) => tool.toObject());
        const { tools, removed } = dropWithoutTarget(before, project.imgs, { id: img._id, name: path.basename(img.og_uri) });
        if (removed.length > 0) project.tools = tools;

        // The version comes first: a rejected change must not delete anything
        const updated = await Project.updateIfVersion(
          req.params.user,
          req.params.project,
          project,
          req.expectedVersion,
          droppedAudios(before, tools)
        );

        if (!updated) {
          const fresh = await Project.getOne(req.params.user, req.params.project);
          return res.status(409).jsonp({
            message: "Project version conflict",
            serverVersion: fresh?.version ?? null,
          });
        }

        const { finalizing } = await runManager.cancelOpen(req.params.project);
        await audioFiles.removeDiscarded(updated);
        await delete_image(
          req.params.user,
          req.params.project,
          "src",
          img.og_img_key
        );

        const results = await Result.getOne(
          req.params.user,
          req.params.project,
          img._id
        );

        const previews = await Preview.getOne(
          req.params.user,
          req.params.project,
          img._id
        );

        // a run that is saving still publishes what it had (RC6)
        if (results !== null && results !== undefined && results.token !== finalizing?.token) {
          await delete_image(
            req.params.user,
            req.params.project,
            "out",
            results.img_key
          );
          await Result.delete(
            results.user_id,
            results.project_id,
            results.img_id
          );
        }

        if (previews !== null && previews !== undefined) {
          await delete_image(
            req.params.user,
            req.params.project,
            "preview",
            previews.img_key
          );
          await Preview.delete(
            previews.user_id,
            previews.project_id,
            previews.img_id
          );
        }

        res.set("X-Project-Version", String(updated.version));
        return removed.length > 0 ? res.status(200).jsonp({ removedTools: removed }) : res.sendStatus(204);

      } catch (_) {
        res.status(400).jsonp(`Error deleting image information.`);
      }
    })
    .catch((_) => res.status(501).jsonp(`Error acquiring user's project`));
});

// Delete a tool from a project
router.delete(
  "/:user/:project/tool/:tool",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  requireProjectVersion,
  async (req, res) => {
    try {
      const project = await Project.getOne(req.params.user, req.params.project);
      if (!project) return res.status(404).jsonp("Project not found");

      try {
        const tool = project.tools.find((i) => String(i._id) === String(req.params.tool));
        if (!tool) return res.status(404).jsonp("Tool not found");

        // Guardar token atual (antes do undo) para sabermos o que apagar
        const oldTok = project.committedToken ?? 0;

        // Remover tool do array
        const before = project.tools.map((t) => t.toObject());
        project.tools.remove(tool);

        // Recalcular positions
        for (let i = 0; i < project.tools.length; i++) {
          if (project.tools[i].position > tool.position) project.tools[i].position--;
        }
        const { tools: left, removed } = dropWithoutTarget(project.tools.map((t) => t.toObject()), project.imgs);
        if (removed.length > 0) project.tools = left;

        // Persistir com controlo de versão
        const updated = await Project.updateIfVersion(
          req.params.user,
          req.params.project,
          project,
          req.expectedVersion,
          droppedAudios(before, left)
        );

        if (!updated) {
          const fresh = await Project.getOne(req.params.user, req.params.project);
          return res.status(409).jsonp({
            message: "Project version conflict",
            serverVersion: fresh?.version ?? null,
          });
        }

        await runManager.cancelOpen(req.params.project);
        await audioFiles.removeDiscarded(updated);

        // The results on screen may still match the tools that are left: a cancelled
        // run never replaced them
        const keepResults = toolsEqual(updated.tools, updated.committedTools);

        // Se o estado atual (tools após undo) == prevCommittedTools,
        // então voltamos ao token anterior imediatamente.
        if (!keepResults && updated.prevCommittedToken !== oldTok && toolsEqual(updated.tools, updated.prevCommittedTools)) {
          await Project.rollbackRun(req.params.user, req.params.project, oldTok, updated);
        }

        res.set("X-Project-Version", String(updated.version));

        // 1) previews em curso: dependem das tools anteriores
        try {
          await dropPreviews(req.params.user, req.params.project);
        } catch (err) {
          console.error("Error clearing processes on tool delete:", err);
        }

        // 2) apagar previews (faz sentido sempre — preview depende das tools atuais)
        try {
          const previews = await Preview.getAll(req.params.user, req.params.project);
          for (const p of previews) {
            try {
              await delete_image(req.params.user, req.params.project, "preview", p.img_key);
            } catch (_) {}
            await Preview.delete(p.user_id, p.project_id, p.img_id);
          }
        } catch (err) {
          console.error("Error clearing previews on tool delete:", err);
        }

        // 3)  apagar apenas outputs do token "mais recente" (oldTok),
        // para não destruir o token para onde fizemos rollback.
        if (!keepResults) try {
          // results por token (como no cancel):
          const resultsOld = await Result.getAllByToken(req.params.user, req.params.project, oldTok);
          for (const r of resultsOld) {
            try {
              await delete_image(req.params.user, req.params.project, "out", r.img_key);
            } catch (_) {}
          }
          await Result.deleteByToken(req.params.user, req.params.project, oldTok);

          console.log(`[UNDO-ROLLBACK][RESULTS-CLEAN] token=${oldTok} deleted=${resultsOld.length}`);
        } catch (err) {
          console.error("Error clearing token results on tool delete:", err);
        }

        // broadcast granular op
        send_msg_project_op({
          projectId: req.params.project,
          ownerId: req.params.user,
          op: {
            opId: req.headers["x-op-id"] || null,
            // with another tool gone, the other editors need the whole list
            type: removed.length > 0 ? "TOOLS_REORDERED" : "TOOL_REMOVED",
            actorId: getCallerId(req),
            baseVersion: req.expectedVersion,
            newVersion: updated.version,
            payload: removed.length > 0 ? { tools: updated.tools } : { toolId: req.params.tool },
          },
        });

        return removed.length > 0 ? res.status(200).jsonp({ removedTools: removed }) : res.sendStatus(204);
      } catch (err) {
        console.error(err);
        return res.status(400).jsonp(`Error deleting tool's information`);
      }
    } catch (err) {
      console.error(err);
      return res.status(501).jsonp(`Error acquiring user's project`);
    }
  }
);


// Limpar tools + resultados + previews + counters
router.post(
  "/:user/:project/clear",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  requireProjectVersion,
  async (req, res) => {
    const ownerId = req.params.user;
    const projectId = req.params.project;

    try {
      const project = await Project.getOne(ownerId, projectId);
      if (!project) return res.status(404).jsonp("Project not found");

      const dropped = droppedAudios(project.tools, []);
      project.tools = [];

      const updated = await Project.updateIfVersion(
        ownerId,
        projectId,
        project,
        req.expectedVersion,
        dropped
      );

      if (!updated) {
        const fresh = await Project.getOne(ownerId, projectId);
        return res.status(409).jsonp({
          message: "Project version conflict",
          serverVersion: fresh?.version ?? null,
        });
      }

      const { finalizing } = await runManager.cancelOpen(projectId);
      await audioFiles.removeDiscarded(updated);
      await runManager.forgetAdvancedTools(projectId);

      // 1) apagar resultados (DB + object storage out)
      const prev_results = await Result.getAll(ownerId, projectId);
      for (const r of prev_results) {
        // a run that is saving still publishes its results (RC6)
        if (r.token === finalizing?.token) continue;
        await delete_image(ownerId, projectId, "out", r.img_key);
        await Result.deleteById(ownerId, projectId, r._id);
      }

      // 2) apagar previews (DB + object storage preview)
      await dropPreviews(ownerId, projectId);
      const prev_preview = await Preview.getAll(ownerId, projectId);
      for (const p of prev_preview) {
        await delete_image(ownerId, projectId, "preview", p.img_key);
        await Preview.delete(p.user_id, p.project_id, p.img_id);
      }

      res.set("X-Project-Version", String(updated.version));

      send_msg_project_op({
        projectId: req.params.project,
        ownerId: req.params.user,
        op: {
          opId: req.headers["x-op-id"] || null,
          type: "PROJECT_CLEARED",
          actorId: getCallerId(req),
          baseVersion: req.expectedVersion,
          newVersion: updated.version,
          payload: {},
        },
      });

      return res.sendStatus(204);
    } catch (err) {
      console.error("Error clearing project:", err);
      return res.status(500).jsonp("Error clearing project");
    }
  }
);

// Cancelar processamento de um projeto. Does not depend on the version nor change it,
// so it also works while the run is starting.
router.delete(
  "/:user/:project/process",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  async (req, res) => {
    try {
      if (!(await Project.exists(req.params.user, req.params.project))) return res.status(404).jsonp("Project not found");
      const { status, body } = await runManager.cancel(req.params.project);
      return body ? res.status(status).jsonp(body) : res.sendStatus(status);
    } catch (err) {
      console.error("Error cancelling project processing:", err);
      return res.status(500).jsonp("Error cancelling project processing");
    }
  }
);

// ================== AI ASSISTANT (SUGGEST) ==================

function normalizeText(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function buildSuggestions(message, currentTools, features) {
  const txt = normalizeText(message);

  // helpers
  const has = (...words) => words.some((w) => txt.includes(normalizeText(w)));

  // features (fallbacks seguros)
  const mean = typeof features?.meanBrightness === "number" ? features.meanBrightness : 128; // 0..255
  const ctr = typeof features?.contrast === "number" ? features.contrast : 25;              // ~0..100

  // intensidades adaptativas
  const brighten = clamp(mean < 90 ? 1.25 : mean < 115 ? 1.18 : mean < 140 ? 1.10 : 1.06, 1.05, 1.30);
  const darken   = clamp(mean > 185 ? 0.78 : mean > 165 ? 0.84 : mean > 145 ? 0.90 : 0.94, 0.70, 0.98);

  // se a imagem já tiver muito contraste (ctr alto) não puxar tanto
  const boostContrast = clamp(ctr < 18 ? 1.28 : ctr < 26 ? 1.18 : ctr < 34 ? 1.12 : 1.06, 1.05, 1.35);

  const S = [];

  // 1) Preto & Branco
  if (has("preto", "branco", "pb", "p&b", "black and white", "monocrom")) {
    S.push({
      name: "Preto & Branco",
      description: "Remove cor e aumenta contraste para um look clássico (ajustado à imagem).",
      tools: [
        { procedure: "saturation", params: { saturationFactor: 0 } },
        { procedure: "contrast", params: { contrastFactor: clamp(boostContrast, 1.10, 1.35) } },
        { procedure: "brightness", params: { brightness: mean < 110 ? 1.10 : 1.04 } },
      ],
    });
  }

  // 2) Vintage
  if (has("vintage", "retro", "filme", "analog", "nostalg")) {
    S.push({
      name: "Vintage Suave",
      description: "Contraste suave, leve dessaturação e brilho calibrado ao estado atual.",
      tools: [
        { procedure: "contrast", params: { contrastFactor: clamp(boostContrast - 0.06, 1.06, 1.20) } },
        { procedure: "saturation", params: { saturationFactor: 0.88 } },
        { procedure: "brightness", params: { brightness: mean < 115 ? 1.10 : 1.04 } },
      ],
    });
  }

  // 3) Pop / Mais cor
  if (has("pop", "mais cor", "vibrante", "satur", "vivo")) {
    S.push({
      name: "Pop (Mais cor)",
      description: "Aumenta saturação e contraste sem rebentar highlights (ajustado à imagem).",
      tools: [
        { procedure: "saturation", params: { saturationFactor: mean > 170 ? 1.35 : 1.45 } },
        { procedure: "contrast", params: { contrastFactor: clamp(boostContrast, 1.10, 1.25) } },
        { procedure: "brightness", params: { brightness: mean < 110 ? 1.08 : 1.02 } },
      ],
    });
  }

  // 4) Mais claro / Mais escuro
  if (has("mais claro", "clarear", "brilho", "mais luz")) {
    S.push({
      name: "Iluminar",
      description: `Aumenta o brilho (calibrado: brilho médio ~${Math.round(mean)}).`,
      tools: [{ procedure: "brightness", params: { brightness: brighten } }],
    });
  }

  if (has("mais escuro", "escurecer", "menos luz")) {
    S.push({
      name: "Escurecer",
      description: `Reduz o brilho (calibrado: brilho médio ~${Math.round(mean)}).`,
      tools: [{ procedure: "brightness", params: { brightness: darken } }],
    });
  }

  // fallback: se não apanhou keywords, devolve sugestões gerais (também adaptadas)
  if (S.length === 0) {
    S.push(
      {
        name: "Contraste Suave",
        description: "Leve aumento de contraste (ajustado à imagem).",
        tools: [{ procedure: "contrast", params: { contrastFactor: clamp(boostContrast - 0.08, 1.06, 1.18) } }],
      },
      {
        name: "Realce de cor",
        description: "Aumenta ligeiramente a saturação.",
        tools: [{ procedure: "saturation", params: { saturationFactor: mean > 170 ? 1.12 : 1.18 } }],
      },
      {
        name: "Luz & Cor",
        description: "Equilíbrio entre brilho, contraste e cor (ajustado à imagem).",
        tools: [
          { procedure: "brightness", params: { brightness: mean < 110 ? 1.10 : 1.06 } },
          { procedure: "contrast", params: { contrastFactor: clamp(boostContrast - 0.10, 1.06, 1.16) } },
          { procedure: "saturation", params: { saturationFactor: mean > 170 ? 1.06 : 1.10 } },
        ],
      },
    );
  }

  // padding para >=2 tools
  for (const sug of S) {
    if (Array.isArray(sug.tools) && sug.tools.length === 1) {
      sug.tools.push({ procedure: "contrast", params: { contrastFactor: 1.05 } });
    }
  }

  // evita devolver sugestão igual ao estado atual
  const currentStr = JSON.stringify(currentTools || []);
  return S.filter((s) => JSON.stringify(s.tools) !== currentStr).slice(0, 5);
}

// ================== AI ASSISTANT PREVIEW (RF61) ==================

// aplica tools não-IA (brightness/contrast/saturation) localmente com sharp
// para conseguir uma imagem preview por sugestão sem mexer em RabbitMQ/pipeline
async function applyToolsPreview(inputBuffer, tools) {
  let img = sharp(inputBuffer, { failOnError: false });

  for (const t of tools || []) {
    const proc = t?.procedure;
    const p = t?.params || {};

    if (proc === "brightness") {
      const b = Number(p.brightness);
      if (Number.isFinite(b)) {
        img = img.modulate({ brightness: b });
      }
    }

    if (proc === "saturation") {
      const s = Number(p.saturationFactor);
      if (Number.isFinite(s)) {
        img = img.modulate({ saturation: s });
      }
    }

    if (proc === "contrast") {
      // sharp não tem "contrastFactor" direto; fazemos linear(a,b):
      // out = a*in + b ; para contrastFactor c, usa b = 128*(1-c)
      const c = Number(p.contrastFactor);
      if (Number.isFinite(c)) {
        const a = c;
        const b = 128 * (1 - c);
        img = img.linear(a, b);
      }
    }
  }

  return await img.png().toBuffer();
}

async function uploadAssistantPreview(ownerId, projectId, outBuffer) {
  const data = new FormData();
  const fname = `assistant-preview-${uuidv4()}.png`;
  data.append("file", outBuffer, {
    filename: fname,
    contentType: "image/png",
  });

  // reusa o bucket "preview" já existente
  const resp = await post_image(ownerId, projectId, "preview", data);
  const keyParts = resp.data.data.imageKey.split("/");
  const img_key = keyParts[keyParts.length - 1];

  const urlResp = await get_image_public_url(ownerId, projectId, "preview", img_key);
  return { img_key, url: urlResp.data.url, file_name: fname };
}


router.post(
  "/:user/:project/assistant/suggest",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  requireProjectVersion,
  async (req, res) => {
    try {
      const ownerId = req.params.user;

      const { message, currentTools, imgId } = req.body || {};
      if (!message || String(message).trim().length < 2) {
        return res.status(400).jsonp("Message is required");
      }

      const project = await Project.getOne(ownerId, req.params.project);
      if (!project) return res.status(404).jsonp("Project not found");
      if (!project.imgs || project.imgs.length === 0) {
        return res.status(400).jsonp("Project has no images");
      }

      // 1) escolher imagem “corrente”
      const img =
        (imgId && project.imgs.find((i) => String(i._id) === String(imgId))) ||
        project.imgs[0];

      // 2) obter url do image storage e fazer download para buffer
      const resp = await get_image_internal_url(ownerId, req.params.project, "src", img.og_img_key);
      const url = resp.data.url;

      const imgResp = await axios.get(url, { responseType: "arraybuffer" });
      const buffer = Buffer.from(imgResp.data);

      // 3) extrair features
      const features = await extractImageFeatures(buffer);

      // 4) sugestões agora dependem do conteúdo da imagem
      const suggestions = buildSuggestions(message, currentTools, features);

      
      // 5) RF61: gerar preview visual por sugestão (localmente, tools não-IA)
      const suggestionsWithPreview = [];
      for (const s of suggestions) {
        try {
          const out = await applyToolsPreview(buffer, s.tools);
          const up = await uploadAssistantPreview(ownerId, req.params.project, out);
          suggestionsWithPreview.push({
            ...s,
            previewUrl: up.url,
            previewKey: up.img_key, // útil se depois quiseres limpar
          });
        } catch (e) {
          // se falhar, não bloqueia a sugestão; devolve sem preview
          suggestionsWithPreview.push({ ...s, previewUrl: null, previewKey: null });
        }
      }
      return res.status(200).jsonp({ suggestions: suggestionsWithPreview, features });
    } catch (err) {
      console.error("assistant/suggest error:", err);
      return res.status(500).jsonp("Error generating suggestions");
    }
  },
);

// ================== FIM AI ASSISTANT ==================

router.post(
  "/:user/:project/presence",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  async (req, res) => {
    try {
      const ownerId = req.params.user;
      const projectId = req.params.project;
      const callerId = getCallerId(req);
      if (!callerId) return res.status(401).jsonp("Authentication required");

      const result = await ensureEditorSlot({ ownerId, projectId, callerId });

      if (!result.ok) {
        return res.status(429).jsonp({
          message: "Too many active editors for this project",
          active: result.active,
          limit: result.limit,
          ownerType: result.ownerType,
        });
      }

      return res.status(200).jsonp({
        ok: true,
        active: result.active,
        limit: result.limit,
        ownerType: result.ownerType,
      });
    } catch (e) {
      return res.status(501).jsonp("Error registering presence");
    }
  }
);

router.delete(
  "/:user/:project/presence",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  async (req, res) => {
    try {
      const ownerId = req.params.user;
      const projectId = req.params.project;
      const callerId = getCallerId(req);
      if (!callerId) return res.status(401).jsonp("Authentication required");

      await releaseEditorSlot({ ownerId, projectId, callerId });
      return res.sendStatus(204);
    } catch (e) {
      return res.status(501).jsonp("Error releasing presence");
    }
  }
);

// heartbeat (cria/refresh presença)
router.post("/:owner/:project/presence", async (req, res) => {
  const ownerId = req.params.owner;
  const projectId = req.params.project;
  const callerId = req.headers["x-caller-id"] || ownerId;

  const result = await ensureEditorSlot({ ownerId, projectId, callerId });

  if (!result.ok) {
    return res.status(429).jsonp({
      message: "Too many active editors for this project",
      active: result.active,
      limit: result.limit,
    });
  }

  return res.sendStatus(204);
});

// libertar presença
router.delete("/:owner/:project/presence", async (req, res) => {
  const ownerId = req.params.owner;
  const projectId = req.params.project;
  const callerId = req.headers["x-caller-id"] || ownerId;

  await releaseEditorSlot({ ownerId, projectId, callerId });
  return res.sendStatus(204);
});

// marcar projeto como dirty/clean (server-side). Only the mark is saved: opening a
// project must not make the version of another open tab old.
router.post(
  "/:user/:project/dirty",
  checkSharePermission,
  requireEditPermission,
  enforcePresenceLimit,
  async (req, res) => {
    try {
      const { matchedCount } = await Project.updateRaw(req.params.user, req.params.project, {
        $set: { dirty: !!req.body?.dirty, dirtyUpdatedAt: new Date(), dirtyBy: getCallerId(req) || req.params.user },
      });
      return matchedCount ? res.sendStatus(204) : res.status(404).jsonp("Project not found");
    } catch (err) {
      console.error("Error setting dirty:", err);
      return res.status(500).jsonp("Error setting dirty flag");
    }
  }
);

module.exports = { router, process_msg };