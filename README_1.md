# AI SQL Query Generator

## What it does
You give a natural language description of the data you want.  
The tool asks OpenAI to convert it into SQL, runs it against your MySQL database, and prints results.

## Setup
1. Clone / create project and cd into it.
2. Copy `.env.example` to `.env` and fill in your OpenAI API key and DB credentials.
3. Install dependencies:
   ```bash
   npm install
