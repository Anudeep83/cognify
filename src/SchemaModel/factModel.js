const mongoose = require("mongoose");

const factSchema = new mongoose.Schema(
  {
    user: { type: String, required: true, index: true },
    text: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Fact", factSchema);