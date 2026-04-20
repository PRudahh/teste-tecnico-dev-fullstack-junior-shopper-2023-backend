import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import productsRouter from './routes/products';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Permite que o frontend (rodando em outra porta) acesse a API
app.use(cors({
  origin: 'http://localhost:3000', // porta padrão do React
}));

app.use(express.json());

// Rota de health check — útil para confirmar que o servidor está rodando
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/products', productsRouter);

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});

export default app;