import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const app = express();
const port = process.env.PORT || 4000;

// Render proxy configuration
app.set('trust proxy', 1);

// Security and middleware
app.use(helmet());

const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map(origin => origin.trim())
  : true;

app.use(cors({ origin: allowedOrigins }));

app.use(express.json({ limit: '1mb' }));

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  })
);

// USER MODEL
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 60
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  bio: {
    type: String,
    default: '',
    maxlength: 240
  }
}, { timestamps: true });

// POST MODEL
const postSchema = new mongoose.Schema({
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  body: {
    type: String,
    required: true,
    maxlength: 1000
  },
  likes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }]
}, { timestamps: true });

// MARKETPLACE MODEL
const listingSchema = new mongoose.Schema({
  seller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true,
    maxlength: 100
  },
  description: {
    type: String,
    default: '',
    maxlength: 1000
  },
  price: {
    type: Number,
    min: 0,
    required: true
  },
  category: {
    type: String,
    default: 'General'
  }
}, { timestamps: true });

// DATABASE MODELS
const User = mongoose.model('User', userSchema);
const Post = mongoose.model('Post', postSchema);
const Listing = mongoose.model('Listing', listingSchema);

// JWT AUTHENTICATION
function issueToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// AUTHENTICATION MIDDLEWARE
function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');

  if (!token) {
    return res.status(401).json({
      error: 'Please sign in.'
    });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      error: 'Session expired. Please sign in again.'
    });
  }
}

// HEALTH CHECK
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'NEXORA API'
  });
});

// REGISTER
app.post('/api/auth/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!name || !email || password.length < 8) {
      return res.status(400).json({
        error: 'Enter your name, email and a password of at least 8 characters.'
      });
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        error: 'An account with this email already exists.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      email,
      passwordHash
    });

    res.status(201).json({
      token: issueToken(user),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Registration error:', error);

    res.status(500).json({
      error: 'Could not create account. Please try again.'
    });
  }
});

// LOGIN
app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        error: 'Enter your email and password.'
      });
    }

    const user = await User.findOne({ email });

    if (!user || !user.passwordHash) {
      return res.status(401).json({
        error: 'Email or password is incorrect.'
      });
    }

    const validPassword = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!validPassword) {
      return res.status(401).json({
        error: 'Email or password is incorrect.'
      });
    }

    res.json({
      token: issueToken(user),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Login error:', error);

    res.status(500).json({
      error: 'Login failed. Please try again.'
    });
  }
});

// GET CURRENT USER
app.get('/api/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('name email role bio createdAt');

    if (!user) {
      return res.status(404).json({
        error: 'Account not found.'
      });
    }

    res.json(user);

  } catch (error) {
    console.error('Profile error:', error);

    res.status(500).json({
      error: 'Could not load profile.'
    });
  }
});

// GET COMMUNITY POSTS
app.get('/api/posts', async (_req, res) => {
  try {
    const posts = await Post.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('author', 'name');

    res.json(posts);

  } catch (error) {
    console.error('Posts error:', error);

    res.status(500).json({
      error: 'Could not load posts.'
    });
  }
});

// CREATE COMMUNITY POST
app.post('/api/posts', auth, async (req, res) => {
  try {
    const body = String(req.body.body || '').trim();

    if (!body || body.length > 1000) {
      return res.status(400).json({
        error: 'Post must contain 1–1000 characters.'
      });
    }

    const post = await Post.create({
      author: req.user.id,
      body
    });

    res.status(201).json(
      await post.populate('author', 'name')
    );

  } catch (error) {
    console.error('Create post error:', error);

    res.status(500).json({
      error: 'Could not publish post.'
    });
  }
});

// LIKE OR UNLIKE POST
app.post('/api/posts/:id/like', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({
        error: 'Post not found.'
      });
    }

    const index = post.likes.findIndex(
      id => id.toString() === req.user.id
    );

    if (index >= 0) {
      post.likes.splice(index, 1);
    } else {
      post.likes.push(req.user.id);
    }

    await post.save();

    res.json({
      likes: post.likes.length
    });

  } catch (error) {
    console.error('Like error:', error);

    res.status(500).json({
      error: 'Could not update like.'
    });
  }
});

// GET MARKETPLACE
app.get('/api/marketplace', async (_req, res) => {
  try {
    const listings = await Listing.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('seller', 'name');

    res.json(listings);

  } catch (error) {
    console.error('Marketplace error:', error);

    res.status(500).json({
      error: 'Could not load marketplace.'
    });
  }
});

// CREATE MARKETPLACE LISTING
app.post('/api/marketplace', auth, async (req, res) => {
  try {
    const {
      title,
      description = '',
      price,
      category = 'General'
    } = req.body;

    if (
      !title ||
      !Number.isFinite(Number(price)) ||
      Number(price) < 0
    ) {
      return res.status(400).json({
        error: 'Enter a title and valid price.'
      });
    }

    const listing = await Listing.create({
      seller: req.user.id,
      title,
      description,
      price: Number(price),
      category
    });

    res.status(201).json(
      await listing.populate('seller', 'name')
    );

  } catch (error) {
    console.error('Create listing error:', error);

    res.status(500).json({
      error: 'Could not create marketplace listing.'
    });
  }
});

// START SERVER
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing.');
}

if (!process.env.MONGODB_URI) {
  throw new Error('MONGODB_URI is missing.');
}

try {
  await mongoose.connect(process.env.MONGODB_URI);

  console.log('MongoDB connected successfully.');

  app.listen(port, () => {
    console.log(`NEXORA API running on port ${port}`);
  });

} catch (error) {
  console.error('Server startup error:', error);
  process.exit(1);
}
