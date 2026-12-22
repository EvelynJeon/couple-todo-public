import {randomBytes, randomUUID} from 'node:crypto';
import {createClerkClient} from '@clerk/backend';
import postgres from 'postgres';
import {applyChange} from '../lib/changes.js';
import {foodList} from '../lib/board.js';

const {CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, DATABASE_URL, POSTGRES_URL, APP_ORIGIN, CLERK_PROXY_URL} = process.env;
const connection = DATABASE_URL || POSTGRES_URL;
const authorizedParties = (APP_ORIGIN || 'https://couple-todo-public.vercel.app').split(',').map(url => url.trim());
const clerk = CLERK_PUBLISHABLE_KEY && CLERK_SECRET_KEY && createClerkClient({
  publishableKey: CLERK_PUBLISHABLE_KEY,
  secretKey: CLERK_SECRET_KEY,
  proxyUrl: CLERK_PROXY_URL
});
function connectDatabase(value) {
  if (!value) return null;
  try {
    const input = value.trim();
    if (/[\r\n]/.test(input)) throw new Error('Expected one connection URI.');
    const url = new URL(input);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid database URI protocol.');
    return postgres(url.href, {max:1, prepare:false, ssl:'require'});
  } catch {
    // URL parser errors can include the full input, including the database password.
    console.error('DATABASE_URL must be a single PostgreSQL connection URI.');
    return null;
  }
}

const database = connectDatabase(connection);

async function boardFor(sql, user, lock = false) {
  const rows = await sql`
    SELECT s.*, m.seat FROM couple_members m JOIN couple_spaces s ON s.id = m.space_id
    WHERE m.user_id = ${user} ${lock ? sql`FOR UPDATE OF s` : sql``}
  `;
  return rows[0];
}

function snapshot(board, revision) {
  if (!board) return {space: null};
  const {seat, invite_code, invite_expires, state} = board;
  const invite = seat === 0 && invite_code && +new Date(invite_expires) > Date.now() ? invite_code : null;
  return {
    space: {seat, invite, paired:invite_code === null, revision:board.revision},
    ...(revision === board.revision ? {} : {state: {
      items:state.items,
      food:foodList(state),
      movies:state.movies.map(({poster, ...movie}) => movie),
      theme:state.theme,
      palettes:state.palettes
    }})
  };
}

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function createOrJoin(sql, user, action, suppliedCode) {
  // Serialize membership creation for this account while retaining row locks for invite redemption.
  await sql`SELECT pg_advisory_xact_lock(hashtext(${user}))`;
  const existing = await boardFor(sql, user);
  if (existing && action === 'create') return snapshot(existing);
  if (existing) throw new RequestError(409, 'You already belong to a shared space.');

  let spaceId;
  let seat;
  if (action === 'create') {
    spaceId = randomUUID();
    seat = 0;
    const code = randomBytes(9).toString('base64url');
    await sql`
      INSERT INTO couple_spaces (id, invite_code, invite_expires)
      VALUES (${spaceId}, ${code}, now() + interval '24 hours')
    `;
  } else {
    const code = typeof suppliedCode === 'string' ? suppliedCode.trim() : '';
    if (!/^[A-Za-z0-9_-]{12}$/.test(code)) throw new RequestError(400, 'Enter the 12-character invitation code.');
    const [space] = await sql`
      UPDATE couple_spaces SET invite_code = NULL, invite_expires = NULL, revision = revision + 1
      WHERE invite_code = ${code} AND invite_expires > now()
      RETURNING id
    `;
    if (!space) throw new RequestError(404, 'This code has expired or has already been used.');
    spaceId = space.id;
    seat = 1;
  }
  await sql`INSERT INTO couple_members (user_id, space_id, seat) VALUES (${user}, ${spaceId}, ${seat})`;
  return snapshot(await boardFor(sql, user));
}

function publicDetails(place) {
  const {photos, ...details} = place;
  return {...details, photos:photos.map(({image, ...photo}) => photo)};
}

async function execute(sql, user, body) {
  const {action, revision} = body;
  if (action === 'create' || action === 'join') return createOrJoin(sql, user, action, body.code);

  const board = await boardFor(sql, user, action === 'change' || action === 'invite');
  if (action === 'state') return snapshot(board, revision);
  if (!board) throw new RequestError(403, 'Create or join a shared space first.');
  if (action === 'detail') {
    const details = board.state.food.find(item => item.id === body.item);
    if (!details) throw new RequestError(404, 'This place was removed.');
    return {details:publicDetails(details)};
  }
  if (action === 'image') {
    const movie = board.state.movies.find(item => item.posterKey === body.image);
    const photo = board.state.food.find(item => item.id === body.item)?.photos
      .find(item => item.id === body.image);
    const image = movie?.poster || photo?.image;
    if (!image) throw new RequestError(404, 'This image was removed.');
    return {image};
  }
  if (action === 'invite') {
    if (board.seat !== 0 || !board.invite_code) throw new RequestError(409, 'Two people are already connected.');
    const code = randomBytes(9).toString('base64url');
    await sql`
      UPDATE couple_spaces SET invite_code = ${code}, invite_expires = now() + interval '24 hours',
        revision = revision + 1 WHERE id = ${board.id}
    `;
    return snapshot(await boardFor(sql, user));
  }
  if (action !== 'change') throw new RequestError(400, 'Unknown request.');
  let result;
  try {
    result = applyChange(board.state, body, board.seat);
  } catch {
    throw new RequestError(400, 'Could not apply that change. Check the values and try again.');
  }
  const [updated] = await sql`
    UPDATE couple_spaces SET state = ${sql.json(board.state)}, revision = revision + 1
    WHERE id = ${board.id} RETURNING *
  `;
  return {...snapshot({...updated, seat:board.seat}),
    ...(body.resource === 'movies' ? {savedId:result} : {}),
    ...(body.resource === 'foodDetails' ? {details:publicDetails(result)} : {})};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!clerk || !database) return res.status(503).json({error:'Shared spaces are not configured yet.'});
  if (req.method === 'GET') return res.json({publishableKey:CLERK_PUBLISHABLE_KEY, proxyUrl:CLERK_PROXY_URL});
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed.'});

  try {
    const origin = req.headers.origin;
    const authorization = req.headers.authorization;
    if (!authorizedParties.includes(origin) || !authorization?.startsWith('Bearer ')) {
      return res.status(401).json({error:'Sign in to continue.'});
    }
    const authRequest = new Request(new URL('/api/board', origin), {method:'POST', headers:{authorization}});
    const auth = await clerk.authenticateRequest(authRequest, {authorizedParties, acceptsToken:'session_token'});
    if (!auth.isAuthenticated) return res.status(401).json({error:'Sign in to continue.'});

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object') return res.status(400).json({error:'Invalid request.'});
    const user = auth.toAuth().userId;
    const result = ['state', 'detail', 'image'].includes(body.action)
      ? await execute(database, user, body)
      : await database.begin(sql => execute(sql, user, body));
    return res.json(result);
  } catch (error) {
    if (error instanceof RequestError) return res.status(error.status).json({error:error.message});
    if (error instanceof SyntaxError) return res.status(400).json({error:'Invalid request.'});
    console.error('Shared board request failed', error.name, error.code);
    return res.status(500).json({error:'Could not reach the shared space. Please try again.'});
  }
}
