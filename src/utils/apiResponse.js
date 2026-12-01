// Success counterpart of the error envelope produced by error.middleware.js.
export const sendSuccess = (res, { statusCode = 200, message, data } = {}) => {
  const body = { success: true, message };
  if (data !== undefined) body.data = data;
  return res.status(statusCode).json(body);
};

export default sendSuccess;
