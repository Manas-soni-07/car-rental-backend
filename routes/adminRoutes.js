const express = require("express");
const { protect, allowRoles } = require("../middleware/auth");
const admin = require("../controllers/adminController");

const router = express.Router();

router.use(protect, allowRoles("admin"));

router.get("/platform-stats", admin.getPlatformStats);
router.get("/dashboard", admin.getAdminDashboard);

router.get("/users", admin.getUsers);
router.get("/users/:id", admin.getUserById);
router.put("/users/block/:id", admin.blockUser);
router.put("/users/unblock/:id", admin.unblockUser);

router.get("/hosts/pending", admin.getPendingHosts);
router.put("/hosts/approve/:id", admin.approveHost);
router.put("/hosts/reject/:id", admin.rejectHost);

router.get("/cars", admin.getCars);
router.put("/cars/hide/:id", admin.hideCar);
router.put("/cars/unhide/:id", admin.unhideCar);
router.delete("/cars/remove/:id", admin.removeCar);

router.get("/bookings", admin.getBookings);
router.get("/bookings/:id", admin.getBookingById);

router.get("/revenue", admin.getRevenue);
router.get("/analytics", admin.getAnalytics);

module.exports = router;
