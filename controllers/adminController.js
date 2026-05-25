const mongoose = require("mongoose");
const User = require("../models/User");
const Car = require("../models/Car");
const Booking = require("../models/Booking");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const pageOptions = (query) => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
};

const paginated = async (model, filter, query, populate, sort = { createdAt: -1 }) => {
  const { page, limit, skip } = pageOptions(query);
  const findQuery = model.find(filter).sort(sort).skip(skip).limit(limit);

  if (populate) {
    populate.forEach((item) => findQuery.populate(item));
  }

  const [items, total] = await Promise.all([
    findQuery,
    model.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  };
};

const monthlyBookingStats = async () =>
  Booking.aggregate([
    {
      $group: {
        _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
        bookings: { $sum: 1 },
        revenue: { $sum: { $ifNull: ["$totalAmount", "$totalPrice"] } },
        commissions: { $sum: "$platformCommission" },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        bookings: 1,
        revenue: 1,
        commissions: 1,
      },
    },
  ]);

exports.getPlatformStats = async (req, res) => {
  try {
    const completedBookings = await Booking.find({
      rideStatus: "completed",
      paymentStatus: "released",
    }).select("totalAmount totalPrice platformCommission hostEarning");

    const stats = completedBookings.reduce(
      (acc, booking) => {
        const totalAmount = booking.totalAmount || booking.totalPrice || 0;
        acc.totalPlatformRevenue += totalAmount;
        acc.totalCommissionEarned += booking.platformCommission || 0;
        acc.totalReleasedPayouts += booking.hostEarning || 0;
        return acc;
      },
      {
        totalPlatformRevenue: 0,
        totalCommissionEarned: 0,
        totalCompletedRides: completedBookings.length,
        totalReleasedPayouts: 0,
      },
    );

    return sendSuccess(res, { message: "Platform stats fetched", data: stats });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getAdminDashboard = async (req, res) => {
  try {
    const [
      totalUsers,
      totalHosts,
      totalCars,
      totalBookings,
      totalCompletedRides,
      totalOngoingRides,
      monthlyStats,
      recentBookings,
      recentHosts,
      pendingVerifications,
      revenueTotals,
    ] = await Promise.all([
      User.countDocuments({ role: "user" }),
      User.countDocuments({ role: "host" }),
      Car.countDocuments({ moderationStatus: { $ne: "removed" } }),
      Booking.countDocuments(),
      Booking.countDocuments({ rideStatus: "completed" }),
      Booking.countDocuments({ rideStatus: "ongoing" }),
      monthlyBookingStats(),
      Booking.find()
        .populate("user", "name email")
        .populate("car", "name location")
        .sort({ createdAt: -1 })
        .limit(5),
      User.find({ role: "host" }).sort({ createdAt: -1 }).limit(5).select("-password"),
      User.find({ role: "host", verificationStatus: "pending" })
        .sort({ createdAt: -1 })
        .limit(5)
        .select("-password"),
      Booking.aggregate([
        {
          $group: {
            _id: null,
            totalPlatformRevenue: {
              $sum: {
                $cond: [
                  { $eq: ["$rideStatus", "completed"] },
                  { $ifNull: ["$totalAmount", "$totalPrice"] },
                  0,
                ],
              },
            },
            totalCommissionsEarned: { $sum: "$platformCommission" },
          },
        },
      ]),
    ]);

    const revenue = revenueTotals[0] || {
      totalPlatformRevenue: 0,
      totalCommissionsEarned: 0,
    };

    return sendSuccess(res, {
      message: "Admin dashboard fetched",
      data: {
        totalUsers,
        totalHosts,
        totalCars,
        totalBookings,
        totalCompletedRides,
        totalOngoingRides,
        totalPlatformRevenue: revenue.totalPlatformRevenue,
        totalCommissionsEarned: revenue.totalCommissionsEarned,
        monthlyRevenueStats: monthlyStats.map((item) => ({
          year: item.year,
          month: item.month,
          revenue: item.revenue,
          commissions: item.commissions,
        })),
        bookingGrowthStats: monthlyStats.map((item) => ({
          year: item.year,
          month: item.month,
          bookings: item.bookings,
        })),
        recentBookings,
        recentHosts,
        pendingVerifications,
      },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getUsers = async (req, res) => {
  try {
    const { page, limit, skip } = pageOptions(req.query);
    const [users, total] = await Promise.all([
      User.find({}).select("-password").sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments({}),
    ]);
    return sendSuccess(res, {
      message: "Users fetched",
      data: {
        users,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");
    if (!user) return sendError(res, { statusCode: 404, message: "User not found" });
    return sendSuccess(res, { message: "User fetched", data: { user } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.blockUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isBlocked: true },
      { new: true },
    ).select("-password");
    if (!user) return sendError(res, { statusCode: 404, message: "User not found" });
    return sendSuccess(res, { message: "User blocked", data: { user } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.unblockUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isBlocked: false },
      { new: true },
    ).select("-password");
    if (!user) return sendError(res, { statusCode: 404, message: "User not found" });
    return sendSuccess(res, { message: "User unblocked", data: { user } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getPendingHosts = async (req, res) => {
  try {
    const result = await paginated(
      User,
      { role: "host", verificationStatus: "pending" },
      req.query,
      null,
    );
    return sendSuccess(res, {
      message: "Pending hosts fetched",
      data: { hosts: result.items, pagination: result.pagination },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.approveHost = async (req, res) => {
  try {
    const host = await User.findOneAndUpdate(
      { _id: req.params.id, role: "host" },
      {
        isVerifiedHost: true,
        verificationStatus: "approved",
        verifiedAt: new Date(),
      },
      { new: true },
    ).select("-password");
    if (!host) return sendError(res, { statusCode: 404, message: "Host not found" });
    return sendSuccess(res, { message: "Host approved", data: { host } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.rejectHost = async (req, res) => {
  try {
    const host = await User.findOneAndUpdate(
      { _id: req.params.id, role: "host" },
      {
        isVerifiedHost: false,
        verificationStatus: "rejected",
        verifiedAt: undefined,
      },
      { new: true },
    ).select("-password");
    if (!host) return sendError(res, { statusCode: 404, message: "Host not found" });
    return sendSuccess(res, { message: "Host rejected", data: { host } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getCars = async (req, res) => {
  try {
    const result = await paginated(Car, {}, req.query, [{ path: "host", select: "name email" }]);
    return sendSuccess(res, {
      message: "Cars fetched",
      data: { cars: result.items, pagination: result.pagination },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.hideCar = async (req, res) => {
  try {
    const car = await Car.findByIdAndUpdate(
      req.params.id,
      { isHidden: true, moderationStatus: "hidden" },
      { new: true },
    );
    if (!car) return sendError(res, { statusCode: 404, message: "Car not found" });
    return sendSuccess(res, { message: "Car hidden", data: { car } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.unhideCar = async (req, res) => {
  try {
    const car = await Car.findByIdAndUpdate(
      req.params.id,
      { isHidden: false, moderationStatus: "active" },
      { new: true },
    );
    if (!car) return sendError(res, { statusCode: 404, message: "Car not found" });
    return sendSuccess(res, { message: "Car unhidden", data: { car } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.removeCar = async (req, res) => {
  try {
    const car = await Car.findById(req.params.id);
    if (!car) return sendError(res, { statusCode: 404, message: "Car not found" });
    await car.deleteOne();
    return sendSuccess(res, { message: "Car removed", data: { id: req.params.id } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getBookings = async (req, res) => {
  try {
    const result = await paginated(Booking, {}, req.query, [
      { path: "user", select: "name email" },
      { path: "car", select: "name location host", populate: { path: "host", select: "name email" } },
    ]);
    return sendSuccess(res, {
      message: "Bookings fetched",
      data: { bookings: result.items, pagination: result.pagination },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate("user", "name email phoneNumber")
      .populate("car", "name location host");
    if (!booking) return sendError(res, { statusCode: 404, message: "Booking not found" });
    return sendSuccess(res, { message: "Booking fetched", data: { booking } });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getRevenue = async (req, res) => {
  try {
    const [monthlyRevenue, totals] = await Promise.all([
      monthlyBookingStats(),
      Booking.aggregate([
        {
          $group: {
            _id: null,
            totalRevenue: {
              $sum: {
                $cond: [
                  { $eq: ["$rideStatus", "completed"] },
                  { $ifNull: ["$totalAmount", "$totalPrice"] },
                  0,
                ],
              },
            },
            totalCommissions: { $sum: "$platformCommission" },
            hostPayouts: { $sum: "$hostEarning" },
            pendingPayouts: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$bookingStatus", "accepted"] },
                      { $ne: ["$paymentStatus", "released"] },
                    ],
                  },
                  {
                    $subtract: [
                      { $ifNull: ["$totalAmount", "$totalPrice"] },
                      {
                        $round: [
                          {
                            $divide: [
                              {
                                $multiply: [
                                  { $ifNull: ["$totalAmount", "$totalPrice"] },
                                  { $ifNull: ["$commissionPercentage", 15] },
                                ],
                              },
                              100,
                            ],
                          },
                          0,
                        ],
                      },
                    ],
                  },
                  0,
                ],
              },
            },
            refundedAmounts: {
              $sum: {
                $cond: [
                  { $eq: ["$paymentStatus", "refunded"] },
                  { $ifNull: ["$totalAmount", "$totalPrice"] },
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    return sendSuccess(res, {
      message: "Revenue fetched",
      data: {
        ...(totals[0] || {
          totalRevenue: 0,
          totalCommissions: 0,
          hostPayouts: 0,
          pendingPayouts: 0,
          refundedAmounts: 0,
        }),
        monthlyRevenue,
      },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

exports.getAnalytics = async (req, res) => {
  try {
    const [
      mostBookedCities,
      mostBookedCars,
      topHosts,
      totalBookings,
      acceptedBookings,
      cancelledBookings,
      activeUsers,
    ] = await Promise.all([
      Booking.aggregate([
        { $lookup: { from: "cars", localField: "car", foreignField: "_id", as: "car" } },
        { $unwind: "$car" },
        { $group: { _id: "$car.location", bookings: { $sum: 1 } } },
        { $sort: { bookings: -1 } },
        { $limit: 10 },
        { $project: { _id: 0, city: "$_id", bookings: 1 } },
      ]),
      Booking.aggregate([
        { $group: { _id: "$car", bookings: { $sum: 1 } } },
        { $sort: { bookings: -1 } },
        { $limit: 10 },
        { $lookup: { from: "cars", localField: "_id", foreignField: "_id", as: "car" } },
        { $unwind: "$car" },
        { $project: { _id: 0, carId: "$car._id", name: "$car.name", bookings: 1 } },
      ]),
      Booking.aggregate([
        { $lookup: { from: "cars", localField: "car", foreignField: "_id", as: "car" } },
        { $unwind: "$car" },
        {
          $group: {
            _id: "$car.host",
            bookings: { $sum: 1 },
            earnings: { $sum: "$hostEarning" },
          },
        },
        { $sort: { earnings: -1, bookings: -1 } },
        { $limit: 10 },
        { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "host" } },
        { $unwind: "$host" },
        { $project: { _id: 0, hostId: "$host._id", name: "$host.name", bookings: 1, earnings: 1 } },
      ]),
      Booking.countDocuments(),
      Booking.countDocuments({ bookingStatus: "accepted" }),
      Booking.countDocuments({ bookingStatus: "cancelled" }),
      Booking.distinct("user", {
        createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      }),
    ]);

    return sendSuccess(res, {
      message: "Analytics fetched",
      data: {
        mostBookedCities,
        mostBookedCars,
        topHosts,
        bookingConversionStats: {
          totalBookings,
          acceptedBookings,
          conversionRate: totalBookings ? (acceptedBookings / totalBookings) * 100 : 0,
        },
        cancellationRate: totalBookings ? (cancelledBookings / totalBookings) * 100 : 0,
        activeUsers: activeUsers.length,
      },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};
