require('dotenv').config();

const express = require('express');
const authRoutes = require('./routes/authRoutes');
const boardRoutes = require('./routes/boardRoutes');
const objectRoutes = require('./routes/objectRoutes');

if (!process.env.JWT_SECRET) {
  throw new Error('Не задана переменная окружения JWT_SECRET');
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/boards', boardRoutes);
app.use('/api', objectRoutes);

app.listen(PORT, () => {
  console.log(`VR Concept backend: http://localhost:${PORT}`);
});