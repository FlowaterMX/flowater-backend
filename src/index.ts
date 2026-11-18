import express from 'express';
import pool from './helpers/mysql-config.js';

const app = express();

app.use(express.json());

app.get('/', async (req, res) => {
  const sql = 'SELECT * FROM alert';
  try {
    const [result, rows] = await pool.query(sql);
    res.json(result);
  } catch (error) {
    console.error(error);
  }
});

app.listen(3000, () => {
  console.log('Servidor iniciado en el puerto 3000');
});
