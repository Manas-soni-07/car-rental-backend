const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");
const { clean: cleanXss } = require("xss-clean/lib/xss");
const hpp = require("hpp");
const cookieParser = require("cookie-parser");
const path = require("path");

dotenv.config();

const connectDB = require("./config/db");
const AppError = require("./utils/AppError");
const { sendSuccess } = require("./utils/apiResponse");
const errorHandler = require("./middleware/errorHandler");

const app = express();

const configuredOrigins = process.env.CLIENT_URL || process.env.FRONTEND_URL;
const allowedOrigins = (
  configuredOrigins || "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new AppError("Not allowed by CORS", 403));
  },
  credentials: true,
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
    errors: [],
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many auth attempts. Please try again later.",
    errors: [],
  },
});

const replaceObjectContents = (target, source) => {
  Object.keys(target).forEach((key) => delete target[key]);
  Object.assign(target, source);
};

const sanitizeNoSql = (req, res, next) => {
  ["body", "params"].forEach((key) => {
    if (req[key]) {
      mongoSanitize.sanitize(req[key]);
    }
  });

  if (req.query) {
    mongoSanitize.sanitize(req.query);
  }

  next();
};

const sanitizeXss = (req, res, next) => {
  if (req.body) {
    req.body = cleanXss(req.body);
  }

  if (req.params) {
    req.params = cleanXss(req.params);
  }

  if (req.query) {
    replaceObjectContents(req.query, cleanXss(req.query));
  }

  next();
};

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
      },
    },
  }),
);
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(sanitizeNoSql);
app.use(sanitizeXss);
app.use(hpp());

app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/api", apiLimiter);
app.use("/api/auth", authLimiter);

const authRoutes = require("./routes/authRoutes");
const carRoutes = require("./routes/carRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const hostRoutes = require("./routes/hostRoutes");
const adminRoutes = require("./routes/adminRoutes");
const cityRoutes = require("./routes/cityRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/cars", carRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/host", hostRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/cities", cityRoutes);

app.get("/", (req, res) => {
  sendSuccess(res, {
    message: "API Running",
    data: { status: "ok" },
  });
});

app.use((req, res, next) => {
  next(new AppError(`Route not found: ${req.originalUrl}`, 404));
});

app.use(errorHandler);

const PORT = process.env.PORT || 5000;
connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Server running on ${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
