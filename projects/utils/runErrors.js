// Stable error codes (docs/F3-contratos.md, section 5). The frontend has the texts;
// the technical cause stays in the log.

// Numeric codes of the video worker. The AI image tools reuse some of these
// numbers, so they only apply to videos.
const VIDEO_CODES = {
  2002: "UNSUPPORTED_EFFECT",
  2003: "INVALID_TRIM",
  2004: "INVALID_VIDEO",
  2005: "INVALID_SPEED",
  2006: "INVALID_EXTRACTION",
  2007: "NO_AUDIO_STREAM",
  2008: "OUTPUT_CHECK_FAILED",
  2009: "INSUFFICIENT_STORAGE",
  2010: "PROCESSING_INTERRUPTED",
};

// HTTP status of a run that fails while it starts
const START_STATUS = {
  RUN_CANCELLED: 409,
  QUOTA_EXCEEDED: 403,
  INSUFFICIENT_STORAGE: 507,
  SOURCE_UNAVAILABLE: 503,
  PROCESSING_INTERRUPTED: 503,
  PROCESSING_TIMEOUT: 503,
};

class RunError extends Error {
  constructor(code, cause, details) {
    super(cause ? String(cause) : code);
    this.code = code;
    this.details = details;
  }
}

const isDiskFull = (error) =>
  error?.code === "ENOSPC" || /no space left on device/i.test(error?.message || "");

// Code of an error reported by a tool ({ code, message })
function toolErrorCode(error, isVideo) {
  if (isDiskFull(error)) return "INSUFFICIENT_STORAGE";
  return (isVideo && VIDEO_CODES[error?.code]) || "PROCESSING_FAILED";
}

module.exports = { RunError, START_STATUS, isDiskFull, toolErrorCode };
