const express = require('express');
const db = require('./database');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const WARNING_DAYS = parseInt(process.env.EXPIRY_WARNING_DAYS || '30', 10);

app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Tashqi Mikroservisga REST API orqali murojaat qilish (3-bosqich arxitekturasi)
async function fetchExpiryAlertsFromMicroservice(medicines) {
  const serviceUrl = process.env.EXPIRY_SERVICE_URL;
  const startTime = performance.now();

  try {
    const response = await fetch(serviceUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicines, warningDays: WARNING_DAYS })
    });
    const data = await response.json();
    const durationMs = (performance.now() - startTime).toFixed(2);
    console.log(`[REST API] Mikroservis javob vaqti: ${durationMs} ms`);
    return { alerts: data.alerts || [], apiLatency: durationMs };
  } catch (error) {
    console.error('Mikroservisga ulanishda xato:', error.message);
    return { alerts: [], apiLatency: 'Xato' };
  }
}

// 1. READ + SEARCH: Asosiy sahifa
app.get('/', (req, res) => {
  const search = req.query.search ? req.query.search.trim() : '';
  const sql = `
    SELECT m.*, c.name AS category_name 
    FROM medicines m 
    LEFT JOIN categories c ON m.category_id = c.id
    WHERE m.name LIKE ?
    ORDER BY m.expiry_date ASC
  `;

  db.all(sql, [`%${search}%`], (err, medicines) => {
    if (err) return res.status(500).send(err.message);

    db.all('SELECT * FROM categories', (err, categories) => {
      if (err) return res.status(500).send(err.message);

      const salesSql = `
        SELECT s.*, m.name AS medicine_name 
        FROM sales s 
        JOIN medicines m ON s.medicine_id = m.id 
        ORDER BY s.sale_date DESC LIMIT 10
      `;
      db.all(salesSql, async (err, sales) => {
        if (err) return res.status(500).send(err.message);

        const { alerts, apiLatency } = await fetchExpiryAlertsFromMicroservice(medicines);
        res.render('index', { medicines, categories, sales, alerts, search, apiLatency });
      });
    });
  });
});

// 2. CREATE: Yangi dori qo'shish
app.post('/medicines/add', (req, res) => {
  const { name, category_id, price, quantity, expiry_date } = req.body;
  if (!name || price <= 0 || quantity < 0 || !expiry_date) {
    return res.status(400).send("Ma'lumotlar noto'g'ri kiritildi!");
  }

  db.run(
    'INSERT INTO medicines (name, category_id, price, quantity, expiry_date) VALUES (?, ?, ?, ?, ?)',
    [name.trim(), category_id || null, price, quantity, expiry_date],
    (err) => {
      if (err) return res.status(500).send(err.message);
      res.redirect('/');
    }
  );
});

// 3. UPDATE: Dorini yangilash
app.post('/medicines/update/:id', (req, res) => {
  const { name, price, quantity, expiry_date } = req.body;
  db.run(
    'UPDATE medicines SET name = ?, price = ?, quantity = ?, expiry_date = ? WHERE id = ?',
    [name.trim(), price, quantity, expiry_date, req.params.id],
    (err) => {
      if (err) return res.status(500).send(err.message);
      res.redirect('/');
    }
  );
});

// 4. DELETE: Dorini o'chirish
app.post('/medicines/delete/:id', (req, res) => {
  db.run('DELETE FROM medicines WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.status(500).send(err.message);
    res.redirect('/');
  });
});

// 5. SOTUV: Sotuvni rasmiylashtirish
app.post('/sales/add', (req, res) => {
  const { medicine_id, sold_quantity } = req.body;
  const qty = parseInt(sold_quantity, 10);

  db.get('SELECT * FROM medicines WHERE id = ?', [medicine_id], (err, med) => {
    if (err || !med) return res.status(404).send('Dori topilmadi');
    if (qty <= 0 || med.quantity < qty) {
      return res.status(400).send("Omborda yetarli qoldiq yo'q!");
    }

    const totalPrice = med.price * qty;
    db.run(
      'INSERT INTO sales (medicine_id, sold_quantity, total_price) VALUES (?, ?, ?)',
      [medicine_id, qty, totalPrice],
      (err) => {
        if (err) return res.status(500).send(err.message);

        db.run(
          'UPDATE medicines SET quantity = quantity - ? WHERE id = ?',
          [qty, medicine_id],
          () => res.redirect('/')
        );
      }
    );
  });
});

app.listen(PORT, () => {
  console.log(`Server ishga tushdi: http://localhost:${PORT}`);
});