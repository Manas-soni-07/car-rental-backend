const express = require("express");
const { protect, allowRoles } = require("../middleware/auth.js");
const {
  addCar,
  getAllCar,
  getCarById,
  getHostCars,
  deleteCarByHost,
  updateCarByHost,
} = require("../controllers/carController.js");
const upload = require("../middleware/upload.js");

const router = express.Router();

router.post(
  "/add-car",
  protect,
  allowRoles("host", "admin"),
  upload.single("image"),
  addCar,
);

// Baaki routes same...
router.get("/all-cars", getAllCar);
router.get("/:id", getCarById);
router.get("/host/my-cars", protect, allowRoles("host", "admin"), getHostCars);
router.delete(
  "/deletebyhost/:id",
  protect,
  allowRoles("host", "admin"),
  deleteCarByHost,
);
router.put(
  "/updatebyhost/:id",
  protect,
  allowRoles("host", "admin"),
  updateCarByHost,
);

module.exports = router;
