const sendSuccess = (
  res,
  { statusCode = 200, message = "Success", data = {}, meta } = {},
) => {
  const response = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
};

const sendError = (
  res,
  { statusCode = 500, message = "Internal server error", errors = [] } = {},
) => {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
};

module.exports = {
  sendSuccess,
  sendError,
};
