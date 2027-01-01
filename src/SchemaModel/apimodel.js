const mongoose = require("mongoose");

const apiSchema = new mongoose.Schema(
  {
    user: { type: String, required: true, index: true },
    role: { type: String, enum: ["user", "model"], required: true },
    text: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("apiModel", apiSchema);