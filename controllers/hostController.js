const Car = require("../models/Car");
const Booking = require("../models/Booking");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const getAmount = (booking) => booking.totalAmount || booking.totalPrice || 0;

const estimateHostEarning = (booking) => {
  if (booking.hostEarning) return booking.hostEarning;
  const percentage = booking.commissionPercentage || 15;
  return getAmount(booking) - Math.round((getAmount(booking) * percentage) / 100);
};

const getBookingStatus = (booking) =>
  ["confirmed", "completed"].includes(booking.status)
    ? "accepted"
    : booking.bookingStatus || booking.status;

const getRideStatus = (booking) =>
  booking.status === "completed" ? "completed" : booking.rideStatus || "upcoming";

const normalizeBookingForResponse = (booking) => {
  booking.bookingStatus = getBookingStatus(booking) || "pending";
  booking.rideStatus = getRideStatus(booking);
  booking.totalAmount = booking.totalAmount || booking.totalPrice || 0;
  booking.paymentStatus =
    !booking.paymentStatus || booking.paymentStatus === "pending"
      ? "unpaid"
      : booking.paymentStatus;
};

exports.getHostDashboard = async (req, res) => {
  try {
    const cars = await Car.find({ host: req.user._id });
    const carIds = cars.map((car) => car._id);

    const bookings = carIds.length
      ? await Booking.find({ car: { $in: carIds } })
          .populate("car")
          .populate("user", "name email phoneNumber")
          .sort({ createdAt: -1 })
      : [];

    bookings.forEach(normalizeBookingForResponse);

    const upcomingRides = bookings.filter(
      (b) => getBookingStatus(b) === "accepted" && getRideStatus(b) === "upcoming",
    ).length;
    const ongoingRides = bookings.filter((b) => getRideStatus(b) === "ongoing").length;
    const completedRides = bookings.filter((b) => getRideStatus(b) === "completed").length;

    const totalEarnings = bookings
      .filter((b) => getBookingStatus(b) === "accepted" || getRideStatus(b) === "completed")
      .reduce((sum, b) => sum + estimateHostEarning(b), 0);

    const pendingEarnings = bookings
      .filter(
        (b) =>
          getBookingStatus(b) === "accepted" &&
          getRideStatus(b) !== "completed" &&
          b.paymentStatus !== "released",
      )
      .reduce((sum, b) => sum + estimateHostEarning(b), 0);

    const releasedEarnings = bookings
      .filter((b) => b.paymentStatus === "released")
      .reduce((sum, b) => sum + (b.hostEarning || 0), 0);

    return sendSuccess(res, {
      message: "Host dashboard fetched",
      data: {
        cars,
        bookings,
        stats: {
          totalCars: cars.length,
          totalBookings: bookings.length,
          upcomingRides,
          ongoingRides,
          completedRides,
          totalEarnings,
          pendingEarnings,
          releasedEarnings,
        },
        totalEarnings,
      },
    });
  } catch (err) {
    console.error(err);
    return sendError(res, { statusCode: 500, message: "Server Error" });
  }
};
