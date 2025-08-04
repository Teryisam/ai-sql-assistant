import dotenv from "dotenv";
import readlineSync from "readline-sync";
import mysql from "mysql2/promise";
import { OpenAI } from "openai";
import { buildPrompt } from "./promptTemplates.js";

dotenv.config();

const {
  OPENAI_API_KEY,
  OPENAI_MODEL, // optional single preferred model
  OPENAI_MODEL_FALLBACKS, // optional comma-separated fallback list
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

// build the ordered list of models to try
function getModelQueue() {
  if (OPENAI_MODEL) {
    return [OPENAI_MODEL];
  }
  if (OPENAI_MODEL_FALLBACKS) {
    return OPENAI_MODEL_FALLBACKS.split(",").map(m => m.trim()).filter(Boolean);
  }
  // default priority
  return ["gpt-4-0613", "gpt-4", "gpt-3.5-turbo"];
}

async function getSQLFromAI(nlQuery, schema) {
  const prompt = buildPrompt(nlQuery, schema);
  const models = getModelQueue();

  let lastError = null;
  for (const model of models) {
    try {
      const response = await openai.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a SQL generator. Given a plain-language request and a schema description, output only the SQL query. If the request is ambiguous, prefix output with CLARIFY:"
          },
          { role: "user", content: prompt }
        ],
        temperature: 0.0,
        max_tokens: 700
      });

      const raw = response.choices?.[0]?.message?.content;
      if (!raw) {
        throw new Error(`Empty response from model ${model}`);
      }
      const sql = raw.trim();
      console.log(`\n[✔] Obtained SQL from model: ${model}`);
      return sql;
    } catch (err) {
      lastError = err;
      const msg = err?.message || err;
      if (msg.includes("does not exist") || msg.includes("Model")) {
        console.warn(`[!] Model "${model}" unavailable or denied: ${msg}. Trying next fallback.`);
        continue;
      }
      // for other errors (rate-limit etc), surface but try next if it's recoverable
      console.warn(`[!] Error with model "${model}": ${msg}. Trying next fallback if any.`);
      continue;
    }
  }

  // all attempts failed
  throw new Error(
    `All model attempts failed. Last error: ${lastError?.message || lastError}`
  );
}

async function run() {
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
