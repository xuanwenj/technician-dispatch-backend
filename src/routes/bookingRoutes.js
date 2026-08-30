const crypto = require("crypto");
const express = require("express");
const Booking = require("../models/Booking");
const Technician = require("../models/Technician");
const Schedule = require("../models/Schedule");
const { sendAssignmentEmail } = require("../services/email");
const { reassignBooking } = require("../services/dispatch");

const router = express.Router();

function page(title, message) {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family: sans-serif; max-width: 480px; margin: 60px auto; text-align: center;">
  <h2>${title}</h2>
  <p>${message}</p>
</body>
</html>`;
}

router.get("/", async (req, res) => {
  const bookings = await Booking.find().populate("technician");
  res.json(bookings);
});

router.post("/", async (req, res) => {
  const booking = await Booking.create(req.body);
  res.status(201).json(booking);
});

router.get("/:id", async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate("technician");
  if (!booking) {
    return res.status(404).json({ error: "Booking not found" });
  }
  res.json(booking);
});

router.get("/:id/respond", async (req, res) => {
  const { token, action } = req.query;

  if (action !== "accept" && action !== "refuse") {
    return res.status(400).send(page("Invalid link", "Unrecognized action."));
  }

  const booking = await Booking.findById(req.params.id).populate("technician");
  if (!booking) {
    return res.status(404).send(page("Not found", "This booking no longer exists."));
  }

  if (!booking.response_token || booking.response_token !== token) {
    return res.status(403).send(page("Invalid link", "This link is not valid."));
  }

  if (booking.status !== "pending") {
    return res
      .status(409)
      .send(page("Already handled", `This job's status is already "${booking.status}".`));
  }

  const currentTechnician = booking.technician;

  if (action === "accept") {
    booking.status = "confirmed";
    await booking.save();
    return res.send(
      page("Job accepted", `Thanks ${currentTechnician.name}, you're confirmed for this job.`)
    );
  }

  // action === "refuse"
  booking.status = "declined";
  booking.declined_by.push(currentTechnician._id);
  await booking.save();

  await Schedule.updateOne(
    { booking: booking._id },
    { $set: { status: "available" }, $unset: { booking: "" } }
  );
  await Technician.findByIdAndUpdate(currentTechnician._id, { $inc: { current_load: -1 } });

  const result = await reassignBooking(booking);

  if (result.outcome === "no_candidates") {
    booking.status = "cancelled";
    await booking.save();
    return res.send(
      page(
        "Refusal noted",
        "Thanks for letting us know. We couldn't find another available technician for this job — our team will follow up with the customer directly."
      )
    );
  }

  const { chosen, reasoning } = result;
  booking.technician = chosen.technician._id;
  booking.status = "pending";
  booking.response_token = crypto.randomBytes(24).toString("hex");
  await booking.save();

  chosen.scheduleRow.status = "booked";
  chosen.scheduleRow.booking = booking._id;
  await chosen.scheduleRow.save();

  await Technician.findByIdAndUpdate(chosen.technician._id, { $inc: { current_load: 1 } });

  console.log(`Reassigned booking ${booking._id} to ${chosen.technician.name}: ${reasoning}`);

  await sendAssignmentEmail(chosen.technician, booking);

  return res.send(
    page(
      "Refusal noted",
      `Thanks for letting us know. We've reassigned this job to another technician.`
    )
  );
});

module.exports = router;
