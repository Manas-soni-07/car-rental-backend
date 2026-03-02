// controllers/userController.js
const Booking = require("../models/Booking");
const Car = require("../models/Car");

exports.getUserDashboard = async (req, res) => {
  try {
    // User ke bookings
    const bookings = await Booking.find({ user: req.user._id })
      .populate("car")  // car details
      .populate("user"); // user details (optional)

    // Total spent by user
    const totalSpent = bookings.reduce((sum, b) => sum + b.totalPrice, 0);

    res.json({ bookings, totalSpent });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server Error" });
  }
};