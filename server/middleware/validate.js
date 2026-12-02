// Joi validation middleware (EER-74). Validates params, query and body before a route runs.
const JOI_MESSAGES = {
  'any.required': (d) => `${d.context.label} is required`,
  'any.only': (d) => `${d.context.label} must be one of: ${[].concat(d.context.valids).join(', ')}`,
  'any.invalid': (d) => `${d.context.label} is not allowed`,
  'object.base': (d) => `${d.context.label} must be an object`,
  'object.min': (d) => `${d.context.label} must include at least one field`,
  'array.base': (d) => `${d.context.label} must be an array`,
  'array.max': (d) => `${d.context.label} must contain at most ${d.context.limit} items`,
  'number.base': (d) => `${d.context.label} must be a number`,
  'number.integer': (d) => `${d.context.label} must be a whole number`,
  'number.min': (d) => `${d.context.label} must be at least ${d.context.limit}`,
  'number.max': (d) => `${d.context.label} must be at most ${d.context.limit}`,
  'string.base': (d) => `${d.context.label} must be a string`,
  'string.empty': (d) => `${d.context.label} must not be empty`,
  'string.min': (d) => `${d.context.label} must be at least ${d.context.limit} characters`,
  'string.max': (d) => `${d.context.label} must be at most ${d.context.limit} characters`,
  'string.email': (d) => `${d.context.label} must be a valid email address`,
  'string.pattern.base': (d) => `${d.context.label} has an invalid format`,
  'boolean.base': (d) => `${d.context.label} must be true or false`,
};

function describe(detail) {
  const build = JOI_MESSAGES[detail.type];
  return build ? build(detail) : detail.message;
}

// schemas: { params, query, body } - any subset.
// options: { params: { status, message }, body: {...}, query: {...} } overrides the 400 default.
function validate(schemas, options = {}) {
  const sources = ['params', 'query', 'body'];

  return function validateRequest(req, res, next) {
    for (const source of sources) {
      const schema = schemas[source];
      if (!schema) continue;

      const { error, value } = schema.validate(req[source] || {}, {
        abortEarly: false,
        convert: true,
        stripUnknown: true,
      });

      if (error) {
        const details = error.details.map((detail) => ({
          field: detail.path.join('.') || source,
          message: describe(detail),
        }));
        const overrides = options[source] || {};
        return res.status(overrides.status || 400).json({
          error: overrides.message || details[0].message,
          details,
        });
      }

      req[source] = value;
    }
    return next();
  };
}

module.exports = validate;

