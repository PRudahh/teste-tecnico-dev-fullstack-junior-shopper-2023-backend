import { Router, Request, Response } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { validateCsvData, applyPriceUpdates, CsvRow } from '../services/validation';

const router = Router();

// Multer configurado para manter o arquivo em memória (sem salvar em disco)
// Limite de 5MB é mais que suficiente para CSVs de produtos
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Apenas arquivos CSV são aceitos'));
    }
  },
});

// POST /api/products/validate
// Recebe o CSV, valida todas as regras e retorna o resultado linha a linha
router.post(
  '/validate',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado' });
      }

      // csv-parse converte o buffer do CSV em array de objetos
      // columns: true usa a primeira linha como chave dos objetos
      // skip_empty_lines: true ignora linhas em branco
      const rows: CsvRow[] = parse(req.file.buffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });

      if (rows.length === 0) {
        return res.status(400).json({ error: 'O arquivo CSV está vazio' });
      }

      // Verifica se as colunas obrigatórias existem
      const requiredColumns = ['product_code', 'new_price'];
      const firstRow = rows[0];
      const missingColumns = requiredColumns.filter(
        (col) => !(col in firstRow)
      );

      if (missingColumns.length > 0) {
        return res.status(400).json({
          error: `Colunas obrigatórias ausentes no CSV: ${missingColumns.join(', ')}`,
        });
      }

      const results = await validateCsvData(rows);
      const hasErrors = results.some((r) => r.errors.length > 0);

      return res.json({
        valid: !hasErrors,
        results,
      });
    } catch (error: any) {
      console.error('Erro na validação:', error);
      return res.status(500).json({ error: 'Erro interno ao processar o arquivo' });
    }
  }
);

// POST /api/products/update
// Aplica as atualizações no banco. O frontend só chega aqui se validate passou sem erros.
router.post(
  '/update',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado' });
      }

      const rows: CsvRow[] = parse(req.file.buffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });

      // Re-valida antes de salvar (defesa contra chamadas diretas à API)
      const results = await validateCsvData(rows);
      const hasErrors = results.some((r) => r.errors.length > 0);

      if (hasErrors) {
        return res.status(422).json({
          error: 'Arquivo contém erros de validação. Execute a validação primeiro.',
          results,
        });
      }

      await applyPriceUpdates(rows);

      return res.json({ message: 'Preços atualizados com sucesso!' });
    } catch (error: any) {
      console.error('Erro na atualização:', error);
      return res.status(500).json({ error: 'Erro interno ao atualizar os preços' });
    }
  }
);

export default router;