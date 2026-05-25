const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const phoneRegex = /^\+?[1-9]\d{9,14}$/;

const dateOnlySchema = (fieldName) =>
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${fieldName} must use YYYY-MM-DD format`);

const toStartOfDay = (value) => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const todayStart = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

const createBookingSchema = z
  .object({
    body: z.object({
      carId: z
        .string()
        .trim()
        .regex(objectIdRegex, "Please provide a valid car id"),
      startDate: dateOnlySchema("Start date"),
      endDate: dateOnlySchema("End date"),
      phoneNumber: z
        .string()
        .trim()
        .regex(phoneRegex, "Please provide a valid phone number"),
    }),
  })
  .superRefine(({ body }, ctx) => {
    const start = toStartOfDay(body.startDate);
    const end = toStartOfDay(body.endDate);

    if (!start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body", "startDate"],
        message: "Start date is invalid",
      });
      return;
    }

    if (!end) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body", "endDate"],
        message: "End date is invalid",
      });
      return;
    }

    if (start < todayStart()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body", "startDate"],
        message: "Start date must be today or a future date",
      });
    }

    if (end < todayStart()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body", "endDate"],
        message: "End date must be today or a future date",
      });
    }

    if (end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body", "endDate"],
        message: "End date must be after start date",
      });
    }
  });

const updateBookingStatusSchema = z.object({
  body: z.object({
    status: z.enum(["accepted", "rejected"]).optional(),
    bookingStatus: z.enum(["accepted", "rejected"]).optional(),
    bookingId: z.string().optional(),
  }).refine((body) => body.status || body.bookingStatus, {
    message: "Please provide status or bookingStatus",
  }),
});

module.exports = {
  createBookingSchema,
  updateBookingStatusSchema,
};
