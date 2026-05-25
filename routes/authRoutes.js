const express = require("express");
const { register, login, logout, me } = require("../controllers/authController.js");
const { protect } = require("../middleware/auth.js");
const validate = require("../middleware/validate.js");
const {
  registerSchema,
  loginSchema,
} = require("../validators/authValidators.js");

const router = express.Router();

router.post("/register", validate(registerSchema), register);
router.post("/login", validate(loginSchema), login);
router.post("/logout", logout);
router.get("/me", protect, me);

module.exports = router;
