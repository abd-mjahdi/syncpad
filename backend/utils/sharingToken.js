import crypto from "crypto";

// Generate a cryptographically secure sharing token
const generateSharingToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

// Store only the SHA-256 hash of the token in MongoDB
const hashSharingToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

// Compare a provided token with its stored hash
const verifySharingToken = (token, storedHash) => {
  if (!token || !storedHash) {
    return false;
  }

  const tokenHash = hashSharingToken(token);

  const tokenBuffer = Buffer.from(tokenHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  if (tokenBuffer.length !== storedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(tokenBuffer, storedBuffer);
};

export {
  generateSharingToken,
  hashSharingToken,
  verifySharingToken,
};