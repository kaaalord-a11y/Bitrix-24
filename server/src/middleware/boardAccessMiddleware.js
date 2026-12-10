const prisma = require('../db');

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function boardAccessMiddleware(req, res, next) {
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

    const board = await prisma.board.findUnique({
      where: {
        id: boardId
      },
      include: {
        members: {
          where: {
            userId: req.userId
          },
          select: {
            userId: true,
            role: true
          }
        }
      }
    });

    if (!board) {
      return res.status(404).json({
        message: 'Доска не найдена'
      });
    }

    let role = null;

    if (board.ownerId === req.userId) {
      role = 'owner';
    } else if (board.members.length > 0) {
      role = board.members[0].role;
    }

    if (!role) {
      return res.status(404).json({
        message: 'Доска не найдена или недоступна'
      });
    }

    req.board = board;
    req.boardRole = role;

    return next();
  } catch (error) {
    console.error('Ошибка проверки доступа к доске:', error);

    return res.status(500).json({
      message: 'Ошибка сервера при проверке доступа'
    });
  }
}

module.exports = boardAccessMiddleware;