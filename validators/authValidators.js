const { z } = require("zod");

const phoneRegex = /^\+?[1-9]\d{9,14}$/;

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/\d/, "Password must contain at least one number");

const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(3, "Name must be at least 3 characters"),
    email: z.string().trim().toLowerCase().email("Please provide a valid email"),
    password: passwordSchema,
    phoneNumber: z
      .string()
      .trim()
      .regex(phoneRegex, "Please provide a valid phone number"),
    role: z.enum(["user", "host", "admin"], {
      message: "Role must be user, host, or admin",
    }),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Please provide a valid email"),
    password: z.string().min(1, "Password is required"),
  }),
});

module.exports = {
  registerSchema,
  loginSchema,
};
