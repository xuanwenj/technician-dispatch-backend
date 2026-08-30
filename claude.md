# Project: Technician Dispatch Backend

## Purpose

Backend service for a repair-technician booking system. A Retell voice AI agent
handles live phone calls with customers (checking availability, booking a job).
This backend replaces an earlier Google Sheets + Google Apps Script prototype
with a real database and API, as a technical upgrade for a portfolio project.

The backend also supports an asynchronous **Dispatch agent**: when a technician
declines or fails to confirm a job, this agent reassigns it automatically.

## Tech Stack

- Node.js + Express
- MongoDB (MongoDB Atlas for hosting)
- Deployed to Render or Railway
- Called by Retell via Custom Functions (HTTP endpoints)

## Data Models

### Technician
- `name` (string)
- `skills` (array of strings, e.g. ["plumbing", "electrical"])
- `address` (string)
- `lat`, `lng` (numbers, geocoded from address)
- `current_load` (number — count of active jobs)
- `status_note` (free text — e.g. "family thing this week, avoid weekends")
- `rating` (number, optional)

### Booking
- Customer info (name, phone, address)
- Assigned technician (reference to Technician)
- Requested time slot
- Status (e.g. pending / confirmed / declined / reassigned / completed)

## API Endpoints (called by Retell Custom Functions)

- `check-availability` — given a time window and required skill, return candidate technicians
- `book` — create a Booking record, assign a technician
- `dispatch` — reassignment logic when a technician declines/doesn't confirm

## Dispatch Logic — Design Principle

Keep a clear split between deterministic rules and LLM judgment:

- **Hard filters (rule-based, no LLM):** skill match, explicit unavailability
- **Soft ranking (needs LLM):** weighing distance, current workload, and
  interpreting free-text `status_note` content to decide the best reassignment
  and explain the reasoning

Do not route structured/rule-based decisions through an LLM unnecessarily.

## Notes

- Voice conversation logic stays in Retell as a single-prompt agent — not
  multi-agent. Multi-agent structure applies only to the backend Dispatch
  logic, which runs asynchronously and separately from the live call.
- Address data from voice transcription is unreliable (STT errors on street
  names/numbers). Retell-side mitigations: confirm-by-repeating, ask
  address in chunks (region first, then house number spoken digit-by-digit).
- Demo data (technicians, bookings) can be fictional/simulated — the
  database technology itself should be real (MongoDB), not the data.