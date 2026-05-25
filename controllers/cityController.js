const Car = require("../models/Car");
const Booking = require("../models/Booking");
const { sendSuccess, sendError } = require("../utils/apiResponse");

const publicCarMatch = {
  isAvailable: { $ne: false },
  isHidden: { $ne: true },
  moderationStatus: { $nin: ["hidden", "removed"] },
};

exports.getPopularCities = async (req, res) => {
  try {
    const [listingStats, bookingStats] = await Promise.all([
      Car.aggregate([
        { $match: publicCarMatch },
        {
          $group: {
            _id: "$city",
            activeListings: { $sum: 1 },
            averagePrice: { $avg: "$pricePerDay" },
          },
        },
        { $match: { _id: { $nin: [null, ""] } } },
      ]),
      Booking.aggregate([
        {
          $lookup: {
            from: "cars",
            localField: "car",
            foreignField: "_id",
            as: "car",
          },
        },
        { $unwind: "$car" },
        { $match: { "car.city": { $nin: [null, ""] } } },
        {
          $group: {
            _id: "$car.city",
            bookings: { $sum: 1 },
          },
        },
      ]),
    ]);

    const bookingsByCity = new Map(
      bookingStats.map((item) => [item._id?.toLowerCase(), item.bookings]),
    );

    const cities = listingStats
      .map((item) => ({
        city: item._id,
        activeListings: item.activeListings,
        averagePrice: Math.round(item.averagePrice || 0),
        bookings: bookingsByCity.get(item._id?.toLowerCase()) || 0,
        featured: ["delhi", "mumbai", "jaipur", "goa", "bangalore"].includes(
          item._id?.toLowerCase(),
        ),
      }))
      .sort((a, b) => b.bookings - a.bookings || b.activeListings - a.activeListings);

    return sendSuccess(res, {
      message: "Popular cities fetched",
      data: {
        cities: cities.slice(0, 10),
        featuredDestinations: cities.filter((city) => city.featured).slice(0, 5),
      },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};
