const mongoose = require("mongoose");

const SLOTS = ["09:00-11:00", "12:00-14:00", "15:00-17:00"];

const scheduleSchema = new mongoose.Schema(
  {
    technician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Technician",
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    slot: {
      type: String,
      enum: SLOTS,
      required: true,
    },
    status: {
      type: String,
      enum: ["available", "booked", "refused"],
      default: "available",
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
    },
  },
  { timestamps: true }
);

scheduleSchema.index({ technician: 1, date: 1, slot: 1 }, { unique: true });

const Schedule = mongoose.model("Schedule", scheduleSchema);
Schedule.SLOTS = SLOTS;

module.exports = Schedule;
