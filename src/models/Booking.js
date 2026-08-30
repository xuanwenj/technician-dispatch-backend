const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    customer: {
      name: {
        type: String,
        required: true,
      },
      phone: {
        type: String,
      },
      email: {
        type: String,
      },
      address: {
        type: String,
      },
      suburb: {
        type: String,
      },
    },
    technician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Technician",
    },
    requested_time_slot: {
      start: {
        type: Date,
        required: true,
      },
      end: {
        type: Date,
      },
    },
    // Redundant with requested_time_slot, but keeps dispatch/reassignment
    // queries a direct match against Schedule (date + slot) instead of
    // reverse-parsing hours back out of a Date range.
    date: {
      type: Date,
    },
    slot: {
      type: String,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "declined", "reassigned", "completed", "cancelled"],
      default: "pending",
    },
    response_token: {
      type: String,
    },
    declined_by: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "Technician",
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Booking", bookingSchema);
