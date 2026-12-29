const { v4: uuidv4 } = require('uuid');
const { send_rabbit_msg, read_rabbit_msg } = require('./rabbit_mq')

const queues = {
    'cut': 'cut_queue',
    'scale': 'scale_queue',
    'border': 'border_queue',
    'saturation': 'saturation_queue',
    'brightness': 'brightness_queue',
    'contrast': 'contrast_queue',
    'binarization': 'binarization_queue',
    'resize': 'resize_queue',
    'rotate': 'rotate_queue',
    'cut_ai': 'cut_ai_queue',
    'upgrade_ai': 'upgrade_ai_queue',
    'bg_remove_ai': 'bg_remove_ai_queue',
    'text_ai': 'text_ai_queue',
    'obj_ai': 'obj_ai_queue',
    'people_ai': 'people_ai_queue',
    'expand_ai': 'expand_ai_queue',
    'watermark': 'watermark_queue',
    'convert': 'convert_queue',
    'video': 'video_queue',
    'project': 'project_queue',
    'ws': 'ws_queue'
}

// Notices to the browser: the work goes on if one cannot be sent
function notify(msg) {
    return send_rabbit_msg(msg, queues['ws']).catch((err) => {
        console.error('[project_msg] notice not sent:', err.message);
    });
}

// Resolves when RabbitMQ confirms the task
function send_task(msg_id, timestamp, tool, parameters) {
    return send_rabbit_msg({
        "messageId": msg_id,
        "timestamp": timestamp,
        "procedure": tool,
        "parameters": parameters
    }, queues[tool]);
}

function send_msg_tool(msg_id, timestamp, og_img_uri, new_img_uri, tool, params) {
    return send_task(msg_id, timestamp, tool, {
        "inputImageURI": og_img_uri,
        "outputImageURI": new_img_uri,
        ... params
    });
}

// The parameters are described in docs/F3-contratos.md, section 6.2
function send_msg_video(msg_id, parameters) {
    return send_task(msg_id, new Date().toISOString(), 'video', parameters);
}

// Progress of the images of a run. The end only comes in process-finished.
function send_msg_client(user, run) {
    notify({
        "messageId": `update-client-process-${uuidv4()}`,
        "timestamp": new Date().toISOString(),
        "user": user,
        "status": 'success',
        "projectId": String(run.projectId),
        "runId": String(run._id),
        "percent": run.percent
    });
}

// The only notice of the end of a run (REQ-F3-COM-039)
function send_msg_run_finished(user, { projectId, runId, status, refunded, failed }) {
    notify({ type: 'process-finished', user, projectId, runId, status, refunded, failed });
}

function send_msg_client_preview(msg_id, timestamp, user, url) {
    const msg = {
        "messageId": msg_id,
        "timestamp": timestamp,
        "status": 'success',
        "user": user,
        "img_url": url
    };

    notify(msg);
}

function send_msg_client_preview_error(msg_id, timestamp, user, error_code) {
    const msg = {
        "messageId": msg_id,
        "timestamp": timestamp,
        "user": user,
        "status": "error",
        "errorCode": error_code
    };

    notify(msg);
}

function read_msg(callback){
    read_rabbit_msg(queues['project'], callback);
}

function send_msg_project_op({ projectId, ownerId, op }) {
  const msg = {
    type: "project-op",
    projectId,
    ownerId,
    op, // payload da operação 
    timestamp: Date.now(),
    status: "success",
  };
  notify(msg);
}

module.exports = { send_msg_tool, send_msg_video, send_msg_client, send_msg_run_finished, send_msg_client_preview, send_msg_client_preview_error, read_msg, send_msg_project_op };