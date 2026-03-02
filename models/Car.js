const mongoose = require("mongoose");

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

    // ✅ FIXED (Array banaya)
    images: [
      {
        type: String,
      },
    ],

    unavailableDates: [Date],

    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// Virtual Image URL
carSchema.virtual("imageURLs").get(function () {
  const baseURL = "http://localhost:5000";
return this.images?.map((img) => img.url) || [];
});

carSchema.set("toJSON", { virtuals: true });

module.exports = mongoose.model("Car", carSchema);