const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    car: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Car",
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    totalAmount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "accepted",
        "rejected",
        "cancelled",
        "completed",
      ],
      default: "pending",
    },
    bookingStatus: {
      type: String,
      enum: ["pending", "accepted", "rejected", "cancelled"],
      default: "pending",
    },
    rideStatus: {
      type: String,
      enum: ["upcoming", "ongoing", "completed"],
      default: "upcoming",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "unpaid", "held", "released", "refunded"],
      default: "unpaid",
    },
    hostEarning: {
      type: Number,
      default: 0,
    },
    platformCommission: {
      type: Number,
      default: 0,
    },
    commissionPercentage: {
      type: Number,
      default: 15,
    },
    acceptedAt: Date,
    startedAt: Date,
    completedAt: Date,
    releasedAt: Date,
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    phoneNumber: {
      type: String,
      required: true,
    },
    cancelledAt: Date,
    cancellationReason: String,

    userMessage: String,
    hostMessage: String,
  },

  { timestamps: true },
);

bookingSchema.pre("save", function (next) {
  if (!this.totalAmount) {
    this.totalAmount = this.totalPrice || 0;
  }

  if ((!this.bookingStatus || this.status === "completed") && this.status) {
    if (["confirmed", "completed"].includes(this.status)) this.bookingStatus = "accepted";
    if (["pending", "accepted", "rejected", "cancelled"].includes(this.status)) {
      this.bookingStatus = this.status;
    }
  }

  next();
});

module.exports = mongoose.model("Booking", bookingSchema);
