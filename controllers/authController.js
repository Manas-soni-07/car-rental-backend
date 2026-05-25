const User = require('../models/User')
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken")
const { sendSuccess, sendError } = require("../utils/apiResponse");

const COOKIE_NAME = "token";
const TOKEN_EXPIRES_IN = "7d";
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const TEST_ADMIN_EMAIL = "taramanisoni87@gmail.com";

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite:
    process.env.COOKIE_SAMESITE ||
    (process.env.NODE_ENV === "production" ? "none" : "lax"),
  maxAge: COOKIE_MAX_AGE,
  path: "/",
});

const createToken = (user) =>
  jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: TOKEN_EXPIRES_IN },
  );

const toAuthUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const resolveRoleForEmail = (email, requestedRole = "user") => {
  if (email?.toLowerCase() === TEST_ADMIN_EMAIL) {
    return "admin";
  }

  return requestedRole === "admin" ? "user" : requestedRole;
};

const setAuthCookie = (res, token) => {
  res.cookie(COOKIE_NAME, token, getCookieOptions());
};

const clearAuthCookie = (res) => {
  const options = getCookieOptions();
  res.clearCookie(COOKIE_NAME, {
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite: options.sameSite,
    path: options.path,
  });
};

const register = async (req, res) => {
  try {
    const { name, email, password, role,phoneNumber } = req.body;

    const userExists = await User.findOne({ email });
    if (userExists) {
      return sendError(res, {
        statusCode: 400,
        message: "User already exists",
        errors: [],
      });
    }

    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashed,
      role: resolveRoleForEmail(email, role),
      phoneNumber,
      verificationSubmittedAt: role === "host" ? new Date() : undefined,
    });

    if (email.toLowerCase() === TEST_ADMIN_EMAIL && user.role !== "admin") {
      user.role = "admin";
      await user.save();
    }

    const token = createToken(user);
    setAuthCookie(res, token);

    sendSuccess(res, {
      statusCode: 201,
      message: "Registration successful",
      data: {
        user: toAuthUser(user),
      },
    });

  } catch (err) {
    sendError(res, {
      statusCode: 500,
      message: err.message,
      errors: [],
    });
  }
};

 const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return sendError(res, {
        statusCode: 400,
        message: "Invalid credentials",
        errors: [],
      });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return sendError(res, {
        statusCode: 400,
        message: "Invalid credentials",
        errors: [],
      });
    }

    if (user.isBlocked) {
      return sendError(res, {
        statusCode: 403,
        message: "Your account has been blocked",
        errors: [],
      });
    }

    const token = createToken(user);
    setAuthCookie(res, token);

    sendSuccess(res, {
      message: "Login successful",
      data: {
        user: toAuthUser(user),
      },
    });

  } catch (err) {
    sendError(res, {
      statusCode: 500,
      message: err.message,
      errors: [],
    });
  }
};

const logout = async (req, res) => {
  clearAuthCookie(res);

  return sendSuccess(res, {
    message: "Logout successful",
    data: {},
  });
};

const me = async (req, res) => {
  return sendSuccess(res, {
    message: "Authenticated user",
    data: {
      user: toAuthUser(req.user),
    },
  });
};

module.exports = { register, login, logout, me }
