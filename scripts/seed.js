require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Technician = require("../src/models/Technician");
const Schedule = require("../src/models/Schedule");

// All technicians share one inbox for now (SEED_TEST_EMAIL) since Resend's
// free tier can only send to the account's own verified address until a
// sending domain is verified. Distinguish them by subject line/content.
const TEST_EMAIL = process.env.SEED_TEST_EMAIL || "wenjingxuan2@gmail.com";

const TECHNICIANS = [
  {
    name: "Alex Chen",
    email: TEST_EMAIL,
    skills: ["HVAC", "electrical"],
    suburbs: ["CBD", "Te Aro", "Mount Victoria"],
    lat: -41.2865,
    lng: 174.7762,
    current_load: 0,
    status_note: "Happy to take on extra work this month.",
    rating: 4.7,
  },
  {
    name: "Sam Rivera",
    email: TEST_EMAIL,
    skills: ["plumbing", "general repair"],
    suburbs: ["CBD", "Kelburn", "Johnsonville"],
    lat: -41.2827,
    lng: 174.7649,
    current_load: 0,
    status_note: "Trying to keep this month lighter on jobs -- only assign if really needed.",
    rating: 4.5,
  },
  {
    name: "Priya Nair",
    email: TEST_EMAIL,
    skills: ["electrical", "appliance repair"],
    suburbs: ["Newtown", "Island Bay", "Mount Victoria"],
    lat: -41.316,
    lng: 174.7797,
    current_load: 0,
    status_note: "Prefers Newtown and Island Bay jobs; less keen on Mount Victoria if there's another option.",
    rating: 4.9,
  },
  {
    name: "Jordan Lee",
    email: TEST_EMAIL,
    skills: ["plumbing", "HVAC"],
    suburbs: ["Miramar", "Mount Victoria", "Te Aro"],
    lat: -41.3167,
    lng: 174.8167,
    current_load: 0,
    status_note: "No particular preference, generally available.",
    rating: 4.6,
  },
  {
    name: "Morgan Diaz",
    email: TEST_EMAIL,
    skills: ["general repair", "appliance repair"],
    suburbs: ["Karori", "Kelburn", "Johnsonville"],
    lat: -41.2833,
    lng: 174.7333,
    current_load: 0,
    status_note: "Prefers Karori jobs over Kelburn/Johnsonville when possible.",
    rating: 4.3,
  },
];

const SEPTEMBER_2026_DAYS = 30;

async function seed() {
  await connectDB();

  console.log("Clearing existing Technician and Schedule collections...");
  await Technician.deleteMany({});
  await Schedule.deleteMany({});

  const technicians = await Technician.insertMany(TECHNICIANS);
  console.log(`Inserted ${technicians.length} technicians.`);

  const scheduleDocs = [];
  for (let day = 1; day <= SEPTEMBER_2026_DAYS; day++) {
    const dateStr = `2026-09-${String(day).padStart(2, "0")}`;
    const date = new Date(`${dateStr}T00:00:00Z`);
    for (const tech of technicians) {
      for (const slot of Schedule.SLOTS) {
        scheduleDocs.push({
          technician: tech._id,
          date,
          slot,
          status: "available",
        });
      }
    }
  }

  await Schedule.insertMany(scheduleDocs);
  console.log(`Inserted ${scheduleDocs.length} schedule rows for September 2026.`);

  await mongoose.disconnect();
  console.log("Done.");
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
