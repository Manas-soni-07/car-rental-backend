
const Booking = require("../models/Booking");
const { sendSuccess, sendError } = require("../utils/apiResponse");

exports.getUserDashboard = async (req, res) => {
  try {

    const bookings = await Booking.find({ user: req.user._id })
      .populate("car")  // car details
      .populate("user"); // user details (optional)

    const totalSpent = bookings.reduce(
      (sum, b) => sum + (b.totalAmount || b.totalPrice || 0),
      0,
    );

    return sendSuccess(res, {
      message: "User dashboard fetched",
      data: { bookings, totalSpent },
    });
  } catch (err) {
    console.error(err);
    return sendError(res, { statusCode: 500, message: "Server Error" });
  }
};
