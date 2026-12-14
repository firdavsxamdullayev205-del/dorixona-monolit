const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

const db = new sqlite3.Database(process.env.DB_FILE || './pharmacy.db');

db.serialize(() => {
  // Foreign key (jadvallar bog'liqligi) ni yoqish
  db.run("PRAGMA foreign_keys = ON");

  // 1-jadval: Kategoriyalar
  db.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    )
  `);

  // 2-jadval: Dorilar katalogi (categories bilan bog'langan)
  db.run(`
    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category_id INTEGER,
      price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      expiry_date TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )
  `);

  // 3-jadval: Sotuvlar (medicines bilan bog'langan)
  db.run(`
    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER NOT NULL,
      sold_quantity INTEGER NOT NULL,
      total_price REAL NOT NULL,
      sale_date TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE
    )
  `);

  // Boshlang'ich namunaviy ma'lumotlar (agar baza bo'sh bo'lsa)
  db.get("SELECT COUNT(*) AS count FROM categories", (err, row) => {
    if (row && row.count === 0) {
      db.run("INSERT INTO categories (name) VALUES ('Og''riq qoldiruvchi'), ('Antibiotiklar'), ('Vitaminlar')");
      
      // 1 ta muddati o'tgan, 1 ta yaqinlashgan va 1 ta yaxshi dori qo'shamiz
      db.run(`INSERT INTO medicines (name, category_id, price, quantity, expiry_date) VALUES 
        ('Paratsetamol 500mg', 1, 5000, 40, '2027-05-10'),
        ('Amoksitsillin 250mg', 2, 18000, 15, '2026-12-25'),
        ('Vitamin C', 3, 12000, 8, '2026-11-01')
      `);
    }
  });
});

module.exports = db;