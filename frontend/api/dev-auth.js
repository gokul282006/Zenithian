import crypto from 'crypto';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function safeEqualSha256(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function getSigningSecret(devEmail, devPassword) {
  if (process.env.DEV_SESSION_SECRET) {
    return process.env.DEV_SESSION_SECRET;
  }
  return crypto
    .createHash('sha256')
    .update(`${devEmail}:${devPassword}:zenithian-dev-session-v1`)
    .digest('hex');
}

function signToken(email, secret) {
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Date.now() + TOKEN_TTL_MS })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token, secret, expectedEmail) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  if (!safeEqualSha256(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > parsed.exp) {
      return null;
    }
    if (!safeEqualSha256(parsed.email.toLowerCase(), expectedEmail.toLowerCase())) {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const devEmail = (process.env.DEV_EMAIL || '').trim();
  const devPassword = process.env.DEV_PASSWORD || '';

  if (!devEmail || !devPassword) {
    return res.status(503).json({
      success: false,
      error: 'Developer authentication is not configured on the server.',
    });
  }

  const secret = getSigningSecret(devEmail, devPassword);

  if (req.method === 'GET') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = verifyToken(token, secret, devEmail);
    if (!verified) {
      return res.status(200).json({ authenticated: false });
    }
    return res.status(200).json({ authenticated: true, user: verified });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password are required.',
      });
    }

    const emailMatch = safeEqualSha256(email, devEmail.toLowerCase());
    const passwordMatch = safeEqualSha256(password, devPassword);

    if (!emailMatch || !passwordMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid developer email or password.',
      });
    }

    const token = signToken(devEmail, secret);
    return res.status(200).json({
      success: true,
      token,
      user: { email: devEmail },
    });
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
