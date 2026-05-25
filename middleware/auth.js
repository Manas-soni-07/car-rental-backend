const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { sendError } = require("../utils/apiResponse");

const getTokenFromRequest = (req) => {
  if (req.cookies?.token) {
    return req.cookies.token;
  }

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.split(" ")[1];
  }

  return null;
};

const protect = async (req, res, next) => {
  const token = getTokenFromRequest(req);

  if (!token) {
    return sendError(res, {
      statusCode: 401,
      message: "Authentication required",
      errors: [],
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return sendError(res, {
        statusCode: 401,
        message: "User not found",
        errors: [],
      });
    }

    req.user = user;

    next();
  } catch (err) {
    return sendError(res, {
      statusCode: 401,
      message: "Token invalid",
      errors: [],
    });
  }
};

const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return sendError(res, {
        statusCode: 403,
        message: "Access denied",
        errors: [],
      });
    }
    next();
  };
};

module.exports = { protect, allowRoles };
