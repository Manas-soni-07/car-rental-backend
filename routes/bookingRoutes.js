
const express = require("express");
const { protect, allowRoles } = require("../middleware/auth.js");
const validate = require("../middleware/validate.js");
const { 
  createBooking,
  getMyBookings,
  getBookingsForHost,
  cancelBooking,
  updateBookingStatus,
  startRide,
  completeRide,
  getBookedDates
} = require("../controllers/bookingController.js");
const {
  createBookingSchema,
  updateBookingStatusSchema,
} = require("../validators/bookingValidators.js");

const router = express.Router();

router.use(protect);

// User routes
router.post("/create", validate(createBookingSchema), createBooking);
router.get("/my-bookings", getMyBookings);

router.put("/cancel/:id", cancelBooking); 
router.get("/booked-dates/:carId", getBookedDates); 

// Host/Admin routes
router.get("/host", protect, allowRoles("host", "admin"), getBookingsForHost);
router.put(
  "/update-status/:id",
  protect,
  allowRoles("host", "admin"),
  validate(updateBookingStatusSchema),
  updateBookingStatus,
);

router.put(
  "/start-ride/:id",
  protect,
  allowRoles("host", "admin"),
  startRide,
);

router.put(
  "/complete-ride/:id",
  protect,
  allowRoles("host", "admin"),
  completeRide,
);



module.exports = router;
