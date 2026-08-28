const express = require("express");
const Booking = require("../models/Booking");

const router = express.Router();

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

module.exports = router;
