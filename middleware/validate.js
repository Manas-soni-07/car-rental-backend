const { ZodError } = require("zod");

const formatZodErrors = (error) => {
  return error.issues.map((issue) => ({
    field: issue.path.filter((part) => !["body", "params", "query"].includes(part)).join("."),
    message: issue.message,
  }));
};

const validate = (schema) => {
  return (req, res, next) => {
    try {
      const parsed = schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      });

      if (parsed.body) {
        req.body = parsed.body;
      }

      if (parsed.params) {
        req.params = parsed.params;
      }

      if (parsed.query) {
        req.query = parsed.query;
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: formatZodErrors(error),
        });
      }

      next(error);
    }
  };
};

module.exports = validate;
