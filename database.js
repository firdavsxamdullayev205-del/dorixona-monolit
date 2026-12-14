const { DatabaseSync } = require('node:sqlite');
require('dotenv').config();

const db = new DatabaseSync(process.env.DB_FILE || './pharmacy.db');

db.exec("PRAGMA foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category_id INTEGER,
    price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    expiry_date TEXT NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    medicine_id INTEGER NOT NULL,
    sold_quantity INTEGER NOT NULL,
    total_price REAL NOT NULL,
    sale_date TEXT DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE
  );
`);

const row = db.prepare("SELECT COUNT(*) AS count FROM categories").get();
if (row && row.count === 0) {
  db.exec(`
    INSERT INTO categories (name) VALUES ('Og''riq qoldiruvchi'), ('Antibiotiklar'), ('Vitaminlar');
    INSERT INTO medicines (name, category_id, price, quantity, expiry_date) VALUES 
      ('Paratsetamol 500mg', 1, 5000, 40, '2027-05-10'),
      ('Amoksitsillin 250mg', 2, 18000, 15, '2026-12-25'),
      ('Vitamin C', 3, 12000, 8, '2026-11-01');
  `);
}

// Express kodi bilan mos ishlashi uchun yordamchi metodlar
module.exports = {
  all(sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const rows = db.prepare(sql).all(...(params || []));
      cb(null, rows);
    } catch (err) { cb(err); }
  },
  get(sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const item = db.prepare(sql).get(...(params || []));
      cb(null, item);
    } catch (err) { cb(err); }
  },
  run(sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      db.prepare(sql).run(...(params || []));
      if (cb) cb(null);
    } catch (err) { if (cb) cb(err); }
  }
};