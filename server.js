const express = require('express');
const db = require('./database');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const WARNING_DAYS = parseInt(process.env.EXPIRY_WARNING_DAYS || '30', 10);

app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Yaroqlilik muddatini tekshirish mantiqi (Monolit ichida - 3-bosqichda alohida servisga ajratiladi)
function checkExpiryAlerts(medicines) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return medicines
    .map((med) => {
      const expDate = new Date(med.expiry_date);
      const diffDays = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        return { ...med, alertStatus: 'EXPIRED', daysLeft: diffDays };
      } else if (diffDays <= WARNING_DAYS) {
        return { ...med, alertStatus: 'WARNING', daysLeft: diffDays };
      }
      return null;
    })
    .filter(Boolean);
}

// 1. READ + SEARCH: Asosiy sahifa, dorilar ro'yxati, qidiruv, sotuvlar va ogohlantirishlar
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
      db.all(salesSql, (err, sales) => {
        if (err) return res.status(500).send(err.message);

        const alerts = checkExpiryAlerts(medicines);
        res.render('index', { medicines, categories, sales, alerts, search });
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

// 3. UPDATE: Dori narxi, qoldig'i va muddatini yangilash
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

// 5. SOTUV: Sotuvni rasmiylashtirish va qoldiqni kamaytirish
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