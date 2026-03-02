const Car = require("../models/Car.js");

const addCar = async (req, res) => {
  try {

    const {
      name,
      brand,
      pricePerDay,
      fuelType,
      transmission,
      seatingCapacity,
      location
    } = req.body;

     const imagePath = `/uploads/${req.file.filename}`; 

    const car = await Car.create({
      name,
      brand,
      pricePerDay,
      fuelType,
      transmission,
      seatingCapacity,
      location,
      images:[imagePath],
      host: req.user.id
    });

    res.status(201).json({
      msg: "Car added successfully",
      car
    });

  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};

const getAllCar = async (req, res) => {
  try {
    const cars = await Car.find()
    .populate("host", "name email")   
      .sort({ createdAt: -1 });

    res.json(cars);
  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};

const getCarById = async (req, res) => {
  try {
    const car = await Car.findById(req.params.id)
      .populate("host", "name email");

    if (!car) {
      return res.status(404).json({ msg: "Car not found" });
    }

    res.json(car);
  } catch (err) {
    res.status(500).json({ msg: err.message });
  }
};

 const getHostCars = async (req, res) => {
  try {

    const cars = await Car.find()
      .sort({ createdAt: -1 });

    res.json({success:true,cars});

  } catch (err) {
    res.status(500).json({ success: false,msg: err.message });
  }
};


const deleteCarByHost = async (req, res) => {
  try {
    const car = await Car.findById(req.params.id);

    if (!car) {
      return res.status(404).json({success: false, msg: "Car not found" });
    }

    if (car.host.toString() !== req.user.id) {
      return res.status(403).json({ success: false, msg: "Not authorized" });
    }

    await car.deleteOne();

    res.json({ msg: "Car deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
};  

const updateCarByHost = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const car = await Car.findById(id);

    if (!car) {
      return res.status(404).json({ msg: "Car not found" });
    }

    if (car.host.toString() !== req.user.id) {
      return res.status(403).json({ msg: "Not authorized" });
    }

    Object.keys(updates).forEach((key) => {
      if (updates[key] !== undefined) {
        car[key] = updates[key];
      }
    });

    const updatedCar = await car.save();

    res.json({
      msg: "Car updated successfully",
      car: updatedCar,
    });
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};
 module.exports = { addCar,getAllCar ,getCarById, getHostCars,deleteCarByHost,updateCarByHost }