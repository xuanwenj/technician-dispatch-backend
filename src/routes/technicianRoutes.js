const express = require("express");
const Technician = require("../models/Technician");

const router = express.Router();

router.get("/", async (req, res) => {
  const technicians = await Technician.find();
  res.json(technicians);
});

router.post("/", async (req, res) => {
  const technician = await Technician.create(req.body);
  res.status(201).json(technician);
});

router.get("/:id", async (req, res) => {
  const technician = await Technician.findById(req.params.id);
  if (!technician) {
    return res.status(404).json({ error: "Technician not found" });
  }
  res.json(technician);
});

module.exports = router;
