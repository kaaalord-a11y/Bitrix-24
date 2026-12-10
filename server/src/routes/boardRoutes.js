const express = require('express');
const prisma = require('../db');

const authMiddleware = require('../middleware/authMiddleware');
const boardAccessMiddleware = require('../middleware/boardAccessMiddleware');
const {
  canEditBoard,
  canManageBoardAccess
} = require('../middleware/boardPermissionMiddleware');

const router = express.Router();

router.use(authMiddleware);

const allowedRoles = ['editor', 'viewer'];

function isValidUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/*
  Создание доски.
  Владелец автоматически получает роль owner.
*/
router.post('/', async (req, res) => {
  try {
    const { title, description } = req.body;

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        message: 'Название доски должно содержать от 1 до 200 символов'
      });
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        message: 'Описание должно быть строкой или null'
      });
    }

    const board = await prisma.board.create({
      data: {
        title: title.trim(),
        description:
          typeof description === 'string'
            ? description.trim() || null
            : null,
        owner: {
          connect: {
            id: req.userId
          }
        },
        members: {
          create: {
            user: {
              connect: {
                id: req.userId
              }
            },
            role: 'owner'
          }
        }
      }
    });

    return res.status(201).json({
      message: 'Доска создана',
      board
    });
  } catch (error) {
    console.error('Ошибка создания доски:', error);

    return res.status(500).json({
      message: 'Ошибка сервера при создании доски'
    });
  }
});

/*
  Список досок пользователя:
  - собственные доски;
  - доски, к которым его пригласили.
*/
router.get('/', async (req, res) => {
  try {
    const boards = await prisma.board.findMany({
      where: {
        OR: [
          {
            ownerId: req.userId
          },
          {
            members: {
              some: {
                userId: req.userId
              }
            }
          }
        ]
      },
      orderBy: {
        updatedAt: 'desc'
      },
      select: {
        id: true,
        title: true,
        description: true,
        ownerId: true,
        isArchived: true,
        createdAt: true,
        updatedAt: true,
        members: {
          where: {
            userId: req.userId
          },
          select: {
            role: true
          }
        }
      }
    });

    const result = boards.map((board) => ({
      ...board,
      role:
        board.ownerId === req.userId
          ? 'owner'
          : board.members[0]?.role || null,
      members: undefined
    }));

    return res.json({
      boards: result
    });
  } catch (error) {
    console.error('Ошибка получения списка досок:', error);

    return res.status(500).json({
      message: 'Ошибка сервера при получении списка досок'
    });
  }
});

/*
  Открытие доски.
  Доступ имеют владелец, editor и viewer.
*/
router.get(
  '/:boardId',
  boardAccessMiddleware,
  async (req, res) => {
    const board = {
      ...req.board,
      members: undefined,
      currentUserRole: req.boardRole
    };

    return res.json({
      board
    });
  }
);

/*
  Приглашение пользователя на доску.
  Только владелец может управлять доступом.
*/
router.post(
  '/:boardId/members',
  boardAccessMiddleware,
  canManageBoardAccess,
  async (req, res) => {
    try {
      const { email, role } = req.body;

      if (typeof email !== 'string' || !email.trim()) {
        return res.status(400).json({
          message: 'Укажите email пользователя'
        });
      }

      if (!allowedRoles.includes(role)) {
        return res.status(400).json({
          message: 'Роль должна быть editor или viewer'
        });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const user = await prisma.user.findUnique({
        where: {
          email: normalizedEmail
        },
        select: {
          id: true,
          email: true,
          displayName: true
        }
      });

      if (!user) {
        return res.status(404).json({
          message: 'Пользователь с таким email не найден'
        });
      }

      if (user.id === req.board.ownerId) {
        return res.status(400).json({
          message: 'Владелец уже имеет полный доступ к доске'
        });
      }

      const existingMember = await prisma.boardMember.findUnique({
        where: {
          boardId_userId: {
            boardId: req.board.id,
            userId: user.id
          }
        }
      });

      if (existingMember) {
        return res.status(409).json({
          message: 'Пользователь уже имеет доступ к доске'
        });
      }

      const member = await prisma.boardMember.create({
        data: {
          boardId: req.board.id,
          userId: user.id,
          role
        },
        select: {
          boardId: true,
          userId: true,
          role: true,
          user: {
            select: {
              id: true,
              email: true,
              displayName: true
            }
          }
        }
      });

      return res.status(201).json({
        message: 'Пользователь приглашён на доску',
        member
      });
    } catch (error) {
      console.error('Ошибка приглашения пользователя:', error);

      if (error.code === 'P2002') {
        return res.status(409).json({
          message: 'Пользователь уже имеет доступ к доске'
        });
      }

      return res.status(500).json({
        message: 'Ошибка сервера при приглашении пользователя'
      });
    }
  }
);

/*
  Получение списка участников.
  Только владелец может просматривать управление доступом.
*/
router.get(
  '/:boardId/members',
  boardAccessMiddleware,
  canManageBoardAccess,
  async (req, res) => {
    try {
      const members = await prisma.boardMember.findMany({
        where: {
          boardId: req.board.id
        },
        select: {
          boardId: true,
          userId: true,
          role: true,
          user: {
            select: {
              id: true,
              email: true,
              displayName: true
            }
          }
        },
        orderBy: {
          role: 'asc'
        }
      });

      return res.json({
        members
      });
    } catch (error) {
      console.error('Ошибка получения участников:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при получении участников'
      });
    }
  }
);

/*
  Изменение роли участника.
  Владелец может назначить editor или viewer.
*/
router.patch(
  '/:boardId/members/:userId',
  boardAccessMiddleware,
  canManageBoardAccess,
  async (req, res) => {
    try {
      const { boardId, userId } = req.params;
      const { role } = req.body;

      if (!isValidUuid(userId)) {
        return res.status(400).json({
          message: 'Некорректный ID пользователя'
        });
      }

      if (!allowedRoles.includes(role)) {
        return res.status(400).json({
          message: 'Роль должна быть editor или viewer'
        });
      }

      if (userId === req.board.ownerId) {
        return res.status(400).json({
          message: 'Нельзя изменить роль владельца'
        });
      }

      const member = await prisma.boardMember.findUnique({
        where: {
          boardId_userId: {
            boardId,
            userId
          }
        }
      });

      if (!member) {
        return res.status(404).json({
          message: 'Участник доски не найден'
        });
      }

      const updatedMember = await prisma.boardMember.update({
        where: {
          boardId_userId: {
            boardId,
            userId
          }
        },
        data: {
          role
        },
        select: {
          boardId: true,
          userId: true,
          role: true
        }
      });

      return res.json({
        message: 'Роль пользователя изменена',
        member: updatedMember
      });
    } catch (error) {
      console.error('Ошибка изменения роли:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при изменении роли'
      });
    }
  }
);

/*
  Отзыв доступа.
  Только владелец может удалить участника.
*/
router.delete(
  '/:boardId/members/:userId',
  boardAccessMiddleware,
  canManageBoardAccess,
  async (req, res) => {
    try {
      const { boardId, userId } = req.params;

      if (!isValidUuid(userId)) {
        return res.status(400).json({
          message: 'Некорректный ID пользователя'
        });
      }

      if (userId === req.board.ownerId) {
        return res.status(400).json({
          message: 'Нельзя отозвать доступ у владельца'
        });
      }

      const member = await prisma.boardMember.findUnique({
        where: {
          boardId_userId: {
            boardId,
            userId
          }
        }
      });

      if (!member) {
        return res.status(404).json({
          message: 'Участник доски не найден'
        });
      }

      await prisma.boardMember.delete({
        where: {
          boardId_userId: {
            boardId,
            userId
          }
        }
      });

      return res.json({
        message: 'Доступ к доске отозван'
      });
    } catch (error) {
      console.error('Ошибка отзыва доступа:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при отзыве доступа'
      });
    }
  }
);

module.exports = router;