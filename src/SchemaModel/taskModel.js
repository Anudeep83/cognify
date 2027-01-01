const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    user: { type: String, required: true, index: true },
    title: { type: String, required: true },
    dueDate: { type: Date, default: null },
    done: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Task", taskSchema);