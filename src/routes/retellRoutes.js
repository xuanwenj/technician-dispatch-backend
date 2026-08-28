const express = require("express");
const Technician = require("../models/Technician");
const Booking = require("../models/Booking");

const router = express.Router();

// 9 AM - 5 PM, 1-hour slots, treated as UTC so behavior is independent of server timezone.
const SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
const SLOT_DURATION_MS = 60 * 60 * 1000;

function formatSlotLabel(hour) {
  const period = hour < 12 ? "AM" : "PM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:00 ${period}`;
}

function parseDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return null;
  const date = new Date(`${dateStr}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function slotStart(date, hour) {
  const start = new Date(date);
  start.setUTCHours(hour, 0, 0, 0);
  return start;
}

function parseTimeSlot(dateStr, timeSlotStr) {
  const date = parseDate(dateStr);
  if (!date || !timeSlotStr) return null;

  const match = String(timeSlotStr).match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const period = match[3] ? match[3].toUpperCase() : null;
  if (period === "PM" && hour !== 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;

  const start = slotStart(date, hour);
  const end = new Date(start.getTime() + SLOT_DURATION_MS);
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
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const technicianCount = await Technician.countDocuments();

  const bookings = await Booking.find({
    "requested_time_slot.start": { $gte: dayStart, $lt: dayEnd },
    status: { $ne: "cancelled" },
  });

  const bookedCounts = {};
  for (const booking of bookings) {
    const hour = booking.requested_time_slot.start.getUTCHours();
    bookedCounts[hour] = (bookedCounts[hour] || 0) + 1;
  }

  const availableSlots = SLOT_HOURS.filter(
    (hour) => (bookedCounts[hour] || 0) < technicianCount
  ).map(formatSlotLabel);

  return res.json({
    success: true,
    date: args.date,
    available_slots: availableSlots,
  });
}

async function handleBookAppointment(args, res) {
  const { date, timeSlot, customerName, customerPhone, customerSuburb } = args;

  if (!date || !timeSlot || !customerName) {
    return res.status(400).json({
      success: false,
      message: "Missing required fields: date, timeSlot, and customerName are required.",
    });
  }

  const parsed = parseTimeSlot(date, timeSlot);
  if (!parsed) {
    return res
      .status(400)
      .json({ success: false, message: "Could not understand the requested date or time slot." });
  }

  const technicianCount = await Technician.countDocuments();
  const existingCount = await Booking.countDocuments({
    "requested_time_slot.start": parsed.start,
    status: { $ne: "cancelled" },
  });

  if (existingCount >= technicianCount) {
    return res.status(409).json({
      success: false,
      message: "That time slot is no longer available. Please choose another.",
    });
  }

  const booking = await Booking.create({
    customer: {
      name: customerName,
      phone: customerPhone,
      suburb: customerSuburb,
    },
    requested_time_slot: { start: parsed.start, end: parsed.end },
    status: "pending",
  });

  return res.json({
    success: true,
    booking_id: booking._id,
    date,
    timeSlot,
    message: `Booking confirmed for ${customerName} on ${date} at ${timeSlot}.`,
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
