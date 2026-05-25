const express = require("express");
const { getPopularCities } = require("../controllers/cityController");

const router = express.Router();

router.get("/popular", getPopularCities);

module.exports = router;
