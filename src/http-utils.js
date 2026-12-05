'use strict';

const PORT = process.env.PORT || 8080;

function getRequestOrigin(req) {
  const rawProto = req.headers['x-forwarded-proto'];
  const protoCandidate = rawProto ? String(rawProto).split(',')[0].trim().toLowerCase() : 'http';
  const proto = protoCandidate === 'https' ? 'https' : 'http';
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const host = String(rawHost).split(',')[0].trim();
  return `${proto}://${host}`;
}

function parseRequestUrl(req) {
  try {
    return new URL(req.url, getRequestOrigin(req));
  } catch (err) {
    return null;
  }
}

module.exports = { PORT, getRequestOrigin, parseRequestUrl };
