# College Event Registration & Management System

A RESTful backend API built with **Node.js**, **Express**, **MongoDB**, and **Mongoose** where college administrators and organizers create and manage campus events, and students browse, register, and manage their event participation with role-based access control.

**Live Deployment:** https://college-event-registration-management.onrender.com

---

## Features

- **Authentication & Role-Based Access Control (RBAC):** Secure registration and login using `bcryptjs` password hashing and `jsonwebtoken` (JWT) tokens across `student`, `organizer`, and `admin` roles.
- **Event Management:** Create single or bulk events (`title`, `description`, `category`, `venue`, `date`, `registrationDeadline`, `maxCapacity`), update event details, or cancel events.
- **Event Discovery & Filtering:** Filter upcoming and past events, and search by title, category, or exact date (`YYYY-MM-DD`).
- **Student Event Registration:** Register for upcoming events with automated checks preventing duplicate registrations, registrations after the deadline, registrations for cancelled events, or registrations beyond `maxCapacity`.
- **Registration Cancellation:** Students can view their own registrations and cancel them prior to the event start date.
- **Organizer & Admin Dashboard:** Authorized organizers and admins can view attendee lists, track total registrations and remaining seats, and search registered students by name or email.

---

## Tech Stack

- **Runtime:** Node.js (ES Modules)
- **Framework:** Express.js
- **Database & ODM:** MongoDB, Mongoose
- **Authentication & Security:** JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `cors`, `dotenv`
- **Hosting:** Render

---

## Project Structure

```text
College-Event-Registration-Management-System/
├── eventModel.js          # Event Mongoose schema & model
├── registrationModel.js   # Registration Mongoose schema with unique (event, student) index
├── userModel.js           # User Mongoose schema & role definitions
├── server.js              # Express server, JWT verification & all API routes
├── package.json           # Dependencies and scripts
├── package-lock.json
└── .gitignore
