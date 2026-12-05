import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(',') || true }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 200 }));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  bio: { type: String, default: '', maxlength: 240 }
}, { timestamps: true });
const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, maxlength: 1000 },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });
const listingSchema = new mongoose.Schema({
  seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 1000 },
  price: { type: Number, min: 0, required: true },
  category: { type: String, default: 'General' }
}, { timestamps: true });
const User = mongoose.model('User', userSchema);
const Post = mongoose.model('Post', postSchema);
const Listing = mongoose.model('Listing', listingSchema);

function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Please sign in.' });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: 'Session expired. Please sign in again.' }); }
}
function issueToken(user) { return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' }); }

app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'NEXORA API' }));
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 8) return res.status(400).json({ error: 'Enter your name, email and a password of at least 8 characters.' });
    if (await User.findOne({ email: email.toLowerCase() })) return res.status(409).json({ error: 'An account with this email already exists.' });
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
    res.status(201).json({ token: issueToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (e) { res.status(500).json({ error: 'Could not create account.' }); }
});
app.post('/api/auth/login', async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || '').toLowerCase() });
  if (!user || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  res.json({ token: issueToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});
app.get('/api/me', auth, async (req, res) => {
  const user = await User.findById(req.user.id).select('name email role bio createdAt');
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  res.json(user);
});
app.get('/api/posts', async (_req, res) => {
  res.json(await Post.find().sort({ createdAt: -1 }).limit(50).populate('author', 'name'));
});
app.post('/api/posts', auth, async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (!body || body.length > 1000) return res.status(400).json({ error: 'Post must contain 1–1000 characters.' });
  const post = await Post.create({ author: req.user.id, body });
  res.status(201).json(await post.populate('author', 'name'));
});
app.post('/api/posts/:id/like', auth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const i = post.likes.findIndex(id => id.toString() === req.user.id);
  if (i >= 0) post.likes.splice(i, 1); else post.likes.push(req.user.id);
  await post.save(); res.json({ likes: post.likes.length });
});
app.get('/api/marketplace', async (_req, res) => res.json(await Listing.find().sort({ createdAt: -1 }).limit(100).populate('seller', 'name')));
app.post('/api/marketplace', auth, async (req, res) => {
  const { title, description = '', price, category = 'General' } = req.body;
  if (!title || !Number.isFinite(Number(price)) || Number(price) < 0) return res.status(400).json({ error: 'Enter a title and valid price.' });
  const listing = await Listing.create({ seller: req.user.id, title, description, price: Number(price), category });
  res.status(201).json(await listing.populate('seller', 'name'));
});

const port = process.env.PORT || 4000;
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required. Copy .env.example to .env and set a secret.');
if (process.env.MONGODB_URI) {
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(port, () => console.log(`NEXORA API running on ${port}`));
} else {
  console.error('MONGODB_URI is missing. Configure server/.env before starting.');
  process.exit(1);
}
