# Shopper — API de Atualização Massiva de Preços (Backend)

Esta é a camada de backend do sistema de atualização massiva de preços da Shopper. Trata-se de uma API REST construída com Node.js + Express + TypeScript que recebe um arquivo CSV com códigos de produtos e novos preços, valida as regras de negócio definidas pelas áreas de Compras, Financeiro e Marketing, e aplica as atualizações no banco de dados MySQL.

---

## Pré-requisitos

Certifique-se de ter instalado em sua máquina:

- [Node.js](https://nodejs.org) v18 ou superior (já inclui o npm)
- [MySQL](https://dev.mysql.com/downloads/) v5.7 ou v8 (recomendado v8)
- [Git](https://git-scm.com)

---

## Configuração do ambiente

### 1. Clone o repositório

```bash
git clone https://github.com/seu-usuario/shopper-backend.git
cd shopper-backend
```

### 2. Instale as dependências

```bash
npm install
```

> **Windows:** caso receba erro de execução de scripts no PowerShell, troque para o CMD ou execute `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` no PowerShell como Administrador.

### 3. Configure as variáveis de ambiente

Copie o arquivo de exemplo e preencha com os dados da sua instância MySQL:

```bash
# Windows (CMD)
copy .env.example .env

# Linux / macOS
cp .env.example .env
```

Abra o `.env` e preencha:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=sua_senha_aqui
DB_NAME=shopper
PORT=3001
```

### 4. Crie o banco de dados e importe as tabelas

```bash
# Windows (CMD) — ajuste o caminho para onde está o database.sql
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS shopper;"
mysql -u root -p shopper < caminho\para\database.sql

# Linux / macOS
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS shopper;"
mysql -u root -p shopper < caminho/para/database.sql
```

> Se preferir usar o MySQL Workbench: crie o schema manualmente, abra o `database.sql` via `File → Open SQL Script` e execute com `Ctrl + Shift + Enter`.

---

## Rodando a aplicação

### Modo desenvolvimento (com hot reload)

```bash
npm run dev
```

### Modo produção

```bash
npm run build
npm start
```

O servidor sobe em `http://localhost:3001` por padrão (configurável via `PORT` no `.env`).

---

## Verificando se está funcionando

Acesse no navegador ou via curl:

```bash
curl http://localhost:3001/health
```

Resposta esperada:

```json
{ "status": "ok", "timestamp": "..." }
```

---

## Endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/health` | Verifica se o servidor está no ar |
| POST | `/api/products/validate` | Valida o arquivo CSV sem salvar no banco |
| POST | `/api/products/update` | Aplica as atualizações de preço no banco |

Ambos os endpoints `validate` e `update` esperam uma requisição `multipart/form-data` com o arquivo CSV no campo `file`.

---

## Formato do arquivo CSV

O arquivo deve conter exatamente estas colunas no cabeçalho (sem espaços, sem aspas):

```
product_code,new_price
18,9.50
1000,57.00
```

---

## Regras de validação aplicadas

- **Campos obrigatórios:** o CSV deve conter as colunas `product_code` e `new_price` com valores numéricos válidos
- **Produto existente:** o código deve existir na tabela `products`
- **Preço acima do custo:** o novo preço não pode ser inferior ao `cost_price` do produto
- **Limite de reajuste:** o novo preço deve estar entre 90% e 110% do preço atual
- **Consistência de packs:** ao reajustar um pack, os componentes também devem estar no arquivo com preços cuja soma seja igual ao novo preço do pack — e vice-versa

Consulte o arquivo [`DECISOES.md`](./DECISOES.md) para o detalhamento técnico de cada decisão de implementação.

---

## Estrutura do projeto

```
shopper-backend/
├── src/
│   ├── config/
│   │   └── db.ts            # Pool de conexões MySQL
│   ├── routes/
│   │   └── products.ts      # Endpoints da API
│   ├── services/
│   │   └── validation.ts    # Regras de negócio
│   └── app.ts               # Entry point
├── .env.example             # Modelo de variáveis de ambiente
├── DECISOES.md              # Decisões técnicas e de negócio
├── package.json
└── tsconfig.json
```
