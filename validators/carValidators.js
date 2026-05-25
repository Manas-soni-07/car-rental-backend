const { z } = require("zod");

const fuelTypes = ["Petrol", "Diesel", "Electric", "CNG"];
const transmissions = ["Manual", "Automatic"];

const numberFromForm = (fieldName) =>
  z.coerce
    .number({
      invalid_type_error: `${fieldName} must be a number`,
    })
    .finite(`${fieldName} must be a valid number`);

const requiredCarBody = z.object({
  name: z.string().trim().min(1, "Car name is required"),
  brand: z.string().trim().min(1, "Brand is required"),
  pricePerDay: numberFromForm("Price per day").positive(
    "Price per day must be positive",
  ),
  seatingCapacity: numberFromForm("Seating capacity")
    .int("Seating capacity must be a whole number")
    .min(1, "Seating capacity must be at least 1")
    .max(20, "Seating capacity is too high"),
  fuelType: z.enum(fuelTypes, {
    message: "Fuel type must be Petrol, Diesel, Electric, or CNG",
  }),
  transmission: z.enum(transmissions, {
    message: "Transmission must be Manual or Automatic",
  }),
  location: z.string().trim().min(1, "Location is required"),
  city: z.string().trim().min(1, "City is required").optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().optional(),
  lat: z.coerce.number().finite().optional(),
  lng: z.coerce.number().finite().optional(),
  isAvailable: z.coerce.boolean().optional(),
  selfDrive: z.coerce.boolean().optional(),
});

const addCarSchema = z.object({
  body: requiredCarBody,
});

const updateCarSchema = z.object({
  body: requiredCarBody.partial(),
});

module.exports = {
  addCarSchema,
  updateCarSchema,
};
