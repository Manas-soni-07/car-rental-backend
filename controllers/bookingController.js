const Booking = require("../models/Booking");
const Car = require("../models/Car");

// ============================
// CREATE BOOKING
// ============================
const createBooking = async (req, res) => {
  try {
    const { carId, startDate, endDate } = req.body;

    if (!carId || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "Please provide all fields",
      });
    }

    const requestedStart = new Date(startDate);
    const requestedEnd = new Date(endDate);

    if (isNaN(requestedStart) || isNaN(requestedEnd)) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format",
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (requestedStart < today) {
      return res.status(400).json({
        success: false,
        message: "Past date not allowed",
      });
    }

    if (requestedEnd < requestedStart) {
      return res.status(400).json({
        success: false,
        message: "End date must be after start date",
      });
    }

    const car = await Car.findById(carId);
    if (!car) {
      return res.status(404).json({
        success: false,
        message: "Car not found",
      });
    }

    // ✅ Double booking check (fixed lowercase)
    const existingBooking = await Booking.findOne({
      car: carId,
      status: { $in: ["pending", "confirmed"] },
      startDate: { $lte: requestedEnd },
      endDate: { $gte: requestedStart },
    });

    if (existingBooking) {
      return res.status(400).json({
        success: false,
        message: "Car already booked for selected dates",
      });
    }

    // Price calculation
    const diffTime = Math.abs(requestedEnd - requestedStart);
    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    const totalPrice = days * car.pricePerDay;

    // ✅ Create booking (fixed enum case)
    const booking = await Booking.create({
      user: req.user.id,
      car: carId,
      startDate: requestedStart,
      endDate: requestedEnd,
      totalPrice,
      status: "pending",
      paymentStatus: "pending",
    });

    await booking.populate("car", "name brand pricePerDay images location");
    await booking.populate("user", "name email");

    res.status(201).json({
      success: true,
      message: "Booking successful",
      data: booking,
    });

  } catch (err) {
    console.error("Create booking error:", err.message);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};


const getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ user: req.user.id })
      .populate("car", "name brand pricePerDay images location")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: bookings.length,
      data: bookings,
    });
  } catch (err) {
    console.error("Get my bookings error:", err.message);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

const getBookingsForHost = async (req, res) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: "Not authorized" });
    }

    const cars = await Car.find({ host: req.user._id }).select("_id");

    if (!Array.isArray(cars) || cars.length === 0) {
      return res.json({
        success: true,
        count: 0,
        data: [],
      });
    }

    const carIds = cars.map((c) => c._id);

    const bookings = await Booking.find({ car: { $in: carIds } })
      .populate("car", "name brand location")
      .populate("user", "name email")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: bookings.length,
      data: bookings,
    });

  } catch (err) {
    console.error("FULL ERROR:", err);  // 🔥 important
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};
// ================= CONFIRM / REJECT =================
const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const bookingId = req.params.id; 

    const booking = await Booking.findById(bookingId).populate("car");

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    if (booking.car.host.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    booking.status = status; 
    await booking.save();

    res.json({
      success: true,
      message: "Booking updated",
      data: booking,
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};



const cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate("car", "host");

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    if (booking.status === "cancelled") {
      return res.status(400).json({ success: false, message: "Already cancelled" });
    }

    if (booking.status === "completed") {
      return res.status(400).json({ success: false, message: "Completed booking can't be cancelled" });
    }

    const userId = req.user._id.toString();

    const isUser = booking.user.toString() === userId;
    const isHost = booking.car?.host?.toString() === userId;
    const isAdmin = req.user.role === "admin";

    if (!isUser && !isHost && !isAdmin) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    booking.status = "cancelled";
    booking.cancelledBy = req.user._id;
    booking.cancelledAt = new Date();

    await booking.save();

    res.json({
      success: true,
      message: "Booking cancelled successfully",
      data: booking,
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};


module.exports = {
  createBooking,
  getMyBookings,
  getBookingsForHost,
  cancelBooking,
  updateBookingStatus
};