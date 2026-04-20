import pool from '../config/db';

// Tipagem: como um produto existe no banco
export interface Product {
  code: number;
  name: string;
  cost_price: number;
  sales_price: number;
}

// Tipagem: uma linha do CSV após parsing
export interface CsvRow {
  product_code: string;
  new_price: string;
}

// Tipagem: resultado da validação de cada produto
export interface ValidationResult {
  code: number;
  name: string;
  current_price: number;
  new_price: number;
  errors: string[];
}

// Busca um produto pelo código. Retorna null se não existir.
async function getProduct(code: number): Promise<Product | null> {
  const [rows] = await pool.query<any[]>(
    'SELECT code, name, cost_price, sales_price FROM products WHERE code = ?',
    [code]
  );
  return rows.length > 0 ? rows[0] : null;
}

// Busca os componentes de um pack (se o produto for um pack)
// Retorna array vazio se o produto não for pack
async function getPackComponents(
  packId: number
): Promise<Array<{ product_id: number; qty: number }>> {
  const [rows] = await pool.query<any[]>(
    'SELECT product_id, qty FROM packs WHERE pack_id = ?',
    [packId]
  );
  return rows;
}

// Busca em quais packs um produto aparece como componente
async function getPacksContainingProduct(
  productId: number
): Promise<Array<{ pack_id: number; qty: number }>> {
  const [rows] = await pool.query<any[]>(
    'SELECT pack_id, qty FROM packs WHERE product_id = ?',
    [productId]
  );
  return rows;
}

// Valida uma linha individual do CSV e retorna os erros encontrados
function validatePriceChange(
  product: Product,
  newPrice: number
): string[] {
  const errors: string[] = [];

  // REGRA 2 (Financeiro): preço de venda não pode ficar abaixo do custo
  if (newPrice < product.cost_price) {
    errors.push(
      `Preço abaixo do custo (custo: R$${product.cost_price.toFixed(2)})`
    );
  }

  // REGRA 3 (Marketing): reajuste não pode ser maior ou menor que 10%
  const currentPrice = product.sales_price;
  const minAllowed = currentPrice * 0.9;
  const maxAllowed = currentPrice * 1.1;

  if (newPrice < minAllowed || newPrice > maxAllowed) {
    errors.push(
      `Reajuste fora do limite de 10% ` +
      `(permitido: R$${minAllowed.toFixed(2)} a R$${maxAllowed.toFixed(2)})`
    );
  }

  return errors;
}

// Função principal: valida todo o arquivo CSV
// Recebe as linhas do CSV e retorna um resultado por produto
export async function validateCsvData(
  csvRows: CsvRow[]
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];

  // Monta um mapa de código -> novo preço para facilitar consultas cruzadas
  // (necessário para verificar a regra dos packs)
  const priceMap = new Map<number, number>();

  // --- PASSO 1: Validações básicas de formato ---
  for (const row of csvRows) {
    const code = Number(row.product_code);
    const newPrice = Number(row.new_price);

    // Verifica se os campos existem e são numéricos válidos
    if (isNaN(code) || String(row.product_code).trim() === '') {
      results.push({
        code: 0,
        name: '—',
        current_price: 0,
        new_price: 0,
        errors: [`Código de produto inválido: "${row.product_code}"`],
      });
      continue;
    }

    if (isNaN(newPrice) || String(row.new_price).trim() === '') {
      results.push({
        code,
        name: '—',
        current_price: 0,
        new_price: 0,
        errors: [`Novo preço inválido: "${row.new_price}"`],
      });
      continue;
    }

    priceMap.set(code, newPrice);
  }

  // Se houver erros de formato, retorna imediatamente sem prosseguir
  if (results.length > 0) return results;

  // --- PASSO 2: Validações contra o banco de dados ---
  for (const [code, newPrice] of priceMap.entries()) {
    const product = await getProduct(code);

    // REGRA: produto deve existir no banco
    if (!product) {
      results.push({
        code,
        name: '—',
        current_price: 0,
        new_price: newPrice,
        errors: [`Produto com código ${code} não encontrado no banco de dados`],
      });
      continue;
    }

    // Validações de preço (regras 2 e 3)
    const errors = validatePriceChange(product, newPrice);

    results.push({
      code: product.code,
      name: product.name,
      current_price: product.sales_price,
      new_price: newPrice,
      errors,
    });
  }

  // Se já há erros nas validações básicas, retorna sem verificar packs
  // (evita confundir o usuário com erros em cascata)
  const hasBasicErrors = results.some((r) => r.errors.length > 0);
  if (hasBasicErrors) return results;

  // --- PASSO 3: REGRA 4 — Validação dos packs ---
  for (const [code] of priceMap.entries()) {
    const product = await getProduct(code);
    if (!product) continue;

    const components = await getPackComponents(code);
    const parentPacks = await getPacksContainingProduct(code);

    // Caso A: o código no CSV é de um PACK
    // Verifica se todos os componentes estão no arquivo E se a soma bate
    if (components.length > 0) {
      let sumOfComponents = 0;
      const missingComponents: number[] = [];

      for (const comp of components) {
        const compNewPrice = priceMap.get(comp.product_id);

        if (compNewPrice === undefined) {
          // Componente está ausente no CSV: busca preço atual do banco
          const compProduct = await getProduct(comp.product_id);
          if (compProduct) {
            sumOfComponents += compProduct.sales_price * comp.qty;
          }
          missingComponents.push(comp.product_id);
        } else {
          sumOfComponents += compNewPrice * comp.qty;
        }
      }

      const packNewPrice = priceMap.get(code)!;
      // Usa toFixed(2) para evitar erros de ponto flutuante na comparação
      const sumRounded = parseFloat(sumOfComponents.toFixed(2));
      const packRounded = parseFloat(packNewPrice.toFixed(2));

      if (sumRounded !== packRounded) {
        const result = results.find((r) => r.code === code);
        if (result) {
          result.errors.push(
            `Pack com preço inconsistente: soma dos componentes é ` +
            `R$${sumRounded.toFixed(2)}, mas o pack foi enviado como ` +
            `R$${packRounded.toFixed(2)}`
          );
        }
      }
    }

    // Caso B: o código no CSV é um COMPONENTE de algum pack
    // Verifica se o pack correspondente também está no arquivo
    if (parentPacks.length > 0) {
      for (const parentPack of parentPacks) {
        if (!priceMap.has(parentPack.pack_id)) {
          const result = results.find((r) => r.code === code);
          if (result) {
            result.errors.push(
              `Componente de um pack (código ${parentPack.pack_id}) — ` +
              `o arquivo deve conter o reajuste do pack também`
            );
          }
        }
      }
    }
  }

  return results;
}

// Aplica as atualizações de preço no banco de dados
// Só deve ser chamada após validateCsvData retornar sem erros
export async function applyPriceUpdates(
  csvRows: CsvRow[]
): Promise<void> {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    for (const row of csvRows) {
      const code = Number(row.product_code);
      const newPrice = Number(row.new_price);

      // Atualiza o sales_price do produto
      await connection.query(
        'UPDATE products SET sales_price = ? WHERE code = ?',
        [newPrice, code]
      );

      // REGRA EXTRA: se for um pack, atualiza também o cost_price
      // como soma dos custos dos componentes
      const [packRows] = await connection.query<any[]>(
        'SELECT product_id, qty FROM packs WHERE pack_id = ?',
        [code]
      );

      if (packRows.length > 0) {
        // Busca os custos atuais dos componentes (já atualizados se necessário)
        let totalCost = 0;
        for (const comp of packRows) {
          const [compRows] = await connection.query<any[]>(
            'SELECT cost_price FROM products WHERE code = ?',
            [comp.product_id]
          );
          if (compRows.length > 0) {
            totalCost += compRows[0].cost_price * comp.qty;
          }
        }

        await connection.query(
          'UPDATE products SET cost_price = ? WHERE code = ?',
          [parseFloat(totalCost.toFixed(2)), code]
        );
      }
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}