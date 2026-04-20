import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Cria um pool de conexões (mais eficiente que uma conexão única)
// Pool reutiliza conexões abertas em vez de abrir uma nova a cada query
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'shopper',
  waitForConnections: true,
  connectionLimit: 10,
});

export default pool;