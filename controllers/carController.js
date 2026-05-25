const Car = require("../models/Car.js");
const Booking = require("../models/Booking.js");
const User = require("../models/User.js");
const { cloudinary, assertCloudinaryConfig } = require("../config/cloudinary.js");
const { sendSuccess, sendError } = require("../utils/apiResponse.js");

const escapeRegex = (value = "") => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeCity = (city, location) => (city || location || "").trim();

const parseDateOnly = (value) => {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "invalid";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "invalid" : date;
};

const getPagination = (query) => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 12, 1), 60);
  return { page, limit, skip: (page - 1) * limit };
};

const publicCarFilter = {
  isAvailable: { $ne: false },
  isHidden: { $ne: true },
  moderationStatus: { $nin: ["hidden", "removed"] },
};

const activeBlockingBookingFilter = (pickup, dropoff) => ({
  startDate: { $lte: dropoff },
  endDate: { $gte: pickup },
  $or: [
    { bookingStatus: "accepted", rideStatus: { $ne: "completed" } },
    { rideStatus: "ongoing" },
    { status: "confirmed" },
  ],
});

const getUnavailableCarIds = async (pickup, dropoff) => {
  if (!pickup || !dropoff) return [];
  const bookings = await Booking.find(activeBlockingBookingFilter(pickup, dropoff)).select("car");
  return [...new Set(bookings.map((booking) => booking.car.toString()))];
};

const buildSort = (sort) => {
  switch (sort) {
    case "price-high":
      return { pricePerDay: -1 };
    case "rating":
      return { ratingAverage: -1, totalTrips: -1 };
    case "newest":
      return { createdAt: -1 };
    case "popularity":
      return { totalTrips: -1, ratingAverage: -1 };
    case "price-low":
    default:
      return { pricePerDay: 1 };
  }
};

const allowedFuelTypes = ["Petrol", "Diesel", "Electric", "CNG"];
const allowedTransmissions = ["Manual", "Automatic"];

const uploadImageToCloudinary = (file) => {
  assertCloudinaryConfig();

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "car-rental/cars",
        resource_type: "image",
        transformation: [
          { width: 1400, height: 900, crop: "limit" },
          { quality: "auto", fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error) return reject(error);

        resolve({
          public_id: result.public_id,
          url: result.secure_url,
        });
      },
    );

    uploadStream.end(file.buffer);
  });
};

const deleteCloudinaryImage = async (image) => {
  if (!image || typeof image === "string" || !image.public_id) return;

  try {
    assertCloudinaryConfig();
    await cloudinary.uploader.destroy(image.public_id, {
      resource_type: "image",
    });
  } catch (error) {
    console.error(`Cloudinary delete failed for ${image.public_id}:`, error.message);
  }
};

const deleteCloudinaryImages = async (images = []) => {
  await Promise.all(images.map((image) => deleteCloudinaryImage(image)));
};

const addCar = async (req, res) => {
  try {
    if (req.user.isBlocked) {
      return sendError(res, {
        statusCode: 403,
        message: "Blocked users cannot add cars",
      });
    }


    const {
      name,
      brand,
      pricePerDay,
      fuelType,
      transmission,
      seatingCapacity,
      location
    } = req.body;

    if (!req.file) {
      return sendError(res, {
        statusCode: 400,
        message: "Car image is required",
        errors: [{ field: "image", message: "Car image is required" }],
      });
    }

    const uploadedImage = await uploadImageToCloudinary(req.file);

    const car = await Car.create({
      name,
      brand,
      pricePerDay,
      fuelType,
      transmission,
      seatingCapacity,
      location,
      city: normalizeCity(req.body.city, location),
      state: req.body.state,
      country: req.body.country || "India",
      coordinates: {
        lat: req.body.lat ? Number(req.body.lat) : undefined,
        lng: req.body.lng ? Number(req.body.lng) : undefined,
      },
      isAvailable: req.body.isAvailable !== undefined ? req.body.isAvailable : true,
      selfDrive: req.body.selfDrive !== undefined ? req.body.selfDrive : true,
      images: [uploadedImage],
      host: req.user.id
    });

    return res.status(201).json({
      success: true,
      message: "Car added successfully",
      data: car,
      car,
    });

  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const getAllCar = async (req, res) => {
  try {
    const cars = await Car.find({
      isHidden: { $ne: true },
      moderationStatus: { $ne: "removed" },
    })
    .populate("host", "name email")   
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      message: "Cars fetched successfully",
      data: cars,
      cars,
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const searchCars = async (req, res) => {
  try {
    const {
      city,
      pickupDate,
      returnDate,
      minPrice,
      maxPrice,
      fuelType,
      transmission,
      seatingCapacity,
      selfDrive,
      rating,
      hostVerifiedOnly,
      pickupLat,
      pickupLng,
      radiusKm,
      sort,
    } = req.query;

    const pickup = parseDateOnly(pickupDate);
    const dropoff = parseDateOnly(returnDate);

    if (pickup === "invalid" || dropoff === "invalid") {
      return sendError(res, { statusCode: 400, message: "Dates must use YYYY-MM-DD format" });
    }

    if ((pickup && !dropoff) || (!pickup && dropoff)) {
      return sendError(res, { statusCode: 400, message: "Both pickupDate and returnDate are required for date search" });
    }

    if (pickup && dropoff) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (pickup < today) {
        return sendError(res, { statusCode: 400, message: "Pickup date cannot be in the past" });
      }

      if (dropoff < pickup) {
        return sendError(res, { statusCode: 400, message: "Return date must be after pickup date" });
      }
    }

    const min = minPrice !== undefined ? Number(minPrice) : undefined;
    const max = maxPrice !== undefined ? Number(maxPrice) : undefined;

    if (
      (min !== undefined && (!Number.isFinite(min) || min < 0)) ||
      (max !== undefined && (!Number.isFinite(max) || max < 0))
    ) {
      return sendError(res, { statusCode: 400, message: "Price filters cannot be negative" });
    }

    if (fuelType && !allowedFuelTypes.includes(fuelType)) {
      return sendError(res, { statusCode: 400, message: "Invalid fuel type" });
    }

    if (transmission && !allowedTransmissions.includes(transmission)) {
      return sendError(res, { statusCode: 400, message: "Invalid transmission" });
    }

    const query = { ...publicCarFilter };

    if (city?.trim()) {
      query.city = new RegExp(`^${escapeRegex(city.trim())}$`, "i");
    }

    if (min !== undefined || max !== undefined) {
      query.pricePerDay = {};
      if (min !== undefined) query.pricePerDay.$gte = min;
      if (max !== undefined) query.pricePerDay.$lte = max;
    }

    if (fuelType) query.fuelType = fuelType;
    if (transmission) query.transmission = transmission;
    if (seatingCapacity) query.seatingCapacity = { $gte: Number(seatingCapacity) };
    if (selfDrive !== undefined) query.selfDrive = selfDrive === "true";
    if (rating) query.ratingAverage = { $gte: Number(rating) };
    if (pickupLat && pickupLng) {
      const lat = Number(pickupLat);
      const lng = Number(pickupLng);
      const radius = Math.min(Number(radiusKm) || 25, 200);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return sendError(res, { statusCode: 400, message: "Pickup coordinates are invalid" });
      }

      const latDelta = radius / 111;
      const lngDelta = radius / (111 * Math.cos((lat * Math.PI) / 180));
      query["coordinates.lat"] = { $gte: lat - latDelta, $lte: lat + latDelta };
      query["coordinates.lng"] = { $gte: lng - lngDelta, $lte: lng + lngDelta };
    }
    if (hostVerifiedOnly === "true") {
      const verifiedHostIds = await User.find({
        role: "host",
        isVerifiedHost: true,
        verificationStatus: "approved",
      }).distinct("_id");
      query.host = { $in: verifiedHostIds };
    }

    const unavailableCarIds = await getUnavailableCarIds(pickup, dropoff);
    if (unavailableCarIds.length) {
      query._id = { $nin: unavailableCarIds };
    }

    const { page, limit, skip } = getPagination(req.query);
    let carQuery = Car.find(query)
      .populate("host", "name email isVerifiedHost verificationStatus")
      .sort(buildSort(sort))
      .skip(skip)
      .limit(limit);

    const [cars, total] = await Promise.all([carQuery, Car.countDocuments(query)]);

    return sendSuccess(res, {
      message: "Cars search completed",
      data: {
        cars,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit) || 1,
        },
        filters: {
          city,
          pickupDate,
          returnDate,
          unavailableCount: unavailableCarIds.length,
        },
      },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const getTrendingCars = async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 8, 20);
    const cars = await Car.aggregate([
      { $match: publicCarFilter },
      {
        $lookup: {
          from: "bookings",
          localField: "_id",
          foreignField: "car",
          as: "bookings",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "host",
          foreignField: "_id",
          as: "host",
        },
      },
      { $unwind: { path: "$host", preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          bookingCount: { $size: "$bookings" },
          verifiedBoost: {
            $cond: [
              {
                $and: [
                  { $eq: ["$host.isVerifiedHost", true] },
                  { $eq: ["$host.verificationStatus", "approved"] },
                ],
              },
              10,
              0,
            ],
          },
          trendingScore: {
            $add: [
              { $multiply: [{ $size: "$bookings" }, 5] },
              { $multiply: ["$ratingAverage", 3] },
              "$totalTrips",
            ],
          },
        },
      },
      { $addFields: { trendingScore: { $add: ["$trendingScore", "$verifiedBoost"] } } },
      { $sort: { trendingScore: -1, createdAt: -1 } },
      { $limit: limit },
      { $project: { bookings: 0, "host.password": 0 } },
    ]);

    return sendSuccess(res, {
      message: "Trending cars fetched",
      data: { cars },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

const getCarById = async (req, res) => {
  try {
    const car = await Car.findById(req.params.id)
      .populate("host", "name email");

    if (!car) {
      return sendError(res, { statusCode: 404, message: "Car not found" });
    }

    if (
      req.user?.role !== "admin" &&
      (car.isHidden || car.moderationStatus === "removed")
    ) {
      return sendError(res, { statusCode: 404, message: "Car not found" });
    }

    return res.json({
      success: true,
      message: "Car fetched successfully",
      data: car,
      car,
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};

 const getHostCars = async (req, res) => {
  try {

    const cars = await Car.find({ host: req.user._id })
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      message: "Host cars fetched successfully",
      data: cars,
      cars,
    });

  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};


const deleteCarByHost = async (req, res) => {
  try {
    const car = await Car.findById(req.params.id);

    if (!car) {
      return sendError(res, { statusCode: 404, message: "Car not found" });
    }

    if (car.host.toString() !== req.user.id) {
      return sendError(res, { statusCode: 403, message: "Not authorized" });
    }

    await deleteCloudinaryImages(car.images);
    await car.deleteOne();

    return sendSuccess(res, {
      message: "Car deleted successfully",
      data: { id: req.params.id },
    });
  } catch (err) {
    return sendError(res, { statusCode: 500, message: err.message });
  }
};  

const updateCarByHost = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const car = await Car.findById(id);

    if (!car) {
      return sendError(res, { statusCode: 404, message: "Car not found" });
    }

    if (car.host.toString() !== req.user.id) {
      return sendError(res, { statusCode: 403, message: "Not authorized" });
    }

    Object.keys(updates).forEach((key) => {
      if (updates[key] !== undefined) {
        if (key === "lat" || key === "lng") return;
        car[key] = updates[key];
      }
    });

    if (updates.city || updates.location) {
      car.city = normalizeCity(updates.city, updates.location || car.location);
    }

    if (updates.lat || updates.lng) {
      car.coordinates = {
        lat: updates.lat ? Number(updates.lat) : car.coordinates?.lat,
        lng: updates.lng ? Number(updates.lng) : car.coordinates?.lng,
      };
    }

    if (req.file) {
      const previousImages = car.images || [];
      const uploadedImage = await uploadImageToCloudinary(req.file);
      car.images = [uploadedImage];
      await deleteCloudinaryImages(previousImages);
    }

    const updatedCar = await car.save();

    return res.json({
      success: true,
      message: "Car updated successfully",
      data: updatedCar,
      car: updatedCar,
    });
  } catch (error) {
    return sendError(res, { statusCode: 500, message: error.message });
  }
};
 module.exports = { addCar,getAllCar ,searchCars,getTrendingCars,getCarById, getHostCars,deleteCarByHost,updateCarByHost }
