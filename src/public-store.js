'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const IS_DEV = process.env.NODE_ENV === 'development';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function readPublic(filename) {
  return fs.readFileSync(path.join(PUBLIC_DIR, filename), 'utf8');
}

const cachedPublic = IS_DEV ? null : {
  homeHtml: readPublic('home.html'),
  joinHtml: readPublic('join.html'),
  indexTemplate: readPublic('index.html'),
  sharedJs: readPublic('shared.js'),
  homeJs: readPublic('home.js'),
  indexJs: readPublic('index.js'),
  joinJs: readPublic('join.js'),
  aboutHtml: readPublic('about.html'),
  aboutJs: readPublic('about.js'),
  stylesCss: readPublic('styles.css'),
  whisperWorkerJs: readPublic('whisper-worker.js'),
  whisperPolicyJs: readPublic('whisper-policy.js'),
  gsapJs: readPublic('vendor/gsap.min.js'),
  gsapScrollTriggerJs: readPublic('vendor/ScrollTrigger.min.js'),
  iconSvg: readPublic('icon.svg'),
  manifestJson: readPublic('manifest.webmanifest'),
  swJs: readPublic('sw.js'),
};

function getPublic(key, filename) {
  return IS_DEV ? readPublic(filename) : cachedPublic[key];
}

/**
 * Content-derived asset version. Cache-busting `?v=__ASSET_V__` tokens in
 * served HTML and sw.js are replaced with this, so the version always matches
 * what is actually on disk and pages can no longer drift apart.
 */
const ASSET_V = crypto
  .createHash('sha256')
  .update(getPublic('stylesCss', 'styles.css'))
  .update(getPublic('sharedJs', 'shared.js'))
  .digest('hex')
  .slice(0, 10);

function injectAssetVersion(text, origin) {
  return String(text)
    .replace(/__ASSET_V__/g, ASSET_V)
    .replace(/__ABS_URL__/g, origin || '');
}

const STATIC_ROUTES = {
  '/': { key: 'homeHtml', file: 'home.html', type: 'text/html; charset=utf-8', templated: true },
  '/join': { key: 'joinHtml', file: 'join.html', type: 'text/html; charset=utf-8', templated: true },
  '/about': { key: 'aboutHtml', file: 'about.html', type: 'text/html; charset=utf-8', templated: true },
  '/shared.js': { key: 'sharedJs', file: 'shared.js', type: 'application/javascript; charset=utf-8' },
  '/home.js': { key: 'homeJs', file: 'home.js', type: 'application/javascript; charset=utf-8' },
  '/index.js': { key: 'indexJs', file: 'index.js', type: 'application/javascript; charset=utf-8' },
  '/join.js': { key: 'joinJs', file: 'join.js', type: 'application/javascript; charset=utf-8' },
  '/about.js': { key: 'aboutJs', file: 'about.js', type: 'application/javascript; charset=utf-8' },
  '/whisper-worker.js': { key: 'whisperWorkerJs', file: 'whisper-worker.js', type: 'application/javascript; charset=utf-8' },
  '/whisper-policy.js': { key: 'whisperPolicyJs', file: 'whisper-policy.js', type: 'application/javascript; charset=utf-8' },
  '/vendor/gsap.min.js': { key: 'gsapJs', file: 'vendor/gsap.min.js', type: 'application/javascript; charset=utf-8' },
  '/vendor/ScrollTrigger.min.js': { key: 'gsapScrollTriggerJs', file: 'vendor/ScrollTrigger.min.js', type: 'application/javascript; charset=utf-8' },
  '/icon.svg': { key: 'iconSvg', file: 'icon.svg', type: 'image/svg+xml; charset=utf-8' },
  '/manifest.webmanifest': { key: 'manifestJson', file: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8' },
  '/sw.js': { key: 'swJs', file: 'sw.js', type: 'application/javascript; charset=utf-8', templated: true },
};

const INDEX_TOKEN_RE = /__(ROOM_ID|HOST_KEY|PIN|QR_SVG|SENDER_URL|ASSET_V)__/g;

function renderIndex(values) {
  const replacements = {
    __ROOM_ID__: values.roomId || '',
    __HOST_KEY__: values.hostKey || '',
    __PIN__: values.pin || '',
    __QR_SVG__: values.qrSvg || '',
    __SENDER_URL__: values.senderUrl || '',
    __ASSET_V__: ASSET_V,
  };
  const html = getPublic('indexTemplate', 'index.html');
  return html.replace(INDEX_TOKEN_RE, (token) => replacements[token]);
}

module.exports = {
  IS_DEV,
  PUBLIC_DIR,
  ASSET_V,
  STATIC_ROUTES,
  getPublic,
  injectAssetVersion,
  renderIndex,
};
