const Booking = require("../models/Booking");
const Car = require("../models/Car");
const User = require("../models/User");
const { sendEmail } = require("../utils/sendEmail");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const DEFAULT_COMMISSION_PERCENTAGE = 15;

const activeBookingQuery = (carId, requestedStart, requestedEnd, excludeId) => {
  const query = {
    car: carId,
    startDate: { $lte: requestedEnd },
    endDate: { $gte: requestedStart },
    $or: [
      { bookingStatus: "accepted", rideStatus: { $ne: "completed" } },
      { rideStatus: "ongoing" },
      { status: "confirmed" },
    ],
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return query;
};

const calculateEarnings = (amount, percentage = DEFAULT_COMMISSION_PERCENTAGE) => {
  const totalAmount = Number(amount) || 0;
  const commissionPercentage = Number(percentage) || DEFAULT_COMMISSION_PERCENTAGE;
  const platformCommission = Math.round((totalAmount * commissionPercentage) / 100);
  const hostEarning = totalAmount - platformCommission;

  return {
    totalAmount,
    commissionPercentage,
    platformCommission,
    hostEarning,
  };
};

const normalizeBooking = (booking) => {
  if (!booking.totalAmount) {
    booking.totalAmount = booking.totalPrice || 0;
  }

  if (
    !booking.bookingStatus ||
    ["confirmed", "completed"].includes(booking.status)
  ) {
    booking.bookingStatus =
      ["confirmed", "completed"].includes(booking.status)
        ? "accepted"
        : booking.status || "pending";
  }

  if (!booking.rideStatus || booking.status === "completed") {
    booking.rideStatus = booking.status === "completed" ? "completed" : "upcoming";
  }

  if (!booking.paymentStatus || booking.paymentStatus === "pending") {
    booking.paymentStatus = "unpaid";
  }
};

const sendBookingEmail = async (to, subject, message) => {
  try {
    await sendEmail(to, subject, message);
  } catch (err) {
    console.error("Email notification failed:", err.message);
  }
};

const createBooking = async (req, res) => {
  try {
    if (req.user.isBlocked) {
      return sendError(res, {
        statusCode: 403,
        message: "Blocked users cannot create bookings",
      });
    }

    const { carId, startDate, endDate, phoneNumber } = req.body;

    if (!carId || !startDate || !endDate || !phoneNumber) {
      return sendError(res, {
        statusCode: 400,
        message: "Please provide all fields",
      });
    }

    const requestedStart = new Date(`${startDate}T00:00:00`);
    const requestedEnd = new Date(`${endDate}T00:00:00`);

    if (Number.isNaN(requestedStart.getTime()) || Number.isNaN(requestedEnd.getTime())) {
      return sendError(res, { statusCode: 400, message: "Invalid date format" });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (requestedStart < today) {
      return sendError(res, { statusCode: 400, message: "Past date not allowed" });
    }

    if (requestedEnd < requestedStart) {
      return sendError(res, {
        statusCode: 400,
        message: "End date must be after start date",
      });
    }

    const car = await Car.findOne({
      _id: carId,
      isHidden: { $ne: true },
      moderationStatus: { $ne: "removed" },
    }).populate("host", "name email");
    if (!car) {
      return sendError(res, { statusCode: 404, message: "Car not found" });
    }

    const existingBooking = await Booking.findOne(
      activeBookingQuery(carId, requestedStart, requestedEnd),
    );

    if (existingBooking) {
      return sendError(res, {
        statusCode: 400,
        message: "Car already booked for selected dates",
      });
    }

    const diffTime = requestedEnd - requestedStart;
    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    const totalAmount = days * car.pricePerDay;

    const booking = await Booking.create({
      user: req.user.id,
      car: carId,
      startDate: requestedStart,
      endDate: requestedEnd,
      totalPrice: totalAmount,
      totalAmount,
      status: "pending",
      bookingStatus: "pending",
      rideStatus: "upcoming",
      paymentStatus: "unpaid",
      commissionPercentage: DEFAULT_COMMISSION_PERCENTAGE,
      phoneNumber,
    });

    await booking.populate("car", "name brand pricePerDay images location");
    await booking.populate("user", "name email");

    const user = await User.findById(req.user.id);

    await sendBookingEmail(
      user.email,
      "Booking Request Received",
      `Hi ${user.name},

Your booking request for ${car.name} has been received.

Pickup: ${startDate}
Return: ${endDate}
Total Price: Rs. ${totalAmount}

The host will accept or reject your booking soon.`,
    );

    await sendBookingEmail(
      car.host.email,
      "New Booking Request",
      `Hello ${car.host.name},

You have received a new booking request.

Car: ${car.name}
Customer: ${user.name}
Phone: ${phoneNumber}
Dates: ${startDate} - ${endDate}
Total Price: Rs. ${totalAmount}`,
    );

    return sendSuccess(res, {
      statusCode: 201,
      message: "Booking request created",
      data: booking,
    });
  } catch (err) {
    console.error("Create booking error:", err.message);
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ user: req.user.id })
      .populate("car", "name brand pricePerDay images location")
      .sort({ createdAt: -1 });
    bookings.forEach(normalizeBooking);

    return sendSuccess(res, {
      message: "Bookings fetched",
      data: bookings,
      meta: { count: bookings.length },
    });
  } catch (err) {
    console.error("Get my bookings error:", err.message);
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const getBookingsForHost = async (req, res) => {
  try {
    const cars = await Car.find({ host: req.user._id }).select("_id");

    if (!cars.length) {
      return sendSuccess(res, {
        message: "Host bookings fetched",
        data: [],
        meta: { count: 0 },
      });
    }

    const carIds = cars.map((c) => c._id);
    const bookings = await Booking.find({ car: { $in: carIds } })
      .populate("car", "name brand location")
      .populate("user", "name email")
      .sort({ createdAt: -1 });
    bookings.forEach(normalizeBooking);

    return sendSuccess(res, {
      message: "Host bookings fetched",
      data: bookings,
      meta: { count: bookings.length },
    });
  } catch (err) {
    console.error("Get host bookings error:", err);
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const updateBookingStatus = async (req, res) => {
  try {
    const requestedStatus = req.body.bookingStatus || req.body.status;
    const booking = await Booking.findById(req.params.id)
      .populate("car")
      .populate("user", "name email");

    if (!booking) {
      return sendError(res, { statusCode: 404, message: "Booking not found" });
    }

    normalizeBooking(booking);

    if (booking.car.host.toString() !== req.user.id && req.user.role !== "admin") {
      return sendError(res, { statusCode: 403, message: "Not authorized" });
    }

    if (!["accepted", "rejected"].includes(requestedStatus)) {
      return sendError(res, {
        statusCode: 400,
        message: "Booking status must be accepted or rejected",
      });
    }

    if (booking.bookingStatus !== "pending") {
      return sendError(res, {
        statusCode: 400,
        message: "Only pending bookings can be accepted or rejected",
      });
    }

    if (requestedStatus === "accepted") {
      const overlappingBooking = await Booking.findOne(
        activeBookingQuery(booking.car._id, booking.startDate, booking.endDate, booking._id),
      );

      if (overlappingBooking) {
        return sendError(res, {
          statusCode: 400,
          message: "Car already has an accepted booking for selected dates",
        });
      }

      booking.bookingStatus = "accepted";
      booking.status = "accepted";
      booking.paymentStatus = "held";
      booking.acceptedAt = new Date();

      await sendBookingEmail(
        booking.user.email,
        "Booking Accepted",
        `Hi ${booking.user.name},

Your booking for ${booking.car.name} has been accepted.

Dates: ${booking.startDate.toDateString()} - ${booking.endDate.toDateString()}
Total Price: Rs. ${booking.totalAmount || booking.totalPrice}`,
      );
    }

    if (requestedStatus === "rejected") {
      booking.bookingStatus = "rejected";
      booking.status = "rejected";

      await sendBookingEmail(
        booking.user.email,
        "Booking Rejected",
        `Hi ${booking.user.name},

Unfortunately your booking for ${booking.car.name} has been rejected.

Please try booking another car or select different dates.`,
      );
    }

    await booking.save();

    return sendSuccess(res, {
      message: "Booking status updated",
      data: booking,
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const startRide = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate("car")
      .populate("user", "name email");

    if (!booking) {
      return sendError(res, { statusCode: 404, message: "Booking not found" });
    }

    normalizeBooking(booking);

    if (booking.car.host.toString() !== req.user.id && req.user.role !== "admin") {
      return sendError(res, { statusCode: 403, message: "Not authorized" });
    }

    if (booking.bookingStatus !== "accepted") {
      return sendError(res, {
        statusCode: 400,
        message: "Only accepted bookings can be started",
      });
    }

    if (booking.rideStatus !== "upcoming") {
      return sendError(res, {
        statusCode: 400,
        message: "Only upcoming rides can be started",
      });
    }

    booking.rideStatus = "ongoing";
    booking.startedAt = new Date();
    await booking.save();
    await Car.findByIdAndUpdate(booking.car._id, { $inc: { totalTrips: 1 } });

    await sendBookingEmail(
      booking.user.email,
      "Ride Started",
      `Hi ${booking.user.name},

Your ride for ${booking.car.name} has started.`,
    );

    return sendSuccess(res, {
      message: "Ride started",
      data: booking,
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const completeRide = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate("car")
      .populate("user", "name email");

    if (!booking) {
      return sendError(res, { statusCode: 404, message: "Booking not found" });
    }

    normalizeBooking(booking);

    if (booking.car.host.toString() !== req.user.id && req.user.role !== "admin") {
      return sendError(res, { statusCode: 403, message: "Not authorized" });
    }

    if (booking.bookingStatus !== "accepted") {
      return sendError(res, {
        statusCode: 400,
        message: "Hosts cannot complete unaccepted rides",
      });
    }

    const host = await User.findById(booking.car.host).select(
      "name email isVerifiedHost verificationStatus",
    );

    if (!host?.isVerifiedHost || host.verificationStatus !== "approved") {
      return sendError(res, {
        statusCode: 403,
        message: "Host must be verified before earnings can be released",
      });
    }

    if (booking.rideStatus !== "ongoing") {
      return sendError(res, {
        statusCode: 400,
        message: "Only ongoing rides can be completed",
      });
    }

    const earnings = calculateEarnings(
      booking.totalAmount || booking.totalPrice,
      booking.commissionPercentage,
    );

    booking.totalAmount = earnings.totalAmount;
    booking.totalPrice = earnings.totalAmount;
    booking.commissionPercentage = earnings.commissionPercentage;
    booking.platformCommission = earnings.platformCommission;
    booking.hostEarning = earnings.hostEarning;
    booking.rideStatus = "completed";
    booking.status = "completed";
    booking.paymentStatus = "released";
    booking.completedAt = new Date();
    booking.releasedAt = new Date();

    await booking.save();

    await sendBookingEmail(
      booking.user.email,
      "Ride Completed",
      `Hi ${booking.user.name},

Your ride for ${booking.car.name} has been completed.`,
    );

    await sendBookingEmail(
      booking.user.email,
      "Payment Released",
      `Hi ${booking.user.name},

Payment for your completed ride has been released to the host.

Total: Rs. ${booking.totalAmount}
Host earning: Rs. ${booking.hostEarning}
Platform commission: Rs. ${booking.platformCommission}`,
    );

    if (host?.email) {
      await sendBookingEmail(
        host.email,
        "Payment Released",
        `Hello ${host.name},

Payment has been released for ${booking.car.name}.

Host earning: Rs. ${booking.hostEarning}
Platform commission: Rs. ${booking.platformCommission}`,
      );
    }

    return sendSuccess(res, {
      message: "Ride completed and payment released",
      data: booking,
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate("car", "host");

    if (!booking) {
      return sendError(res, { statusCode: 404, message: "Booking not found" });
    }

    normalizeBooking(booking);

    if (booking.bookingStatus === "cancelled" || booking.status === "cancelled") {
      return sendError(res, { statusCode: 400, message: "Already cancelled" });
    }

    if (booking.rideStatus === "completed" || booking.status === "completed") {
      return sendError(res, {
        statusCode: 400,
        message: "Completed booking cannot be cancelled",
      });
    }

    const userId = req.user._id.toString();
    const isUser = booking.user.toString() === userId;
    const isHost = booking.car?.host?.toString() === userId;
    const isAdmin = req.user.role === "admin";

    if (!isUser && !isHost && !isAdmin) {
      return sendError(res, { statusCode: 403, message: "Not authorized" });
    }

    booking.bookingStatus = "cancelled";
    booking.status = "cancelled";
    booking.paymentStatus = booking.paymentStatus === "held" ? "refunded" : "unpaid";
    booking.cancelledBy = req.user._id;
    booking.cancelledAt = new Date();

    await booking.save();

    return sendSuccess(res, {
      message: "Booking cancelled successfully",
      data: booking,
    });
  } catch (err) {
    console.error(err);
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const getBookedDates = async (req, res) => {
  try {
    const { carId } = req.params;

    const bookings = await Booking.find({
      car: carId,
      $or: [
        { bookingStatus: "accepted", rideStatus: { $ne: "completed" } },
        { rideStatus: "ongoing" },
        { status: "confirmed" },
      ],
    }).select("startDate endDate");

    const disabledDates = [];

    bookings.forEach((booking) => {
      const current = new Date(booking.startDate);
      const end = new Date(booking.endDate);

      while (current <= end) {
        disabledDates.push(new Date(current));
        current.setDate(current.getDate() + 1);
      }
    });

    return sendSuccess(res, {
      message: "Booked dates fetched",
      data: { dates: disabledDates },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getBookingsForHost,
  cancelBooking,
  updateBookingStatus,
  startRide,
  completeRide,
  getBookedDates,
};
