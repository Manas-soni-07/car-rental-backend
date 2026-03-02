const express = require("express");
const { getHostDashboard } = require("../controllers/hostController");
const { protect, allowRoles } = require("../middleware/auth");

const router = express.Router();

router.get("/dashboard", protect, allowRoles("host", "admin"), getHostDashboard);

module.exports = router;