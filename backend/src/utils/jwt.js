const jwt = require('jsonwebtoken');

const JWT_EXPIRES_IN = '7d';

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev-autodrive-jwt-secret';
}

function signToken({ userId, role }) {
  return jwt.sign({ userId, role }, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

module.exports = {
  JWT_EXPIRES_IN,
  getJwtSecret,
  signToken,
  verifyToken,
};
