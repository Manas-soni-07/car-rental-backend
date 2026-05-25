const { sendError } = require("../utils/apiResponse");

const normalizeErrors = (error) => {
  if (Array.isArray(error.errors)) {
    return error.errors;
  }

  if (error.name === "ValidationError") {
    return Object.values(error.errors).map((err) => ({
      field: err.path,
      message: err.message,
    }));
  }

  if (error.name === "CastError") {
    return [{ field: error.path, message: "Invalid resource id" }];
  }

  return [];
};

const errorHandler = (error, req, res, next) => {
  const statusCode = error.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  const isProduction = process.env.NODE_ENV === "production";
  const message =
    isProduction && statusCode >= 500
      ? "Internal server error"
      : error.message || "Internal server error";

  const responseErrors = normalizeErrors(error);

  if (!isProduction && error.stack) {
    responseErrors.push({ stack: error.stack });
  }

  return sendError(res, {
    statusCode,
    message,
    errors: responseErrors,
  });
};

module.exports = errorHandler;
