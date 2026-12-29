const mongoose = require("mongoose");

const resultSchema = new mongoose.Schema({
  type: { type: String, required: true },
  file_name: { type: String, required: true },
  img_key: { type: String, required: true },
  player_key: { type: String, default: null }, // MP4 copy of a MOV, which only the player uses
  img_id: { type: mongoose.Schema.Types.ObjectId, default: null }, // null: the final video of a merge
  project_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  user_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  token: { type: Number, default: 0, index: true },
});

module.exports = mongoose.model("result", resultSchema);
