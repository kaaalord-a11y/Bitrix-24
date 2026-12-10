const prisma = require('../db');

// Проверка формата UUID, используемого в вашей базе.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function boardOwnerMiddleware(req, res, next) {
  try {
    const { boardId } = req.params;

    if (
      typeof boardId !== 'string' ||
      !UUID_PATTERN.test(boardId)
    ) {
      return res.status(400).json({
        message: 'Некорректный ID доски'
      });
    }

    // Сразу ищем доску с учётом владельца.
    const board = await prisma.board.findFirst({
      where: {
        id: boardId,
        ownerId: req.userId
      }
    });

    if (!board) {
      return res.status(404).json({
        message: 'Доска не найдена или недоступна'
      });
    }

    req.board = board;

    return next();
  } catch (error) {
    console.error('Ошибка проверки доступа к доске:', error);

    return res.status(500).json({
      message: 'Ошибка сервера при проверке доступа'
    });
  }
}

module.exports = boardOwnerMiddleware;