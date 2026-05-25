const express = require("express");
const { protect, allowRoles } = require("../middleware/auth.js");
const {
  addCar,
  getAllCar,
  searchCars,
  getTrendingCars,
  getCarById,
  getHostCars,
  deleteCarByHost,
  updateCarByHost,
} = require("../controllers/carController.js"); 
const upload = require("../middleware/upload.js");
const validate = require("../middleware/validate.js");
const {
  addCarSchema,
  updateCarSchema,
} = require("../validators/carValidators.js");

const router = express.Router();

router.post(
  "/add-car",
  protect,
  allowRoles("host", "admin"),
  upload.single("image"),
  validate(addCarSchema),
  addCar,
);

router.get("/all-cars", getAllCar);
router.get("/search", searchCars);
router.get("/trending", getTrendingCars);
router.get("/host/my-cars", protect, allowRoles("host", "admin"), getHostCars);
router.get("/:id", getCarById);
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
  upload.single("image"),
  validate(updateCarSchema),
  updateCarByHost,
);

module.exports = router;
