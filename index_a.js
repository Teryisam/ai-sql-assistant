import dotenv from "dotenv";
import readlineSync from "readline-sync";
import mysql from "mysql2/promise";
import { OpenAI } from "openai";
import { buildPrompt } from "./promptTemplates.js";

dotenv.config();

const {
  OPENAI_API_KEY,
  DB_HOST,
  DB_USER,
  DB_PASSWORD,
  DB_NAME
} = process.env;

if (!OPENAI_API_KEY) {
  console.error("Missing OPENAI_API_KEY in .env");
  process.exit(1);
}

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

async function getSQLFromAI(nlQuery, schema) {
  const prompt = buildPrompt(nlQuery, schema);
  const response = await openai.chat.completions.create({
    model: "gpt-4-0613", // or gpt-3.5-turbo if you don't have access
    messages: [{ role: "user", content: prompt }],
    temperature: 0.0,
    max_tokens: 500
  });

  const sql = response.choices[0].message.content.trim();
  return sql;
}

async function run() {
  // Optionally, you can hardcode or dynamically fetch schema description.
  // For demo, ask user to paste a short schema summary.
  console.log("=== AI SQL Query Generator ===");
  const schema = readlineSync.question(
    "Provide a brief description of your table(s) and relevant columns (e.g., orders(id, amount, created_at), products(id, name, price)): \n"
  );
  const nlQuery = readlineSync.question(
    "Enter your natural language request (e.g., total sales last month by product): \n"
  );

  console.log("\n[1] Translating to SQL via OpenAI...");
  let sql;
  try {
    sql = await getSQLFromAI(nlQuery, schema);
  } catch (err) {
    console.error("Failed to get SQL from AI:", err.message || err);
    process.exit(1);
  }

  if (sql.startsWith("CLARIFY:")) {
    console.log("AI needs clarification:", sql);
    process.exit(0);
  }

  console.log("\n[2] Generated SQL:\n", sql);

  // Connect to DB and execute
  let connection;
  try {
    connection = await mysql.createConnection({
      host: DB_HOST,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME
    });
  } catch (err) {
    console.error("DB connection failed:", err.message || err);
    process.exit(1);
  }

  try {
    console.log("\n[3] Running SQL...");
    const [rows] = await connection.execute(sql);
    console.log("\n[4] Result:");
    console.table(rows);
  } catch (err) {
    console.error("SQL execution error:", err.message || err);
  } finally {
    if (connection) await connection.end();
  }
}

run();
