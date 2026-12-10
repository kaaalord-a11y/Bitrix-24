function requireBoardRole(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.boardRole)) {
      return res.status(403).json({
        message: 'Недостаточно прав для выполнения операции'
      });
    }

    return next();
  };
}

const canEditBoard = requireBoardRole('owner', 'editor');

const canManageBoardAccess = requireBoardRole('owner');

module.exports = {
  requireBoardRole,
  canEditBoard,
  canManageBoardAccess
};