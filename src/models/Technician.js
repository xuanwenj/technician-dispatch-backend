const mongoose = require("mongoose");

const technicianSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
    },
    skills: {
      type: [String],
      default: [],
    },
    suburbs: {
      type: [String],
      default: [],
    },
    lat: {
      type: Number,
    },
    lng: {
      type: Number,
    },
    current_load: {
      type: Number,
      default: 0,
    },
    status_note: {
      type: String,
    },
    rating: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Technician", technicianSchema);
