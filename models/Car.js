const mongoose = require("mongoose");

const getImageUrl = (image) => {
  if (!image) return null;
  if (typeof image === "string") return image;
  return image.url || null;
};

const carSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    brand: { type: String, required: true },
    pricePerDay: { type: Number, required: true },

    fuelType: {
      type: String,
      enum: ["Petrol", "Diesel", "Electric", "CNG"],
    },

    transmission: {
      type: String,
      enum: ["Manual", "Automatic"],
    },

    seatingCapacity: Number,

    location: { type: String, required: true },
    city: {
      type: String,
      trim: true,
      index: true,
    },
    state: {
      type: String,
      trim: true,
      index: true,
    },
    country: {
      type: String,
      trim: true,
      default: "India",
      index: true,
    },
    coordinates: {
      lat: Number,
      lng: Number,
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true,
    },
    selfDrive: {
      type: Boolean,
      default: true,
      index: true,
    },
    totalTrips: {
      type: Number,
      default: 0,
      index: true,
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
      index: true,
    },
    totalReviews: {
      type: Number,
      default: 0,
    },

    // ✅ FIXED (Array banaya)
    images: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    unavailableDates: [Date],

    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isHidden: {
      type: Boolean,
      default: false,
    },
    moderationStatus: {
      type: String,
      enum: ["active", "hidden", "removed"],
      default: "active",
    },
  },
  { timestamps: true }
);

// Virtual Image URL
carSchema.virtual("imageURLs").get(function () {
  const baseURL = "http://localhost:5000";
  return (
    this.images
      ?.map((img) => {
        const url = getImageUrl(img);
        if (!url) return null;
        if (/^https?:\/\//i.test(url)) return url;
        return `${baseURL}${url.startsWith("/") ? url : `/${url}`}`;
      })
      .filter(Boolean) || []
  );
});

carSchema.set("toJSON", { virtuals: true });

carSchema.index({
  city: 1,
  isAvailable: 1,
  isHidden: 1,
  moderationStatus: 1,
  pricePerDay: 1,
});
carSchema.index({ fuelType: 1, transmission: 1, seatingCapacity: 1 });
carSchema.index({ ratingAverage: -1, totalTrips: -1, createdAt: -1 });
carSchema.index({ "coordinates.lat": 1, "coordinates.lng": 1 });

module.exports = mongoose.model("Car", carSchema);
