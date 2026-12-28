const path = require("path");

// Keeps the first occurrence of each name and numbers the others:
// clip.mp4, clip.mp4 -> clip.mp4, clip-2.mp4. Case is ignored because some file
// systems treat Clip.mp4 and clip.mp4 as the same file.
function uniqueNames(names) {
  const used = new Set();
  return names.map((name) => {
    const { name: stem, ext } = path.parse(name);
    let candidate = name;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

module.exports = { uniqueNames };
