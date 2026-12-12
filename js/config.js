// --- TBCW CONFIG: PocketBase ---

const _isLocalHost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
const _forceProd = new URLSearchParams(window.location.search).get('prod') === '1';
const PB_URL = (_isLocalHost && !_forceProd)
    ? 'http://127.0.0.1:8090'
    : 'https://tbcwdatabase.duckdns.org';

const AUTH_ON = typeof PocketBase !== 'undefined' && !!PB_URL;
const AUTH_EMAIL_DOMAIN = 'tbcw.db';
const DISCORD_INVITE_URL = 'https://discord.gg/tbcw';
