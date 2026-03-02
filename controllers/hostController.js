// controllers/hostController.js
const Car = require("../models/Car");
const Booking = require("../models/Booking");

exports.getHostDashboard = async (req, res) => {
  try {

    const cars = await Car.find({ host: req.user._id });

    // Saari bookings populate
    const allBookings = await Booking.find()
      .populate("car")
      .populate("user");

    // Filter bookings jisme car host match ho
    const bookings = allBookings.filter(
      (b) => b.car && b.car.host.toString() === req.user._id.toString()
    );

    // Total earnings
    const totalEarnings = bookings.reduce((sum, b) => sum + b.totalPrice, 0);

    res.json({ cars, bookings, totalEarnings });
    
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server Error" });
  }
};