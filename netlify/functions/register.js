// netlify/functions/register.js
const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");
const { generateSecret, getQRCodeDataURL, verifyToken } = require("./utils/totp");

let cachedClient = null;
async function connectDB() {
  if (cachedClient) return cachedClient;
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  cachedClient = client;
  return client;
}

/*
POST /.netlify/functions/register
body:
{ action: "init", email, password }
-> returns { qr, secret }  (qr is dataURL PNG; secret is manual key base32)

{ action: "verify", email, token }
-> returns { success: true }
*/
exports.handler = async (event) => {
  try {
    const body = JSON.parse(event.body || "{}");
    const { action, email, password, token } = body;

    if (!action) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing action" }) };
    }

    const client = await connectDB();
    const db = client.db("usersdb");
    const users = db.collection("users");
    const pending = db.collection("pending_registration"); // temporary store

    if (action === "init") {
      if (!email || !password) {
        return { statusCode: 400, body: JSON.stringify({ error: "Email and password required" }) };
      }

      // check if user already exists
      const existing = await users.findOne({ email });
      if (existing) {
        return { statusCode: 400, body: JSON.stringify({ error: "User already exists" }) };
      }

      // create secret and QR
      const secret = await generateSecret(email, "MyApp");
      const qrDataURL = await getQRCodeDataURL(secret.otpauth_url);

      // hash password (store in pending hashed)
      const hashed = await bcrypt.hash(password, 10);

      // upsert pending registration
      await pending.updateOne(
        { email },
        {
          $set: {
            email,
            passwordHash: hashed,
            totpSecret: secret.base32,
            otpauth_url: secret.otpauth_url,
            createdAt: new Date().toISOString(),
          },
        },
        { upsert: true }
      );

      return {
        statusCode: 200,
        body: JSON.stringify({
          qr: qrDataURL,
          manualKey: secret.base32,
          message: "Scan the QR with an authenticator app and enter the code to verify.",
        }),
      };
    }

    if (action === "verify") {
      if (!email || !token) {
        return { statusCode: 400, body: JSON.stringify({ error: "Email and token required" }) };
      }

      // find pending
      const p = await pending.findOne({ email });
      if (!p) {
        return { statusCode: 400, body: JSON.stringify({ error: "No pending registration found" }) };
      }

      // verify token
      const ok = verifyToken(token, p.totpSecret, 1);
      if (!ok) {
        return { statusCode: 400, body: JSON.stringify({ error: "Invalid TOTP code" }) };
      }

      // create user
      const newUser = {
        email: p.email,
        passwordHash: p.passwordHash,
        totpSecret: p.totpSecret,
        createdAt: new Date().toISOString(),
      };

      await users.insertOne(newUser);
      // remove pending
      await pending.deleteOne({ email });

      return { statusCode: 200, body: JSON.stringify({ success: true, message: "Registered successfully" }) };
    }

    return { statusCode: 400, body: JSON.stringify({ error: "Unknown action" }) };
  } catch (err) {
    console.error("register function error:", err);
    return { statusCode: 500, body: JSON.stringify({ error: "Internal Server Error" }) };
  }
};
