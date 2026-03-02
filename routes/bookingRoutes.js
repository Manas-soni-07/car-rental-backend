
const express = require("express");
const { protect, allowRoles } = require("../middleware/auth.js");
const { 
  createBooking,
  getMyBookings,
  getBookingsForHost,
  cancelBooking,
  updateBookingStatus
} = require("../controllers/bookingController.js");

const router = express.Router();

router.use(protect);

// User routes
router.post("/create", createBooking);
router.get("/my-bookings", getMyBookings);

router.put("/cancel/:id", cancelBooking);  

// Host/Admin routes
router.get("/host", protect, allowRoles("host", "admin"), getBookingsForHost);
router.put("/update-status/:id", protect, allowRoles("host", "admin"), updateBookingStatus);





module.exports = router;