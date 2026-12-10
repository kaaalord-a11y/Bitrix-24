const jwt = require('jsonwebtoken');

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (typeof authHeader !== 'string') {
    return res.status(401).json({
      message: 'Требуется авторизация'
    });
  }

  const match = authHeader.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({
      message: 'Используйте Authorization: Bearer <токен>'
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(match[1], process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      message: 'Токен недействителен или истёк'
    });
  }

  if (
    !decoded ||
    typeof decoded !== 'object' ||
    typeof decoded.userId !== 'string' ||
    !UUID_PATTERN.test(decoded.userId)
  ) {
    return res.status(401).json({
      message: 'Токен не содержит корректный ID пользователя'
    });
  }

  req.userId = decoded.userId;

  return next();
}

module.exports = authMiddleware;