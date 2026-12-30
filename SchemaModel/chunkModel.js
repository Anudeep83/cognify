const mongoose = require("mongoose");

const chunkSchema = new mongoose.Schema(
  {
    user: { type: String, required: true, index: true },
    source: { type: String, required: true },   // file name
    text: { type: String, required: true },     // the chunk itself
    embedding: { type: [Number], required: true }, // the chunk's meaning as numbers
  },
  { timestamps: true }
);

module.exports = mongoose.model("Chunk", chunkSchema);