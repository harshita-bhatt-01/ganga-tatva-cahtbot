const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const app = express();

app.use(express.json());
app.use(express.static('.'));

const db = new sqlite3.Database('grand.db');

// === TABLES ===
db.run(`CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT, email TEXT, phone TEXT UNIQUE,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

db.run(`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER,
  sender TEXT,
  text TEXT,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(customer_id) REFERENCES customers(id)
)`);

// === SAVE CHAT (Smart: 1 customer = 1 row) ===
app.post('/save', (req, res) => {
  const { customer, conversation } = req.body;

  // Step 1: Find or create customer
  db.get('SELECT id FROM customers WHERE phone = ?', [customer.phone], (err, row) => {
    if (row) {
      // Customer exists → Save messages
      saveMessages(row.id, conversation, res);
    } else {
      // New customer → Create + Save
      db.run('INSERT INTO customers (name, email, phone) VALUES (?, ?, ?)',
        [customer.name, customer.email, customer.phone],
        function(err) {
          if (err) return res.json({ success: false });
          saveMessages(this.lastID, conversation, res);
        }
      );
    }
  });
});

function saveMessages(customerId, conversation, res) {
  const stmt = db.prepare('INSERT INTO messages (customer_id, sender, text) VALUES (?, ?, ?)');
  conversation.forEach(msg => {
    if (msg.sender && msg.text) {
      stmt.run(customerId, msg.sender, msg.text);
    }
  });
  stmt.finalize(() => res.json({ success: true }));
}

// === VIEW CUSTOMERS ===
app.get('/view', (req, res) => {
  db.all(`
    SELECT c.id, c.name, c.email, c.phone, c.timestamp,
           COUNT(m.id) as msg_count
    FROM customers c
    LEFT JOIN messages m ON c.id = m.customer_id
    GROUP BY c.id
    ORDER BY c.timestamp DESC
  `, (err, rows) => {
    let html = `<h2>Customer Chats</h2>
      <style>table{width:100%;border-collapse:collapse;}th,td{border:1px solid #ccc;padding:10px;}th{background:#1a73e8;color:white;}</style>
      <table>
        <tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Messages</th><th>Time</th><th>View</th></tr>`;
    rows.forEach(r => {
      html += `<tr>
        <td>${r.id}</td>
        <td>${r.name}</td>
        <td>${r.email}</td>
        <td>${r.phone}</td>
        <td>${r.msg_count}</td>
        <td>${r.timestamp}</td>
        <td><a href="/chat/${r.id}">View</a></td>
      </tr>`;
    });
    html += `</table><br><a href="/">Back</a>`;
    res.send(html);
  });
});

// === VIEW FULL CHAT ===
app.get('/chat/:id', (req, res) => {
  const custId = req.params.id;
  db.get('SELECT * FROM customers WHERE id = ?', [custId], (err, cust) => {
    db.all('SELECT sender, text, timestamp FROM messages WHERE customer_id = ? ORDER BY timestamp', [custId], (err, msgs) => {
      let html = `<h2>Chat with ${cust.name}</h2>
        <p><strong>Email:</strong> ${cust.email} | <strong>Phone:</strong> ${cust.phone}</p>
        <div style="background:#f9f9f9;padding:15px;font-family:Arial;">`;
      msgs.forEach(m => {
        const align = m.sender === 'user' ? 'right' : 'left';
        const color = m.sender === 'user' ? '#1a73e8' : '#333';
        html += `<p style="text-align:${align};margin:8px 0;">
          <strong style="color:${color};">${m.sender}:</strong> ${m.text}
        </p>`;
      });
      html += `</div><br><a href="/view">Back</a>`;
      res.send(html);
    });
  });
});

app.listen(3000, () => console.log("LIVE: http://localhost:3000"));