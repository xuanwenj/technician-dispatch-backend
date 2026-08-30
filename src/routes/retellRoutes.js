const crypto = require("crypto");
const express = require("express");
const Technician = require("../models/Technician");
const Booking = require("../models/Booking");
const Schedule = require("../models/Schedule");
const { sendAssignmentEmail } = require("../services/email");

const router = express.Router();

const SLOTS = Schedule.SLOTS;
const SLOT_HOURS = {
  "09:00-11:00": [9, 11],
  "12:00-14:00": [12, 14],
  "15:00-17:00": [15, 17],
};

function parseDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return null;
  const date = new Date(`${dateStr}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function resolveSlotLabel(timeSlotStr) {
  if (!timeSlotStr) return null;
  const trimmed = String(timeSlotStr).trim();
  if (SLOTS.includes(trimmed)) return trimmed;

  const match = trimmed.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const period = match[3] ? match[3].toUpperCase() : null;
  if (period === "PM" && hour !== 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;

  if (hour < 12) return "09:00-11:00";
  if (hour < 15) return "12:00-14:00";
  return "15:00-17:00";
}

function slotDateRange(dayStart, slotLabel) {
  const [startHour, endHour] = SLOT_HOURS[slotLabel];
  const start = new Date(dayStart);
  start.setUTCHours(startHour, 0, 0, 0);
  const end = new Date(dayStart);
  end.setUTCHours(endHour, 0, 0, 0);
  return { start, end };
}

function extractArgs(req) {
  if (req.body && typeof req.body.args === "object" && req.body.args !== null) {
    return req.body.args;
  }
  return req.body || {};
}

async function handleCheckAvailability(args, res) {
  const dayStart = parseDate(args.date);
  if (!dayStart) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid or missing date. Expected YYYY-MM-DD." });
  }

  const counts = await Schedule.aggregate([
    { $match: { date: dayStart, status: "available" } },
    { $group: { _id: "$slot", count: { $sum: 1 } } },
  ]);
  const countBySlot = Object.fromEntries(counts.map((c) => [c._id, c.count]));

  const availableSlots = SLOTS.filter((slot) => (countBySlot[slot] || 0) > 0);

  return res.json({
    success: true,
    date: args.date,
    available_slots: availableSlots,
  });
}

async function handleBookAppointment(args, res) {
  const { date, timeSlot, customerName, customerPhone, customerSuburb } = args;

  if (!date || !timeSlot || !customerName || !customerSuburb) {
    return res.status(400).json({
      success: false,
      message:
        "Missing required fields: date, timeSlot, customerName, and customerSuburb are required.",
    });
  }

  const dayStart = parseDate(date);
  const slotLabel = resolveSlotLabel(timeSlot);
  if (!dayStart || !slotLabel) {
    return res
      .status(400)
      .json({ success: false, message: "Could not understand the requested date or time slot." });
  }

  const candidates = await Schedule.find({
    date: dayStart,
    slot: slotLabel,
    status: "available",
  }).populate("technician");

  const suburb = customerSuburb.trim().toLowerCase();
  const matches = candidates.filter(
    (schedule) =>
      schedule.technician &&
      schedule.technician.suburbs.some((s) => s.toLowerCase() === suburb)
  );

  if (matches.length === 0) {
    return res.status(409).json({
      success: false,
      message: `No technician available in ${customerSuburb} for that time slot. Please choose another.`,
    });
  }

  matches.sort((a, b) => a.technician.current_load - b.technician.current_load);
  const chosen = matches[0];

  const { start, end } = slotDateRange(dayStart, slotLabel);

  const booking = await Booking.create({
    customer: {
      name: customerName,
      phone: customerPhone,
      suburb: customerSuburb,
    },
    technician: chosen.technician._id,
    requested_time_slot: { start, end },
    date: dayStart,
    slot: slotLabel,
    status: "pending",
    response_token: crypto.randomBytes(24).toString("hex"),
  });

  chosen.status = "booked";
  chosen.booking = booking._id;
  await chosen.save();

  await Technician.findByIdAndUpdate(chosen.technician._id, { $inc: { current_load: 1 } });

  await sendAssignmentEmail(chosen.technician, booking);

  return res.json({
    success: true,
    booking_id: booking._id,
    technician_name: chosen.technician.name,
    date,
    timeSlot: slotLabel,
    message: `Booking confirmed for ${customerName} on ${date} at ${slotLabel} with ${chosen.technician.name}.`,
  });
}

// Retell points both the check_availability and book_appointment custom
// functions at this single URL; each call carries a fixed `action` field
// used to route to the right handler.
router.post("/", async (req, res) => {
  const args = extractArgs(req);
  const action = args.action || req.body.name;

  try {
    if (action === "check_availability") {
      return await handleCheckAvailability(args, res);
    }
    if (action === "book") {
      return await handleBookAppointment(args, res);
    }
    return res.status(400).json({ success: false, message: `Unknown action: ${action}` });
  } catch (err) {
    console.error("Retell webhook error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
});

module.exports = router;
