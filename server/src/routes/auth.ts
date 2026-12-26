import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { signToken } from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }
  const { email, password } = parsed.data;
  if (
    email.toLowerCase() !== config.demoOperatorEmail.toLowerCase() ||
    password !== config.demoOperatorPassword
  ) {
    res.status(401).json({ error: 'Invalid credentials. Use the demo operator credentials shown below.' });
    return;
  }

  const user = {
    sub: 'op-demo-1',
    email: config.demoOperatorEmail,
    name: 'Aarav Kulkarni (Ops Lead)',
    role: 'admin' as const,
  };
  const token = signToken(user);
  res.json({ token, user });
});

router.get('/me', (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Not signed in.' });
    return;
  }
  res.json({ user: req.user });
});

export default router;
