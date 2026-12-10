const express = require('express');
const prisma = require('../db');

const authMiddleware = require('../middleware/authMiddleware');
const boardAccessMiddleware = require('../middleware/boardAccessMiddleware');
const {
  canEditBoard
} = require('../middleware/boardPermissionMiddleware');

const router = express.Router();

router.use(authMiddleware);

// Создание объекта на доске.
// Доступ: владелец или редактор.
router.post(
  '/boards/:boardId/objects',
  boardAccessMiddleware,
  canEditBoard,
  async (req, res) => {
    try {
      const {
        objectType,
        x,
        y,
        width,
        height,
        rotation,
        layerIndex,
        content,
        style
      } = req.body;

      if (typeof objectType !== 'string' || !objectType.trim()) {
        return res.status(400).json({
          message: 'Укажите тип объекта'
        });
      }

      const object = await prisma.boardObject.create({
        data: {
          boardId: req.params.boardId,
          createdBy: req.userId,
          objectType: objectType.trim(),
          x: x ?? 0,
          y: y ?? 0,
          width: width ?? 100,
          height: height ?? 100,
          rotation: rotation ?? 0,
          layerIndex: layerIndex ?? 0,
          content: content ?? {},
          style: style ?? {}
        }
      });

      return res.status(201).json({
        message: 'Объект создан',
        object
      });
    } catch (error) {
      console.error('Ошибка создания объекта:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при создании объекта'
      });
    }
  }
);

// Получение объектов доски.
// Доступ: владелец, редактор или наблюдатель.
router.get(
  '/boards/:boardId/objects',
  boardAccessMiddleware,
  async (req, res) => {
    try {
      const objects = await prisma.boardObject.findMany({
        where: {
          boardId: req.params.boardId
        },
        orderBy: {
          layerIndex: 'asc'
        }
      });

      return res.json({
        objects,
        role: req.boardRole
      });
    } catch (error) {
      console.error('Ошибка получения объектов:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при получении объектов'
      });
    }
  }
);

// Изменение объекта.
// Доступ: владелец или редактор.
router.patch(
  '/boards/:boardId/objects/:objectId',
  boardAccessMiddleware,
  canEditBoard,
  async (req, res) => {
    try {
      const { boardId, objectId } = req.params;

      const existingObject = await prisma.boardObject.findFirst({
        where: {
          id: objectId,
          boardId
        }
      });

      if (!existingObject) {
        return res.status(404).json({
          message: 'Объект не найден'
        });
      }

      const {
        objectType,
        x,
        y,
        width,
        height,
        rotation,
        layerIndex,
        isLocked,
        content,
        style
      } = req.body;

      const object = await prisma.boardObject.update({
        where: {
          id: objectId
        },
        data: {
          ...(objectType !== undefined && {
            objectType
          }),
          ...(x !== undefined && { x }),
          ...(y !== undefined && { y }),
          ...(width !== undefined && { width }),
          ...(height !== undefined && { height }),
          ...(rotation !== undefined && { rotation }),
          ...(layerIndex !== undefined && { layerIndex }),
          ...(isLocked !== undefined && { isLocked }),
          ...(content !== undefined && { content }),
          ...(style !== undefined && { style }),
          updatedAt: new Date()
        }
      });

      return res.json({
        message: 'Объект обновлён',
        object
      });
    } catch (error) {
      console.error('Ошибка обновления объекта:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при обновлении объекта'
      });
    }
  }
);

// Удаление объекта.
// Доступ: владелец или редактор.
router.delete(
  '/boards/:boardId/objects/:objectId',
  boardAccessMiddleware,
  canEditBoard,
  async (req, res) => {
    try {
      const { boardId, objectId } = req.params;

      const existingObject = await prisma.boardObject.findFirst({
        where: {
          id: objectId,
          boardId
        }
      });

      if (!existingObject) {
        return res.status(404).json({
          message: 'Объект не найден'
        });
      }

      await prisma.boardObject.delete({
        where: {
          id: objectId
        }
      });

      return res.json({
        message: 'Объект удалён'
      });
    } catch (error) {
      console.error('Ошибка удаления объекта:', error);

      return res.status(500).json({
        message: 'Ошибка сервера при удалении объекта'
      });
    }
  }
);

module.exports = router;