# Decisões Técnicas — Shopper Backend

## Contexto

Este documento explica as decisões tomadas no desenvolvimento da API
de atualização massiva de preços, incluindo as regras de negócio
implementadas e os motivos das escolhas técnicas.

---

## Regras de Negócio

### Regra 1 — Validação do arquivo CSV
O sistema verifica se o arquivo enviado possui as colunas `product_code`
e `new_price`, se os valores são numéricos válidos e se os códigos
existem no banco de dados antes de qualquer outra validação.

### Regra 2 — Preço abaixo do custo (Financeiro)
Nenhum produto pode ter seu preço de venda definido abaixo do seu preço
de custo (`cost_price`). Essa regra protege a margem mínima de operação.

### Regra 3 — Limite de reajuste de 10% (Marketing)
O novo preço deve estar entre 90% e 110% do preço atual. Reajustes
muito bruscos podem impactar negativamente a percepção dos clientes.

### Regra 4 — Consistência de pacotes (Packs)
- Se o CSV atualiza o preço de um **pack**, a soma dos novos preços dos
  componentes (multiplicada pelas quantidades) deve ser igual ao novo
  preço do pack.
- Se o CSV atualiza o preço de um **componente**, o pack que o contém
  também deve estar no arquivo.
- O `cost_price` de packs é recalculado automaticamente na atualização
  como a soma dos custos de seus componentes.

---

## Decisões Técnicas

### Por que Express e não Fastify ou NestJS?
Express é o framework Node.js mais documentado e amplamente usado.
Para um sistema com 2 endpoints, sua simplicidade é uma vantagem:
menos abstração, mais clareza no código.

### Por que mysql2 diretamente e não um ORM como Prisma ou Sequelize?
Com apenas 2 tabelas e queries simples, um ORM adicionaria complexidade
desnecessária (migrations, schema files, configuração extra). Com mysql2
as queries ficam explícitas e fáceis de auditar, o que é importante
para um sistema financeiro.

### Por que Pool de conexões e não uma conexão única?
O `mysql2.createPool` reutiliza conexões abertas ao invés de abrir uma
nova para cada requisição. Mesmo com baixo volume, é a prática correta
e evita erros de timeout em produção.

### Por que a validação re-executa antes do UPDATE?
O endpoint `/update` revalida o CSV mesmo que o frontend já tenha
chamado `/validate`. Isso previne atualizações indevidas caso alguém
chame a API diretamente (ex: via Postman ou script).

### Por que usar transação no applyPriceUpdates?
Se a atualização de um produto falhar no meio do processo, a transação
garante que nenhuma alteração parcial seja salva. Ou tudo é atualizado,
ou nada é — princípio de atomicidade.

### Por que Multer com memoryStorage?
Os arquivos CSV são pequenos (alguns KB) e temporários. Salvar em disco
criaria a necessidade de gerenciar limpeza de arquivos. Com
`memoryStorage`, o arquivo existe apenas em RAM durante o processamento.

### Formato do CSV esperado
O arquivo deve ter cabeçalho na primeira linha com exatamente estas
colunas (case-sensitive):

```
product_code,new_price
18,9.50
1000,57.00
```