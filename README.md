You’re almost there — the code **does** implement the README’s fallback logic and core flow, but the README needs to clearly reflect how to configure and run it, plus cover edge cases (seeding, obtaining API keys, troubleshooting). Here’s a ready-to-drop-in `README.md` you can commit:

````markdown
# AI SQL Query Generator

Lightweight CLI tool that translates natural language questions about your database into SQL, runs the generated query, and shows results. It has built-in model fallback (e.g., GPT-4 → GPT-3.5) and handles ambiguous requests by asking for clarification.

## Features

- Natural language → SQL via OpenAI chat models
- Model priority / fallback chain (`OPENAI_MODEL` or `OPENAI_MODEL_FALLBACKS`)
- Clarification detection (`CLARIFY:` prefix)
- Executes SQL against a MySQL/MariaDB-compatible database
- Safe deterministic generation with temperature 0
- Simple CLI interaction

## Requirements

- Node.js (recommended: 18.x or 20.x)
- MySQL-compatible database (you used MySQL Workbench successfully)
- OpenAI API key with access to the desired models

## Setup

### 1. Clone & install

```bash
git clone <your-repo-url>
cd ai-sql-generator
npm install
````

### 2. Obtain OpenAI API key

1. Sign in at [https://platform.openai.com](https://platform.openai.com) (or create an account).
2. In the dashboard, go to **API Keys** and create a new key.
3. Copy the key — you’ll place it into your `.env`.

### 3. Configure environment

Create a `.env` in project root with at least:

```env
OPENAI_API_KEY=sk-...your key...
# Optional: specify exact model or fallbacks in priority order
# OPENAI_MODEL=gpt-4-0613
OPENAI_MODEL_FALLBACKS=gpt-4-0613,gpt-4,gpt-3.5-turbo

DB_HOST=localhost
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=your_db_name
```

> **Tip:** If you’re unsure which DB user can access the new schema/tables, in MySQL Workbench run:
>
> ```sql
> SELECT USER();
> ```
>
> to see the current user, and test:
>
> ```sql
> SHOW DATABASES;
> USE your_db_name;
> SHOW TABLES;
> ```
>
> If permission errors surface, grant privileges (requires admin):
>
> ```sql
> GRANT ALL PRIVILEGES ON your_db_name.* TO 'your_db_user'@'localhost';
> FLUSH PRIVILEGES;
> ```

### 4. Seed test data

If you don't yet have data, create minimal example tables and insert rows manually in MySQL Workbench. Example:

```sql
CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100),
  price DECIMAL(10,2)
);

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT,
  amount DECIMAL(10,2),
  created_at DATETIME,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

INSERT INTO products (name, price) VALUES ('Widget', 9.99), ('Gadget', 14.99);
INSERT INTO orders (product_id, amount, created_at)
VALUES
  (1, 19.98, NOW() - INTERVAL 10 DAY),
  (2, 29.98, NOW() - INTERVAL 5 DAY);
```

### 5. Run the tool

```bash
npm start
```

You’ll be prompted to:

* Describe your schema (e.g., `orders(id, amount, created_at), products(id, name, price)`)
* Enter a natural language request (e.g., `Show me total sales grouped by product for the last 30 days`)

Output includes:

1. Which model produced the SQL.
2. The generated SQL.
3. The result set from your database.

## Example interaction

```
=== AI SQL Query Generator ===
Provide a brief description of your table(s) and relevant columns (e.g., orders(id, amount, created_at), products(id, name, price)):
orders(id, amount, created_at), products(id, name, price)
Enter your natural language request (e.g., total sales last month by product):
Show me total sales grouped by product for the last 30 days

[1] Translating to SQL via OpenAI...
[✔] Obtained SQL from model: gpt-4-0613

[2] Generated SQL:
SELECT p.name, SUM(o.amount) AS total_sales
FROM orders o
JOIN products p ON o.product_id = p.id
WHERE o.created_at >= NOW() - INTERVAL 30 DAY
GROUP BY p.name;

[3] Running SQL...

[4] Result:
┌─────────┬────────────┐
│ name    │ total_sales│
├─────────┼────────────┤
│ Widget  │ 19.98      │
│ Gadget  │ 29.98      │
└─────────┴────────────┘
```

## Fallback logic

The tool will try models in this order:

1. `OPENAI_MODEL` if set
2. Comma-separated list in `OPENAI_MODEL_FALLBACKS`
3. Defaults to: `gpt-4-0613`, then `gpt-4`, then `gpt-3.5-turbo`

If a model is unavailable (e.g., you don’t have access), it will warn and proceed to the next.

## Ambiguity handling

If the model responds with output prefixed `CLARIFY:`, it means it needs more context. You’ll see the message and can rephrase or supply additional detail.

## Troubleshooting

* **Model not found / access error**: Ensure your API key has access to the specified model. You can temporarily set `OPENAI_MODEL_FALLBACKS=gpt-3.5-turbo` to test.
* **DB connection failures**: Check credentials, host, and that the database is reachable. Test in MySQL Workbench first.
* **Permission denied on tables**: Grant appropriate privileges to the user.
* **Empty or malformed SQL**: Try rewording the natural language prompt; include schema names clearly.
