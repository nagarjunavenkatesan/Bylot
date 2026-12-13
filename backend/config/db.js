const mysql = require("mysql2/promise");
const env = require("./env");

const pool = mysql.createPool({
  ...env.db,
  waitForConnections: true,
  queueLimit: Number(process.env.DB_QUEUE_LIMIT || 1000),
  connectTimeout: 10000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  decimalNumbers: true,
  timezone: "Z"
});

async function pingDatabase() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
    // Read-only schema readiness verification (runtime DDL belongs in versioned migrations)
    try {
      const [cols] = await connection.query("SHOW COLUMNS FROM products LIKE 'product_item_id'");
      if (!cols || cols.length === 0) {
        console.warn("Schema drift warning: products.product_item_id column is missing. Run node scripts/migrate.js.");
      }
      const [tables] = await connection.query("SHOW TABLES LIKE 'product_reports'");
      if (!tables || tables.length === 0) {
        console.warn("Schema drift warning: product_reports table is missing. Run node scripts/migrate.js.");
      }
    } catch (e) {
      console.warn("Notice checking schema readiness:", e.message);
    }
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  pingDatabase
};

