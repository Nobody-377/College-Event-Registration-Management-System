import express from "express"
import mongoose from "mongoose"
import cors from "cors"
import dotenv from "dotenv"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import User from "./userModel.js"
import Event from "./eventModel.js"
import Registration from "./registrationModel.js"

dotenv.config()

const app = express()

app.use(cors())
app.use(express.json())

function verifyUser(req, res) {
  const token = req.headers.authorization
  if (!token) {
    res.send({ message: "No token provided" })
    return null
  }

  try {
    return jwt.verify(token.replace("Bearer ", ""), process.env.JWT_SECRET)
  } catch (error) {
    res.send({ message: "Invalid token" })
    return null
  }
}

// REGISTER
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body

    const existingUser = await User.findOne({ email })
    if (existingUser) {
      return res.send({ message: "User already exists" })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: role || "student"
    })

    res.send({
      message: "User registered successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    })
  } catch (error) {
    res.send({ message: "Registration failed", error: error.message })
  }
})

// LOGIN
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body

    const user = await User.findOne({ email })
    if (!user) {
      return res.send({ message: "Invalid email or password" })
    }

    const passwordMatch = await bcrypt.compare(password, user.password)
    if (!passwordMatch) {
      return res.send({ message: "Invalid email or password" })
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    )

    res.send({
      message: "Login successful",
      token
    })
  } catch (error) {
    res.send({ message: "Login failed", error: error.message })
  }
})

// CREATE EVENT
app.post("/api/events", async (req, res) => {
  const user = verifyUser(req, res)
  if (!user) return

  if (!["admin", "organizer"].includes(user.role)) {
    return res.send({ message: "Only admin or organizer can create events" })
  }

  try {
    if (Array.isArray(req.body)) {
      const eventsWithOwner = req.body.map((item) => ({
        ...item,
        maxCapacity: Number(item.maxCapacity),
        createdBy: user.id
      }))

      const events = await Event.insertMany(eventsWithOwner)
      return res.send({ message: "Events added successfully", count: events.length, events })
    }

    const { title, description, category, venue, date, registrationDeadline, maxCapacity } = req.body

    if (!title || !description || !category || !venue || !date || !registrationDeadline || !maxCapacity) {
      return res.send({ message: "All fields are required" })
    }

    if (Number(maxCapacity) < 1) {
      return res.send({ message: "Capacity must be at least 1" })
    }

    if (new Date(registrationDeadline) >= new Date(date)) {
      return res.send({ message: "Deadline must be before event date" })
    }

    const event = await Event.create({
      title,
      description,
      category,
      venue,
      date,
      registrationDeadline,
      maxCapacity: Number(maxCapacity),
      createdBy: user.id
    })

    res.send({ message: "Event created successfully", event })
  } catch (error) {
    res.send({ message: "Failed to create event", error: error.message })
  }
})


// GET EVENTS (upcoming/past, search by title, category, or date)
app.get("/api/events", async (req, res) => {
  try {
    const { search, title, category, date, type } = req.query
    let filter = {}
    const now = new Date()

    const searchTerm = search || title
    if (searchTerm) {
      filter.title = { $regex: searchTerm, $options: "i" }
    }

    if (category) {
      filter.category = category
    }

    if (date) {
      filter.date = {
        $gte: new Date(`${date}T00:00:00.000Z`),
        $lte: new Date(`${date}T23:59:59.999Z`)
      }
    } else if (type === "upcoming") {
      filter.date = { $gte: now }
      filter.status = "upcoming"
    } else if (type === "past") {
      filter.date = { $lt: now }
    }

    const events = await Event.find(filter).sort({ date: 1 })

    const data = await Promise.all(
      events.map(async (ev) => {
        const registeredCount = await Registration.countDocuments({
          event: ev._id,
          status: "registered"
        })
        return {
          ...ev.toObject(),
          totalRegistrations: registeredCount,
          availableSeats: Math.max(ev.maxCapacity - registeredCount, 0)
        }
      })
    )

    res.send(data)
  } catch (error) {
    res.send({ message: "Failed to get events", error: error.message })
  }
})

// GET EVENT BY ID
app.get("/api/events/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.send({ message: "Invalid event ID" })
  }

  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.send({ message: "Event not found" })
    }

    const registeredCount = await Registration.countDocuments({
      event: event._id,
      status: "registered"
    })

    res.send({
      ...event.toObject(),
      totalRegistrations: registeredCount,
      availableSeats: Math.max(event.maxCapacity - registeredCount, 0)
    })
  } catch (error) {
    res.send({ message: "Failed to get event", error: error.message })
  }
})

// UPDATE OR CANCEL EVENT
app.put("/api/events/:id", async (req, res) => {
  const user = verifyUser(req, res)
  if (!user) return

  if (!["admin", "organizer"].includes(user.role)) {
    return res.send({ message: "Only admin or organizer can update events" })
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.send({ message: "Invalid event ID" })
  }

  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.send({ message: "Event not found" })
    }

    if (user.role !== "admin" && event.createdBy.toString() !== user.id) {
      return res.send({ message: "Not authorized to manage this event" })
    }

    const updated = await Event.findByIdAndUpdate(req.params.id, req.body, { new: true })
    res.send({ message: "Event updated successfully", event: updated })
  } catch (error) {
    res.send({ message: "Failed to update event", error: error.message })
  }
})

// REGISTER FOR EVENT
app.post("/api/events/:id/register", async (req, res) => {
  const user = verifyUser(req, res)
  if (!user) return

  if (user.role !== "student") {
    return res.send({ message: "Only students can register for events" })
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.send({ message: "Invalid event ID" })
  }

  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.send({ message: "Event not found" })
    }

    const now = new Date()
    if (event.status === "cancelled") {
      return res.send({ message: "Event is cancelled" })
    }
    if (now > new Date(event.registrationDeadline)) {
      return res.send({ message: "Registration deadline has passed" })
    }
    if (now >= new Date(event.date)) {
      return res.send({ message: "Event is not upcoming" })
    }

    const existing = await Registration.findOne({ event: event._id, student: user.id })
    if (existing && existing.status === "registered") {
      return res.send({ message: "Already registered for this event" })
    }

    const registeredCount = await Registration.countDocuments({
      event: event._id,
      status: "registered"
    })
    if (registeredCount >= event.maxCapacity) {
      return res.send({ message: "Event is full" })
    }

    const registration = existing
      ? await Registration.findByIdAndUpdate(existing._id, { status: "registered" }, { new: true })
      : await Registration.create({ event: event._id, student: user.id, status: "registered" })

    res.send({ message: "Registered successfully", registration })
  } catch (error) {
    res.send({ message: "Failed to register", error: error.message })
  }
})

// VIEW ATTENDEES (authorized organizer or admin)
app.get("/api/events/:id/registrations", async (req, res) => {
  const user = verifyUser(req, res)
  if (!user) return

  if (!["admin", "organizer"].includes(user.role)) {
    return res.send({ message: "Access denied" })
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.send({ message: "Invalid event ID" })
  }

  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.send({ message: "Event not found" })
    }

    if (user.role !== "admin" && event.createdBy.toString() !== user.id) {
      return res.send({ message: "Not authorized to view this event's attendees" })
    }

    const { search } = req.query
    let list = await Registration.find({ event: event._id }).populate("student", "name email role")

    if (search) {
      const q = search.toLowerCase()
      list = list.filter(
        (r) =>
          r.student?.name?.toLowerCase().includes(q) ||
          r.student?.email?.toLowerCase().includes(q)
      )
    }

    const registeredCount = list.filter((r) => r.status === "registered").length

    res.send({
      totalRegistrations: registeredCount,
      availableSeats: Math.max(event.maxCapacity - registeredCount, 0),
      registrations: list
    })
  } catch (error) {
    res.send({ message: "Failed to get attendees", error: error.message })
  }
})

// VIEW OWN REGISTRATIONS
app.get("/api/registrations/my", async (req, res) => {
  const user = verifyUser(req, res)
  if (!user) return

  try {
    const registrations = await Registration.find({ student: user.id }).populate("event")
    res.send(registrations)
  } catch (error) {
    res.send({ message: "Failed to get registrations", error: error.message })
  }
})

// CANCEL REGISTRATION
app.delete("/api/registrations/:id", async (req, res) => {
  const user = verifyUser(req, res)
  if (!user) return

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.send({ message: "Invalid registration ID" })
  }

  try {
    const registration = await Registration.findById(req.params.id)
    if (!registration) {
      return res.send({ message: "Registration not found" })
    }

    if (user.role !== "admin" && registration.student.toString() !== user.id) {
      return res.send({ message: "You can only cancel your own registration" })
    }

    const event = await Event.findById(registration.event)
    if (event && new Date() >= new Date(event.date) && user.role !== "admin") {
      return res.send({ message: "Cannot cancel after event starts" })
    }

    registration.status = "cancelled"
    await registration.save()

    res.send({ message: "Registration cancelled successfully", registration })
  } catch (error) {
    res.send({ message: "Failed to cancel registration", error: error.message })
  }
})

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected")
    app.listen(process.env.PORT || 5000, () => {
      console.log(`Server running on port ${process.env.PORT || 5000}`)
    })
  })
  .catch((error) => {
    console.log("MongoDB connection error:", error)
  })