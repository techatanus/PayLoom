const express = require('express');
const path = require('path');
const bcrypt = require("bcrypt");
const db = require("./config/db");
const app = express();
const session = require("express-session");
const axios = require('axios');
require('dotenv').config();


// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret: "devtech-secret-key",   // change to a strong secret
  resave: false,
  saveUninitialized: true,
  cookie: {
    maxAge: 1000 * 60 * 60, // 1 hour session
  }
}));


// Set EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Routes
app.get('/', (req, res) => {
  res.render('index');
});

app.get('/cashiers', isLoggedIn, async (req, res) => {
  try {
    // Fetch all cashiers from the database
    const [cashiers] = await db.query(
      "SELECT id, name, email, phone, created_at FROM cashiers ORDER BY id DESC"
    );

    // Render the page with the data
    res.render('user', { cashiers });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server Error");
  }
});

app.get('/dashboard', isLoggedIn, async (req, res) => {
  try {
    // 1️⃣ Get all successful transactions
    const [todayData] = await db.query(
      `SELECT IFNULL(SUM(amount),0) AS total 
       FROM transactions 
       WHERE status='SUCCESS' 
         AND DATE(transaction_date) = CURDATE()`
    );

    const [weeklyData] = await db.query(
      `SELECT IFNULL(SUM(amount),0) AS total 
       FROM transactions 
       WHERE status='SUCCESS' 
         AND YEARWEEK(transaction_date, 1) = YEARWEEK(CURDATE(), 1)`
    );

    const [monthlyData] = await db.query(
      `SELECT IFNULL(SUM(amount),0) AS total 
       FROM transactions 
       WHERE status='SUCCESS' 
         AND MONTH(transaction_date) = MONTH(CURDATE())
         AND YEAR(transaction_date) = YEAR(CURDATE())`
    );

       // Get successful transactions with user names
    const [sales] = await db.query(`
    SELECT 
    t.transaction_code,
    u.name,
    t.amount,
    t.transaction_date,
     t.phone,
    t.status
FROM transactions t
JOIN users u 
    ON t.phone LIKE CONCAT('%', RIGHT(u.phone, 9))
WHERE LOWER(t.status) = 'success'
ORDER BY t.transaction_date DESC
LIMIT 10;

    `);

    // Get pending transactions
    const [pending] = await db.query(`
     SELECT 
    t.transaction_code AS id,
    u.name,
    t.amount,
    t.phone,
    t.transaction_date,
    t.status
FROM transactions t
JOIN users u 
    ON t.phone LIKE CONCAT('%', RIGHT(u.phone, 9))
WHERE LOWER(t.status) = 'pending'
ORDER BY t.transaction_date DESC
LIMIT 10;

    `);

    // Prepare collections object
    const collections = {
      today: todayData[0].total,
      weekly: weeklyData[0].total,
      monthly: monthlyData[0].total
    };

    // Render dashboard
    res.render('dashboard', { sales, pending, collections, user: req.session.user });

  } catch (err) {
    console.error(err);
    res.status(500).send("Server Error");
  }
});


app.get('/transactions',isLoggedIn, async(req, res) => {
	    const [transactions] = await db.query(`
    SELECT 
    t.transaction_code,
    u.name,
    t.amount,
    t.phone,
    t.transaction_date,
    t.status
FROM transactions t
JOIN users u 
    ON t.phone LIKE CONCAT('%', RIGHT(u.phone, 9))
WHERE LOWER(t.status) = 'success'
ORDER BY t.transaction_date DESC
LIMIT 10;

    `);

  res.render('transactions', { transactions,user: req.session.user });
});

app.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error("Session destroy error:", err);
      return res.redirect('/dashboard');
    }

    res.clearCookie('connect.sid'); // optional but recommended
    res.redirect('/');
  });
});


//session middleware
function isLoggedIn(req, res, next) {
  if (!req.session.user) {
    return res.redirect("/");
  }
  next();
}


// POST /signup - admin
app.post("/signup", async (req, res) => {
  try {
    const { name, email, pass, cpass, tel } = req.body;

    console.log(req.body); // should work now

    if (!name || !email || !pass || !cpass || !tel) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const emailRegex = /\S+@\S+\.\S+/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    if (pass.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    if (pass !== cpass) {
      return res.status(400).json({ error: "Passwords do not match" });
    }

    const [existing] = await db.query("SELECT * FROM users WHERE email = ?", [email]);

    if (existing.length > 0) {
      return res.status(400).json({ error: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(pass, 10);

    await db.query(
      "INSERT INTO users (name, email, password, phone) VALUES (?, ?, ?, ?)",
      [name, email, hashedPassword, tel]
    );

    res.json({ success: true, message: "Account created successfully" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});


//post -cashiers
app.post("/users", async (req, res) => {
  try {
    const { name, email, pass, cpass, tel } = req.body;

    console.log(req.body); // should work now

    if (!name || !email || !pass || !cpass || !tel) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const emailRegex = /\S+@\S+\.\S+/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    if (pass.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }

    if (pass !== cpass) {
      return res.status(400).json({ error: "Passwords do not match" });
    }

    const [existing] = await db.query("SELECT * FROM cashiers WHERE email = ?", [email]);

    if (existing.length > 0) {
      return res.status(400).json({ error: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(pass, 10);

    await db.query(
      "INSERT INTO cashiers (name, email, password, phone) VALUES (?, ?, ?, ?)",
      [name, email, hashedPassword, tel]
    );

    res.json({ success: true, message: "Account created successfully" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

//login 
app.post("/login", async (req, res) => {
  try {
    const { email, pass } = req.body;

    if (!email || !pass) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Check in users table
    const [users] = await db.query("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
    const [cashiers] = await db.query("SELECT * FROM cashiers WHERE email = ? LIMIT 1", [email]);

    if (users.length === 0 && cashiers.length === 0) {
      return res.status(400).json({ error: "Email not found" });
    }

    // Determine which table the email belongs to
    let userType, account;
    if (users.length > 0) {
      userType = "user";
      account = users[0];
    } else if (cashiers.length > 0) {
      userType = "cashier";
      account = cashiers[0];
    }

    // Check password
    const isMatch = await bcrypt.compare(pass, account.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Incorrect password" });
    }

    // Set session
    req.session.user = { id: account.id, name: account.name, email: account.email, role: userType };

    // Redirect based on role
    const redirectUrl = userType === "user" ? "/dashboard" : "/transaction";
    return res.json({ success: true, message: "Login successful", redirect: redirectUrl });

  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Server error" });
  }
});

//stk push
// === MPESA CREDENTIALS ===
const MPESA_ENV = "sandbox"; // change to "production" when live
const CONSUMER_KEY ="Jc6Ztr8PZLvNOmHAWvk8LMaSIAA6Xt7Ib3ogJeZJ7DH4M9JM";
const CONSUMER_SECRET = "uClioBnxVmpSp36bCawetG5DSFbBJkbujKdJ7sFKh7A0OaFdzeJ9e2MndTbiyAGD";
const SHORTCODE = "174379"; // Sandbox shortcode
const PASSKEY = "bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919"; // Sandbox passkey
const CALLBACK_URL = "https://4bff307147ea.ngrok-free.app/callback"; // public callback URL

// === GET ACCESS TOKEN ===
async function getAccessToken() {
  const url =
    MPESA_ENV === "production"
      ? "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials"
      : "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials";

  const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString("base64");

  const response = await axios.get(url, {
    headers: { Authorization: `Basic ${auth}` }
  });

  return response.data.access_token;
}

// === STK PUSH ENDPOINT ===
app.post("/stkpush",isLoggedIn, async (req, res) => {
  const { phone, amount } = req.body;

  if (!phone || !amount) return res.status(400).json({ error: "Phone and amount are required" });

  try {
    const token = await getAccessToken();

    const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
    const password = Buffer.from(SHORTCODE + PASSKEY + timestamp).toString("base64");

    const stkRequest = {
      BusinessShortCode: SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: amount,
      PartyA: phone,
      PartyB: SHORTCODE,
      PhoneNumber: phone,
      CallBackURL: CALLBACK_URL,
      AccountReference: "TransactSys",
      TransactionDesc: "Payment for goods"
    };

    const url =
      MPESA_ENV === "production"
        ? "https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest"
        : "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest";

    const response = await axios.post(url, stkRequest, {
      headers: { Authorization: `Bearer ${token}` }
    });

    // Save to mpesa_init table
    const data = response.data;
    await db.query(
      `INSERT INTO mpesa_init (phone, amount, merchant_id, checkout_request_id, response_code, response_desc)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [phone, amount, SHORTCODE, data.CheckoutRequestID, data.ResponseCode, data.ResponseDescription]
    );

    res.json({ success: true, data: data });

  } catch (err) {
    console.error(err.response?.data || err);
    res.status(500).json({ error: "STK push failed" });
  }
});

//callback data
// === CALLBACK URL HANDLER ===
app.post("/callback",isLoggedIn, async (req, res) => {
  try {
    const body = req.body;

    /**
     * The STK push callback sends a JSON object like:
     * {
     *   "Body": {
     *     "stkCallback": {
     *       "MerchantRequestID": "12345",
     *       "CheckoutRequestID": "ws_CO_123456789",
     *       "ResultCode": 0,
     *       "ResultDesc": "The service request is processed successfully.",
     *       "CallbackMetadata": {
     *           "Item": [
     *               { "Name": "Amount", "Value": 1 },
     *               { "Name": "MpesaReceiptNumber", "Value": "ABCD1234" },
     *               { "Name": "Balance" },
     *               { "Name": "TransactionDate", "Value": 20251207121500 },
     *               { "Name": "PhoneNumber", "Value": 254700000000 }
     *           ]
     *       }
     *     }
     *   }
     * }
     */

    const stkCallback = body.Body?.stkCallback;

    if (!stkCallback) return res.status(400).send("No callback data");

    const checkoutRequestID = stkCallback.CheckoutRequestID;
    const resultCode = stkCallback.ResultCode;
    const resultDesc = stkCallback.ResultDesc;

    // Extract transaction metadata
    let amount = null;
    let receiptNumber = null;
    let phone = null;
    let transactionDate = null;

    if (stkCallback.CallbackMetadata?.Item) {
      for (const item of stkCallback.CallbackMetadata.Item) {
        if (item.Name === "Amount") amount = item.Value;
        if (item.Name === "MpesaReceiptNumber") receiptNumber = item.Value;
        if (item.Name === "PhoneNumber") phone = item.Value;
        if (item.Name === "TransactionDate") {
          // Convert YYYYMMDDHHMMSS to JS Date
          const str = item.Value.toString();
          transactionDate = new Date(
            str.slice(0, 4),
            parseInt(str.slice(4, 6)) - 1,
            str.slice(6, 8),
            str.slice(8, 10),
            str.slice(10, 12),
            str.slice(12, 14)
          );
        }
      }
    }

    // Insert into transactions table
 const status = resultCode === 0 ? 'SUCCESS' : 'FAILED';

await db.query(
  `INSERT INTO transactions (checkout_request_id, transaction_code, result_desc, amount, result_code, status, phone, transaction_date)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  [checkoutRequestID, receiptNumber, resultDesc, amount, resultCode, status, phone, transactionDate]
);


    // Respond with success
    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Callback processing failed" });
  }
});

//reports
app.get('/report',isLoggedIn, isLoggedIn, async (req, res) => {
  try {
    // KPIs
    const [todayCollection] = await db.query(
      `SELECT COALESCE(SUM(amount),0) AS total 
       FROM transactions 
       WHERE status='SUCCESS' AND DATE(transaction_date) = CURDATE()`
    );

    const [weeklyCollection] = await db.query(
      `SELECT COALESCE(SUM(amount),0) AS total 
       FROM transactions 
       WHERE status='SUCCESS' AND YEARWEEK(transaction_date,1) = YEARWEEK(CURDATE(),1)`
    );

    const [monthlyCollection] = await db.query(
      `SELECT COALESCE(SUM(amount),0) AS total 
       FROM transactions 
       WHERE status='SUCCESS' AND MONTH(transaction_date) = MONTH(CURDATE()) AND YEAR(transaction_date) = YEAR(CURDATE())`
    );

    const [pendingTransactions] = await db.query(
      `    SELECT 
    t.transaction_code AS id,
    u.name,
    t.amount,
    t.phone,
    t.transaction_date,
    t.status
FROM transactions t
JOIN users u 
    ON t.phone LIKE CONCAT('%', RIGHT(u.phone, 9))
WHERE LOWER(t.status) = 'pending'
ORDER BY t.transaction_date DESC
LIMIT 10;`
    );

    const [recentTransactions] = await db.query(
      `    SELECT 
    t.transaction_code,
    u.name,
    t.amount,
    t.transaction_date,
    t.phone,
    t.status
FROM transactions t
JOIN users u 
    ON t.phone LIKE CONCAT('%', RIGHT(u.phone, 9))
WHERE LOWER(t.status) = 'success'
ORDER BY t.transaction_date DESC
LIMIT 10;`
    );

    // For Charts
    const [dailyCollections] = await db.query(
      `SELECT DATE(transaction_date) AS date, SUM(amount) AS total
       FROM transactions
       WHERE status='SUCCESS' AND transaction_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       GROUP BY DATE(transaction_date)
       ORDER BY DATE(transaction_date)`
    );

    const [statusDistribution] = await db.query(
      `SELECT status, COUNT(*) AS count
       FROM transactions
       GROUP BY status`
    );

    const [topCustomers] = await db.query(
      `SELECT t.phone, SUM(t.amount) AS total_paid
       FROM transactions t
       WHERE t.status='SUCCESS'
       GROUP BY t.phone
       ORDER BY total_paid DESC
       LIMIT 10`
    );

res.render('report', {
  kpis: {
    today: Number(todayCollection[0].total) || 0,
    weekly: Number(weeklyCollection[0].total) || 0,
    monthly: Number(monthlyCollection[0].total) || 0
  },
  pendingTransactions,
  recentTransactions,
  dailyCollections,
  statusDistribution,
  topCustomers,
  user: req.session.user
});


  } catch (err) {
    console.error(err);
    res.send('Error loading report');
  }
});

//cashiers route
app.get('/transaction',isLoggedIn, async(req, res) => {
	    const [transactions] = await db.query(`
    SELECT 
    t.transaction_code,
    u.name,
    t.amount,
    t.transaction_date,
    t.status
FROM transactions t
JOIN users u 
    ON t.phone LIKE CONCAT('%', RIGHT(u.phone, 9))
WHERE LOWER(t.status) = 'success'
ORDER BY t.transaction_date DESC
LIMIT 10;

    `);

  res.render('cashier_pay', { transactions,user: req.session.user });
});



const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
